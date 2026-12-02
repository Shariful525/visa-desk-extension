import React, { useCallback, useEffect, useState } from 'react';
import {
  Crosshair,
  FileText,
  PanelRightOpen,
  Settings,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  AutofillResult,
  CustomSelectorsMap,
  ExtensionMessage,
  InspectorPickedElement,
  PROFILE_FIELD_CATALOG,
  TSProfile,
  VisaFormStep,
} from '../types/profile';
import {
  clearCustomSelectors,
  consumePendingUiTab,
  deleteProfile,
  duplicateProfile,
  getActiveProfileId,
  getCustomSelectors,
  getGeminiApiKey,
  getInspectorTargetField,
  getProfileById,
  getProfiles,
  mergeBgdAndTempIds,
  ParsedImportPayload,
  removeCustomSelector,
  saveCustomSelector,
  saveProfile,
  setActiveProfileId,
  setInspectorTargetFieldStorage,
  setPendingUiTab,
  upsertProfiles,
} from '../utils/storage';
import { AiExtractorTab } from './components/AiExtractorTab';
import { ProfilesTab } from './components/ProfilesTab';
import { SelectorMapperTab } from './components/SelectorMapperTab';
import { SettingsTab } from './components/SettingsTab';

type TabKey = 'profiles' | 'extractor' | 'mapper' | 'settings';

export interface AppProps {
  mode: 'popup' | 'sidepanel';
}

export const App: React.FC<AppProps> = ({ mode }) => {
  const [activeTab, setActiveTab] = useState<TabKey>('profiles');
  const [profiles, setProfiles] = useState<TSProfile[]>([]);
  const [activeProfileId, setActiveIdState] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [customSelectors, setCustomSelectors] = useState<CustomSelectorsMap>({});
  const [targetFieldKey, setTargetFieldKey] = useState<string>('mission_code');
  const [inspectorEnabled, setInspectorEnabled] = useState(false);
  const [inspectorError, setInspectorError] = useState<string | null>(null);
  const [lastPicked, setLastPicked] = useState<InspectorPickedElement | null>(
    null
  );
  const [editingProfile, setEditingProfile] = useState<TSProfile | null>(null);
  const [cachedTabId, setCachedTabId] = useState<number | undefined>(undefined);
  const [cachedWindowId, setCachedWindowId] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    const [
      loadedProfiles,
      loadedActiveId,
      loadedKey,
      loadedSelectors,
      loadedTargetField,
    ] = await Promise.all([
      getProfiles(),
      getActiveProfileId(),
      getGeminiApiKey(),
      getCustomSelectors(),
      getInspectorTargetField(),
    ]);
    setProfiles(loadedProfiles);
    setActiveIdState(loadedActiveId);
    setApiKey(loadedKey);
    setCustomSelectors(loadedSelectors);
    setTargetFieldKey(loadedTargetField);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
    if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
      void chrome.tabs
        .query({ active: true, currentWindow: true })
        .then(([tab]) => {
          if (tab?.id !== undefined) setCachedTabId(tab.id);
          if (tab?.windowId !== undefined) setCachedWindowId(tab.windowId);
        })
        .catch(() => {
          // Ignore in non-extension contexts
        });
    }
    if (mode === 'sidepanel') {
      void consumePendingUiTab().then((pending) => {
        if (
          pending === 'profiles' ||
          pending === 'extractor' ||
          pending === 'mapper' ||
          pending === 'settings'
        ) {
          setActiveTab(pending);
        }
      });
    }

    const storageListener = () => {
      void loadAll();
    };
    window.addEventListener('storage', storageListener);

    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener(storageListener);
      return () => {
        window.removeEventListener('storage', storageListener);
        chrome.storage.onChanged.removeListener(storageListener);
      };
    }
    return () => {
      window.removeEventListener('storage', storageListener);
    };
  }, [loadAll, mode]);

  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) {
      return undefined;
    }

    const msgListener = (message: ExtensionMessage) => {
      if (message.type === 'INSPECTOR_ELEMENT_PICKED' && message.picked) {
        setLastPicked(message.picked);
        void loadAll();
      } else if (message.type === 'INSPECTOR_MODE_CHANGED') {
        setInspectorEnabled(Boolean(message.enabled));
      }
    };

    chrome.runtime.onMessage.addListener(msgListener);
    return () => chrome.runtime.onMessage.removeListener(msgListener);
  }, [loadAll]);

  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
    chrome.runtime
      .sendMessage<ExtensionMessage, { enabled?: boolean; ok?: boolean }>({
        type: 'GET_INSPECTOR_STATE',
      })
      .then((res) => {
        if (res && typeof res.enabled === 'boolean') {
          setInspectorEnabled(res.enabled);
        }
      })
      .catch(() => {
        // Active tab might not be a supported visa page
      });
  }, []);

  const handleSelectActive = async (id: string) => {
    await setActiveProfileId(id);
    setActiveIdState(id);
  };

  const handleSaveProfile = async (profile: TSProfile) => {
    const updated = await saveProfile(profile);
    setProfiles(updated);
    const activeId = await getActiveProfileId();
    setActiveIdState(activeId);
  };

  const handleAutoSaveExtracted = async (profile: TSProfile) => {
    const updated = await saveProfile(profile);
    await setActiveProfileId(profile.id);
    setProfiles(updated);
    setActiveIdState(profile.id);
  };

  const handleImportBundle = async (payload: ParsedImportPayload) => {
    const merged = await upsertProfiles(payload.profiles);
    await mergeBgdAndTempIds(payload.bgdIds, payload.tempAppIds);
    setProfiles(merged);
    const activeId = await getActiveProfileId();
    setActiveIdState(activeId);
  };

  const handleDuplicateProfile = async (id: string) => {
    await duplicateProfile(id);
    await loadAll();
  };

  const handleDeleteProfile = async (id: string) => {
    const remaining = await deleteProfile(id);
    setProfiles(remaining);
    const activeId = await getActiveProfileId();
    setActiveIdState(activeId);
  };

  const handleOpenEditPage = async (profileId: string) => {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      try {
        const res = await chrome.runtime.sendMessage<
          ExtensionMessage,
          { ok?: boolean }
        >({
          type: 'OPEN_EDIT_PAGE',
          profileId,
        });
        if (res?.ok) {
          if (mode === 'popup') {
            window.close();
          }
          return;
        }
      } catch {
        // fallback below
      }
    }

    if (typeof chrome !== 'undefined' && chrome.tabs?.create && chrome.runtime?.getURL) {
      await chrome.tabs.create({
        url: chrome.runtime.getURL(`edit.html?id=${encodeURIComponent(profileId)}`),
      });
      if (mode === 'popup') {
        window.close();
      }
      return;
    }

    // Non-extension local dev fallback
    const found = profiles.find((p) => p.id === profileId);
    if (found) {
      setEditingProfile(found);
      setActiveTab('profiles');
    }
  };

  const handleAutofill = async (
    stepOverride?: VisaFormStep,
    explicitProfile?: TSProfile
  ): Promise<AutofillResult> => {
    const activeProfile =
      explicitProfile ??
      profiles.find((p) => p.id === activeProfileId) ??
      profiles[0];

    if (!activeProfile) {
      return {
        success: false,
        detectedStep: 'unknown',
        filledCount: 0,
        skippedCount: 0,
        errors: ['No active applicant profile selected.'],
        details: [],
      };
    }

    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      return {
        success: false,
        detectedStep: 'unknown',
        filledCount: 0,
        skippedCount: 0,
        errors: [
          'Chrome Extension runtime unavailable. Load dist/ in chrome://extensions/.',
        ],
        details: [],
      };
    }

    try {
      const response = await chrome.runtime.sendMessage<
        ExtensionMessage,
        AutofillResult
      >({
        type: 'AUTOFILL_ACTIVE_TAB',
        profile: activeProfile,
        stepOverride,
      });

      return (
        response ?? {
          success: false,
          detectedStep: 'unknown',
          filledCount: 0,
          skippedCount: 0,
          errors: ['No response from active tab content script.'],
          details: [],
        }
      );
    } catch (err) {
      return {
        success: false,
        detectedStep: 'unknown',
        filledCount: 0,
        skippedCount: 0,
        errors: [err instanceof Error ? err.message : String(err)],
        details: [],
      };
    }
  };

  const handleSelectAndFill = async (
    id: string,
    stepOverride?: VisaFormStep
  ): Promise<AutofillResult | null> => {
    await handleSelectActive(id);
    const selected =
      profiles.find((p) => p.id === id) ?? (await getProfileById(id));
    if (!selected) return null;

    if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
      try {
        const [tab] = await chrome.tabs.query({
          active: true,
          currentWindow: true,
        });
        const url = (tab?.url ?? '').toLowerCase();
        const isPortalTab =
          url.includes('indianvisa-bangladesh.nic.in') ||
          url.includes('indianvisaonline.gov.in') ||
          url.includes('ivacbd.com');
        if (isPortalTab) {
          return await handleAutofill(stepOverride, selected);
        }
      } catch {
        // Ignore tab query errors on unsupported contexts
      }
    }
    return null;
  };

  const handleToggleInspector = async (enabled: boolean) => {
    setInspectorError(null);
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      setInspectorError('Chrome Extension runtime unavailable.');
      return;
    }

    try {
      const res = await chrome.runtime.sendMessage<
        ExtensionMessage,
        { enabled?: boolean; ok?: boolean; error?: string }
      >({
        type: 'SET_INSPECTOR_MODE',
        enabled,
        targetFieldKey,
      });

      if (res && res.ok === false) {
        setInspectorError(
          res.error ||
            'Open indianvisa-bangladesh.nic.in, indianvisaonline.gov.in, or payment.ivacbd.com and reload the tab.'
        );
        setInspectorEnabled(false);
        return;
      }

      setInspectorEnabled(Boolean(res?.enabled ?? enabled));
    } catch (err) {
      setInspectorError(
        err instanceof Error
          ? err.message
          : 'Could not toggle Record Selectors Mode on this tab.'
      );
      setInspectorEnabled(false);
    }
  };

  const handleChangeTargetField = async (fieldKey: string) => {
    setTargetFieldKey(fieldKey);
    await setInspectorTargetFieldStorage(fieldKey);

    if (
      inspectorEnabled &&
      typeof chrome !== 'undefined' &&
      chrome.runtime?.sendMessage
    ) {
      try {
        await chrome.runtime.sendMessage<ExtensionMessage>({
          type: 'SET_INSPECTOR_MODE',
          enabled: true,
          targetFieldKey: fieldKey,
        });
      } catch {
        // ignore if tab changed
      }
    }
  };

  const handleSaveCustomMapping = async (
    fieldKey: string,
    selector: string
  ) => {
    const label =
      PROFILE_FIELD_CATALOG.find((f) => f.key === fieldKey)?.label ?? fieldKey;
    const next = await saveCustomSelector({
      fieldKey,
      selector,
      label,
      updatedAt: new Date().toISOString(),
    });
    setCustomSelectors(next);
  };

  const handleDeleteCustomMapping = async (fieldKey: string) => {
    const next = await removeCustomSelector(fieldKey);
    setCustomSelectors(next);
  };

  const handleClearCustomMappings = async () => {
    await clearCustomSelectors();
    setCustomSelectors({});
  };

  const handleHighlightSelector = async (selector: string): Promise<boolean> => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      return false;
    }
    try {
      const res = await chrome.runtime.sendMessage<
        ExtensionMessage,
        { found?: boolean }
      >({
        type: 'HIGHLIGHT_SELECTOR',
        selector,
      });
      return Boolean(res?.found);
    } catch {
      return false;
    }
  };

  const handleOpenSidePanel = async (targetTab?: TabKey) => {
    const pendingTask = setPendingUiTab(targetTab ?? activeTab);
    if (typeof chrome === 'undefined') {
      await pendingTask;
      return;
    }

    if (chrome.sidePanel?.open) {
      try {
        if (cachedTabId !== undefined) {
          const openPromise = chrome.sidePanel.open({ tabId: cachedTabId });
          await Promise.all([pendingTask, openPromise]);
          window.close();
          return;
        }
        if (cachedWindowId !== undefined) {
          const openPromise = chrome.sidePanel.open({
            windowId: cachedWindowId,
          });
          await Promise.all([pendingTask, openPromise]);
          window.close();
          return;
        }
      } catch {
        // Fallback below if cached tab/window changed
      }
    }

    await pendingTask;
    if (chrome.tabs?.query) {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id && chrome.sidePanel?.open) {
        await chrome.sidePanel.open({ tabId: tab.id });
        window.close();
        return;
      }
    }
    if (chrome.runtime?.sendMessage) {
      await chrome.runtime.sendMessage<ExtensionMessage>({
        type: 'OPEN_SIDE_PANEL',
      });
      window.close();
    }
  };

  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) ?? profiles[0] ?? null;

  const tabs: Array<{
    key: TabKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number | string;
  }> = [
    {
      key: 'profiles',
      label: 'Profiles',
      icon: Users,
      badge: profiles.length || undefined,
    },
    { key: 'extractor', label: 'Upload', icon: Sparkles },
    {
      key: 'mapper',
      label: 'Mapper',
      icon: Crosshair,
      badge: inspectorEnabled
        ? 'LIVE'
        : Object.keys(customSelectors).length || undefined,
    },
    { key: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div
      className={`flex min-h-screen flex-col bg-slate-50 text-slate-900 ${
        mode === 'popup' ? 'w-[430px]' : 'w-full'
      }`}
    >
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 px-3.5 py-2.5 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-sm bg-blue-600 text-white shadow-xs">
              <FileText className="h-4 w-4" />
            </div>
            <h1 className="text-xs font-extrabold tracking-tight text-slate-900">
              VisaDesk{' '}
              <span className="font-mono text-[10px] font-semibold text-blue-600">
                v1.0.0
              </span>
            </h1>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                void handleToggleInspector(!inspectorEnabled);
                if (!inspectorEnabled) setActiveTab('mapper');
              }}
              title="Toggle Record Selectors Mode"
              className={`inline-flex items-center gap-1 rounded-sm border px-2 py-1 text-[11px] font-semibold transition ${
                inspectorEnabled
                  ? 'border-blue-500 bg-blue-50 text-blue-700'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5 text-blue-600" />
              {inspectorEnabled ? 'Recording' : 'Record'}
            </button>

            {mode === 'popup' && (
              <button
                type="button"
                onClick={() => void handleOpenSidePanel(activeTab)}
                title="Open in Side Panel"
                className="inline-flex items-center gap-1 rounded-sm border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
              >
                <PanelRightOpen className="h-3.5 w-3.5 text-blue-600" />
                Side Panel
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="mt-2.5 grid grid-cols-4 gap-1 rounded-sm border border-slate-200 bg-slate-100 p-1">
          {tabs.map(({ key, label, icon: Icon, badge }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`inline-flex items-center justify-center gap-1 rounded-sm px-1.5 py-1.5 text-[11px] font-semibold transition ${
                  active
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{label}</span>
                {badge !== undefined && (
                  <span
                    className={`rounded-sm px-1 py-0 text-[9px] font-bold ${
                      active
                        ? 'bg-white/20 text-white'
                        : badge === 'LIVE'
                        ? 'bg-blue-100 text-blue-700'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-3.5">
        {loading ? (
          <div className="py-12 text-center text-xs text-slate-500">
            Loading profiles...
          </div>
        ) : activeTab === 'profiles' ? (
          <ProfilesTab
            mode={mode}
            profiles={profiles}
            activeProfileId={activeProfileId}
            apiKey={apiKey}
            onSelectActive={handleSelectActive}
            onSelectAndFill={handleSelectAndFill}
            onSaveProfile={handleSaveProfile}
            onImportBundle={handleImportBundle}
            onDuplicateProfile={handleDuplicateProfile}
            onDeleteProfile={handleDeleteProfile}
            onAutofill={(step) => handleAutofill(step)}
            onOpenEditPage={handleOpenEditPage}
            onOpenSidePanel={(tabKey) => handleOpenSidePanel(tabKey)}
            editingProfile={editingProfile}
            setEditingProfile={setEditingProfile}
          />
        ) : activeTab === 'extractor' ? (
          <AiExtractorTab
            mode={mode}
            apiKey={apiKey}
            activeProfile={activeProfile}
            onOpenSidePanel={(tabKey) => handleOpenSidePanel(tabKey)}
            onAutoSaveExtracted={handleAutoSaveExtracted}
            onAutofill={() => handleAutofill()}
            onDeleteProfile={handleDeleteProfile}
            onSaveAndEdit={async (profile) => {
              await handleAutoSaveExtracted(profile);
              await handleOpenEditPage(profile.id);
            }}
          />
        ) : activeTab === 'mapper' ? (
          <SelectorMapperTab
            inspectorEnabled={inspectorEnabled}
            targetFieldKey={targetFieldKey}
            customSelectors={customSelectors}
            lastPicked={lastPicked}
            inspectorError={inspectorError}
            onToggleInspector={handleToggleInspector}
            onChangeTargetField={handleChangeTargetField}
            onSaveMapping={handleSaveCustomMapping}
            onDeleteMapping={handleDeleteCustomMapping}
            onClearAllMappings={handleClearCustomMappings}
            onHighlightSelector={handleHighlightSelector}
          />
        ) : (
          <SettingsTab hasEnvApiKey={Boolean(apiKey.trim())} />
        )}
      </main>
    </div>
  );
};
