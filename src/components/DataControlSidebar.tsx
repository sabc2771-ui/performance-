import React, { useState } from 'react';
import {
  RefreshCw,
  Link2,
  Check,
  Share2,
  Clock,
  FileSpreadsheet,
  ArrowDownToLine,
  PanelLeftClose,
} from 'lucide-react';
import type { AutoSyncInterval, SheetSyncResult } from '../types/cod';
import { formatTimeHHMMSS } from '../utils/dateFilters';

interface DataControlSidebarProps {
  sheetInput: string;
  onSheetInputChange: (val: string) => void;
  selectedSheetTab: string;
  onSelectSheetTab: (tab: string) => void;
  selectedDepositTab: string;
  onSelectDepositTab: (tab: string) => void;
  onConnectAndSync: () => void;
  isSyncing: boolean;
  syncResult: SheetSyncResult | null;
  syncError: string | null;
  autoSyncSeconds: AutoSyncInterval;
  onAutoSyncChange: (sec: AutoSyncInterval) => void;
  onCollapse: () => void;
}

export const DataControlSidebar: React.FC<DataControlSidebarProps> = ({
  sheetInput,
  onSheetInputChange,
  selectedSheetTab,
  onSelectSheetTab,
  selectedDepositTab,
  onSelectDepositTab,
  onConnectAndSync,
  isSyncing,
  syncResult,
  syncError,
  autoSyncSeconds,
  onAutoSyncChange,
  onCollapse,
}) => {
  const [copiedShareLink, setCopiedShareLink] = useState(false);

  const isConnected = Boolean(syncResult && !syncError);

  const handleCopyPocLink = async () => {
    if (!syncResult?.spreadsheetId) return;
    const url = new URL(window.location.origin + window.location.pathname);
    url.searchParams.set('sheet', syncResult.spreadsheetId);
    if (syncResult.activeSheet) {
      url.searchParams.set('tab', syncResult.activeSheet);
    }
    if (selectedDepositTab && selectedDepositTab !== '__NONE__') {
      url.searchParams.set('depTab', selectedDepositTab);
    }
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopiedShareLink(true);
      setTimeout(() => setCopiedShareLink(false), 2200);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  return (
    <aside className="w-full lg:w-[280px] shrink-0 bg-[#101218] border-b lg:border-b-0 lg:border-r border-white/10 p-5 flex flex-col justify-between gap-6">
      <div className="space-y-6">
        {/* Brand Block with Collapse Toggle */}
        <div className="pb-5 border-b border-white/10 flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-medium tracking-[0.16em] text-[#D4AF37]">
              BLACK COAT LIMOUSINE
            </p>
            <h2 className="font-display text-lg font-semibold text-white mt-1">
              Sheet Sync Center
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              POC Cash &amp; Deposit Lookup · AED
            </p>
          </div>
          <button
            type="button"
            onClick={onCollapse}
            title="Hide sidebar"
            aria-label="Hide sidebar"
            className="p-1.5 rounded-lg border border-white/10 hover:border-[#D4AF37]/50 text-slate-400 hover:text-white transition-colors shrink-0"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>

        {/* Live Connection Status */}
        <div className="bg-[#161922] border border-white/10 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-400">Connection Status</span>
            {isConnected ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                Live Connected
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-amber-400" />
                {syncError ? 'Sync Attention' : 'Awaiting Sheet'}
              </span>
            )}
          </div>

          <div className="text-xs text-slate-300 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Master Sheet</span>
              <span className="truncate max-w-[140px] font-medium text-white">
                {syncResult?.spreadsheetTitle || 'Not linked'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Last Synced</span>
              <span className="font-mono-tabular text-slate-200">
                {syncResult ? formatTimeHHMMSS(syncResult.syncedAt) : '—:—:—'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onConnectAndSync}
            disabled={isSyncing || !sheetInput.trim()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-50 disabled:cursor-not-allowed text-[#0A0B0E] font-semibold text-xs transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? 'Syncing Sheet...' : 'Sync & Refresh Live Data'}
          </button>
        </div>

        {/* Google Sheet Link Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onConnectAndSync();
          }}
          className="space-y-3"
        >
          <div>
            <label
              htmlFor="sheet-url-input"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-300 mb-1.5"
            >
              <Link2 className="w-3.5 h-3.5 text-[#D4AF37]" />
              Google Sheet Link or ID
            </label>
            <input
              id="sheet-url-input"
              type="text"
              value={sheetInput}
              onChange={(e) => onSheetInputChange(e.target.value)}
              placeholder="Paste shared Google Sheet link"
              className="w-full bg-[#0A0B0E] border border-white/15 rounded-lg px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D4AF37]"
            />
          </div>

          {syncResult && syncResult.availableSheets.length > 0 && (
            <div>
              <label
                htmlFor="sheet-tab-select"
                className="flex items-center gap-1.5 text-xs font-medium text-slate-300 mb-1.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#D4AF37]" />
                Main COD Worksheet
              </label>
              <select
                id="sheet-tab-select"
                value={selectedSheetTab || syncResult.activeSheet}
                onChange={(e) => onSelectSheetTab(e.target.value)}
                className="w-full bg-[#0A0B0E] border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
              >
                {syncResult.availableSheets.map((tab) => (
                  <option key={tab} value={tab}>
                    {tab}
                  </option>
                ))}
              </select>
            </div>
          )}

          {syncResult && syncResult.availableSheets.length > 1 && (
            <div>
              <label
                htmlFor="deposit-tab-select"
                className="flex items-center gap-1.5 text-xs font-medium text-slate-300 mb-1.5"
              >
                <ArrowDownToLine className="w-3.5 h-3.5 text-[#D4AF37]" />
                Separate Deposits Tab (Optional)
              </label>
              <select
                id="deposit-tab-select"
                value={selectedDepositTab || ''}
                onChange={(e) => onSelectDepositTab(e.target.value)}
                className="w-full bg-[#0A0B0E] border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
              >
                <option value="">Same Sheet / Auto-Detect</option>
                <option value="__NONE__">None (Main Tab Only)</option>
                {syncResult.availableSheets
                  .filter((tab) => tab !== (selectedSheetTab || syncResult.activeSheet))
                  .map((tab) => (
                    <option key={tab} value={tab}>
                      Merge: {tab}
                    </option>
                  ))}
              </select>
            </div>
          )}

          <div>
            <label
              htmlFor="auto-sync-select"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-300 mb-1.5"
            >
              <Clock className="w-3.5 h-3.5 text-[#D4AF37]" />
              Live Auto-Sync
            </label>
            <select
              id="auto-sync-select"
              value={autoSyncSeconds}
              onChange={(e) =>
                onAutoSyncChange(Number(e.target.value) as AutoSyncInterval)
              }
              className="w-full bg-[#0A0B0E] border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
            >
              <option value={0}>Manual Refresh Only</option>
              <option value={30}>Every 30 Seconds</option>
              <option value={60}>Every 60 Seconds</option>
              <option value={300}>Every 5 Minutes</option>
            </select>
          </div>
        </form>

        {/* Shareable POC Link */}
        {syncResult?.spreadsheetId && (
          <button
            type="button"
            onClick={handleCopyPocLink}
            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-white/15 hover:border-[#D4AF37]/60 bg-[#161922] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
          >
            {copiedShareLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                POC Link Copied
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                Copy Pre-Linked POC URL
              </>
            )}
          </button>
        )}
      </div>

      <div className="pt-4 border-t border-white/10 text-[11px] text-slate-400 leading-relaxed">
        Share your Google Sheet as <span className="text-slate-200">Anyone with the link (Viewer)</span> so POCs can sync without signing in.
      </div>
    </aside>
  );
};
