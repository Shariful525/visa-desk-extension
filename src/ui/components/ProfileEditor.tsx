import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BedDouble,
  BookOpen,
  Briefcase,
  CreditCard,
  Flag,
  Globe,
  History,
  Home,
  Paperclip,
  Plane,
  Save,
  Trash2,
  Upload,
  User,
  Users,
} from 'lucide-react';
import {
  downloadProfilePhoto,
  ensureSquarePortalPhotoDataUrl,
} from '../../utils/photoDownload';
import {
  createEmptyProfile,
  FieldMap,
  IvacPaymentInfo,
  IvacPaymentMethod,
  MISSION_LABELS,
  TSProfile,
  VISA_SERVICE_LABELS,
} from '../../types/profile';
import { derivePlaceOfStayFromFieldMap } from '../../utils/placeOfStay';
import { VISITING_PURPOSES } from '../../utils/visitingPurposes';

export type EditorSectionId =
  | 'all'
  | 'mission'
  | 'sec_a'
  | 'sec_b'
  | 'sec_c'
  | 'sec_d'
  | 'sec_e'
  | 'sec_f'
  | 'sec_g'
  | 'sec_h'
  | 'sec_i'
  | 'flags'
  | 'ivac'
  | 'attachments';

export const EDITOR_SECTIONS: Array<{
  id: EditorSectionId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'mission', label: 'Mission & App', shortLabel: 'Mission', icon: Globe },
  { id: 'sec_a', label: 'A. Personal', shortLabel: 'A. Personal', icon: User },
  { id: 'sec_b', label: 'B. Passport', shortLabel: 'B. Passport', icon: BookOpen },
  { id: 'sec_c', label: 'C. Address & Contact', shortLabel: 'C. Address', icon: Home },
  { id: 'sec_d', label: 'D. Family', shortLabel: 'D. Family', icon: Users },
  { id: 'sec_e', label: 'E. Visa & Medical', shortLabel: 'E. Visa/Med', icon: Plane },
  { id: 'sec_f', label: 'F. Previous Visit', shortLabel: 'F. Prev Visit', icon: History },
  { id: 'sec_g', label: 'G. Profession', shortLabel: 'G. Work', icon: Briefcase },
  { id: 'sec_h', label: 'H. Stay / Hotel', shortLabel: 'H. Hotel', icon: BedDouble },
  { id: 'sec_i', label: 'I. References', shortLabel: 'I. Refs', icon: Users },
  { id: 'flags', label: 'Yes/No & Portal Flags', shortLabel: 'Flags', icon: Flag },
  { id: 'ivac', label: 'IVAC Slot & Pay', shortLabel: 'IVAC', icon: CreditCard },
  { id: 'attachments', label: 'Photo & PDF', shortLabel: 'Files', icon: Paperclip },
];

interface ProfileEditorProps {
  initialProfile: TSProfile;
  onSave: (profile: TSProfile) => Promise<void>;
  onCancel?: () => void;
  layout?: 'compact' | 'fullpage';
  activeSection?: EditorSectionId;
  onChangeSection?: (section: EditorSectionId) => void;
  searchQuery?: string;
}

const inputClass =
  'w-full rounded-sm border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20';
const labelClass =
  'mb-1 flex items-center justify-between gap-1 text-[11px] font-medium text-slate-600';

interface FieldSpec {
  key: keyof FieldMap;
  label: string;
  placeholder?: string;
  colSpan?: 2;
  kind?: 'text' | 'select';
  options?: Array<{ value: string; label: string }>;
  uppercase?: boolean;
}

const MISSION_OPTIONS = [
  { value: '', label: 'Select Mission' },
  ...Object.entries(MISSION_LABELS).map(([value, label]) => ({
    value,
    label: `${value} — ${label}`,
  })),
];

const VISA_SERVICE_OPTIONS = [
  { value: '', label: 'Select Visa Type' },
  ...Object.entries(VISA_SERVICE_LABELS).map(([value, label]) => ({
    value,
    label: `${value} — ${label}`,
  })),
];

const YES_NO_OPTIONS = [
  { value: '', label: 'Unset' },
  { value: 'YES', label: 'YES' },
  { value: 'NO', label: 'NO' },
];

const PURPOSE_OPTIONS = [
  { value: '', label: 'Select Visiting Purpose' },
  ...VISITING_PURPOSES.filter((p) => !p.disabled && p.index > 0).map((p) => ({
    value: p.fullText,
    label: `[${p.code || p.index}] ${p.fullText}`,
  })),
];

const SECTION_FIELDS: Record<
  Exclude<EditorSectionId, 'all' | 'ivac' | 'attachments'>,
  { title: string; subtitle: string; fields: FieldSpec[] }
> = {
  mission: {
    title: 'Mission & Application Type',
    subtitle: 'Page 1 Mission, Nationality & Visa Category',
    fields: [
      { key: 'visa_country_code', label: 'Country Applying From', placeholder: 'BGD', uppercase: true },
      { key: 'mission_code', label: 'Indian Mission', kind: 'select', options: MISSION_OPTIONS },
      { key: 'nationality_code', label: 'Nationality', placeholder: 'BGD', uppercase: true },
      { key: 'visa_service_id', label: 'Visa Service / Type', kind: 'select', options: VISA_SERVICE_OPTIONS },
      { key: 'purpose', label: 'Visiting Purpose', kind: 'select', options: PURPOSE_OPTIONS, colSpan: 2 },
    ],
  },
  sec_a: {
    title: 'Section A — Personal Details',
    subtitle: 'Applicant name, birth & identity info',
    fields: [
      { key: 'surname', label: 'Surname', placeholder: 'KHAN', uppercase: true },
      { key: 'givenName', label: 'Given Name(s)', placeholder: 'MD RAHMAN', uppercase: true },
      {
        key: 'gender',
        label: 'Gender',
        kind: 'select',
        options: [
          { value: '', label: 'Select' },
          { value: 'M', label: 'M — Male' },
          { value: 'F', label: 'F — Female' },
          { value: 'X', label: 'X — Transgender' },
        ],
      },
      { key: 'dob', label: 'Date of Birth (DD/MM/YYYY)', placeholder: '15/08/1992' },
      { key: 'birth_place', label: 'Town / City of Birth', placeholder: 'DHAKA', uppercase: true },
      { key: 'country_birth', label: 'Country of Birth', placeholder: 'BGD', uppercase: true },
      { key: 'nic_number', label: 'National ID / NID No.', placeholder: '1992...', uppercase: true },
      { key: 'identity_marks', label: 'Visible Identification Marks', placeholder: 'NIL', uppercase: true },
      { key: 'religion', label: 'Religion', placeholder: 'ISLAM', uppercase: true },
      { key: 'religion_other', label: 'Religion (If Others)', uppercase: true },
      { key: 'education', label: 'Educational Qualification', placeholder: 'GRADUATE', uppercase: true },
      { key: 'nationality_by', label: 'Nationality Acquired By', placeholder: 'BY BIRTH', uppercase: true },
      { key: 'prev_nationality', label: 'Previous Nationality', placeholder: 'BGD', uppercase: true },
    ],
  },
  sec_b: {
    title: 'Section B — Passport Details',
    subtitle: 'Current passport and optional other valid passport',
    fields: [
      { key: 'passport_no', label: 'Passport Number', placeholder: 'A01234567', uppercase: true },
      { key: 'passport_issue_place', label: 'Place of Issue', placeholder: 'DHAKA', uppercase: true },
      { key: 'passport_issue_date', label: 'Date of Issue (DD/MM/YYYY)', placeholder: '01/01/2020' },
      { key: 'passport_expiry_date', label: 'Date of Expiry (DD/MM/YYYY)', placeholder: '01/01/2030' },
      { key: 'other_passport', label: 'Hold Any Other Valid Passport?', kind: 'select', options: YES_NO_OPTIONS },
      { key: 'other_ppt_no', label: 'Other Passport No.', uppercase: true },
      { key: 'other_ppt_country', label: 'Other Passport Country', uppercase: true },
      { key: 'other_ppt_issue_place', label: 'Other Passport Place of Issue', uppercase: true },
      { key: 'other_ppt_issue_date', label: 'Other Passport Issue Date (DD/MM/YYYY)' },
      { key: 'other_ppt_nat', label: 'Other Passport Nationality', uppercase: true },
    ],
  },
  sec_c: {
    title: 'Section C — Contact & Addresses',
    subtitle: 'Present address, mobile/email & permanent address (leave perm blank for Same Address)',
    fields: [
      { key: 'pres_country', label: 'Present Country', placeholder: 'BGD', uppercase: true },
      { key: 'state_name', label: 'Present State / District', placeholder: 'DHAKA', uppercase: true },
      { key: 'pres_add1', label: 'Present House No. / Street', colSpan: 2, uppercase: true },
      { key: 'pres_add2', label: 'Present Village / Town / City', colSpan: 2, uppercase: true },
      { key: 'pincode', label: 'Postal / Zip Code', uppercase: true },
      { key: 'pres_phone', label: 'Phone No.' },
      { key: 'isd_code1', label: 'ISD Code', placeholder: '880' },
      { key: 'mobile', label: 'Mobile No.', placeholder: '017...' },
      { key: 'email_id', label: 'Email ID', placeholder: 'applicant@example.com' },
      { key: 'email_re', label: 'Re-enter Email ID', placeholder: 'applicant@example.com' },
      { key: 'perm_address1', label: 'Permanent House No. / Street', colSpan: 2, uppercase: true },
      { key: 'perm_address2', label: 'Permanent Village / Town / City', uppercase: true },
      { key: 'perm_address3', label: 'Permanent State / District', uppercase: true },
    ],
  },
  sec_d: {
    title: 'Section D — Family Details',
    subtitle: "Father, Mother, Spouse & Pakistan origin question",
    fields: [
      { key: 'fthrname', label: "Father's Name", uppercase: true },
      { key: 'father_nationality', label: "Father's Nationality", placeholder: 'BGD', uppercase: true },
      { key: 'father_previous_nationality', label: "Father's Prev. Nationality", uppercase: true },
      { key: 'father_place_of_birth', label: "Father's Place of Birth", uppercase: true },
      { key: 'father_country_of_birth', label: "Father's Country of Birth", placeholder: 'BGD', uppercase: true },
      { key: 'mother_name', label: "Mother's Name", uppercase: true },
      { key: 'mother_nationality', label: "Mother's Nationality", placeholder: 'BGD', uppercase: true },
      { key: 'mother_previous_nationality', label: "Mother's Prev. Nationality", uppercase: true },
      { key: 'mother_place_of_birth', label: "Mother's Place of Birth", uppercase: true },
      { key: 'mother_country_of_birth', label: "Mother's Country of Birth", placeholder: 'BGD', uppercase: true },
      {
        key: 'marital_status',
        label: 'Marital Status',
        kind: 'select',
        options: [
          { value: '', label: 'Select' },
          { value: '0', label: '0 — MARRIED' },
          { value: '1', label: '1 — SINGLE / UNMARRIED' },
          { value: 'WIDOW', label: 'WIDOW' },
          { value: 'DIVORCED', label: 'DIVORCED' },
          { value: 'SEPARATED', label: 'SEPARATED' },
        ],
      },
      { key: 'spouse_name', label: 'Spouse Name', uppercase: true },
      { key: 'spouse_nationality', label: 'Spouse Nationality', placeholder: 'BGD', uppercase: true },
      { key: 'spouse_previous_nationality', label: 'Spouse Prev. Nationality', uppercase: true },
      { key: 'spouse_place_of_birth', label: 'Spouse Place of Birth', uppercase: true },
      { key: 'spouse_country_of_birth', label: 'Spouse Country of Birth', placeholder: 'BGD', uppercase: true },
      { key: 'grandparent_pakistan', label: 'Parents/Grandparents Pakistan Origin?', kind: 'select', options: YES_NO_OPTIONS },
      { key: 'grandparent_details', label: 'Pakistan Origin Details', colSpan: 2, uppercase: true },
    ],
  },
  sec_e: {
    title: 'Section E — Visa, Medical & Dependent Details',
    subtitle: 'Journey, ports, places to visit, medical hospital & medical attendant dependent fields',
    fields: [
      { key: 'duration', label: 'Duration of Visa (Months)', placeholder: '6' },
      {
        key: 'visa_entry_id',
        label: 'No. of Entries',
        kind: 'select',
        options: [
          { value: '', label: 'Select' },
          { value: 'SINGLE', label: 'SINGLE' },
          { value: 'DOUBLE', label: 'DOUBLE' },
          { value: 'TRIPLE', label: 'TRIPLE' },
          { value: 'MULTIPLE', label: 'MULTIPLE' },
        ],
      },
      { key: 'jouryney_id', label: 'Expected Date of Journey (DD/MM/YYYY)', placeholder: '01/12/2026' },
      { key: 'entrypoint', label: 'Port of Arrival in India', placeholder: 'HARIDASPUR', uppercase: true },
      { key: 'exitpointprc', label: 'Port of Exit from India', placeholder: 'HARIDASPUR', uppercase: true },
      { key: 'places_visited', label: 'Places to Visit (Line 1)', placeholder: 'KOLKATA', uppercase: true },
      { key: 'places_visited2', label: 'Places to Visit (Line 2)', uppercase: true },
      {
        key: 'business_company_ind',
        label: 'Business Visa — Company in India / Street',
        placeholder: 'SQUARE TEXTILE VENTURES PVT LTD',
        uppercase: true,
      },
      {
        key: 'business_address_ind',
        label: 'Business Visa — Company in India Address',
        placeholder: '309,SECTOR-C,B.R.S NAGAR, LUDHIANA-141 004 INDIA',
        uppercase: true,
      },
      {
        key: 'business_phone_ind',
        label: 'Business Visa — Company Phone',
        placeholder: '+911614040000',
      },
      {
        key: 'business_email_ind',
        label: 'Business Visa — Company Email',
        placeholder: 'contact@example.com',
      },
      { key: 'medical_cert_no', label: 'Medical Certificate No.', uppercase: true },
      { key: 'illness', label: 'Nature of Illness', uppercase: true },
      { key: 'hsptNameMsn', label: 'Home Hospital Name', uppercase: true },
      { key: 'hsptAddMsn', label: 'Home Hospital Address', uppercase: true },
      { key: 'docNameMsn', label: 'Home Doctor Name', uppercase: true },
      { key: 'phMsn', label: 'Home Hospital Phone' },
      { key: 'emailMsn', label: 'Home Hospital Email' },
      { key: 'hsptNameInd', label: 'India Hospital Name', uppercase: true },
      { key: 'hsptAddInd', label: 'India Hospital Address', uppercase: true },
      { key: 'docNameInd', label: 'India Doctor Name', uppercase: true },
      { key: 'phInd', label: 'India Hospital Phone' },
      { key: 'emailInd', label: 'India Hospital Email' },
      { key: 'dependent_name', label: 'Patient / Dependent Name', uppercase: true },
      { key: 'dependent_dob', label: 'Dependent DOB (DD/MM/YYYY)' },
      { key: 'dependent_nationality', label: 'Dependent Nationality', placeholder: 'BGD', uppercase: true },
      { key: 'dependent_pptno', label: 'Dependent Passport No. (pptno)', uppercase: true },
      { key: 'dependent_applicationid', label: 'Dependent Application ID (applicationid)', uppercase: true },
      { key: 'dependent_passport_no', label: 'Dependent Passport No. (passport_no)', uppercase: true },
      { key: 'dependent_appl_id', label: 'Dependent Appl ID (appl_id)', uppercase: true },
    ],
  },
  sec_f: {
    title: 'Section F — Previous Visit, SAARC & Refusal',
    subtitle: 'Previous Indian visa history and countries visited in last 10 years',
    fields: [
      { key: 'visited_india_before', label: 'Visited India Before?', kind: 'select', options: YES_NO_OPTIONS },
      { key: 'old_visa_no', label: 'Last Indian Visa Number', uppercase: true },
      { key: 'old_visa_type_id', label: 'Type of Previous Visa', uppercase: true },
      { key: 'oldvisaissueplace', label: 'Place of Issue of Previous Visa', uppercase: true },
      { key: 'oldvisaissuedate', label: 'Date of Issue (DD/MM/YYYY)' },
      { key: 'visited_city', label: 'Cities in India Visited Previously', uppercase: true },
      { key: 'prv_visit_add1', label: 'Prev. India Address Line 1', uppercase: true },
      { key: 'prv_visit_add2', label: 'Prev. India Address Line 2', uppercase: true },
      { key: 'prv_visit_add3', label: 'Prev. India Address Line 3', uppercase: true },
      { key: 'country_visited', label: 'Countries Visited in Last 10 Years', colSpan: 2, uppercase: true },
      { key: 'visa_refused_before', label: 'Visa Ever Refused / Deported?', kind: 'select', options: YES_NO_OPTIONS },
      { key: 'refuse_details', label: 'Refusal Details', uppercase: true },
    ],
  },
  sec_g: {
    title: 'Section G — Profession / Occupation',
    subtitle: 'Present employer and military/police service history',
    fields: [
      { key: 'occupation', label: 'Present Occupation', placeholder: 'BUSINESS / SERVICE / STUDENT', uppercase: true },
      { key: 'occupationOther', label: 'Occupation (If Others)', uppercase: true },
      { key: 'occ_flag', label: 'Occupation Details Of', placeholder: 'FATHER / MOTHER / SPOUSE (blank = self)', uppercase: true },
      { key: 'empname', label: 'Employer / Business Name', uppercase: true },
      { key: 'empdesignation', label: 'Designation', uppercase: true },
      { key: 'empphone', label: 'Employer Phone' },
      { key: 'empaddress', label: 'Employer Address', colSpan: 2, uppercase: true },
      { key: 'military_organization', label: 'Worked in Military / Police / Security?', kind: 'select', options: YES_NO_OPTIONS },
      { key: 'previous_organization', label: 'Organization Name', uppercase: true },
      { key: 'previous_designation', label: 'Military Designation', uppercase: true },
      { key: 'previous_rank', label: 'Rank', uppercase: true },
      { key: 'previous_posting', label: 'Place of Posting', uppercase: true },
    ],
  },
  sec_h: {
    title: 'Section H — Place of Stay / Hotel in India',
    subtitle: 'Auto-fills from Reference in India if left blank (max 50 chars name/addr, 15 phone)',
    fields: [
      { key: 'place_of_stay1', label: 'Place / Name of Hotel', placeholder: 'Auto from Reference in India (max 50)', uppercase: true },
      { key: 'pos_address1', label: 'Address of Place / Hotel', colSpan: 2, placeholder: 'Auto from Reference in India (max 50)', uppercase: true },
      { key: 'pos_state_id1', label: 'Place of Stay State', placeholder: 'e.g. WEST BENGAL / TAMIL NADU', uppercase: true },
      { key: 'pos_dist_id1', label: 'Place of Stay District', placeholder: 'e.g. KOLKATA / CHENNAI', uppercase: true },
      { key: 'pos_phone1', label: 'Place of Stay Phone', placeholder: 'Auto from Reference (max 15)' },
      { key: 'pos_email1', label: 'Place of Stay Email', placeholder: 'Optional' },
      { key: 'hotel_name', label: 'Hotel Name', uppercase: true },
      { key: 'hotel_address', label: 'Hotel Address', colSpan: 2, uppercase: true },
      { key: 'hotel_state', label: 'Hotel State', uppercase: true },
      { key: 'hotel_phone', label: 'Hotel Phone' },
    ],
  },
  sec_i: {
    title: 'Section I — References (India & Home Country)',
    subtitle: 'Sponsor / reference contacts in India and Bangladesh',
    fields: [
      { key: 'nameofsponsor_ind', label: 'Reference Name in India', uppercase: true },
      { key: 'phoneofsponsor_ind', label: 'Reference Phone in India' },
      { key: 'add1ofsponsor_ind', label: 'India Reference Address Line 1', uppercase: true },
      { key: 'add2ofsponsor_ind', label: 'India Reference Address Line 2', uppercase: true },
      { key: 'stateofsponsor_ind', label: 'India Reference State', uppercase: true },
      { key: 'districtofsponsor_ind', label: 'India Reference District', uppercase: true },
      { key: 'nameofsponsor_msn', label: 'Reference Name in Home Country', uppercase: true },
      { key: 'phoneofsponsor_msn', label: 'Home Reference Phone' },
      { key: 'add1ofsponsor_msn', label: 'Home Reference Address Line 1', uppercase: true },
      { key: 'add2ofsponsor_msn', label: 'Home Reference Address Line 2', uppercase: true },
    ],
  },
  flags: {
    title: 'Portal Radio & Legacy Flag Overrides',
    subtitle: 'Exact TS Autofill v5.0.4 radio flag values mirrored for portal import/export fidelity',
    fields: [
      { key: 'old_visa_flag', label: 'old_visa_flag (Y/N)', placeholder: 'Y or N', uppercase: true },
      { key: 'old_visa_flag1', label: 'old_visa_flag1 (#old_visa_flag1 Yes)' },
      { key: 'old_visa_flag2', label: 'old_visa_flag2 (#old_visa_flag2 No)' },
      { key: 'saarc_flag', label: 'saarc_flag (Y/N)', placeholder: 'Y or N', uppercase: true },
      { key: 'saarc_flag1', label: 'saarc_flag1 (#saarc_flag1 Yes)' },
      { key: 'saarc_flag2', label: 'saarc_flag2 (#saarc_flag2 No)' },
      { key: 'refuse_flag', label: 'refuse_flag (Y/N)', placeholder: 'Y or N', uppercase: true },
      { key: 'refuse_flag1', label: 'refuse_flag1 (#refuse_flag1 Yes)' },
      { key: 'refuse_flag2', label: 'refuse_flag2 (#refuse_flag2 No)' },
    ],
  },
};

export const ProfileEditor: React.FC<ProfileEditorProps> = ({
  initialProfile,
  onSave,
  onCancel,
  layout = 'compact',
  activeSection: controlledSection,
  onChangeSection,
  searchQuery = '',
}) => {
  const [draft, setDraft] = useState<TSProfile>(() =>
    structuredClone(initialProfile)
  );
  const [internalSection, setInternalSection] =
    useState<EditorSectionId>('mission');
  const [saving, setSaving] = useState(false);

  const section = controlledSection ?? internalSection;
  const setSection = (next: EditorSectionId) => {
    setInternalSection(next);
    onChangeSection?.(next);
  };

  const updateMeta = <K extends keyof TSProfile>(key: K, value: TSProfile[K]) => {
    setDraft((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const updateField = (key: keyof FieldMap, rawVal: string) => {
    setDraft((prev) => {
      const nextFm: FieldMap = { ...prev.fieldMap, [key]: rawVal };
      const now = Date.now();
      const nextEdited = { ...prev.editedFields, [key]: now };

      // Keep paired portal flags in sync when main fields change
      if (key === 'visited_india_before') {
        const up = rawVal.toUpperCase();
        if (up === 'YES') {
          nextFm.old_visa_flag = 'Y';
          nextFm.old_visa_flag1 = 'Y';
          nextFm.old_visa_flag2 = '';
        } else if (up === 'NO') {
          nextFm.old_visa_flag = 'N';
          nextFm.old_visa_flag1 = '';
          nextFm.old_visa_flag2 = 'N';
        }
      } else if (key === 'visa_refused_before') {
        const up = rawVal.toUpperCase();
        if (up === 'YES') {
          nextFm.refuse_flag = 'Y';
          nextFm.refuse_flag1 = 'Y';
          nextFm.refuse_flag2 = '';
        } else if (up === 'NO') {
          nextFm.refuse_flag = 'N';
          nextFm.refuse_flag1 = '';
          nextFm.refuse_flag2 = 'N';
        }
      } else if (key === 'saarc_flag') {
        const up = rawVal.toUpperCase();
        if (up === 'Y' || up === 'YES') {
          nextFm.saarc_flag1 = 'Y';
          nextFm.saarc_flag2 = '';
        } else if (up === 'N' || up === 'NO') {
          nextFm.saarc_flag1 = '';
          nextFm.saarc_flag2 = 'N';
        }
      }

      const nextLastMission =
        key === 'mission_code' && rawVal ? rawVal : prev.lastMission;

      return {
        ...prev,
        lastMission: nextLastMission,
        editedFields: nextEdited,
        fieldMap: nextFm,
      };
    });
  };

  const updateIvac = <K extends keyof IvacPaymentInfo>(
    field: K,
    value: IvacPaymentInfo[K]
  ) => {
    setDraft((prev) => {
      const baseIvac = prev.ivac ?? createEmptyProfile().ivac!;
      return {
        ...prev,
        ivac: {
          ...baseIvac,
          [field]: value,
        },
      };
    });
  };

  const handleAttachmentFile = async (
    file: File,
    target: 'photo' | 'passportPdf'
  ) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') return;
      if (target === 'photo') {
        void ensureSquarePortalPhotoDataUrl(result).then((squareUrl) => {
          updateMeta('photo', squareUrl);
        });
      } else {
        updateMeta('passportPdf', result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        ...draft,
        updatedAt: Date.now(),
      });
    } finally {
      setSaving(false);
    }
  };

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const sectionsToRender = useMemo(() => {
    const orderedKeys = Object.keys(SECTION_FIELDS) as Array<
      keyof typeof SECTION_FIELDS
    >;
    if (normalizedSearch) {
      return orderedKeys.filter((secKey) =>
        SECTION_FIELDS[secKey].fields.some(
          (f) =>
            f.label.toLowerCase().includes(normalizedSearch) ||
            f.key.toLowerCase().includes(normalizedSearch)
        )
      );
    }
    if (section === 'all') return orderedKeys;
    if (section in SECTION_FIELDS) {
      return [section as keyof typeof SECTION_FIELDS];
    }
    return [];
  }, [normalizedSearch, section]);

  const ivac = draft.ivac ?? createEmptyProfile().ivac!;

  const renderFieldSpec = (spec: FieldSpec) => {
    const val = draft.fieldMap[spec.key] ?? '';
    const wasRecentlyEdited = Boolean(draft.editedFields[spec.key]);

    if (spec.kind === 'select' && spec.options) {
      const hasExactOption = spec.options.some((o) => o.value === val);
      return (
        <div
          key={spec.key}
          className={spec.colSpan === 2 ? 'sm:col-span-2' : undefined}
        >
          <label className={labelClass}>
            <span className="truncate">{spec.label}</span>
            <code className="text-[10px] text-slate-500">{spec.key}</code>
          </label>
          <div className="flex gap-1.5">
            <select
              value={hasExactOption ? val : '__custom__'}
              onChange={(e) => {
                const chosen = e.target.value;
                if (chosen !== '__custom__') {
                  updateField(spec.key, chosen);
                }
              }}
              className={inputClass}
            >
              {spec.options.map((opt) => (
                <option key={`${spec.key}-${opt.value}`} value={opt.value}>
                  {opt.label}
                </option>
              ))}
              {!hasExactOption && val && (
                <option value="__custom__">Custom: {val}</option>
              )}
            </select>
            {layout === 'fullpage' && !hasExactOption && val && (
              <input
                type="text"
                value={val}
                onChange={(e) => updateField(spec.key, e.target.value)}
                className={`${inputClass} w-32`}
              />
            )}
          </div>
        </div>
      );
    }

    return (
      <div
        key={spec.key}
        className={spec.colSpan === 2 ? 'sm:col-span-2' : undefined}
      >
        <label className={labelClass}>
          <span className="flex items-center gap-1.5 truncate">
            {spec.label}
            {wasRecentlyEdited && (
              <span
                title="Recently edited"
                className="inline-block h-1.5 w-1.5 rounded-sm bg-blue-600"
              />
            )}
          </span>
          <code className="shrink-0 text-[10px] text-slate-500">
            {spec.key}
          </code>
        </label>
        <input
          type="text"
          value={val}
          onChange={(e) =>
            updateField(
              spec.key,
              spec.uppercase ? e.target.value.toUpperCase() : e.target.value
            )
          }
          placeholder={spec.placeholder}
          className={inputClass}
        />
      </div>
    );
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      {/* Top Bar in compact mode */}
      {layout === 'compact' && (
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1 rounded-sm px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
          )}
          <div className="truncate text-xs font-semibold text-slate-900">
            Editing: {draft.name || 'Applicant'}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-sm bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      )}

      {/* Profile Meta Header */}
      <div className="rounded-sm border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div>
            <label className={labelClass}>
              <span>Profile Name</span>
              <code className="text-[10px] text-slate-500">name</code>
            </label>
            <input
              type="text"
              required
              value={draft.name}
              onChange={(e) => updateMeta('name', e.target.value)}
              placeholder="e.g. Md. Rahman (Medical)"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>
              <span>Last Mission</span>
              <code className="text-[10px] text-slate-500">lastMission</code>
            </label>
            <select
              value={draft.lastMission}
              onChange={(e) => updateMeta('lastMission', e.target.value)}
              className={inputClass}
            >
              {MISSION_OPTIONS.map((opt) => (
                <option key={`meta-${opt.value}`} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>
              <span>Source</span>
              <code className="text-[10px] text-slate-500">source</code>
            </label>
            <select
              value={draft.source}
              onChange={(e) =>
                updateMeta('source', e.target.value as TSProfile['source'])
              }
              className={inputClass}
            >
              <option value="manual">manual</option>
              <option value="pdf">pdf</option>
              <option value="passport">passport</option>
            </select>
          </div>
        </div>
      </div>

      {/* Section Pills (when not controlled externally by fullpage sidebar & not searching) */}
      {layout === 'compact' && !normalizedSearch && (
        <div className="flex flex-wrap gap-1.5">
          {EDITOR_SECTIONS.map(({ id, shortLabel, icon: Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`inline-flex items-center gap-1 rounded-sm px-2 py-1 text-[11px] font-medium transition ${
                  active
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3 w-3" />
                {shortLabel}
              </button>
            );
          })}
        </div>
      )}

      {/* Field Sections A–I + Mission + Flags */}
      {sectionsToRender.map((secKey) => {
        const meta = SECTION_FIELDS[secKey];
        const visibleFields = normalizedSearch
          ? meta.fields.filter(
              (f) =>
                f.label.toLowerCase().includes(normalizedSearch) ||
                f.key.toLowerCase().includes(normalizedSearch)
            )
          : meta.fields;

        if (visibleFields.length === 0) return null;

        return (
          <section
            key={secKey}
            className="rounded-sm border border-slate-200 bg-white p-4 shadow-xs"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <div>
                <h2 className="text-xs font-bold text-slate-900">
                  {meta.title}
                </h2>
                <p className="text-[11px] text-slate-500">{meta.subtitle}</p>
              </div>
              {secKey === 'sec_c' && (
                <button
                  type="button"
                  onClick={() => {
                    updateField('perm_address1', '');
                    updateField('perm_address2', '');
                    updateField('perm_address3', '');
                  }}
                  className="rounded-sm border border-slate-300 bg-slate-50 px-2 py-1 text-[10px] font-medium text-slate-700 hover:bg-slate-100"
                >
                  Clear Permanent (Use Same Address)
                </button>
              )}
              {secKey === 'sec_h' && (
                <button
                  type="button"
                  onClick={() => {
                    const derived = derivePlaceOfStayFromFieldMap({
                      ...draft.fieldMap,
                      place_of_stay1: '',
                      pos_address1: '',
                      pos_state_id1: '',
                      pos_dist_id1: '',
                      pos_phone1: '',
                      pos_email1: '',
                    });
                    updateField('place_of_stay1', derived.place_of_stay1);
                    updateField('pos_address1', derived.pos_address1);
                    updateField('pos_state_id1', derived.pos_state_id1);
                    updateField('pos_dist_id1', derived.pos_dist_id1);
                    updateField('pos_phone1', derived.pos_phone1);
                    updateField('pos_email1', derived.pos_email1);
                  }}
                  className="rounded-sm border border-blue-200 bg-blue-50 px-2 py-1 text-[10px] font-medium text-blue-700 hover:bg-blue-100"
                >
                  Copy from Reference in India
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {visibleFields.map(renderFieldSpec)}
            </div>
          </section>
        );
      })}

      {/* IVAC Payment Section */}
      {(section === 'ivac' ||
        section === 'all' ||
        (normalizedSearch && 'ivac payment slot webfile'.includes(normalizedSearch))) && (
        <section className="rounded-sm border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 border-b border-slate-200 pb-2">
            <h2 className="text-xs font-bold text-slate-900">
              IVAC Payment &amp; Slot Booking
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={labelClass}>High Commission</label>
              <input
                type="text"
                value={ivac.highCommission}
                onChange={(e) => updateIvac('highCommission', e.target.value)}
                placeholder="Dhaka"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>IVAC Center</label>
              <input
                type="text"
                value={ivac.ivacCenter}
                onChange={(e) => updateIvac('ivacCenter', e.target.value)}
                placeholder="IVAC, JFP (Dhaka)"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Web File Number</label>
              <input
                type="text"
                value={ivac.webFileNumber}
                onChange={(e) =>
                  updateIvac('webFileNumber', e.target.value.toUpperCase())
                }
                placeholder="BGDD..."
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Visa Type (IVAC)</label>
              <input
                type="text"
                value={ivac.visaType}
                onChange={(e) =>
                  updateIvac('visaType', e.target.value.toUpperCase())
                }
                placeholder="TOURIST / MEDICAL"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Full Name</label>
              <input
                type="text"
                value={ivac.fullName}
                onChange={(e) =>
                  updateIvac('fullName', e.target.value.toUpperCase())
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Phone (11 digits)</label>
              <input
                type="text"
                value={ivac.phone}
                onChange={(e) => updateIvac('phone', e.target.value)}
                placeholder="017..."
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Email</label>
              <input
                type="email"
                value={ivac.email}
                onChange={(e) => updateIvac('email', e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Preferred Payment Method</label>
              <select
                value={ivac.paymentMethod}
                onChange={(e) =>
                  updateIvac(
                    'paymentMethod',
                    e.target.value as IvacPaymentMethod
                  )
                }
                className={inputClass}
              >
                <option value="">Select</option>
                <option value="bKash">bKash</option>
                <option value="Nagad">Nagad</option>
                <option value="Rocket">Rocket</option>
                <option value="DBBL">DBBL Nexus</option>
                <option value="Card">Card</option>
              </select>
            </div>
          </div>
        </section>
      )}

      {/* Photo & Passport PDF Attachments */}
      {(section === 'attachments' || section === 'all') && (
        <section className="rounded-sm border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 border-b border-slate-200 pb-2">
            <h2 className="text-xs font-bold text-slate-900">
              Photo &amp; PDF Attachments
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-sm border border-slate-200 bg-slate-50 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Applicant Photo (`photo`)
                </span>
                {draft.photo && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void ensureSquarePortalPhotoDataUrl(draft.photo!).then(
                          (squareUrl) => {
                            downloadProfilePhoto(squareUrl, draft.name);
                          }
                        );
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700"
                    >
                      Download 2×2
                    </button>
                    <button
                      type="button"
                      onClick={() => updateMeta('photo', undefined)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 hover:text-rose-700"
                    >
                      <Trash2 className="h-3 w-3" />
                      Remove
                    </button>
                  </div>
                )}
              </div>
              {draft.photo ? (
                <img
                  src={draft.photo}
                  alt="Applicant"
                  className="mb-2 h-32 w-full rounded-sm border border-slate-200 bg-white object-contain"
                />
              ) : (
                <p className="mb-2 text-[11px] text-slate-500">
                  No image attached
                </p>
              )}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100">
                <Upload className="h-3.5 w-3.5 text-blue-600" />
                Upload Photo (JPG/PNG)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleAttachmentFile(f, 'photo');
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            <div className="rounded-sm border border-slate-200 bg-slate-50 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Visa / Passport PDF (`passportPdf`)
                </span>
                {draft.passportPdf && (
                  <button
                    type="button"
                    onClick={() => updateMeta('passportPdf', undefined)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 hover:text-rose-700"
                  >
                    <Trash2 className="h-3 w-3" />
                    Remove
                  </button>
                )}
              </div>
              {draft.passportPdf ? (
                <div className="mb-2 flex items-center justify-between rounded-sm border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[11px] text-emerald-800">
                  <span>PDF attached ({Math.round(draft.passportPdf.length / 1024)} KB)</span>
                  <a
                    href={draft.passportPdf}
                    download={`${draft.name || 'applicant'}.pdf`}
                    className="font-semibold underline"
                  >
                    Download
                  </a>
                </div>
              ) : (
                <p className="mb-2 text-[11px] text-slate-500">
                  No PDF attached
                </p>
              )}
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100">
                <Upload className="h-3.5 w-3.5 text-blue-600" />
                Upload PDF
                <input
                  type="file"
                  accept="application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleAttachmentFile(f, 'passportPdf');
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>
        </section>
      )}

      {layout === 'fullpage' && (
        <div className="sticky bottom-3 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-sm bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-blue-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving Changes...' : 'Save Applicant Profile'}
          </button>
        </div>
      )}
    </form>
  );
};
