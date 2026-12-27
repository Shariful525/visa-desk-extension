import {
  BgdIdEntry,
  PROFILE_FIELD_CATALOG,
  TempAppIdEntry,
  TSProfile,
  VisaFormStep,
} from '../types/profile';
import {
  downloadProfilePhoto,
  ensureSquarePortalPhotoDataUrl,
} from '../utils/photoDownload';
import {
  getActiveProfile,
  getActiveProfileId,
  getBgdIds,
  getProfiles,
  getTempAppIds,
  getWidgetCollapsed,
  saveProfile,
  setActiveProfileId,
  setWidgetCollapsed,
  STORAGE_KEYS,
} from '../utils/storage';
import {
  applyVisitingPurposeOnPage,
  autoAnswerAdditionalQuestions,
  autofillCurrentPage,
  detectCurrentStep,
  getAutofillPreview,
  hasEmptyPhotoUploadInput,
} from './domFiller';
import {
  hasDismissedInitialDialog,
  openInitialStageDialog,
  setDismissedInitialDialog,
} from './initialStageDialog';
import {
  findVisitingPurpose,
  resolveProfilePurpose,
  VISITING_PURPOSES,
  VisitingPurposeOption,
} from '../utils/visitingPurposes';
import { setInspectorMode, subscribeInspectorState } from './inspector';
import { STEP_LABELS } from './selectors';

const WIDGET_HOST_ID = 'ts-autofill-floating-widget';

async function copyTextSafe(text: string): Promise<boolean> {
  if (!text.trim()) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback to textarea copy below
  }

  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', 'readonly');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    (document.body ?? document.documentElement).appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function getActivePortalId(
  profile: TSProfile | null,
  bgdIds: Record<string, BgdIdEntry>,
  tempAppIds: Record<string, TempAppIdEntry>
): string {
  if (!profile) return '';
  return (
    tempAppIds[profile.id]?.id?.trim() ||
    profile.ivac?.webFileNumber?.trim() ||
    bgdIds[profile.id]?.id?.trim() ||
    ''
  );
}

/** "TOURIST VISA (T1) - FOR TOURISM..." shortened so the open list stays readable. */
function purposeOptionLabel(option: VisitingPurposeOption): string {
  const details = option.fullText.replace(/^.*?\)\s+-\s+/, '').trim();
  const short = details.length > 70 ? `${details.slice(0, 70).trimEnd()}…` : details;
  return `${option.shortLabel} – ${short}`;
}

const ICONS = {
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13 7 4 4"/>',
  target: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.5"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  minus: '<path d="M5 12h14"/>',
  expand: '<path d="m6 15 6-6 6 6"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>',
} as const;

/** Sets a button to a fixed icon plus optional plain text. */
function setButtonContent(btn: HTMLElement, icon: keyof typeof ICONS, text = ''): void {
  btn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[icon]}</svg>`;
  if (text) {
    const label = document.createElement('span');
    label.textContent = text;
    btn.appendChild(label);
  }
}

/** Form steps shown in the progress bar; other pages show no progress. */
const PROGRESS_STEPS: VisaFormStep[] = [
  'step1_registration',
  'step2_applicant_passport',
  'step3_address_family_profession',
  'step4_visa_previous_saarc',
  'step4_additional_questions',
];

export function mountFloatingWidget(): void {
  if (document.getElementById(WIDGET_HOST_ID)) return;
  if (!document.body) return;

  const host = document.createElement('div');
  host.id = WIDGET_HOST_ID;
  host.style.position = 'fixed';
  host.style.right = '16px';
  host.style.bottom = '16px';
  // Shown once the saved collapsed state is known, so it never flashes open
  host.style.visibility = 'hidden';
  host.style.zIndex = '2147483646';
  host.style.fontFamily =
    'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    :host { color-scheme: light; }
    * { box-sizing: border-box; font-family: inherit; margin: 0; }
    [hidden] { display: none !important; }
    svg { width: 16px; height: 16px; flex: none; fill: none; stroke: currentColor;
      stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    button { cursor: pointer; }
    button:disabled, select:disabled { cursor: not-allowed; }
    button:focus-visible, select:focus-visible { outline: 2px solid #f59e0b; outline-offset: 2px; }

    .card {
      width: min(320px, calc(100vw - 32px));
      max-height: calc(100vh - 32px);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      border-radius: 14px;
      background: #ffffff;
      color: #14213d;
      font-size: 13px;
      line-height: 1.4;
      box-shadow: 0 18px 44px rgba(15, 35, 85, 0.24), 0 0 0 1px rgba(15, 35, 85, 0.1);
    }
    .card.collapsed { width: auto; max-width: min(320px, calc(100vw - 32px)); }
    .card.collapsed .header, .card.collapsed .body { display: none; }
    .card:not(.collapsed) .mini { display: none; }

    .header { flex: none; padding: 12px 12px 12px 16px; background: #173f9c; color: #ffffff; }
    .header-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .brand { min-width: 0; flex: 1; }
    .brand-name { font-size: 15px; font-weight: 700; line-height: 1.25; }
    .step-badge { font-size: 12px; color: #d3e0ff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .icon-actions { display: flex; gap: 2px; flex: none; }
    .icon-btn {
      width: 30px; height: 30px; display: inline-flex; align-items: center; justify-content: center;
      border: 0; border-radius: 8px; background: transparent; color: #d3e0ff;
    }
    .icon-btn:hover { background: rgba(255, 255, 255, 0.16); color: #ffffff; }
    .icon-btn.active { background: #ffffff; color: #173f9c; }
    .progress { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; margin: 10px 4px 0 0; }
    .progress i { height: 4px; border-radius: 2px; background: rgba(255, 255, 255, 0.25); }
    .progress i.done { background: #8fb2ff; }
    .progress i.now { background: #ffffff; }

    .body { flex: 1; min-height: 0; overflow-y: auto; padding: 14px 16px 16px; display: grid; gap: 14px; }
    .field-label { display: block; margin-bottom: 5px; font-size: 12px; font-weight: 600; color: #4a5876; }
    .applicant-row { display: flex; align-items: center; gap: 10px; }
    .applicant-row > div { flex: 1; min-width: 0; }
    .photo-thumb { width: 56px; height: 56px; border-radius: 10px; object-fit: cover; background: #e8eefb; display: none; }
    .profile-select {
      width: 100%; min-width: 0; height: 36px; padding: 0 30px 0 10px;
      appearance: none; border: 1px solid #c3cde0; border-radius: 8px; color: #14213d;
      background: #ffffff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%234a5876' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E") no-repeat right 9px center / 14px;
      font-size: 13px; font-weight: 600; text-overflow: ellipsis; cursor: pointer;
    }
    .profile-select:hover:not(:disabled) { border-color: #2459e0; }
    .profile-select:disabled { opacity: 0.6; }
    .info-row {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      margin-top: 10px; padding: 4px 4px 4px 10px; border-radius: 8px; background: #eef3fd;
    }
    .bgd-text {
      min-width: 0; flex: 1; font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .bgd-text.empty { font-weight: 400; color: #5a6784; }
    .mini-action-btn {
      flex: none; height: 28px; display: inline-flex; align-items: center; gap: 4px; padding: 0 7px;
      border: 0; border-radius: 6px; background: transparent; color: #1f4fc4; font-size: 12px; font-weight: 600;
    }
    .mini-action-btn svg { width: 14px; height: 14px; }
    .mini-action-btn:hover:not(:disabled) { background: #d7e3fc; }
    .mini-action-btn:disabled { color: #8a95ab; }

    .actions { display: grid; gap: 8px; }
    .fill-btn {
      width: 100%; height: 46px; display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      border: 0; border-radius: 10px; background: #2459e0; color: #ffffff; font-size: 15px; font-weight: 700;
      transition: background-color 0.15s ease;
    }
    .fill-btn svg, .mini-pill svg { fill: currentColor; stroke: none; }
    .fill-btn:hover:not(:disabled), .confirm-btn:hover, .mini-pill:hover:not(:disabled) { background: #173f9c; }
    .fill-btn:disabled, .mini-pill:disabled { opacity: 0.65; }
    .check-btn, .initial-stage-btn, .preview-cancel-btn {
      width: 100%; height: 36px; display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      border: 1px solid #c3cde0; border-radius: 8px; background: #ffffff; color: #1f3a78;
      font-size: 13px; font-weight: 600;
    }
    .check-btn:hover, .initial-stage-btn:hover, .preview-cancel-btn:hover { border-color: #2459e0; background: #eef3fd; }

    .preview-panel { display: none; border-top: 1px solid #dde4f1; padding-top: 12px; }
    .preview-title { font-size: 14px; font-weight: 700; }
    .preview-step { margin-bottom: 8px; font-size: 12px; color: #5a6784; }
    .preview-list { max-height: 230px; overflow-y: auto; border: 1px solid #dde4f1; border-radius: 8px; }
    .preview-row { display: flex; gap: 8px; padding: 6px 10px; border-bottom: 1px solid #edf1f8; font-size: 12px; }
    .preview-row:last-child { border-bottom: 0; }
    .preview-row.section { background: #eef3fd; color: #173f9c; font-weight: 700; }
    .preview-label { width: 42%; flex: none; color: #5a6784; }
    .preview-value { min-width: 0; flex: 1; font-weight: 600; overflow-wrap: anywhere; }
    .preview-actions { display: grid; grid-template-columns: 1fr auto; gap: 8px; margin-top: 10px; }
    .confirm-btn {
      height: 36px; border: 0; border-radius: 8px; background: #2459e0; color: #ffffff; font-size: 13px; font-weight: 700;
    }
    .preview-cancel-btn { width: auto; padding: 0 14px; }

    .status { flex: none; display: none; padding: 10px 16px; font-size: 12px; font-weight: 500; overflow-wrap: anywhere; }
    .status.ok { display: block; background: #e3f6ec; color: #0b5a36; }
    .status.err { display: block; background: #fde8e8; color: #97191f; }

    .mini { display: flex; }
    .mini-pill, .expand-btn {
      height: 42px; display: inline-flex; align-items: center; justify-content: center; border: 0;
      background: #2459e0; color: #ffffff;
    }
    .mini-pill { flex: 1; gap: 7px; padding: 0 12px 0 14px; font-size: 14px; font-weight: 700; white-space: nowrap; }
    .expand-btn { width: 40px; background: #173f9c; }
    .expand-btn:hover { background: #0f2d73; }
    .mini-pill:focus-visible, .expand-btn:focus-visible { outline-offset: -4px; }
    @media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
  `;

  const card = document.createElement('div');
  card.className = 'card';

  const header = document.createElement('div');
  header.className = 'header';

  const brand = document.createElement('div');
  brand.className = 'brand';

  const stepBadge = document.createElement('div');
  stepBadge.className = 'step-badge';
  const brandName = document.createElement('div');
  brandName.className = 'brand-name';
  brandName.textContent = 'VisaDesk';
  brand.append(brandName, stepBadge);

  const iconActions = document.createElement('div');
  iconActions.className = 'icon-actions';

  const initialStageIconBtn = document.createElement('button');
  initialStageIconBtn.type = 'button';
  initialStageIconBtn.className = 'icon-btn';
  initialStageIconBtn.title = 'Page 1 setup';
  initialStageIconBtn.setAttribute('aria-label', initialStageIconBtn.title);
  setButtonContent(initialStageIconBtn, 'edit');

  const inspectBtn = document.createElement('button');
  inspectBtn.type = 'button';
  inspectBtn.className = 'icon-btn';
  inspectBtn.title = 'Record field selectors';
  inspectBtn.setAttribute('aria-label', inspectBtn.title);
  setButtonContent(inspectBtn, 'target');

  const collapseBtn = document.createElement('button');
  collapseBtn.type = 'button';
  collapseBtn.className = 'icon-btn';
  collapseBtn.title = 'Minimize (stays minimized until you open it)';
  collapseBtn.setAttribute('aria-label', 'Minimize');
  setButtonContent(collapseBtn, 'minus');

  iconActions.append(initialStageIconBtn, inspectBtn, collapseBtn);
  const headerRow = document.createElement('div');
  headerRow.className = 'header-row';
  headerRow.append(brand, iconActions);

  const progress = document.createElement('div');
  progress.className = 'progress';
  progress.setAttribute('aria-hidden', 'true');
  progress.append(...PROGRESS_STEPS.map(() => document.createElement('i')));
  header.append(headerRow, progress);

  const renderStep = (step: VisaFormStep) => {
    stepBadge.textContent = STEP_LABELS[step];
    stepBadge.title = STEP_LABELS[step];
    const current = PROGRESS_STEPS.indexOf(step);
    progress.hidden = current < 0;
    Array.from(progress.children).forEach((bar, i) => {
      bar.className = i < current ? 'done' : i === current ? 'now' : '';
    });
  };

  const applicantRow = document.createElement('div');
  applicantRow.className = 'applicant-row';

  const photoThumb = document.createElement('img');
  photoThumb.className = 'photo-thumb';
  photoThumb.alt = 'Applicant 2x2 photo';

  const profileSelect = document.createElement('select');
  profileSelect.className = 'profile-select';
  profileSelect.setAttribute('aria-label', 'Select applicant profile');

  const applicantLabel = document.createElement('div');
  applicantLabel.className = 'field-label';
  applicantLabel.textContent = 'Applicant';
  const applicantField = document.createElement('div');
  applicantField.append(applicantLabel, profileSelect);
  applicantRow.append(photoThumb, applicantField);

  // BGD Webfile ID + 1-click Copy + 1-click 2x2 Photo Download
  const infoRow = document.createElement('div');
  infoRow.className = 'info-row';

  const bgdText = document.createElement('span');
  bgdText.className = 'bgd-text empty';
  bgdText.textContent = 'No Temp App ID';

  const copyBgdBtn = document.createElement('button');
  copyBgdBtn.type = 'button';
  copyBgdBtn.className = 'mini-action-btn';
  setButtonContent(copyBgdBtn, 'copy', 'Copy');
  copyBgdBtn.title = 'Copy Temporary Application ID (falls back to BGD Web File Number)';
  copyBgdBtn.disabled = true;

  const downloadPhotoBtn = document.createElement('button');
  downloadPhotoBtn.type = 'button';
  downloadPhotoBtn.className = 'mini-action-btn';
  setButtonContent(downloadPhotoBtn, 'download', 'Photo');
  downloadPhotoBtn.title = 'Download applicant photo in 2×2 square JPEG format';
  downloadPhotoBtn.disabled = true;

  infoRow.append(bgdText, copyBgdBtn, downloadPhotoBtn);

  const applicantSection = document.createElement('div');
  applicantSection.append(applicantRow, infoRow);

  // Visa Type & Purpose: every category the portal offers, grouped by visa type
  const presetSection = document.createElement('div');

  const presetLabel = document.createElement('div');
  presetLabel.className = 'field-label';
  presetLabel.textContent = 'Visa type and purpose';

  const visaSelect = document.createElement('select');
  visaSelect.className = 'profile-select visa-select';
  visaSelect.setAttribute('aria-label', 'Visa type and purpose');
  visaSelect.appendChild(new Option('Select visa type & purpose', ''));

  const visaGroups = new Map<string, HTMLOptGroupElement>();
  for (const option of VISITING_PURPOSES) {
    if (option.disabled || !option.code) continue;
    const groupName = `${option.category} VISA`;
    let group = visaGroups.get(groupName);
    if (!group) {
      group = document.createElement('optgroup');
      group.label = groupName;
      visaGroups.set(groupName, group);
      visaSelect.appendChild(group);
    }
    const item = new Option(purposeOptionLabel(option), option.code);
    item.title = option.fullText;
    group.appendChild(item);
  }

  presetSection.append(presetLabel, visaSelect);

  const initialStageBtn = document.createElement('button');
  initialStageBtn.type = 'button';
  initialStageBtn.className = 'initial-stage-btn';
  initialStageBtn.hidden = true;
  setButtonContent(initialStageBtn, 'edit', 'Page 1 setup');
  initialStageBtn.title =
    'Open Initial Stage Registration Dialogue (Country, Mission, Nationality, DOB, Email, Arrival Date, Purpose)';

  const fillBtn = document.createElement('button');
  fillBtn.type = 'button';
  fillBtn.className = 'fill-btn';
  setButtonContent(fillBtn, 'bolt', 'Autofill form');

  const checkBtn = document.createElement('button');
  checkBtn.type = 'button';
  checkBtn.className = 'check-btn';
  setButtonContent(checkBtn, 'search', 'Check details first');
  checkBtn.title = 'Preview every value that will be filled on this page';

  const previewPanel = document.createElement('div');
  previewPanel.className = 'preview-panel';

  const previewTitle = document.createElement('div');
  previewTitle.className = 'preview-title';
  previewTitle.textContent = 'Check before autofill';

  const previewStep = document.createElement('div');
  previewStep.className = 'preview-step';

  const previewList = document.createElement('div');
  previewList.className = 'preview-list';

  const previewActions = document.createElement('div');
  previewActions.className = 'preview-actions';

  const confirmFillBtn = document.createElement('button');
  confirmFillBtn.type = 'button';
  confirmFillBtn.className = 'confirm-btn';
  confirmFillBtn.textContent = 'Confirm and autofill';

  const cancelPreviewBtn = document.createElement('button');
  cancelPreviewBtn.type = 'button';
  cancelPreviewBtn.className = 'preview-cancel-btn';
  cancelPreviewBtn.textContent = 'Cancel';

  previewActions.append(confirmFillBtn, cancelPreviewBtn);
  previewPanel.append(previewTitle, previewStep, previewList, previewActions);

  const statusEl = document.createElement('div');
  statusEl.className = 'status';
  statusEl.setAttribute('role', 'status');

  // Collapsed view elements
  const collapsedWrap = document.createElement('div');
  collapsedWrap.className = 'mini';

  const miniFillBtn = document.createElement('button');
  miniFillBtn.type = 'button';
  miniFillBtn.className = 'mini-pill';
  setButtonContent(miniFillBtn, 'bolt', 'Autofill');

  const expandBtn = document.createElement('button');
  expandBtn.type = 'button';
  expandBtn.className = 'expand-btn';
  expandBtn.title = 'Open the wizard';
  expandBtn.setAttribute('aria-label', expandBtn.title);
  setButtonContent(expandBtn, 'expand');

  collapsedWrap.append(miniFillBtn, expandBtn);

  const actions = document.createElement('div');
  actions.className = 'actions';
  actions.append(fillBtn, checkBtn, initialStageBtn);

  const body = document.createElement('div');
  body.className = 'body';
  body.append(applicantSection, presetSection, actions, previewPanel);

  // The status stays outside the body so messages are also seen while minimized
  card.append(header, body, statusEl, collapsedWrap);
  shadow.append(style, card);
  document.body.appendChild(host);

  let profilesList: TSProfile[] = [];
  let bgdIdsMap: Record<string, BgdIdEntry> = {};
  let tempAppIdsMap: Record<string, TempAppIdEntry> = {};
  let activeProfile: TSProfile | null = null;
  let cachedSquarePhotoSource = '';
  let cachedSquarePhotoUrl = '';
  let running = false;
  let inspectorEnabled = false;
  let autoAttachedPhotoKey = '';

  const formatOptionLabel = (profile: TSProfile): string => {
    const mission = profile.lastMission || profile.fieldMap.mission_code;
    const ppt = profile.fieldMap.passport_no;
    const extras = [mission, ppt].filter(Boolean).join(' • ');
    return extras ? `${profile.name} (${extras})` : profile.name;
  };

  const preCacheSquarePhoto = (rawPhoto?: string) => {
    if (!rawPhoto) {
      cachedSquarePhotoSource = '';
      cachedSquarePhotoUrl = '';
      return;
    }
    if (cachedSquarePhotoSource === rawPhoto && cachedSquarePhotoUrl) {
      return;
    }
    cachedSquarePhotoSource = rawPhoto;
    void ensureSquarePortalPhotoDataUrl(rawPhoto).then((normalized) => {
      if (cachedSquarePhotoSource === rawPhoto) {
        cachedSquarePhotoUrl = normalized;
      }
    });
  };

  const syncActiveProfileMetaUI = (profile: TSProfile | null) => {
    activeProfile = profile;
    if (profile?.photo) {
      photoThumb.src = profile.photo;
      photoThumb.style.display = 'block';
      downloadPhotoBtn.disabled = false;
      preCacheSquarePhoto(profile.photo);
    } else {
      photoThumb.style.display = 'none';
      downloadPhotoBtn.disabled = true;
      preCacheSquarePhoto(undefined);
    }

    const bgd = getActivePortalId(profile, bgdIdsMap, tempAppIdsMap);
    if (bgd) {
      bgdText.textContent = bgd;
      bgdText.title = bgd;
      bgdText.className = 'bgd-text';
      copyBgdBtn.disabled = false;
    } else {
      bgdText.textContent = 'No Temp App ID';
      bgdText.title = 'Temporary Application ID is captured automatically from this page';
      bgdText.className = 'bgd-text empty';
      copyBgdBtn.disabled = true;
    }

    const purpose = profile
      ? resolveProfilePurpose(profile.fieldMap.purpose, profile.fieldMap.visa_service_id)
      : undefined;
    visaSelect.value = purpose && !purpose.disabled ? purpose.code : '';
    visaSelect.title = purpose?.fullText ?? '';
  };

  const renderProfileDropdown = (
    profiles: TSProfile[],
    activeId: string | null
  ) => {
    profileSelect.innerHTML = '';
    if (profiles.length === 0) {
      const emptyOpt = document.createElement('option');
      emptyOpt.value = '';
      emptyOpt.textContent = 'No saved applicants';
      profileSelect.appendChild(emptyOpt);
      profileSelect.disabled = true;
      syncActiveProfileMetaUI(null);
      return;
    }

    profileSelect.disabled = false;
    for (const p of profiles) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = formatOptionLabel(p);
      profileSelect.appendChild(opt);
    }

    const resolvedActive =
      profiles.find((p) => p.id === activeId) ?? profiles[0];
    profileSelect.value = resolvedActive.id;
    syncActiveProfileMetaUI(resolvedActive);
  };

  let savedCollapsed = false;
  const applyCollapsed = (collapsed: boolean) => {
    card.classList.toggle('collapsed', collapsed);
  };

  const hidePreview = () => {
    previewPanel.style.display = 'none';
    applyCollapsed(savedCollapsed);
  };

  const showPreview = (profile: TSProfile) => {
    const { detectedStep, items } = getAutofillPreview(profile);
    previewStep.textContent = STEP_LABELS[detectedStep];
    previewList.innerHTML = '';

    const appendRow = (labelText: string, valueText: string) => {
      const row = document.createElement('div');
      row.className = 'preview-row';

      const label = document.createElement('div');
      label.className = 'preview-label';
      label.textContent = labelText;

      const value = document.createElement('div');
      value.className = 'preview-value';
      value.textContent = valueText;

      row.append(label, value);
      previewList.appendChild(row);
    };

    const appendSection = (title: string) => {
      const section = document.createElement('div');
      section.className = 'preview-row section';
      section.textContent = title;
      previewList.appendChild(section);
    };

    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'preview-row';
      empty.textContent =
        detectedStep === 'document_upload'
          ? 'Document upload step is intentionally skipped.'
          : 'No fillable fields detected on this page.';
      previewList.appendChild(empty);
    } else {
      appendSection('Values to fill on this page');
      for (const item of items) {
        appendRow(item.label, item.value);
      }
    }

    // On the final form stage also show every saved applicant detail, so the
    // user can verify the whole application before confirming.
    if (detectedStep === 'step4_additional_questions') {
      appendSection('All details filled so far');
      let shown = 0;
      for (const desc of PROFILE_FIELD_CATALOG) {
        if (desc.key.startsWith('ivac.')) continue;
        const key = desc.key as keyof typeof profile.fieldMap;
        const value = profile.fieldMap[key]?.trim();
        if (!value) continue;
        appendRow(desc.label, value);
        shown += 1;
      }
      if (shown === 0) appendRow('Saved details', 'No saved details yet');
    }

    statusEl.className = 'status';
    statusEl.textContent = '';
    // The preview needs the full card; this does not change the saved minimized choice
    applyCollapsed(false);
    previewPanel.style.display = 'block';
    previewPanel.scrollIntoView({ block: 'nearest' });
  };

  const triggerAutofill = async (
    explicitProfile?: TSProfile,
    options?: { skipPreview?: boolean }
  ) => {
    if (running) return;
    running = true;
    fillBtn.disabled = true;
    miniFillBtn.disabled = true;
    setButtonContent(fillBtn, 'bolt', 'Filling form…');
    setButtonContent(miniFillBtn, 'bolt', 'Filling…');
    statusEl.className = 'status';
    statusEl.textContent = '';

    try {
      const currentStep = detectCurrentStep();
      const profile = explicitProfile ?? (await getActiveProfile());

      // On the final form stage, show the preview first and wait for confirmation.
      if (
        !options?.skipPreview &&
        currentStep === 'step4_additional_questions' &&
        profile
      ) {
        syncActiveProfileMetaUI(profile);
        showPreview(profile);
        return;
      }

      hidePreview();

      if (currentStep === 'step1_registration') {
        const hasBgdData = Boolean(
          profile &&
          profile.fieldMap.dob?.trim() &&
          profile.fieldMap.email_id?.trim()
        );
        if (!hasBgdData) {
          statusEl.className = 'status ok';
          statusEl.textContent =
            'Opening Initial Stage Dialogue to enter applicant details...';
          setDismissedInitialDialog(false);
          void openInitialStageDialog(async (updatedProfile) => {
            await refreshProfileAndStep();
            syncActiveProfileMetaUI(updatedProfile);
            statusEl.className = 'status ok';
            statusEl.textContent = `✓ Page 1 filled for ${updatedProfile.name}. Please solve Captcha to continue.`;
          });
          return;
        }
      }

      if (profile) {
        syncActiveProfileMetaUI(profile);
      }
      if (!profile) {
        statusEl.className = 'status err';
        statusEl.textContent =
          'No active applicant. Extract a PDF or create one in the extension.';
        return;
      }

      const result = await autofillCurrentPage(profile);
      renderStep(result.detectedStep);

      if (result.detectedStep === 'document_upload') {
        statusEl.className = 'status ok';
        statusEl.textContent =
          'Document upload step skipped — nothing is auto-filled here.';
        return;
      }

      if (result.filledCount > 0) {
        statusEl.className = 'status ok';
        statusEl.textContent = `✓ Filled ${result.filledCount} field${
          result.filledCount === 1 ? '' : 's'
        } for ${profile.name}${
          result.errors.length > 0 ? ` — Note: ${result.errors[0]}` : ''
        }`;
      } else if (result.errors.length > 0) {
        statusEl.className = 'status err';
        statusEl.textContent = result.errors[0];
      } else {
        statusEl.className = 'status err';
        statusEl.textContent =
          'No matching inputs found on this page yet. Try Selector Mapper.';
      }
    } catch (err) {
      statusEl.className = 'status err';
      statusEl.textContent =
        err instanceof Error ? err.message : 'Autofill failed.';
    } finally {
      running = false;
      fillBtn.disabled = false;
      miniFillBtn.disabled = false;
      setButtonContent(fillBtn, 'bolt', 'Autofill form');
      setButtonContent(miniFillBtn, 'bolt', 'Autofill');
    }
  };

  const handleVisaChange = async (option: VisitingPurposeOption) => {
    if (running) {
      syncActiveProfileMetaUI(activeProfile);
      return;
    }
    running = true;
    visaSelect.disabled = true;
    statusEl.className = 'status';
    statusEl.textContent = '';

    try {
      const currentProfile = activeProfile ?? (await getActiveProfile());
      if (currentProfile) {
        const now = Date.now();
        const updatedProfile: TSProfile = {
          ...currentProfile,
          updatedAt: now,
          editedFields: {
            ...currentProfile.editedFields,
            visa_service_id: now,
            purpose: now,
          },
          fieldMap: {
            ...currentProfile.fieldMap,
            visa_service_id: option.visaServiceId,
            purpose: option.fullText,
          },
        };
        await saveProfile(updatedProfile);
        syncActiveProfileMetaUI(updatedProfile);
      }

      const res = await applyVisitingPurposeOnPage(option);
      const savedNote = currentProfile ? ` Saved for ${currentProfile.name}.` : '';
      if (res.ok) {
        statusEl.className = 'status ok';
        statusEl.textContent = `✓ ${option.shortLabel} selected on this page.${savedNote}`;
      } else if (!res.onPage && currentProfile) {
        statusEl.className = 'status ok';
        statusEl.textContent = `✓ ${option.shortLabel} saved for ${currentProfile.name}`;
      } else {
        statusEl.className = 'status err';
        statusEl.textContent =
          (res.reason ?? 'This page has no visa type or purpose box.') + savedNote;
      }
    } catch (err) {
      statusEl.className = 'status err';
      statusEl.textContent =
        err instanceof Error ? err.message : 'Failed to apply the visa type.';
    } finally {
      running = false;
      visaSelect.disabled = false;
    }
  };

  visaSelect.addEventListener('change', () => {
    const option = visaSelect.value ? findVisitingPurpose(visaSelect.value) : undefined;
    if (option) void handleVisaChange(option);
    else syncActiveProfileMetaUI(activeProfile);
  });

  copyBgdBtn.addEventListener('click', () => {
    const id = getActivePortalId(activeProfile, bgdIdsMap, tempAppIdsMap);
    if (!id) return;
    void copyTextSafe(id).then((copied) => {
      if (!copied) return;
      setButtonContent(copyBgdBtn, 'check', 'Copied');
      window.setTimeout(() => {
        setButtonContent(copyBgdBtn, 'copy', 'Copy');
      }, 1600);
    });
  });

  downloadPhotoBtn.addEventListener('click', () => {
    const rawPhoto = activeProfile?.photo;
    if (!rawPhoto) return;
    const readyUrl =
      cachedSquarePhotoSource === rawPhoto && cachedSquarePhotoUrl
        ? cachedSquarePhotoUrl
        : rawPhoto;
    const savedFilename = downloadProfilePhoto(readyUrl, activeProfile?.name);
    statusEl.className = 'status ok';
    statusEl.textContent = `✓ Downloaded 2×2 JPEG (${savedFilename})`;
  });

  const maybeAutoAttachPhoto = async (profile: TSProfile | null) => {
    if (!profile?.photo || running) return;
    const key = `${window.location.href}::${profile.id}`;
    if (autoAttachedPhotoKey === key) return;
    const needsPhoto = await hasEmptyPhotoUploadInput();
    if (!needsPhoto) return;
    autoAttachedPhotoKey = key;
    await triggerAutofill(profile);
  };

  // Step 5 needs no applicant data, so it is answered once as soon as the page opens
  let autoAnsweredQuestions = false;
  const maybeAutoAnswerQuestions = async (
    step: VisaFormStep,
    profile: TSProfile | null
  ) => {
    if (step !== 'step4_additional_questions' || !profile || autoAnsweredQuestions) return;
    autoAnsweredQuestions = true;
    const result = await autoAnswerAdditionalQuestions(profile);
    if (!result) return;
    statusEl.className = result.needsReview ? 'status err' : 'status ok';
    statusEl.textContent =
      result.needsReview ??
      `✓ ${result.answered} questions answered "No"${
        result.declarationTicked ? ' and declaration ticked' : ''
      }. Check them, then click Save and Continue.`;
  };

  const refreshProfileAndStep = async () => {
    const step = detectCurrentStep();
    renderStep(step);
    initialStageBtn.hidden = step !== 'step1_registration';

    const [loadedProfiles, loadedActiveId, loadedBgdIds, loadedTempAppIds] =
      await Promise.all([
        getProfiles(),
        getActiveProfileId(),
        getBgdIds(),
        getTempAppIds(),
      ]);
    profilesList = loadedProfiles;
    bgdIdsMap = loadedBgdIds;
    tempAppIdsMap = loadedTempAppIds;
    const chosen =
      loadedProfiles.find((p) => p.id === loadedActiveId) ??
      loadedProfiles[0] ??
      null;
    renderProfileDropdown(loadedProfiles, chosen?.id ?? null);
    await maybeAutoAttachPhoto(chosen);
    await maybeAutoAnswerQuestions(step, chosen);

    // Auto-prompt initial stage dialogue if at step 1 and no BGD data
    if (step === 'step1_registration') {
      const hasBgdData = Boolean(
        chosen &&
        chosen.fieldMap.dob?.trim() &&
        chosen.fieldMap.email_id?.trim()
      );
      if (!hasBgdData && !hasDismissedInitialDialog() && !card.classList.contains('collapsed')) {
        void openInitialStageDialog(async () => {
          await refreshProfileAndStep();
        });
      }
    }
  };

  const handleOpenInitialDialog = () => {
    setDismissedInitialDialog(false);
    void openInitialStageDialog(async () => {
      await refreshProfileAndStep();
    });
  };

  initialStageBtn.addEventListener('click', handleOpenInitialDialog);
  initialStageIconBtn.addEventListener('click', handleOpenInitialDialog);

  profileSelect.addEventListener('change', () => {
    const selectedId = profileSelect.value;
    if (!selectedId) return;
    autoAttachedPhotoKey = `${window.location.href}::${selectedId}`;
    void (async () => {
      await setActiveProfileId(selectedId);
      const chosen =
        profilesList.find((p) => p.id === selectedId) ??
        (await getActiveProfile());
      syncActiveProfileMetaUI(chosen);
      if (chosen) {
        await triggerAutofill(chosen);
      }
    })();
  });

  fillBtn.addEventListener('click', () => void triggerAutofill());
  miniFillBtn.addEventListener('click', () => void triggerAutofill());

  checkBtn.addEventListener('click', () => {
    void (async () => {
      const profile = activeProfile ?? (await getActiveProfile());
      if (!profile) {
        statusEl.className = 'status err';
        statusEl.textContent = 'No active applicant to preview.';
        return;
      }
      syncActiveProfileMetaUI(profile);
      showPreview(profile);
    })();
  });

  confirmFillBtn.addEventListener('click', () => {
    hidePreview();
    const profile = activeProfile ?? undefined;
    void triggerAutofill(profile, { skipPreview: true });
  });

  cancelPreviewBtn.addEventListener('click', () => {
    hidePreview();
  });

  collapseBtn.addEventListener('click', () => {
    savedCollapsed = true;
    hidePreview();
    expandBtn.focus();
    void setWidgetCollapsed(true);
  });

  expandBtn.addEventListener('click', () => {
    savedCollapsed = false;
    applyCollapsed(false);
    collapseBtn.focus();
    void setWidgetCollapsed(false);
  });

  inspectBtn.addEventListener('click', () => {
    void setInspectorMode(!inspectorEnabled);
  });

  subscribeInspectorState((st) => {
    inspectorEnabled = st.enabled;
    inspectBtn.classList.toggle('active', st.enabled);
  });

  void (async () => {
    try {
      savedCollapsed = await getWidgetCollapsed();
      applyCollapsed(savedCollapsed);
    } catch {
      // Storage unavailable: show the full wizard
    }
    host.style.visibility = 'visible';
    await refreshProfileAndStep();
  })();

  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes) => {
      const keys = Object.keys(changes);
      if (keys.length === 1 && keys[0] === STORAGE_KEYS.WIDGET_COLLAPSED) return;
      void refreshProfileAndStep();
    });
  }
}
