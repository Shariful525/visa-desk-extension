import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Loader2,
  Plus,
  Trash2,
  Upload,
  User,
  Zap,
} from 'lucide-react';
import { PASSPORT_AI_ENABLED } from '../../utils/buildFlags';
import {
  AutofillResult,
  createEmptyProfile,
  MISSION_LABELS,
  TSProfile,
  VISA_SERVICE_LABELS,
  VisaFormStep,
} from '../../types/profile';
import { STEP_LABELS } from '../../content/selectors';
import {
  extractProfileFromMedia,
  UploadDocumentKind,
} from '../../utils/geminiExtractor';
import {
  DEFAULT_GEMINI_MODEL,
  exportTSAutofillBundle,
  mergeProfileUpdates,
  ParsedImportPayload,
  parseImportedProfilesJson,
} from '../../utils/storage';
import { ProfileEditor } from './ProfileEditor';

interface ProfilesTabProps {
  mode: 'popup' | 'sidepanel';
  profiles: TSProfile[];
  activeProfileId: string | null;
  apiKey: string;
  onSelectActive: (id: string) => Promise<void>;
  onSelectAndFill: (
    id: string,
    stepOverride?: VisaFormStep
  ) => Promise<AutofillResult | null>;
  onSaveProfile: (profile: TSProfile) => Promise<void>;
  onImportBundle: (payload: ParsedImportPayload) => Promise<void>;
  onDuplicateProfile: (id: string) => Promise<void>;
  onDeleteProfile: (id: string) => Promise<void>;
  onAutofill: (stepOverride?: VisaFormStep) => Promise<AutofillResult>;
  onOpenEditPage: (profileId: string) => Promise<void>;
  onOpenSidePanel: (tabKey?: 'profiles' | 'extractor') => Promise<void>;
  editingProfile: TSProfile | null;
  setEditingProfile: (profile: TSProfile | null) => void;
}

export const ProfilesTab: React.FC<ProfilesTabProps> = ({
  mode,
  profiles,
  activeProfileId,
  apiKey,
  onSelectActive,
  onSelectAndFill,
  onSaveProfile,
  onImportBundle,
  onDuplicateProfile,
  onDeleteProfile,
  onAutofill,
  onOpenEditPage,
  onOpenSidePanel,
  editingProfile,
  setEditingProfile,
}) => {
  const jsonFileInputRef = useRef<HTMLInputElement | null>(null);
  const bgdUploadInputRef = useRef<HTMLInputElement | null>(null);
  const passportUploadInputRef = useRef<HTMLInputElement | null>(null);

  const [stepOverride, setStepOverride] = useState<'auto' | VisaFormStep>('auto');
  const [filling, setFilling] = useState(false);
  const [autofillResult, setAutofillResult] = useState<AutofillResult | null>(null);
  const [importFeedback, setImportFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [bgdDragOver, setBgdDragOver] = useState(false);
  const [passportDragOver, setPassportDragOver] = useState(false);
  const [extractingKind, setExtractingKind] = useState<
    'webfile' | 'passport' | null
  >(null);
  const [updateSelectedOnUpload, setUpdateSelectedOnUpload] = useState(false);
  const [uploadMessage, setUploadMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  if (editingProfile) {
    return (
      <ProfileEditor
        key={editingProfile.id}
        initialProfile={editingProfile}
        layout="compact"
        onCancel={() => setEditingProfile(null)}
        onSave={async (updated) => {
          await onSaveProfile(updated);
          setEditingProfile(null);
        }}
      />
    );
  }

  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) ?? profiles[0] ?? null;

  const formatVisaLabel = (serviceId: string): string =>
    VISA_SERVICE_LABELS[serviceId] ?? (serviceId || 'TOURIST VISA');

  const handleUploadFile = async (
    file: File,
    kind: Extract<UploadDocumentKind, 'webfile' | 'passport'>
  ) => {
    setUploadMessage(null);
    setExtractingKind(kind);
    try {
      const extractedPartial = await extractProfileFromMedia(
        file,
        apiKey,
        DEFAULT_GEMINI_MODEL,
        kind
      );

      if (activeProfile && updateSelectedOnUpload) {
        const { merged, updatedCount } = mergeProfileUpdates(
          activeProfile,
          extractedPartial
        );
        await onSaveProfile(merged);
        await onSelectActive(merged.id);
        setUploadMessage({
          type: 'success',
          text: `Updated "${merged.name}" (${updatedCount} fields${
            merged.photo ? ' + photo' : ''
          }).`,
        });
      } else {
        const base = createEmptyProfile(
          extractedPartial.name || file.name.replace(/\.[^.]+$/, ''),
          extractedPartial.source || (kind === 'passport' ? 'passport' : 'pdf')
        );
        const created = mergeProfileUpdates(base, extractedPartial).merged;
        await onSaveProfile(created);
        await onSelectActive(created.id);
        setUploadMessage({
          type: 'success',
          text: `Saved "${created.name}"${created.photo ? ' + photo' : ''}.`,
        });
      }
    } catch (err) {
      setUploadMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Extraction failed.',
      });
    } finally {
      setExtractingKind(null);
    }
  };

  const handleUploadClick = (kind: 'webfile' | 'passport') => {
    if (extractingKind) return;
    if (
      mode === 'popup' &&
      typeof chrome !== 'undefined' &&
      Boolean(chrome.sidePanel?.open)
    ) {
      void onOpenSidePanel('profiles');
      return;
    }
    if (kind === 'webfile') {
      bgdUploadInputRef.current?.click();
    } else {
      passportUploadInputRef.current?.click();
    }
  };

  const handleApplicantDropdownChange = async (nextId: string) => {
    if (!nextId) return;
    setFilling(true);
    setAutofillResult(null);
    try {
      const result = await onSelectAndFill(
        nextId,
        stepOverride === 'auto' ? undefined : stepOverride
      );
      if (result) {
        setAutofillResult(result);
      }
    } finally {
      setFilling(false);
    }
  };

  const handleAutofillClick = async () => {
    setFilling(true);
    setAutofillResult(null);
    try {
      const result = await onAutofill(
        stepOverride === 'auto' ? undefined : stepOverride
      );
      setAutofillResult(result);
    } finally {
      setFilling(false);
    }
  };

  const triggerBundleDownload = async (
    data: TSProfile[],
    filename: string
  ) => {
    const json = await exportTSAutofillBundle(data);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFeedback(null);
    try {
      const text = await file.text();
      const parsed = parseImportedProfilesJson(text);
      await onImportBundle(parsed);
      setImportFeedback({
        type: 'success',
        text: `Imported ${parsed.profiles.length} profile${
          parsed.profiles.length === 1 ? '' : 's'
        }.`,
      });
    } catch (err) {
      setImportFeedback({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Failed to parse JSON file.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleNewProfile = async () => {
    const fresh = createEmptyProfile('New Applicant', 'manual');
    await onSaveProfile(fresh);
    await onSelectActive(fresh.id);
    await onOpenEditPage(fresh.id);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Separated BGD & Passport Quick Upload */}
      <div className="rounded-sm border border-slate-200 bg-white p-2.5 shadow-xs">
        <div className={PASSPORT_AI_ENABLED ? 'grid grid-cols-2 gap-2' : 'grid gap-2'}>
          {/* BGD Webfile Upload */}
          <div
            data-upload-card="bgd"
            onDragOver={(e) => {
              e.preventDefault();
              setBgdDragOver(true);
            }}
            onDragLeave={() => setBgdDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setBgdDragOver(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleUploadFile(file, 'webfile');
            }}
            onClick={() => handleUploadClick('webfile')}
            className={`flex cursor-pointer items-center gap-2 rounded-sm border border-dashed px-2.5 py-2 transition ${
              bgdDragOver
                ? 'border-blue-500 bg-blue-50'
                : 'border-slate-300 bg-slate-50 hover:border-blue-400 hover:bg-blue-50/40'
            }`}
          >
            <input
              ref={bgdUploadInputRef}
              data-upload-kind="bgd"
              type="file"
              accept="application/pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUploadFile(file, 'webfile');
                e.target.value = '';
              }}
            />
            {extractingKind === 'webfile' ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-600" />
            ) : (
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm border border-blue-200 bg-blue-50 text-blue-600">
                <FileText className="h-3.5 w-3.5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-900">
                {extractingKind === 'webfile' ? 'Extracting...' : 'BGD Upload'}
              </p>
              <p className="truncate text-[10px] text-slate-500">Webfile PDF</p>
            </div>
          </div>

          {/* Passport Upload */}
          {PASSPORT_AI_ENABLED && (
          <div
            data-upload-card="passport"
            onDragOver={(e) => {
              e.preventDefault();
              setPassportDragOver(true);
            }}
            onDragLeave={() => setPassportDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setPassportDragOver(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleUploadFile(file, 'passport');
            }}
            onClick={() => handleUploadClick('passport')}
            className={`flex cursor-pointer items-center gap-2 rounded-sm border border-dashed px-2.5 py-2 transition ${
              passportDragOver
                ? 'border-blue-500 bg-blue-50'
                : 'border-slate-300 bg-slate-50 hover:border-blue-400 hover:bg-blue-50/40'
            }`}
          >
            <input
              ref={passportUploadInputRef}
              data-upload-kind="passport"
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUploadFile(file, 'passport');
                e.target.value = '';
              }}
            />
            {extractingKind === 'passport' ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-600" />
            ) : (
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm border border-slate-200 bg-white text-slate-700">
                <BookOpen className="h-3.5 w-3.5" />
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-900">
                {extractingKind === 'passport'
                  ? 'Extracting...'
                  : 'Passport Upload'}
              </p>
              <p className="truncate text-[10px] text-slate-500">
                Photo or PDF
              </p>
            </div>
          </div>
          )}
        </div>

        {activeProfile && (
          <div className="mt-2 flex items-center justify-end">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[10px] font-medium text-slate-600 select-none">
              <input
                type="checkbox"
                checked={updateSelectedOnUpload}
                onChange={(e) => setUpdateSelectedOnUpload(e.target.checked)}
                className="h-3 w-3 rounded-sm border-slate-300 bg-white accent-blue-600"
              />
              Update selected applicant
            </label>
          </div>
        )}

        {uploadMessage && (
          <div
            className={`mt-2 flex items-start gap-2 rounded-sm border px-2.5 py-1.5 text-[11px] ${
              uploadMessage.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {uploadMessage.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
            )}
            <span className="flex-1">{uploadMessage.text}</span>
          </div>
        )}
      </div>

      {/* Prominent Applicant Dropdown & Autofill Card */}
      <div className="rounded-sm border border-blue-200 bg-white p-3.5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
            Select Applicant
          </span>
          <select
            aria-label="Target page step"
            value={stepOverride}
            onChange={(e) =>
              setStepOverride(e.target.value as 'auto' | VisaFormStep)
            }
            className="rounded-sm border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
          >
            <option value="auto">Auto-detect Step</option>
            <option value="step1_registration">Step 1: Registration</option>
            <option value="step2_applicant_passport">Step 2: Passport</option>
            <option value="step3_address_family_profession">
              Step 3: Address/Family
            </option>
            <option value="step4_visa_previous_saarc">
              Step 4: Visa/SAARC
            </option>
            <option value="step4_additional_questions">
              Step 5: Additional Questions
            </option>
            <option value="photo_upload">Photo Upload</option>
            <option value="document_upload">Document Upload (skip)</option>
            <option value="ivac_payment">IVAC Payment</option>
          </select>
        </div>

        {/* Applicant Selector Dropdown Row */}
        <div className="mt-2 flex items-center gap-2">
          {activeProfile?.photo ? (
            <img
              src={activeProfile.photo}
              alt={activeProfile.name}
              className="h-9 w-9 shrink-0 rounded-sm border border-slate-200 bg-slate-50 object-cover"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-slate-200 bg-slate-100 text-slate-400">
              <User className="h-4 w-4" />
            </div>
          )}

          <select
            aria-label="Select applicant to autofill"
            value={activeProfile?.id ?? ''}
            disabled={profiles.length === 0 || filling}
            onChange={(e) => void handleApplicantDropdownChange(e.target.value)}
            className="min-w-0 flex-1 rounded-sm border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60"
          >
            {profiles.length === 0 ? (
              <option value="">No saved applicants</option>
            ) : (
              profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.fieldMap.passport_no ? ` — ${p.fieldMap.passport_no}` : ''}
                </option>
              ))
            )}
          </select>
        </div>

        {activeProfile && (
          <p className="mt-1.5 truncate text-[11px] text-slate-500">
            {[
              activeProfile.fieldMap.passport_no &&
                `Passport: ${activeProfile.fieldMap.passport_no}`,
              formatVisaLabel(activeProfile.fieldMap.visa_service_id),
              activeProfile.ivac?.webFileNumber,
            ]
              .filter(Boolean)
              .join(' • ')}
          </p>
        )}

        <div className="mt-2.5 flex items-center gap-1.5">
          <button
            type="button"
            disabled={!activeProfile || filling}
            onClick={handleAutofillClick}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-sm bg-blue-600 px-3 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-blue-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Zap className="h-3.5 w-3.5 fill-white text-white" />
            {filling ? 'Autofilling...' : 'Autofill Current Page'}
          </button>

          {activeProfile && (
            <>
              <button
                type="button"
                title="Edit selected applicant fields"
                onClick={() => void onOpenEditPage(activeProfile.id)}
                className="inline-flex items-center justify-center rounded-sm border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Edit3 className="h-3.5 w-3.5 text-blue-600" />
              </button>
              <button
                type="button"
                title="Remove selected applicant"
                aria-label="Remove selected applicant"
                onClick={() => void onDeleteProfile(activeProfile.id)}
                className="inline-flex items-center justify-center rounded-sm border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Autofill Feedback Banner */}
      {autofillResult && (
        <div
          className={`rounded-sm border p-2.5 text-xs ${
            autofillResult.errors.length > 0 && autofillResult.filledCount === 0
              ? 'border-rose-200 bg-rose-50 text-rose-900'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          <div className="flex items-start gap-2">
            {autofillResult.errors.length > 0 &&
            autofillResult.filledCount === 0 ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {STEP_LABELS[autofillResult.detectedStep]}
              </p>
              <p className="text-[11px] opacity-90">
                Filled <strong>{autofillResult.filledCount}</strong> fields
              </p>
              {autofillResult.errors.length > 0 && (
                <ul className="mt-1 list-disc pl-4 text-[11px] text-rose-700">
                  {autofillResult.errors.slice(0, 4).map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Toolbar: New / Import / Export */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => void handleNewProfile()}
          className="inline-flex items-center gap-1.5 rounded-sm bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
        >
          <Plus className="h-3.5 w-3.5" />
          New Profile
        </button>

        <div className="flex items-center gap-1.5">
          <input
            ref={jsonFileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => jsonFileInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-sm border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
          >
            <Upload className="h-3.5 w-3.5" />
            Import JSON
          </button>
          <button
            type="button"
            disabled={profiles.length === 0}
            onClick={() =>
              void triggerBundleDownload(
                profiles,
                `TS_Autofill_profiles_${new Date().toISOString().slice(0, 10)}.json`
              )
            }
            className="inline-flex items-center gap-1 rounded-sm border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Export All
          </button>
        </div>
      </div>

      {importFeedback && (
        <div
          className={`rounded-sm border px-3 py-2 text-xs ${
            importFeedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {importFeedback.text}
        </div>
      )}

      {/* Saved Applicants List */}
      <div className="flex items-center justify-between">
        <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
          Saved Applicants ({profiles.length})
        </h2>
      </div>

      {profiles.length === 0 ? (
        <div className="rounded-sm border border-dashed border-slate-300 bg-white p-5 text-center text-xs text-slate-500">
          No saved applicants yet.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {profiles.map((profile) => {
            const isActive = activeProfile?.id === profile.id;
            const fm = profile.fieldMap;
            const missionLabel =
              MISSION_LABELS[profile.lastMission || fm.mission_code] ??
              (profile.lastMission || fm.mission_code);
            return (
              <div
                key={profile.id}
                onClick={() => void onSelectActive(profile.id)}
                className={`group cursor-pointer rounded-sm border p-3 transition ${
                  isActive
                    ? 'border-blue-500 bg-blue-50/60 ring-1 ring-blue-500/20'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    {profile.photo ? (
                      <img
                        src={profile.photo}
                        alt={profile.name}
                        className="h-9 w-9 shrink-0 rounded-sm border border-slate-200 bg-slate-50 object-cover"
                      />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-slate-200 bg-slate-100 text-slate-400">
                        <User className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-sm ${
                            isActive ? 'bg-blue-600' : 'bg-slate-300'
                          }`}
                        />
                        <h3 className="truncate text-xs font-bold text-slate-900">
                          {profile.name}
                        </h3>
                        {isActive && (
                          <span className="rounded-sm bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                            Active
                          </span>
                        )}
                        {profile.photo && (
                          <span className="rounded-sm border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-emerald-700">
                            Photo
                          </span>
                        )}
                      </div>
                      <p className="mt-1 truncate text-[11px] text-slate-500">
                        {[
                          missionLabel,
                          fm.passport_no && `PPT: ${fm.passport_no}`,
                          profile.ivac?.webFileNumber &&
                            `Webfile: ${profile.ivac.webFileNumber}`,
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </p>
                    </div>
                  </div>
                </div>

                <div
                  className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-200/80 pt-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => void onOpenEditPage(profile.id)}
                    className="inline-flex items-center gap-1 rounded-sm border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-blue-700 hover:border-blue-400 hover:bg-blue-50"
                  >
                    <Edit3 className="h-3 w-3" />
                    Edit fields
                    <ExternalLink className="h-2.5 w-2.5 opacity-70" />
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      title="Duplicate profile"
                      onClick={() => void onDuplicateProfile(profile.id)}
                      className="rounded-sm p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Export TS Autofill JSON"
                      onClick={() =>
                        void triggerBundleDownload(
                          [profile],
                          `TS_Autofill_${profile.name
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, '_')}_${new Date()
                            .toISOString()
                            .slice(0, 10)}.json`
                        )
                      }
                      className="rounded-sm p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      title={`Remove ${profile.name}`}
                      onClick={() => void onDeleteProfile(profile.id)}
                      className="inline-flex items-center gap-1 rounded-sm border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <Trash2 className="h-3 w-3" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
