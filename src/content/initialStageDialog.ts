import { createEmptyProfile, TSProfile } from '../types/profile';
import {
  findVisitingPurpose,
  resolveProfilePurpose,
  VISITING_PURPOSES,
  VisitingPurposeOption,
} from '../utils/visitingPurposes';
import {
  getActiveProfile,
  saveProfile,
  setActiveProfileId,
} from '../utils/storage';
import {
  autofillCurrentPage,
  getOneMonthFromTodayDMY,
  resolveStep1ExpectedArrivalDate,
} from './domFiller';

const DIALOG_HOST_ID = 'visadesk-initial-stage-dialog-host';
const SESSION_DISMISSED_KEY = 'visadesk_initial_dialog_dismissed';

interface CountryOption {
  code: string;
  name: string;
  missions: Array<{ code: string; label: string }>;
}

const COUNTRIES: CountryOption[] = [
  {
    code: 'BGD',
    name: 'BANGLADESH',
    missions: [
      { code: 'BGDC', label: 'BANGLADESH-CHITTAGONG' },
      { code: 'BGDD', label: 'BANGLADESH-DHAKA' },
      { code: 'BGDK', label: 'BANGLADESH-KHULNA' },
      { code: 'BGDR', label: 'BANGLADESH-RAJSHAHI' },
      { code: 'BGDS', label: 'BANGLADESH-SYLHET' },
    ],
  },
  {
    code: 'IND',
    name: 'INDIA',
    missions: [
      { code: 'INDD', label: 'INDIA-DELHI' },
      { code: 'INDB', label: 'INDIA-MUMBAI' },
      { code: 'INDC', label: 'INDIA-KOLKATA' },
      { code: 'INDM', label: 'INDIA-CHENNAI' },
    ],
  },
  {
    code: 'USA',
    name: 'UNITED STATES OF AMERICA',
    missions: [
      { code: 'USAA', label: 'USA-WASHINGTON' },
      { code: 'USNY', label: 'USA-NEW YORK' },
      { code: 'USSF', label: 'USA-SAN FRANCISCO' },
      { code: 'USCH', label: 'USA-CHICAGO' },
      { code: 'USHO', label: 'USA-HOUSTON' },
      { code: 'USAT', label: 'USA-ATLANTA' },
    ],
  },
  {
    code: 'GBR',
    name: 'UNITED KINGDOM',
    missions: [
      { code: 'GBRL', label: 'UK-LONDON' },
      { code: 'GBRB', label: 'UK-BIRMINGHAM' },
      { code: 'GBRE', label: 'UK-EDINBURGH' },
    ],
  },
  {
    code: 'CAN',
    name: 'CANADA',
    missions: [
      { code: 'CANO', label: 'CANADA-OTTAWA' },
      { code: 'CANT', label: 'CANADA-TORONTO' },
      { code: 'CANV', label: 'CANADA-VANCOUVER' },
    ],
  },
  {
    code: 'AUS',
    name: 'AUSTRALIA',
    missions: [
      { code: 'AUSC', label: 'AUSTRALIA-CANBERRA' },
      { code: 'AUSS', label: 'AUSTRALIA-SYDNEY' },
      { code: 'AUSM', label: 'AUSTRALIA-MELBOURNE' },
    ],
  },
];

export interface InitialStageFormData {
  countryCode: string;
  countryName: string;
  missionCode: string;
  missionLabel: string;
  nationalityCode: string;
  nationalityName: string;
  dob: string;
  email: string;
  reEmail: string;
  expectedArrival: string;
  purposeIndex: number;
  purposeOption: VisitingPurposeOption;
}

export function closeInitialStageDialog(): void {
  const host = document.getElementById(DIALOG_HOST_ID);
  if (host) {
    host.remove();
  }
}

export function hasDismissedInitialDialog(): boolean {
  try {
    return sessionStorage.getItem(SESSION_DISMISSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setDismissedInitialDialog(dismissed = true): void {
  try {
    if (dismissed) {
      sessionStorage.setItem(SESSION_DISMISSED_KEY, 'true');
    } else {
      sessionStorage.removeItem(SESSION_DISMISSED_KEY);
    }
  } catch {
    // Ignore storage restrictions
  }
}

/** Applicant data can come from an imported file, so it is never inserted as markup. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

/**
 * Normalizes text for loose search
 */
function normalizeLoose(val: string): string {
  return val
    .toLowerCase()
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Injects and opens the Initial Stage Dialogue modal.
 */
export async function openInitialStageDialog(
  onComplete?: (profile: TSProfile) => void
): Promise<void> {
  // If already open, bring to focus
  let host = document.getElementById(DIALOG_HOST_ID);
  if (host) {
    host.remove();
  }

  host = document.createElement('div');
  host.id = DIALOG_HOST_ID;
  host.style.position = 'fixed';
  host.style.inset = '0';
  host.style.zIndex = '2147483647';
  host.style.fontFamily =
    'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: inherit; }
    
    .overlay {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.65);
      backdrop-filter: blur(4px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      overflow-y: auto;
      animation: fadeIn 0.15s ease-out;
    }

    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    .modal {
      width: 100%;
      max-width: 620px;
      background: #ffffff;
      border-radius: 8px;
      box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.2), 0 8px 10px -6px rgba(0, 0, 0, 0.15);
      border: 1px solid #cbd5e1;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      animation: slideUp 0.18s ease-out;
    }

    @keyframes slideUp {
      from { transform: translateY(12px) scale(0.98); opacity: 0; }
      to { transform: translateY(0) scale(1); opacity: 1; }
    }

    .header {
      padding: 14px 18px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
    }

    .header-info {
      flex: 1;
      min-width: 0;
    }

    .badge-stage {
      display: inline-block;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #2563eb;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 4px;
      padding: 2px 7px;
      margin-bottom: 4px;
    }

    .title {
      font-size: 16px;
      font-weight: 800;
      color: #0f172a;
      line-height: 1.25;
    }

    .subtitle {
      font-size: 12px;
      color: #64748b;
      margin-top: 2px;
    }

    .close-btn {
      background: transparent;
      border: 1px solid transparent;
      border-radius: 4px;
      color: #64748b;
      font-size: 20px;
      line-height: 1;
      width: 28px;
      height: 28px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: all 0.12s ease;
    }

    .close-btn:hover {
      background: #f1f5f9;
      color: #0f172a;
      border-color: #cbd5e1;
    }

    .notice {
      margin: 12px 18px 0;
      padding: 8px 12px;
      border-radius: 6px;
      font-size: 12px;
      line-height: 1.4;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .notice.has-profile {
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      color: #166534;
    }

    .notice.no-profile {
      background: #fefce8;
      border: 1px solid #fef08a;
      color: #854d0e;
    }

    .body {
      padding: 16px 18px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      max-height: 68vh;
      overflow-y: auto;
    }

    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }

    @media (max-width: 540px) {
      .grid-2 {
        grid-template-columns: 1fr;
      }
    }

    .form-group {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .label {
      font-size: 12px;
      font-weight: 700;
      color: #1e293b;
      display: flex;
      align-items: center;
      gap: 4px;
    }

    .req {
      color: #dc2626;
    }

    .hint {
      font-size: 11px;
      color: #64748b;
    }

    .input, .select {
      width: 100%;
      padding: 8px 10px;
      font-size: 13px;
      font-weight: 500;
      color: #0f172a;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      outline: none;
      transition: all 0.12s ease;
    }

    .input:focus, .select:focus {
      background: #ffffff;
      border-color: #2563eb;
      box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.15);
    }

    .purpose-search {
      margin-bottom: 6px;
    }

    .purpose-select {
      height: 120px;
      font-size: 12px;
      line-height: 1.4;
    }

    .purpose-preview {
      padding: 8px 10px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      font-size: 11px;
      color: #334155;
      line-height: 1.4;
      min-height: 40px;
    }

    .purpose-preview b {
      color: #0f172a;
    }

    .footer {
      padding: 12px 18px;
      background: #f8fafc;
      border-top: 1px solid #e2e8f0;
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 10px;
    }

    .btn {
      padding: 9px 16px;
      border-radius: 4px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      transition: all 0.12s ease;
      border: none;
    }

    .btn-cancel {
      background: #ffffff;
      color: #475569;
      border: 1px solid #cbd5e1;
    }

    .btn-cancel:hover {
      background: #f1f5f9;
      color: #0f172a;
      border-color: #94a3b8;
    }

    .btn-submit {
      background: #2563eb;
      color: #ffffff;
      box-shadow: 0 2px 6px rgba(37, 99, 235, 0.28);
    }

    .btn-submit:hover:not(:disabled) {
      background: #1d4ed8;
    }

    .btn-submit:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    .error-msg {
      font-size: 12px;
      color: #dc2626;
      padding: 6px 10px;
      background: #fef2f2;
      border: 1px solid #fecaca;
      border-radius: 4px;
      display: none;
    }

    .error-msg.visible {
      display: block;
    }

    .success-msg {
      font-size: 12px;
      color: #166534;
      padding: 6px 10px;
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      border-radius: 4px;
      display: none;
    }

    .success-msg.visible {
      display: block;
    }
  `;

  // Fetch active profile & default values
  const activeProfile = await getActiveProfile();
  const fm = activeProfile?.fieldMap;

  const defaultCountry = fm?.visa_country_code || 'BGD';
  const defaultMission = fm?.mission_code || activeProfile?.lastMission || 'BGDD';
  const defaultNat = fm?.nationality_code || 'BGD';
  const defaultDob = fm?.dob || '';
  const defaultEmail = fm?.email_id || '';
  const defaultReEmail = fm?.email_re || fm?.email_id || '';

  // 1 month from today calculation (unless manually edited to a strictly future date)
  const defaultExpectedArrival = activeProfile
    ? resolveStep1ExpectedArrivalDate(activeProfile)
    : getOneMonthFromTodayDMY();

  // Purpose matching
  let initialPurposeOption =
    resolveProfilePurpose(fm?.purpose, fm?.visa_service_id) ||
    findVisitingPurpose('B1') ||
    VISITING_PURPOSES[1];

  const overlay = document.createElement('div');
  overlay.className = 'overlay';

  const modal = document.createElement('div');
  modal.className = 'modal';

  // HEADER
  const header = document.createElement('div');
  header.className = 'header';

  const headerInfo = document.createElement('div');
  headerInfo.className = 'header-info';

  const badge = document.createElement('div');
  badge.className = 'badge-stage';
  badge.textContent = 'Initial Stage (Page 1)';

  const title = document.createElement('div');
  title.className = 'title';
  title.textContent = 'Visa Registration & Purpose Selection';

  const subtitle = document.createElement('div');
  subtitle.className = 'subtitle';
  subtitle.textContent =
    'Fill applicant initial data. If you have no profile yet, this creates and saves one.';

  headerInfo.append(badge, title, subtitle);

  const closeBtn = document.createElement('button');
  closeBtn.className = 'close-btn';
  closeBtn.textContent = '×';
  closeBtn.title = 'Close dialogue';

  header.append(headerInfo, closeBtn);

  // NOTICE
  const notice = document.createElement('div');
  if (activeProfile && fm?.dob && fm?.email_id) {
    notice.className = 'notice has-profile';
    notice.innerHTML = `<span>✓ Using active applicant: <b>${escapeHtml(activeProfile.name)}</b> (${activeProfile.fieldMap.passport_no || 'No passport'})</span>`;
  } else {
    notice.className = 'notice no-profile';
    notice.innerHTML = `<span>⚠️ No BGD applicant data found. Enter details below to autofill and initialize your profile.</span>`;
  }

  // BODY
  const body = document.createElement('div');
  body.className = 'body';

  const errEl = document.createElement('div');
  errEl.className = 'error-msg';

  const successEl = document.createElement('div');
  successEl.className = 'success-msg';

  // 1. Country & Mission Grid
  const rowCountryMission = document.createElement('div');
  rowCountryMission.className = 'grid-2';

  // Country
  const fgCountry = document.createElement('div');
  fgCountry.className = 'form-group';
  const lblCountry = document.createElement('label');
  lblCountry.className = 'label';
  lblCountry.innerHTML = `Country you are applying from <span class="req">*</span>`;
  const selectCountry = document.createElement('select');
  selectCountry.className = 'select';
  for (const c of COUNTRIES) {
    const opt = document.createElement('option');
    opt.value = c.code;
    opt.textContent = c.name;
    if (
      c.code.toUpperCase() === defaultCountry.toUpperCase() ||
      c.name.toUpperCase() === defaultCountry.toUpperCase()
    ) {
      opt.selected = true;
    }
    selectCountry.appendChild(opt);
  }
  fgCountry.append(lblCountry, selectCountry);

  // Mission
  const fgMission = document.createElement('div');
  fgMission.className = 'form-group';
  const lblMission = document.createElement('label');
  lblMission.className = 'label';
  lblMission.innerHTML = `Indian Mission / Office <span class="req">*</span>`;
  const selectMission = document.createElement('select');
  selectMission.className = 'select';

  const updateMissionsList = (countryCode: string) => {
    selectMission.innerHTML = '';
    const foundCountry =
      COUNTRIES.find((c) => c.code === countryCode) || COUNTRIES[0];
    for (const m of foundCountry.missions) {
      const opt = document.createElement('option');
      opt.value = m.code;
      opt.textContent = m.label;
      if (
        m.code.toUpperCase() === defaultMission.toUpperCase() ||
        m.label.toUpperCase() === defaultMission.toUpperCase()
      ) {
        opt.selected = true;
      }
      selectMission.appendChild(opt);
    }
  };
  updateMissionsList(selectCountry.value);

  selectCountry.addEventListener('change', () => {
    updateMissionsList(selectCountry.value);
    // Also sync nationality if country changed to BGD
    if (selectCountry.value === 'BGD') {
      selectNationality.value = 'BGD';
    }
  });

  fgMission.append(lblMission, selectMission);
  rowCountryMission.append(fgCountry, fgMission);

  // 2. Nationality & Date of Birth Grid
  const rowNatDob = document.createElement('div');
  rowNatDob.className = 'grid-2';

  // Nationality
  const fgNationality = document.createElement('div');
  fgNationality.className = 'form-group';
  const lblNationality = document.createElement('label');
  lblNationality.className = 'label';
  lblNationality.innerHTML = `Nationality / Region <span class="req">*</span>`;
  const selectNationality = document.createElement('select');
  selectNationality.className = 'select';
  let natMatched = false;
  for (const c of COUNTRIES) {
    const opt = document.createElement('option');
    opt.value = c.code;
    opt.textContent = c.name;
    if (
      c.code.toUpperCase() === defaultNat.toUpperCase() ||
      c.name.toUpperCase() === defaultNat.toUpperCase()
    ) {
      opt.selected = true;
      natMatched = true;
    }
    selectNationality.appendChild(opt);
  }
  if (!natMatched && defaultNat.trim()) {
    const customNatOpt = document.createElement('option');
    customNatOpt.value = defaultNat.trim().toUpperCase();
    customNatOpt.textContent = defaultNat.trim().toUpperCase();
    customNatOpt.selected = true;
    selectNationality.appendChild(customNatOpt);
  }
  fgNationality.append(lblNationality, selectNationality);

  // Date of Birth
  const fgDob = document.createElement('div');
  fgDob.className = 'form-group';
  const lblDob = document.createElement('label');
  lblDob.className = 'label';
  lblDob.innerHTML = `Date of Birth <span class="req">*</span>`;
  const inputDob = document.createElement('input');
  inputDob.type = 'text';
  inputDob.className = 'input';
  inputDob.placeholder = 'DD/MM/YYYY (e.g. 26/11/2001)';
  inputDob.value = defaultDob;

  // Auto format DD/MM/YYYY helper
  inputDob.addEventListener('input', () => {
    let val = inputDob.value.replace(/[^0-9/]/g, '');
    if (val.length === 2 && !val.includes('/')) val = `${val}/`;
    else if (val.length === 5 && val.split('/').length === 2) val = `${val}/`;
    inputDob.value = val.slice(0, 10);
  });

  fgDob.append(lblDob, inputDob);
  rowNatDob.append(fgNationality, fgDob);

  // 3. Email & Re-enter Email Grid
  const rowEmail = document.createElement('div');
  rowEmail.className = 'grid-2';

  // Email ID
  const fgEmail = document.createElement('div');
  fgEmail.className = 'form-group';
  const lblEmail = document.createElement('label');
  lblEmail.className = 'label';
  lblEmail.innerHTML = `Email ID <span class="req">*</span>`;
  const inputEmail = document.createElement('input');
  inputEmail.type = 'email';
  inputEmail.className = 'input';
  inputEmail.placeholder = 'name@example.com';
  inputEmail.value = defaultEmail;

  // Re-enter Email ID
  const fgReEmail = document.createElement('div');
  fgReEmail.className = 'form-group';
  const lblReEmail = document.createElement('label');
  lblReEmail.className = 'label';
  lblReEmail.innerHTML = `Re-enter Email ID <span class="req">*</span>`;
  const inputReEmail = document.createElement('input');
  inputReEmail.type = 'email';
  inputReEmail.className = 'input';
  inputReEmail.placeholder = 'name@example.com';
  inputReEmail.value = defaultReEmail;

  let hasManuallyEditedReEmail = false;
  inputReEmail.addEventListener('input', () => {
    hasManuallyEditedReEmail = true;
  });

  inputEmail.addEventListener('input', () => {
    if (!hasManuallyEditedReEmail || !inputReEmail.value) {
      inputReEmail.value = inputEmail.value;
    }
  });

  fgEmail.append(lblEmail, inputEmail);
  fgReEmail.append(lblReEmail, inputReEmail);
  rowEmail.append(fgEmail, fgReEmail);

  // 4. Expected Date of Arrival
  const fgArrival = document.createElement('div');
  fgArrival.className = 'form-group';
  const lblArrival = document.createElement('label');
  lblArrival.className = 'label';
  lblArrival.innerHTML = `Expected Date of Arrival <span class="req">*</span>`;
  const hintArrival = document.createElement('span');
  hintArrival.className = 'hint';
  hintArrival.textContent =
    'If left unselected/blank, it automatically defaults to 1 month from today.';
  const inputArrival = document.createElement('input');
  inputArrival.type = 'text';
  inputArrival.className = 'input';
  inputArrival.placeholder = 'DD/MM/YYYY';
  inputArrival.value = defaultExpectedArrival;

  inputArrival.addEventListener('input', () => {
    let val = inputArrival.value.replace(/[^0-9/]/g, '');
    if (val.length === 2 && !val.includes('/')) val = `${val}/`;
    else if (val.length === 5 && val.split('/').length === 2) val = `${val}/`;
    inputArrival.value = val.slice(0, 10);
  });

  fgArrival.append(lblArrival, hintArrival, inputArrival);

  // 5. Visiting Purpose Selection (All 60 Items from portal chosen results)
  const fgPurpose = document.createElement('div');
  fgPurpose.className = 'form-group';
  const lblPurpose = document.createElement('label');
  lblPurpose.className = 'label';
  lblPurpose.innerHTML = `Visiting India for (Purpose) <span class="req">*</span>`;

  // Search filter for purpose
  const searchPurpose = document.createElement('input');
  searchPurpose.type = 'text';
  searchPurpose.className = 'input purpose-search';
  searchPurpose.placeholder =
    '🔍 Search purpose (e.g. B1, T1, M1, Tourist, Business, Student, Medical)...';

  const selectPurpose = document.createElement('select');
  selectPurpose.className = 'select purpose-select';
  selectPurpose.size = 6;

  const purposePreview = document.createElement('div');
  purposePreview.className = 'purpose-preview';

  const updatePurposePreview = (opt: VisitingPurposeOption | undefined) => {
    if (!opt || opt.index === 0) {
      purposePreview.innerHTML = `<b>No purpose selected</b><br><span style="color:#64748b">Please select a visiting purpose from the list above.</span>`;
      return;
    }
    purposePreview.innerHTML = `<b>[${opt.code || opt.index}] ${opt.shortLabel}</b> (Category: ${opt.category})<br><span style="color:#334155">${opt.fullText}</span>`;
  };

  const populatePurposeOptions = (query = '') => {
    selectPurpose.innerHTML = '';
    const norm = normalizeLoose(query);

    const filtered = VISITING_PURPOSES.filter((p) => {
      if (p.index === 0) return false;
      if (!norm) return true;
      const loose = normalizeLoose(
        `${p.code} ${p.shortLabel} ${p.category} ${p.fullText}`
      );
      return loose.includes(norm);
    });

    if (filtered.length === 0) {
      const noneOpt = document.createElement('option');
      noneOpt.value = '-1';
      noneOpt.textContent = 'No matching purposes found';
      noneOpt.disabled = true;
      selectPurpose.appendChild(noneOpt);
      return;
    }

    for (const p of filtered) {
      const opt = document.createElement('option');
      opt.value = String(p.index);
      opt.textContent = `[${p.code || p.index}] ${p.fullText}`;
      if (p.disabled) {
        opt.disabled = true;
        opt.textContent += ' (Disabled)';
      }
      if (p.index === initialPurposeOption.index) {
        opt.selected = true;
      }
      selectPurpose.appendChild(opt);
    }
  };

  populatePurposeOptions();
  updatePurposePreview(initialPurposeOption);

  searchPurpose.addEventListener('input', () => {
    populatePurposeOptions(searchPurpose.value);
  });

  selectPurpose.addEventListener('change', () => {
    const idx = parseInt(selectPurpose.value, 10);
    const chosen = VISITING_PURPOSES.find((p) => p.index === idx);
    if (chosen) {
      initialPurposeOption = chosen;
      updatePurposePreview(chosen);
    }
  });

  fgPurpose.append(
    lblPurpose,
    searchPurpose,
    selectPurpose,
    purposePreview
  );

  body.append(
    errEl,
    successEl,
    rowCountryMission,
    rowNatDob,
    rowEmail,
    fgArrival,
    fgPurpose
  );

  // FOOTER
  const footer = document.createElement('div');
  footer.className = 'footer';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn btn-cancel';
  cancelBtn.textContent = 'Cancel';

  const submitBtn = document.createElement('button');
  submitBtn.type = 'button';
  submitBtn.className = 'btn btn-submit';
  submitBtn.textContent = '⚡ Autofill Page 1 & Save';

  footer.append(cancelBtn, submitBtn);

  modal.append(header, notice, body, footer);
  overlay.append(modal);
  shadow.append(style, overlay);
  document.body.appendChild(host);

  // EVENT HANDLERS
  const dismiss = () => {
    setDismissedInitialDialog(true);
    closeInitialStageDialog();
  };

  closeBtn.addEventListener('click', dismiss);
  cancelBtn.addEventListener('click', dismiss);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      dismiss();
    }
  });

  submitBtn.addEventListener('click', async () => {
    errEl.className = 'error-msg';
    errEl.textContent = '';
    successEl.className = 'success-msg';
    successEl.textContent = '';

    const countryCode = selectCountry.value;
    const missionCode = selectMission.value;
    const nationalityCode = selectNationality.value;
    const dob = inputDob.value.trim();
    const email = inputEmail.value.trim();
    const reEmail = inputReEmail.value.trim() || email;

    // Expected arrival date defaulting
    let expectedArrival = inputArrival.value.trim();
    if (!expectedArrival || !/^\d{2}\/\d{2}\/\d{4}$/.test(expectedArrival)) {
      expectedArrival = getOneMonthFromTodayDMY();
      inputArrival.value = expectedArrival;
    }

    const purposeIndex = initialPurposeOption.index;
    if (purposeIndex <= 0 || initialPurposeOption.disabled) {
      errEl.textContent = 'Please select an active visiting purpose from the list.';
      errEl.classList.add('visible');
      return;
    }

    if (!dob) {
      errEl.textContent = 'Please enter Date of Birth (DD/MM/YYYY).';
      errEl.classList.add('visible');
      inputDob.focus();
      return;
    }

    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(dob)) {
      errEl.textContent = 'Date of Birth must be in DD/MM/YYYY format.';
      errEl.classList.add('visible');
      inputDob.focus();
      return;
    }

    if (!email) {
      errEl.textContent = 'Please enter Email ID.';
      errEl.classList.add('visible');
      inputEmail.focus();
      return;
    }

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      errEl.textContent = 'Please enter a valid email address.';
      errEl.classList.add('visible');
      inputEmail.focus();
      return;
    }

    if (reEmail.toLowerCase() !== email.toLowerCase()) {
      errEl.textContent = 'Email and Re-enter Email do not match.';
      errEl.classList.add('visible');
      inputReEmail.focus();
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Filling Page 1...';

    try {
      // 1. Save or create profile in storage first
      const now = Date.now();
      const applicantName =
        activeProfile?.name && activeProfile.name !== 'New Applicant'
          ? activeProfile.name
          : `Applicant (${email.split('@')[0].toUpperCase()})`;

      const baseProfile: TSProfile =
        activeProfile ?? createEmptyProfile(applicantName, 'manual');

      const updatedProfile: TSProfile = {
        ...baseProfile,
        name: applicantName,
        lastMission: missionCode,
        updatedAt: now,
        editedFields: {
          ...baseProfile.editedFields,
          visa_country_code: now,
          mission_code: now,
          nationality_code: now,
          dob: now,
          email_id: now,
          email_re: now,
          jouryney_id: now,
          visa_service_id: now,
          purpose: now,
        },
        fieldMap: {
          ...baseProfile.fieldMap,
          visa_country_code: countryCode,
          mission_code: missionCode,
          nationality_code: nationalityCode,
          dob,
          email_id: email,
          email_re: reEmail,
          jouryney_id: expectedArrival,
          visa_service_id: initialPurposeOption.visaServiceId,
          purpose: initialPurposeOption.fullText,
        },
      };

      await saveProfile(updatedProfile);
      await setActiveProfileId(updatedProfile.id);

      // 2. Execute chronological sequential fill on Page 1 DOM:
      // Country -> Mission -> Nationality -> DOB -> Email -> Re-enter Email -> Arrival Date -> Purpose
      const outcome = await autofillCurrentPage(
        updatedProfile,
        'step1_registration'
      );

      successEl.innerHTML = `✓ <b>Page 1 filled successfully!</b> Filled ${outcome.filledCount} fields.<br>Profile <b>${escapeHtml(updatedProfile.name)}</b> saved. Please solve Captcha to continue.`;
      successEl.classList.add('visible');

      if (onComplete) {
        onComplete(updatedProfile);
      }

      window.setTimeout(() => {
        closeInitialStageDialog();
      }, 1200);
    } catch (err) {
      errEl.textContent =
        err instanceof Error ? err.message : 'Failed to autofill Page 1.';
      errEl.classList.add('visible');
      submitBtn.disabled = false;
      submitBtn.textContent = '⚡ Autofill Page 1 & Save';
    }
  });
}
