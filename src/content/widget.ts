import {
  BgdIdEntry,
  PROFILE_FIELD_CATALOG,
  TempAppIdEntry,
  TSProfile,
  VISA_PRESETS,
  VisaPresetCode,
  VisaPresetConfig,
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
  saveProfile,
  setActiveProfileId,
} from '../utils/storage';
import {
  applyVisaPresetOnPage,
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

function isPresetMatchingProfile(
  preset: VisaPresetConfig,
  profile: TSProfile | null
): boolean {
  if (!profile) return false;
  const serviceId = (profile.fieldMap.visa_service_id ?? '').trim().toUpperCase();
  if (!serviceId) return false;
  return preset.visaServiceAliases.some((a) => a.toUpperCase() === serviceId);
}

export function mountFloatingWidget(): void {
  if (document.getElementById(WIDGET_HOST_ID)) return;
  if (!document.body) return;

  const host = document.createElement('div');
  host.id = WIDGET_HOST_ID;
  host.style.position = 'fixed';
  host.style.right = '20px';
  host.style.bottom = '20px';
  host.style.zIndex = '2147483646';
  host.style.fontFamily =
    'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    * { box-sizing: border-box; font-family: inherit; }
    .card {
      width: 300px;
      border-radius: 4px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      color: #0f172a;
      box-shadow: 0 10px 28px rgba(15, 23, 42, 0.14), 0 1px 3px rgba(15, 23, 42, 0.08);
      padding: 11px 12px;
      transition: transform 0.15s ease, opacity 0.15s ease;
    }
    .card.collapsed {
      width: auto;
      padding: 4px;
      border-radius: 4px;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      margin-bottom: 8px;
    }
    .brand {
      min-width: 0;
      flex: 1;
    }
    .step-badge {
      font-size: 10px;
      font-weight: 700;
      color: #2563eb;
      letter-spacing: 0.02em;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .icon-actions {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }
    .icon-btn {
      width: 24px;
      height: 24px;
      border-radius: 4px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #475569;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      cursor: pointer;
      transition: all 0.12s ease;
    }
    .icon-btn:hover { color: #0f172a; border-color: #94a3b8; background: #f1f5f9; }
    .icon-btn.active {
      color: #1d4ed8;
      border-color: #93c5fd;
      background: #eff6ff;
    }
    .applicant-row {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-bottom: 8px;
    }
    .photo-thumb {
      width: 30px;
      height: 30px;
      border-radius: 4px;
      border: 1px solid #cbd5e1;
      object-fit: cover;
      background: #f8fafc;
      flex-shrink: 0;
      display: none;
    }
    .profile-select {
      flex: 1;
      min-width: 0;
      width: 100%;
      padding: 6px 8px;
      border-radius: 4px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #0f172a;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      outline: none;
    }
    .profile-select:focus {
      border-color: #2563eb;
      background: #ffffff;
      box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.15);
    }
    .info-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      margin-bottom: 8px;
      padding: 5px 7px;
      border-radius: 4px;
      border: 1px solid #e2e8f0;
      background: #f8fafc;
    }
    .bgd-wrap {
      display: flex;
      align-items: center;
      gap: 5px;
      min-width: 0;
      flex: 1;
    }
    .bgd-text {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 11px;
      font-weight: 700;
      color: #0f172a;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .bgd-text.empty {
      font-family: inherit;
      font-weight: 500;
      color: #64748b;
    }
    .mini-action-btn {
      padding: 4px 7px;
      border-radius: 4px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      font-size: 10px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
      transition: all 0.12s ease;
    }
    .mini-action-btn:hover:not(:disabled) {
      border-color: #2563eb;
      color: #1d4ed8;
      background: #eff6ff;
    }
    .mini-action-btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
    .preset-section {
      margin-bottom: 9px;
    }
    .preset-label {
      font-size: 10px;
      font-weight: 700;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      margin-bottom: 4px;
    }
    .preset-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 4px;
    }
    .preset-btn {
      padding: 5px 6px;
      border-radius: 4px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #1e293b;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
      text-align: center;
      transition: all 0.12s ease;
    }
    .preset-btn:hover:not(:disabled) {
      border-color: #2563eb;
      background: #eff6ff;
      color: #1d4ed8;
    }
    .preset-btn.active {
      border-color: #2563eb;
      background: #dbeafe;
      color: #1d4ed8;
    }
    .preset-btn:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .fill-btn {
      width: 100%;
      min-height: 44px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      padding: 12px 14px;
      border: none;
      border-radius: 4px;
      background: #2563eb;
      color: #ffffff;
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 0.01em;
      cursor: pointer;
      box-shadow: 0 3px 10px rgba(37, 99, 235, 0.28);
      transition: background-color 0.15s ease, transform 0.1s ease;
    }
    .fill-btn:hover:not(:disabled) { background: #1d4ed8; }
    .fill-btn:active:not(:disabled) { transform: scale(0.99); }
    .fill-btn:disabled { opacity: 0.6; cursor: not-allowed; }
    .status {
      margin-top: 8px;
      font-size: 11px;
      line-height: 1.35;
      padding: 6px 8px;
      border-radius: 4px;
      display: none;
    }
    .status.ok {
      display: block;
      background: #ecfdf5;
      border: 1px solid #a7f3d0;
      color: #065f46;
    }
    .status.err {
      display: block;
      background: #fff1f2;
      border: 1px solid #fecdd3;
      color: #9f1239;
    }
    .check-btn {
      width: 100%;
      margin-top: 6px;
      padding: 7px 10px;
      border-radius: 4px;
      border: 1px solid #bfdbfe;
      background: #eff6ff;
      color: #1d4ed8;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.12s ease;
    }
    .check-btn:hover { background: #dbeafe; border-color: #93c5fd; }
    .preview-panel {
      display: none;
      margin-top: 8px;
      border: 1px solid #bfdbfe;
      border-radius: 4px;
      background: #f8fafc;
      padding: 8px;
    }
    .preview-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      margin-bottom: 6px;
    }
    .preview-title {
      font-size: 11px;
      font-weight: 800;
      color: #1e40af;
    }
    .preview-list {
      max-height: 220px;
      overflow-y: auto;
      border: 1px solid #e2e8f0;
      border-radius: 4px;
      background: #ffffff;
    }
    .preview-row {
      display: flex;
      gap: 6px;
      padding: 4px 6px;
      border-bottom: 1px solid #f1f5f9;
      font-size: 10px;
      line-height: 1.3;
    }
    .preview-row:last-child { border-bottom: none; }
    .preview-label {
      width: 44%;
      flex-shrink: 0;
      color: #64748b;
      font-weight: 600;
    }
    .preview-value {
      min-width: 0;
      flex: 1;
      color: #0f172a;
      font-weight: 700;
      word-break: break-word;
    }
    .preview-actions {
      display: flex;
      gap: 6px;
      margin-top: 8px;
    }
    .confirm-btn {
      flex: 1;
      padding: 8px 10px;
      border: none;
      border-radius: 4px;
      background: #2563eb;
      color: #ffffff;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
    }
    .confirm-btn:hover { background: #1d4ed8; }
    .preview-cancel-btn {
      padding: 8px 10px;
      border-radius: 4px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #475569;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }
    .mini-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 8px 12px;
      border-radius: 4px;
      border: none;
      background: #2563eb;
      color: #ffffff;
      font-size: 13px;
      font-weight: 800;
      cursor: pointer;
    }
    .mini-pill:hover:not(:disabled) { background: #1d4ed8; }
    .initial-stage-btn {
      width: 100%;
      padding: 7px 10px;
      margin-bottom: 8px;
      border-radius: 4px;
      border: 1px solid #bfdbfe;
      background: #eff6ff;
      color: #1d4ed8;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
      display: none;
      align-items: center;
      justify-content: center;
      gap: 5px;
      transition: all 0.12s ease;
    }
    .initial-stage-btn:hover {
      background: #dbeafe;
      border-color: #93c5fd;
      color: #1e40af;
    }
    .expand-btn {
      width: 26px;
      height: 26px;
      border-radius: 4px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      color: #334155;
      font-size: 13px;
      cursor: pointer;
      margin-left: 4px;
    }
    .expand-btn:hover { background: #e2e8f0; }
  `;

  const card = document.createElement('div');
  card.className = 'card';

  const header = document.createElement('div');
  header.className = 'header';

  const brand = document.createElement('div');
  brand.className = 'brand';

  const stepBadge = document.createElement('div');
  stepBadge.className = 'step-badge';
  brand.append(stepBadge);

  const iconActions = document.createElement('div');
  iconActions.className = 'icon-actions';

  const initialStageIconBtn = document.createElement('button');
  initialStageIconBtn.type = 'button';
  initialStageIconBtn.className = 'icon-btn';
  initialStageIconBtn.title = 'Initial Stage (Page 1) Setup Dialogue';
  initialStageIconBtn.textContent = '📝';

  const inspectBtn = document.createElement('button');
  inspectBtn.type = 'button';
  inspectBtn.className = 'icon-btn';
  inspectBtn.title = 'Toggle Record Selectors Mode';
  inspectBtn.textContent = '🎯';

  const collapseBtn = document.createElement('button');
  collapseBtn.type = 'button';
  collapseBtn.className = 'icon-btn';
  collapseBtn.title = 'Minimize widget';
  collapseBtn.textContent = '−';

  iconActions.append(initialStageIconBtn, inspectBtn, collapseBtn);
  header.append(brand, iconActions);

  const applicantRow = document.createElement('div');
  applicantRow.className = 'applicant-row';

  const photoThumb = document.createElement('img');
  photoThumb.className = 'photo-thumb';
  photoThumb.alt = 'Applicant 2x2 photo';

  const profileSelect = document.createElement('select');
  profileSelect.className = 'profile-select';
  profileSelect.setAttribute('aria-label', 'Select applicant profile');

  applicantRow.append(photoThumb, profileSelect);

  // BGD Webfile ID + 1-click Copy + 1-click 2x2 Photo Download
  const infoRow = document.createElement('div');
  infoRow.className = 'info-row';

  const bgdWrap = document.createElement('div');
  bgdWrap.className = 'bgd-wrap';

  const bgdText = document.createElement('span');
  bgdText.className = 'bgd-text empty';
  bgdText.textContent = 'No Temp App ID';

  const copyBgdBtn = document.createElement('button');
  copyBgdBtn.type = 'button';
  copyBgdBtn.className = 'mini-action-btn';
  copyBgdBtn.textContent = 'Copy';
  copyBgdBtn.title = 'Copy Temporary Application ID (falls back to BGD Web File Number)';
  copyBgdBtn.disabled = true;

  bgdWrap.append(bgdText, copyBgdBtn);

  const downloadPhotoBtn = document.createElement('button');
  downloadPhotoBtn.type = 'button';
  downloadPhotoBtn.className = 'mini-action-btn';
  downloadPhotoBtn.textContent = '⬇ 2×2 Photo';
  downloadPhotoBtn.title = 'Download applicant photo in 2×2 square JPEG format';
  downloadPhotoBtn.disabled = true;

  infoRow.append(bgdWrap, downloadPhotoBtn);

  // Visa Type & Purpose Quick Presets
  const presetSection = document.createElement('div');
  presetSection.className = 'preset-section';

  const presetLabel = document.createElement('div');
  presetLabel.className = 'preset-label';
  presetLabel.textContent = 'Visa Type & Purpose';

  const presetGrid = document.createElement('div');
  presetGrid.className = 'preset-grid';

  const presetButtons = new Map<VisaPresetCode, HTMLButtonElement>();
  for (const preset of VISA_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-btn';
    btn.textContent = preset.label;
    btn.title = preset.title;
    btn.dataset.visaPreset = preset.code;
    presetButtons.set(preset.code, btn);
    presetGrid.appendChild(btn);
  }

  presetSection.append(presetLabel, presetGrid);

  const initialStageBtn = document.createElement('button');
  initialStageBtn.type = 'button';
  initialStageBtn.className = 'initial-stage-btn';
  initialStageBtn.textContent = '📝 Page 1 Setup Dialogue';
  initialStageBtn.title =
    'Open Initial Stage Registration Dialogue (Country, Mission, Nationality, DOB, Email, Arrival Date, Purpose)';

  const fillBtn = document.createElement('button');
  fillBtn.type = 'button';
  fillBtn.className = 'fill-btn';
  fillBtn.textContent = '⚡ Autofill Form';

  const checkBtn = document.createElement('button');
  checkBtn.type = 'button';
  checkBtn.className = 'check-btn';
  checkBtn.textContent = '🔍 Check Details Before Filling';
  checkBtn.title = 'Preview every value that will be filled on this page';

  const previewPanel = document.createElement('div');
  previewPanel.className = 'preview-panel';

  const previewHead = document.createElement('div');
  previewHead.className = 'preview-head';

  const previewTitle = document.createElement('div');
  previewTitle.className = 'preview-title';
  previewTitle.textContent = 'Check before autofill';

  const previewStep = document.createElement('div');
  previewStep.className = 'preview-label';
  previewStep.style.width = 'auto';
  previewStep.style.textAlign = 'right';

  previewHead.append(previewTitle, previewStep);

  const previewList = document.createElement('div');
  previewList.className = 'preview-list';

  const previewActions = document.createElement('div');
  previewActions.className = 'preview-actions';

  const confirmFillBtn = document.createElement('button');
  confirmFillBtn.type = 'button';
  confirmFillBtn.className = 'confirm-btn';
  confirmFillBtn.textContent = '✔ Confirm & Autofill';

  const cancelPreviewBtn = document.createElement('button');
  cancelPreviewBtn.type = 'button';
  cancelPreviewBtn.className = 'preview-cancel-btn';
  cancelPreviewBtn.textContent = 'Cancel';

  previewActions.append(confirmFillBtn, cancelPreviewBtn);
  previewPanel.append(previewHead, previewList, previewActions);

  const statusEl = document.createElement('div');
  statusEl.className = 'status';

  // Collapsed view elements
  const collapsedWrap = document.createElement('div');
  collapsedWrap.style.display = 'none';
  collapsedWrap.style.alignItems = 'center';

  const miniFillBtn = document.createElement('button');
  miniFillBtn.type = 'button';
  miniFillBtn.className = 'mini-pill';
  miniFillBtn.textContent = '⚡ Autofill';

  const expandBtn = document.createElement('button');
  expandBtn.type = 'button';
  expandBtn.className = 'expand-btn';
  expandBtn.title = 'Expand widget';
  expandBtn.textContent = '+';

  collapsedWrap.append(miniFillBtn, expandBtn);

  card.append(
    header,
    applicantRow,
    infoRow,
    presetSection,
    initialStageBtn,
    fillBtn,
    checkBtn,
    previewPanel,
    statusEl,
    collapsedWrap
  );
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

    for (const preset of VISA_PRESETS) {
      const btn = presetButtons.get(preset.code);
      if (btn) {
        btn.classList.toggle('active', isPresetMatchingProfile(preset, profile));
      }
    }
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

  const hidePreview = () => {
    previewPanel.style.display = 'none';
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
      section.className = 'preview-row';
      section.style.background = '#eff6ff';
      section.style.color = '#1e40af';
      section.style.fontWeight = '800';
      section.style.textTransform = 'uppercase';
      section.style.letterSpacing = '0.04em';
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
    previewPanel.style.display = 'block';
  };

  const triggerAutofill = async (
    explicitProfile?: TSProfile,
    options?: { skipPreview?: boolean }
  ) => {
    if (running) return;
    running = true;
    fillBtn.disabled = true;
    miniFillBtn.disabled = true;
    fillBtn.textContent = 'Filling form...';
    miniFillBtn.textContent = 'Filling...';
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
      stepBadge.textContent = STEP_LABELS[result.detectedStep];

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
      fillBtn.textContent = '⚡ Autofill Form';
      miniFillBtn.textContent = '⚡ Autofill';
    }
  };

  const handleVisaPresetClick = async (preset: VisaPresetConfig) => {
    if (running) return;
    running = true;
    for (const btn of presetButtons.values()) btn.disabled = true;
    statusEl.className = 'status';
    statusEl.textContent = '';

    try {
      const res = await applyVisaPresetOnPage(preset.code);
      const currentProfile = activeProfile ?? (await getActiveProfile());

      if (currentProfile) {
        const nextVisaId = res.appliedVisaValue || preset.visaServiceId;
        const nextPurpose =
          res.appliedPurposeValue ||
          res.appliedPurposeLabel ||
          preset.defaultPurpose;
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
            visa_service_id: nextVisaId,
            purpose: nextPurpose,
          },
        };
        await saveProfile(updatedProfile);
        syncActiveProfileMetaUI(updatedProfile);
      }

      if (res.ok) {
        statusEl.className = 'status ok';
        statusEl.textContent = `✓ ${preset.code}: ${res.appliedVisaLabel || preset.title}${
          res.appliedPurposeLabel ? ` → ${res.appliedPurposeLabel}` : ''
        }`;
      } else if (!res.onPage && currentProfile) {
        statusEl.className = 'status ok';
        statusEl.textContent = `✓ Saved ${preset.code} preset to ${currentProfile.name}`;
      } else {
        statusEl.className = 'status err';
        statusEl.textContent = res.reason || `Could not apply ${preset.code}.`;
      }
    } catch (err) {
      statusEl.className = 'status err';
      statusEl.textContent =
        err instanceof Error ? err.message : 'Failed to apply visa preset.';
    } finally {
      running = false;
      for (const btn of presetButtons.values()) btn.disabled = false;
    }
  };

  for (const preset of VISA_PRESETS) {
    presetButtons.get(preset.code)?.addEventListener('click', () => {
      void handleVisaPresetClick(preset);
    });
  }

  copyBgdBtn.addEventListener('click', () => {
    const id = getActivePortalId(activeProfile, bgdIdsMap, tempAppIdsMap);
    if (!id) return;
    void copyTextSafe(id).then((copied) => {
      if (!copied) return;
      copyBgdBtn.textContent = 'Copied ✓';
      window.setTimeout(() => {
        copyBgdBtn.textContent = 'Copy';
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

  const refreshProfileAndStep = async () => {
    const step = detectCurrentStep();
    stepBadge.textContent = STEP_LABELS[step];

    if (step === 'step1_registration') {
      initialStageBtn.style.display = 'inline-flex';
    } else {
      initialStageBtn.style.display = 'none';
    }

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

    // Auto-prompt initial stage dialogue if at step 1 and no BGD data
    if (step === 'step1_registration') {
      const hasBgdData = Boolean(
        chosen &&
        chosen.fieldMap.dob?.trim() &&
        chosen.fieldMap.email_id?.trim()
      );
      if (!hasBgdData && !hasDismissedInitialDialog()) {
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
    card.classList.add('collapsed');
    header.style.display = 'none';
    applicantRow.style.display = 'none';
    infoRow.style.display = 'none';
    presetSection.style.display = 'none';
    initialStageBtn.style.display = 'none';
    fillBtn.style.display = 'none';
    checkBtn.style.display = 'none';
    previewPanel.style.display = 'none';
    statusEl.style.display = 'none';
    collapsedWrap.style.display = 'flex';
  });

  expandBtn.addEventListener('click', () => {
    card.classList.remove('collapsed');
    header.style.display = 'flex';
    applicantRow.style.display = 'flex';
    infoRow.style.display = 'flex';
    presetSection.style.display = 'block';
    if (detectCurrentStep() === 'step1_registration') {
      initialStageBtn.style.display = 'inline-flex';
    }
    fillBtn.style.display = 'inline-flex';
    checkBtn.style.display = 'block';
    if (statusEl.textContent) statusEl.style.display = 'block';
    collapsedWrap.style.display = 'none';
  });

  inspectBtn.addEventListener('click', () => {
    void setInspectorMode(!inspectorEnabled);
  });

  subscribeInspectorState((st) => {
    inspectorEnabled = st.enabled;
    inspectBtn.classList.toggle('active', st.enabled);
  });

  void refreshProfileAndStep();

  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener(() => {
      void refreshProfileAndStep();
    });
  }
}
