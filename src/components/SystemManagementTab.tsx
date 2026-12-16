import React from 'react';
import { RefreshCw, CheckCircle2, AlertTriangle, Database } from 'lucide-react';
import type { SheetSyncResult } from '../types/cod';
import { formatTimeHHMMSS } from '../utils/dateFilters';

interface SystemManagementTabProps {
  syncResult: SheetSyncResult | null;
  onForceRefresh: () => void;
  isSyncing: boolean;
}

export const SystemManagementTab: React.FC<SystemManagementTabProps> = ({
  syncResult,
  onForceRefresh,
  isSyncing,
}) => {
  if (!syncResult) {
    return (
      <div className="bg-[#12141A] border border-white/10 rounded-xl p-10 text-center space-y-2">
        <p className="font-display text-base font-semibold text-white">
          No Google Sheet synced yet
        </p>
        <p className="text-sm text-slate-400">
          Paste a shared Google Sheet link and click Sync to inspect live stream diagnostics.
        </p>
      </div>
    );
  }

  const uniqueDrivers = new Set(syncResult.records.map((r) => r.driverKey)).size;
  const calendarDates = syncResult.records
    .filter((r) => !r.isPeriodLabel && r.isoDate)
    .sort((a, b) => a.isoDate.localeCompare(b.isoDate));
  const calendarCoverage =
    calendarDates.length > 0
      ? `${calendarDates[0].dateStr} – ${calendarDates[calendarDates.length - 1].dateStr}`
      : '';
  const weeksCoverage =
    syncResult.availableWeeks.length > 0
      ? syncResult.availableWeeks.map((w) => w.label).join(', ')
      : '';
  const dateCoverage =
    [weeksCoverage, calendarCoverage].filter(Boolean).join(' · ') || '—';

  const m = syncResult.validation.mapping;
  const mappingRows = [
    { field: 'Date', matched: m.date },
    { field: 'BCL ID (Unique Key)', matched: m.bclId },
    { field: 'Driver Name', matched: m.driverName },
    { field: 'Uber collected COD', matched: m.uberCod },
    { field: 'Bolt collected COD', matched: m.boltCod },
    { field: 'Yango collected COD', matched: m.yangoCod },
    { field: 'BCL App collected COD', matched: m.bclAppCod },
    { field: 'Total COD collected', matched: m.codAmount },
    { field: 'POS', matched: m.posAmount },
    { field: 'Cash Deposited', matched: m.cashDepositedAmount || m.genericDepositedAmount },
    {
      field: 'Pending Balance',
      matched: 'Auto-Calculated: Total COD − (POS + Cash Deposited)',
    },
  ];

  const previewLimit = 100;
  const previewRows = syncResult.rawPreview.rows.slice(0, previewLimit);

  return (
    <div className="space-y-6">
      {/* Dataset & Sync Health KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[#12141A] border border-white/10 rounded-xl p-5">
          <p className="text-xs text-slate-400">Total Valid Records</p>
          <p className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {syncResult.records.length.toLocaleString('en-AE')}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Out of {syncResult.totalRawRows} non-empty rows
          </p>
        </div>

        <div className="bg-[#12141A] border border-white/10 rounded-xl p-5">
          <p className="text-xs text-slate-400">Unique Drivers (BCL ID)</p>
          <p className="mt-2 font-mono-tabular text-2xl font-semibold text-[#D4AF37]">
            {uniqueDrivers}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Tab: {syncResult.activeSheet}
            {syncResult.depositsSheetTab ? ` + ${syncResult.depositsSheetTab}` : ''}
          </p>
        </div>

        <div className="bg-[#12141A] border border-white/10 rounded-xl p-5">
          <p className="text-xs text-slate-400">Date Range Coverage</p>
          <p className="mt-2 font-mono-tabular text-sm font-semibold text-white">
            {dateCoverage}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Skipped invalid dates: {syncResult.invalidDateRows}
          </p>
        </div>

        <div className="bg-[#12141A] border border-white/10 rounded-xl p-5">
          <p className="text-xs text-slate-400">Sync Latency</p>
          <p className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {syncResult.latencyMs} ms
          </p>
          <p className="mt-1 text-xs text-slate-400 font-mono-tabular">
            Synced at {formatTimeHHMMSS(syncResult.syncedAt)}
          </p>
        </div>
      </div>

      {/* Column Mapping & Cache Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-[#12141A] border border-white/10 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-semibold text-white">
                Backend Sheet Schema Mapping
              </h3>
              <p className="text-xs text-slate-400">
                Total Deposited = POS + Cash Deposited · Pending = Total COD collected − Total Deposited.
              </p>
            </div>
            {syncResult.validation.isValid ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                Schema Valid
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400">
                <AlertTriangle className="w-4 h-4" />
                Missing Required Columns
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5 pt-2 border-t border-white/10 text-xs">
            {mappingRows.map((row) => (
              <div key={row.field} className="flex items-center justify-between gap-2 py-1">
                <span className="text-slate-400">{row.field}</span>
                <span
                  className={`font-mono-tabular font-medium text-right ${
                    row.matched ? 'text-white' : 'text-slate-500'
                  }`}
                >
                  {row.matched || 'Not present'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 bg-[#12141A] border border-white/10 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-white">
              <Database className="w-4 h-4 text-[#D4AF37]" />
              <h3 className="font-display text-sm font-semibold">Live Cache &amp; Sync</h3>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Pull the freshest rows directly from the shared Google Sheet link.
            </p>
          </div>
          <button
            type="button"
            onClick={onForceRefresh}
            disabled={isSyncing}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-50 text-[#0A0B0E] text-xs font-semibold transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? 'Refreshing Stream...' : 'Force Re-Sync Live Data'}
          </button>
        </div>
      </div>

      {/* Raw Unfiltered Data Stream Preview */}
      <div className="bg-[#12141A] border border-white/10 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-white">
              Raw Google Sheet Stream Preview
            </h3>
            <p className="text-xs text-slate-400">
              Showing {previewRows.length} of {syncResult.rawPreview.rows.length} rows from &ldquo;
              {syncResult.activeSheet}&rdquo;
            </p>
          </div>
        </div>

        {syncResult.rawPreview.headers.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No cells found in the selected worksheet.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[420px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-[#0E1015] z-10">
                <tr className="border-b border-white/10 text-[11px] font-medium text-slate-400">
                  <th className="py-2.5 px-3 font-mono-tabular">#</th>
                  {syncResult.rawPreview.headers.map((header, idx) => (
                    <th key={`${header}-${idx}`} className="py-2.5 px-3 whitespace-nowrap">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-xs">
                {previewRows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-white/[0.03]">
                    <td className="py-2 px-3 font-mono-tabular text-slate-500">{rIdx + 1}</td>
                    {syncResult.rawPreview.headers.map((_, cIdx) => (
                      <td
                        key={cIdx}
                        className="py-2 px-3 text-slate-300 whitespace-nowrap font-mono-tabular"
                      >
                        {row[cIdx] || '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
