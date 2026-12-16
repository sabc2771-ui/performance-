import React, { useMemo, useState } from 'react';
import {
  Search,
  FileDown,
  FileSpreadsheet,
  Wallet,
  CheckCircle2,
  AlertCircle,
  Percent,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import type { CodRecord, DateFilterState, WeekOption } from '../types/cod';
import { buildDriverSummaries } from '../utils/aggregations';
import { describeDateRange, formatAed } from '../utils/dateFilters';
import { exportDriverCodExcel, exportDriverCodPdf } from '../utils/exporters';

interface DriverLookupTabProps {
  records: CodRecord[];
  selectedDriverKey: string;
  onSelectDriverKey: (driverKey: string) => void;
  dateFilter: DateFilterState;
  availableWeeks: WeekOption[];
  hasPlatformBreakdown: boolean;
}

export const DriverLookupTab: React.FC<DriverLookupTabProps> = ({
  records,
  selectedDriverKey,
  onSelectDriverKey,
  dateFilter,
  availableWeeks,
  hasPlatformBreakdown,
}) => {
  const [driverQuery, setDriverQuery] = useState('');

  const allSummaries = useMemo(() => buildDriverSummaries(records), [records]);

  const matchingDrivers = useMemo(() => {
    const q = driverQuery.trim().toLowerCase();
    if (!q) return allSummaries;
    return allSummaries.filter(
      (s) =>
        s.driverName.toLowerCase().includes(q) ||
        s.bclId.toLowerCase().includes(q)
    );
  }, [allSummaries, driverQuery]);

  const activeDriverKey = useMemo(() => {
    if (
      selectedDriverKey &&
      allSummaries.some((s) => s.driverKey === selectedDriverKey)
    ) {
      return selectedDriverKey;
    }
    return matchingDrivers[0]?.driverKey || allSummaries[0]?.driverKey || '';
  }, [selectedDriverKey, allSummaries, matchingDrivers]);

  const activeSummary = useMemo(
    () => allSummaries.find((s) => s.driverKey === activeDriverKey) || null,
    [allSummaries, activeDriverKey]
  );

  const driverRecords = useMemo(() => {
    if (!activeDriverKey) return [];
    return records
      .filter((r) => r.driverKey === activeDriverKey)
      .sort((a, b) => b.sortKey.localeCompare(a.sortKey));
  }, [records, activeDriverKey]);

  const dailyComparisonData = useMemo(() => {
    const byPeriod = new Map<
      string,
      { sortKey: string; date: string; cod: number; deposited: number }
    >();
    for (const r of driverRecords) {
      const bucket = r.isPeriodLabel ? `w:${r.periodKey || r.dateStr}` : `d:${r.isoDate}`;
      const prev = byPeriod.get(bucket);
      if (prev) {
        prev.cod += r.codAmount;
        prev.deposited += r.depositedAmount;
      } else {
        byPeriod.set(bucket, {
          sortKey: r.sortKey,
          date: r.dateStr,
          cod: r.codAmount,
          deposited: r.depositedAmount,
        });
      }
    }
    return Array.from(byPeriod.values())
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
      .map((d) => ({
        date: d.date,
        cod: Number(d.cod.toFixed(2)),
        deposited: Number(d.deposited.toFixed(2)),
      }));
  }, [driverRecords]);

  const platformBreakdownItems = useMemo(() => {
    if (!activeSummary) return [];
    return [
      { label: 'Uber collected COD', value: activeSummary.uberCod },
      { label: 'Bolt collected COD', value: activeSummary.boltCod },
      { label: 'Yango collected COD', value: activeSummary.yangoCod },
      { label: 'BCL App collected COD', value: activeSummary.bclAppCod },
    ];
  }, [activeSummary]);

  const dateRangeLabel = describeDateRange(dateFilter, availableWeeks);

  if (records.length === 0) {
    return (
      <div className="bg-[#12141A] border border-white/10 rounded-xl p-10 text-center space-y-2">
        <p className="font-display text-base font-semibold text-white">
          No COD records match the selected date range
        </p>
        <p className="text-sm text-slate-400">
          Adjust the period filter above or sync your Google Sheet to inspect driver COD and deposits.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Driver Search by Name or BCL ID */}
      <div className="bg-[#12141A] border border-white/10 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-5">
            <label
              htmlFor="driver-search-input"
              className="block text-xs font-medium text-slate-400 mb-1.5"
            >
              Quick Lookup by Driver Name or BCL ID
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="driver-search-input"
                type="text"
                value={driverQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  setDriverQuery(val);
                  const q = val.trim().toLowerCase();
                  const firstMatch = allSummaries.find(
                    (s) =>
                      s.driverName.toLowerCase().includes(q) ||
                      s.bclId.toLowerCase().includes(q)
                  );
                  if (firstMatch) {
                    onSelectDriverKey(firstMatch.driverKey);
                  }
                }}
                placeholder="Type BCL ID or driver name..."
                className="w-full bg-[#0A0B0E] border border-white/15 rounded-lg pl-9 pr-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
          </div>

          <div className="lg:col-span-4">
            <label
              htmlFor="driver-select-dropdown"
              className="block text-xs font-medium text-slate-400 mb-1.5"
            >
              Selected Driver ({matchingDrivers.length} available)
            </label>
            <select
              id="driver-select-dropdown"
              value={activeDriverKey}
              onChange={(e) => onSelectDriverKey(e.target.value)}
              className="w-full bg-[#0A0B0E] border border-white/15 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#D4AF37]"
            >
              {matchingDrivers.map((d) => (
                <option key={d.driverKey} value={d.driverKey}>
                  [{d.bclId}] {d.driverName} — Pending {formatAed(d.pendingAmount)}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={!activeSummary}
              onClick={() =>
                activeSummary &&
                exportDriverCodPdf(
                  activeSummary,
                  driverRecords,
                  dateRangeLabel,
                  hasPlatformBreakdown
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-40 text-[#0A0B0E] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <FileDown className="w-3.5 h-3.5" />
              Export PDF
            </button>
            <button
              type="button"
              disabled={!activeSummary}
              onClick={() =>
                activeSummary &&
                exportDriverCodExcel(
                  activeSummary,
                  driverRecords,
                  dateRangeLabel,
                  hasPlatformBreakdown
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-white/15 hover:border-[#D4AF37]/60 bg-[#181B24] disabled:opacity-40 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#D4AF37]" />
              Export Excel
            </button>
          </div>
        </div>

        {/* Driver Profile Metadata with BCL ID */}
        {activeSummary && (
          <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-baseline gap-3">
                <h3 className="font-display text-xl font-semibold text-white">
                  {activeSummary.driverName}
                </h3>
                <span className="font-mono-tabular text-xs font-medium text-[#D4AF37]">
                  BCL ID: {activeSummary.bclId}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-1">
                <span>Active Days: {activeSummary.activeDays}</span>
                <span aria-hidden="true">·</span>
                <span>Latest Entry: {activeSummary.latestDate || '—'}</span>
                <span aria-hidden="true">·</span>
                <span>Status: {activeSummary.settlementStatus}</span>
              </div>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-400">Reporting Period</p>
              <p className="text-xs font-medium text-slate-200 font-mono-tabular mt-0.5">
                {dateRangeLabel}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* 4-Column Driver COD / Deposited / Pending KPI Strip */}
      {activeSummary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-[#12141A] border border-white/10 rounded-xl p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Total COD Collected</span>
              <Wallet className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <p className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
              {formatAed(activeSummary.totalCod)}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Across {activeSummary.activeDays} active{' '}
              {activeSummary.activeDays === 1 ? 'day' : 'days'}
            </p>
          </div>

          <div className="bg-[#12141A] border border-white/10 rounded-xl p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Total Deposited (POS + Cash)</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="mt-2 font-mono-tabular text-2xl font-semibold text-emerald-400">
              {formatAed(activeSummary.totalDeposited)}
            </p>
            <p className="mt-1 text-xs text-slate-400 font-mono-tabular">
              POS {formatAed(activeSummary.totalPos)} · Cash{' '}
              {formatAed(activeSummary.totalCashDeposited)}
            </p>
          </div>

          <div
            className={`bg-[#12141A] rounded-xl p-5 border ${
              activeSummary.settlementStatus === 'Pending'
                ? 'border-amber-500/50'
                : 'border-emerald-500/40'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Pending Balance (Auto)</span>
              <AlertCircle
                className={`w-4 h-4 ${
                  activeSummary.settlementStatus === 'Pending'
                    ? 'text-amber-400'
                    : 'text-emerald-400'
                }`}
              />
            </div>
            <p
              className={`mt-2 font-mono-tabular text-2xl font-semibold ${
                activeSummary.settlementStatus === 'Pending'
                  ? 'text-amber-300'
                  : 'text-emerald-400'
              }`}
            >
              {formatAed(activeSummary.pendingAmount)}
            </p>
            <p className="mt-1 text-xs text-slate-300">
              Total COD − (POS + Cash Deposited)
            </p>
          </div>

          <div className="bg-[#12141A] border border-white/10 rounded-xl p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Deposit Completion</span>
              <Percent className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <p className="mt-2 font-mono-tabular text-2xl font-semibold text-[#D4AF37]">
              {activeSummary.depositProgressPct.toFixed(1)}%
            </p>
            <div className="mt-2 h-1.5 bg-[#0A0B0E] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#D4AF37] rounded-full transition-all"
                style={{ width: `${activeSummary.depositProgressPct}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Charts & Platform COD Breakdown */}
      {activeSummary && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 bg-[#12141A] border border-white/10 rounded-xl p-5">
            <div className="mb-4">
              <h4 className="font-display text-sm font-semibold text-white">
                Daily Total COD vs Deposited (AED)
              </h4>
              <p className="text-xs text-slate-400">
                Cash collected vs POS + Cash Deposited per day for BCL ID{' '}
                {activeSummary.bclId}
              </p>
            </div>
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={dailyComparisonData}
                  margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: '#94A3B8', fontSize: 11 }}
                    axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#94A3B8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#161922',
                      border: '1px solid rgba(212,175,55,0.35)',
                      borderRadius: '8px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                    formatter={(val, name) => [
                      formatAed(Number(val ?? 0)),
                      name === 'cod' ? 'Total COD collected' : 'Deposited (POS + Cash)',
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', color: '#CBD5E1' }} />
                  <Bar
                    dataKey="cod"
                    name="Total COD collected"
                    fill="#D4AF37"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="deposited"
                    name="Deposited (POS + Cash)"
                    fill="#34D399"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-4 bg-[#12141A] border border-white/10 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div>
              <h4 className="font-display text-sm font-semibold text-white">
                Collection &amp; Deposit Breakdown
              </h4>
              <p className="text-xs text-slate-400">
                Platform COD channels and settlement methods
              </p>
            </div>

            {hasPlatformBreakdown && (
              <div className="space-y-2.5 border-t border-white/10 pt-3">
                {platformBreakdownItems.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="text-slate-300">{item.label}</span>
                    <span className="font-mono-tabular font-medium text-white">
                      {formatAed(item.value)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2.5 border-t border-white/10 pt-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">POS Deposited</span>
                <span className="font-mono-tabular font-medium text-emerald-400">
                  {formatAed(activeSummary.totalPos)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">Cash Deposited</span>
                <span className="font-mono-tabular font-medium text-emerald-400">
                  {formatAed(activeSummary.totalCashDeposited)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs pt-2 border-t border-white/10">
                <span className="font-semibold text-white">Net Pending</span>
                <span
                  className={`font-mono-tabular font-semibold ${
                    activeSummary.settlementStatus === 'Pending'
                      ? 'text-amber-300'
                      : 'text-emerald-400'
                  }`}
                >
                  {formatAed(activeSummary.pendingAmount)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Daily COD & Deposit Ledger Table */}
      {activeSummary && (
        <div className="bg-[#12141A] border border-white/10 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
            <div>
              <h4 className="font-display text-sm font-semibold text-white">
                Daily COD &amp; Deposit Ledger
              </h4>
              <p className="text-xs text-slate-400">
                Row-by-row breakdown for {activeSummary.driverName} (BCL ID {activeSummary.bclId})
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 bg-[#0E1015] text-[11px] font-medium text-slate-400">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">BCL ID</th>
                  {hasPlatformBreakdown && (
                    <>
                      <th className="py-3 px-4 text-right">Uber COD</th>
                      <th className="py-3 px-4 text-right">Bolt COD</th>
                      <th className="py-3 px-4 text-right">Yango COD</th>
                      <th className="py-3 px-4 text-right">BCL App COD</th>
                    </>
                  )}
                  <th className="py-3 px-4 text-right">Total COD</th>
                  <th className="py-3 px-4 text-right">POS</th>
                  <th className="py-3 px-4 text-right">Cash Deposited</th>
                  <th className="py-3 px-4 text-right">Net Pending</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-sm">
                {driverRecords.map((row) => (
                  <tr key={row.id} className="hover:bg-white/[0.03] transition-colors">
                    <td className="py-2.5 px-4 font-mono-tabular text-xs text-slate-200 whitespace-nowrap">
                      {row.dateStr}
                    </td>
                    <td className="py-2.5 px-4 font-mono-tabular text-xs text-[#D4AF37]">
                      {row.bclId}
                    </td>
                    {hasPlatformBreakdown && (
                      <>
                        <td className="py-2.5 px-4 text-right font-mono-tabular text-xs text-slate-300">
                          {formatAed(row.uberCod)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular text-xs text-slate-300">
                          {formatAed(row.boltCod)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular text-xs text-slate-300">
                          {formatAed(row.yangoCod)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular text-xs text-slate-300">
                          {formatAed(row.bclAppCod)}
                        </td>
                      </>
                    )}
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-xs font-medium text-white">
                      {formatAed(row.codAmount)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-xs text-emerald-400">
                      {formatAed(row.posAmount)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-xs text-emerald-400">
                      {formatAed(row.cashDepositedAmount)}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono-tabular text-xs font-semibold ${
                        row.pendingAmount > 0.01
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                      }`}
                    >
                      {formatAed(row.pendingAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
