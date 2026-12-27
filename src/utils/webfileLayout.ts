import { FieldMap } from '../types/profile';
import { INDIAN_PORTAL_STATES, splitTrailingIndianLocation } from './placeOfStay';

/**
 * Strict reader for the standard Indian Visa Webfile PDF (sections A-K).
 *
 * The form is a fixed table, so values are read by section + column rather than
 * by guessing from nearby text. Every key present in the result is authoritative:
 * an empty string means "the PDF prints this field blank".
 */

export interface WebfileTextRow {
  pageNum: number;
  y: number;
  items: Array<{ text: string; x: number }>;
}

interface LogicalCell {
  x: number;
  lines: string[];
}

interface LogicalRow {
  cells: LogicalCell[];
}

type StrictFields = Partial<Record<keyof FieldMap, string>>;
type LabelMap = Array<[RegExp, keyof FieldMap | null]>;

/** Wrapped lines inside one table cell are ~8pt apart; separate rows are ~13pt apart. */
const WRAPPED_LINE_MAX_GAP = 10.5;
const SAME_COLUMN_TOLERANCE = 6;

const cellText = (cell: LogicalCell | undefined): string =>
  cell ? cell.lines.join(' ').replace(/\s+/g, ' ').trim() : '';

const rowText = (row: LogicalRow): string =>
  row.cells.map(cellText).join(' ').replace(/\s+/g, ' ').trim();

function toLogicalRows(rows: WebfileTextRow[]): LogicalRow[] {
  const logical: LogicalRow[] = [];
  let prev: WebfileTextRow | null = null;

  for (const row of rows) {
    const continues =
      prev !== null &&
      prev.pageNum === row.pageNum &&
      row.y - prev.y <= WRAPPED_LINE_MAX_GAP;
    if (!continues) logical.push({ cells: [] });
    const target = logical[logical.length - 1];

    for (const item of row.items) {
      const cell = target.cells.find(
        (c) => Math.abs(c.x - item.x) <= SAME_COLUMN_TOLERANCE
      );
      if (cell) cell.lines.push(item.text);
      else target.cells.push({ x: item.x, lines: [item.text] });
    }
    target.cells.sort((a, b) => a.x - b.x);
    prev = row;
  }
  return logical;
}

const SECTION_HEADERS = {
  personal: /^A\.\s*Personal Particulars/i,
  passport: /^B\.\s*Passport Details/i,
  contact: /^C\.\s*Applicant.?s Contact/i,
  family: /^D\.\s*Family Details/i,
  visa: /^E\.\s*Details of Visa Sought/i,
  previous: /^F\.\s*Previous Visit/i,
  profession: /^G\.\s*Profession/i,
  stay: /^H\.\s*Address of Place of Stay/i,
  reference: /^I\.\s*Details of Two Reference/i,
  end: /^[IJ]\.\s*Documents Uploaded|^K\.\s*Declaration/i,
} as const;

type SectionName = keyof typeof SECTION_HEADERS;

const PERSONAL_LABELS: LabelMap = [
  [/^surname/i, 'surname'],
  [/^given name/i, 'givenName'],
  [/^previous\/other name/i, null],
  [/^gender/i, 'gender'],
  [/^marital status/i, 'marital_status'],
  [/^date of birth/i, 'dob'],
  [/^religion/i, 'religion'],
  [/^place of birth/i, 'birth_place'],
  [/^country of birth/i, 'country_birth'],
  [/^citizenship/i, 'nic_number'],
  [/^educational qualification/i, 'education'],
  [/^visible identification/i, 'identity_marks'],
  [/^current nationality/i, 'nationality_code'],
  [/^nationality by birth/i, 'nationality_by'],
  [/^any other previous/i, 'prev_nationality'],
];

const PASSPORT_LABELS: LabelMap = [
  [/^passport no/i, 'passport_no'],
  [/^date of issue/i, 'passport_issue_date'],
  [/^place of issue/i, 'passport_issue_place'],
  [/^date of expiry/i, 'passport_expiry_date'],
];

const OTHER_PASSPORT_LABELS: LabelMap = [
  [/^any other (?:valid )?passport/i, 'other_passport'],
  [/^country of issue/i, 'other_ppt_country'],
  [/^place of issue/i, 'other_ppt_issue_place'],
  [/^passport\/ic no/i, 'other_ppt_no'],
  [/^date of issue/i, 'other_ppt_issue_date'],
  [/^nationality\/status/i, 'other_ppt_nat'],
];

const CONTACT_LABELS: LabelMap = [
  [/^phone no/i, 'pres_phone'],
  [/^mobile/i, 'mobile'],
  [/^email/i, 'email_id'],
];

const VISA_LABELS: LabelMap = [
  [/^type of visa required/i, 'visa_service_id'],
  [/^no of entries/i, 'visa_entry_id'],
  [/^period of visa/i, 'duration'],
  [/^expected date of journey/i, 'jouryney_id'],
  [/^port of arrival/i, 'entrypoint'],
  [/^port of exit/i, 'exitpointprc'],
  [/^places? to be visited/i, 'places_visited'],
  [/^["'\u201c\u201d]{2}$/, 'places_visited2'],
];

/** "Required Detail of MEDICAL VISA": unprefixed rows are the hospital in India. */
const MEDICAL_LABELS: LabelMap = [
  [/^medical certificate no/i, 'medical_cert_no'],
  [/^hospital name/i, 'hsptNameInd'],
  [/^address$/i, 'hsptAddInd'],
  [/^doctor name/i, 'docNameInd'],
  [/^phone\/fax/i, 'phInd'],
  [/^email id/i, 'emailInd'],
  [/^residence hospital name/i, 'hsptNameMsn'],
  [/^residence address/i, 'hsptAddMsn'],
  [/^residence doctor name/i, 'docNameMsn'],
  [/^residence phone/i, 'phMsn'],
  [/^residence email/i, 'emailMsn'],
  [/^nature of illness/i, 'illness'],
];

/** Medical attendant (M2): the patient the applicant is travelling with. */
const DEPENDENCY_LABELS: LabelMap = [
  [/^dependen\w+ name/i, 'dependent_name'],
  [/^dependen\w+ date of birth/i, 'dependent_dob'],
  [/^dependen\w+ nationality/i, 'dependent_nationality'],
  [/^dependen\w+ passport/i, 'dependent_pptno'],
  [/^dependen\w+ application/i, 'dependent_applicationid'],
];

const PREVIOUS_LABELS: LabelMap = [
  [/^have you ever visited india/i, 'visited_india_before'],
  [/^cities in india visited/i, 'visited_city'],
  [/^type of visa/i, 'old_visa_type_id'],
  [/^visa number/i, 'old_visa_no'],
  [/^visa issued place/i, 'oldvisaissueplace'],
  [/^date of issue/i, 'oldvisaissuedate'],
  [/^countries visited/i, 'country_visited'],
  [/^have you been refused/i, 'visa_refused_before'],
];

const PROFESSION_LABELS: LabelMap = [
  [/^present occupation/i, 'occupation'],
  [/^designation\/rank/i, 'empdesignation'],
  [/^employer name/i, 'empname'],
  [/^past occupation/i, null],
  [/^are\/have you worked/i, 'military_organization'],
  [/^organization$/i, 'previous_organization'],
  [/^designation$/i, 'previous_designation'],
  [/^place of posting/i, 'previous_posting'],
  [/^rank$/i, 'previous_rank'],
];

function readLabelledValues(
  rows: LogicalRow[],
  labels: LabelMap,
  out: StrictFields
): void {
  const matchLabel = (text: string) => labels.find(([rx]) => rx.test(text));

  for (const row of rows) {
    for (let i = 0; i < row.cells.length; i += 1) {
      const label = matchLabel(cellText(row.cells[i]));
      if (!label) continue;
      const next = cellText(row.cells[i + 1]);
      const isValue = Boolean(next) && !matchLabel(next);
      const key = label[1];
      if (key && !out[key]) {
        out[key] = isValue && !/^not applicable$/i.test(next) ? next : '';
      }
      if (isValue) i += 1;
    }
  }
}

function readContact(rows: LogicalRow[], out: StrictFields): void {
  readLabelledValues(rows, CONTACT_LABELS, out);

  // Addresses sit in the second column: 3 present blocks, then 3 permanent blocks.
  const labelX = 41;
  const blocks = rows
    .map((row) => row.cells.find((c) => c.x > labelX + 60 && c.x < labelX + 160))
    .map(cellText)
    .filter(Boolean);

  const cityIdx = blocks.findIndex((b) => /,\s*[A-Z][A-Z .]+\s+\d{4,6}$/i.test(b));
  if (cityIdx < 1) return;

  const city = blocks[cityIdx].match(/^(.*),\s*([A-Z][A-Z .]+?)\s+(\d{4,6})$/i);
  if (city) {
    out.state_name = city[1].trim();
    out.pres_country = city[2].trim();
    out.pincode = city[3];
  }
  out.pres_add1 = blocks[0];
  out.pres_add2 = blocks.slice(1, cityIdx).join(', ');

  const permanent = blocks.slice(cityIdx + 1);
  if (permanent.length > 0) {
    out.perm_address1 = permanent[0];
    out.perm_address2 = permanent[1] ?? '';
    out.perm_address3 = permanent.slice(2).join(', ');
  }
}

function readFamily(rows: LogicalRow[], out: StrictFields): void {
  const people = [
    [/^father/i, 'fthrname', 'father'],
    [/^mother/i, 'mother_name', 'mother'],
    [/^spouse/i, 'spouse_name', 'spouse'],
  ] as const;

  for (const row of rows) {
    const grandparent = rowText(row).match(/pakistan held area\s*:?\s*(YES|NO)\b/i);
    if (grandparent) out.grandparent_pakistan = grandparent[1].toUpperCase();

    const first = cellText(row.cells[0]);
    const person = people.find(([rx]) => rx.test(first));
    // Relation | Name | Nationality | Prev. Nationality | Place + Country of Birth
    if (!person || row.cells.length !== 5) continue;
    const [, nameKey, prefix] = person;
    const birth = row.cells[4].lines;
    out[nameKey] = cellText(row.cells[1]);
    out[`${prefix}_nationality`] = cellText(row.cells[2]);
    out[`${prefix}_previous_nationality`] = cellText(row.cells[3]);
    if (birth.length >= 2) {
      out[`${prefix}_place_of_birth`] = birth.slice(0, -1).join(' ');
      out[`${prefix}_country_of_birth`] = birth[birth.length - 1];
    }
  }
}

function readVisa(rows: LogicalRow[], out: StrictFields): void {
  readLabelledValues(rows, VISA_LABELS, out);
  const months = out.duration?.match(/\d+/);
  if (months) out.duration = months[0];

  if (rows.some((r) => /^medical certificate no/i.test(cellText(r.cells[0])))) {
    readLabelledValues(rows, MEDICAL_LABELS, out);
  }

  readLabelledValues(rows, DEPENDENCY_LABELS, out);

  const purpose = rows
    .map(rowText)
    .find((t) => /^purpose of visit\s*:/i.test(t));
  if (purpose) out.purpose = purpose.replace(/^purpose of visit\s*:\s*/i, '');
  // Attendant Webfiles may omit the purpose; without this it would default to M1 (patient)
  else if (out.dependent_name && /medical/i.test(out.visa_service_id ?? '')) out.purpose = 'M2';
}

function readPrevious(rows: LogicalRow[], out: StrictFields): void {
  readLabelledValues(rows, PREVIOUS_LABELS, out);

  const stayed = rows.find((r) => /^address where you stayed/i.test(cellText(r.cells[0])));
  const lines = stayed?.cells[1]?.lines ?? [];
  if (lines.length > 0) {
    // Last printed line is "<address 2> , <address 3>"
    const tail = lines.length > 1 ? lines[lines.length - 1] : '';
    const head = lines.length > 1 ? lines.slice(0, -1) : lines;
    const comma = tail.indexOf(',');
    out.prv_visit_add1 = head.join(' ').replace(/[\s,]+$/, '');
    out.prv_visit_add2 = (comma >= 0 ? tail.slice(0, comma) : tail).trim();
    out.prv_visit_add3 = comma >= 0 ? tail.slice(comma + 1).trim() : '';
  }
}

function readProfession(header: string, rows: LogicalRow[], out: StrictFields): void {
  // "G. Profession/Occupation Details : of Spouse" (nothing after ":" = applicant's own)
  const relation = header.match(/\bof\s+(father|mother|spouse)\b/i);
  out.occ_flag = relation ? relation[1].toUpperCase() : '';

  readLabelledValues(rows, PROFESSION_LABELS, out);

  const employer = rows.find((r) => /^employer address/i.test(cellText(r.cells[0])));
  if (employer) {
    const lines = [...(employer.cells[1]?.lines ?? [])];
    const last = lines[lines.length - 1] ?? '';
    const hasPhone = /^\+?[\d\s()\-/,+]{6,}$/.test(last);
    out.empphone = hasPhone ? last.trim() : '';
    out.empaddress = (hasPhone ? lines.slice(0, -1) : lines).join(' ').trim();
  }
}

function readReferences(rows: LogicalRow[], out: StrictFields): void {
  const indiaAddress: string[] = [];
  const homeAddress: string[] = [];
  let inAddress = false;

  for (const row of rows) {
    const label = row.cells[0]?.x < 100 ? cellText(row.cells[0]) : '';
    const values = label ? row.cells.slice(1) : row.cells;
    const india = cellText(values.find((c) => c.x < 250));
    const home = cellText(values.find((c) => c.x >= 250));

    if (/^name$/i.test(label)) {
      out.nameofsponsor_ind = india;
      out.nameofsponsor_msn = home;
    } else if (/^phone/i.test(label)) {
      inAddress = false;
      out.phoneofsponsor_ind = india;
      out.phoneofsponsor_msn = home;
    } else if (/^address$/i.test(label) || (inAddress && !label)) {
      inAddress = true;
      indiaAddress.push(india);
      homeAddress.push(home);
    }
  }

  if (indiaAddress.length > 0) {
    // The PDF appends "<DISTRICT> <STATE>" to Address 2; they have their own dropdowns.
    const last = indiaAddress.length - 1;
    const loc = splitTrailingIndianLocation(indiaAddress[last]);
    indiaAddress[last] = loc.text;
    out.add1ofsponsor_ind = indiaAddress[0];
    out.add2ofsponsor_ind = indiaAddress.slice(1).filter(Boolean).join(', ');
    if (loc.state) out.stateofsponsor_ind = loc.state;
    if (loc.district) out.districtofsponsor_ind = loc.district;
  }
  if (homeAddress.length > 0) {
    out.add1ofsponsor_msn = homeAddress[0];
    out.add2ofsponsor_msn = homeAddress.slice(1).filter(Boolean).join(', ');
  }
}

/** The portal limits each of the hotel name and hotel address to 50 characters. */
const STAY_FIELD_MAX = 50;
const STREET_WORD =
  /^(?:ROAD|RD|STREET|ST|LANE|LN|MARG|SARANI|AVENUE|AVE|BAZAR|BAZAAR|NAGAR|MARKET|COLONY|COMPLEX)[.,]*$/;
const PLACE_TYPE_WORD =
  /^(?:HOTELS?|HOSPITALS?|HOUSE|INN|LODGE|RESORTS?|PALACE|RESIDENCY|RESIDENCE|REGENCY|APARTMENTS?|INTERNATIONAL|COLLEGE|FOUNDATION|CLINIC|INSTITUTE|CENTRE|CENTER|LTD\.?|LIMITED|HOSTEL|VIEW)$/;
const ADDRESS_OPENER = /^(?:NEAR|OPP|OPPOSITE|BEHIND|BESIDE|OFF|BESIDES)\.?$/;
/** Words that introduce a number: "PLOT NO 770", "CC 79", "D.NO.1-66". */
const NUMBER_PREFIX =
  /^(?:PLOT|SITE|NO|FLAT|HOUSE|OLD|NEW|SECTOR|BLOCK|WARD|ROOM|SHOP|PREMISES|HOLDING|FLOOR|DOOR|D|P|[A-Z]{2})[.,:#-]*$/;

const compact = (text: string): string => text.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Number of leading words that spell `target` (ignoring punctuation), or 0. */
function wordsSpelling(words: string[], target: string): number {
  let built = '';
  for (let i = 0; i < words.length && built.length < target.length; i += 1) {
    built += compact(words[i]);
    if (built === target) return i + 1;
  }
  return 0;
}

/**
 * The PDF prints hotel name and address as one run of text with no divider.
 * Uses the names/addresses printed elsewhere in the form when they match, then
 * the first house number, then hotel/street words.
 */
export function splitStayNameAndAddress(
  body: string,
  knownNames: string[],
  knownAddresses: string[]
): { name: string; address: string } {
  const words = body.split(' ').filter(Boolean);
  if (words.length < 2) return { name: body, address: '' };

  const cut = (n: number) => ({
    name: words.slice(0, n).join(' ').replace(/[\s,]+$/, ''),
    address: words.slice(n).join(' '),
  });
  const fits = (n: number): boolean => {
    if (n < 1 || n >= words.length) return false;
    const { name, address } = cut(n);
    return name.length <= STAY_FIELD_MAX && address.length <= STAY_FIELD_MAX;
  };

  for (const known of knownNames.map(compact).filter((k) => k.length >= 4)) {
    const n = wordsSpelling(words, known);
    if (fits(n)) return cut(n);
  }
  for (const known of knownAddresses) {
    const opening = known.split(/\s+/).filter(Boolean).slice(0, 2);
    const start = compact(opening.join(''));
    // A lone word is usually just the city, which also ends the hotel address
    if (opening.length < 2 || start.length < 4) continue;
    for (let n = 1; n < words.length; n += 1) {
      if (compact(words.slice(n).join('')).startsWith(start) && fits(n)) return cut(n);
    }
  }

  // Address that repeats the name: "MANIPAL HOSPITAL MANIPAL HOSPITAL OLD AIRPORT ROAD"
  for (let n = 2; n * 2 <= words.length; n += 1) {
    const repeated = compact(words.slice(0, n).join('')) === compact(words.slice(n, n * 2).join(''));
    if (repeated && fits(n)) return cut(n);
  }

  const comma = words.findIndex((w) => w.includes(','));
  const segmentEnd = comma >= 0 ? comma + 1 : words.length;
  const segment = words.slice(0, segmentEnd);
  const candidates: number[] = [];

  let numberAt = segment.findIndex((w, i) => i > 0 && /\d/.test(w));
  while (numberAt > 1 && NUMBER_PREFIX.test(words[numberAt - 1])) {
    // "GUEST HOUSE 12": here HOUSE belongs to the name
    if (/^(?:GUEST|REST)$/.test(words[numberAt - 2])) break;
    numberAt -= 1;
  }

  let typeAt = -1;
  segment.forEach((w, i) => {
    if (i > 0 && (numberAt < 0 || i < numberAt) && PLACE_TYPE_WORD.test(w)) typeAt = i + 1;
  });
  const openerAt = segment.findIndex((w, i) => i > 0 && ADDRESS_OPENER.test(w));
  let streetAt = segment.findIndex((w, i) => i > 1 && STREET_WORD.test(w)) - 1;
  if (streetAt > 1 && segment[streetAt] === 'SCHOOL') streetAt -= 1; // "FREE SCHOOL ST"

  if (openerAt > 0 && (numberAt < 0 || openerAt < numberAt)) candidates.push(openerAt);
  // A street before the number means the address began earlier than the number
  if (numberAt > 0 && !(streetAt > 0 && streetAt < numberAt)) candidates.push(numberAt);
  if (typeAt > 0) candidates.push(typeAt);
  if (streetAt > 0) candidates.push(streetAt);
  if (numberAt > 0) candidates.push(numberAt);
  candidates.push(segmentEnd - 1);

  const chosen = candidates.find(fits);
  if (chosen) return cut(chosen);
  for (let n = 1; n < words.length; n += 1) if (fits(n)) return cut(n);
  return cut(1);
}

/** First filled row of section H: "1 <name> <address> <DISTRICT> <STATE>. <phone>, <email>". */
function readStay(rows: LogicalRow[], out: StrictFields): void {
  const row = rows.find((r) => /^1(?:\s|$)/.test(cellText(r.cells[0])));
  if (!row) return;

  const text = rowText(row).toUpperCase().replace(/^1\s*/, '');
  // Blank block ("1 . ,"): authoritative, so the India reference is used instead
  out.place_of_stay1 = '';
  out.pos_address1 = '';
  if (!/[A-Z]/.test(text)) return;

  const states = [...INDIAN_PORTAL_STATES].sort((a, b) => b.length - a.length).join('|');
  const parts = text.match(
    new RegExp(`^(.*\\s(?:${states}))\\s*\\.\\s*([+\\d][\\d\\s+()/-]*)?\\s*,?\\s*(\\S+@\\S+)?`)
  );
  if (!parts) return;

  const loc = splitTrailingIndianLocation(parts[1]);
  // Remove only the state + district the portal appended; keep the typed address as printed
  let body = parts[1].slice(0, parts[1].lastIndexOf(loc.state)).trim();
  if (loc.district && body.endsWith(loc.district)) {
    body = body.slice(0, -loc.district.length);
  }
  body = body.replace(/[\s,]+$/, '');

  const { name, address } = splitStayNameAndAddress(
    body,
    [out.nameofsponsor_ind ?? '', out.hsptNameInd ?? ''],
    [out.add1ofsponsor_ind ?? '', out.hsptAddInd ?? '']
  );
  out.place_of_stay1 = name;
  out.pos_address1 = address;
  out.pos_state_id1 = loc.state;
  out.pos_dist_id1 = loc.district;
  out.pos_phone1 = (parts[2] ?? '').trim();
  out.pos_email1 = (parts[3] ?? '').replace(/,+$/, '').toLowerCase();
}

/** Returns null when the PDF is not the standard A-K Webfile layout. */
export function readStandardWebfile(rows: WebfileTextRow[]): StrictFields | null {
  const logical = toLogicalRows(rows);
  const sections = new Map<SectionName, { header: string; rows: LogicalRow[] }>();
  let current: SectionName | null = null;

  for (const row of logical) {
    const text = rowText(row);
    const header = (Object.keys(SECTION_HEADERS) as SectionName[]).find((name) =>
      SECTION_HEADERS[name].test(text)
    );
    if (header) {
      current = header;
      if (!sections.has(header)) sections.set(header, { header: text, rows: [] });
      continue;
    }
    if (current) sections.get(current)?.rows.push(row);
  }

  if (!sections.has('personal') || !sections.has('passport') || !sections.has('visa')) {
    return null;
  }

  const out: StrictFields = {};
  const rowsOf = (name: SectionName) => sections.get(name)?.rows ?? [];

  readLabelledValues(rowsOf('personal'), PERSONAL_LABELS, out);

  const passportRows = rowsOf('passport');
  const otherIdx = passportRows.findIndex((r) =>
    OTHER_PASSPORT_LABELS[0][0].test(cellText(r.cells[0]))
  );
  const split = otherIdx >= 0 ? otherIdx : passportRows.length;
  readLabelledValues(passportRows.slice(0, split), PASSPORT_LABELS, out);
  readLabelledValues(passportRows.slice(split), OTHER_PASSPORT_LABELS, out);

  readContact(rowsOf('contact'), out);
  readFamily(rowsOf('family'), out);
  readVisa(rowsOf('visa'), out);
  readPrevious(rowsOf('previous'), out);
  const profession = sections.get('profession');
  if (profession) readProfession(profession.header, profession.rows, out);
  readReferences(rowsOf('reference'), out);
  readStay(rowsOf('stay'), out);
  return out;
}
