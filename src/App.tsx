import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Database,
  FileSpreadsheet,
  LayoutGrid,
  PanelLeftOpen,
  RefreshCw,
  UserSearch,
} from 'lucide-react';
import {
  extractSpreadsheetId,
  syncCodFromGoogleSheet,
} from './services/googleSheets';
import type {
  AutoSyncInterval,
  DashboardTab,
  DateFilterState,
  SheetSyncResult,
} from './types/cod';
import { filterRecordsByDate, formatTimeHHMMSS } from './utils/dateFilters';
import { DataControlSidebar } from './components/DataControlSidebar';
import { DateFilterBar } from './components/DateFilterBar';
import { DriverLookupTab } from './components/DriverLookupTab';
import { FleetSummaryTab } from './components/FleetSummaryTab';
import { CodAnalyticsTab } from './components/CodAnalyticsTab';
import { SystemManagementTab } from './components/SystemManagementTab';

const STORAGE_SHEET_KEY = 'bcl_cod_sheet_input';
const STORAGE_TAB_KEY = 'bcl_cod_sheet_tab';
const STORAGE_DEP_TAB_KEY = 'bcl_cod_deposit_tab';
const STORAGE_SIDEBAR_KEY = 'bcl_cod_sidebar_open';

const TABS: Array<{ id: DashboardTab; label: string; icon: typeof UserSearch }> = [
  { id: 'driver', label: 'Driver COD Lookup', icon: UserSearch },
  { id: 'fleet', label: 'Fleet COD Summary', icon: LayoutGrid },
  { id: 'analytics', label: 'COD Analytics', icon: BarChart3 },
  { id: 'system', label: 'System & Data', icon: Database },
];

export default function App() {
  const initialParams = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const urlSheet = params.get('sheet') || '';
    const urlTab = params.get('tab') || '';
    const urlDepTab = params.get('depTab') || '';
    const savedSheet = localStorage.getItem(STORAGE_SHEET_KEY) || '';
    const savedTab = localStorage.getItem(STORAGE_TAB_KEY) || '';
    const savedDepTab = localStorage.getItem(STORAGE_DEP_TAB_KEY) || '';
    const defaultSheet = (import.meta.env.VITE_DEFAULT_SHEET_ID || '').trim();
    return {
      sheet: urlSheet || savedSheet || defaultSheet,
      tab: urlTab || savedTab,
      depTab: urlDepTab || savedDepTab,
    };
  }, []);

  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_SIDEBAR_KEY);
    return saved === null ? false : saved === 'true';
  });

  const [sheetInput, setSheetInput] = useState<string>(initialParams.sheet);
  const [selectedSheetTab, setSelectedSheetTab] = useState<string>(initialParams.tab);
  const [selectedDepositTab, setSelectedDepositTab] = useState<string>(
    initialParams.depTab
  );
  const [syncResult, setSyncResult] = useState<SheetSyncResult | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  // 5 minutes by default: each sync re-downloads the whole sheet, so a
  // 60-second poll can burn through free-host bandwidth if left open.
  const [autoSyncSeconds, setAutoSyncSeconds] = useState<AutoSyncInterval>(300);

  const [activeTab, setActiveTab] = useState<DashboardTab>('driver');
  const [selectedDriverKey, setSelectedDriverKey] = useState<string>('');
  const [dateFilter, setDateFilter] = useState<DateFilterState>({
    preset: 'all',
    startDate: '',
    endDate: '',
    selectedWeekKey: '',
  });

  const handleToggleSidebar = (open: boolean) => {
    setIsSidebarOpen(open);
    localStorage.setItem(STORAGE_SIDEBAR_KEY, String(open));
  };

  const performSync = useCallback(
    async (
      overrideInput?: string,
      overrideTab?: string,
      overrideDepositTab?: string
    ) => {
      const targetInput = (overrideInput ?? sheetInput).trim();
      const spreadsheetId = extractSpreadsheetId(targetInput);
      if (!spreadsheetId) {
        setSyncError(
          'Please paste a valid Google Sheet URL or Spreadsheet ID (e.g. https://docs.google.com/spreadsheets/d/...).'
        );
        return;
      }

      setIsSyncing(true);
      setSyncError(null);

      try {
        const depTabToUse =
          overrideDepositTab !== undefined
            ? overrideDepositTab
            : selectedDepositTab || undefined;

        const result = await syncCodFromGoogleSheet(
          spreadsheetId,
          overrideTab ?? (selectedSheetTab || undefined),
          depTabToUse
        );
        setSyncResult(result);
        setSelectedSheetTab(result.activeSheet);
        localStorage.setItem(STORAGE_SHEET_KEY, targetInput);
        localStorage.setItem(STORAGE_TAB_KEY, result.activeSheet);
        if (overrideDepositTab !== undefined) {
          localStorage.setItem(STORAGE_DEP_TAB_KEY, overrideDepositTab);
        }
      } catch (err) {
        setSyncError(
          err instanceof Error ? err.message : 'Unable to sync Google Sheet.'
        );
      } finally {
        setIsSyncing(false);
      }
    },
    [sheetInput, selectedSheetTab, selectedDepositTab]
  );

  // Auto-sync on mount if a sheet URL/ID is already saved or passed in URL
  const hasAutoSyncedRef = useRef(false);
  useEffect(() => {
    if (hasAutoSyncedRef.current) return;
    hasAutoSyncedRef.current = true;
    if (initialParams.sheet.trim()) {
      void performSync(
        initialParams.sheet,
        initialParams.tab || undefined,
        initialParams.depTab || undefined
      );
    }
  }, [initialParams, performSync]);

  const handleSelectTab = (tab: string) => {
    setSelectedSheetTab(tab);
    if (sheetInput.trim()) {
      void performSync(sheetInput, tab, selectedDepositTab || undefined);
    }
  };

  const handleSelectDepositTab = (depTab: string) => {
    setSelectedDepositTab(depTab);
    localStorage.setItem(STORAGE_DEP_TAB_KEY, depTab);
    if (sheetInput.trim()) {
      void performSync(sheetInput, selectedSheetTab || undefined, depTab);
    }
  };

  // Optional live auto-sync polling
  useEffect(() => {
    if (autoSyncSeconds === 0 || !syncResult?.spreadsheetId) {
      return;
    }
    const timer = window.setInterval(() => {
      void performSync();
    }, autoSyncSeconds * 1000);
    return () => window.clearInterval(timer);
  }, [autoSyncSeconds, syncResult?.spreadsheetId, performSync]);

  const filteredRecords = useMemo(() => {
    if (!syncResult?.records) return [];
    return filterRecordsByDate(syncResult.records, dateFilter);
  }, [syncResult, dateFilter]);

  const hasPlatformBreakdown = Boolean(syncResult?.validation.hasPlatformBreakdown);

  const handleInspectDriver = (driverKey: string) => {
    setSelectedDriverKey(driverKey);
    setActiveTab('driver');
  };

  return (
    <div className="min-h-screen bg-[#0A0B0E] text-slate-100 flex flex-col lg:flex-row">
      {isSidebarOpen && (
        <DataControlSidebar
          sheetInput={sheetInput}
          onSheetInputChange={setSheetInput}
          selectedSheetTab={selectedSheetTab}
          onSelectSheetTab={handleSelectTab}
          selectedDepositTab={selectedDepositTab}
          onSelectDepositTab={handleSelectDepositTab}
          onConnectAndSync={() => void performSync()}
          isSyncing={isSyncing}
          syncResult={syncResult}
          syncError={syncError}
          autoSyncSeconds={autoSyncSeconds}
          onAutoSyncChange={setAutoSyncSeconds}
          onCollapse={() => handleToggleSidebar(false)}
        />
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Workspace Navigation */}
        <header className="border-b border-white/10 bg-[#0D0F14] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {!isSidebarOpen && (
              <button
                type="button"
                onClick={() => handleToggleSidebar(true)}
                title="Show Sheet Sync Sidebar"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 hover:border-[#D4AF37]/60 bg-[#141720] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <PanelLeftOpen className="w-3.5 h-3.5 text-[#D4AF37]" />
                Sheet Source
              </button>
            )}

            <div className="flex items-center gap-2.5 min-w-0">
              <h1 className="font-display text-lg font-semibold text-white whitespace-nowrap shrink-0">
                Black Coat COD Dashboard
              </h1>
              <span className="text-slate-600 hidden sm:inline">/</span>
              <span className="text-xs text-slate-400 hidden sm:inline truncate max-w-[240px]">
                {syncResult?.spreadsheetTitle || 'Paste Google Sheet Link to Sync'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <nav
              aria-label="Dashboard sections"
              className="flex flex-wrap items-center gap-1 bg-[#141720] p-1 rounded-lg border border-white/10"
            >
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-[#D4AF37] text-[#0A0B0E] font-semibold'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            {!isSidebarOpen && (
              <div className="flex items-center gap-2.5 pl-2 border-l border-white/10">
                {syncResult && (
                  <span className="hidden xl:inline-flex items-center gap-1.5 text-xs text-slate-400 font-mono-tabular whitespace-nowrap">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    Synced {formatTimeHHMMSS(syncResult.syncedAt)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void performSync()}
                  disabled={isSyncing || !sheetInput.trim()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-50 text-[#0A0B0E] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  {isSyncing ? 'Syncing...' : 'Refresh'}
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto space-y-6">
          {/* Error Banner */}
          {syncError && (
            <div
              role="alert"
              className="bg-red-950/40 border border-red-500/30 rounded-xl px-5 py-4 flex items-start gap-3"
            >
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-red-200">
                  Google Sheets Sync Issue
                </p>
                <p className="text-xs text-red-300 leading-relaxed">{syncError}</p>
              </div>
            </div>
          )}

          {/* Schema Validation Warning */}
          {syncResult && !syncResult.validation.isValid && (
            <div
              role="alert"
              className="bg-amber-950/40 border border-amber-500/30 rounded-xl px-5 py-4 flex items-start justify-between gap-4"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1.5">
                  <p className="text-sm font-semibold text-amber-200">
                    Worksheet Schema Validation Warning
                  </p>
                  <p className="text-xs text-amber-200/90 leading-relaxed">
                    The selected tab &ldquo;{syncResult.activeSheet}&rdquo; is missing
                    required COD columns:{' '}
                    <span className="font-semibold">
                      {syncResult.validation.missingRequired.join(', ')}
                    </span>
                    .
                  </p>
                  <p className="text-xs text-slate-300">
                    Detected columns:{' '}
                    {syncResult.validation.detectedHeaders.length > 0
                      ? syncResult.validation.detectedHeaders.join(', ')
                      : 'None'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('system')}
                className="px-3 py-1.5 rounded-lg border border-amber-400/40 text-xs font-medium text-amber-200 hover:bg-amber-400/10 whitespace-nowrap shrink-0"
              >
                Inspect Schema
              </button>
            </div>
          )}

          {/* Diagnostic Alert when raw rows exist but 0 records parsed */}
          {syncResult &&
            syncResult.validation.isValid &&
            syncResult.totalRawRows > 0 &&
            syncResult.records.length === 0 && (
              <div
                role="alert"
                className="bg-amber-950/40 border border-amber-500/30 rounded-xl px-5 py-4 flex items-start justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-amber-200">
                      0 COD Rows Parsed ({syncResult.totalRawRows} Raw Rows Found)
                    </p>
                    <p className="text-xs text-amber-200/90 leading-relaxed">
                      Skipped {syncResult.invalidDateRows} rows due to empty or
                      unrecognized Date values. Check the Date column or selected
                      worksheet tab in System &amp; Data.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('system')}
                  className="px-3 py-1.5 rounded-lg border border-amber-400/40 text-xs font-medium text-amber-200 hover:bg-amber-400/10 whitespace-nowrap shrink-0"
                >
                  View Raw Rows
                </button>
              </div>
            )}

          {/* Initial Empty State: Direct Google Sheet Paste & Sync (No Login Needed) */}
          {!syncResult && !isSyncing && (
            <div className="bg-[#12141A] border border-white/10 rounded-xl p-8 max-w-2xl mx-auto mt-6 space-y-6">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-[#D4AF37]">
                  <FileSpreadsheet className="w-5 h-5" />
                  <h2 className="font-display text-xl font-semibold text-white">
                    Paste Shared Google Sheet Link &amp; Sync
                  </h2>
                </div>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Paste the Black Coat Limousine Google Sheet link shared with you below
                  to view each driver&apos;s Total COD, POS &amp; Cash Deposits, and
                  auto-calculated Pending Balance by BCL ID — no sign-in required.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void performSync();
                }}
                className="flex flex-col sm:flex-row gap-3"
              >
                <input
                  type="text"
                  value={sheetInput}
                  onChange={(e) => setSheetInput(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="flex-1 bg-[#0A0B0E] border border-white/15 rounded-lg px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D4AF37]"
                />
                <button
                  type="submit"
                  disabled={!sheetInput.trim() || isSyncing}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-50 text-[#0A0B0E] text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-4 h-4" />
                  Sync Live Data
                </button>
              </form>

              <div className="pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="font-semibold text-slate-200 mb-1">Sheet Sharing Tip</p>
                  <p className="text-slate-400 leading-relaxed">
                    Set Google Sheet access to &ldquo;Anyone with the link (Viewer)&rdquo; so POCs can sync immediately.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-slate-200 mb-1">Auto-Calculated</p>
                  <p className="text-slate-400 leading-relaxed">
                    Total Deposited (POS + Cash) · Pending Balance (Total COD − Deposited) · Weekly Ledgers
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Loading Skeleton */}
          {isSyncing && !syncResult && (
            <div className="space-y-4">
              <div className="h-14 bg-[#12141A] border border-white/10 rounded-xl animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-28 bg-[#12141A] border border-white/10 rounded-xl animate-pulse"
                  />
                ))}
              </div>
              <div className="h-72 bg-[#12141A] border border-white/10 rounded-xl animate-pulse" />
            </div>
          )}

          {/* Active Dashboard Content */}
          {syncResult && (
            <>
              {activeTab !== 'system' && (
                <DateFilterBar
                  value={dateFilter}
                  onChange={setDateFilter}
                  availableWeeks={syncResult.availableWeeks}
                  hasCalendarDates={syncResult.hasCalendarDates}
                />
              )}

              {activeTab === 'driver' && (
                <DriverLookupTab
                  records={filteredRecords}
                  selectedDriverKey={selectedDriverKey}
                  onSelectDriverKey={setSelectedDriverKey}
                  dateFilter={dateFilter}
                  availableWeeks={syncResult.availableWeeks}
                  hasPlatformBreakdown={hasPlatformBreakdown}
                />
              )}

              {activeTab === 'fleet' && (
                <FleetSummaryTab
                  records={filteredRecords}
                  dateFilter={dateFilter}
                  availableWeeks={syncResult.availableWeeks}
                  hasPlatformBreakdown={hasPlatformBreakdown}
                  onInspectDriver={handleInspectDriver}
                />
              )}

              {activeTab === 'analytics' && (
                <CodAnalyticsTab
                  records={filteredRecords}
                  hasPlatformBreakdown={hasPlatformBreakdown}
                  onInspectDriver={handleInspectDriver}
                />
              )}

              {activeTab === 'system' && (
                <SystemManagementTab
                  syncResult={syncResult}
                  onForceRefresh={() => void performSync()}
                  isSyncing={isSyncing}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
