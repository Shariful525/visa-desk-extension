import * as pdfjsLib from 'pdfjs-dist';
import { FieldMap, TSProfile } from '../types/profile';
import {
  ensurePdfWorkerConfigured,
  extractOriginalPhotoFromLoadedPdf,
} from './photoExtractor';
import { sanitizeExtractedPartial } from './geminiExtractor';
import { inferIndianStateAndDistrictFromTexts } from './placeOfStay';
import { readStandardWebfile, WebfileTextRow } from './webfileLayout';

interface PdfCell {
  text: string;
  xStart: number;
  xEnd: number;
}

interface PdfRow {
  pageNum: number;
  pageWidth: number;
  y: number;
  cells: PdfCell[];
}

type PdfSection =
  | 'general'
  | 'registration'
  | 'applicant'
  | 'passport'
  | 'other_passport'
  | 'present_address'
  | 'permanent_address'
  | 'father'
  | 'mother'
  | 'spouse'
  | 'profession'
  | 'visa_sought'
  | 'medical_home'
  | 'medical_india'
  | 'business_india'
  | 'prev_visit'
  | 'stay_hotel'
  | 'ref_india'
  | 'ref_home'
  | 'other_info';

function normalizeQuotes(raw: string): string {
  return raw.replace(/[\u2018\u2019\u2032\u02BC]/g, "'");
}

function cleanLabel(raw: string): string {
  return normalizeQuotes(raw)
    .replace(/^\(?\d+[.)]\s*/g, '')
    .replace(/^[a-z]\)\s*/i, '')
    .replace(/[*:]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function cleanValue(raw: string): string {
  return normalizeQuotes(raw).replace(/\s+/g, ' ').trim();
}

function isPlaceholderValue(raw: string): boolean {
  const norm = cleanValue(raw).toLowerCase();
  return !norm || norm === '-' || norm === '--' || norm === 'na' || norm === 'n/a';
}

function detectSectionFromText(text: string): PdfSection | null {
  // Never treat an inline "Label: Value" field cell (like "Father's Name: XYZ") as a section header
  if (splitInlineLabelValue(text)) return null;

  const norm = cleanLabel(text);
  if (!norm || norm.length > 90) return null;

  if (/permanent address/.test(norm) && !/(house|village|street|town|city|phone|pin)/.test(norm)) {
    return 'permanent_address';
  }
  if (
    /present address|applicant'?s address|applicant'?s contact|contact details/.test(norm) &&
    !/(house|village|street|town|city|phone|pin)/.test(norm)
  ) {
    return 'present_address';
  }
  if (/^family\s*details$|family details/.test(norm)) return 'father';
  if (/^father'?s?\s+details$|^father'?s?$/.test(norm)) return 'father';
  if (/^mother'?s?\s+details$|^mother'?s?$/.test(norm)) return 'mother';
  if (/^spouse'?s?\s+details$|^spouse'?s?$/.test(norm)) return 'spouse';
  if (/profession\s*\/?\s*occupation|occupation details/.test(norm)) return 'profession';
  if (/other valid passport|any other passport\/identity/.test(norm)) return 'other_passport';
  if (/^passport details/.test(norm)) return 'passport';
  if (/address at place of stay|place of stay\s*\/\s*hotel|address of place of stay/.test(norm)) return 'stay_hotel';
  if (
    (/reference\s+(?:details\s+)?in\s+india|sponsor\s+in\s+india|details of (?:two\s+)?reference|two reference/.test(norm)) &&
    !/(?:name|address|phone)/.test(norm)
  ) {
    return 'ref_india';
  }
  if (
    /reference\s+(?:details\s+)?in\s+(?:bangladesh|home)|sponsor\s+in\s+(?:bangladesh|home)/.test(norm) &&
    !/(?:name|address|phone)/.test(norm)
  ) {
    return 'ref_home';
  }
  if (/hospital\s*(?:details)?\s*(?:in\s*)?india/.test(norm)) return 'medical_india';
  if (/hospital\s*(?:details)?\s*(?:in\s*)?(?:home|bangladesh|mission)/.test(norm)) {
    return 'medical_home';
  }
  if (
    /required detail of\s*business|details of\s*business|business visa details|^business visa$/i.test(
      norm
    )
  ) {
    return 'business_india';
  }
  if (/previous visit details|previous visa|details of last visa|have you ever visited india/.test(norm)) {
    return 'prev_visit';
  }
  if (/details of visa sought|visa details|visa sought|required detail of/i.test(norm)) return 'visa_sought';
  if (/other information|saarc countries|additional details/.test(norm)) return 'other_info';
  if (/applicant details|personal details|personal particulars/.test(norm)) return 'applicant';
  if (/registration details|application details/.test(norm)) return 'registration';

  return null;
}

function splitPlaceAndCountry(raw: string): [string, string] {
  const cleaned = cleanValue(raw);
  if (!cleaned) return ['', ''];
  const parts = cleaned.split(/[\s,]+/);
  if (parts.length === 1) {
    if (/^(BANGLADESH|INDIA|PAKISTAN|USA|UK|MYANMAR|NEPAL|BHUTAN)$/i.test(parts[0])) {
      return ['', parts[0].toUpperCase()];
    }
    return [parts[0].toUpperCase(), ''];
  }
  if (parts.length >= 2) {
    const lastTwo = `${parts[parts.length - 2]} ${parts[parts.length - 1]}`.toUpperCase();
    if (/^(SAUDI ARABIA|UNITED STATES|UNITED KINGDOM|SRI LANKA)$/i.test(lastTwo)) {
      const place = parts.slice(0, parts.length - 2).join(' ');
      return [place, lastTwo];
    }
  }
  const country = parts[parts.length - 1].toUpperCase();
  const place = parts.slice(0, parts.length - 1).join(' ');
  return [place, country];
}

function assignIfEmpty(
  fm: Record<string, string>,
  key: keyof FieldMap,
  value: string
): void {
  const cleaned = cleanValue(value);
  if (isPlaceholderValue(cleaned)) return;
  if (!fm[key]) {
    fm[key] = cleaned;
  }
}

function mapExplicitOrContextualLabel(
  labelRaw: string,
  section: PdfSection,
  columnSide: 'left' | 'right',
  dualFamilyHeaderActive: boolean
): keyof FieldMap | 'ivac.webFileNumber' | 'skip' | null {
  const label = cleanLabel(labelRaw);
  if (!label || label.length > 95) return null;

  // Non-profile metadata labels to ignore cleanly
  if (
    /^(registration date|application date|printed on|date of application|photo|signature|page \d)/.test(
      label
    )
  ) {
    return 'skip';
  }

  // Exact top-level identifiers
  if (/(application id|web\s*file\s*(?:no|number|id)|file no)/.test(label)) {
    return 'ivac.webFileNumber';
  }
  if (/indian mission|mission office/.test(label) || label === 'mission') {
    return 'mission_code';
  }
  if (/visa country|country applying from/.test(label)) return 'visa_country_code';
  if (/details of visa sought|details of visa/i.test(label)) return 'skip';
  if (/^type\s+of\s+visa\s+required|^visa\s*type|visa service|visa sought/i.test(label)) {
    return section === 'prev_visit' ? 'old_visa_type_id' : 'visa_service_id';
  }
  if (/purpose of visit|purpose/.test(label)) return 'purpose';

  // Section A: Personal
  if (/^surname\b/.test(label)) return 'surname';
  if (/given name|first name/.test(label)) return 'givenName';
  if (/^(sex|gender)\b/.test(label)) return 'gender';
  if (/^(date of birth|dob)\b/.test(label) && !/dependent/.test(label)) return 'dob';
  if (/town\s*\/?\s*city of birth/.test(label)) return 'birth_place';
  if (/citizenship\s*\/?\s*national id|national id\b|nid\b|citizenship id/.test(label)) {
    return 'nic_number';
  }
  if (/visible identification mark|identification mark/.test(label)) {
    return 'identity_marks';
  }
  if (label === 'religion') return 'religion';
  if (/religion.*other/.test(label)) return 'religion_other';
  if (/educational qualification|education/.test(label)) return 'education';
  if (/acquire nationality|nationality by|nationality acquired|^naturalization$/i.test(label)) {
    return 'nationality_by';
  }

  // Explicit prefixed parent/spouse labels (works even without active section)
  if (/father'?s?\s+name/.test(label)) return 'fthrname';
  if (/father'?s?\s+nationality/.test(label)) return 'father_nationality';
  if (/father'?s?\s+prev(?:ious)?\.?\s*nationality/.test(label)) {
    return 'father_previous_nationality';
  }
  if (/father'?s?\s+place of birth/.test(label)) return 'father_place_of_birth';
  if (/father'?s?\s+country of birth/.test(label)) return 'father_country_of_birth';

  if (/mother'?s?\s+name/.test(label)) return 'mother_name';
  if (/mother'?s?\s+nationality/.test(label)) return 'mother_nationality';
  if (/mother'?s?\s+prev(?:ious)?\.?\s*nationality/.test(label)) {
    return 'mother_previous_nationality';
  }
  if (/mother'?s?\s+place of birth/.test(label)) return 'mother_place_of_birth';
  if (/mother'?s?\s+country of birth/.test(label)) return 'mother_country_of_birth';

  if (/spouse'?s?\s+name/.test(label)) return 'spouse_name';
  if (/spouse'?s?\s+nationality/.test(label)) return 'spouse_nationality';
  if (/spouse'?s?\s+prev(?:ious)?\.?\s*nationality/.test(label)) {
    return 'spouse_previous_nationality';
  }
  if (/spouse'?s?\s+place of birth/.test(label)) return 'spouse_place_of_birth';
  if (/spouse'?s?\s+country of birth/.test(label)) return 'spouse_country_of_birth';

  if (/marital status/.test(label)) return 'marital_status';
  if (/grandfather.*pakistan|pakistan nationals/.test(label)) return 'grandparent_pakistan';
  if (/pakistan.*details|details.*pakistan/.test(label)) return 'grandparent_details';

  // Explicit Passport fields
  if (/other.*passport.*no|other.*ppt.*no/.test(label)) return 'other_ppt_no';
  if (/any other (?:valid )?passport/.test(label)) return 'other_passport';
  if (/dependent.*passport/.test(label)) return 'dependent_pptno';
  if (/dependent.*name|patient name/.test(label)) return 'dependent_name';
  if (/dependent.*dob|dependent.*birth/.test(label)) return 'dependent_dob';
  if (/dependent.*application/.test(label)) return 'dependent_applicationid';
  if (/^passport\s*(?:no|number)\b/.test(label)) return 'passport_no';

  // Explicit Address & Contact
  if (/present\s+house/.test(label)) return 'pres_add1';
  if (/present\s+village|present\s+town/.test(label)) return 'pres_add2';
  if (/permanent\s+house/.test(label)) return 'perm_address1';
  if (/permanent\s+village|permanent\s+town/.test(label)) return 'perm_address2';
  if (/permanent\s+state|permanent\s+district/.test(label)) return 'perm_address3';
  if (/^present\s*(?:address)?$/.test(label)) return 'pres_add1';
  if (/^permanent\s*(?:address)?$/.test(label)) return 'perm_address1';
  if (/house no\.?\s*\/?\s*street/.test(label)) {
    return section === 'permanent_address' ? 'perm_address1' : 'pres_add1';
  }
  if (/village\s*\/?\s*town\s*\/?\s*city/.test(label)) {
    return section === 'permanent_address' ? 'perm_address2' : 'pres_add2';
  }
  if (/state\s*\/?\s*province\s*\/?\s*district|province\s*\/?\s*district/.test(label)) {
    return section === 'permanent_address' ? 'perm_address3' : 'state_name';
  }
  if (/postal\s*\/?\s*zip|zip\s*code|pin\s*code/.test(label)) return 'pincode';
  if (/mobile\s*(?:no|number)?\b/.test(label)) return 'mobile';
  if (/isd\s*code/.test(label)) return 'isd_code1';
  if (/^(e-?mail\s*(?:id)?|email address)$/.test(label)) {
    if (section === 'stay_hotel') return 'pos_email1';
    if (section === 'medical_india') return 'emailInd';
    if (section === 'medical_home') return 'emailMsn';
    if (section === 'business_india') return 'business_email_ind';
    return 'email_id';
  }

  // Profession
  if (/present occupation|\boccupation\b/.test(label)) return 'occupation';
  if (/employer\s*\/?\s*business|employer name|company name/.test(label)) {
    if (section === 'business_india') return 'business_company_ind';
    return 'empname';
  }
  if (/^designation\b/.test(label)) {
    return /armed forces|military|police/.test(label)
      ? 'previous_designation'
      : 'empdesignation';
  }
  if (/armed forces|police\s*\/?\s*paramilitary|military\s*\/?\s*police/.test(label)) {
    return 'military_organization';
  }

  // Visa Details
  if (/period of visa|duration of visa/.test(label)) return 'duration';
  if (/no\.?\s*of entries|number of entries/.test(label)) return 'visa_entry_id';
  if (/expected date.*(?:journey|arrival)|date of journey/.test(label)) {
    return 'jouryney_id';
  }
  if (/port of arrival/.test(label)) return 'entrypoint';
  if (/expected port of exit|port of exit/.test(label)) return 'exitpointprc';
  if (/places? (?:likely )?to (?:be )?visit(?:ed)?|places to visit/.test(label)) {
    return 'places_visited';
  }
  // Previous visit & SAARC
  if (/ever visited india|visited india/.test(label)) {
    return 'visited_india_before';
  }
  if (/cities in india visited/.test(label)) return 'visited_city';
  if (/last indian visa no|old indian visa no|last visa no|visa number/.test(label)) {
    return 'old_visa_no';
  }
  if (/type of (?:previous )?visa/.test(label)) return 'old_visa_type_id';
  if (/countries visited|visited.*10 years/.test(label)) return 'country_visited';
  if (/visited saarc/.test(label)) return 'saarc_flag';
  if (/previously been refused|visa refused/.test(label)) return 'visa_refused_before';

  // Hotel / Place of Stay & Sponsors (explicit)
  if (/place\s*\/?\s*name of hotel|place of stay/.test(label)) return 'place_of_stay1';
  if (/address of place\s*\/?\s*hotel/.test(label)) return 'pos_address1';

  // Business Visa Indian Company details (explicit or section-based)
  if (
    /name of (?:the )?company in india|company in india(?:\s*\/?\s*street)?/i.test(
      label
    )
  ) {
    return 'business_company_ind';
  }
  if (/address of (?:the )?company in india/i.test(label)) {
    return 'business_address_ind';
  }
  if (/phone of (?:the )?company in india/i.test(label)) {
    return 'business_phone_ind';
  }
  if (/e-?mail of (?:the )?company in india/i.test(label)) {
    return 'business_email_ind';
  }

  if (section === 'business_india') {
    if (/company|name/.test(label)) return 'business_company_ind';
    if (/address|street/.test(label)) return 'business_address_ind';
    if (/phone|telephone|mobile/.test(label)) return 'business_phone_ind';
    if (/e-?mail/.test(label)) return 'business_email_ind';
  }

  if (/reference name in india|sponsor name in india/.test(label)) {
    return 'nameofsponsor_ind';
  }
  if (/reference.*address.*india/.test(label)) return 'add1ofsponsor_ind';
  if (/reference.*phone.*india/.test(label)) return 'phoneofsponsor_ind';
  if (/reference name in (?:bangladesh|home)|sponsor name in (?:bangladesh|home)/.test(label)) {
    return 'nameofsponsor_msn';
  }
  if (/reference.*address.*(?:bangladesh|home)/.test(label)) return 'add1ofsponsor_msn';
  if (/reference.*phone.*(?:bangladesh|home)/.test(label)) return 'phoneofsponsor_msn';

  // Disambiguate contextual labels (Name / Nationality / Place of Birth / Country / Issue / Address / Phone / State / District)
  const effectiveFamily =
    dualFamilyHeaderActive && columnSide === 'right' && section === 'father'
      ? 'mother'
      : section;

  if (/^prev(?:ious)?\.?\s*nationality\b/.test(label)) {
    if (effectiveFamily === 'father') return 'father_previous_nationality';
    if (effectiveFamily === 'mother') return 'mother_previous_nationality';
    if (effectiveFamily === 'spouse') return 'spouse_previous_nationality';
    return 'prev_nationality';
  }

  if (/^(?:(?:present|current)\s+)?nationality\b/.test(label)) {
    if (effectiveFamily === 'father') return 'father_nationality';
    if (effectiveFamily === 'mother') return 'mother_nationality';
    if (effectiveFamily === 'spouse') return 'spouse_nationality';
    if (section === 'other_passport') return 'other_ppt_nat';
    return 'nationality_code';
  }

  if (/^place of birth\b/.test(label)) {
    if (effectiveFamily === 'father') return 'father_place_of_birth';
    if (effectiveFamily === 'mother') return 'mother_place_of_birth';
    if (effectiveFamily === 'spouse') return 'spouse_place_of_birth';
    return 'birth_place';
  }

  if (/^country of birth\b/.test(label)) {
    if (effectiveFamily === 'father') return 'father_country_of_birth';
    if (effectiveFamily === 'mother') return 'mother_country_of_birth';
    if (effectiveFamily === 'spouse') return 'spouse_country_of_birth';
    return 'country_birth';
  }

  if (/^country\b/.test(label)) {
    if (section === 'present_address') return 'pres_country';
    if (section === 'other_passport') return 'other_ppt_country';
    return 'pres_country';
  }

  if (/^place of issue\b/.test(label)) {
    if (section === 'prev_visit') return 'oldvisaissueplace';
    if (section === 'other_passport') return 'other_ppt_issue_place';
    return 'passport_issue_place';
  }

  if (/^date of issue\b/.test(label)) {
    if (section === 'prev_visit') return 'oldvisaissuedate';
    if (section === 'other_passport') return 'other_ppt_issue_date';
    return 'passport_issue_date';
  }

  if (/^date of expiry\b/.test(label)) {
    return 'passport_expiry_date';
  }

  if (/^name\b/.test(label)) {
    if (effectiveFamily === 'father') return 'fthrname';
    if (effectiveFamily === 'mother') return 'mother_name';
    if (effectiveFamily === 'spouse') return 'spouse_name';
    if (section === 'ref_india') return 'nameofsponsor_ind';
    if (section === 'ref_home') return 'nameofsponsor_msn';
    if (section === 'medical_india') return 'hsptNameInd';
    if (section === 'medical_home') return 'hsptNameMsn';
    if (section === 'business_india') return 'business_company_ind';
    return null;
  }

  if (/^(address|address\s*line\s*1|address\s*1)$/.test(label)) {
    if (section === 'profession') return 'empaddress';
    if (section === 'prev_visit') return 'prv_visit_add1';
    if (section === 'ref_india') return 'add1ofsponsor_ind';
    if (section === 'ref_home') return 'add1ofsponsor_msn';
    if (section === 'stay_hotel') return 'pos_address1';
    if (section === 'medical_india') return 'hsptAddInd';
    if (section === 'medical_home') return 'hsptAddMsn';
    if (section === 'business_india') return 'business_address_ind';
    return null;
  }

  if (/^(address\s*line\s*2|address\s*2)$/.test(label)) {
    if (section === 'ref_india') return 'add2ofsponsor_ind';
    if (section === 'ref_home') return 'add2ofsponsor_msn';
    if (section === 'prev_visit') return 'prv_visit_add2';
    return null;
  }

  if (/^(state|state\s*name)$/.test(label)) {
    if (section === 'stay_hotel') return 'pos_state_id1';
    if (section === 'ref_india') return 'stateofsponsor_ind';
    if (section === 'present_address') return 'state_name';
    return null;
  }

  if (/^(district|dist\.?)$/.test(label)) {
    if (section === 'stay_hotel') return 'pos_dist_id1';
    if (section === 'ref_india') return 'districtofsponsor_ind';
    return null;
  }

  if (/^(phone|phone\s*no|telephone\s*no)$/.test(label)) {
    if (section === 'profession') return 'empphone';
    if (section === 'ref_india') return 'phoneofsponsor_ind';
    if (section === 'ref_home') return 'phoneofsponsor_msn';
    if (section === 'stay_hotel') return 'pos_phone1';
    if (section === 'medical_india') return 'phInd';
    if (section === 'medical_home') return 'phMsn';
    if (section === 'business_india') return 'business_phone_ind';
    return 'pres_phone';
  }

  return null;
}

function splitInlineLabelValue(
  cellText: string
): { label: string; value: string } | null {
  const idx = cellText.indexOf(':');
  if (idx <= 1 || idx >= cellText.length - 1) return null;
  const label = cellText.slice(0, idx).trim();
  const value = cellText.slice(idx + 1).trim();
  if (!label || !value || label.length > 75) return null;
  return { label, value };
}

async function extractPdfRows(pdf: pdfjsLib.PDFDocumentProxy): Promise<{
  rows: PdfRow[];
  textRows: WebfileTextRow[];
  rawText: string;
}> {
  const allRows: PdfRow[] = [];
  const textRows: WebfileTextRow[] = [];
  const rotatedText: string[] = [];
  const rawLines: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
    const page = await pdf.getPage(pageNum);
    try {
      const viewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();

      interface WordToken {
        str: string;
        x: number;
        y: number;
        w: number;
        h: number;
      }

      const tokens: WordToken[] = [];
      for (const item of textContent.items) {
        if (!('str' in item) || !item.str || !item.str.trim()) continue;
        // Vertical margin text ("Application Id : ...") would otherwise merge into table rows
        if (Math.abs(item.transform[1]) > Math.abs(item.transform[0])) {
          rotatedText.push(item.str.trim());
          continue;
        }
        const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
        const x = tx[4];
        const y = tx[5];
        const w = Math.max(0, Number(item.width) || 0);
        const h = Math.max(6, Math.abs(Number(item.height) || 10));
        tokens.push({ str: item.str, x, y, w, h });
      }

      tokens.sort((a, b) => (Math.abs(a.y - b.y) <= 3.5 ? a.x - b.x : a.y - b.y));

      const lineGroups: WordToken[][] = [];
      for (const tok of tokens) {
        const lastGroup = lineGroups[lineGroups.length - 1];
        if (!lastGroup || Math.abs(lastGroup[0].y - tok.y) > 3.5) {
          lineGroups.push([tok]);
        } else {
          lastGroup.push(tok);
        }
      }

      for (const group of lineGroups) {
        group.sort((a, b) => a.x - b.x);
        textRows.push({
          pageNum,
          y: group[0].y,
          items: group.map((tok) => ({ text: tok.str.trim(), x: tok.x })),
        });
        const cells: PdfCell[] = [];
        for (const tok of group) {
          const lastCell = cells[cells.length - 1];
          const gap = lastCell ? tok.x - lastCell.xEnd : 999;
          const cellBreakThreshold = Math.max(11, tok.h * 1.15);

          if (!lastCell || gap > cellBreakThreshold) {
            cells.push({
              text: tok.str.trim(),
              xStart: tok.x,
              xEnd: tok.x + tok.w,
            });
          } else {
            const sep = gap < 1.2 ? '' : ' ';
            lastCell.text = `${lastCell.text}${sep}${tok.str}`.replace(/\s+/g, ' ').trim();
            lastCell.xEnd = Math.max(lastCell.xEnd, tok.x + tok.w);
          }
        }

        const nonEmptyCells = cells.filter((c) => c.text.length > 0);
        if (nonEmptyCells.length === 0) continue;

        allRows.push({
          pageNum,
          pageWidth: viewport.width,
          y: group[0].y,
          cells: nonEmptyCells,
        });
        rawLines.push(nonEmptyCells.map((c) => c.text).join(' | '));
      }
    } finally {
      page.cleanup();
    }
  }

  return {
    rows: allRows,
    textRows,
    rawText: [...rawLines, ...rotatedText].join('\n'),
  };
}

function extractWebfileFromRawText(rawText: string, fm: Record<string, string>): void {
  // 0. Current Nationality & Mission Header fallback
  if (!fm.nationality_code) {
    const natBlockMatch = rawText.match(/Current\s+Nationality([\s\S]{0,140})/i);
    if (natBlockMatch) {
      const lines = natBlockMatch[1]
        .split(/[\r\n|]+/)
        .map((s) => cleanValue(s))
        .filter(Boolean);
      for (const token of lines) {
        if (
          /^(?:nationality by birth|naturalization|by birth|any other|previous|past|not applicable|nil|na|n\/a)/i.test(
            token
          ) ||
          token.includes('/') ||
          token.includes(':')
        ) {
          continue;
        }
        if (/^[A-Za-z][A-Za-z\s.-]{2,32}$/.test(token)) {
          assignIfEmpty(fm, 'nationality_code', token);
          break;
        }
      }
    }
  }
  if (!fm.mission_code) {
    if (/\bDHAKA\s*(?:\(\s*BANGLADESH\s*\))?/i.test(rawText) && /HIGH COMMISSION OF INDIA/i.test(rawText)) {
      fm.mission_code = 'BGDD';
    } else if (/\b(?:CHITTAGONG|CHATTOGRAM)\s*\(\s*BANGLADESH\s*\)/i.test(rawText)) {
      fm.mission_code = 'BGDC';
    } else if (/\bRAJSHAHI\s*\(\s*BANGLADESH\s*\)/i.test(rawText)) {
      fm.mission_code = 'BGDR';
    } else if (/\bSYLHET\s*\(\s*BANGLADESH\s*\)/i.test(rawText)) {
      fm.mission_code = 'BGDS';
    } else if (/\bKHULNA\s*\(\s*BANGLADESH\s*\)/i.test(rawText)) {
      fm.mission_code = 'BGDK';
    }
  }

  // 1. Nationality by Birth vs Naturalization
  if (!fm.nationality_by || fm.nationality_by.toUpperCase() === 'NATURALIZATION') {
    if (
      /nationality by birth.*?by birth/i.test(rawText) ||
      /naturalization\s*[|:]?\s*by birth/i.test(rawText) ||
      /\bBY BIRTH\b/i.test(rawText)
    ) {
      fm.nationality_by = 'BY BIRTH';
    }
  }

  // 2. Family Details (Regex fallback)
  if (!fm.fthrname) {
    const fMatch = rawText.match(
      /(?:([A-Za-z\s]+)\s*[\r\n]+)?Father'?s?\s*[|:]\s*([A-Z\s.]+?)\s*[|:]\s*([A-Z]+)\s*[|:]\s*([A-Z]+)\s*[|:]\s*([A-Z\s]+)/i
    );
    if (fMatch) {
      const precedingPlace = fMatch[1]?.trim();
      assignIfEmpty(fm, 'fthrname', fMatch[2]);
      assignIfEmpty(fm, 'father_nationality', fMatch[3]);
      assignIfEmpty(fm, 'father_previous_nationality', fMatch[4]);
      const [pob, cob] = splitPlaceAndCountry(fMatch[5]);
      assignIfEmpty(fm, 'father_place_of_birth', pob || precedingPlace || '');
      assignIfEmpty(fm, 'father_country_of_birth', cob || fMatch[5]);
    }
  }
  if (!fm.mother_name) {
    const mMatch = rawText.match(
      /(?:([A-Za-z\s]+)\s*[\r\n]+)?Mother'?s?\s*[|:]\s*([A-Z\s.]+?)\s*[|:]\s*([A-Z]+)\s*[|:]\s*([A-Z]+)\s*[|:]\s*([A-Z\s]+)/i
    );
    if (mMatch) {
      const precedingPlace = mMatch[1]?.trim();
      assignIfEmpty(fm, 'mother_name', mMatch[2]);
      assignIfEmpty(fm, 'mother_nationality', mMatch[3]);
      assignIfEmpty(fm, 'mother_previous_nationality', mMatch[4]);
      const [pob, cob] = splitPlaceAndCountry(mMatch[5]);
      assignIfEmpty(fm, 'mother_place_of_birth', pob || precedingPlace || '');
      assignIfEmpty(fm, 'mother_country_of_birth', cob || mMatch[5]);
    }
  }
  if (!fm.spouse_name) {
    const sMatch = rawText.match(
      /(?:([A-Za-z\s]+)\s*[\r\n]+)?Spouse\s*[|:]\s*([A-Z\s.]+?)\s*[|:]\s*([A-Z]+)\s*[|:]\s*([A-Z]+)\s*[|:]\s*([A-Z\s]+)/i
    );
    if (sMatch) {
      const precedingPlace = sMatch[1]?.trim();
      assignIfEmpty(fm, 'spouse_name', sMatch[2]);
      assignIfEmpty(fm, 'spouse_nationality', sMatch[3]);
      assignIfEmpty(fm, 'spouse_previous_nationality', sMatch[4]);
      const [pob, cob] = splitPlaceAndCountry(sMatch[5]);
      assignIfEmpty(fm, 'spouse_place_of_birth', pob || precedingPlace || '');
      assignIfEmpty(fm, 'spouse_country_of_birth', cob || sMatch[5]);
    }
  }

  // 3. Present & Permanent Address
  if (!fm.pres_add1) {
    const presMatch = rawText.match(
      /Present\s*(?:Address)?\s*[|:]\s*([^|\n\r]+?)(?:\s*[|:]\s*Phone|\s*[\r\n]+)/i
    );
    if (presMatch) {
      let add1 = presMatch[1].replace(/\s+Phone(?:\s*No\.?)?$/i, '').trim();
      assignIfEmpty(fm, 'pres_add1', add1);
    }
  }
  if (!fm.pres_add2) {
    const add2Match = rawText.match(
      /Address\s*[|:]\s*([^|\n\r]+?)(?:\s*[|:]\s*Mobile|\s*[\r\n]+)/i
    );
    if (add2Match) {
      let add2 = add2Match[1].replace(/\s+(?:Mobile|Cell)(?:\s*\/Cell\s*No|\s*No)?$/i, '').trim();
      assignIfEmpty(fm, 'pres_add2', add2);
    }
  }
  if (!fm.state_name || !fm.pres_country) {
    const statePinMatch = rawText.match(/([A-Za-z\s]+),\s*(BANGLADESH)\s+(\d{4,6})/i);
    if (statePinMatch) {
      assignIfEmpty(fm, 'state_name', statePinMatch[1].trim());
      assignIfEmpty(fm, 'pres_country', statePinMatch[2].trim());
      assignIfEmpty(fm, 'pincode', statePinMatch[3].trim());
    }
  }
  if (!fm.perm_address1) {
    const permMatch = rawText.match(
      /Permanent\s*(?:Address)?\s*[|:]\s*([^|\n\r]+)/i
    );
    if (permMatch) assignIfEmpty(fm, 'perm_address1', permMatch[1]);
  }
  if (!fm.perm_address2) {
    const permAdd2Match = rawText.match(
      /Permanent[\s\S]*?Address\s*[|:]\s*([^|\n\r]+)/i
    );
    if (permAdd2Match) assignIfEmpty(fm, 'perm_address2', permAdd2Match[1]);
  }
  if (!fm.perm_address3) {
    const permAdd3Match = rawText.match(
      /Permanent[\s\S]*?Address\s*[|:][^\n\r]+[\r\n]+(?:[|]\s*)?([A-Za-z\s]+?)(?:[\r\n]|\s*[|])/i
    );
    if (permAdd3Match && !/family details|relation/i.test(permAdd3Match[1])) {
      assignIfEmpty(fm, 'perm_address3', permAdd3Match[1].trim());
    }
  }
  if (!fm.pincode) {
    const pinMatch = rawText.match(/\b(?:BANGLADESH|CUMILLA|DHAKA)[,\s]+(\d{4,6})\b/i);
    if (pinMatch) assignIfEmpty(fm, 'pincode', pinMatch[1]);
  }
  if (!fm.pres_phone) {
    const phMatch = rawText.match(/Phone\s*(?:No)?\s*[|:]\s*([0-9+]+)/i);
    if (phMatch) assignIfEmpty(fm, 'pres_phone', phMatch[1]);
  }
  if (!fm.mobile) {
    const mobMatch = rawText.match(/Mobile\s*(?:\/Cell\s*No)?\s*[|:]\s*([0-9+]+)/i);
    if (mobMatch) assignIfEmpty(fm, 'mobile', mobMatch[1]);
  }
  if (!fm.email_id) {
    const emMatch = rawText.match(
      /Email\s*(?:address)?\s*[|:]\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i
    );
    if (emMatch) assignIfEmpty(fm, 'email_id', emMatch[1]);
  }

  // 4. Places to be Visited
  if (!fm.places_visited) {
    const pvMatch = rawText.match(
      /Places?\s+(?:likely\s+)?(?:to\s+be\s+)?visit(?:ed)?(?:\s+in\s+India)?\s*[|:]?\s*([^|\n\r]+)/i
    );
    const pvNextLine = rawText.match(
      /Places?\s+(?:likely\s+)?(?:to\s+be\s+)?visit(?:ed)?(?:\s+in\s+India)?[^\n\r]*[\r\n]+\s*\|?\s*([^|\n\r]+)/i
    );
    const pvValue = (pvMatch?.[1] || pvNextLine?.[1])
      ?.replace(/\s+/g, ' ')
      .trim();
    if (pvValue && !/^(?:in\s+india|india)$/i.test(pvValue)) {
      assignIfEmpty(fm, 'places_visited', pvValue);
    }
  }

  // 5. Countries visited in last 10 years
  if (!fm.country_visited) {
    const cvMatch = rawText.match(
      /Countries\s+visited\s+in\s+last\s+10\s+years[^\n\r|]*[|:]?\s*([^|\n\r]+)/i
    );
    const cvNextLine = rawText.match(
      /Countries\s+visited\s+in\s+last\s+10\s+years[^\n\r]*[\r\n]+\s*\|?\s*([^|\n\r]+)/i
    );
    const cvValue = (cvMatch?.[1] || cvNextLine?.[1])
      ?.replace(/\s+/g, ' ')
      .trim();
    if (cvValue) assignIfEmpty(fm, 'country_visited', cvValue);
  }

  // 6. Previous Visit Details
  const prevVisitedMatch = rawText.match(
    /Have\s+You\s+Ever\s+visited\s+India\s*\??\s*[|:]?\s*(YES|NO)/i
  );
  if (prevVisitedMatch) {
    const ans = prevVisitedMatch[1].toUpperCase();
    assignIfEmpty(fm, 'visited_india_before', ans);
    if (ans === 'YES') {
      assignIfEmpty(fm, 'old_visa_flag', 'Y');
      assignIfEmpty(fm, 'old_visa_flag1', 'true');
      fm.old_visa_flag2 = '';
    } else {
      assignIfEmpty(fm, 'old_visa_flag', 'N');
      assignIfEmpty(fm, 'old_visa_flag2', 'true');
      fm.old_visa_flag1 = '';
    }
  }

  if (!fm.old_visa_no) {
    const oldVisaMatch = rawText.match(/Visa\s+Number\s*[|:]?\s*([A-Z0-9]+)/i);
    if (oldVisaMatch) assignIfEmpty(fm, 'old_visa_no', oldVisaMatch[1]);
  }
  if (!fm.visited_city) {
    const oldCityMatch = rawText.match(/Cities\s+in\s+India\s+Visited\s*[|:]?\s*([^|\n\r]+)/i);
    if (oldCityMatch) assignIfEmpty(fm, 'visited_city', oldCityMatch[1]);
  }
  if (!fm.oldvisaissueplace) {
    const oldPlaceMatch = rawText.match(/Visa\s+Issued\s+Place\s*[|:]?\s*([^|\n\r]+)/i);
    if (oldPlaceMatch) assignIfEmpty(fm, 'oldvisaissueplace', oldPlaceMatch[1]);
  }
  if (!fm.oldvisaissuedate) {
    const oldDateMatch = rawText.match(
      /Date\s+of\s+Issue\s*[|:]?\s*(\d{1,2}-[A-Z]{3}-\d{4}|\d{1,2}\/\d{1,2}\/\d{4})/i
    );
    if (oldDateMatch) assignIfEmpty(fm, 'oldvisaissuedate', oldDateMatch[1]);
  }

  // If previous visa info exists, ensure visited_india_before is YES
  if (
    fm.old_visa_no ||
    fm.oldvisaissuedate ||
    fm.visited_city ||
    fm.oldvisaissueplace ||
    fm.prv_visit_add1
  ) {
    fm.visited_india_before = 'YES';
    fm.old_visa_flag = 'Y';
    fm.old_visa_flag1 = 'true';
    fm.old_visa_flag2 = '';
  }

  // 7. References
  if (!fm.nameofsponsor_ind || !fm.nameofsponsor_msn) {
    const refNameMatch = rawText.match(/Name\s*\|\s*([^|\n\r]+?)\s*\|\s*([^|\n\r]+)/i);
    if (refNameMatch) {
      if (!fm.nameofsponsor_ind) assignIfEmpty(fm, 'nameofsponsor_ind', refNameMatch[1]);
      if (!fm.nameofsponsor_msn) assignIfEmpty(fm, 'nameofsponsor_msn', refNameMatch[2]);
    }
  }
  if (!fm.add1ofsponsor_ind || !fm.add1ofsponsor_msn) {
    const refAddMatch = rawText.match(/Address\s*\|\s*([^|\n\r]+?)\s*\|\s*([^|\n\r]+)/i);
    if (refAddMatch) {
      if (!fm.add1ofsponsor_ind) assignIfEmpty(fm, 'add1ofsponsor_ind', refAddMatch[1]);
      if (!fm.add1ofsponsor_msn) assignIfEmpty(fm, 'add1ofsponsor_msn', refAddMatch[2]);
    }
  }
  if (!fm.phoneofsponsor_ind || !fm.phoneofsponsor_msn) {
    const refPhoneMatch = rawText.match(/Phone(?:\s*Number)?\s*\|\s*([^|\n\r]+?)\s*\|\s*([^|\n\r]+)/i);
    if (refPhoneMatch) {
      if (!fm.phoneofsponsor_ind) assignIfEmpty(fm, 'phoneofsponsor_ind', refPhoneMatch[1]);
      if (!fm.phoneofsponsor_msn) assignIfEmpty(fm, 'phoneofsponsor_msn', refPhoneMatch[2]);
    }
  }

  // 8. Hotel / Place of Stay
  if (!fm.place_of_stay1) {
    const hotelMatch = rawText.match(
      /1\s*\|\s*([^|\n\r]+?)\s*\|\s*([^|\n\r]+?)\s*\|\s*([^|\n\r]+?)\s*\|\s*([0-9+,]+)/i
    );
    if (hotelMatch) {
      assignIfEmpty(fm, 'place_of_stay1', hotelMatch[1]);
      assignIfEmpty(fm, 'pos_address1', hotelMatch[2]);
      const stateDistrict = hotelMatch[3].trim();
      if (stateDistrict) {
        const inferred = inferIndianStateAndDistrictFromTexts([stateDistrict, fm.pos_address1]);
        if (inferred.state) assignIfEmpty(fm, 'pos_state_id1', inferred.state);
        if (inferred.district) assignIfEmpty(fm, 'pos_dist_id1', inferred.district);
      }
      assignIfEmpty(fm, 'pos_phone1', hotelMatch[4].replace(/[, ]+$/, ''));
    }
  }
}

/**
 * Parses an Indian Visa Webfile PDF locally via `pdfjs-dist` in < 400ms
 * without calling Gemini API. Returns null if the PDF is scanned/image-only or
 * doesn't contain enough extractable structured fields (caller falls back to Gemini).
 */
export async function tryParseWebfilePdfLocally(
  file: File
): Promise<Partial<TSProfile> | null> {
  if (typeof document === 'undefined') return null;

  ensurePdfWorkerConfigured();

  const buffer = await file.arrayBuffer();
  // Keep an un-detached byte copy for pdfDataUrl encoding (pdfjs-dist worker transfers its input buffer).
  const rawBytesForDataUrl =
    file.size <= 4 * 1024 * 1024 ? new Uint8Array(buffer.slice(0)) : null;

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
  });

  try {
    const pdf = await loadingTask.promise;
    try {
      const { rows, textRows, rawText } = await extractPdfRows(pdf);

      if (rawText.trim().length < 120) {
        return null; // Scanned / image-only PDF
      }

      const looksLikeWebfile =
        /indian\s*(?:visa|mission)|online\s+visa\s+application|web\s*file|application\s*id|\bbgd[dcrsk][a-z0-9]{6,}\b|reference.*india|details\s+of\s+visa/i.test(
          rawText
        );
      if (!looksLikeWebfile) {
        return null;
      }

      const fm: Record<string, string> = {};
      let webFileNumber = '';

      // Global BGD Webfile ID detection
      const bgdMatch = rawText.match(/\b(BGD[DCRSK][A-Z0-9]{6,16})\b/i);
      if (bgdMatch?.[1]) {
        webFileNumber = bgdMatch[1].toUpperCase();
      }

      let currentSection: PdfSection = 'general';
      let dualFamilyHeaderActive = false;

      // Helper to find preceding town/city cell before a family row
      function findPrecedingPlace(rowIdx: number): string {
        for (let i = rowIdx - 1; i >= Math.max(0, rowIdx - 3); i -= 1) {
          const prevRow = rows[i];
          if (prevRow.cells.length === 1) {
            const text = prevRow.cells[0].text.trim();
            if (
              !detectSectionFromText(text) &&
              !/web registration|printed on|signature|paste your|page \d/i.test(text) &&
              text.length < 50
            ) {
              return text;
            }
          }
        }
        return '';
      }

      for (let rIdx = 0; rIdx < rows.length; rIdx += 1) {
        const row = rows[rIdx];
        const midX = row.pageWidth * 0.48;

        // Detect section headers
        const rowJoined = normalizeQuotes(row.cells.map((c) => c.text).join(' '));
        if (/father'?s?\s+details/i.test(rowJoined) && /mother'?s?\s+details/i.test(rowJoined)) {
          currentSection = 'father';
          dualFamilyHeaderActive = true;
          continue;
        }

        if (row.cells.length === 1) {
          const nextSection = detectSectionFromText(row.cells[0].text);
          if (nextSection) {
            currentSection = nextSection;
            dualFamilyHeaderActive = false;
            continue;
          }
        } else {
          // Multi-cell header row check (all cells look like headers)
          const secHits = row.cells
            .map((c) => detectSectionFromText(c.text))
            .filter((s): s is PdfSection => s !== null);
          if (secHits.length > 0 && row.cells.every((c) => detectSectionFromText(c.text) !== null)) {
            currentSection = secHits[0];
            dualFamilyHeaderActive = false;
            continue;
          }
          const joinedSec = detectSectionFromText(rowJoined);
          if (joinedSec) {
            currentSection = joinedSec;
            dualFamilyHeaderActive = false;
            continue;
          }
        }

        const firstCellClean = cleanLabel(row.cells[0]?.text ?? '');

        // D. Family Details Table: Relation | Name | Nationality | Prev. Nationality | Place/Country of Birth
        if (firstCellClean === "father's" || firstCellClean === 'father') {
          currentSection = 'father';
          if (row.cells[1]) assignIfEmpty(fm, 'fthrname', row.cells[1].text);
          if (row.cells[2]) assignIfEmpty(fm, 'father_nationality', row.cells[2].text);
          if (row.cells[3]) assignIfEmpty(fm, 'father_previous_nationality', row.cells[3].text);
          const precedingPlace = findPrecedingPlace(rIdx);
          if (row.cells[4]) {
            const [pob, cob] = splitPlaceAndCountry(row.cells[4].text);
            assignIfEmpty(fm, 'father_place_of_birth', pob || precedingPlace);
            assignIfEmpty(fm, 'father_country_of_birth', cob || row.cells[4].text);
          } else if (precedingPlace) {
            assignIfEmpty(fm, 'father_place_of_birth', precedingPlace);
          }
          continue;
        }
        if (firstCellClean === "mother's" || firstCellClean === 'mother') {
          currentSection = 'mother';
          if (row.cells[1]) assignIfEmpty(fm, 'mother_name', row.cells[1].text);
          if (row.cells[2]) assignIfEmpty(fm, 'mother_nationality', row.cells[2].text);
          if (row.cells[3]) assignIfEmpty(fm, 'mother_previous_nationality', row.cells[3].text);
          const precedingPlace = findPrecedingPlace(rIdx);
          if (row.cells[4]) {
            const [pob, cob] = splitPlaceAndCountry(row.cells[4].text);
            assignIfEmpty(fm, 'mother_place_of_birth', pob || precedingPlace);
            assignIfEmpty(fm, 'mother_country_of_birth', cob || row.cells[4].text);
          } else if (precedingPlace) {
            assignIfEmpty(fm, 'mother_place_of_birth', precedingPlace);
          }
          continue;
        }
        if (firstCellClean === 'spouse') {
          currentSection = 'spouse';
          if (row.cells[1]) assignIfEmpty(fm, 'spouse_name', row.cells[1].text);
          if (row.cells[2]) assignIfEmpty(fm, 'spouse_nationality', row.cells[2].text);
          if (row.cells[3]) assignIfEmpty(fm, 'spouse_previous_nationality', row.cells[3].text);
          const precedingPlace = findPrecedingPlace(rIdx);
          if (row.cells[4]) {
            const [pob, cob] = splitPlaceAndCountry(row.cells[4].text);
            assignIfEmpty(fm, 'spouse_place_of_birth', pob || precedingPlace);
            assignIfEmpty(fm, 'spouse_country_of_birth', cob || row.cells[4].text);
          } else if (precedingPlace) {
            assignIfEmpty(fm, 'spouse_place_of_birth', precedingPlace);
          }
          continue;
        }

        // I. Details of Two Reference Table: [Label] | In India | In BANGLADESH
        if (currentSection === 'ref_india' || currentSection === 'ref_home') {
          if (firstCellClean === 'name' && row.cells.length >= 2) {
            assignIfEmpty(fm, 'nameofsponsor_ind', row.cells[1].text);
            if (row.cells[2]) assignIfEmpty(fm, 'nameofsponsor_msn', row.cells[2].text);
            continue;
          }
          if (firstCellClean === 'address' && row.cells.length >= 2) {
            // Store as first address line; continuation rows may appear before/after this row in PDF coords.
            const pushRefLine = (side: 'ind' | 'msn', text: string) => {
              const t = cleanValue(text);
              if (!t) return;
              const key = `_ref_${side}_lines` as const;
              (fm as any)[key] = ((fm as any)[key] ? `${(fm as any)[key]}\n` : '') + t;
            };
            pushRefLine('ind', row.cells[1].text);
            if (row.cells[2]) pushRefLine('msn', row.cells[2].text);
            continue;
          }
          if (/^phone(?:\s*number)?/i.test(firstCellClean) && row.cells.length >= 2) {
            assignIfEmpty(fm, 'phoneofsponsor_ind', row.cells[1].text);
            if (row.cells[2]) assignIfEmpty(fm, 'phoneofsponsor_msn', row.cells[2].text);
            continue;
          }

          // Continuation lines for the reference address block (multi-line addresses).
          // Rows here have no "Name/Address/Phone" label; they carry India and/or Bangladesh address fragments.
          const isRefContinuation =
            firstCellClean !== 'name' &&
            !/^address\b/.test(firstCellClean) &&
            !/^phone/.test(firstCellClean) &&
            !/^in india\b/.test(firstCellClean) &&
            !/^in bangladesh\b/.test(firstCellClean) &&
            !detectSectionFromText(rowJoined);

          if (isRefContinuation) {
            const pushRefLine = (side: 'ind' | 'msn', text: string) => {
              const t = cleanValue(text);
              if (!t) return;
              const key = `_ref_${side}_lines` as const;
              (fm as any)[key] = ((fm as any)[key] ? `${(fm as any)[key]}\n` : '') + t;
            };

            if (row.cells.length === 1) {
              const only = row.cells[0];
              // Decide column by x position (India column starts ~150, Bangladesh ~290/300)
              if (only.xStart < row.pageWidth * 0.42) {
                pushRefLine('ind', only.text);
              } else {
                pushRefLine('msn', only.text);
              }
              continue;
            }

            if (row.cells.length >= 2) {
              // Typical: [India continuation] [Bangladesh continuation]
              // But be defensive: if first cell is far right it's actually BD only.
              if (row.cells[0].xStart >= row.pageWidth * 0.42) {
                pushRefLine('msn', row.cells[0].text);
                if (row.cells[1]) pushRefLine('msn', row.cells[1].text);
              } else {
                pushRefLine('ind', row.cells[0].text);
                if (row.cells[1]) pushRefLine('msn', row.cells[1].text);
              }
              continue;
            }
          }
        }

        // H. Address of Place of Stay / Hotel Table: [1] | [Hotel Name] | [Address] | [State/District] | [Phone]
        if (currentSection === 'stay_hotel' || /address of place of stay/i.test(rawText)) {
          if (/^[1-4]$/.test(firstCellClean) && row.cells.length >= 3) {
            assignIfEmpty(fm, 'place_of_stay1', row.cells[1].text);
            assignIfEmpty(fm, 'pos_address1', row.cells[2].text);
            if (row.cells[3]) {
              const loc = inferIndianStateAndDistrictFromTexts([row.cells[3].text, row.cells[2].text]);
              if (loc.state) assignIfEmpty(fm, 'pos_state_id1', loc.state);
              if (loc.district) assignIfEmpty(fm, 'pos_dist_id1', loc.district);
            }
            if (row.cells[4]) {
              assignIfEmpty(fm, 'pos_phone1', row.cells[4].text.replace(/[, ]+$/, ''));
            }
            continue;
          }
        }

        // Section C: Contact Details & Addresses
        if (firstCellClean === 'present' || firstCellClean === 'present address') {
          currentSection = 'present_address';
          if (row.cells[1]) {
            let add1 = row.cells[1].text;
            const trailingPhone = add1.match(/\s+Phone(?:\s*No\.?)?$/i);
            if (trailingPhone) {
              add1 = add1.slice(0, trailingPhone.index).trim();
            }
            assignIfEmpty(fm, 'pres_add1', add1);
          }
          if (row.cells[2] && /^[0-9+ ]+$/.test(row.cells[2].text.trim())) {
            assignIfEmpty(fm, 'pres_phone', row.cells[2].text.trim());
          }
          for (let i = 2; i < row.cells.length; i += 1) {
            if (/phone\s*(?:no)?/i.test(cleanLabel(row.cells[i].text)) && row.cells[i + 1]) {
              assignIfEmpty(fm, 'pres_phone', row.cells[i + 1].text);
              break;
            }
          }
          continue;
        }
        if (firstCellClean === 'address' && currentSection === 'present_address') {
          if (row.cells[1] && fm.pres_add1 && !fm.pres_add2) {
            let add2 = row.cells[1].text.replace(/\s+(?:Mobile|Cell)(?:\s*\/Cell\s*No|\s*No)?$/i, '').trim();
            assignIfEmpty(fm, 'pres_add2', add2);
          }
          for (let i = 1; i < row.cells.length; i += 1) {
            if (/mobile|cell\s*no/i.test(cleanLabel(row.cells[i].text)) && row.cells[i + 1]) {
              assignIfEmpty(fm, 'mobile', row.cells[i + 1].text);
              break;
            }
          }
          continue;
        }
        // Row 3 of Present Address: DHAKA, BANGLADESH 1205 | Email address | ...
        if (currentSection === 'present_address' && !fm.state_name) {
          const cityCountryPinMatch = row.cells[0]?.text.match(/^([A-Za-z\s]+),\s*([A-Za-z\s]+)\s+(\d{4,6})?$/);
          if (cityCountryPinMatch) {
            assignIfEmpty(fm, 'state_name', cityCountryPinMatch[1].trim());
            assignIfEmpty(fm, 'pres_country', cityCountryPinMatch[2].trim());
            if (cityCountryPinMatch[3]) {
              assignIfEmpty(fm, 'pincode', cityCountryPinMatch[3].trim());
            }
            for (let i = 1; i < row.cells.length; i += 1) {
              if (/email/i.test(cleanLabel(row.cells[i].text)) && row.cells[i + 1]) {
                assignIfEmpty(fm, 'email_id', row.cells[i + 1].text);
                break;
              }
            }
            continue;
          }
        }
        if (firstCellClean === 'permanent' || firstCellClean === 'permanent address') {
          currentSection = 'permanent_address';
          if (row.cells[1]) assignIfEmpty(fm, 'perm_address1', row.cells[1].text);
          continue;
        }
        if (firstCellClean === 'address' && currentSection === 'permanent_address') {
          if (row.cells[1] && fm.perm_address1 && !fm.perm_address2) {
            assignIfEmpty(fm, 'perm_address2', row.cells[1].text);
          }
          continue;
        }
        // Row 6 of Address Details: CUMILLA (District / State for Permanent Address)
        if (currentSection === 'permanent_address' && !fm.perm_address3 && row.cells.length === 1) {
          const lineText = row.cells[0].text.trim();
          if (!detectSectionFromText(lineText) && lineText.length < 50) {
            assignIfEmpty(fm, 'perm_address3', lineText);
            continue;
          }
        }

        // Previous visit Have You Ever visited India ?
        if (/have you ever visited india/i.test(firstCellClean) || /have you ever visited india/i.test(rowJoined)) {
          currentSection = 'prev_visit';
          const match = rowJoined.match(/have you ever visited india\s*\??\s*(YES|NO)/i);
          if (match) {
            const ans = match[1].toUpperCase();
            assignIfEmpty(fm, 'visited_india_before', ans);
            if (ans === 'YES') {
              assignIfEmpty(fm, 'old_visa_flag', 'Y');
              assignIfEmpty(fm, 'old_visa_flag1', 'true');
              fm.old_visa_flag2 = '';
            } else {
              assignIfEmpty(fm, 'old_visa_flag', 'N');
              assignIfEmpty(fm, 'old_visa_flag2', 'true');
              fm.old_visa_flag1 = '';
            }
          }
          continue;
        }

        // Nationality by Birth / Naturalization
        if (/nationality by birth/i.test(rowJoined) || /naturalization/i.test(rowJoined)) {
          if (/by birth/i.test(rowJoined)) {
            assignIfEmpty(fm, 'nationality_by', 'BY BIRTH');
          } else if (/naturalization/i.test(rowJoined) && !/nationality by birth/i.test(rowJoined)) {
            assignIfEmpty(fm, 'nationality_by', 'NATURALIZATION');
          }
        }

        // Countries visited in last 10 years
        if (/countries visited in last 10 years/i.test(firstCellClean) || /countries visited in last 10 years/i.test(rowJoined)) {
          const match = rowJoined.match(/countries visited in last 10 years\s*[:|]?\s*([^\n\r]+)/i);
          if (match && match[1].trim()) {
            assignIfEmpty(fm, 'country_visited', match[1].trim());
            continue;
          }
        }

        // Places to be Visited
        if (/places to be visited/i.test(firstCellClean) || /places to be visited/i.test(rowJoined)) {
          const match = rowJoined.match(/places to be visited\s*[:|]?\s*([^\n\r]+)/i);
          if (match && match[1].trim()) {
            assignIfEmpty(fm, 'places_visited', match[1].trim());
            continue;
          }
        }

        for (let cIdx = 0; cIdx < row.cells.length; cIdx += 1) {
          const cell = row.cells[cIdx];
          const side: 'left' | 'right' = cell.xStart < midX ? 'left' : 'right';

          // Allow inline section switch if a standalone cell starts with section title
          const inlineSec = detectSectionFromText(cell.text);
          if (inlineSec && cIdx === row.cells.length - 1) {
            currentSection = inlineSec;
            dualFamilyHeaderActive = false;
            continue;
          }

          // Case 1: Inline "Label: Value" inside single cell
          const inlineSplit = splitInlineLabelValue(cell.text);
          if (inlineSplit) {
            const targetKey = mapExplicitOrContextualLabel(
              inlineSplit.label,
              currentSection,
              side,
              dualFamilyHeaderActive
            );
            if (targetKey === 'ivac.webFileNumber') {
              const idMatch = inlineSplit.value.match(/\b(BGD[A-Z0-9]{6,18})\b/i);
              if (idMatch?.[1] && !webFileNumber) {
                webFileNumber = idMatch[1].toUpperCase();
              }
            } else if (targetKey && targetKey !== 'skip') {
              assignIfEmpty(fm, targetKey, inlineSplit.value);
              continue;
            }
          }

          // Case 2: Label cell followed by adjacent value cell on the same row
          const targetKey = mapExplicitOrContextualLabel(
            cell.text,
            currentSection,
            side,
            dualFamilyHeaderActive
          );
          if (!targetKey || targetKey === 'skip') continue;

          const nextCell = row.cells[cIdx + 1];
          const nextLooksLikeLabel = nextCell
            ? mapExplicitOrContextualLabel(
                nextCell.text,
                currentSection,
                nextCell.xStart < midX ? 'left' : 'right',
                dualFamilyHeaderActive
              ) !== null
            : false;

          let resolvedVal = '';
          if (nextCell && !nextLooksLikeLabel) {
            resolvedVal = nextCell.text;
            cIdx += 1; // consume value cell
          } else if (rIdx + 1 < rows.length) {
            // Case 3: Header-above-value stacked cell at similar X on immediately following row
            // (or single-cell row where the value cell sits in the right-hand column on the next line)
            const nextRow = rows[rIdx + 1];
            const alignedBelow =
              nextRow.cells.find(
                (below) => Math.abs(below.xStart - cell.xStart) <= 32
              ) ??
              (row.cells.length === 1 && nextRow.cells.length === 1 && nextRow.cells[0].xStart >= cell.xStart - 32
                ? nextRow.cells[0]
                : undefined);
            if (
              alignedBelow &&
              !mapExplicitOrContextualLabel(
                alignedBelow.text,
                currentSection,
                alignedBelow.xStart < midX ? 'left' : 'right',
                dualFamilyHeaderActive
              ) &&
              !detectSectionFromText(alignedBelow.text)
            ) {
              resolvedVal = alignedBelow.text;
            }
          }

          if (!resolvedVal) continue;

          if (targetKey === 'ivac.webFileNumber') {
            const idMatch = resolvedVal.match(/\b(BGD[A-Z0-9]{6,18})\b/i);
            if (idMatch?.[1] && !webFileNumber) {
              webFileNumber = idMatch[1].toUpperCase();
            } else if (/^[A-Z0-9]{8,20}$/i.test(resolvedVal) && !webFileNumber) {
              webFileNumber = resolvedVal.toUpperCase();
            }
          } else {
            assignIfEmpty(fm, targetKey, resolvedVal);
          }
        }
      }

      // Materialize multi-line reference address continuations captured during row parsing.
      const refIndLines = (((fm as any)._ref_ind_lines as string) || '')
        .split('\n')
        .map((s) => cleanValue(s))
        .filter(Boolean);
      const refMsnLines = (((fm as any)._ref_msn_lines as string) || '')
        .split('\n')
        .map((s) => cleanValue(s))
        .filter(Boolean);
      delete (fm as any)._ref_ind_lines;
      delete (fm as any)._ref_msn_lines;

      const joinLines = (parts: string[]) => parts.join(', ').replace(/\s+,/g, ',').replace(/,\s*,/g, ',').trim();

      if (refIndLines.length > 0) {
        // Preserve order as seen: address-row value first, then continuation rows in reading order.
        const indAll = [fm.add1ofsponsor_ind, ...refIndLines].map((s) => cleanValue(s || '')).filter(Boolean);
        const last = indAll[indAll.length - 1] || '';
        const secondLast = indAll.length > 1 ? indAll[indAll.length - 2] : '';

        // User rule for India reference: last line = state, second last = district.
        // Infer state from last line first; infer district from second-last line first.
        const stateInferred = inferIndianStateAndDistrictFromTexts(
          [last, fm.add2ofsponsor_ind || '', ...indAll.slice().reverse()],
          fm.stateofsponsor_ind
        );
        const districtInferred = inferIndianStateAndDistrictFromTexts(
          [secondLast, last, fm.add2ofsponsor_ind || '', fm.add1ofsponsor_ind || ''],
          stateInferred.state || fm.stateofsponsor_ind
        );

        const resolvedState = stateInferred.state || fm.stateofsponsor_ind || cleanValue(last);
        const resolvedDistrict = districtInferred.district || fm.districtofsponsor_ind || cleanValue(secondLast);
        if (resolvedState) fm.stateofsponsor_ind = resolvedState;
        if (resolvedDistrict) fm.districtofsponsor_ind = resolvedDistrict;

        // Split address lines into Address 1 / Address 2 for the form.
        // Keep street/area in Address 1; keep the city/district line in Address 2 when possible.
        if (indAll.length >= 3) {
          fm.add1ofsponsor_ind = joinLines(indAll.slice(0, -2));
          fm.add2ofsponsor_ind = cleanValue(indAll[indAll.length - 2]);
        } else if (indAll.length === 2) {
          fm.add1ofsponsor_ind = cleanValue(indAll[0]);
          fm.add2ofsponsor_ind = cleanValue(indAll[1]);
        } else {
          fm.add1ofsponsor_ind = joinLines(indAll);
        }
      } else if (fm.add1ofsponsor_ind) {
        // Even without continuation rows, try to infer missing state/district from address text.
        const inferredInd = inferIndianStateAndDistrictFromTexts(
          [fm.add2ofsponsor_ind || '', fm.add1ofsponsor_ind],
          fm.stateofsponsor_ind
        );
        if (!fm.stateofsponsor_ind && inferredInd.state) fm.stateofsponsor_ind = inferredInd.state;
        if (!fm.districtofsponsor_ind && inferredInd.district) fm.districtofsponsor_ind = inferredInd.district;
      }

      if (refMsnLines.length > 0) {
        const msnAll = [fm.add1ofsponsor_msn, ...refMsnLines].filter(Boolean) as string[];
        // For Bangladesh reference, keep Address 1 as the first line(s) and Address 2 as the last line (often city/postal).
        if (msnAll.length > 1) {
          fm.add1ofsponsor_msn = cleanValue(msnAll[0]);
          const rest = msnAll.slice(1).map(cleanValue).filter(Boolean);
          if (rest.length > 0) {
            // if last looks like a postal/city line, store as add2; otherwise join into add1
            const last = rest[rest.length - 1];
            const lastLooksLikeCityPostal = /\b\d{4,}\b/.test(last) || /^[A-Z\s-]+$/i.test(last);
            if (lastLooksLikeCityPostal) {
              const mid = rest.slice(0, -1);
              if (mid.length) fm.add1ofsponsor_msn = joinLines([fm.add1ofsponsor_msn, ...mid]);
              if (!fm.add2ofsponsor_msn) fm.add2ofsponsor_msn = last;
              else fm.add2ofsponsor_msn = joinLines([fm.add2ofsponsor_msn, last]);
            } else {
              fm.add1ofsponsor_msn = joinLines([fm.add1ofsponsor_msn, ...rest]);
            }
          }
        } else {
          fm.add1ofsponsor_msn = joinLines(msnAll);
        }
      }

      // Fill any remaining fields from full document text
      extractWebfileFromRawText(rawText, fm);

      // The standard A-K form is read by table position and overrides the guesses above
      Object.assign(fm, readStandardWebfile(textRows) ?? {});

      // Derive mission_code from Webfile ID prefix if not explicitly extracted
      if (!fm.mission_code && webFileNumber) {
        const prefix4 = webFileNumber.slice(0, 4).toUpperCase();
        if (['BGDD', 'BGDC', 'BGDR', 'BGDS', 'BGDK'].includes(prefix4)) {
          fm.mission_code = prefix4;
        }
      }

      // Default Step 1 country/nationality fallbacks for Bangladeshi Webfiles
      const isBgdWebfile =
        webFileNumber.startsWith('BGD') ||
        (fm.mission_code || '').toUpperCase().startsWith('BGD') ||
        /HIGH COMMISSION OF INDIA[\s\S]{0,80}BANGLADESH/i.test(rawText);
      if (!fm.visa_country_code && isBgdWebfile) {
        fm.visa_country_code = 'BGD';
      }
      if (!fm.nationality_code && isBgdWebfile) {
        fm.nationality_code = 'BGD';
      }

      // Explicitly enforce 'BY BIRTH' if printed on document
      if (!fm.nationality_by || fm.nationality_by.toUpperCase() === 'NATURALIZATION') {
        if (/nationality by birth.*?by birth/i.test(rawText) || /\bBY BIRTH\b/i.test(rawText)) {
          fm.nationality_by = 'BY BIRTH';
        }
      }

      // Default Address & Country fallbacks for Bangladeshi Webfiles
      if (!fm.pres_country && (fm.nationality_code === 'BANGLADESH' || /BGD/i.test(rawText))) {
        fm.pres_country = 'BANGLADESH';
      }
      if (!fm.isd_code1 && fm.pres_country === 'BANGLADESH') {
        fm.isd_code1 = '880';
      }
      if (!fm.state_name && fm.pres_add2) {
        fm.state_name = fm.pres_add2;
      }
      if (fm.spouse_name && !fm.marital_status) {
        fm.marital_status = 'MARRIED';
      }

      // Synchronize Business Visa Indian Company with Reference in India
      if (fm.business_company_ind) {
        if (!fm.nameofsponsor_ind) {
          fm.nameofsponsor_ind = fm.business_company_ind;
        }
        if (!fm.add1ofsponsor_ind && fm.business_address_ind) {
          fm.add1ofsponsor_ind = fm.business_address_ind;
        }
        if (!fm.phoneofsponsor_ind && fm.business_phone_ind) {
          fm.phoneofsponsor_ind = fm.business_phone_ind;
        }
      } else if (
        (fm.visa_service_id === '3' || /business/i.test(fm.purpose || '')) &&
        fm.nameofsponsor_ind
      ) {
        fm.business_company_ind = fm.nameofsponsor_ind;
        if (fm.add1ofsponsor_ind && !fm.business_address_ind) {
          fm.business_address_ind = fm.add1ofsponsor_ind;
        }
        if (fm.phoneofsponsor_ind && !fm.business_phone_ind) {
          fm.business_phone_ind = fm.phoneofsponsor_ind;
        }
      }

      // Check sufficiency threshold so thin/incomplete PDFs gracefully fall back to Gemini
      const coreFields: Array<keyof FieldMap> = [
        'surname',
        'givenName',
        'passport_no',
        'dob',
        'fthrname',
        'mother_name',
        'email_id',
        'mobile',
        'pres_add1',
        'visa_service_id',
        'nameofsponsor_ind',
        'business_company_ind',
        'place_of_stay1',
      ];
      const populatedCoreCount =
        coreFields.filter((k) => Boolean(fm[k]?.trim())).length +
        (webFileNumber ? 1 : 0);

      const hasMinimumIdentity =
        Boolean(fm.passport_no) || Boolean(fm.surname && fm.givenName);

      if (populatedCoreCount < 4 || !hasMinimumIdentity) {
        return null;
      }

      // Extract the original portrait photo directly from the already-loaded PDF
      // (no 2Ã—2 normalization; that happens only when uploading to the portal).
      const photoDataUrl = await extractOriginalPhotoFromLoadedPdf(pdf, undefined);

      let pdfDataUrl: string | undefined;
      if (rawBytesForDataUrl) {
        let bin = '';
        const chunk = 0x8000;
        for (let i = 0; i < rawBytesForDataUrl.length; i += chunk) {
          bin += String.fromCharCode(...rawBytesForDataUrl.subarray(i, i + chunk));
        }
        pdfDataUrl = `data:application/pdf;base64,${btoa(bin)}`;
      }

      const rawStructured: Record<string, unknown> = {
        lastMission: fm.mission_code || '',
        fieldMap: fm,
        ivac: {
          webFileNumber,
        },
      };

      return sanitizeExtractedPartial(rawStructured, file.name, 'pdf', {
        photo: photoDataUrl,
        passportPdf: pdfDataUrl,
      });
    } finally {
      await pdf.cleanup();
    }
  } catch (err) {
    console.warn('[VisaDesk] Local Webfile PDF parser skipped:', err);
    return null;
  } finally {
    await loadingTask.destroy();
  }
}


