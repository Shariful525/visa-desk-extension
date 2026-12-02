import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  Layers,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  BgdIdEntry,
  createEmptyProfile,
  MISSION_LABELS,
  TempAppIdEntry,
  TSProfile,
  VISA_SERVICE_LABELS,
} from '../types/profile';
import {
  deleteProfile,
  exportTSAutofillBundle,
  getActiveProfileId,
  getBgdIds,
  getProfiles,
  getTempAppIds,
  saveProfile,
  setActiveProfileId,
} from '../utils/storage';
import {
  EDITOR_SECTIONS,
  EditorSectionId,
  ProfileEditor,
} from './components/ProfileEditor';

export const EditPage: React.FC = () => {
  const [profiles, setProfiles] = useState<TSProfile[]>([]);
  const [activeProfileId, setActiveIdState] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [bgdIds, setBgdIds] = useState<Record<string, BgdIdEntry>>({});
  const [tempAppIds, setTempAppIds] = useState<Record<string, TempAppIdEntry>>(
    {}
  );
  const [activeSection, setActiveSection] = useState<EditorSectionId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const [loadedProfiles, loadedActiveId, loadedBgd, loadedTemp] =
      await Promise.all([
        getProfiles(),
        getActiveProfileId(),
        getBgdIds(),
        getTempAppIds(),
      ]);

    setProfiles(loadedProfiles);
    setActiveIdState(loadedActiveId);
    setBgdIds(loadedBgd);
    setTempAppIds(loadedTemp);

    const urlId = new URLSearchParams(window.location.search).get('id');
    setSelectedId((prev) => {
      if (urlId === 'new') return prev;
      if (urlId && loadedProfiles.some((p) => p.id === urlId)) return urlId;
      if (prev && loadedProfiles.some((p) => p.id === prev)) return prev;
      if (loadedActiveId && loadedProfiles.some((p) => p.id === loadedActiveId)) {
        return loadedActiveId;
      }
      return loadedProfiles[0]?.id ?? null;
    });

    setLoading(false);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('id') === 'new') {
      const fresh = createEmptyProfile('New Applicant', 'manual');
      void saveProfile(fresh).then(async () => {
        await setActiveProfileId(fresh.id);
        window.history.replaceState(null, '', `?id=${encodeURIComponent(fresh.id)}`);
        setSelectedId(fresh.id);
        await loadData();
      });
    } else {
      void loadData();
    }

    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      const listener = () => {
        void loadData();
      };
      chrome.storage.onChanged.addListener(listener);
      return () => chrome.storage.onChanged.removeListener(listener);
    }
    return undefined;
  }, [loadData]);

  const selectedProfile =
    profiles.find((p) => p.id === selectedId) ?? profiles[0] ?? null;

  const handleSelectProfile = (id: string) => {
    setSelectedId(id);
    window.history.replaceState(null, '', `?id=${encodeURIComponent(id)}`);
  };

  const handleCreateNew = async () => {
    const fresh = createEmptyProfile('New Applicant', 'manual');
    const updated = await saveProfile(fresh);
    await setActiveProfileId(fresh.id);
    setProfiles(updated);
    setActiveIdState(fresh.id);
    handleSelectProfile(fresh.id);
  };

  const handleDeleteSelected = async () => {
    if (!selectedProfile) return;
    const removedName = selectedProfile.name;
    const remaining = await deleteProfile(selectedProfile.id);
    const nextActiveId = await getActiveProfileId();
    setProfiles(remaining);
    setActiveIdState(nextActiveId);
    const nextSelected =
      remaining.find((p) => p.id === nextActiveId)?.id ??
      remaining[0]?.id ??
      null;
    setSelectedId(nextSelected);
    if (nextSelected) {
      window.history.replaceState(
        null,
        '',
        `?id=${encodeURIComponent(nextSelected)}`
      );
    } else {
      window.history.replaceState(null, '', window.location.pathname);
    }
    setSavedToast(`Removed "${removedName}" from saved applicants.`);
    window.setTimeout(() => setSavedToast(null), 3500);
  };

  const handleSave = async (updatedProfile: TSProfile) => {
    const nextList = await saveProfile(updatedProfile);
    setProfiles(nextList);
    setSelectedId(updatedProfile.id);
    setSavedToast(`Saved "${updatedProfile.name}".`);
    window.setTimeout(() => setSavedToast(null), 3500);
  };

  const handleSetActive = async () => {
    if (!selectedProfile) return;
    await setActiveProfileId(selectedProfile.id);
    setActiveIdState(selectedProfile.id);
  };

  const handleExportProfile = async () => {
    if (!selectedProfile) return;
    const json = await exportTSAutofillBundle([selectedProfile]);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TS_Autofill_profiles_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-xs text-slate-500">
        Loading VisaDesk Field Editor...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Sticky Workspace Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-6 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-sm bg-blue-600 text-white shadow-xs">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold tracking-tight text-slate-900">
                VisaDesk v1.0.0 — Field Editor
              </h1>
              <p className="text-[11px] text-slate-500">Sections A–I &amp; IVAC</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {profiles.length > 0 && (
              <select
                aria-label="Select applicant profile"
                value={selectedProfile?.id ?? ''}
                onChange={(e) => handleSelectProfile(e.target.value)}
                className="rounded-sm border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.id === activeProfileId ? ' (Active)' : ''}
                  </option>
                ))}
              </select>
            )}

            {selectedProfile && selectedProfile.id !== activeProfileId && (
              <button
                type="button"
                onClick={() => void handleSetActive()}
                className="inline-flex items-center gap-1.5 rounded-sm border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Set Active
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleCreateNew()}
              className="inline-flex items-center gap-1.5 rounded-sm border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Plus className="h-3.5 w-3.5" />
              New Profile
            </button>

            {selectedProfile && (
              <>
                <button
                  type="button"
                  onClick={() => void handleExportProfile()}
                  className="inline-flex items-center gap-1.5 rounded-sm border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export TS JSON
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteSelected()}
                  className="inline-flex items-center gap-1.5 rounded-sm border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-6 py-6">
        {savedToast && (
          <div className="mb-4 flex items-center gap-2 rounded-sm border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{savedToast}</span>
          </div>
        )}

        {!selectedProfile ? (
          <div className="rounded-sm border border-dashed border-slate-300 bg-white p-12 text-center shadow-xs">
            <p className="text-sm font-semibold text-slate-800">
              No applicant profiles stored yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Create a new blank profile or upload a passport/PDF from the extension popup or side panel.
            </p>
            <button
              type="button"
              onClick={() => void handleCreateNew()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-sm bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Create First Profile
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr]">
            {/* Left Sidebar Navigation */}
            <aside className="space-y-3 lg:sticky lg:top-20 lg:self-start">
              {/* Field Search */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter 138 fields or IDs..."
                  className="w-full rounded-sm border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                />
              </div>

              {/* Profile Summary Card */}
              <div className="space-y-1.5 rounded-sm border border-slate-200 bg-white p-3 text-[11px] shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {selectedProfile.photo && (
                      <img
                        src={selectedProfile.photo}
                        alt={selectedProfile.name}
                        className="h-8 w-8 shrink-0 rounded-sm border border-slate-200 object-cover"
                      />
                    )}
                    <span className="truncate font-bold text-slate-900">
                      {selectedProfile.name}
                    </span>
                  </div>
                  <span className="shrink-0 rounded-sm bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-blue-700">
                    {selectedProfile.source}
                  </span>
                </div>
                <p className="truncate text-slate-600">
                  Mission:{' '}
                  {MISSION_LABELS[selectedProfile.lastMission] ??
                    (selectedProfile.lastMission || 'Not set')}
                </p>
                <p className="truncate text-slate-600">
                  Service:{' '}
                  {VISA_SERVICE_LABELS[selectedProfile.fieldMap.visa_service_id] ??
                    (selectedProfile.fieldMap.visa_service_id || 'Not set')}
                </p>
                {selectedProfile.fieldMap.passport_no && (
                  <p className="truncate text-slate-600">
                    Passport: {selectedProfile.fieldMap.passport_no}
                  </p>
                )}
                {bgdIds[selectedProfile.id]?.id && (
                  <p className="truncate text-emerald-700">
                    Web File: {bgdIds[selectedProfile.id].id}
                  </p>
                )}
                {tempAppIds[selectedProfile.id]?.id && (
                  <p className="truncate text-blue-700">
                    Temp ID: {tempAppIds[selectedProfile.id].id}
                  </p>
                )}
              </div>

              {/* Sections List */}
              <nav className="space-y-0.5 rounded-sm border border-slate-200 bg-white p-1.5 shadow-xs">
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveSection('all');
                  }}
                  className={`flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-left text-xs font-semibold transition ${
                    activeSection === 'all' && !searchQuery
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5 shrink-0" />
                  All Sections (A–I)
                </button>
                {EDITOR_SECTIONS.map(({ id, label, icon: Icon }) => {
                  const active = activeSection === id && !searchQuery;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setActiveSection(id);
                      }}
                      className={`flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-left text-xs font-medium transition ${
                        active
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </nav>
            </aside>

            {/* Full-page Fields Form */}
            <main>
              <ProfileEditor
                key={selectedProfile.id}
                initialProfile={selectedProfile}
                onSave={handleSave}
                layout="fullpage"
                activeSection={activeSection}
                onChangeSection={setActiveSection}
                searchQuery={searchQuery}
              />
            </main>
          </div>
        )}
      </div>
    </div>
  );
};
