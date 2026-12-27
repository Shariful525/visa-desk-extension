export type IvacPaymentMethod = 'bKash' | 'Nagad' | 'Rocket' | 'Card' | 'DBBL' | '';

export interface IvacFamilyApplicant {
  webFileNumber: string;
  fullName: string;
}

export interface IvacPaymentInfo {
  highCommission: string;
  ivacCenter: string;
  visaType: string;
  webFileNumber: string;
  fullName: string;
  email: string;
  phone: string;
  appointmentDate: string;
  appointmentTimeSlot: string;
  paymentMethod: IvacPaymentMethod;
  familyApplicants: IvacFamilyApplicant[];
}

export interface FieldMap {
  // Mission / Application
  visa_country_code: string; // e.g. "BGD"
  mission_code: string; // e.g. "BGDD" (Dhaka), "BGDC" (Chittagong), "BGDR" (Rajshahi), "BGDS" (Sylhet), "BGDK" (Khulna)
  nationality_code: string; // "BGD"
  visa_service_id: string; // e.g. "16" (MEDICAL VISA), "1" (TOURIST VISA), "3" (BUSINESS VISA)
  purpose: string; // e.g. "236"

  // A. Personal (Passport)
  surname: string;
  givenName: string;
  gender: string; // "M" | "F" | "X"
  dob: string; // DD/MM/YYYY
  birth_place: string;
  country_birth: string; // "BGD"
  nic_number: string;
  identity_marks: string; // "NIL" or text
  religion: string;
  religion_other: string;
  education: string;
  nationality_by: string; // "BY BIRTH"
  prev_nationality: string; // "BGD"

  // B. Passport
  passport_no: string;
  passport_issue_place: string;
  passport_issue_date: string; // DD/MM/YYYY
  passport_expiry_date: string; // DD/MM/YYYY
  other_ppt_no: string;
  other_ppt_country: string;
  other_ppt_issue_place: string;
  other_ppt_issue_date: string;
  other_ppt_nat: string;

  // C. Contact / Address
  pres_country: string; // "BGD"
  pres_add1: string; // House No. / Street
  pres_add2: string; // Village / Town / City
  state_name: string; // State / Province / District
  pincode: string;
  pres_phone: string;
  isd_code1: string; // "880"
  mobile: string;
  email_id: string;
  email_re: string;
  perm_address1: string;
  perm_address2: string;
  perm_address3: string;

  // D. Family
  fthrname: string;
  father_nationality: string;
  father_previous_nationality: string;
  father_place_of_birth: string;
  father_country_of_birth: string;
  mother_name: string;
  mother_nationality: string;
  mother_previous_nationality: string;
  mother_place_of_birth: string;
  mother_country_of_birth: string;
  marital_status: string; // "0" = MARRIED, "1" = SINGLE/UNMARRIED
  spouse_name: string;
  spouse_nationality: string;
  spouse_previous_nationality: string;
  spouse_place_of_birth: string;
  spouse_country_of_birth: string;
  grandparent_details: string;

  // E. Visa / Medical / Dependent
  duration: string; // Period of Visa (Months) e.g. "6"
  visa_entry_id: string; // "SINGLE" | "DOUBLE" | "MULTIPLE" | "TRIPLE"
  jouryney_id: string; // Expected Date of Journey (DD/MM/YYYY) - exact portal ID
  entrypoint: string; // Port of Arrival
  exitpointprc: string; // Port of Exit
  places_visited: string;
  places_visited2: string;
  medical_cert_no: string;
  hsptNameMsn: string;
  hsptAddMsn: string;
  docNameMsn: string;
  phMsn: string;
  emailMsn: string;
  hsptNameInd: string;
  hsptAddInd: string;
  docNameInd: string;
  phInd: string;
  emailInd: string;
  illness: string;
  // Business Visa - Indian Company Details
  business_company_ind: string; // Name of the Company in India/Street
  business_address_ind: string; // Address of the Company in India
  business_phone_ind: string; // Phone of the Company in India
  business_email_ind: string; // Email of the Company in India
  dependent_name: string;
  dependent_dob: string;
  dependent_nationality: string;
  dependent_pptno: string;
  dependent_applicationid: string;
  dependent_passport_no: string;
  dependent_appl_id: string;

  // F. Previous Visit
  prv_visit_add1: string;
  prv_visit_add2: string;
  prv_visit_add3: string;
  visited_city: string;
  old_visa_no: string;
  old_visa_type_id: string;
  oldvisaissueplace: string;
  oldvisaissuedate: string;
  country_visited: string;
  refuse_details: string;

  // G. Profession
  occupation: string;
  occupationOther: string;
  occ_flag: string;
  empdesignation: string;
  empname: string;
  empaddress: string;
  empphone: string;
  previous_organization: string;
  previous_designation: string;
  previous_rank: string;
  previous_posting: string;

  // H. Place of Stay / Hotel
  place_of_stay1: string;
  pos_address1: string;
  pos_state_id1: string;
  pos_dist_id1: string;
  pos_phone1: string;
  pos_email1: string;
  hotel_name: string;
  hotel_address: string;
  hotel_state: string;
  hotel_phone: string;

  // I. References
  nameofsponsor_ind: string;
  add1ofsponsor_ind: string;
  add2ofsponsor_ind: string;
  stateofsponsor_ind: string;
  districtofsponsor_ind: string;
  phoneofsponsor_ind: string;
  nameofsponsor_msn: string;
  add1ofsponsor_msn: string;
  add2ofsponsor_msn: string;
  phoneofsponsor_msn: string;

  // Yes / No Questions & Flags
  other_passport: string; // "YES" | "NO"
  grandparent_pakistan: string; // "YES" | "NO"
  visited_india_before: string; // "YES" | "NO"
  visa_refused_before: string; // "YES" | "NO"
  military_organization: string; // "YES" | "NO"
  old_visa_flag: string;
  saarc_flag: string;
  refuse_flag: string;
  old_visa_flag1: string;
  old_visa_flag2: string;
  saarc_flag1: string;
  saarc_flag2: string;
  refuse_flag1: string;
  refuse_flag2: string;
}

export interface TSProfile {
  id: string;
  name: string;
  lastMission: string;
  source: 'pdf' | 'passport' | 'manual';
  updatedAt: number;
  editedFields: Record<string, number>;
  fieldMap: FieldMap;
  photo?: string; // base64 data:image/jpeg
  passportPdf?: string; // base64 data:application/pdf
  /** Optional IVAC payment convenience fields */
  ivac?: IvacPaymentInfo;
}

export type ApplicantProfile = TSProfile;

export interface BgdIdEntry {
  at: number;
  id: string;
  temp: string;
}

export interface TempAppIdEntry {
  at: number;
  id: string;
}

export interface TSExportBundle {
  kind: 'ts-autofill-profiles';
  app: 'TS Autofill';
  version: '5.0.4';
  exportedAt: string;
  count: number;
  profiles: TSProfile[];
  bgdIds: Record<string, BgdIdEntry>;
  tempAppIds: Record<string, TempAppIdEntry>;
}

export type VisaFormStep =
  | 'step1_registration'
  | 'step2_applicant_passport'
  | 'step3_address_family_profession'
  | 'step4_visa_previous_saarc'
  | 'step4_additional_questions'
  | 'photo_upload'
  | 'document_upload'
  | 'ivac_payment'
  | 'unknown';

export type VisaPresetCode = 'T1' | 'M1' | 'M2' | 'B1' | 'S1' | 'X-Misc';

export interface VisaPresetConfig {
  code: VisaPresetCode;
  label: string;
  title: string;
  visaServiceId: string;
  visaServiceAliases: string[];
  excludeVisaAliases?: string[];
  purposeAliases: string[];
  excludePurposeAliases?: string[];
  defaultPurpose: string;
}

export const VISA_PRESETS: VisaPresetConfig[] = [
  {
    code: 'T1',
    label: 'T1',
    title: 'Tourist Visa & Purpose',
    visaServiceId: '1',
    visaServiceAliases: ['1', 'TOURIST VISA', 'TOURIST'],
    excludeVisaAliases: ['MEDICAL', 'ATTENDANT'],
    purposeAliases: [
      'INDIVIDUAL TOURIST',
      'TOURISM',
      'SIGHTSEEING',
      'RECREATION',
      'MEETING FRIENDS',
      'TOURIST',
    ],
    defaultPurpose: 'TOURISM',
  },
  {
    code: 'M1',
    label: 'M1',
    title: 'Medical Visa (Self Treatment) & Purpose',
    visaServiceId: '16',
    visaServiceAliases: ['16', 'MEDICAL VISA', 'MEDICAL'],
    excludeVisaAliases: ['ATTENDANT'],
    purposeAliases: [
      'FOR MEDICAL TREATMENT OF SELF',
      'MEDICAL TREATMENT OF SELF',
      'MEDICAL TREATMENT',
      'TREATMENT OF SELF',
      '236',
    ],
    excludePurposeAliases: ['ATTENDANT', 'ACCOMPANY'],
    defaultPurpose: 'MEDICAL TREATMENT OF SELF',
  },
  {
    code: 'M2',
    label: 'M2',
    title: 'Medical Attendant Visa & Purpose',
    visaServiceId: '18',
    visaServiceAliases: ['18', 'MEDICAL ATTENDANT VISA', 'MEDICAL ATTENDANT', 'ATTENDANT'],
    purposeAliases: [
      'ACCOMPANYING PATIENT FOR MEDICAL TREATMENT',
      'TO ACCOMPANY PATIENT',
      'ACCOMPANYING PATIENT',
      'MEDICAL ATTENDANT',
      'ACCOMPANY',
    ],
    defaultPurpose: 'MEDICAL ATTENDANT',
  },
  {
    code: 'B1',
    label: 'B1',
    title: 'Business Visa & Purpose',
    visaServiceId: '3',
    visaServiceAliases: ['3', 'BUSINESS VISA', 'BUSINESS'],
    purposeAliases: [
      'BUSINESS',
      'TRADE / BUSINESS',
      'ATTEND BUSINESS',
      'ESTABLISHING',
      'BUSINESS VISIT',
    ],
    defaultPurpose: 'BUSINESS',
  },
  {
    code: 'S1',
    label: 'S1',
    title: 'Student Visa & Purpose',
    visaServiceId: '6',
    visaServiceAliases: ['6', 'STUDENT VISA', 'STUDENT'],
    purposeAliases: [
      'STUDY',
      'FOR STUDIES',
      'REGULAR COURSE',
      'HIGHER STUDIES',
      'STUDENT',
    ],
    defaultPurpose: 'FOR STUDIES',
  },
  {
    code: 'X-Misc',
    label: 'X-Misc',
    title: 'Entry / X-Misc Visa & Purpose',
    visaServiceId: '2',
    visaServiceAliases: [
      'X-MISC',
      'X MISC',
      'ENTRY VISA (X-MISC)',
      'ENTRY (X) VISA',
      'ENTRY VISA',
      'MISCELLANEOUS',
      'ENTRY',
      '2',
      '14',
      '15',
    ],
    excludeVisaAliases: ['TOURIST', 'MEDICAL', 'BUSINESS', 'STUDENT', 'DOUBLE'],
    purposeAliases: [
      'MISCELLANEOUS',
      'X-MISC',
      'MEETING RELATIVES',
      'FAMILY',
      'ENTRY',
      'OTHERS',
    ],
    defaultPurpose: 'MISCELLANEOUS',
  },
];

export interface AutofillResult {
  success: boolean;
  detectedStep: VisaFormStep;
  filledCount: number;
  skippedCount: number;
  errors: string[];
  details: string[];
}

export interface CustomSelectorMapping {
  fieldKey: string;
  selector: string;
  label: string;
  updatedAt: string;
}

export type CustomSelectorsMap = Record<string, CustomSelectorMapping>;

export interface InspectorPickedElement {
  selector: string;
  tagName: string;
  inputType: string;
  id: string;
  name: string;
  placeholder: string;
  labelGuess: string;
  targetFieldKey?: string;
  savedMapping?: CustomSelectorMapping;
}

export interface ExtensionMessage {
  type:
    | 'AUTOFILL_ACTIVE_TAB'
    | 'AUTOFILL_PAGE'
    | 'DETECT_PAGE_STEP'
    | 'OPEN_SIDE_PANEL'
    | 'OPEN_EDIT_PAGE'
    | 'SET_INSPECTOR_MODE'
    | 'GET_INSPECTOR_STATE'
    | 'HIGHLIGHT_SELECTOR'
    | 'INSPECTOR_ELEMENT_PICKED'
    | 'INSPECTOR_MODE_CHANGED';
  profile?: TSProfile;
  profileId?: string;
  stepOverride?: VisaFormStep;
  enabled?: boolean;
  targetFieldKey?: string;
  selector?: string;
  picked?: InspectorPickedElement;
}

export type ProfileFieldGroup =
  | 'Mission & Application'
  | 'A. Personal (Passport)'
  | 'B. Passport'
  | 'C. Contact / Address'
  | 'D. Family'
  | 'E. Visa / Medical / Dependent'
  | 'F. Previous Visit'
  | 'G. Profession'
  | 'H. Place of Stay / Hotel'
  | 'I. References'
  | 'Yes / No Questions & Flags'
  | 'IVAC Payment';

export interface ProfileFieldDescriptor {
  key: keyof FieldMap | 'photo' | `ivac.${keyof IvacPaymentInfo}`;
  label: string;
  group: ProfileFieldGroup;
  placeholder?: string;
}

export const MISSION_LABELS: Record<string, string> = {
  BGDD: 'Bangladesh - Dhaka',
  BGDC: 'Bangladesh - Chittagong',
  BGDR: 'Bangladesh - Rajshahi',
  BGDS: 'Bangladesh - Sylhet',
  BGDK: 'Bangladesh - Khulna',
};

export const VISA_SERVICE_LABELS: Record<string, string> = {
  '1': 'TOURIST VISA',
  '16': 'MEDICAL VISA',
  '3': 'BUSINESS VISA',
  '18': 'MEDICAL ATTENDANT VISA',
  '4': 'EMPLOYMENT VISA',
  '6': 'STUDENT VISA',
  '12': 'CONFERENCE VISA',
  '19': 'DOUBLE ENTRY VISA',
  '2': 'ENTRY / X-MISC VISA',
};

export const PROFILE_FIELD_CATALOG: ProfileFieldDescriptor[] = [
  // Mission & Application
  { key: 'visa_country_code', label: 'Country / Region Applying From', group: 'Mission & Application', placeholder: 'BGD' },
  { key: 'mission_code', label: 'Indian Mission / Office', group: 'Mission & Application', placeholder: 'BGDD' },
  { key: 'nationality_code', label: 'Nationality', group: 'Mission & Application', placeholder: 'BGD' },
  { key: 'visa_service_id', label: 'Visa Type', group: 'Mission & Application', placeholder: '1 (Tourist) / 16 (Medical) / 3 (Business)' },
  { key: 'purpose', label: 'Purpose', group: 'Mission & Application', placeholder: 'e.g. 236 or MEDICAL TREATMENT' },

  // A. Personal (Passport)
  { key: 'surname', label: 'Surname', group: 'A. Personal (Passport)' },
  { key: 'givenName', label: 'Given Name(s)', group: 'A. Personal (Passport)' },
  { key: 'gender', label: 'Gender (M / F / X)', group: 'A. Personal (Passport)', placeholder: 'M' },
  { key: 'dob', label: 'Date of Birth (DD/MM/YYYY)', group: 'A. Personal (Passport)', placeholder: '15/08/1992' },
  { key: 'birth_place', label: 'Town / City of Birth', group: 'A. Personal (Passport)', placeholder: 'DHAKA' },
  { key: 'country_birth', label: 'Country of Birth', group: 'A. Personal (Passport)', placeholder: 'BGD' },
  { key: 'nic_number', label: 'Citizenship / National ID No.', group: 'A. Personal (Passport)' },
  { key: 'identity_marks', label: 'Visible Identification Marks', group: 'A. Personal (Passport)', placeholder: 'NIL' },
  { key: 'religion', label: 'Religion', group: 'A. Personal (Passport)', placeholder: 'ISLAM' },
  { key: 'religion_other', label: 'Religion (If Others)', group: 'A. Personal (Passport)' },
  { key: 'education', label: 'Educational Qualification', group: 'A. Personal (Passport)', placeholder: 'GRADUATE' },
  { key: 'nationality_by', label: 'Nationality Acquired By', group: 'A. Personal (Passport)', placeholder: 'BY BIRTH' },
  { key: 'prev_nationality', label: 'Previous Nationality', group: 'A. Personal (Passport)', placeholder: 'BGD' },

  // B. Passport
  { key: 'passport_no', label: 'Passport Number', group: 'B. Passport' },
  { key: 'passport_issue_place', label: 'Passport Place of Issue', group: 'B. Passport', placeholder: 'DHAKA' },
  { key: 'passport_issue_date', label: 'Passport Date of Issue (DD/MM/YYYY)', group: 'B. Passport', placeholder: '01/01/2020' },
  { key: 'passport_expiry_date', label: 'Passport Date of Expiry (DD/MM/YYYY)', group: 'B. Passport', placeholder: '01/01/2030' },
  { key: 'other_ppt_no', label: 'Other Passport Number', group: 'B. Passport' },
  { key: 'other_ppt_country', label: 'Other Passport Country of Issue', group: 'B. Passport' },
  { key: 'other_ppt_issue_place', label: 'Other Passport Place of Issue', group: 'B. Passport' },
  { key: 'other_ppt_issue_date', label: 'Other Passport Issue Date', group: 'B. Passport' },
  { key: 'other_ppt_nat', label: 'Other Passport Nationality', group: 'B. Passport' },
  { key: 'photo', label: 'Applicant Photo (File Upload Input)', group: 'B. Passport' },

  // C. Contact / Address
  { key: 'pres_country', label: 'Present Country', group: 'C. Contact / Address', placeholder: 'BGD' },
  { key: 'pres_add1', label: 'Present House No. / Street', group: 'C. Contact / Address' },
  { key: 'pres_add2', label: 'Present Village / Town / City', group: 'C. Contact / Address' },
  { key: 'state_name', label: 'State / Province / District', group: 'C. Contact / Address', placeholder: 'DHAKA' },
  { key: 'pincode', label: 'Postal / Zip Code', group: 'C. Contact / Address' },
  { key: 'pres_phone', label: 'Phone No.', group: 'C. Contact / Address' },
  { key: 'isd_code1', label: 'ISD Code', group: 'C. Contact / Address', placeholder: '880' },
  { key: 'mobile', label: 'Mobile No.', group: 'C. Contact / Address' },
  { key: 'email_id', label: 'Email ID', group: 'C. Contact / Address' },
  { key: 'email_re', label: 'Re-enter Email ID', group: 'C. Contact / Address' },
  { key: 'perm_address1', label: 'Permanent House No. / Street', group: 'C. Contact / Address' },
  { key: 'perm_address2', label: 'Permanent Village / Town / City', group: 'C. Contact / Address' },
  { key: 'perm_address3', label: 'Permanent State / District', group: 'C. Contact / Address' },

  // D. Family
  { key: 'fthrname', label: "Father's Name", group: 'D. Family' },
  { key: 'father_nationality', label: "Father's Nationality", group: 'D. Family', placeholder: 'BGD' },
  { key: 'father_previous_nationality', label: "Father's Previous Nationality", group: 'D. Family' },
  { key: 'father_place_of_birth', label: "Father's Place of Birth", group: 'D. Family' },
  { key: 'father_country_of_birth', label: "Father's Country of Birth", group: 'D. Family', placeholder: 'BGD' },
  { key: 'mother_name', label: "Mother's Name", group: 'D. Family' },
  { key: 'mother_nationality', label: "Mother's Nationality", group: 'D. Family', placeholder: 'BGD' },
  { key: 'mother_previous_nationality', label: "Mother's Previous Nationality", group: 'D. Family' },
  { key: 'mother_place_of_birth', label: "Mother's Place of Birth", group: 'D. Family' },
  { key: 'mother_country_of_birth', label: "Mother's Country of Birth", group: 'D. Family', placeholder: 'BGD' },
  { key: 'marital_status', label: 'Marital Status ("0" Married, "1" Single)', group: 'D. Family', placeholder: '0 or 1' },
  { key: 'spouse_name', label: 'Spouse Name', group: 'D. Family' },
  { key: 'spouse_nationality', label: 'Spouse Nationality', group: 'D. Family', placeholder: 'BGD' },
  { key: 'spouse_previous_nationality', label: 'Spouse Previous Nationality', group: 'D. Family' },
  { key: 'spouse_place_of_birth', label: 'Spouse Place of Birth', group: 'D. Family' },
  { key: 'spouse_country_of_birth', label: 'Spouse Country of Birth', group: 'D. Family', placeholder: 'BGD' },
  { key: 'grandparent_details', label: 'Pakistan Origin Details', group: 'D. Family' },

  // E. Visa / Medical / Dependent
  { key: 'duration', label: 'Duration of Visa (Months)', group: 'E. Visa / Medical / Dependent', placeholder: '6' },
  { key: 'visa_entry_id', label: 'No. of Entries', group: 'E. Visa / Medical / Dependent', placeholder: 'MULTIPLE' },
  { key: 'jouryney_id', label: 'Expected Date of Journey (DD/MM/YYYY)', group: 'E. Visa / Medical / Dependent', placeholder: 'DD/MM/YYYY' },
  { key: 'entrypoint', label: 'Port of Arrival in India', group: 'E. Visa / Medical / Dependent', placeholder: 'HARIDASPUR' },
  { key: 'exitpointprc', label: 'Port of Exit from India', group: 'E. Visa / Medical / Dependent', placeholder: 'HARIDASPUR' },
  { key: 'places_visited', label: 'Places to Visit (1)', group: 'E. Visa / Medical / Dependent', placeholder: 'KOLKATA' },
  { key: 'places_visited2', label: 'Places to Visit (2)', group: 'E. Visa / Medical / Dependent' },
  { key: 'medical_cert_no', label: 'Medical Certificate No.', group: 'E. Visa / Medical / Dependent' },
  { key: 'hsptNameMsn', label: 'Home Hospital Name', group: 'E. Visa / Medical / Dependent' },
  { key: 'hsptAddMsn', label: 'Home Hospital Address', group: 'E. Visa / Medical / Dependent' },
  { key: 'docNameMsn', label: 'Home Doctor Name', group: 'E. Visa / Medical / Dependent' },
  { key: 'phMsn', label: 'Home Hospital Phone', group: 'E. Visa / Medical / Dependent' },
  { key: 'emailMsn', label: 'Home Hospital Email', group: 'E. Visa / Medical / Dependent' },
  { key: 'hsptNameInd', label: 'India Hospital Name', group: 'E. Visa / Medical / Dependent' },
  { key: 'hsptAddInd', label: 'India Hospital Address', group: 'E. Visa / Medical / Dependent' },
  { key: 'docNameInd', label: 'India Doctor Name', group: 'E. Visa / Medical / Dependent' },
  { key: 'phInd', label: 'India Hospital Phone', group: 'E. Visa / Medical / Dependent' },
  { key: 'emailInd', label: 'India Hospital Email', group: 'E. Visa / Medical / Dependent' },
  { key: 'illness', label: 'Nature of Illness', group: 'E. Visa / Medical / Dependent' },
  { key: 'business_company_ind', label: 'Company in India Name/Street', group: 'E. Visa / Medical / Dependent', placeholder: 'SQUARE TEXTILE VENTURES PVT LTD' },
  { key: 'business_address_ind', label: 'Company in India Address', group: 'E. Visa / Medical / Dependent', placeholder: '309, SECTOR-C, LUDHIANA' },
  { key: 'business_phone_ind', label: 'Company in India Phone', group: 'E. Visa / Medical / Dependent', placeholder: '+911614040000' },
  { key: 'business_email_ind', label: 'Company in India Email', group: 'E. Visa / Medical / Dependent', placeholder: 'contact@company.com' },
  { key: 'dependent_name', label: 'Dependent / Patient Name', group: 'E. Visa / Medical / Dependent' },
  { key: 'dependent_dob', label: 'Dependent DOB', group: 'E. Visa / Medical / Dependent' },
  { key: 'dependent_nationality', label: 'Dependent Nationality', group: 'E. Visa / Medical / Dependent' },
  { key: 'dependent_pptno', label: 'Dependent Passport No. (pptno)', group: 'E. Visa / Medical / Dependent' },
  { key: 'dependent_applicationid', label: 'Dependent Application ID (applicationid)', group: 'E. Visa / Medical / Dependent' },
  { key: 'dependent_passport_no', label: 'Dependent Passport No. (passport_no)', group: 'E. Visa / Medical / Dependent' },
  { key: 'dependent_appl_id', label: 'Dependent Appl ID (appl_id)', group: 'E. Visa / Medical / Dependent' },

  // F. Previous Visit
  { key: 'prv_visit_add1', label: 'Prev. India Address Line 1', group: 'F. Previous Visit' },
  { key: 'prv_visit_add2', label: 'Prev. India Address Line 2', group: 'F. Previous Visit' },
  { key: 'prv_visit_add3', label: 'Prev. India Address Line 3', group: 'F. Previous Visit' },
  { key: 'visited_city', label: 'Cities in India Visited Previously', group: 'F. Previous Visit' },
  { key: 'old_visa_no', label: 'Last Indian Visa Number', group: 'F. Previous Visit' },
  { key: 'old_visa_type_id', label: 'Type of Previous Visa', group: 'F. Previous Visit' },
  { key: 'oldvisaissueplace', label: 'Place of Issue of Previous Visa', group: 'F. Previous Visit' },
  { key: 'oldvisaissuedate', label: 'Date of Issue of Previous Visa', group: 'F. Previous Visit' },
  { key: 'country_visited', label: 'Countries Visited in Last 10 Years', group: 'F. Previous Visit' },
  { key: 'refuse_details', label: 'Visa Refusal Details', group: 'F. Previous Visit' },

  // G. Profession
  { key: 'occupation', label: 'Present Occupation', group: 'G. Profession', placeholder: 'BUSINESS / SERVICE / STUDENT' },
  { key: 'occupationOther', label: 'Occupation (If Others)', group: 'G. Profession' },
  { key: 'occ_flag', label: 'Occupation Details Of (Father/Mother/Spouse, blank = self)', group: 'G. Profession' },
  { key: 'empdesignation', label: 'Designation', group: 'G. Profession' },
  { key: 'empname', label: 'Employer / Business Name', group: 'G. Profession' },
  { key: 'empaddress', label: 'Employer Address', group: 'G. Profession' },
  { key: 'empphone', label: 'Employer Phone', group: 'G. Profession' },
  { key: 'previous_organization', label: 'Military / Police Organization', group: 'G. Profession' },
  { key: 'previous_designation', label: 'Military / Police Designation', group: 'G. Profession' },
  { key: 'previous_rank', label: 'Military / Police Rank', group: 'G. Profession' },
  { key: 'previous_posting', label: 'Military / Police Place of Posting', group: 'G. Profession' },

  // H. Place of Stay / Hotel
  { key: 'place_of_stay1', label: 'Place of Stay', group: 'H. Place of Stay / Hotel' },
  { key: 'pos_address1', label: 'Place of Stay Address', group: 'H. Place of Stay / Hotel' },
  { key: 'pos_state_id1', label: 'Place of Stay State', group: 'H. Place of Stay / Hotel' },
  { key: 'pos_dist_id1', label: 'Place of Stay District', group: 'H. Place of Stay / Hotel' },
  { key: 'pos_phone1', label: 'Place of Stay Phone', group: 'H. Place of Stay / Hotel' },
  { key: 'pos_email1', label: 'Place of Stay Email', group: 'H. Place of Stay / Hotel' },
  { key: 'hotel_name', label: 'Hotel Name', group: 'H. Place of Stay / Hotel' },
  { key: 'hotel_address', label: 'Hotel Address', group: 'H. Place of Stay / Hotel' },
  { key: 'hotel_state', label: 'Hotel State', group: 'H. Place of Stay / Hotel' },
  { key: 'hotel_phone', label: 'Hotel Phone', group: 'H. Place of Stay / Hotel' },

  // I. References
  { key: 'nameofsponsor_ind', label: 'Reference in India (Name)', group: 'I. References' },
  { key: 'add1ofsponsor_ind', label: 'Reference in India (Address 1)', group: 'I. References' },
  { key: 'add2ofsponsor_ind', label: 'Reference in India (Address 2)', group: 'I. References' },
  { key: 'stateofsponsor_ind', label: 'Reference in India (State)', group: 'I. References' },
  { key: 'districtofsponsor_ind', label: 'Reference in India (District)', group: 'I. References' },
  { key: 'phoneofsponsor_ind', label: 'Reference in India (Phone)', group: 'I. References' },
  { key: 'nameofsponsor_msn', label: 'Reference in Home Country (Name)', group: 'I. References' },
  { key: 'add1ofsponsor_msn', label: 'Reference in Home Country (Address 1)', group: 'I. References' },
  { key: 'add2ofsponsor_msn', label: 'Reference in Home Country (Address 2)', group: 'I. References' },
  { key: 'phoneofsponsor_msn', label: 'Reference in Home Country (Phone)', group: 'I. References' },

  // Yes / No Questions & Flags
  { key: 'other_passport', label: 'Other Passport (YES / NO)', group: 'Yes / No Questions & Flags', placeholder: 'NO' },
  { key: 'grandparent_pakistan', label: 'Pakistan Origin (YES / NO)', group: 'Yes / No Questions & Flags', placeholder: 'NO' },
  { key: 'visited_india_before', label: 'Visited India Before (YES / NO)', group: 'Yes / No Questions & Flags', placeholder: 'NO' },
  { key: 'visa_refused_before', label: 'Visa Refused Before (YES / NO)', group: 'Yes / No Questions & Flags', placeholder: 'NO' },
  { key: 'military_organization', label: 'Military / Police Service (YES / NO)', group: 'Yes / No Questions & Flags', placeholder: 'NO' },
  { key: 'old_visa_flag', label: 'Old Visa Flag', group: 'Yes / No Questions & Flags' },
  { key: 'saarc_flag', label: 'SAARC Flag', group: 'Yes / No Questions & Flags' },
  { key: 'refuse_flag', label: 'Refuse Flag', group: 'Yes / No Questions & Flags' },
  { key: 'old_visa_flag1', label: 'Old Visa Flag 1 (Yes)', group: 'Yes / No Questions & Flags' },
  { key: 'old_visa_flag2', label: 'Old Visa Flag 2 (No)', group: 'Yes / No Questions & Flags' },
  { key: 'saarc_flag1', label: 'SAARC Flag 1 (Yes)', group: 'Yes / No Questions & Flags' },
  { key: 'saarc_flag2', label: 'SAARC Flag 2 (No)', group: 'Yes / No Questions & Flags' },
  { key: 'refuse_flag1', label: 'Refuse Flag 1 (Yes)', group: 'Yes / No Questions & Flags' },
  { key: 'refuse_flag2', label: 'Refuse Flag 2 (No)', group: 'Yes / No Questions & Flags' },

  // IVAC
  { key: 'ivac.highCommission', label: 'IVAC High Commission', group: 'IVAC Payment' },
  { key: 'ivac.ivacCenter', label: 'IVAC Center', group: 'IVAC Payment' },
  { key: 'ivac.visaType', label: 'IVAC Visa Type', group: 'IVAC Payment' },
  { key: 'ivac.webFileNumber', label: 'IVAC Web File Number', group: 'IVAC Payment' },
  { key: 'ivac.fullName', label: 'IVAC Full Name', group: 'IVAC Payment' },
  { key: 'ivac.email', label: 'IVAC Email', group: 'IVAC Payment' },
  { key: 'ivac.phone', label: 'IVAC Mobile Number', group: 'IVAC Payment' },
  { key: 'ivac.appointmentDate', label: 'IVAC Appointment Date', group: 'IVAC Payment' },
  { key: 'ivac.appointmentTimeSlot', label: 'IVAC Time Slot', group: 'IVAC Payment' },
];

export function createEmptyFieldMap(): FieldMap {
  return {
    // Mission / Application
    visa_country_code: 'BGD',
    mission_code: 'BGDD',
    nationality_code: 'BGD',
    visa_service_id: '1',
    purpose: '',

    // A. Personal (Passport)
    surname: '',
    givenName: '',
    gender: '',
    dob: '',
    birth_place: '',
    country_birth: 'BGD',
    nic_number: '',
    identity_marks: 'NIL',
    religion: '',
    religion_other: '',
    education: '',
    nationality_by: 'BY BIRTH',
    prev_nationality: '',

    // B. Passport
    passport_no: '',
    passport_issue_place: 'DHAKA',
    passport_issue_date: '',
    passport_expiry_date: '',
    other_ppt_no: '',
    other_ppt_country: '',
    other_ppt_issue_place: '',
    other_ppt_issue_date: '',
    other_ppt_nat: '',

    // C. Contact / Address
    pres_country: 'BGD',
    pres_add1: '',
    pres_add2: '',
    state_name: '',
    pincode: '',
    pres_phone: '',
    isd_code1: '880',
    mobile: '',
    email_id: '',
    email_re: '',
    perm_address1: '',
    perm_address2: '',
    perm_address3: '',

    // D. Family
    fthrname: '',
    father_nationality: 'BGD',
    father_previous_nationality: '',
    father_place_of_birth: '',
    father_country_of_birth: 'BGD',
    mother_name: '',
    mother_nationality: 'BGD',
    mother_previous_nationality: '',
    mother_place_of_birth: '',
    mother_country_of_birth: 'BGD',
    marital_status: '',
    spouse_name: '',
    spouse_nationality: 'BGD',
    spouse_previous_nationality: '',
    spouse_place_of_birth: '',
    spouse_country_of_birth: 'BGD',
    grandparent_details: '',

    // E. Visa / Medical / Dependent
    duration: '6',
    visa_entry_id: 'MULTIPLE',
    jouryney_id: '',
    entrypoint: '',
    exitpointprc: '',
    places_visited: '',
    places_visited2: '',
    medical_cert_no: '',
    hsptNameMsn: '',
    hsptAddMsn: '',
    docNameMsn: '',
    phMsn: '',
    emailMsn: '',
    hsptNameInd: '',
    hsptAddInd: '',
    docNameInd: '',
    phInd: '',
    emailInd: '',
    illness: '',
    business_company_ind: '',
    business_address_ind: '',
    business_phone_ind: '',
    business_email_ind: '',
    dependent_name: '',
    dependent_dob: '',
    dependent_nationality: '',
    dependent_pptno: '',
    dependent_applicationid: '',
    dependent_passport_no: '',
    dependent_appl_id: '',

    // F. Previous Visit
    prv_visit_add1: '',
    prv_visit_add2: '',
    prv_visit_add3: '',
    visited_city: '',
    old_visa_no: '',
    old_visa_type_id: '',
    oldvisaissueplace: '',
    oldvisaissuedate: '',
    country_visited: '',
    refuse_details: '',

    // G. Profession
    occupation: '',
    occupationOther: '',
    occ_flag: '',
    empdesignation: '',
    empname: '',
    empaddress: '',
    empphone: '',
    previous_organization: '',
    previous_designation: '',
    previous_rank: '',
    previous_posting: '',

    // H. Place of Stay / Hotel
    place_of_stay1: '',
    pos_address1: '',
    pos_state_id1: '',
    pos_dist_id1: '',
    pos_phone1: '',
    pos_email1: '',
    hotel_name: '',
    hotel_address: '',
    hotel_state: '',
    hotel_phone: '',

    // I. References
    nameofsponsor_ind: '',
    add1ofsponsor_ind: '',
    add2ofsponsor_ind: '',
    stateofsponsor_ind: '',
    districtofsponsor_ind: '',
    phoneofsponsor_ind: '',
    nameofsponsor_msn: '',
    add1ofsponsor_msn: '',
    add2ofsponsor_msn: '',
    phoneofsponsor_msn: '',

    // Yes / No Questions & Flags
    other_passport: 'NO',
    grandparent_pakistan: 'NO',
    visited_india_before: 'NO',
    visa_refused_before: 'NO',
    military_organization: 'NO',
    old_visa_flag: '',
    saarc_flag: '',
    refuse_flag: '',
    old_visa_flag1: '',
    old_visa_flag2: '',
    saarc_flag1: '',
    saarc_flag2: '',
    refuse_flag1: '',
    refuse_flag2: '',
  };
}

export function createEmptyProfile(
  name = 'New Applicant',
  source: TSProfile['source'] = 'manual'
): TSProfile {
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `profile_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    name,
    lastMission: 'BGDD',
    source,
    updatedAt: Date.now(),
    editedFields: {},
    fieldMap: createEmptyFieldMap(),
    ivac: {
      highCommission: 'Dhaka',
      ivacCenter: '',
      visaType: 'TOURIST',
      webFileNumber: '',
      fullName: '',
      email: '',
      phone: '',
      appointmentDate: '',
      appointmentTimeSlot: '',
      paymentMethod: '',
      familyApplicants: [],
    },
  };
}
