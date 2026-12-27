import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Edit3,
  FileText,
  Image as ImageIcon,
  Loader2,
  Trash2,
  Zap,
} from 'lucide-react';
import { PASSPORT_AI_ENABLED } from '../../utils/buildFlags';
import { STEP_LABELS } from '../../content/selectors';
import {
  AutofillResult,
  createEmptyProfile,
  MISSION_LABELS,
  TSProfile,
  VISA_SERVICE_LABELS,
} from '../../types/profile';
import {
  extractProfileFromMedia,
  UploadDocumentKind,
} from '../../utils/geminiExtractor';
import { DEFAULT_GEMINI_MODEL, mergeProfileUpdates } from '../../utils/storage';

interface AiExtractorTabProps {
  mode: 'popup' | 'sidepanel';
  apiKey: string;
  activeProfile: TSProfile | null;
  onOpenSidePanel: (tabKey?: 'profiles' | 'extractor') => Promise<void>;
  onAutoSaveExtracted: (profile: TSProfile) => Promise<void>;
  onAutofill: () => Promise<AutofillResult>;
  onDeleteProfile: (id: string) => Promise<void>;
  onSaveAndEdit: (profile: TSProfile) => Promise<void>;
}

export const AiExtractorTab: React.FC<AiExtractorTabProps> = ({
  mode,
  apiKey,
  activeProfile,
  onOpenSidePanel,
  onAutoSaveExtracted,
  onAutofill,
  onDeleteProfile,
  onSaveAndEdit,
}) => {
  const bgdInputRef = useRef<HTMLInputElement | null>(null);
  const passportInputRef = useRef<HTMLInputElement | null>(null);

  const [bgdDragOver, setBgdDragOver] = useState(false);
  const [passportDragOver, setPassportDragOver] = useState(false);
  const [updateSelected, setUpdateSelected] = useState(false);
  const [loadingKind, setLoadingKind] = useState<'webfile' | 'passport' | null>(
    null
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filling, setFilling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extracted, setExtracted] = useState<TSProfile | null>(null);
  const [autofillResult, setAutofillResult] = useState<AutofillResult | null>(
    null
  );

  const handleFile = async (
    file: File,
    kind: Extract<UploadDocumentKind, 'webfile' | 'passport'>
  ) => {
    setSelectedFile(file);
    setError(null);
    setExtracted(null);
    setAutofillResult(null);
    setLoadingKind(kind);

    try {
      const partial = await extractProfileFromMedia(
        file,
        apiKey,
        DEFAULT_GEMINI_MODEL,
        kind
      );

      let savedProfile: TSProfile;
      if (activeProfile && updateSelected) {
        savedProfile = mergeProfileUpdates(activeProfile, partial).merged;
      } else {
        const base = createEmptyProfile(
          partial.name || file.name.replace(/\.[^.]+$/, ''),
          partial.source || (kind === 'passport' ? 'passport' : 'pdf')
        );
        savedProfile = mergeProfileUpdates(base, partial).merged;
      }

      await onAutoSaveExtracted(savedProfile);
      setExtracted(savedProfile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Extraction failed.');
    } finally {
      setLoadingKind(null);
    }
  };

  const handleZoneClick = (kind: 'webfile' | 'passport') => {
    if (loadingKind) return;
    if (
      mode === 'popup' &&
      typeof chrome !== 'undefined' &&
      Boolean(chrome.sidePanel?.open)
    ) {
      void onOpenSidePanel('extractor');
      return;
    }
    if (kind === 'webfile') {
      bgdInputRef.current?.click();
    } else {
      passportInputRef.current?.click();
    }
  };

  const handleAutofillClick = async () => {
    setFilling(true);
    setAutofillResult(null);
    try {
      const res = await onAutofill();
      setAutofillResult(res);
    } finally {
      setFilling(false);
    }
  };

  const handleRemoveExtracted = async () => {
    if (!extracted) return;
    const id = extracted.id;
    await onDeleteProfile(id);
    setExtracted(null);
    setAutofillResult(null);
  };

  return (
    <div className="flex flex-col gap-3">
      {activeProfile && (
        <div className="flex items-center justify-end">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-600 select-none">
            <input
              type="checkbox"
              checked={updateSelected}
              onChange={(e) => setUpdateSelected(e.target.checked)}
              className="h-3.5 w-3.5 rounded-sm border-slate-300 bg-white accent-blue-600"
            />
            Update active ({activeProfile.name})
          </label>
        </div>
      )}

      {/* Separated BGD Webfile & Passport Uploads */}
      <div className={PASSPORT_AI_ENABLED ? 'grid grid-cols-2 gap-2.5' : 'grid gap-2'}>
        {/* BGD Webfile PDF Upload */}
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
            if (file) void handleFile(file, 'webfile');
          }}
          onClick={() => handleZoneClick('webfile')}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-sm border-2 border-dashed px-3 py-5 text-center transition ${
            bgdDragOver
              ? 'border-blue-500 bg-blue-50'
              : 'border-slate-300 bg-white hover:border-blue-400 hover:bg-blue-50/40'
          }`}
        >
          <input
            ref={bgdInputRef}
            data-upload-kind="bgd"
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file, 'webfile');
              e.target.value = '';
            }}
          />
          {loadingKind === 'webfile' ? (
            <>
              <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
              <p className="mt-2 text-xs font-semibold text-slate-900">
                Extracting BGD...
              </p>
            </>
          ) : (
            <>
              <div className="flex h-8 w-8 items-center justify-center rounded-sm border border-blue-200 bg-blue-50 text-blue-600">
                <FileText className="h-4 w-4" />
              </div>
              <p className="mt-2 text-xs font-semibold text-slate-900">
                BGD Upload
              </p>
              <span className="mt-0.5 text-[10px] font-medium text-slate-500">
                Webfile PDF (.pdf)
              </span>
            </>
          )}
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
            if (file) void handleFile(file, 'passport');
          }}
          onClick={() => handleZoneClick('passport')}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-sm border-2 border-dashed px-3 py-5 text-center transition ${
            passportDragOver
              ? 'border-blue-500 bg-blue-50'
              : 'border-slate-300 bg-white hover:border-blue-400 hover:bg-blue-50/40'
          }`}
        >
          <input
            ref={passportInputRef}
            data-upload-kind="passport"
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file, 'passport');
              e.target.value = '';
            }}
          />
          {loadingKind === 'passport' ? (
            <>
              <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
              <p className="mt-2 text-xs font-semibold text-slate-900">
                Extracting Passport...
              </p>
            </>
          ) : (
            <>
              <div className="flex h-8 w-8 items-center justify-center rounded-sm border border-slate-200 bg-slate-50 text-slate-700">
                <BookOpen className="h-4 w-4" />
              </div>
              <p className="mt-2 text-xs font-semibold text-slate-900">
                Passport Upload
              </p>
              <span className="mt-0.5 text-[10px] font-medium text-slate-500">
                Photo or PDF
              </span>
            </>
          )}
        </div>
        )}
      </div>

      {selectedFile && !loadingKind && (
        <div className="flex items-center gap-2 rounded-sm border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 shadow-xs">
          <FileText className="h-3.5 w-3.5 text-blue-600" />
          <span className="truncate font-medium">{selectedFile.name}</span>
          <span className="ml-auto text-[11px] text-slate-500">
            {(selectedFile.size / 1024).toFixed(1)} KB
          </span>
        </div>
      )}

      {error && (
        <div className="rounded-sm border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800">
          {error}
        </div>
      )}

      {extracted && (
        <div className="rounded-sm border border-emerald-200 bg-white p-3.5 shadow-xs">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              {extracted.photo ? (
                <img
                  src={extracted.photo}
                  alt={extracted.name}
                  className="h-11 w-11 shrink-0 rounded-sm border border-slate-200 bg-slate-50 object-cover"
                />
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm border border-slate-200 bg-slate-100 text-slate-400">
                  <ImageIcon className="h-4 w-4" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-emerald-700">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <h3 className="truncate text-xs font-bold">{extracted.name}</h3>
                </div>
                <span className="mt-0.5 inline-block rounded-sm border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                  Saved{extracted.photo ? ' + Photo ✓' : ' ✓'}
                </span>
              </div>
            </div>
          </div>

          <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-sm border border-slate-200 bg-slate-50 p-2.5 text-[11px]">
            <div>
              <dt className="text-slate-500">Passport No.</dt>
              <dd className="font-medium text-slate-900">
                {extracted.fieldMap.passport_no || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Date of Birth</dt>
              <dd className="font-medium text-slate-900">
                {extracted.fieldMap.dob || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Father</dt>
              <dd className="truncate font-medium text-slate-900">
                {extracted.fieldMap.fthrname || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Mother</dt>
              <dd className="truncate font-medium text-slate-900">
                {extracted.fieldMap.mother_name || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Mission</dt>
              <dd className="truncate font-medium text-slate-900">
                {MISSION_LABELS[extracted.lastMission] ??
                  (extracted.lastMission || '—')}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Visa Type</dt>
              <dd className="truncate font-medium text-slate-900">
                {VISA_SERVICE_LABELS[extracted.fieldMap.visa_service_id] ??
                  (extracted.fieldMap.visa_service_id || '—')}
              </dd>
            </div>
          </dl>

          <div className="mt-3 flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={filling}
              onClick={() => void handleAutofillClick()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-sm bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Zap className="h-3.5 w-3.5 fill-white text-white" />
              {filling ? 'Autofilling...' : 'Autofill Current Page'}
            </button>
            <button
              type="button"
              onClick={() => void onSaveAndEdit(extracted)}
              className="inline-flex items-center gap-1 rounded-sm border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Edit3 className="h-3.5 w-3.5 text-blue-600" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => void handleRemoveExtracted()}
              title="Remove applicant from list"
              className="inline-flex items-center gap-1 rounded-sm border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove
            </button>
          </div>

          {autofillResult && (
            <div
              className={`mt-2.5 flex items-start gap-2 rounded-sm border p-2 text-[11px] ${
                autofillResult.errors.length > 0 &&
                autofillResult.filledCount === 0
                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              {autofillResult.errors.length > 0 &&
              autofillResult.filledCount === 0 ? (
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              )}
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {STEP_LABELS[autofillResult.detectedStep]}
                </p>
                <p>
                  Filled <strong>{autofillResult.filledCount}</strong> fields
                  {autofillResult.errors[0]
                    ? ` • ${autofillResult.errors[0]}`
                    : ''}
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
