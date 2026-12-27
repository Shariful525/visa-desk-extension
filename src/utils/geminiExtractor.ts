import { PASSPORT_AI_ENABLED } from './buildFlags';
import {
  createEmptyFieldMap,
  createEmptyProfile,
  FieldMap,
  TSProfile,
} from '../types/profile';
import {
  canonicalizeIndianDistrict,
  canonicalizeIndianState,
  derivePlaceOfStayFromFieldMap,
  inferIndianStateAndDistrictFromTexts,
  stripTrailingIndianLocation,
} from './placeOfStay';
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODEL_FALLBACKS,
  mergeProfileUpdates,
  normalizeGeminiModelId,
} from './storage';
import {
  extractPhotoFromDocumentFile,
  parsePhotoBoundingBox,
} from './photoExtractor';
import { ensureSquarePortalPhotoDataUrl } from './photoDownload';
import { tryParseWebfilePdfLocally } from './webfilePdfParser';

const GEMINI_INTERACTIONS_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/interactions';

const PRIMARY_SLOW_MODEL_TIMEOUT_MS = 9_000;
const STANDARD_REQUEST_TIMEOUT_MS = 45_000;

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Failed to read file contents.'));
        return;
      }
      resolve(reader.result);
    };
    reader.onerror = () =>
      reject(new Error('FileReader failed while reading file.'));
    reader.readAsDataURL(file);
  });
}

function stripDataUrlPrefix(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}

/**
 * Resizes an uploaded image down to max 720px JPEG for lightweight storage
 * as `profile.photo`. Returns null if canvas resizing fails.
 */
async function resizeImageToJpegDataUrl(
  file: File,
  maxDim = 720,
  quality = 0.78
): Promise<string | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return null;
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', quality);
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function inferMimeType(file: File): string {
  if (file.type && ALLOWED_MIME_TYPES.has(file.type)) {
    return file.type;
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

const MONTHS: Record<string, string> = {
  JAN: '01',
  JANUARY: '01',
  FEB: '02',
  FEBRUARY: '02',
  MAR: '03',
  MARCH: '03',
  APR: '04',
  APRIL: '04',
  MAY: '05',
  JUN: '06',
  JUNE: '06',
  JUL: '07',
  JULY: '07',
  AUG: '08',
  AUGUST: '08',
  SEP: '09',
  SEPT: '09',
  SEPTEMBER: '09',
  OCT: '10',
  OCTOBER: '10',
  NOV: '11',
  NOVEMBER: '11',
  DEC: '12',
  DECEMBER: '12',
};

function normalizeDateDMY(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const val = raw.trim();
  if (!val) return '';

  // DD/MM/YYYY or D-M-YYYY
  const dmySlash = val.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmySlash) {
    const [, d, m, y] = dmySlash;
    return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
  }

  // ISO YYYY-MM-DD
  const iso = val.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/);
  if (iso) {
    const [, y, m, d] = iso;
    return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
  }

  // Passport style "15 AUG 1992" or "15-AUG-1992"
  const textMonth = val
    .toUpperCase()
    .match(/^(\d{1,2})[\s/-]+([A-Z]+)[\s/-]+(\d{4})$/);
  if (textMonth) {
    const [, d, mon, y] = textMonth;
    const mNum = MONTHS[mon];
    if (mNum) {
      return `${d.padStart(2, '0')}/${mNum}/${y}`;
    }
  }

  return val;
}

function toUpperStr(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toUpperCase() : '';
}

function toTrimStr(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim() : '';
}

function normalizeGender(raw: unknown): string {
  const v = toUpperStr(raw);
  if (!v) return '';
  if (v === 'M' || v === 'MALE') return 'M';
  if (v === 'F' || v === 'FEMALE') return 'F';
  if (v === 'X' || v.includes('TRANS') || v === 'OTHER') return 'X';
  return '';
}

function normalizeMissionCode(raw: unknown, webFileNo = ''): string {
  const combined = `${toUpperStr(raw)} ${webFileNo.toUpperCase()}`.trim();
  if (!combined) return '';
  if (combined.includes('BGDD') || combined.includes('DHAKA')) return 'BGDD';
  if (
    combined.includes('BGDC') ||
    combined.includes('CHITTAGONG') ||
    combined.includes('CHATTOGRAM')
  ) {
    return 'BGDC';
  }
  if (combined.includes('BGDR') || combined.includes('RAJSHAHI')) return 'BGDR';
  if (combined.includes('BGDS') || combined.includes('SYLHET')) return 'BGDS';
  if (combined.includes('BGDK') || combined.includes('KHULNA')) return 'BGDK';
  return toUpperStr(raw);
}

function normalizeCountryCode(raw: unknown): string {
  const v = toUpperStr(raw);
  if (!v) return '';
  if (v === 'BANGLADESH') return 'BGD';
  if (v === 'INDIA') return 'IND';
  return v;
}

function normalizeVisaServiceId(raw: unknown): string {
  const v = toUpperStr(raw);
  if (!v) return '';
  if (/^\d+$/.test(v)) return v;
  if (v.includes('MEDICAL ATTENDANT')) return '18';
  if (v.includes('MEDICAL')) return '16';
  if (v.includes('TOURIST')) return '1';
  if (v.includes('BUSINESS')) return '3';
  if (v.includes('EMPLOYMENT')) return '4';
  if (v.includes('STUDENT')) return '6';
  if (v.includes('CONFERENCE')) return '12';
  if (v.includes('DOUBLE')) return '19';
  return v;
}

function normalizeMaritalStatusCode(raw: unknown): string {
  const v = toUpperStr(raw);
  if (!v) return '';
  if (v === '0' || v === '1') return v;
  if (v.includes('MARRIED')) return '0';
  if (v.includes('SINGLE') || v.includes('UNMARRIED')) return '1';
  return v;
}

function normalizeEntries(raw: unknown): string {
  const v = toUpperStr(raw);
  if (!v) return '';
  if (v.includes('MULT')) return 'MULTIPLE';
  if (v.includes('TRIP') || v === '3') return 'TRIPLE';
  if (v.includes('DOUB') || v === '2') return 'DOUBLE';
  if (v.includes('SING') || v === '1') return 'SINGLE';
  return v;
}

function normalizeYesNoBlank(raw: unknown): string {
  if (typeof raw === 'boolean') return raw ? 'YES' : 'NO';
  const v = toUpperStr(raw);
  if (!v) return '';
  if (v === 'Y' || v === 'YES' || v === 'TRUE') return 'YES';
  if (v === 'N' || v === 'NO' || v === 'FALSE') return 'NO';
  return '';
}

function createBlankFieldMapForMerge(): FieldMap {
  const blank = createEmptyFieldMap();
  for (const key of Object.keys(blank) as Array<keyof FieldMap>) {
    blank[key] = '';
  }
  return blank;
}

const EXTRACTION_PROMPT = `
You are an expert OCR and structured document extraction engine for Indian Visa (indianvisa-bangladesh.nic.in / indianvisaonline.gov.in) and IVAC (payment.ivacbd.com) applications, tailored for Bangladesh passports and previously submitted Indian Visa Application PDFs.

Analyze the attached image (passport bio-data page with MRZ) or multi-page PDF (Indian Visa Application form / IVAC receipt) and extract every visible field into the exact JSON schema matching TS Autofill v5.0.4 below.

STRICT RULES:
1. Format ALL dates strictly as "DD/MM/YYYY" (e.g. "09/04/1991"). Never output YYYY-MM-DD or month names.
2. Output UPPERCASE for all portal text fields (names, places, addresses, passport_no, occupation, empname, religion, identity_marks, entrypoint, exitpointprc, sponsors, hospitals). Keep email addresses lowercase.
3. For country codes ("visa_country_code", "nationality_code", "country_birth", "pres_country", "father_nationality", "father_country_of_birth", "mother_nationality", "mother_country_of_birth", "spouse_nationality", "spouse_country_of_birth"), prefer 3-letter ISO codes like "BGD" or "IND".
4. For "mission_code", use "BGDD" (Dhaka), "BGDC" (Chittagong), "BGDR" (Rajshahi), "BGDS" (Sylhet), or "BGDK" (Khulna) if visible or inferable from the BGDD.../BGDC... application ID. Leave "" if unknown.
5. For "visa_service_id", use "1" (TOURIST VISA), "16" (MEDICAL VISA), "3" (BUSINESS VISA), "18" (MEDICAL ATTENDANT VISA), "6" (STUDENT VISA), or leave "" if unknown.
6. For "gender", output ONLY "M", "F", "X", or "".
7. For "marital_status", output "0" for Married, "1" for Single/Unmarried (or exact label like "WIDOW"/"DIVORCED"), or "".
8. For "visa_entry_id", output "SINGLE", "DOUBLE", "TRIPLE", "MULTIPLE", or "".
9. For "nationality_by", output "BY BIRTH", "NATURALIZATION", or "". In Webfile PDFs, the label is "Nationality by Birth/Naturalization" and the selected answer is printed to the right (e.g. "BY BIRTH"). Output "BY BIRTH" when "BY BIRTH" is checked or printed. Never output "NATURALIZATION" when the value is "BY BIRTH".
10. For Yes/No flags ("other_passport", "grandparent_pakistan", "visited_india_before", "visa_refused_before", "military_organization", "saarc_flag"), output ONLY "YES", "NO", or "" (use "" when the document does NOT state or check an answer). If "Have You Ever visited India ?" is YES or if old visa number/date/city is printed, ALWAYS set "visited_india_before" to "YES".
11. Use the MRZ lines at the bottom of a passport page to double-check surname, givenName, passport_no, dob, gender, and passport_expiry_date.
12. Do NOT hallucinate unprinted fields; leave unknown fields as "".
13. Place of Stay / Hotel ("place_of_stay1", "pos_address1", "pos_state_id1", "pos_dist_id1", "pos_email1", "pos_phone1"): Extract from "Address at Place of Stay/Hotel" if printed. When it is printed, use ONLY that block's own values (leave its missing phone/email blank; never mix in the reference's). If NO stay/hotel is printed and the PDF only prints "Reference in India" ("nameofsponsor_ind", "add1ofsponsor_ind", "add2ofsponsor_ind", "stateofsponsor_ind", "districtofsponsor_ind", "phoneofsponsor_ind") or India Hospital/Hotel details, ALSO auto-populate "place_of_stay1" (max 50 chars), "pos_address1" (max 50 chars), "pos_state_id1" (Indian State uppercase, inferred from the address/city if needed), "pos_dist_id1" (Indian District uppercase, inferred from address/city if needed), "pos_phone1" (max 15 chars), and "pos_email1" from Reference in India (or India Hospital).
14. "photoBox": Locate the rectangular applicant portrait headshot photo printed on the document (in Webfile PDFs, typically in the top-right box; in Passport bio-data images, the printed face portrait). Return normalized 0-1000 coordinates {"page": 1, "ymin": 0, "xmin": 0, "ymax": 0, "xmax": 0} tightly enclosing ONLY the portrait photo itself (exclude table borders and surrounding text). Return null if no portrait photo is visible.
15. Business Visa Company in India ("business_company_ind", "business_address_ind", "business_phone_ind", "business_email_ind"): Extract from "Required Detail of BUSINESS VISA" ("Name of the Company in India/Street", "Address", "Phone", "Email"). If "nameofsponsor_ind" is unprinted, ALSO copy the company name, address, and phone into the Reference in India fields.

16. "other_passport": the Webfile PDF prints this as "Any other Passport/Identity Certificate held". Output exactly the printed YES or NO. Fill "other_ppt_*" only when it is YES.
17. "occ_flag": read the heading "G. Profession/Occupation Details : of ...". Output "FATHER", "MOTHER" or "SPOUSE" when it is printed after "of"; output "" when nothing is printed there.
18. "add2ofsponsor_ind": the Webfile PDF appends the district and state to the end of the Reference in India address. Put them ONLY in "districtofsponsor_ind" and "stateofsponsor_ind", never in "add2ofsponsor_ind".
19. "Required Detail of MEDICAL VISA": rows "Hospital Name", "Address", "Doctor Name", "Phone/Fax", "Email ID" are the hospital in INDIA ("hsptNameInd", "hsptAddInd", "docNameInd", "phInd", "emailInd"). Rows starting with "Residence" are the home hospital ("hsptNameMsn", "hsptAddMsn", "docNameMsn", "phMsn", "emailMsn"). "Medical Certificate No" is "medical_cert_no" and "Nature of Illness" is "illness".
20. Medical attendant (M2) Webfiles print the patient under "Required Detail of MEDICAL VISA" as "Dependency Name", "Dependency Date of Birth", "Dependency Nationality", "Dependency Passport No" and "Dependency Application Id". Map them to "dependent_name", "dependent_dob", "dependent_nationality", "dependent_pptno" and "dependent_applicationid". If they are printed and no purpose is printed, output "M2" for "purpose".

Return ONLY valid JSON matching this exact structure:
{
  "name": "",
  "lastMission": "",
  "photoBox": { "page": 1, "ymin": 0, "xmin": 0, "ymax": 0, "xmax": 0 },
  "fieldMap": {
    "visa_country_code": "",
    "mission_code": "",
    "nationality_code": "",
    "visa_service_id": "",
    "purpose": "",
    "surname": "",
    "givenName": "",
    "gender": "",
    "dob": "",
    "birth_place": "",
    "country_birth": "",
    "nic_number": "",
    "identity_marks": "",
    "religion": "",
    "religion_other": "",
    "education": "",
    "nationality_by": "",
    "prev_nationality": "",
    "passport_no": "",
    "passport_issue_place": "",
    "passport_issue_date": "",
    "passport_expiry_date": "",
    "other_ppt_no": "",
    "other_ppt_country": "",
    "other_ppt_issue_place": "",
    "other_ppt_issue_date": "",
    "other_ppt_nat": "",
    "pres_country": "",
    "pres_add1": "",
    "pres_add2": "",
    "state_name": "",
    "pincode": "",
    "pres_phone": "",
    "isd_code1": "",
    "mobile": "",
    "email_id": "",
    "email_re": "",
    "perm_address1": "",
    "perm_address2": "",
    "perm_address3": "",
    "fthrname": "",
    "father_nationality": "",
    "father_previous_nationality": "",
    "father_place_of_birth": "",
    "father_country_of_birth": "",
    "mother_name": "",
    "mother_nationality": "",
    "mother_previous_nationality": "",
    "mother_place_of_birth": "",
    "mother_country_of_birth": "",
    "marital_status": "",
    "spouse_name": "",
    "spouse_nationality": "",
    "spouse_previous_nationality": "",
    "spouse_place_of_birth": "",
    "spouse_country_of_birth": "",
    "grandparent_details": "",
    "duration": "",
    "visa_entry_id": "",
    "jouryney_id": "",
    "entrypoint": "",
    "exitpointprc": "",
    "places_visited": "",
    "places_visited2": "",
    "medical_cert_no": "",
    "hsptNameMsn": "",
    "hsptAddMsn": "",
    "docNameMsn": "",
    "phMsn": "",
    "emailMsn": "",
    "hsptNameInd": "",
    "hsptAddInd": "",
    "docNameInd": "",
    "phInd": "",
    "emailInd": "",
    "illness": "",
    "dependent_name": "",
    "dependent_dob": "",
    "dependent_nationality": "",
    "dependent_pptno": "",
    "dependent_applicationid": "",
    "dependent_passport_no": "",
    "dependent_appl_id": "",
    "prv_visit_add1": "",
    "prv_visit_add2": "",
    "prv_visit_add3": "",
    "visited_city": "",
    "old_visa_no": "",
    "old_visa_type_id": "",
    "oldvisaissueplace": "",
    "oldvisaissuedate": "",
    "country_visited": "",
    "refuse_details": "",
    "occupation": "",
    "occupationOther": "",
    "occ_flag": "",
    "empdesignation": "",
    "empname": "",
    "empaddress": "",
    "empphone": "",
    "previous_organization": "",
    "previous_designation": "",
    "previous_rank": "",
    "previous_posting": "",
    "place_of_stay1": "",
    "pos_address1": "",
    "pos_state_id1": "",
    "pos_dist_id1": "",
    "pos_phone1": "",
    "pos_email1": "",
    "hotel_name": "",
    "hotel_address": "",
    "hotel_state": "",
    "hotel_phone": "",
    "nameofsponsor_ind": "",
    "add1ofsponsor_ind": "",
    "add2ofsponsor_ind": "",
    "stateofsponsor_ind": "",
    "districtofsponsor_ind": "",
    "phoneofsponsor_ind": "",
    "business_company_ind": "",
    "business_address_ind": "",
    "business_phone_ind": "",
    "business_email_ind": "",
    "nameofsponsor_msn": "",
    "add1ofsponsor_msn": "",
    "add2ofsponsor_msn": "",
    "phoneofsponsor_msn": "",
    "other_passport": "",
    "grandparent_pakistan": "",
    "visited_india_before": "",
    "visa_refused_before": "",
    "military_organization": "",
    "old_visa_flag": "",
    "saarc_flag": "",
    "refuse_flag": ""
  },
  "ivac": {
    "highCommission": "",
    "ivacCenter": "",
    "visaType": "",
    "webFileNumber": "",
    "fullName": "",
    "email": "",
    "phone": ""
  }
}
`.trim();

export function sanitizeExtractedPartial(
  raw: Record<string, unknown>,
  fileName: string,
  source: TSProfile['source'],
  attachment?: { photo?: string; passportPdf?: string }
): Partial<TSProfile> {
  const asObj = (val: unknown): Record<string, unknown> =>
    typeof val === 'object' && val !== null && !Array.isArray(val)
      ? (val as Record<string, unknown>)
      : {};

  // Accept nested raw.fieldMap or flat keys if Gemini flattens the object
  const rawFm =
    Object.keys(asObj(raw.fieldMap)).length > 0 ? asObj(raw.fieldMap) : raw;
  const ivacRaw = asObj(raw.ivac);
  const webFileNumber = toUpperStr(ivacRaw.webFileNumber);

  const fm = createBlankFieldMapForMerge();

  const missionCode = normalizeMissionCode(
    rawFm.mission_code || raw.lastMission,
    webFileNumber
  );

  const isBgdFile =
    missionCode.startsWith('BGD') || webFileNumber.startsWith('BGD');

  // Mission / Application
  fm.visa_country_code =
    normalizeCountryCode(rawFm.visa_country_code) || (isBgdFile ? 'BGD' : '');
  fm.mission_code = missionCode;
  fm.nationality_code =
    normalizeCountryCode(rawFm.nationality_code) || (isBgdFile ? 'BGD' : '');
  fm.visa_service_id = normalizeVisaServiceId(rawFm.visa_service_id);
  fm.purpose = toUpperStr(rawFm.purpose);

  // A. Personal (Passport)
  fm.surname = toUpperStr(rawFm.surname);
  fm.givenName = toUpperStr(rawFm.givenName);
  fm.gender = normalizeGender(rawFm.gender);
  fm.dob = normalizeDateDMY(rawFm.dob);
  fm.birth_place = toUpperStr(rawFm.birth_place);
  fm.country_birth = normalizeCountryCode(rawFm.country_birth);
  fm.nic_number = toUpperStr(rawFm.nic_number);
  fm.identity_marks = toUpperStr(rawFm.identity_marks);
  fm.religion = toUpperStr(rawFm.religion);
  fm.religion_other = toUpperStr(rawFm.religion_other);
  fm.education = toUpperStr(rawFm.education);
  const rawNatBy = toUpperStr(rawFm.nationality_by);
  fm.nationality_by = rawNatBy.includes('BIRTH')
    ? 'BY BIRTH'
    : rawNatBy.includes('NATURAL')
      ? 'NATURALIZATION'
      : rawNatBy;
  fm.prev_nationality = normalizeCountryCode(rawFm.prev_nationality);

  // B. Passport
  fm.passport_no = toUpperStr(rawFm.passport_no);
  fm.passport_issue_place = toUpperStr(rawFm.passport_issue_place);
  fm.passport_issue_date = normalizeDateDMY(rawFm.passport_issue_date);
  fm.passport_expiry_date = normalizeDateDMY(rawFm.passport_expiry_date);
  fm.other_ppt_no = toUpperStr(rawFm.other_ppt_no);
  fm.other_ppt_country = normalizeCountryCode(rawFm.other_ppt_country);
  fm.other_ppt_issue_place = toUpperStr(rawFm.other_ppt_issue_place);
  fm.other_ppt_issue_date = normalizeDateDMY(rawFm.other_ppt_issue_date);
  fm.other_ppt_nat = normalizeCountryCode(rawFm.other_ppt_nat);

  // C. Contact / Address
  fm.pres_country = normalizeCountryCode(rawFm.pres_country);
  fm.pres_add1 = toUpperStr(rawFm.pres_add1);
  fm.pres_add2 = toUpperStr(rawFm.pres_add2);
  fm.state_name = toUpperStr(rawFm.state_name);
  fm.pincode = toUpperStr(rawFm.pincode);
  fm.pres_phone = toTrimStr(rawFm.pres_phone);
  fm.isd_code1 = toTrimStr(rawFm.isd_code1).replace(/^\+/, '');
  fm.mobile = toTrimStr(rawFm.mobile);
  fm.email_id = toTrimStr(rawFm.email_id).toLowerCase();
  fm.email_re =
    toTrimStr(rawFm.email_re).toLowerCase() || fm.email_id;
  fm.perm_address1 = toUpperStr(rawFm.perm_address1);
  fm.perm_address2 = toUpperStr(rawFm.perm_address2);
  fm.perm_address3 = toUpperStr(rawFm.perm_address3);

  // D. Family
  fm.fthrname = toUpperStr(rawFm.fthrname);
  fm.father_nationality = normalizeCountryCode(rawFm.father_nationality);
  fm.father_previous_nationality = normalizeCountryCode(
    rawFm.father_previous_nationality
  );
  fm.father_place_of_birth = toUpperStr(rawFm.father_place_of_birth);
  fm.father_country_of_birth = normalizeCountryCode(
    rawFm.father_country_of_birth
  );

  fm.mother_name = toUpperStr(rawFm.mother_name);
  fm.mother_nationality = normalizeCountryCode(rawFm.mother_nationality);
  fm.mother_previous_nationality = normalizeCountryCode(
    rawFm.mother_previous_nationality
  );
  fm.mother_place_of_birth = toUpperStr(rawFm.mother_place_of_birth);
  fm.mother_country_of_birth = normalizeCountryCode(
    rawFm.mother_country_of_birth
  );

  fm.marital_status = normalizeMaritalStatusCode(rawFm.marital_status);
  fm.spouse_name = toUpperStr(rawFm.spouse_name);
  fm.spouse_nationality = normalizeCountryCode(rawFm.spouse_nationality);
  fm.spouse_previous_nationality = normalizeCountryCode(
    rawFm.spouse_previous_nationality
  );
  fm.spouse_place_of_birth = toUpperStr(rawFm.spouse_place_of_birth);
  fm.spouse_country_of_birth = normalizeCountryCode(
    rawFm.spouse_country_of_birth
  );
  fm.grandparent_details = toUpperStr(rawFm.grandparent_details);

  // E. Visa / Medical / Dependent
  fm.duration = toTrimStr(rawFm.duration);
  fm.visa_entry_id = normalizeEntries(rawFm.visa_entry_id);
  fm.jouryney_id = normalizeDateDMY(rawFm.jouryney_id);
  fm.entrypoint = toUpperStr(rawFm.entrypoint);
  fm.exitpointprc = toUpperStr(rawFm.exitpointprc);
  fm.places_visited = toUpperStr(rawFm.places_visited);
  fm.places_visited2 = toUpperStr(rawFm.places_visited2);
  fm.medical_cert_no = toUpperStr(rawFm.medical_cert_no);
  fm.hsptNameMsn = toUpperStr(rawFm.hsptNameMsn);
  fm.hsptAddMsn = toUpperStr(rawFm.hsptAddMsn);
  fm.docNameMsn = toUpperStr(rawFm.docNameMsn);
  fm.phMsn = toTrimStr(rawFm.phMsn);
  fm.emailMsn = toTrimStr(rawFm.emailMsn).toLowerCase();
  fm.hsptNameInd = toUpperStr(rawFm.hsptNameInd);
  fm.hsptAddInd = toUpperStr(rawFm.hsptAddInd);
  fm.docNameInd = toUpperStr(rawFm.docNameInd);
  fm.phInd = toTrimStr(rawFm.phInd);
  fm.emailInd = toTrimStr(rawFm.emailInd).toLowerCase();
  fm.illness = toUpperStr(rawFm.illness);
  fm.dependent_name = toUpperStr(rawFm.dependent_name);
  fm.dependent_dob = normalizeDateDMY(rawFm.dependent_dob);
  fm.dependent_nationality = normalizeCountryCode(rawFm.dependent_nationality);
  fm.dependent_pptno = toUpperStr(rawFm.dependent_pptno);
  fm.dependent_applicationid = toUpperStr(rawFm.dependent_applicationid);
  fm.dependent_passport_no =
    toUpperStr(rawFm.dependent_passport_no) || fm.dependent_pptno;
  fm.dependent_appl_id =
    toUpperStr(rawFm.dependent_appl_id) || fm.dependent_applicationid;

  // F. Previous Visit
  fm.prv_visit_add1 = toUpperStr(rawFm.prv_visit_add1);
  fm.prv_visit_add2 = toUpperStr(rawFm.prv_visit_add2);
  fm.prv_visit_add3 = toUpperStr(rawFm.prv_visit_add3);
  fm.visited_city = toUpperStr(rawFm.visited_city);
  fm.old_visa_no = toUpperStr(rawFm.old_visa_no);
  fm.old_visa_type_id = toUpperStr(rawFm.old_visa_type_id);
  fm.oldvisaissueplace = toUpperStr(rawFm.oldvisaissueplace);
  fm.oldvisaissuedate = normalizeDateDMY(rawFm.oldvisaissuedate);
  fm.country_visited = toUpperStr(rawFm.country_visited);
  fm.refuse_details = toUpperStr(rawFm.refuse_details);

  // If old visa fields are populated, ensure visited_india_before is YES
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

  // G. Profession
  fm.occupation = toUpperStr(rawFm.occupation);
  fm.occupationOther = toUpperStr(rawFm.occupationOther);
  fm.occ_flag = toUpperStr(rawFm.occ_flag);
  fm.empdesignation = toUpperStr(rawFm.empdesignation);
  fm.empname = toUpperStr(rawFm.empname);
  fm.empaddress = toUpperStr(rawFm.empaddress);
  fm.empphone = toTrimStr(rawFm.empphone);
  fm.previous_organization = toUpperStr(rawFm.previous_organization);
  fm.previous_designation = toUpperStr(rawFm.previous_designation);
  fm.previous_rank = toUpperStr(rawFm.previous_rank);
  fm.previous_posting = toUpperStr(rawFm.previous_posting);

  // H. Place of Stay / Hotel
  fm.place_of_stay1 = toUpperStr(rawFm.place_of_stay1);
  fm.pos_address1 = toUpperStr(rawFm.pos_address1);
  fm.pos_state_id1 = toUpperStr(rawFm.pos_state_id1);
  fm.pos_dist_id1 = toUpperStr(rawFm.pos_dist_id1);
  fm.pos_phone1 = toTrimStr(rawFm.pos_phone1);
  fm.pos_email1 = toTrimStr(rawFm.pos_email1).toLowerCase();
  fm.hotel_name = toUpperStr(rawFm.hotel_name);
  fm.hotel_address = toUpperStr(rawFm.hotel_address);
  fm.hotel_state = toUpperStr(rawFm.hotel_state);
  fm.hotel_phone = toTrimStr(rawFm.hotel_phone);

  // I. References
  fm.nameofsponsor_ind = toUpperStr(rawFm.nameofsponsor_ind);
  fm.add1ofsponsor_ind = toUpperStr(rawFm.add1ofsponsor_ind);
  fm.add2ofsponsor_ind = toUpperStr(rawFm.add2ofsponsor_ind);
  fm.stateofsponsor_ind = canonicalizeIndianState(
    toUpperStr(rawFm.stateofsponsor_ind)
  );
  fm.districtofsponsor_ind = canonicalizeIndianDistrict(
    toUpperStr(rawFm.districtofsponsor_ind)
  );
  fm.phoneofsponsor_ind = toTrimStr(rawFm.phoneofsponsor_ind);
  fm.nameofsponsor_msn = toUpperStr(rawFm.nameofsponsor_msn);
  fm.add1ofsponsor_msn = toUpperStr(rawFm.add1ofsponsor_msn);
  fm.add2ofsponsor_msn = toUpperStr(rawFm.add2ofsponsor_msn);
  fm.phoneofsponsor_msn = toTrimStr(rawFm.phoneofsponsor_msn);

  // J. Business Visa Company in India
  fm.business_company_ind = toUpperStr(
    rawFm.business_company_ind || rawFm.business_company || rawFm.company_india
  );
  fm.business_address_ind = toUpperStr(
    rawFm.business_address_ind || rawFm.business_address || rawFm.company_india_address
  );
  fm.business_phone_ind = toTrimStr(
    rawFm.business_phone_ind || rawFm.business_phone || rawFm.company_india_phone
  );
  fm.business_email_ind = toTrimStr(
    rawFm.business_email_ind || rawFm.business_email || rawFm.company_india_email
  ).toLowerCase();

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
    if (!fm.business_address_ind && fm.add1ofsponsor_ind) {
      fm.business_address_ind = fm.add1ofsponsor_ind;
    }
    if (!fm.business_phone_ind && fm.phoneofsponsor_ind) {
      fm.business_phone_ind = fm.phoneofsponsor_ind;
    }
  }

  // Infer missing Reference in India State/District from its printed address
  if (
    (fm.nameofsponsor_ind || fm.add1ofsponsor_ind || fm.add2ofsponsor_ind) &&
    (!fm.stateofsponsor_ind || !fm.districtofsponsor_ind)
  ) {
    const inferredSponsorLoc = inferIndianStateAndDistrictFromTexts(
      [
        fm.districtofsponsor_ind,
        fm.add2ofsponsor_ind,
        fm.add1ofsponsor_ind,
        fm.nameofsponsor_ind,
      ],
      fm.stateofsponsor_ind
    );
    if (!fm.stateofsponsor_ind && inferredSponsorLoc.state) {
      fm.stateofsponsor_ind = inferredSponsorLoc.state;
    }
    if (!fm.districtofsponsor_ind && inferredSponsorLoc.district) {
      if (!fm.stateofsponsor_ind || fm.stateofsponsor_ind === inferredSponsorLoc.state) {
        fm.districtofsponsor_ind = inferredSponsorLoc.district;
      }
    }
  }

  // State & District have their own dropdowns, so keep them out of Address Line 2
  fm.add2ofsponsor_ind = stripTrailingIndianLocation(
    fm.add2ofsponsor_ind,
    fm.stateofsponsor_ind,
    fm.districtofsponsor_ind
  );

  // Derive Section H (Address at Place of Stay/Hotel) from Reference in India / Hotel / Hospital
  const derivedStay = derivePlaceOfStayFromFieldMap(fm);
  if (!fm.place_of_stay1 && derivedStay.place_of_stay1) {
    fm.place_of_stay1 = derivedStay.place_of_stay1;
  } else if (fm.place_of_stay1) {
    fm.place_of_stay1 = derivedStay.place_of_stay1;
  }
  if (!fm.pos_address1 && derivedStay.pos_address1) {
    fm.pos_address1 = derivedStay.pos_address1;
  } else if (fm.pos_address1) {
    fm.pos_address1 = derivedStay.pos_address1;
  }
  if (!fm.pos_state_id1 && derivedStay.pos_state_id1) {
    fm.pos_state_id1 = derivedStay.pos_state_id1;
  } else if (fm.pos_state_id1) {
    fm.pos_state_id1 = canonicalizeIndianState(fm.pos_state_id1);
  }
  if (!fm.pos_dist_id1 && derivedStay.pos_dist_id1) {
    fm.pos_dist_id1 = derivedStay.pos_dist_id1;
  } else if (fm.pos_dist_id1) {
    fm.pos_dist_id1 = canonicalizeIndianDistrict(fm.pos_dist_id1);
  }
  if (!fm.pos_phone1 && derivedStay.pos_phone1) {
    fm.pos_phone1 = derivedStay.pos_phone1;
  } else if (fm.pos_phone1) {
    fm.pos_phone1 = derivedStay.pos_phone1;
  }
  if (!fm.pos_email1 && derivedStay.pos_email1) {
    fm.pos_email1 = derivedStay.pos_email1;
  }

  // Yes / No Questions & Flags — leave "" when not explicitly present in doc
  fm.other_passport = normalizeYesNoBlank(rawFm.other_passport);
  fm.grandparent_pakistan = normalizeYesNoBlank(rawFm.grandparent_pakistan);
  fm.visited_india_before = normalizeYesNoBlank(rawFm.visited_india_before);
  fm.visa_refused_before = normalizeYesNoBlank(rawFm.visa_refused_before);
  fm.military_organization = normalizeYesNoBlank(rawFm.military_organization);

  const oldFlag = normalizeYesNoBlank(rawFm.old_visa_flag) || fm.visited_india_before;
  if (oldFlag === 'YES') {
    fm.old_visa_flag = 'Y';
    fm.old_visa_flag1 = 'Y';
    fm.old_visa_flag2 = '';
  } else if (oldFlag === 'NO') {
    fm.old_visa_flag = 'N';
    fm.old_visa_flag1 = '';
    fm.old_visa_flag2 = 'N';
  }

  const saarcFlag = normalizeYesNoBlank(rawFm.saarc_flag);
  if (saarcFlag === 'YES') {
    fm.saarc_flag = 'Y';
    fm.saarc_flag1 = 'Y';
    fm.saarc_flag2 = '';
  } else if (saarcFlag === 'NO') {
    fm.saarc_flag = 'N';
    fm.saarc_flag1 = '';
    fm.saarc_flag2 = 'N';
  }

  const refFlag = normalizeYesNoBlank(rawFm.refuse_flag) || fm.visa_refused_before;
  if (refFlag === 'YES') {
    fm.refuse_flag = 'Y';
    fm.refuse_flag1 = 'Y';
    fm.refuse_flag2 = '';
  } else if (refFlag === 'NO') {
    fm.refuse_flag = 'N';
    fm.refuse_flag1 = '';
    fm.refuse_flag2 = 'N';
  }

  const fullName = [fm.givenName, fm.surname].filter(Boolean).join(' ').trim();
  const profileName =
    toTrimStr(raw.name) ||
    toTrimStr(raw.profileName) ||
    fullName ||
    fileName.replace(/\.[^.]+$/, '');

  return {
    name: profileName,
    lastMission: missionCode || undefined,
    source,
    fieldMap: fm,
    ...(attachment?.photo ? { photo: attachment.photo } : {}),
    ...(attachment?.passportPdf ? { passportPdf: attachment.passportPdf } : {}),
    ivac: {
      highCommission: toTrimStr(ivacRaw.highCommission),
      ivacCenter: toTrimStr(ivacRaw.ivacCenter),
      visaType: toUpperStr(ivacRaw.visaType),
      webFileNumber,
      fullName: toUpperStr(ivacRaw.fullName) || fullName,
      email: toTrimStr(ivacRaw.email).toLowerCase() || fm.email_id,
      phone: toTrimStr(ivacRaw.phone) || fm.mobile || fm.pres_phone,
      appointmentDate: normalizeDateDMY(ivacRaw.appointmentDate),
      appointmentTimeSlot: toTrimStr(ivacRaw.appointmentTimeSlot),
      paymentMethod: '',
      familyApplicants: [],
    },
  };
}

function extractTextFromInteractionResponse(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const rec = payload as Record<string, unknown>;

  // 1. Modern Interactions API response (`steps` array)
  if (Array.isArray(rec.steps)) {
    const steps = rec.steps as Array<Record<string, unknown>>;
    for (let i = steps.length - 1; i >= 0; i -= 1) {
      const step = steps[i];
      if (!step || step.type !== 'model_output') continue;
      if (typeof step.text === 'string' && step.text.trim()) {
        return step.text;
      }
      if (Array.isArray(step.content)) {
        const texts = (step.content as Array<Record<string, unknown>>)
          .filter(
            (part) =>
              part &&
              typeof part.text === 'string' &&
              (!part.type || part.type === 'text')
          )
          .map((part) => part.text as string);
        if (texts.length > 0) {
          return texts.join('');
        }
      }
    }

    for (let i = steps.length - 1; i >= 0; i -= 1) {
      const step = steps[i];
      if (!step || step.type === 'user_input' || step.type === 'thought') {
        continue;
      }
      if (Array.isArray(step.content)) {
        const texts = (step.content as Array<Record<string, unknown>>)
          .filter((part) => part && typeof part.text === 'string')
          .map((part) => part.text as string);
        if (texts.length > 0) {
          return texts.join('');
        }
      }
    }
  }

  // 2. Legacy Interactions API (`outputs` array)
  if (Array.isArray(rec.outputs)) {
    const outputs = rec.outputs as Array<Record<string, unknown>>;
    for (let i = outputs.length - 1; i >= 0; i -= 1) {
      const out = outputs[i];
      if (!out) continue;
      if (typeof out.text === 'string' && out.text.trim()) {
        return out.text;
      }
      if (Array.isArray(out.content)) {
        const texts = (out.content as Array<Record<string, unknown>>)
          .filter((part) => part && typeof part.text === 'string')
          .map((part) => part.text as string);
        if (texts.length > 0) {
          return texts.join('');
        }
      }
    }
  }

  // 3. Fallback generateContent (`candidates` array)
  const candidates = rec.candidates as Array<Record<string, unknown>> | undefined;
  const parts = (candidates?.[0]?.content as Record<string, unknown> | undefined)
    ?.parts as Array<Record<string, unknown>> | undefined;
  if (Array.isArray(parts)) {
    const texts = parts
      .filter((p) => p && typeof p.text === 'string')
      .map((p) => p.text as string);
    if (texts.length > 0) {
      return texts.join('');
    }
  }

  return undefined;
}

function shouldRetryWithFallbackModel(status: number, message: string): boolean {
  if (status === 401 || status === 403) return false;
  if (status === 404 || status === 429 || status >= 500) return true;
  return /no longer available|not found|deprecated|not supported|unknown model|invalid model|model .* invalid|rate limit|quota|too_many_requests|resource_exhausted|overloaded|unavailable/i.test(
    message
  );
}

function buildCandidateModels(requestedModel: string): string[] {
  const normalized = normalizeGeminiModelId(requestedModel);
  const candidates = [normalized, ...GEMINI_MODEL_FALLBACKS];
  return Array.from(new Set(candidates));
}

export type UploadDocumentKind = 'auto' | 'webfile' | 'passport';

function buildExtractionPrompt(documentKind: UploadDocumentKind): string {
  if (documentKind === 'webfile') {
    return `${EXTRACTION_PROMPT}\n\nDOCUMENT TYPE: BGD Indian Visa Webfile PDF. Prioritize printed application fields, Webfile ID (BGDD/BGDC/BGDR/BGDS/BGDK), family, previous visits, references/hotel, and Page 1 portrait photoBox.`;
  }
  if (documentKind === 'passport') {
    return `${EXTRACTION_PROMPT}\n\nDOCUMENT TYPE: Passport Bio-Data Page / MRZ. Prioritize passport fields, personal identity fields, MRZ accuracy, and portrait photoBox. Leave visa/hospital/sponsor fields as "" unless explicitly printed.`;
  }
  return EXTRACTION_PROMPT;
}

async function runInteractionExtraction(
  modelId: string,
  cleanKey: string,
  mimeType: string,
  base64Data: string,
  timeoutMs: number,
  documentKind: UploadDocumentKind = 'auto'
): Promise<unknown> {
  const mediaPart =
    mimeType === 'application/pdf'
      ? { type: 'document', mime_type: 'application/pdf', data: base64Data }
      : { type: 'image', mime_type: mimeType, data: base64Data };

  const controller = new AbortController();
  const timerId = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(GEMINI_INTERACTIONS_ENDPOINT, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': cleanKey,
      },
      body: JSON.stringify({
        model: modelId,
        input: [
          { type: 'text', text: buildExtractionPrompt(documentKind) },
          mediaPart,
        ],
        generation_config: {
          temperature: 0.1,
          thinking_level: 'low',
          max_output_tokens: 8192,
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
        },
      }),
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      const timeoutErr = new Error(
        `Gemini model "${modelId}" timed out after ${Math.round(timeoutMs / 1000)}s.`
      );
      (timeoutErr as Error & { isRetryable?: boolean }).isRetryable = true;
      throw timeoutErr;
    }
    throw err;
  } finally {
    globalThis.clearTimeout(timerId);
  }

  if (!response.ok) {
    let message = `Gemini Interactions API failed (${response.status})`;
    try {
      const errBody = await response.json();
      if (errBody?.error?.message) {
        message = errBody.error.message;
      }
    } catch {
      // ignore json parse error
    }
    const apiErr = new Error(message) as Error & {
      status?: number;
      isRetryable?: boolean;
    };
    apiErr.status = response.status;
    apiErr.isRetryable = shouldRetryWithFallbackModel(response.status, message);
    throw apiErr;
  }

  const payload = (await response.json()) as Record<string, unknown>;
  if (payload?.status === 'failed') {
    const errMsg =
      (payload.error as Record<string, unknown> | undefined)?.message ??
      'Gemini interaction failed.';
    const failErr = new Error(String(errMsg)) as Error & {
      isRetryable?: boolean;
    };
    failErr.isRetryable = true;
    throw failErr;
  }

  return payload;
}

/**
 * Extracts TS Autofill v5.0.4 fields from a Passport image (JPG/PNG/WEBP) or
 * Indian Visa Application PDF via Gemini Interactions API using structured JSON output.
 */
export async function extractProfileFromMedia(
  file: File,
  apiKey: string,
  model: string = DEFAULT_GEMINI_MODEL,
  documentKind: UploadDocumentKind = 'auto'
): Promise<Partial<TSProfile>> {
  const mimeType = inferMimeType(file);
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new Error(
      'Unsupported file format. Please upload a PNG, JPG, WEBP, or PDF file.'
    );
  }

  const isPdfFile = mimeType === 'application/pdf';
  if (documentKind === 'webfile' && !isPdfFile) {
    throw new Error('BGD Upload accepts Webfile PDF (.pdf) files only.');
  }

  const source: TSProfile['source'] =
    documentKind === 'passport'
      ? 'passport'
      : documentKind === 'webfile'
        ? 'pdf'
        : isPdfFile
          ? 'pdf'
          : 'passport';

  // Fast offline path for digital Indian Visa Webfile PDFs (zero Gemini API latency)
  if (isPdfFile && documentKind !== 'passport') {
    const localPartial = await tryParseWebfilePdfLocally(file);
    if (localPartial) {
      return localPartial;
    }
  }

  if (!PASSPORT_AI_ENABLED) {
    throw new Error(
      'This file could not be read. Upload the original BGD Webfile PDF downloaded from the visa website, not a scan or photo.'
    );
  }

  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error(
      'Gemini API key is not configured. Digital BGD Webfile PDFs extract locally without an API key; scanned PDFs and passports require an API key.'
    );
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const pdfDataUrl =
    isPdfFile && file.size <= 4 * 1024 * 1024 ? rawDataUrl : undefined;

  let uploadMimeType = mimeType;
  let uploadBase64Data = stripDataUrlPrefix(rawDataUrl);
  if (!isPdfFile && file.size > 350_000) {
    const compactUploadDataUrl = await resizeImageToJpegDataUrl(file, 1400, 0.85);
    if (compactUploadDataUrl) {
      uploadMimeType = 'image/jpeg';
      uploadBase64Data = stripDataUrlPrefix(compactUploadDataUrl);
    }
  }

  const candidates = buildCandidateModels(model);
  let payload: unknown;
  let lastError: Error | null = null;

  for (let i = 0; i < candidates.length; i += 1) {
    const candidateModel = candidates[i];
    const hasMoreFallbacks = i < candidates.length - 1;
    const timeoutMs =
      hasMoreFallbacks &&
      (candidateModel === 'gemini-3.8-flash' || candidateModel === 'gemini-3.7-flash')
        ? PRIMARY_SLOW_MODEL_TIMEOUT_MS
        : STANDARD_REQUEST_TIMEOUT_MS;

    try {
      payload = await runInteractionExtraction(
        candidateModel,
        cleanKey,
        uploadMimeType,
        uploadBase64Data,
        timeoutMs,
        documentKind
      );
      lastError = null;
      break;
    } catch (err) {
      const errorObj = err instanceof Error ? err : new Error(String(err));
      lastError = errorObj;
      const isRetryable = Boolean(
        (errorObj as Error & { isRetryable?: boolean }).isRetryable
      );
      if (!isRetryable || !hasMoreFallbacks) {
        throw errorObj;
      }
    }
  }

  if (lastError) {
    throw lastError;
  }

  const rawText = extractTextFromInteractionResponse(payload);

  if (!rawText) {
    throw new Error(
      'Gemini returned an empty response. Try a clearer image or PDF.'
    );
  }

  const cleanedJson = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(cleanedJson) as Record<string, unknown>;
  } catch {
    throw new Error('Gemini output was not valid JSON. Please try again.');
  }

  const photoBox = parsePhotoBoundingBox(parsed.photoBox);
  let photoDataUrl = await extractPhotoFromDocumentFile(
    file,
    isPdfFile ? 'pdf' : 'passport',
    photoBox
  );
  if (!photoDataUrl && !isPdfFile) {
    const fallbackUrl =
      (await resizeImageToJpegDataUrl(file, 600, 0.88)) ??
      (file.size <= 500_000 ? rawDataUrl : undefined);
    photoDataUrl = fallbackUrl
      ? await ensureSquarePortalPhotoDataUrl(fallbackUrl)
      : undefined;
  }

  return sanitizeExtractedPartial(parsed, file.name, source, {
    photo: photoDataUrl,
    passportPdf: pdfDataUrl,
  });
}

/**
 * Extracts and merges onto a fresh default TSProfile ready to save & activate.
 */
export async function extractProfileFromDocument(
  file: File,
  apiKey: string,
  model: string = DEFAULT_GEMINI_MODEL,
  documentKind: UploadDocumentKind = 'auto'
): Promise<TSProfile> {
  const partial = await extractProfileFromMedia(
    file,
    apiKey,
    model,
    documentKind
  );
  const base = createEmptyProfile(
    partial.name || file.name.replace(/\.[^.]+$/, ''),
    partial.source || (documentKind === 'passport' ? 'passport' : 'manual')
  );
  return mergeProfileUpdates(base, partial).merged;
}
