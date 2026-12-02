import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Crosshair,
  Eye,
  Plus,
  Radio,
  Trash2,
} from 'lucide-react';
import {
  CustomSelectorsMap,
  InspectorPickedElement,
  PROFILE_FIELD_CATALOG,
} from '../../types/profile';

interface SelectorMapperTabProps {
  inspectorEnabled: boolean;
  targetFieldKey: string;
  customSelectors: CustomSelectorsMap;
  lastPicked: InspectorPickedElement | null;
  inspectorError: string | null;
  onToggleInspector: (enabled: boolean) => Promise<void>;
  onChangeTargetField: (fieldKey: string) => Promise<void>;
  onSaveMapping: (fieldKey: string, selector: string) => Promise<void>;
  onDeleteMapping: (fieldKey: string) => Promise<void>;
  onClearAllMappings: () => Promise<void>;
  onHighlightSelector: (selector: string) => Promise<boolean>;
}

export const SelectorMapperTab: React.FC<SelectorMapperTabProps> = ({
  inspectorEnabled,
  targetFieldKey,
  customSelectors,
  lastPicked,
  inspectorError,
  onToggleInspector,
  onChangeTargetField,
  onSaveMapping,
  onDeleteMapping,
  onClearAllMappings,
  onHighlightSelector,
}) => {
  const [manualSelector, setManualSelector] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [highlightStatus, setHighlightStatus] = useState<string | null>(null);

  const groupedFields = useMemo(() => {
    const groups = new Map<string, typeof PROFILE_FIELD_CATALOG>();
    for (const item of PROFILE_FIELD_CATALOG) {
      const list = groups.get(item.group) ?? [];
      list.push(item);
      groups.set(item.group, list);
    }
    return Array.from(groups.entries());
  }, []);

  const mappingEntries = useMemo(
    () =>
      Object.values(customSelectors).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      ),
    [customSelectors]
  );

  const handleCopy = async (text: string, tag: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(tag);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleTestHighlight = async (selector: string) => {
    const found = await onHighlightSelector(selector);
    setHighlightStatus(
      found
        ? `Highlighted "${selector}" on page`
        : `Element "${selector}" is not visible on the current page`
    );
    window.setTimeout(() => setHighlightStatus(null), 2500);
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualSelector.trim();
    if (!trimmed || !targetFieldKey) return;
    await onSaveMapping(targetFieldKey, trimmed);
    setManualSelector('');
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Record Selectors Mode Hero Toggle */}
      <div
        className={`rounded-sm border p-3.5 transition ${
          inspectorEnabled
            ? 'border-blue-400 bg-blue-50/70 shadow-xs'
            : 'border-slate-200 bg-white shadow-xs'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Crosshair
                className={`h-4 w-4 ${
                  inspectorEnabled ? 'text-blue-600' : 'text-slate-500'
                }`}
              />
              <h2 className="text-xs font-bold text-slate-900">
                Record Selectors Mode
              </h2>
              {inspectorEnabled && (
                <span className="inline-flex items-center gap-1 rounded-sm border border-blue-200 bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                  <Radio className="h-2.5 w-2.5 animate-pulse" />
                  Live
                </span>
              )}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Click any input on the page to capture its selector.
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={inspectorEnabled}
            onClick={() => void onToggleInspector(!inspectorEnabled)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-sm border transition ${
              inspectorEnabled
                ? 'border-blue-600 bg-blue-600'
                : 'border-slate-300 bg-slate-200'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-sm bg-white shadow-xs transition ${
                inspectorEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Target Profile Field Picker */}
        <div className="mt-3">
          <label className="mb-1 block text-[11px] font-medium text-slate-700">
            Map Clicked Input To Profile Field
          </label>
          <select
            value={targetFieldKey}
            onChange={(e) => void onChangeTargetField(e.target.value)}
            className="w-full rounded-sm border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            {groupedFields.map(([group, fields]) => (
              <optgroup key={group} label={group}>
                {fields.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label} ({f.key})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        {inspectorError && (
          <div className="mt-2.5 flex items-start gap-2 rounded-sm border border-rose-200 bg-rose-50 p-2 text-[11px] text-rose-800">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
            <span>{inspectorError}</span>
          </div>
        )}
      </div>

      {/* Last Captured Element */}
      {lastPicked && (
        <div className="space-y-2 rounded-sm border border-emerald-200 bg-white p-3 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-emerald-700">
              Last Captured Element
            </span>
            <span className="rounded-sm bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
              &lt;{lastPicked.tagName}&gt; {lastPicked.inputType}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-sm border border-slate-200 bg-slate-50 px-2.5 py-1.5">
            <code className="truncate font-mono text-xs text-blue-700">
              {lastPicked.selector}
            </code>
            <button
              type="button"
              onClick={() => void handleCopy(lastPicked.selector, 'last')}
              className="inline-flex shrink-0 items-center gap-1 rounded-sm px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-200"
            >
              {copiedId === 'last' ? (
                <>
                  <Check className="h-3 w-3 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  Copy
                </>
              )}
            </button>
          </div>

          <p className="truncate text-[11px] text-slate-500">
            Label guess:{' '}
            <span className="text-slate-800">{lastPicked.labelGuess}</span>
          </p>

          <button
            type="button"
            onClick={() =>
              void onSaveMapping(targetFieldKey, lastPicked.selector)
            }
            className="w-full rounded-sm border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
          >
            Assign to &ldquo;
            {PROFILE_FIELD_CATALOG.find((f) => f.key === targetFieldKey)
              ?.label ?? targetFieldKey}
            &rdquo;
          </button>
        </div>
      )}

      {/* Manual Selector Override Entry */}
      <form
        onSubmit={handleManualAdd}
        className="rounded-sm border border-slate-200 bg-white p-3 shadow-xs"
      >
        <label className="mb-1.5 block text-[11px] font-semibold text-slate-700">
          Or Paste Selector Manually for Selected Field
        </label>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={manualSelector}
            onChange={(e) => setManualSelector(e.target.value)}
            placeholder='#mission_code or [name="old_visa_flag"]'
            className="min-w-0 flex-1 rounded-sm border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!manualSelector.trim()}
            className="inline-flex items-center gap-1 rounded-sm bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            Save
          </button>
        </div>
      </form>

      {highlightStatus && (
        <div className="rounded-sm border border-blue-200 bg-blue-50 px-3 py-1.5 text-[11px] text-blue-800">
          {highlightStatus}
        </div>
      )}

      {/* Saved Custom Mappings */}
      <div className="rounded-sm border border-slate-200 bg-white p-3 shadow-xs">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
          <h3 className="text-xs font-bold text-slate-900">
            Saved Selector Overrides ({mappingEntries.length})
          </h3>
          {mappingEntries.length > 0 && (
            <button
              type="button"
              onClick={() => void onClearAllMappings()}
              className="text-[11px] font-medium text-rose-600 hover:text-rose-700"
            >
              Reset All
            </button>
          )}
        </div>

        {mappingEntries.length === 0 ? (
          <p className="py-4 text-center text-[11px] text-slate-500">
            No custom overrides saved.
          </p>
        ) : (
          <div className="mt-2 flex flex-col gap-1.5">
            {mappingEntries.map((item) => (
              <div
                key={item.fieldKey}
                className="flex items-center justify-between gap-2 rounded-sm border border-slate-200 bg-slate-50 px-2.5 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] font-semibold text-slate-800">
                    {item.label}
                  </p>
                  <code className="block truncate font-mono text-[11px] text-blue-700">
                    {item.selector}
                  </code>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    title="Highlight on active page"
                    onClick={() => void handleTestHighlight(item.selector)}
                    className="rounded-sm p-1 text-slate-500 hover:bg-slate-200 hover:text-blue-700"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Copy selector"
                    onClick={() => void handleCopy(item.selector, item.fieldKey)}
                    className="rounded-sm p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
                  >
                    {copiedId === item.fieldKey ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    title="Delete override"
                    onClick={() => void onDeleteMapping(item.fieldKey)}
                    className="rounded-sm p-1 text-slate-500 hover:bg-rose-100 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
