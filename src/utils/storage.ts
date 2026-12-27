import {
  BgdIdEntry,
  createEmptyFieldMap,
  createEmptyProfile,
  CustomSelectorMapping,
  CustomSelectorsMap,
  FieldMap,
  IvacPaymentInfo,
  TempAppIdEntry,
  TSExportBundle,
  TSProfile,
} from '../types/profile';
import { PASSPORT_AI_ENABLED } from './buildFlags';
import { derivePlaceOfStayFromFieldMap } from './placeOfStay';

export const STORAGE_KEYS = {
  PROFILES: 'ts_autofill_profiles',
  ACTIVE_PROFILE_ID: 'ts_autofill_active_profile_id',
  GEMINI_API_KEY: 'ts_autofill_gemini_api_key',
  GEMINI_MODEL: 'ts_autofill_gemini_model',
  GEMINI_KEY_SEED_VERSION: 'ts_autofill_gemini_seed_version',
  CUSTOM_SELECTORS: 'ts_autofill_custom_selectors',
  INSPECTOR_TARGET_FIELD: 'ts_autofill_inspector_target_field',
  PENDING_UI_TAB: 'ts_autofill_pending_ui_tab',
  BGD_IDS: 'ts_autofill_bgd_ids',
  TEMP_APP_IDS: 'ts_autofill_temp_app_ids',
  WIDGET_COLLAPSED: 'ts_autofill_widget_collapsed',
} as const;

export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
export const GEMINI_MODEL_FALLBACKS = [
  'gemini-3.8-flash',
  'gemini-3-flash-preview',
  'gemini-3.6-flash',
  'gemini-3.1-flash-lite',
] as const;

export function getEnvGeminiApiKey(): string {
  try {
    return (import.meta.env?.VITE_GEMINI_API_KEY ?? '').trim();
  } catch {
    return '';
  }
}

const DEPRECATED_GEMINI_MODELS = new Set([
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
  'gemini-1.5-pro',
]);

export function normalizeGeminiModelId(rawModel?: string): string {
  const cleaned = (rawModel ?? '').trim().replace(/^models\//i, '');
  if (!cleaned || DEPRECATED_GEMINI_MODELS.has(cleaned.toLowerCase())) {
    return DEFAULT_GEMINI_MODEL;
  }
  return cleaned;
}

function hasChromeStorage(): boolean {
  return (
    typeof chrome !== 'undefined' &&
    typeof chrome.storage !== 'undefined' &&
    typeof chrome.storage.local !== 'undefined'
  );
}

async function storageGet<T>(key: string): Promise<T | undefined> {
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(key);
    return result[key] as T | undefined;
  }
  const raw = localStorage.getItem(key);
  if (raw === null) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return raw as unknown as T;
  }
}

async function storageSet<T>(key: string, value: T): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [key]: value });
    return;
  }
  localStorage.setItem(key, JSON.stringify(value));
}

async function storageRemove(key: string): Promise<void> {
  if (hasChromeStorage()) {
    await chrome.storage.local.remove(key);
    return;
  }
  localStorage.removeItem(key);
}

type UnknownRecord = Record<string, unknown>;

function asRecord(val: unknown): UnknownRecord | undefined {
  return typeof val === 'object' && val !== null && !Array.isArray(val)
    ? (val as UnknownRecord)
    : undefined;
}

function pickStr(...candidates: unknown[]): string | undefined {
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim() !== '') {
      return c;
    }
  }
  return undefined;
}

function mapMissionToCode(rawMission: string | undefined): string {
  if (!rawMission) return 'BGDD';
  const upper = rawMission.trim().toUpperCase();
  if (['BGDD', 'BGDC', 'BGDR', 'BGDS', 'BGDK'].includes(upper)) return upper;
  if (upper.includes('CHITTAGONG') || upper.includes('CHATTOGRAM')) return 'BGDC';
  if (upper.includes('RAJSHAHI')) return 'BGDR';
  if (upper.includes('SYLHET')) return 'BGDS';
  if (upper.includes('KHULNA')) return 'BGDK';
  if (upper.includes('DHAKA')) return 'BGDD';
  return upper;
}

function mapCountryToCode(rawCountry: string | undefined): string {
  if (!rawCountry) return '';
  const upper = rawCountry.trim().toUpperCase();
  if (upper === 'BANGLADESH') return 'BGD';
  if (upper === 'INDIA') return 'IND';
  return upper;
}

function mapVisaTypeToServiceId(rawVisa: string | undefined): string {
  if (!rawVisa) return '';
  const upper = rawVisa.trim().toUpperCase();
  if (/^\d+$/.test(upper)) return upper;
  if (upper.includes('MEDICAL ATTENDANT')) return '18';
  if (upper.includes('MEDICAL')) return '16';
  if (upper.includes('TOURIST')) return '1';
  if (upper.includes('BUSINESS')) return '3';
  if (upper.includes('EMPLOYMENT')) return '4';
  if (upper.includes('STUDENT')) return '6';
  if (upper.includes('CONFERENCE')) return '12';
  if (upper.includes('DOUBLE')) return '19';
  return upper;
}

function mapMaritalStatusToCode(rawStatus: string | undefined): string {
  if (!rawStatus) return '';
  const v = rawStatus.trim().toLowerCase();
  if (v === '0' || v === '1') return v;
  if (v.includes('married')) return '0';
  if (v.includes('single') || v.includes('unmarried')) return '1';
  return rawStatus.trim().toUpperCase();
}

/**
 * Normalizes a TSProfile (v5.0.4) OR migrates legacy Phase 1/2 profiles into TSProfile.
 */
export function normalizeProfile(
  rawInput: Partial<TSProfile> | UnknownRecord
): TSProfile {
  const raw = rawInput as UnknownRecord;
  const baseFieldMap = createEmptyFieldMap();

  const rawFieldMap = asRecord(raw.fieldMap);
  const name =
    pickStr(raw.name, raw.profileName) || 'Imported Applicant';
  const sourceRaw = pickStr(raw.source);
  const source: TSProfile['source'] =
    sourceRaw === 'pdf' || sourceRaw === 'passport' || sourceRaw === 'manual'
      ? sourceRaw
      : 'manual';

  let fieldMap: FieldMap;

  if (rawFieldMap) {
    // Native TS Autofill v5.0.4 TSProfile
    const mergedMap: Record<string, string> = { ...baseFieldMap };
    for (const key of Object.keys(baseFieldMap) as Array<keyof FieldMap>) {
      const val = rawFieldMap[key];
      if (typeof val === 'string') {
        mergedMap[key] = val;
      } else if (typeof val === 'number' || typeof val === 'boolean') {
        mergedMap[key] = String(val);
      }
    }
    fieldMap = mergedMap as unknown as FieldMap;
  } else {
    // Migrate legacy Phase 1 or Phase 2 profile into exact TSProfile.fieldMap
    const reg = asRecord(raw.registration);
    const ppt = asRecord(raw.passport);
    const addr = asRecord(raw.addressFamily);
    const prof = asRecord(raw.profession);
    const visa = asRecord(raw.visaDetails);
    const prev = asRecord(raw.previousVisa);

    const pa = asRecord(raw.presentAddress);
    const perm = asRecord(raw.permanentAddress);
    const fth = asRecord(raw.father);
    const mth = asRecord(raw.mother);
    const sps = asRecord(raw.spouse);
    const refInd = asRecord(raw.refIndia);
    const refHm = asRecord(raw.refHome);

    const mission = mapMissionToCode(
      pickStr(raw.lastMission, raw.indianMission, reg?.mission)
    );
    const nat = mapCountryToCode(
      pickStr(raw.nationality, reg?.nationality) ?? 'BGD'
    );
    const email = pickStr(raw.email, reg?.email) ?? '';
    const visitedBefore =
      raw.visitedIndiaBefore === true || prev?.hasVisitedIndiaBefore === true;
    const otherPpt =
      raw.anyOtherPassport === true || ppt?.hasOtherPassport === true;
    const pakOrigin =
      raw.parentsGrandparentsPakistanOrigin === true ||
      addr?.parentsGrandparentsPakistanOrigin === true;
    const refused =
      raw.visaRefusedOrDeported === true ||
      prev?.hasVisaRefusedOrDeported === true;
    const mil =
      raw.workedInMilitaryPoliceSecurity === true ||
      prof?.workedInMilitaryPoliceSecurity === true;
    const saarc =
      raw.saarcVisited === true ||
      asRecord(raw.saarcAndAdditional)?.hasVisitedSaarcLast3Years === true;

    fieldMap = {
      ...baseFieldMap,
      visa_country_code: nat || 'BGD',
      mission_code: mission || 'BGDD',
      nationality_code: nat || 'BGD',
      visa_service_id:
        mapVisaTypeToServiceId(pickStr(raw.visaType, reg?.visaType)) || '1',
      purpose: pickStr(raw.purpose, reg?.visaSubType, visa?.purposeOfVisit) ?? '',

      surname: pickStr(raw.surname, ppt?.surname) ?? '',
      givenName: pickStr(raw.givenName, ppt?.givenName) ?? '',
      gender: pickStr(raw.gender, ppt?.gender) ?? '',
      dob: pickStr(raw.dob, reg?.dateOfBirth) ?? '',
      birth_place: pickStr(raw.birthPlace, ppt?.townCityOfBirth) ?? '',
      country_birth: mapCountryToCode(
        pickStr(raw.birthCountry, ppt?.countryOfBirth) ?? 'BGD'
      ),
      nic_number: pickStr(raw.nationalId, ppt?.citizenshipNationalId) ?? '',
      identity_marks:
        pickStr(raw.visibleMark, ppt?.visibleIdentificationMarks) ?? 'NIL',
      religion: pickStr(raw.religion, ppt?.religion) ?? '',
      education:
        pickStr(raw.education, ppt?.educationalQualification) ?? '',
      nationality_by:
        pickStr(
          raw.nationalityByBirth,
          ppt?.nationalityByBirthOrNaturalization
        )?.toUpperCase() ?? 'BY BIRTH',
      prev_nationality: mapCountryToCode(
        pickStr(raw.prevNationality, ppt?.prevNationality) ?? ''
      ),

      passport_no: pickStr(raw.passportNo, ppt?.passportNumber) ?? '',
      passport_issue_place:
        pickStr(raw.passportPlaceOfIssue, ppt?.placeOfIssue) ?? 'DHAKA',
      passport_issue_date:
        pickStr(raw.passportIssueDate, ppt?.dateOfIssue) ?? '',
      passport_expiry_date:
        pickStr(raw.passportExpiryDate, ppt?.dateOfExpiry) ?? '',
      other_passport: otherPpt ? 'YES' : 'NO',
      other_ppt_no: pickStr(raw.otherPassportNo, ppt?.otherPassportNumber) ?? '',
      other_ppt_country: mapCountryToCode(
        pickStr(raw.otherPassportCountry, ppt?.otherPassportCountry)
      ),
      other_ppt_issue_place:
        pickStr(raw.otherPassportIssuePlace, ppt?.otherPassportIssuePlace) ?? '',
      other_ppt_issue_date:
        pickStr(raw.otherPassportIssueDate, ppt?.otherPassportIssueDate) ?? '',
      other_ppt_nat: mapCountryToCode(
        pickStr(raw.otherPassportNationality, ppt?.otherPassportNationality)
      ),

      pres_country: mapCountryToCode(
        pickStr(pa?.country, addr?.presentCountry) ?? 'BGD'
      ),
      pres_add1: pickStr(pa?.houseStreet, addr?.presentHouseStreet) ?? '',
      pres_add2: pickStr(pa?.villageTown, addr?.presentVillageTownCity) ?? '',
      state_name:
        pickStr(pa?.stateDistrict, addr?.presentStateProvinceDistrict) ?? '',
      pincode: pickStr(pa?.postalCode, addr?.presentPostalZipCode) ?? '',
      pres_phone: pickStr(pa?.phone, addr?.presentPhone) ?? '',
      mobile: pickStr(pa?.mobile, addr?.presentMobile, pa?.phone) ?? '',
      email_id: email,
      email_re: pickStr(raw.reEnterEmail, reg?.reEnterEmail, email) ?? '',
      perm_address1:
        pickStr(perm?.houseStreet, addr?.permanentHouseStreet) ?? '',
      perm_address2:
        pickStr(perm?.villageTown, addr?.permanentVillageTownCity) ?? '',
      perm_address3:
        pickStr(perm?.stateDistrict, addr?.permanentStateProvinceDistrict) ?? '',

      fthrname: pickStr(fth?.name, addr?.fatherName) ?? '',
      father_nationality: mapCountryToCode(
        pickStr(fth?.nationality, addr?.fatherNationality) ?? 'BGD'
      ),
      father_previous_nationality: mapCountryToCode(
        pickStr(fth?.prevNationality, addr?.fatherPrevNationality)
      ),
      father_place_of_birth:
        pickStr(fth?.birthPlace, addr?.fatherPlaceOfBirth) ?? '',
      father_country_of_birth: mapCountryToCode(
        pickStr(fth?.birthCountry, addr?.fatherCountryOfBirth) ?? 'BGD'
      ),

      mother_name: pickStr(mth?.name, addr?.motherName) ?? '',
      mother_nationality: mapCountryToCode(
        pickStr(mth?.nationality, addr?.motherNationality) ?? 'BGD'
      ),
      mother_previous_nationality: mapCountryToCode(
        pickStr(mth?.prevNationality, addr?.motherPrevNationality)
      ),
      mother_place_of_birth:
        pickStr(mth?.birthPlace, addr?.motherPlaceOfBirth) ?? '',
      mother_country_of_birth: mapCountryToCode(
        pickStr(mth?.birthCountry, addr?.motherCountryOfBirth) ?? 'BGD'
      ),

      marital_status: mapMaritalStatusToCode(
        pickStr(raw.maritalStatus, addr?.maritalStatus)
      ),
      spouse_name: pickStr(sps?.name, addr?.spouseName) ?? '',
      spouse_nationality: mapCountryToCode(
        pickStr(sps?.nationality, addr?.spouseNationality) ?? 'BGD'
      ),
      spouse_previous_nationality: mapCountryToCode(
        pickStr(sps?.prevNationality, addr?.spousePrevNationality)
      ),
      spouse_place_of_birth:
        pickStr(sps?.birthPlace, addr?.spousePlaceOfBirth) ?? '',
      spouse_country_of_birth: mapCountryToCode(
        pickStr(sps?.birthCountry, addr?.spouseCountryOfBirth) ?? 'BGD'
      ),
      grandparent_pakistan: pakOrigin ? 'YES' : 'NO',
      grandparent_details:
        pickStr(raw.pakistanOriginDetails, addr?.pakistanOriginDetails) ?? '',

      duration:
        pickStr(raw.durationMonths, visa?.durationOfVisaMonths) ?? '6',
      visa_entry_id:
        pickStr(raw.entries, visa?.numberOfEntries)?.toUpperCase() ??
        'MULTIPLE',
      jouryney_id:
        pickStr(
          raw.expectedJourneyDate,
          raw.expectedArrivalDate,
          visa?.expectedDateOfJourney,
          reg?.expectedDateOfArrival
        ) ?? '',
      entrypoint: pickStr(raw.portOfArrival, visa?.portOfArrival) ?? '',
      exitpointprc: pickStr(raw.portOfExit, visa?.portOfExit) ?? '',
      places_visited: pickStr(raw.placesToVisit, visa?.placesToVisit) ?? '',
      places_visited2: pickStr(raw.placesToVisit2, visa?.placesToVisit2) ?? '',
      hsptNameInd:
        pickStr(raw.medicalHospitalIndiaName, visa?.medicalHospitalIndiaName) ??
        '',
      hsptAddInd:
        pickStr(
          raw.medicalHospitalIndiaAddress,
          visa?.medicalHospitalIndiaAddress
        ) ?? '',
      phInd:
        pickStr(
          raw.medicalHospitalIndiaPhone,
          visa?.medicalHospitalIndiaPhone
        ) ?? '',
      business_company_ind:
        pickStr(
          raw.business_company_ind,
          raw.businessCompanyInd,
          raw.companyNameInd,
          visa?.businessCompany,
          visa?.companyNameInIndia
        ) ?? '',
      business_address_ind:
        pickStr(
          raw.business_address_ind,
          raw.businessAddressInd,
          raw.companyAddressInd,
          visa?.businessAddress,
          visa?.companyAddressInIndia
        ) ?? '',
      business_phone_ind:
        pickStr(
          raw.business_phone_ind,
          raw.businessPhoneInd,
          raw.companyPhoneInd,
          visa?.businessPhone,
          visa?.companyPhoneInIndia
        ) ?? '',
      business_email_ind:
        pickStr(
          raw.business_email_ind,
          raw.businessEmailInd,
          raw.companyEmailInd,
          visa?.businessEmail,
          visa?.companyEmailInIndia
        ) ?? '',
      docNameMsn:
        pickStr(
          raw.medicalHospitalHomeDoctorName,
          visa?.medicalHospitalHomeDoctorName
        ) ?? '',

      visited_india_before: visitedBefore ? 'YES' : 'NO',
      old_visa_flag: visitedBefore ? 'Y' : 'N',
      old_visa_flag1: visitedBefore ? 'Y' : '',
      old_visa_flag2: visitedBefore ? '' : 'N',
      prv_visit_add1:
        pickStr(raw.prevAddressInIndia, prev?.prevIndiaAddress) ?? '',
      visited_city:
        pickStr(raw.prevCitiesVisited, prev?.prevIndiaCitiesVisited) ?? '',
      old_visa_no: pickStr(raw.prevVisaNo, prev?.prevVisaNumber) ?? '',
      old_visa_type_id:
        pickStr(raw.prevVisaType, prev?.prevVisaType) ?? '',
      oldvisaissueplace:
        pickStr(raw.prevVisaPlaceOfIssue, prev?.prevVisaPlaceOfIssue) ?? '',
      oldvisaissuedate:
        pickStr(raw.prevVisaIssueDate, prev?.prevVisaDateOfIssue) ?? '',
      country_visited:
        pickStr(
          raw.countriesVisitedLast10Years,
          asRecord(raw.saarcAndAdditional)?.countriesVisitedLast10Years
        ) ?? '',
      saarc_flag: saarc ? 'Y' : 'N',
      saarc_flag1: saarc ? 'Y' : '',
      saarc_flag2: saarc ? '' : 'N',
      visa_refused_before: refused ? 'YES' : 'NO',
      refuse_flag: refused ? 'Y' : 'N',
      refuse_flag1: refused ? 'Y' : '',
      refuse_flag2: refused ? '' : 'N',
      refuse_details:
        pickStr(raw.visaRefusalDetails, prev?.visaRefusalDetails) ?? '',

      occupation:
        pickStr(raw.presentOccupation, prof?.presentOccupation) ?? '',
      empname:
        pickStr(raw.employerName, prof?.employerOrBusinessName) ?? '',
      empdesignation: pickStr(raw.designation, prof?.designation) ?? '',
      empaddress: pickStr(raw.employerAddress, prof?.employerAddress) ?? '',
      empphone: pickStr(raw.employerPhone, prof?.employerPhone) ?? '',
      military_organization: mil ? 'YES' : 'NO',
      previous_organization:
        pickStr(raw.militaryOrganization, prof?.militaryOrganization) ?? '',
      previous_designation:
        pickStr(raw.militaryDesignation, prof?.militaryDesignation) ?? '',
      previous_rank: pickStr(raw.militaryRank, prof?.militaryRank) ?? '',
      previous_posting:
        pickStr(raw.militaryPlaceOfPosting, prof?.militaryPlaceOfPosting) ?? '',

      nameofsponsor_ind:
        pickStr(refInd?.name, visa?.referenceInIndiaName) ?? '',
      add1ofsponsor_ind:
        pickStr(refInd?.address, visa?.referenceInIndiaAddress) ?? '',
      phoneofsponsor_ind:
        pickStr(refInd?.phone, visa?.referenceInIndiaPhone) ?? '',
      nameofsponsor_msn:
        pickStr(refHm?.name, visa?.referenceInHomeCountryName) ?? '',
      add1ofsponsor_msn:
        pickStr(refHm?.address, visa?.referenceInHomeCountryAddress) ?? '',
      phoneofsponsor_msn:
        pickStr(refHm?.phone, visa?.referenceInHomeCountryPhone) ?? '',
    };
  }

  const base = createEmptyProfile(name, source);
  const rawEdited = asRecord(raw.editedFields);
  const editedFields: Record<string, number> = {};
  if (rawEdited) {
    for (const [k, v] of Object.entries(rawEdited)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        editedFields[k] = v;
      }
    }
  }

  const rawUpdatedAt =
    typeof raw.updatedAt === 'number'
      ? raw.updatedAt
      : typeof raw.updatedAt === 'string' && !Number.isNaN(Date.parse(raw.updatedAt))
      ? Date.parse(raw.updatedAt)
      : Date.now();

  const rawIvac = asRecord(raw.ivac);
  const ivac: IvacPaymentInfo = {
    ...base.ivac!,
    ...(rawIvac ?? {}),
    familyApplicants: Array.isArray(rawIvac?.familyApplicants)
      ? (rawIvac.familyApplicants as IvacPaymentInfo['familyApplicants'])
      : base.ivac!.familyApplicants,
  };

  const lastMission =
    pickStr(raw.lastMission, fieldMap.mission_code) || 'BGDD';

  return {
    id: pickStr(raw.id) ?? base.id,
    name,
    lastMission: mapMissionToCode(lastMission),
    source,
    updatedAt: rawUpdatedAt,
    editedFields,
    fieldMap,
    ...(typeof raw.photo === 'string' && raw.photo ? { photo: raw.photo } : {}),
    ...(typeof raw.passportPdf === 'string' && raw.passportPdf
      ? { passportPdf: raw.passportPdf }
      : {}),
    ivac,
  };
}

/**
 * Merges partial extracted fields into an existing TSProfile without
 * clobbering already-populated fields with blanks.
 */
export function mergeProfileUpdates(
  existing: TSProfile,
  patch: Partial<TSProfile>
): { merged: TSProfile; updatedCount: number } {
  let updatedCount = 0;
  const nextFieldMap: FieldMap = { ...existing.fieldMap };

  if (patch.fieldMap) {
    for (const key of Object.keys(patch.fieldMap) as Array<keyof FieldMap>) {
      const val = patch.fieldMap[key];
      if (typeof val === 'string' && val.trim() !== '') {
        if (nextFieldMap[key] !== val) {
          updatedCount += 1;
        }
        nextFieldMap[key] = val;
      }
    }
  }

  const nextIvac: IvacPaymentInfo = {
    ...(existing.ivac ?? createEmptyProfile().ivac!),
  };
  if (patch.ivac) {
    for (const [k, v] of Object.entries(patch.ivac)) {
      if (typeof v === 'string' && v.trim() !== '') {
        (nextIvac as unknown as Record<string, unknown>)[k] = v;
      }
    }
  }

  const isGenericName =
    !existing.name.trim() ||
    existing.name === 'New Applicant' ||
    existing.name === 'Imported Applicant';
  const inferredName =
    patch.name?.trim() ||
    [nextFieldMap.givenName, nextFieldMap.surname]
      .filter(Boolean)
      .join(' ')
      .trim();

  if (!nextFieldMap.email_re && nextFieldMap.email_id) {
    nextFieldMap.email_re = nextFieldMap.email_id;
  }

  const stayKeys = [
    'place_of_stay1',
    'pos_address1',
    'pos_state_id1',
    'pos_dist_id1',
    'pos_phone1',
    'pos_email1',
  ] as const;
  // A new hotel replaces the whole block, so it never keeps the old hotel's phone or email
  if (patch.fieldMap?.place_of_stay1?.trim()) {
    for (const k of stayKeys) nextFieldMap[k] = patch.fieldMap[k] ?? '';
  }
  // Fill blank Section H from Reference in India / Hospital only when no hotel is known
  const derivedStay = derivePlaceOfStayFromFieldMap(nextFieldMap);
  for (const k of stayKeys) {
    if (!nextFieldMap[k]?.trim() && derivedStay[k]) {
      nextFieldMap[k] = derivedStay[k];
      updatedCount += 1;
    }
  }
  if (!nextIvac.fullName && (nextFieldMap.givenName || nextFieldMap.surname)) {
    nextIvac.fullName = [nextFieldMap.givenName, nextFieldMap.surname]
      .filter(Boolean)
      .join(' ')
      .trim();
  }
  if (!nextIvac.email && nextFieldMap.email_id) {
    nextIvac.email = nextFieldMap.email_id;
  }
  if (!nextIvac.phone && (nextFieldMap.mobile || nextFieldMap.pres_phone)) {
    nextIvac.phone = nextFieldMap.mobile || nextFieldMap.pres_phone;
  }

  const merged: TSProfile = {
    ...existing,
    name: isGenericName && inferredName ? inferredName : existing.name,
    lastMission:
      patch.lastMission ||
      nextFieldMap.mission_code ||
      existing.lastMission ||
      'BGDD',
    source: patch.source ?? existing.source,
    updatedAt: Date.now(),
    fieldMap: nextFieldMap,
    ...(patch.photo ? { photo: patch.photo } : existing.photo ? { photo: existing.photo } : {}),
    ...(patch.passportPdf
      ? { passportPdf: patch.passportPdf }
      : existing.passportPdf
      ? { passportPdf: existing.passportPdf }
      : {}),
    ivac: nextIvac,
  };

  return { merged, updatedCount };
}

export async function getProfiles(): Promise<TSProfile[]> {
  const stored = await storageGet<unknown[]>(STORAGE_KEYS.PROFILES);
  if (!Array.isArray(stored)) return [];
  return stored.map((p) => normalizeProfile(p as UnknownRecord));
}

export async function getProfileById(id: string): Promise<TSProfile | null> {
  const profiles = await getProfiles();
  return profiles.find((p) => p.id === id) ?? null;
}

export async function saveProfile(profile: TSProfile): Promise<TSProfile[]> {
  const profiles = await getProfiles();
  const normalized = normalizeProfile({
    ...profile,
    updatedAt: Date.now(),
  });

  const idx = profiles.findIndex((p) => p.id === normalized.id);
  const nextProfiles =
    idx >= 0
      ? profiles.map((p, i) => (i === idx ? normalized : p))
      : [normalized, ...profiles];

  await storageSet(STORAGE_KEYS.PROFILES, nextProfiles);

  const webFile = normalized.ivac?.webFileNumber?.trim().toUpperCase() ?? '';
  if (/^BGD[A-Z0-9]{6,20}$/.test(webFile)) {
    const existingBgd = await getBgdIds();
    if (existingBgd[normalized.id]?.id !== webFile) {
      await saveBgdId(normalized.id, {
        at: existingBgd[normalized.id]?.at ?? Date.now(),
        id: webFile,
        temp: existingBgd[normalized.id]?.temp ?? '',
      });
    }
  }

  const activeId = await getActiveProfileId();
  if (!activeId) {
    await setActiveProfileId(normalized.id);
  }

  return nextProfiles;
}

export async function upsertProfiles(
  incoming: TSProfile[]
): Promise<TSProfile[]> {
  const existing = await getProfiles();
  const map = new Map<string, TSProfile>();
  for (const p of existing) {
    map.set(p.id, p);
  }
  for (const p of incoming) {
    const normalized = normalizeProfile(p);
    map.set(normalized.id, normalized);
  }
  const merged = Array.from(map.values());
  await storageSet(STORAGE_KEYS.PROFILES, merged);

  const activeId = await getActiveProfileId();
  if (!activeId && merged.length > 0) {
    await setActiveProfileId(merged[0].id);
  }
  return merged;
}

export async function deleteProfile(id: string): Promise<TSProfile[]> {
  const profiles = await getProfiles();
  const remaining = profiles.filter((p) => p.id !== id);
  await storageSet(STORAGE_KEYS.PROFILES, remaining);

  const activeId = await getActiveProfileId();
  if (activeId === id) {
    await setActiveProfileId(remaining[0]?.id ?? null);
  }

  return remaining;
}

export async function duplicateProfile(id: string): Promise<TSProfile | null> {
  const existing = await getProfileById(id);
  if (!existing) return null;

  const freshId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `profile_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const copy: TSProfile = {
    ...structuredClone(existing),
    id: freshId,
    name: `${existing.name} (Copy)`,
    updatedAt: Date.now(),
  };

  await saveProfile(copy);
  await setActiveProfileId(copy.id);
  return copy;
}

export async function getActiveProfileId(): Promise<string | null> {
  const id = await storageGet<string>(STORAGE_KEYS.ACTIVE_PROFILE_ID);
  return id ?? null;
}

export async function setActiveProfileId(id: string | null): Promise<void> {
  if (!id) {
    await storageRemove(STORAGE_KEYS.ACTIVE_PROFILE_ID);
    return;
  }
  await storageSet(STORAGE_KEYS.ACTIVE_PROFILE_ID, id);
}

export async function getActiveProfile(): Promise<TSProfile | null> {
  const [profiles, activeId] = await Promise.all([
    getProfiles(),
    getActiveProfileId(),
  ]);
  if (profiles.length === 0) return null;
  if (activeId) {
    const match = profiles.find((p) => p.id === activeId);
    if (match) return match;
  }
  return profiles[0];
}

export async function seedDefaultGeminiConfigIfNeeded(): Promise<void> {
  const storedModel = await storageGet<string>(STORAGE_KEYS.GEMINI_MODEL);
  if (storedModel !== undefined) {
    await storageRemove(STORAGE_KEYS.GEMINI_MODEL);
  }
}

export async function getGeminiApiKey(): Promise<string> {
  if (!PASSPORT_AI_ENABLED) return '';
  const envKey = getEnvGeminiApiKey();
  if (envKey) return envKey;
  const key = await storageGet<string>(STORAGE_KEYS.GEMINI_API_KEY);
  return typeof key === 'string' ? key.trim() : '';
}

export async function setGeminiApiKey(apiKey: string): Promise<void> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    await storageRemove(STORAGE_KEYS.GEMINI_API_KEY);
    return;
  }
  await storageSet(STORAGE_KEYS.GEMINI_API_KEY, trimmed);
}

export async function getGeminiModel(): Promise<string> {
  return DEFAULT_GEMINI_MODEL;
}

export async function getCustomSelectors(): Promise<CustomSelectorsMap> {
  const raw = await storageGet<CustomSelectorsMap>(STORAGE_KEYS.CUSTOM_SELECTORS);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return raw;
}

export async function saveCustomSelector(
  mapping: CustomSelectorMapping
): Promise<CustomSelectorsMap> {
  const current = await getCustomSelectors();
  const next: CustomSelectorsMap = {
    ...current,
    [mapping.fieldKey]: {
      ...mapping,
      updatedAt: new Date().toISOString(),
    },
  };
  await storageSet(STORAGE_KEYS.CUSTOM_SELECTORS, next);
  return next;
}

export async function removeCustomSelector(
  fieldKey: string
): Promise<CustomSelectorsMap> {
  const current = await getCustomSelectors();
  const next = { ...current };
  delete next[fieldKey];
  await storageSet(STORAGE_KEYS.CUSTOM_SELECTORS, next);
  return next;
}

export async function clearCustomSelectors(): Promise<void> {
  await storageRemove(STORAGE_KEYS.CUSTOM_SELECTORS);
}

export async function getInspectorTargetField(): Promise<string> {
  const fieldKey = await storageGet<string>(STORAGE_KEYS.INSPECTOR_TARGET_FIELD);
  return typeof fieldKey === 'string' ? fieldKey : 'mission_code';
}

export async function setInspectorTargetFieldStorage(
  fieldKey: string
): Promise<void> {
  await storageSet(STORAGE_KEYS.INSPECTOR_TARGET_FIELD, fieldKey);
}

export async function getBgdIds(): Promise<Record<string, BgdIdEntry>> {
  const raw = await storageGet<Record<string, BgdIdEntry>>(STORAGE_KEYS.BGD_IDS);
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
}

export async function saveBgdId(
  profileKey: string,
  entry: BgdIdEntry
): Promise<void> {
  const current = await getBgdIds();
  await storageSet(STORAGE_KEYS.BGD_IDS, {
    ...current,
    [profileKey]: entry,
  });
}

export async function getTempAppIds(): Promise<Record<string, TempAppIdEntry>> {
  const raw = await storageGet<Record<string, TempAppIdEntry>>(
    STORAGE_KEYS.TEMP_APP_IDS
  );
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  // IDs are used without "-"; this also cleans ones saved or imported with it
  return Object.fromEntries(
    Object.entries(raw).map(([key, entry]) => [
      key,
      typeof entry?.id === 'string' ? { ...entry, id: entry.id.replace(/-/g, '') } : entry,
    ])
  );
}

export async function saveTempAppId(
  profileKey: string,
  entry: TempAppIdEntry
): Promise<void> {
  const current = await getTempAppIds();
  await storageSet(STORAGE_KEYS.TEMP_APP_IDS, {
    ...current,
    [profileKey]: entry,
  });
}

export async function mergeBgdAndTempIds(
  bgdIds?: Record<string, BgdIdEntry>,
  tempAppIds?: Record<string, TempAppIdEntry>
): Promise<void> {
  if (bgdIds && typeof bgdIds === 'object') {
    const cur = await getBgdIds();
    await storageSet(STORAGE_KEYS.BGD_IDS, { ...cur, ...bgdIds });
  }
  if (tempAppIds && typeof tempAppIds === 'object') {
    const cur = await getTempAppIds();
    await storageSet(STORAGE_KEYS.TEMP_APP_IDS, { ...cur, ...tempAppIds });
  }
}

/**
 * Exports profiles in exact TS Autofill v5.0.4 TSExportBundle JSON format.
 */
export async function exportTSAutofillBundle(
  profiles: TSProfile[]
): Promise<string> {
  const [bgdIds, tempAppIds] = await Promise.all([
    getBgdIds(),
    getTempAppIds(),
  ]);

  const cleanProfiles: TSProfile[] = profiles.map((p) => {
    const { ivac: _ivac, ...rest } = p;
    return rest;
  });

  const bundle: TSExportBundle = {
    kind: 'ts-autofill-profiles',
    app: 'TS Autofill',
    version: '5.0.4',
    exportedAt: new Date().toISOString(),
    count: cleanProfiles.length,
    profiles: cleanProfiles,
    bgdIds,
    tempAppIds,
  };

  return JSON.stringify(bundle, null, 2);
}

export interface ParsedImportPayload {
  profiles: TSProfile[];
  bgdIds?: Record<string, BgdIdEntry>;
  tempAppIds?: Record<string, TempAppIdEntry>;
}

/**
 * Parses an imported TS Autofill v5.0.4 TSExportBundle, TSProfile[], TSProfile,
 * or legacy profile JSON into normalized TSProfile objects.
 */
export function parseImportedProfilesJson(rawJson: string): ParsedImportPayload {
  const parsed: unknown = JSON.parse(rawJson);

  if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
    const rec = parsed as UnknownRecord;
    if (
      rec.kind === 'ts-autofill-profiles' &&
      Array.isArray(rec.profiles)
    ) {
      const valid = rec.profiles.filter(
        (item): item is UnknownRecord =>
          typeof item === 'object' && item !== null && !Array.isArray(item)
      );
      if (valid.length === 0) {
        throw new Error('TS Autofill bundle contains no valid profiles.');
      }
      return {
        profiles: valid.map((item) => normalizeProfile(item)),
        bgdIds: asRecord(rec.bgdIds) as Record<string, BgdIdEntry> | undefined,
        tempAppIds: asRecord(rec.tempAppIds) as
          | Record<string, TempAppIdEntry>
          | undefined,
      };
    }
  }

  const items = Array.isArray(parsed) ? parsed : [parsed];
  const valid = items.filter(
    (item): item is UnknownRecord =>
      typeof item === 'object' && item !== null && !Array.isArray(item)
  );
  if (valid.length === 0) {
    throw new Error('JSON file does not contain any valid profile objects.');
  }
  return {
    profiles: valid.map((item) => normalizeProfile(item)),
  };
}

export async function setPendingUiTab(tabKey: string): Promise<void> {
  await storageSet(STORAGE_KEYS.PENDING_UI_TAB, tabKey);
}

export async function consumePendingUiTab(): Promise<string | null> {
  const val = await storageGet<string>(STORAGE_KEYS.PENDING_UI_TAB);
  if (val) {
    await storageRemove(STORAGE_KEYS.PENDING_UI_TAB);
    return val;
  }
  return null;
}

/** Whether the user minimized the on-page wizard; kept across refreshes and form steps. */
export async function getWidgetCollapsed(): Promise<boolean> {
  return (await storageGet<boolean>(STORAGE_KEYS.WIDGET_COLLAPSED)) === true;
}

export async function setWidgetCollapsed(collapsed: boolean): Promise<void> {
  await storageSet(STORAGE_KEYS.WIDGET_COLLAPSED, collapsed);
}
