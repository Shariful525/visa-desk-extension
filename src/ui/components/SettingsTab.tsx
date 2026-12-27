import React from 'react';
import { AlertCircle, CheckCircle2, Settings } from 'lucide-react';
import { PASSPORT_AI_ENABLED } from '../../utils/buildFlags';

interface SettingsTabProps {
  hasEnvApiKey: boolean;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({ hasEnvApiKey }) => {
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-sm border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="mb-3 flex items-center gap-2 border-b border-slate-200 pb-2">
          <Settings className="h-4 w-4 text-blue-600" />
          <h2 className="text-xs font-bold text-slate-900">Settings</h2>
        </div>

        <div className="divide-y divide-slate-100 text-xs">
          {PASSPORT_AI_ENABLED && (
          <div className="flex items-center justify-between py-2">
            <span className="font-medium text-slate-600">AI Service</span>
            {hasEnvApiKey ? (
              <span className="inline-flex items-center gap-1 rounded-sm border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                <CheckCircle2 className="h-3 w-3" />
                Ready
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-sm border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                <AlertCircle className="h-3 w-3" />
                Not configured
              </span>
            )}
          </div>
          )}

          <div className="flex items-center justify-between py-2">
            <span className="font-medium text-slate-600">PDF Parser</span>
            <span className="rounded-sm border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
              {PASSPORT_AI_ENABLED ? 'Offline + AI Fallback' : 'On this device'}
            </span>
          </div>

          <div className="flex items-center justify-between py-2">
            <span className="font-medium text-slate-600">Version</span>
            <span className="font-mono text-[11px] font-semibold text-slate-700">
              v1.0.0
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
