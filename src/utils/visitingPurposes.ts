export interface VisitingPurposeOption {
  index: number;
  code: string;
  shortLabel: string;
  fullText: string;
  category:
    | 'BUSINESS'
    | 'STUDENT'
    | 'TOURIST'
    | 'TRANSIT'
    | 'JOURNALIST'
    | 'DIPLOMATIC'
    | 'OFFICIAL'
    | 'MEDICAL'
    | 'FAMILY'
    | 'MISCELLANEOUS'
    | 'WORK'
    | 'OTHER';
  visaServiceId: string;
  disabled?: boolean;
}

export const VISITING_PURPOSES: VisitingPurposeOption[] = [
  {
    index: 0,
    code: '',
    shortLabel: 'Select Purpose',
    fullText: 'Select Purpose',
    category: 'OTHER',
    visaServiceId: '',
    disabled: true,
  },
  {
    index: 1,
    code: 'B1',
    shortLabel: 'BUSINESS VISA (B1)',
    fullText:
      'BUSINESS VISA (B1) -  FOR ALL BUSINESS ACTIVITIES [OTHER THAN THOSE COVERED BY B-2, B-3 AND B-4 VISAS',
    category: 'BUSINESS',
    visaServiceId: '3',
  },
  {
    index: 2,
    code: 'B2',
    shortLabel: 'BUSINESS VISA (B2)',
    fullText:
      'BUSINESS VISA (B2) -  FOR SPORTS PERSONS AND COACHES INCLUDING THOSE ENGAGED IN COMMERCIAL SPORTS EVENTS IN INDIA ON CONTRACT WITH REMUNERATION.',
    category: 'BUSINESS',
    visaServiceId: '3',
  },
  {
    index: 3,
    code: 'B3',
    shortLabel: 'BUSINESS VISA (B3)',
    fullText:
      'BUSINESS VISA (B3) -  FOR FOREIGN NATIONALS COMING TO INDIA FOR PARTICIPATION IN CULTURAL/COMMERCIAL PERFORMANCES OR CONCERTS AND ALSO FOR THOSE INVOLVED IN PERFORMATIVE ARTS LIKE ACTING, DANCE, ETC.',
    category: 'BUSINESS',
    visaServiceId: '3',
  },
  {
    index: 4,
    code: 'PRS',
    shortLabel: 'BUSINESS VISA (PRS)',
    fullText:
      'BUSINESS VISA (PRS) -  PERMANENT RESIDENCY STATUS FOR FOREIGN INVESTORS',
    category: 'BUSINESS',
    visaServiceId: '3',
  },
  {
    index: 5,
    code: 'B5',
    shortLabel: 'BUSINESS VISA (B5)',
    fullText:
      'BUSINESS VISA (B5) -  CONFERENCE (FOR ATTENDING INTERNATIONAL CONFERENCES/SEMINARS/WORKSHOPS).',
    category: 'BUSINESS',
    visaServiceId: '12',
  },
  {
    index: 6,
    code: 'B6',
    shortLabel: 'BUSINESS VISA (B6)',
    fullText:
      'BUSINESS VISA (B6) -  FILM(FOR FOREIGN NATIONALS COMING FOR SHOOTING OF FEATURE FILMS, REALITY TV & WEB SHOWS/SERIES, COMMERCIAL TV SERIALS/SHOWS & WEB SHOWS/ SERIES FOR LOCATION RECCE).',
    category: 'BUSINESS',
    visaServiceId: '3',
  },
  {
    index: 7,
    code: 'S1',
    shortLabel: 'STUDENT VISA (S1)',
    fullText:
      'STUDENT VISA (S1) -  FOR HIGHER EDUCATION(INCLUDING IN SOUTH ASIAN UNIVERSITY AND NALANDA UNIVERSITY),PROVISIONAL STUDENT VISA, FOR SHORT TERM COURSES, FOR THOSE COMING UNDER STUDENT EXACHANGE PROGRAMME AND FOR THOSE COMING TO PURSUE EDUCATION,TRAINING AND SKILL DEVELOPMENT IN AYUSH PRACTICES ETC.',
    category: 'STUDENT',
    visaServiceId: '6',
  },
  {
    index: 8,
    code: 'S2',
    shortLabel: 'STUDENT VISA (S2)',
    fullText: 'STUDENT VISA (S2) -  SCHOOL EDUCATION IN INDIA',
    category: 'STUDENT',
    visaServiceId: '6',
  },
  {
    index: 9,
    code: 'S3',
    shortLabel: 'STUDENT VISA (S3)',
    fullText:
      'STUDENT VISA (S3) -  FOR STUDIES IN YOGA, VEDIC CULTURE AND INDIAN SYSTEMS OF MUSIC AND DANCE FOR BUDDHIST STUDIES AND PROGRAMS AND COURSES ON INDIAN LANGUAGES AND INDIAN KNOWLEDGE SYSTEM.',
    category: 'STUDENT',
    visaServiceId: '6',
  },
  {
    index: 10,
    code: 'S4',
    shortLabel: 'STUDENT VISA (S4)',
    fullText:
      'STUDENT VISA (S4) -  FOR RESEARCH SCHOLAR, VISITING RESEARCH FACULTY, RESEARCH SCHOLAR ON BILATERAL EXCHANGE PROGRAMME , MEMBERS OF BOTANICAL, SCIENTIFIC, ANTHROPOLOGICAL ETC. EXPEDITIONS AND G-20 TALENT VISA.',
    category: 'STUDENT',
    visaServiceId: '6',
  },
  {
    index: 11,
    code: 'S5',
    shortLabel: 'STUDENT VISA (S5)',
    fullText:
      'STUDENT VISA (S5) -  FOR THOSE COMING FOR INTERNSHIP IN INDIA (INCLUDING THOSE COMING UNDER FRENCH VIE PROGRAMME.',
    category: 'STUDENT',
    visaServiceId: '6',
  },
  {
    index: 12,
    code: 'T1',
    shortLabel: 'TOURIST VISA (T1)',
    fullText:
      'TOURIST VISA (T1) -  FOR TOURISM RECREATION, SIGHTSEEING CASUAL VISIT TO MEET FRIENDS OR RELATIVES, ATTENDING A SHORT TERM YOGA PROGRAMME, SHORT DURATION MEDICAL TREATMENT (INCLUDING TREATMENT UNDER AYUSH SYSTEMS), SHORT TERM COURSES ON LOCAL LANGUAGES, MUSIC, DANCE , ARTS AND CRAFTS, COOKING, MEDICINE ETC. WHICH SHOULD NOT BE A FORMAL OR STRUCTURED COURSE/PROGRAMME (COURSE NOT EXCEEDING 6 MONTHS DURATION AND NOT ISSUED WITH A QUALIFYING CERTIFICATE/DIPLOMA ETC.) AND VOLUNTARY WORK OF SHORT DURATION( FOR A MAXIMUM PERIOD OF ONE MONTH, WHICH DO NOT INVOLVE ANY MONETARY PAYMENT OR CONSIDERATION OF ANY KIND IN RETURN ETC. AND NO OTHER PURPOSE/ACTIVITY.',
    category: 'TOURIST',
    visaServiceId: '1',
  },
  {
    index: 13,
    code: 'T2',
    shortLabel: 'TOURIST VISA (T2)',
    fullText:
      'TOURIST VISA (T2) -  FOR FOREIGN NATIONALS COMING FOR MOUNTAINEERING EXPEDITIONS.',
    category: 'TOURIST',
    visaServiceId: '1',
  },
  {
    index: 14,
    code: 'TR',
    shortLabel: 'Transit Visa (TR)',
    fullText:
      'Transit Visa (TR) -  TRAVELLING THROUGH INDIA TO A DESTINATION OUTSIDE INDIA',
    category: 'TRANSIT',
    visaServiceId: '7',
  },
  {
    index: 15,
    code: 'J1',
    shortLabel: 'JOURNALIST VISA (J1)',
    fullText:
      'JOURNALIST VISA (J1) -  FOR JOURNALISTS ACCREDITED IN INDIA AND ALSO FOR JOURNALISTS VISITING INDIA FOR ANY PURPOSE INCLUDING TOURISM, CONFERENCE ETC',
    category: 'JOURNALIST',
    visaServiceId: '2',
  },
  {
    index: 16,
    code: 'J2',
    shortLabel: 'JOURNALIST VISA (J2)',
    fullText:
      'JOURNALIST VISA (J2) -  FOR SHOOTING OF ADVERTISEMENT/DOCUMENTARY FILMS ETC.',
    category: 'JOURNALIST',
    visaServiceId: '2',
  },
  {
    index: 17,
    code: 'D-1',
    shortLabel: 'DIPLOMATIC VISA (D-1)',
    fullText:
      'DIPLOMATIC VISA (D-1) -  DIPLOMAT ASSIGNED IN INDIA (ON DIPLOMATIC PASSPORT ONLY)',
    category: 'DIPLOMATIC',
    visaServiceId: '2',
  },
  {
    index: 18,
    code: 'D-2',
    shortLabel: 'DIPLOMATIC VISA (D-2)',
    fullText:
      'DIPLOMATIC VISA (D-2) -  DIPLOMAT ON A VISIT TO INDIA FOR MEETINGS AND OTHER OFFICIAL PURPOSE (ON DIPLOMATIC PASSPORT ONLY)',
    category: 'DIPLOMATIC',
    visaServiceId: '2',
  },
  {
    index: 19,
    code: 'D-3',
    shortLabel: 'DIPLOMATIC VISA (D-3)',
    fullText:
      'DIPLOMATIC VISA (D-3) -  DIPLOMAT ASSIGNED TO NON-UN INTERNATIONAL ORGANIZATION  (SUCH AS ADB , ICRISAT, ICRC ETC) IN INDIA',
    category: 'DIPLOMATIC',
    visaServiceId: '2',
  },
  {
    index: 20,
    code: 'D-4',
    shortLabel: 'DIPLOMATIC VISA (D-4)',
    fullText:
      'DIPLOMATIC VISA (D-4) -  UN DIPLOMAT ASSIGNED TO INDIA .',
    category: 'DIPLOMATIC',
    visaServiceId: '2',
  },
  {
    index: 21,
    code: 'D-5',
    shortLabel: 'DIPLOMATIC VISA (D-5)',
    fullText: 'DIPLOMATIC VISA (D-5) -  UN DIPLOMAT ON A VISIT TO INDIA.',
    category: 'DIPLOMATIC',
    visaServiceId: '2',
  },
  {
    index: 22,
    code: 'D-1X',
    shortLabel: 'DIPLOMATIC VISA (D-1X)',
    fullText:
      'DIPLOMATIC VISA (D-1X) -  DEPENDENT OF DIPLOMAT(DIPLOMAT ASSIGNED IN INDIA (ON DIPLOMATIC PASSPORT ONLY))',
    category: 'DIPLOMATIC',
    visaServiceId: '2',
  },
  {
    index: 23,
    code: 'D-2X',
    shortLabel: 'DIPLOMATIC VISA (D-2X)',
    fullText:
      'DIPLOMATIC VISA (D-2X) -  DEPENDENT OF DIPLOMAT(DIPLOMAT ON A VISIT TO INDIA FOR MEETINGS AND OTHER OFFICIAL PURPOSE (ON DIPLOMATIC PASSPORT ONLY)))',
    category: 'DIPLOMATIC',
    visaServiceId: '2',
  },
  {
    index: 24,
    code: 'D-3X',
    shortLabel: 'DIPLOMATIC VISA (D-3X)',
    fullText:
      'DIPLOMATIC VISA (D-3X) -  DEPENDENT OF DIPLOMAT(DIPLOMAT ASSIGNED TO NON-UN INTERNATIONAL ORGANIZATION IN INDIA)',
    category: 'DIPLOMATIC',
    visaServiceId: '2',
  },
  {
    index: 25,
    code: 'D-4X',
    shortLabel: 'DIPLOMATIC VISA (D-4X)',
    fullText:
      'DIPLOMATIC VISA (D-4X) -  DEPENDENT OF UN DIPLOMAT ASSIGNED TO INDIA .',
    category: 'DIPLOMATIC',
    visaServiceId: '2',
  },
  {
    index: 26,
    code: 'D-5X',
    shortLabel: 'DIPLOMATIC VISA (D-5X)',
    fullText:
      'DIPLOMATIC VISA (D-5X) -  DEPENDENT OF UN DIPLOMAT ON A VISIT TO INDIA.)',
    category: 'DIPLOMATIC',
    visaServiceId: '2',
  },
  {
    index: 27,
    code: 'O1',
    shortLabel: 'OFFICIAL VISA (O1)',
    fullText:
      'OFFICIAL VISA (O1) -  NON-DIPLOMATIC OFFICIAL ASSIGNED TO A DIPLOMATIC MISSION IN INDIA (OFFICIAL/SERVICE/SPECIAL PASSPORT ONLY)',
    category: 'OFFICIAL',
    visaServiceId: '2',
  },
  {
    index: 28,
    code: 'O2',
    shortLabel: 'OFFICIAL VISA (O2)',
    fullText:
      'OFFICIAL VISA (O2) -  NON-DIPLOMATIC OFFICIAL ON A VISIT TO INDIA FOR OFFICIAL PURPOSE',
    category: 'OFFICIAL',
    visaServiceId: '2',
  },
  {
    index: 29,
    code: 'O3',
    shortLabel: 'OFFICIAL VISA (O3)',
    fullText:
      'OFFICIAL VISA (O3) -  UN NON-DIPLOMATIC OFFICIAL ASSIGNED TO INDIA',
    category: 'OFFICIAL',
    visaServiceId: '2',
  },
  {
    index: 30,
    code: 'O4',
    shortLabel: 'OFFICIAL VISA (O4)',
    fullText:
      'OFFICIAL VISA (O4) -  UN NON-DIPLOMATIC OFFICIAL ON A VISIT TO INDIA',
    category: 'OFFICIAL',
    visaServiceId: '2',
  },
  {
    index: 31,
    code: 'O-1X',
    shortLabel: 'OFFICIAL VISA (O-1X)',
    fullText:
      'OFFICIAL VISA (O-1X) -  DEPENDENT OF NON-DIPLOMATIC OFFICIAL ASSIGNED IN INDIA',
    category: 'OFFICIAL',
    visaServiceId: '2',
  },
  {
    index: 32,
    code: 'O-2X',
    shortLabel: 'OFFICIAL VISA (O-2X)',
    fullText:
      'OFFICIAL VISA (O-2X) -  DEPENDENT OF NON-DIPLOMATIC OFFICIAL VISITING INDIA',
    category: 'OFFICIAL',
    visaServiceId: '2',
  },
  {
    index: 33,
    code: 'O-3X',
    shortLabel: 'OFFICIAL VISA (O-3X)',
    fullText:
      'OFFICIAL VISA (O-3X) -  DEPENDENT OF UN NON-DIPLOMATIC OFFICIAL ASSIGNED TO INDIA',
    category: 'OFFICIAL',
    visaServiceId: '2',
  },
  {
    index: 34,
    code: 'O-4X',
    shortLabel: 'OFFICIAL VISA (O-4X)',
    fullText:
      'OFFICIAL VISA (O-4X) -  DEPENDENT OF UN NON-DIPLOMATIC OFFICIAL ON A VISIT TO INDIA',
    category: 'OFFICIAL',
    visaServiceId: '2',
  },
  {
    index: 35,
    code: 'VISITOR',
    shortLabel: 'VISITOR VISA',
    fullText: '-  VISITOR VISA',
    category: 'OTHER',
    visaServiceId: '2',
    disabled: true,
  },
  {
    index: 36,
    code: 'M1',
    shortLabel: 'MEDICAL VISA (M1)',
    fullText:
      'MEDICAL VISA (M1) -  FOR FOREIGN NATIONALS COMING FOR MEDICAL TREATMENT (OTHER THAN THOSE UNDER AYUSH  SYSTEMS).',
    category: 'MEDICAL',
    visaServiceId: '16',
  },
  {
    index: 37,
    code: 'M2',
    shortLabel: 'MEDICAL VISA (M2)',
    fullText:
      'MEDICAL VISA (M2) -  FOR MEDICAL ATTENDANTS OF THOSE COMING UNDER M-1 VISA.',
    category: 'MEDICAL',
    visaServiceId: '18',
  },
  {
    index: 38,
    code: 'M3',
    shortLabel: 'MEDICAL VISA (M3)',
    fullText:
      'MEDICAL VISA (M3) -  FOR FOREIGN NATIONALS COMING FOR TREATMENT UNDER AYUSH SYSTEMS.',
    category: 'MEDICAL',
    visaServiceId: '16',
  },
  {
    index: 39,
    code: 'M4',
    shortLabel: 'MEDICAL VISA (M4)',
    fullText:
      'MEDICAL VISA (M4) -  FOR ATTENDANTS OF THOSE COMING ON M-3 VISA.',
    category: 'MEDICAL',
    visaServiceId: '18',
  },
  {
    index: 40,
    code: 'V',
    shortLabel: 'VISIT VISA (V)',
    fullText: 'VISIT VISA (V) -  VISITOR VISA',
    category: 'OTHER',
    visaServiceId: '2',
    disabled: true,
  },
  {
    index: 41,
    code: 'B-1X',
    shortLabel: 'FAMILY VISA (B-1X)',
    fullText:
      'FAMILY VISA (DEPENDENT FOR BUSINESS VISA) (B-1X) -  FOR DEPENDENT OF THOSE COMING TO ESTABLISH AN INDUSTRIAL/ BUSINESS VENTURE, THOSE REQUIRED TO TRAVEL FREQUENTLY ON LONG-TERM BUSINESS ACTIVITIES AND FOR INVESTORS.',
    category: 'FAMILY',
    visaServiceId: '2',
  },
  {
    index: 42,
    code: 'B-2X',
    shortLabel: 'FAMILY VISA (B-2X)',
    fullText:
      'FAMILY VISA (DEPENDENT FOR BUSINESS VISA) (B-2X) -  FOR DEPENDENT OF BUSINESS VISA HOLDERS OF ALL OTHER BUSINESS ACTIVITIES (OTHER THAN THOSE COVERED UNDER B-1 AND SPORTS PERSONS).',
    category: 'FAMILY',
    visaServiceId: '2',
  },
  {
    index: 43,
    code: 'E-1X',
    shortLabel: 'FAMILY VISA (E-1X)',
    fullText:
      'FAMILY VISA (DEPENDENT FOR WORK VISA) (E-1X) -  FOR DEPENDENTS ALL CASES OF EMPLOYMENT (INCLUDING INTRA COMPANY TRANSFEREES BUT EXCLUDING THOSE COVERED BY E-2 AND E-3 VISAS.',
    category: 'FAMILY',
    visaServiceId: '2',
  },
  {
    index: 44,
    code: 'E-2X',
    shortLabel: 'FAMILY VISA (E-2X)',
    fullText:
      'FAMILY VISA (DEPENDENT FOR WORK VISA) (E-2X) -  FOR DEPENDENTS FOR EMPLOYMENT IN NGOS.',
    category: 'FAMILY',
    visaServiceId: '2',
  },
  {
    index: 45,
    code: 'E-3X',
    shortLabel: 'FAMILY VISA (E-3X)',
    fullText:
      'FAMILY VISA (DEPENDENT FOR WORK VISA) (E-3X) -  FOR DEPENDENTS FOR MISSIONARY/RELIGIOUS WORKER OF APPROVED ORGANIZATION.',
    category: 'FAMILY',
    visaServiceId: '2',
  },
  {
    index: 46,
    code: 'J-1X',
    shortLabel: 'FAMILY VISA (J-1X)',
    fullText:
      'FAMILY VISA (DEPENDENT FOR JOURNALIST VISA) (J-1X) -  DEPENDENTS OF FOREIGN AUDIO-VISUAL OR PRINT MEDIA JOURNALISTS ACCREDITED IN INDIA',
    category: 'FAMILY',
    visaServiceId: '2',
  },
  {
    index: 47,
    code: 'S-1X',
    shortLabel: 'FAMILY VISA (S-1X)',
    fullText:
      'FAMILY VISA (DEPENDENT FOR STUDENT VISA) (S-1X) -  FOR DEPENDENTS OF THOSE COMING UNDER S-1 VISA (FOR HIGHER EDUCATION (INCLUDING IN SOUTH ASIAN UNIVERSITY AND NALANDA UNIVERSITY), PROVISIONAL STUDENT VISA, FOR SHORT TERM COURSES AND FOR THOSE COMING UNDER STUDENT EXCHANGE PROGRAMME)',
    category: 'FAMILY',
    visaServiceId: '2',
  },
  {
    index: 48,
    code: 'S-3X',
    shortLabel: 'FAMILY VISA (S-3X)',
    fullText:
      'FAMILY VISA (DEPENDENT FOR STUDENT VISA) (S-3X) -  FOR DEPENDENDS OF STUDENT STUDYING YOGA, VEDIC CULTURE, INDIAN SYSTEM OF MUSIC AND DANCE AND BUDDHIST STUDIES',
    category: 'FAMILY',
    visaServiceId: '2',
  },
  {
    index: 49,
    code: 'S-5X',
    shortLabel: 'FAMILY VISA (S-5X)',
    fullText:
      'FAMILY VISA (DEPENDENT FOR STUDENT VISA) (S-5X) -  FOR DEPENDENTS OF STUDENT FOR  RESEARCH SCHOLAR, VISITING RESEARCH FACULTY, RESEARCH SCHOLAR ON BILATERAL EXCHANGE PROGRAMME, MEMBERS OF BOTANICAL,L SCIENTIFIC, ANTHROPOLOGICAL ETC. EXPEDITIONS',
    category: 'FAMILY',
    visaServiceId: '2',
  },
  {
    index: 50,
    code: 'P1',
    shortLabel: 'PAKISTAN VISA (P1)',
    fullText:
      'PAKISTAN SPECIFIC VISA (P1) -  VISITOR VISA FOR PAKISTAN NATIONALS COMING TO VISIT RELATIVES OR FRIENDS OR FOR ANY OTHER LEGITIMATE PURPOSE.',
    category: 'OTHER',
    visaServiceId: '2',
    disabled: true,
  },
  {
    index: 51,
    code: 'P2',
    shortLabel: 'PAKISTAN VISA (P2)',
    fullText:
      'PAKISTAN SPECIFIC VISA (P2) -  PILGRIM VISA FOR PAKISTAN NATIONALS COMING UNDER RELIGIOUS PROTOCOL.',
    category: 'OTHER',
    visaServiceId: '2',
    disabled: true,
  },
  {
    index: 52,
    code: 'P3',
    shortLabel: 'PAKISTAN VISA (P3)',
    fullText:
      'PAKISTAN SPECIFIC VISA (P3) -  GROUP PILGRIM VISA FOR MINORITY COMMUNITIES IN PAKISTAN.',
    category: 'OTHER',
    visaServiceId: '2',
    disabled: true,
  },
  {
    index: 53,
    code: 'X1',
    shortLabel: 'MISCELLANEOUS VISA (X1)',
    fullText:
      'MISCELLANEOUS VISA (X1) -  FOR PERSONS OF INDIAN ORIGIN AND SPOUSE AND CHILDREN OF AN INDIAN CITIZEN / PERSON OF INDIAN ORIGIN / OCI CARDHOLDER (OTHER THAN THOSE REGISTERED AS OCI CARDHOLDER)',
    category: 'MISCELLANEOUS',
    visaServiceId: '2',
  },
  {
    index: 54,
    code: 'X2',
    shortLabel: 'MISCELLANEOUS VISA (X2)',
    fullText:
      'MISCELLANEOUS VISA (X2) -  FOR THOSE COMING TO JOIN AUROVILLE FOUNDATION, AUROBINDO  ASHRAM, MISSIONARIES OF CHARITY, TEMPLES OR SIMILAR APPROVED ORGANIZATIONS AND FOR FOREIGN BUDDHIST MONKS COMING TO INDIA FOR JOINING THE BUDDHIST MONASTRIES/OTHER BUDDHIST ORGANIZATIONS FOR CHARITY WORK.',
    category: 'MISCELLANEOUS',
    visaServiceId: '2',
  },
  {
    index: 55,
    code: 'X3',
    shortLabel: 'MISCELLANEOUS VISA (X3)',
    fullText:
      'MISCELLANEOUS VISA (X3) -  DOUBLE ENTRY VISA(FOR BANGLADESHI NATIONALS ONLY). FOR THOSE COMING TO INDIA TO APPLY FOR A VISIT IN FOREIGN MISSIONS ACCREDITED TO BOTH INDIA AND BANGLADESH.',
    category: 'MISCELLANEOUS',
    visaServiceId: '19',
  },
  {
    index: 56,
    code: 'X-Misc',
    shortLabel: 'MISCELLANEOUS VISA (X-Misc)',
    fullText:
      'MISCELLANEOUS VISA (X-Misc) -  FOR PURPOSES WHICH ARE NOT COVERED BY ANY OTHER VISA CATEGORY.',
    category: 'MISCELLANEOUS',
    visaServiceId: '2',
  },
  {
    index: 57,
    code: 'E1',
    shortLabel: 'WORK VISA (E1)',
    fullText:
      'WORK VISA (E1) -  ALL CASES OF EMPLOYMENT (INCLUDING INTRA COMPANY TRANSFEREES BUT EXCLUDING THOSE COVERED BY E-2 AND E-3 VISAS.',
    category: 'WORK',
    visaServiceId: '4',
  },
  {
    index: 58,
    code: 'E2',
    shortLabel: 'WORK VISA (E2)',
    fullText: 'WORK VISA (E2) -  FOR EMPLOYMENT IN NGOS.',
    category: 'WORK',
    visaServiceId: '4',
  },
  {
    index: 59,
    code: 'E3',
    shortLabel: 'WORK VISA (E3)',
    fullText:
      'WORK VISA (E3) -  FOR MISSIONARY/RELIGIOUS WORKER OF APPROVED ORGANIZATION.',
    category: 'WORK',
    visaServiceId: '4',
  },
];

/**
 * Normalizes text for purpose search/matching
 */
function clean(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Finds the closest purpose option by code, index, or partial text
 */
export function findVisitingPurpose(
  query: string | number
): VisitingPurposeOption | undefined {
  if (typeof query === 'number') {
    return VISITING_PURPOSES.find((p) => p.index === query);
  }

  const trimmed = query.trim();
  if (!trimmed) return undefined;

  // Exact index as string
  const num = parseInt(trimmed, 10);
  if (!isNaN(num) && num >= 0 && num < VISITING_PURPOSES.length) {
    const byIdx = VISITING_PURPOSES.find((p) => p.index === num);
    if (byIdx) return byIdx;
  }

  const qClean = clean(trimmed);

  // Exact code match (e.g. "T1", "M1", "B1")
  const byCode = VISITING_PURPOSES.find(
    (p) => p.code && clean(p.code) === qClean
  );
  if (byCode) return byCode;

  // Whole label, then an explicit "(D-1X)" code: "(D-1X)" text also contains the "D-1" label
  const byWhole =
    VISITING_PURPOSES.find(
      (p) => clean(p.shortLabel) === qClean || clean(p.fullText) === qClean
    ) ?? VISITING_PURPOSES.find((p) => hasPurposeCode(trimmed, p.code));
  if (byWhole) return byWhole;

  // By partial label or full text
  const byExact = VISITING_PURPOSES.find(
    (p) =>
      clean(p.shortLabel) === qClean ||
      clean(p.fullText) === qClean ||
      clean(p.fullText).includes(qClean) ||
      qClean.includes(clean(p.shortLabel))
  );
  if (byExact) return byExact;

  // Fuzzy match on tokens
  const words = trimmed.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  if (words.length > 0) {
    return VISITING_PURPOSES.find((p) => {
      const pText = p.fullText.toLowerCase();
      return words.every((w) => pText.includes(w));
    });
  }

  return undefined;
}

const PURPOSE_BY_VISA_SERVICE: Record<string, string> = {
  '1': 'T1',
  '3': 'B1',
  '4': 'E1',
  '6': 'S1',
  '7': 'TR',
  '12': 'B5',
  '16': 'M1',
  '18': 'M2',
  '19': 'X3',
};

/** The purpose saved in a profile, or the usual one for its visa type when none is saved. */
export function resolveProfilePurpose(
  purpose: string | undefined,
  visaServiceId: string | undefined
): VisitingPurposeOption | undefined {
  return (
    findVisitingPurpose(purpose ?? '') ??
    findVisitingPurpose(PURPOSE_BY_VISA_SERVICE[visaServiceId?.trim() ?? ''] ?? '')
  );
}

/** True when a portal option's text carries exactly this code, e.g. "(E1)" but not "(E-1X)". */
export function hasPurposeCode(text: string, code: string): boolean {
  if (!code) return false;
  return Array.from(text.matchAll(/\(([^()]*)\)/g)).some(([, inner]) => clean(inner) === clean(code));
}
