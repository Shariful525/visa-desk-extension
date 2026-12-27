import { FieldMap } from '../types/profile';

/**
 * Exact option values accepted by `#pos_state_id1` / India State dropdowns
 * on indianvisa-bangladesh.nic.in / indianvisaonline.gov.in.
 */
export const INDIAN_PORTAL_STATES = [
  'ANDAMAN AND NICOBAR ISLANDS',
  'ANDHRA PRADESH',
  'ARUNACHAL PRADESH',
  'ASSAM',
  'BIHAR',
  'CHANDIGARH',
  'CHHATTISGARH',
  'DADRA NAGAR HAVELI',
  'DADRA NAGAR HAVELI AND DAMAN AND DIU',
  'DELHI',
  'GOA',
  'GUJARAT',
  'HARYANA',
  'HIMACHAL PRADESH',
  'JAMMU AND KASHMIR',
  'JHARKHAND',
  'KARNATAKA',
  'KERALA',
  'LADAKH',
  'LAKSHADWEEP',
  'MADHYA PRADESH',
  'MAHARASHTRA',
  'MANIPUR',
  'MEGHALAYA',
  'MIZORAM',
  'NAGALAND',
  'ORISSA',
  'PONDICHERRY',
  'PUNJAB',
  'RAJASTHAN',
  'SIKKIM',
  'TAMIL NADU',
  'TELANGANA',
  'TRIPURA',
  'UTTAR PRADESH',
  'UTTARAKHAND',
  'WEST BENGAL',
] as const;

const STATE_ALIASES: Record<string, string> = {
  ODISHA: 'ORISSA',
  ORISSA: 'ORISSA',
  PUDUCHERRY: 'PONDICHERRY',
  PONDICHERRY: 'PONDICHERRY',
  'NEW DELHI': 'DELHI',
  'NCT OF DELHI': 'DELHI',
  'NATIONAL CAPITAL TERRITORY OF DELHI': 'DELHI',
  'DELHI NCR': 'DELHI',
  DELHI: 'DELHI',
  'JAMMU & KASHMIR': 'JAMMU AND KASHMIR',
  'J&K': 'JAMMU AND KASHMIR',
  'JAMMU AND KASHMIR': 'JAMMU AND KASHMIR',
  'ANDAMAN & NICOBAR': 'ANDAMAN AND NICOBAR ISLANDS',
  'ANDAMAN & NICOBAR ISLANDS': 'ANDAMAN AND NICOBAR ISLANDS',
  'ANDAMAN AND NICOBAR': 'ANDAMAN AND NICOBAR ISLANDS',
  'ANDAMAN AND NICOBAR ISLANDS': 'ANDAMAN AND NICOBAR ISLANDS',
  'DADRA & NAGAR HAVELI': 'DADRA NAGAR HAVELI',
  'DADRA AND NAGAR HAVELI': 'DADRA NAGAR HAVELI',
  'DADRA AND NAGAR HAVELI AND DAMAN AND DIU':
    'DADRA NAGAR HAVELI AND DAMAN AND DIU',
  UTTARANCHAL: 'UTTARAKHAND',
  TAMILNADU: 'TAMIL NADU',
  WESTBENGAL: 'WEST BENGAL',
  WB: 'WEST BENGAL',
  TN: 'TAMIL NADU',
  KA: 'KARNATAKA',
  MH: 'MAHARASHTRA',
  AP: 'ANDHRA PRADESH',
  TS: 'TELANGANA',
  UP: 'UTTAR PRADESH',
  MP: 'MADHYA PRADESH',
  HP: 'HIMACHAL PRADESH',
  UK: 'UTTARAKHAND',
};

/**
 * Common spelling differences between Indian Visa forms / PDFs and the exact
 * `<select id="pos_dist_id1">` option values on indianvisa-bangladesh.nic.in.
 */
const DISTRICT_ALIASES: Record<string, string> = {
  HOWRAH: 'HAWRAH',
  HAORA: 'HAWRAH',
  HAWRAH: 'HAWRAH',
  DARJEELING: 'DARJILING',
  DARJILING: 'DARJILING',
  SILIGURI: 'DARJILING',
  BAGDOGRA: 'DARJILING',
  KURSEONG: 'DARJILING',
  'COOCH BEHAR': 'KOCH BIHAR',
  COOCHBEHAR: 'KOCH BIHAR',
  'KOCH BIHAR': 'KOCH BIHAR',
  CALCUTTA: 'KOLKATA',
  KOLKATA: 'KOLKATA',
  BENGALURU: 'BANGALORE',
  'BENGALURU URBAN': 'BANGALORE',
  BANGALORE: 'BANGALORE',
  'BENGALURU RURAL': 'BANGALORE RURAL',
  MYSURU: 'MYSORE',
  MYSORE: 'MYSORE',
  MANGALORE: 'DAKSHINA KANNADA',
  MANGALURU: 'DAKSHINA KANNADA',
  GURUGRAM: 'GURGAON',
  GURGAON: 'GURGAON',
  NOIDA: 'GAUTAM BUDDHA NAGAR',
  'GREATER NOIDA': 'GAUTAM BUDDHA NAGAR',
  PUDUCHERRY: 'PONDICHERRY',
  PONDICHERRY: 'PONDICHERRY',
  GUWAHATI: 'KAMRUP METROPOLITAN',
  DISPUR: 'KAMRUP METROPOLITAN',
  AGARTALA: 'WEST TRIPURA',
  SHILLONG: 'EAST KHASI HILLS',
  BHUBANESWAR: 'KHORDHA',
  BHUBANESHWAR: 'KHORDHA',
  KOCHI: 'ERNAKULAM',
  COCHIN: 'ERNAKULAM',
  TRIVANDRUM: 'THIRUVANANTHAPURAM',
  SECUNDERABAD: 'HYDERABAD',
  BOMBAY: 'MUMBAI',
  'MUMBAI CITY': 'MUMBAI',
  MADRAS: 'CHENNAI',
  ALLAHABAD: 'ALLAHABAD',
  PRAYAGRAJ: 'ALLAHABAD',
  RANGAREDDY: 'RANGAREDDI',
  'RANGA REDDY': 'RANGAREDDI',
};

interface CityLocationHint {
  patterns: RegExp[];
  state: string;
  district: string;
}

/**
 * Ordered high-frequency Bangladesh Indian Visa destination hubs (hospitals,
 * hotels, border cities, medical & tourist hubs) mapped to exact portal State + District.
 */
const INDIA_CITY_HUB_HINTS: CityLocationHint[] = [
  // Tamil Nadu (Chennai, Vellore, etc.)
  {
    patterns: [
      /\bCHENNAI\b/i,
      /\bMADRAS\b/i,
      /\bGREAMS\b/i,
      /\bADYAR\b/i,
      /\bMYLAPORE\b/i,
      /\bALWARPET\b/i,
      /\bPORUR\b/i,
      /\bMIOT\b/i,
      /\bKAUVERY\b/i,
      /\bSANKARA NETHRALAYA\b/i,
      /\bSHANKARA NETHRALAYA\b/i,
      /\bNUNGAMBAKKAM\b/i,
      /\bTHOUSAND LIGHTS\b/i,
    ],
    state: 'TAMIL NADU',
    district: 'CHENNAI',
  },
  {
    patterns: [
      /\bVELLORE\b/i,
      /\bCHRISTIAN MEDICAL COLLEGE\b/i,
      /\bCMC VELLORE\b/i,
      /\bKATPADI\b/i,
      /\bBAGAYAM\b/i,
    ],
    state: 'TAMIL NADU',
    district: 'VELLORE',
  },
  {
    patterns: [/\bCHENGALPATTU\b/i, /\bCHENGALPET\b/i, /\bTAMBARAM\b/i],
    state: 'TAMIL NADU',
    district: 'CHENGALPATTU',
  },
  { patterns: [/\bKANCHEEPURAM\b/i, /\bKANCHIPURAM\b/i], state: 'TAMIL NADU', district: 'KANCHEEPURAM' },
  { patterns: [/\bTHIRUVALLUR\b/i, /\bTIRUVALLUR\b/i], state: 'TAMIL NADU', district: 'THIRUVALLUR' },
  { patterns: [/\bMADURAI\b/i], state: 'TAMIL NADU', district: 'MADURAI' },
  { patterns: [/\bCOIMBATORE\b/i], state: 'TAMIL NADU', district: 'COIMBATORE' },

  // West Bengal (Kolkata, Howrah, Siliguri/Darjeeling, Murshidabad, etc.)
  {
    patterns: [
      /\bKOLKATA\b/i,
      /\bCALCUTTA\b/i,
      /\bMARQUIS STREET\b/i,
      /\bSUDDER STREET\b/i,
      /\bNEW MARKET\b/i,
      /\bPARK STREET\b/i,
      /\bPARK CIRCUS\b/i,
      /\bESPLANADE\b/i,
      /\bSEALDAH\b/i,
      /\bALIPORE\b/i,
      /\bBALLYGUNGE\b/i,
      /\bJADAVPUR\b/i,
      /\bTOLLYGUNGE\b/i,
      /\bMUKUNDAPUR\b/i,
      /\bSALT LAKE\b/i,
      /\bBIDHANNAGAR\b/i,
      /\bRN TAGORE\b/i,
      /\bRABINDRANATH TAGORE\b/i,
      /\bPEERLESS HOSPITAL\b/i,
      /\bMEDICA SUPERSPECIALTY\b/i,
      /\bDESUN\b/i,
      /\bAMRI\b/i,
      /\bWOODLANDS\b/i,
      /\bCMRI\b/i,
      /\bBM BIRLA\b/i,
      /\bRUBY GENERAL\b/i,
      /\bAPOLLO GLENEAGLES\b/i,
      /\bAPOLLO MULTISPECIALITY KOLKATA\b/i,
      /\bTATA MEDICAL CENTER\b/i,
      /\b700\d{3}\b/, // Kolkata PIN codes 700001-700162
    ],
    state: 'WEST BENGAL',
    district: 'KOLKATA',
  },
  {
    patterns: [/\bRAJARHAT\b/i, /\bNEW TOWN\b/i, /\bBARASAT\b/i, /\bDUM DUM\b/i, /\bBANGAON\b/i, /\bPETRAPOLE\b/i],
    state: 'WEST BENGAL',
    district: 'NORTH 24 PARGANAS',
  },
  {
    patterns: [/\bHOWRAH\b/i, /\bHAWRAH\b/i, /\bHAORA\b/i, /\bSANTRAGACHI\b/i, /\bLILUAH\b/i, /\bSHIBPUR\b/i],
    state: 'WEST BENGAL',
    district: 'HAWRAH',
  },
  {
    patterns: [/\bSILIGURI\b/i, /\bDARJEELING\b/i, /\bDARJILING\b/i, /\bBAGDOGRA\b/i, /\bKURSEONG\b/i],
    state: 'WEST BENGAL',
    district: 'DARJILING',
  },
  { patterns: [/\bJALPAIGURI\b/i], state: 'WEST BENGAL', district: 'JALPAIGURI' },
  { patterns: [/\bALIPURDUAR\b/i], state: 'WEST BENGAL', district: 'ALIPURDUAR' },
  { patterns: [/\bCOOCH\s*BEHAR\b/i, /\bKOCH BIHAR\b/i], state: 'WEST BENGAL', district: 'KOCH BIHAR' },
  { patterns: [/\bMALDA\b/i, /\bENGLISH BAZAR\b/i], state: 'WEST BENGAL', district: 'MALDA' },
  { patterns: [/\bMURSHIDABAD\b/i, /\bBERHAMPORE\b/i, /\bBAHARAMPUR\b/i], state: 'WEST BENGAL', district: 'MURSHIDABAD' },
  { patterns: [/\bHOOGHLY\b/i, /\bSERAMPORE\b/i], state: 'WEST BENGAL', district: 'HOOGHLY' },

  // Karnataka (Bangalore / Bengaluru, Mysore, Mangalore)
  {
    patterns: [
      /\bBANGALORE\b/i,
      /\bBENGALURU\b/i,
      /\bBOMMASANDRA\b/i,
      /\bELECTRONIC CITY\b/i,
      /\bKORAMANGALA\b/i,
      /\bINDIRANAGAR\b/i,
      /\bWHITEFIELD\b/i,
      /\bNARAYANA HEALTH\b/i,
      /\bNARAYANA HRUDAYALAYA\b/i,
      /\bMAHATMA GANDHI ROAD\b.*\bB/i,
      /\bMANIPAL HOSPITAL\b/i,
      /\bNIMHANS\b/i,
      /\b560\d{3}\b/, // Bengaluru PIN codes
    ],
    state: 'KARNATAKA',
    district: 'BANGALORE',
  },
  { patterns: [/\bMYSORE\b/i, /\bMYSURU\b/i], state: 'KARNATAKA', district: 'MYSORE' },
  { patterns: [/\bMANGALORE\b/i, /\bMANGALURU\b/i, /\bDAKSHINA KANNADA\b/i], state: 'KARNATAKA', district: 'DAKSHINA KANNADA' },

  // Delhi & NCR
  {
    patterns: [
      /\bNEW DELHI\b/i,
      /\bCONNAUGHT\b/i,
      /\bCHANAKYAPURI\b/i,
      /\bPAHARGANJ\b/i,
      /\bKAROL BAGH\b/i,
      /\bAIIMS\b/i,
      /\bSAFDARJUNG\b/i,
      /\bSARITA VIHAR\b/i,
      /\bOKHLA\b/i,
      /\bSAKET\b/i,
      /\bVASANT KUNJ\b/i,
      /\bINDRAPRASTHA APOLLO\b/i,
      /\bMAX SUPER SPECIALITY\b/i,
      /\bBLK HOSPITAL\b/i,
      /\bSIR GANGA RAM\b/i,
      /\b110\d{3}\b/, // Delhi PIN codes
    ],
    state: 'DELHI',
    district: 'NEW DELHI',
  },
  { patterns: [/\bDELHI\b/i], state: 'DELHI', district: 'DELHI' },
  {
    patterns: [/\bGURGAON\b/i, /\bGURUGRAM\b/i, /\bMEDANTA\b/i, /\bARTEMIS\b/i],
    state: 'HARYANA',
    district: 'GURGAON',
  },
  { patterns: [/\bFARIDABAD\b/i], state: 'HARYANA', district: 'FARIDABAD' },
  {
    patterns: [/\bNOIDA\b/i, /\bGREATER NOIDA\b/i, /\bGAUTAM BUDDHA NAGAR\b/i],
    state: 'UTTAR PRADESH',
    district: 'GAUTAM BUDDHA NAGAR',
  },
  { patterns: [/\bGHAZIABAD\b/i], state: 'UTTAR PRADESH', district: 'GHAZIABAD' },

  // Telangana
  {
    patterns: [
      /\bHYDERABAD\b/i,
      /\bSECUNDERABAD\b/i,
      /\bGACHIBOWLI\b/i,
      /\bBANJARA HILLS\b/i,
      /\bJUBILEE HILLS\b/i,
      /\bSOMAJIGUDA\b/i,
      /\bAIG HOSPITALS\b/i,
      /\bASIAN INSTITUTE OF GASTROENTEROLOGY\b/i,
      /\bYASHODA HOSPITAL\b/i,
      /\bKIMS HOSPITAL\b/i,
      /\bLV PRASAD\b/i,
      /\b500\d{3}\b/, // Hyderabad PIN codes
    ],
    state: 'TELANGANA',
    district: 'HYDERABAD',
  },

  // Maharashtra
  {
    patterns: [
      /\bMUMBAI\b/i,
      /\bBOMBAY\b/i,
      /\bTATA MEMORIAL\b/i,
      /\bPAREL\b/i,
      /\bCOLABA\b/i,
      /\bANDHERI\b/i,
      /\bBANDRA\b/i,
      /\bKOKILABEN\b/i,
      /\bLILAVATI\b/i,
      /\bJASLOK\b/i,
      /\b400\d{3}\b/, // Mumbai PIN codes
    ],
    state: 'MAHARASHTRA',
    district: 'MUMBAI',
  },
  { patterns: [/\bPUNE\b/i], state: 'MAHARASHTRA', district: 'PUNE' },

  // North-East India (Tripura, Assam, Meghalaya)
  { patterns: [/\bAGARTALA\b/i, /\bWEST TRIPURA\b/i], state: 'TRIPURA', district: 'WEST TRIPURA' },
  { patterns: [/\bNORTH TRIPURA\b/i], state: 'TRIPURA', district: 'NORTH TRIPURA' },
  { patterns: [/\bSOUTH TRIPURA\b/i], state: 'TRIPURA', district: 'SOUTH TRIPURA' },
  { patterns: [/\bGUWAHATI\b/i, /\bDISPUR\b/i, /\bKAMRUP METROPOLITAN\b/i], state: 'ASSAM', district: 'KAMRUP METROPOLITAN' },
  { patterns: [/\bSILCHAR\b/i, /\bCACHAR\b/i], state: 'ASSAM', district: 'CACHAR' },
  { patterns: [/\bSHILLONG\b/i, /\bEAST KHASI\b/i, /\bDAWKI\b/i], state: 'MEGHALAYA', district: 'EAST KHASI HILLS' },

  // Odisha, Kerala, Rajasthan, UP, Chandigarh, Pondicherry, Goa
  { patterns: [/\bBHUBANESWAR\b/i, /\bBHUBANESHWAR\b/i, /\bKHORDHA\b/i], state: 'ORISSA', district: 'KHORDHA' },
  { patterns: [/\bCUTTACK\b/i], state: 'ORISSA', district: 'CUTTACK' },
  { patterns: [/\bKOCHI\b/i, /\bCOCHIN\b/i, /\bERNAKULAM\b/i], state: 'KERALA', district: 'ERNAKULAM' },
  { patterns: [/\bTHIRUVANANTHAPURAM\b/i, /\bTRIVANDRUM\b/i], state: 'KERALA', district: 'THIRUVANANTHAPURAM' },
  { patterns: [/\bJAIPUR\b/i], state: 'RAJASTHAN', district: 'JAIPUR' },
  { patterns: [/\bAJMER\b/i], state: 'RAJASTHAN', district: 'AJMER' },
  { patterns: [/\bUDAIPUR\b/i], state: 'RAJASTHAN', district: 'UDAIPUR' },
  { patterns: [/\bAGRA\b/i], state: 'UTTAR PRADESH', district: 'AGRA' },
  { patterns: [/\bVARANASI\b/i], state: 'UTTAR PRADESH', district: 'VARANASI' },
  { patterns: [/\bLUCKNOW\b/i], state: 'UTTAR PRADESH', district: 'LUCKNOW' },
  { patterns: [/\bCHANDIGARH\b/i], state: 'CHANDIGARH', district: 'CHANDIGARH' },
  { patterns: [/\bPONDICHERRY\b/i, /\bPUDUCHERRY\b/i], state: 'PONDICHERRY', district: 'PONDICHERRY' },
  { patterns: [/\bPANAJI\b/i, /\bNORTH GOA\b/i], state: 'GOA', district: 'NORTH GOA' },
  { patterns: [/\bMARGAO\b/i, /\bSOUTH GOA\b/i], state: 'GOA', district: 'SOUTH GOA' },
];

const SORTED_STATES_BY_LENGTH = [...INDIAN_PORTAL_STATES].sort(
  (a, b) => b.length - a.length
);

function normalizeSpacesUpper(raw: string): string {
  return raw.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
}

/**
 * Truncates text cleanly to `maxLen` at word/comma boundaries without breaking
 * browser maxlength=50 constraints on `#place_of_stay1` / `#pos_address1`.
 */
export function clampPortalText(raw: string, maxLen: number): string {
  const clean = raw.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean || maxLen <= 0 || clean.length <= maxLen) return clean;

  // Drop redundant trailing ", INDIA" if it alone pushes an India address past 50 chars
  const withoutIndia = clean.replace(/,\s*INDIA\.?$/i, '').trim();
  if (withoutIndia.length <= maxLen) return withoutIndia;

  const sliced = withoutIndia.slice(0, maxLen);
  const lastSep = Math.max(
    sliced.lastIndexOf(','),
    sliced.lastIndexOf(' ')
  );
  if (lastSep >= Math.floor(maxLen * 0.55)) {
    return sliced.slice(0, lastSep).replace(/[,;\s]+$/, '').trim();
  }
  return sliced.replace(/[,;\s]+$/, '').trim();
}

/**
 * Formats a phone number to fit `#pos_phone1` (`maxlength="15"`).
 * Picks the first number when multiple are separated by `/` or `;` or `,`,
 * then strips formatting spaces/hyphens only if needed to fit within 15 chars.
 */
export function formatPortalPhone(raw: string, maxLen = 15): string {
  let clean = raw.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return '';

  // Remove common prefixes like "PH:" or "TEL:"
  clean = clean.replace(/^(?:TEL|PH|PHONE|MOB|MOBILE)\s*[:.\-]?\s*/i, '').trim();
  if (clean.length <= maxLen) return clean;

  // If multiple phone numbers exist ("033-22521234 / +91 9830012345"), take first
  const firstPart = clean.split(/[\/;|,]/)[0]?.trim() ?? clean;
  if (firstPart.length <= maxLen) return firstPart;

  // Strip spaces, dashes, parentheses while preserving optional leading '+'
  const compact = firstPart.replace(/[\s\-().]/g, '');
  if (compact.length <= maxLen) return compact;

  // Strip leading '+' if still > 15 chars
  const noPlus = compact.replace(/^\+/, '');
  if (noPlus.length <= maxLen) return noPlus;

  return noPlus.slice(0, maxLen);
}

/**
 * Canonicalizes a state name/alias to the exact portal option string
 * (e.g., "ODISHA" -> "ORISSA", "NEW DELHI" -> "DELHI", "PUDUCHERRY" -> "PONDICHERRY").
 */
export function canonicalizeIndianState(raw: string): string {
  const up = normalizeSpacesUpper(raw);
  if (!up) return '';
  const stripped = up.replace(/[.,]+$/g, '').trim();
  if (STATE_ALIASES[stripped]) return STATE_ALIASES[stripped];

  for (const state of SORTED_STATES_BY_LENGTH) {
    if (stripped === state) return state;
  }

  for (const [alias, canonical] of Object.entries(STATE_ALIASES)) {
    if (alias.length >= 4 && new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(stripped)) {
      return canonical;
    }
  }

  for (const state of SORTED_STATES_BY_LENGTH) {
    if (new RegExp(`\\b${state}\\b`).test(stripped)) {
      return state;
    }
  }

  return stripped;
}

/**
 * Canonicalizes common Indian city/district spelling variations to exact
 * portal `#pos_dist_id1` option values (e.g., "HOWRAH" -> "HAWRAH",
 * "BENGALURU" -> "BANGALORE", "DARJEELING" -> "DARJILING").
 */
export function canonicalizeIndianDistrict(raw: string): string {
  const up = normalizeSpacesUpper(raw).replace(/[.,]+$/g, '').trim();
  if (!up) return '';
  return DISTRICT_ALIASES[up] ?? up;
}

/** Multi-word portal district names, so "... SALT LAKE NORTH 24 PARGANAS" splits correctly. */
const MULTI_WORD_DISTRICTS = [
  'NORTH 24 PARGANAS', 'SOUTH 24 PARGANAS', 'NORTH TWENTY FOUR PARGANAS',
  'SOUTH TWENTY FOUR PARGANAS', 'UTTAR DINAJPUR', 'DAKSHIN DINAJPUR',
  'PURBA MEDINIPUR', 'PASCHIM MEDINIPUR', 'EAST MIDNAPORE', 'WEST MIDNAPORE',
  'PURBA BARDHAMAN', 'PASCHIM BARDHAMAN', 'NEW DELHI', 'CENTRAL DELHI',
  'NORTH DELHI', 'SOUTH DELHI', 'EAST DELHI', 'WEST DELHI', 'NORTH EAST DELHI',
  'NORTH WEST DELHI', 'SOUTH EAST DELHI', 'SOUTH WEST DELHI', 'BANGALORE URBAN',
  'BANGALORE RURAL', 'UTTARA KANNADA', 'DAKSHINA KANNADA', 'MUMBAI SUBURBAN',
  'MUMBAI CITY', 'NAVI MUMBAI', 'NORTH GOA', 'SOUTH GOA', 'NORTH TRIPURA',
  'SOUTH TRIPURA', 'WEST TRIPURA', 'EAST KHASI HILLS', 'WEST KHASI HILLS',
  'EAST GARO HILLS', 'WEST GARO HILLS', 'SOUTH GARO HILLS', 'JAINTIA HILLS',
  'KAMRUP METROPOLITAN', 'KARBI ANGLONG', 'DIMA HASAO', 'EAST SIKKIM',
  'WEST SIKKIM', 'NORTH SIKKIM', 'SOUTH SIKKIM', 'GAUTAM BUDDHA NAGAR',
  'KANPUR NAGAR', 'KANPUR DEHAT', 'LAKHIMPUR KHERI', 'RAE BARELI', 'EAST GODAVARI',
  'WEST GODAVARI', 'SRI GANGANAGAR', 'SAWAI MADHOPUR', 'EAST SINGHBHUM',
  'WEST SINGHBHUM', 'EAST CHAMPARAN', 'WEST CHAMPARAN', 'THE NILGIRIS',
  'EASTERN WEST KHASI HILLS DISTRICT', 'PURBA CHAMPARAN', 'PASHCHIM CHAMPARAN', 'KOCH BIHAR', 'COOCH BEHAR',
];

const KNOWN_DISTRICTS = new Set<string>([
  ...MULTI_WORD_DISTRICTS,
  ...Object.keys(DISTRICT_ALIASES),
  ...Object.values(DISTRICT_ALIASES),
  ...INDIA_CITY_HUB_HINTS.map((h) => h.district),
]);

/** Towns that map to a differently named district: real address text, never stripped. */
const TOWN_ALIASES = new Set([
  'SILIGURI', 'BAGDOGRA', 'KURSEONG', 'MANGALORE', 'MANGALURU', 'NOIDA',
  'GREATER NOIDA', 'GUWAHATI', 'DISPUR', 'AGARTALA', 'SHILLONG', 'BHUBANESWAR',
  'BHUBANESHWAR', 'KOCHI', 'COCHIN', 'SECUNDERABAD',
]);

const STATE_SUFFIXES = [
  ...INDIAN_PORTAL_STATES,
  ...Object.keys(STATE_ALIASES).filter((a) => a.length >= 4),
].sort((a, b) => b.length - a.length);

const trimAddressEnd = (text: string): string => text.replace(/[\s,.;:-]+$/, '');

/** Removes `suffix` from the end of `text` on a word boundary, or returns null. */
function dropSuffix(text: string, suffix: string): string | null {
  if (!suffix || !text.endsWith(suffix)) return null;
  const rest = text.slice(0, -suffix.length);
  return rest === '' || /[\s,.;:/-]$/.test(rest) ? trimAddressEnd(rest) : null;
}

/**
 * Drops every trailing district / state / "INDIA" from an address line; the visa
 * form has separate State and District dropdowns for them.
 */
export function stripTrailingIndianLocation(
  raw: string,
  stateRaw: string,
  districtRaw: string
): string {
  const original = normalizeSpacesUpper(raw);
  const state = canonicalizeIndianState(stateRaw);
  const district = canonicalizeIndianDistrict(districtRaw);
  if (!original || (!state && !district)) return original;

  let text = trimAddressEnd(original);
  let removed = false;
  for (;;) {
    let next = dropSuffix(text, 'INDIA');
    if (next === null && state) {
      for (const suffix of STATE_SUFFIXES) {
        if (canonicalizeIndianState(suffix) !== state) continue;
        next = dropSuffix(text, suffix);
        if (next !== null) break;
      }
    }
    if (next === null && district) {
      for (const suffix of new Set([district, ...KNOWN_DISTRICTS])) {
        if (TOWN_ALIASES.has(suffix)) continue;
        if (canonicalizeIndianDistrict(suffix) !== district) continue;
        next = dropSuffix(text, suffix);
        if (next !== null) break;
      }
    }
    if (next === null) return removed ? text : original;
    text = next;
    removed = true;
  }
}

/**
 * Splits a Webfile "Address 2" that ends in "<DISTRICT> <STATE>" (as printed by the
 * portal) into the clean address text plus its district and state.
 */
export function splitTrailingIndianLocation(raw: string): {
  text: string;
  state: string;
  district: string;
} {
  const original = normalizeSpacesUpper(raw);
  const text = trimAddressEnd(original);

  let state = '';
  let rest = text;
  for (const suffix of STATE_SUFFIXES) {
    const dropped = dropSuffix(text, suffix);
    if (dropped !== null) {
      state = canonicalizeIndianState(suffix);
      rest = dropped;
      break;
    }
  }
  if (!state) return { text: original, state: '', district: '' };

  const words = rest.split(' ').filter(Boolean);
  let district = '';
  for (let n = Math.min(5, words.length); n >= 1 && !district; n -= 1) {
    const tail = words.slice(-n).join(' ').replace(/^.*,/, '').trim();
    if (KNOWN_DISTRICTS.has(tail)) district = tail;
  }
  // Unlisted single-word district: the portal always prints it right before the state.
  const lastWord = words[words.length - 1] ?? '';
  if (!district && /^[A-Z]{3,}$/.test(lastWord) && !/^(?:ROAD|STREET|LANE|MARKET|NAGAR|INDIA)$/.test(lastWord)) {
    district = lastWord;
  }

  return {
    text: stripTrailingIndianLocation(original, state, district),
    state,
    district: canonicalizeIndianDistrict(district),
  };
}

/**
 * Scans Reference in India / Hospital / Address strings in priority order
 * to infer an Indian `{ state, district }` when explicit fields are missing.
 */
export function inferIndianStateAndDistrictFromTexts(
  texts: string[],
  knownStateRaw = ''
): { state: string; district: string } {
  const knownState = canonicalizeIndianState(knownStateRaw);
  const nonEmptyTexts = texts
    .map((t) => normalizeSpacesUpper(t))
    .filter(Boolean);

  // 1. Scan for known city / hospital / tourist hub keywords in priority order
  for (const text of nonEmptyTexts) {
    for (const hint of INDIA_CITY_HUB_HINTS) {
      if (hint.patterns.some((rx) => rx.test(text))) {
        if (!knownState || knownState === hint.state) {
          return {
            state: knownState || hint.state,
            district: hint.district,
          };
        }
      }
    }
  }

  // 2. Scan for explicit state names or state aliases embedded in address text
  let matchedState = knownState;
  if (!matchedState) {
    for (const text of nonEmptyTexts) {
      const candidate = canonicalizeIndianState(text);
      if (
        (INDIAN_PORTAL_STATES as readonly string[]).includes(candidate)
      ) {
        matchedState = candidate;
        break;
      }
    }
  }

  // 3. Single-city UTs share state & district name
  let matchedDistrict = '';
  if (matchedState === 'CHANDIGARH') matchedDistrict = 'CHANDIGARH';
  else if (matchedState === 'PONDICHERRY') matchedDistrict = 'PONDICHERRY';
  else if (matchedState === 'LAKSHADWEEP') matchedDistrict = 'LAKSHADWEEP';
  else if (matchedState === 'DELHI') matchedDistrict = 'DELHI';

  return {
    state: matchedState,
    district: matchedDistrict,
  };
}

function joinDistinctAddressParts(parts: string[]): string {
  const cleaned = parts
    .map((p) => p.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  if (cleaned.length === 0) return '';
  if (cleaned.length === 1) return cleaned[0];

  const unique: string[] = [];
  for (const part of cleaned) {
    const up = part.toUpperCase();
    const alreadyCovered = unique.some((u) => {
      const uUp = u.toUpperCase();
      return uUp === up || uUp.includes(up);
    });
    if (!alreadyCovered) {
      unique.push(part);
    }
  }
  return unique.join(', ');
}

export interface DerivedPlaceOfStay {
  place_of_stay1: string;
  pos_address1: string;
  pos_state_id1: string;
  pos_dist_id1: string;
  pos_phone1: string;
  pos_email1: string;
}

/**
 * Resolves the last-step "Address at Place of Stay/Hotel" fields from an applicant's
 * `FieldMap`. A stay/hotel that is present (`place_of_stay1` / `pos_*` / `hotel_*`) is
 * used on its own, so a hotel never gets the reference's phone or address, unless it is
 * the same place. Only when there is none does it fall back to "Reference in India" (`nameofsponsor_ind` / `add*ofsponsor_ind` /
 * `stateofsponsor_ind` / `districtofsponsor_ind` / `phoneofsponsor_ind`), and finally
 * India Medical Hospital (`hsptNameInd` / `hsptAddInd` / `phInd` / `emailInd`).
 */
export function derivePlaceOfStayFromFieldMap(
  fm: Partial<FieldMap>
): DerivedPlaceOfStay {
  const compactName = (v: unknown): string =>
    typeof v === 'string' ? v.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
  const stayName = compactName(fm.place_of_stay1) || compactName(fm.hotel_name);
  const hasOwnStay = Boolean(
    stayName || compactName(fm.pos_address1) || compactName(fm.hotel_address)
  );
  const mayUse = (name: unknown): boolean =>
    !hasOwnStay || (stayName !== '' && stayName === compactName(name));
  const useReference = mayUse(fm.nameofsponsor_ind);
  const useHospital = mayUse(fm.hsptNameInd);

  const s = (k: keyof FieldMap): string => {
    if (!useReference && k.endsWith('ofsponsor_ind')) return '';
    if (!useHospital && /^(?:hsptNameInd|hsptAddInd|phInd|emailInd)$/.test(k)) return '';
    if (hasOwnStay && k.startsWith('places_visited')) return '';
    return typeof fm[k] === 'string' ? (fm[k] as string).trim() : '';
  };

  const refIndAddressCombined = joinDistinctAddressParts([
    s('add1ofsponsor_ind'),
    s('add2ofsponsor_ind'),
  ]);

  const rawPlace =
    s('place_of_stay1') ||
    s('hotel_name') ||
    s('nameofsponsor_ind') ||
    s('hsptNameInd');

  const rawAddress =
    s('pos_address1') ||
    s('hotel_address') ||
    refIndAddressCombined ||
    s('hsptAddInd');

  const rawPhone =
    s('pos_phone1') ||
    s('hotel_phone') ||
    s('phoneofsponsor_ind') ||
    s('phInd');

  const rawEmail = (s('pos_email1') || s('emailInd')).toLowerCase();

  const explicitStateRaw =
    s('pos_state_id1') || s('hotel_state') || s('stateofsponsor_ind');
  const explicitDistrictRaw =
    s('pos_dist_id1') || s('districtofsponsor_ind');

  const canonicalExplicitState = canonicalizeIndianState(explicitStateRaw);
  const canonicalExplicitDistrict = canonicalizeIndianDistrict(
    explicitDistrictRaw
  );

  let resolvedState = (INDIAN_PORTAL_STATES as readonly string[]).includes(
    canonicalExplicitState
  )
    ? canonicalExplicitState
    : '';
  let resolvedDistrict = canonicalExplicitDistrict;

  if (!resolvedState || !resolvedDistrict) {
    const inferred = inferIndianStateAndDistrictFromTexts(
      [
        explicitDistrictRaw,
        s('pos_address1'),
        s('add2ofsponsor_ind'),
        s('add1ofsponsor_ind'),
        s('hotel_address'),
        s('hsptAddInd'),
        s('nameofsponsor_ind'),
        s('hotel_name'),
        s('hsptNameInd'),
        s('places_visited'),
        s('places_visited2'),
      ],
      resolvedState || explicitStateRaw
    );
    if (!resolvedState && inferred.state) {
      resolvedState = inferred.state;
    }
    if (!resolvedDistrict && inferred.district) {
      if (!resolvedState || resolvedState === inferred.state) {
        resolvedDistrict = inferred.district;
      }
    }
  }

  return {
    place_of_stay1: clampPortalText(rawPlace.toUpperCase(), 50),
    pos_address1: clampPortalText(rawAddress.toUpperCase(), 50),
    pos_state_id1: (resolvedState || canonicalExplicitState).toUpperCase(),
    pos_dist_id1: resolvedDistrict.toUpperCase(),
    pos_phone1: formatPortalPhone(rawPhone, 15),
    pos_email1: clampPortalText(rawEmail, 50).toLowerCase(),
  };
}

