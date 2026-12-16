import React, { useMemo, useState } from 'react';
import {
  Search,
  FileDown,
  FileSpreadsheet,
  Users,
  Wallet,
  CheckCircle2,
  AlertCircle,
  ArrowUpRight,
} from 'lucide-react';
import type { CodRecord, DateFilterState, WeekOption } from '../types/cod';
import { buildDriverSummaries } from '../utils/aggregations';
import { describeDateRange, formatAed } from '../utils/dateFilters';
import { exportFleetCodExcel, exportFleetCodPdf } from '../utils/exporters';

interface FleetSummaryTabProps {
  records: CodRecord[];
  dateFilter: DateFilterState;
  availableWeeks: WeekOption[];
  hasPlatformBreakdown: boolean;
  onInspectDriver: (driverKey: string) => void;
}

type FleetSortKey =
  | 'highestPending'
  | 'highestCod'
  | 'highestDeposited'
  | 'lowestPending'
  | 'bclIdAsc'
  | 'nameAsc';

type SettlementFilter = 'ALL' | 'PENDING' | 'SETTLED';
type PlatformActivityFilter = 'ALL' | 'UBER' | 'BOLT' | 'YANGO' | 'BCL_APP';

export const FleetSummaryTab: React.FC<FleetSummaryTabProps> = ({
  records,
  dateFilter,
  availableWeeks,
  hasPlatformBreakdown,
  onInspectDriver,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<PlatformActivityFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<SettlementFilter>('ALL');
  const [sortBy, setSortBy] = useState<FleetSortKey>('highestPending');

  const driverSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const summaries = buildDriverSummaries(records).filter((s) => {
      if (q) {
        const matchName = s.driverName.toLowerCase().includes(q);
        const matchBcl = s.bclId.toLowerCase().includes(q);
        if (!matchName && !matchBcl) return false;
      }
      if (statusFilter === 'PENDING' && s.settlementStatus !== 'Pending') {
        return false;
      }
      if (statusFilter === 'SETTLED' && s.settlementStatus === 'Pending') {
        return false;
      }
      if (platformFilter === 'UBER' && s.uberCod <= 0) return false;
      if (platformFilter === 'BOLT' && s.boltCod <= 0) return false;
      if (platformFilter === 'YANGO' && s.yangoCod <= 0) return false;
      if (platformFilter === 'BCL_APP' && s.bclAppCod <= 0) return false;
      return true;
    });

    return summaries.sort((a, b) => {
      switch (sortBy) {
        case 'highestCod':
          return b.totalCod - a.totalCod;
        case 'highestDeposited':
          return b.totalDeposited - a.totalDeposited;
        case 'lowestPending':
          return a.pendingAmount - b.pendingAmount;
        case 'bclIdAsc':
          return a.bclId.localeCompare(b.bclId, undefined, { numeric: true });
        case 'nameAsc':
          return a.driverName.localeCompare(b.driverName);
        case 'highestPending':
        default:
          return b.pendingAmount - a.pendingAmount || b.totalCod - a.totalCod;
      }
    });
  }, [records, searchQuery, statusFilter, platformFilter, sortBy]);

  const fleetKpis = useMemo(() => {
    const totalCod = driverSummaries.reduce((acc, s) => acc + s.totalCod, 0);
    const totalPos = driverSummaries.reduce((acc, s) => acc + s.totalPos, 0);
    const totalCash = driverSummaries.reduce((acc, s) => acc + s.totalCashDeposited, 0);
    const totalDeposited = driverSummaries.reduce((acc, s) => acc + s.totalDeposited, 0);
    const totalPending = driverSummaries.reduce((acc, s) => acc + s.pendingAmount, 0);
    const pendingDriversCount = driverSummaries.filter(
      (s) => s.settlementStatus === 'Pending'
    ).length;
    return {
      totalCod,
      totalPos,
      totalCash,
      totalDeposited,
      totalPending,
      pendingDriversCount,
      totalDrivers: driverSummaries.length,
    };
  }, [driverSummaries]);

  const dateRangeLabel = describeDateRange(dateFilter, availableWeeks);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    statusFilter !== 'ALL' ||
    platformFilter !== 'ALL';

  const resetTableFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setPlatformFilter('ALL');
  };

  const fleetTotalsRow = useMemo(() => {
    return driverSummaries.reduce(
      (acc, d) => {
        acc.uber += d.uberCod;
        acc.bolt += d.boltCod;
        acc.yango += d.yangoCod;
        acc.bclApp += d.bclAppCod;
        acc.cod += d.totalCod;
        acc.pos += d.totalPos;
        acc.cash += d.totalCashDeposited;
        acc.pending += d.pendingAmount;
        return acc;
      },
      { uber: 0, bolt: 0, yango: 0, bclApp: 0, cod: 0, pos: 0, cash: 0, pending: 0 }
    );
  }, [driverSummaries]);

  return (
    <div className="space-y-6">
      {/* Fleet COD, Deposited (POS + Cash) & Pending KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[#12141A] border border-white/10 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Fleet COD Collected</span>
            <Wallet className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <p className="mt-2 font-mono-tabular text-2xl font-semibold text-white">
            {formatAed(fleetKpis.totalCod)}
          </p>
          <p className="mt-1 text-xs text-slate-400">{dateRangeLabel}</p>
        </div>

        <div className="bg-[#12141A] border border-white/10 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Deposited (POS + Cash)</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="mt-2 font-mono-tabular text-2xl font-semibold text-emerald-400">
            {formatAed(fleetKpis.totalDeposited)}
          </p>
          <p className="mt-1 text-xs text-slate-400 font-mono-tabular">
            POS {formatAed(fleetKpis.totalPos)} · Cash {formatAed(fleetKpis.totalCash)}
          </p>
        </div>

        <div className="bg-[#12141A] border border-amber-500/45 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Fleet Pending (Auto)</span>
            <AlertCircle className="w-4 h-4 text-amber-400" />
          </div>
          <p className="mt-2 font-mono-tabular text-2xl font-semibold text-amber-300">
            {formatAed(fleetKpis.totalPending)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Total COD − (POS + Cash Deposited)
          </p>
        </div>

        <div className="bg-[#12141A] border border-white/10 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Drivers with Pending</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 font-mono-tabular text-2xl font-semibold text-[#D4AF37]">
            {fleetKpis.pendingDriversCount} / {fleetKpis.totalDrivers}
          </p>
          <p className="mt-1 text-xs text-slate-400">Unique BCL IDs tracked</p>
        </div>
      </div>

      {/* Controls Toolbar */}
      <div className="bg-[#12141A] border border-white/10 rounded-xl p-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3 flex-1">
          <div className="min-w-[210px] flex-1 max-w-xs">
            <label htmlFor="fleet-search" className="block text-[11px] text-slate-400 mb-1">
              Search BCL ID or Driver Name
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="fleet-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search BCL ID or name..."
                className="w-full bg-[#0A0B0E] border border-white/15 rounded-lg pl-8 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="fleet-status" className="block text-[11px] text-slate-400 mb-1">
              Settlement Status
            </label>
            <select
              id="fleet-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as SettlementFilter)}
              className="bg-[#0A0B0E] border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
            >
              <option value="ALL">All Drivers</option>
              <option value="PENDING">Pending Balance Only</option>
              <option value="SETTLED">Settled / Cleared Only</option>
            </select>
          </div>

          {hasPlatformBreakdown && (
            <div>
              <label htmlFor="fleet-platform" className="block text-[11px] text-slate-400 mb-1">
                Platform Channel
              </label>
              <select
                id="fleet-platform"
                value={platformFilter}
                onChange={(e) =>
                  setPlatformFilter(e.target.value as PlatformActivityFilter)
                }
                className="bg-[#0A0B0E] border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
              >
                <option value="ALL">All Platforms</option>
                <option value="UBER">Has Uber COD</option>
                <option value="BOLT">Has Bolt COD</option>
                <option value="YANGO">Has Yango COD</option>
                <option value="BCL_APP">Has BCL App COD</option>
              </select>
            </div>
          )}

          <div>
            <label htmlFor="fleet-sort" className="block text-[11px] text-slate-400 mb-1">
              Sort By
            </label>
            <select
              id="fleet-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as FleetSortKey)}
              className="bg-[#0A0B0E] border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
            >
              <option value="highestPending">Highest Pending (AED)</option>
              <option value="highestCod">Highest Total COD</option>
              <option value="highestDeposited">Highest Deposited</option>
              <option value="lowestPending">Lowest Pending</option>
              <option value="bclIdAsc">BCL ID (Ascending)</option>
              <option value="nameAsc">Driver Name (A–Z)</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={driverSummaries.length === 0}
            onClick={() =>
              exportFleetCodPdf(driverSummaries, dateRangeLabel, hasPlatformBreakdown)
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-40 text-[#0A0B0E] text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" />
            Fleet PDF
          </button>
          <button
            type="button"
            disabled={driverSummaries.length === 0}
            onClick={() => exportFleetCodExcel(driverSummaries, hasPlatformBreakdown)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/15 hover:border-[#D4AF37]/60 bg-[#181B24] disabled:opacity-40 text-white text-xs font-medium transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#D4AF37]" />
            Fleet Excel
          </button>
        </div>
      </div>

      {/* Fleet COD & Deposit Table */}
      <div className="bg-[#12141A] border border-white/10 rounded-xl overflow-hidden">
        {driverSummaries.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="font-display text-base font-semibold text-white">
              {records.length === 0
                ? 'No COD records found for the selected date range'
                : 'No drivers match your table filters'}
            </p>
            <p className="text-xs text-slate-400">
              {records.length === 0
                ? 'Switch the Period filter above to "All Dates" or verify the Date column in System & Data.'
                : 'Clear your search query or reset Status and Platform filters.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetTableFilters}
                className="px-4 py-2 rounded-lg bg-[#D4AF37] text-[#0A0B0E] text-xs font-semibold"
              >
                Reset Table Filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 bg-[#0E1015] text-[11px] font-medium text-slate-400">
                  <th className="py-3 px-4">BCL ID</th>
                  <th className="py-3 px-4">Driver Name</th>
                  {hasPlatformBreakdown && (
                    <>
                      <th className="py-3 px-4 text-right">Uber</th>
                      <th className="py-3 px-4 text-right">Bolt</th>
                      <th className="py-3 px-4 text-right">Yango</th>
                      <th className="py-3 px-4 text-right">BCL App</th>
                    </>
                  )}
                  <th className="py-3 px-4 text-right">Total COD</th>
                  <th className="py-3 px-4 text-right">POS</th>
                  <th className="py-3 px-4 text-right">Cash Dep.</th>
                  <th className="py-3 px-4 text-right">Pending (AED)</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-sm">
                {driverSummaries.map((driver) => (
                  <tr
                    key={driver.driverKey}
                    className="hover:bg-white/[0.03] transition-colors"
                  >
                    <td className="py-2.5 px-4 font-mono-tabular text-xs font-semibold text-[#D4AF37]">
                      {driver.bclId}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-medium text-white whitespace-nowrap">
                      {driver.driverName}
                    </td>
                    {hasPlatformBreakdown && (
                      <>
                        <td className="py-2.5 px-4 text-right font-mono-tabular text-xs text-slate-300">
                          {formatAed(driver.uberCod)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular text-xs text-slate-300">
                          {formatAed(driver.boltCod)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular text-xs text-slate-300">
                          {formatAed(driver.yangoCod)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-tabular text-xs text-slate-300">
                          {formatAed(driver.bclAppCod)}
                        </td>
                      </>
                    )}
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-xs font-medium text-white">
                      {formatAed(driver.totalCod)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-xs text-emerald-400">
                      {formatAed(driver.totalPos)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-xs text-emerald-400">
                      {formatAed(driver.totalCashDeposited)}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono-tabular text-xs font-semibold ${
                        driver.settlementStatus === 'Pending'
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                      }`}
                    >
                      {formatAed(driver.pendingAmount)}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-xs font-medium ${
                        driver.settlementStatus === 'Pending'
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                      }`}
                    >
                      {driver.settlementStatus}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onInspectDriver(driver.driverKey)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-300 hover:text-[#D4AF37] transition-colors whitespace-nowrap"
                      >
                        Inspect
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-white/15 bg-[#0E1015] text-xs font-semibold">
                  <td className="py-3 px-4 text-slate-300">Total</td>
                  <td className="py-3 px-4 text-slate-300 font-mono-tabular">
                    {driverSummaries.length} drivers
                  </td>
                  {hasPlatformBreakdown && (
                    <>
                      <td className="py-3 px-4 text-right font-mono-tabular text-slate-200">
                        {formatAed(fleetTotalsRow.uber)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-slate-200">
                        {formatAed(fleetTotalsRow.bolt)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-slate-200">
                        {formatAed(fleetTotalsRow.yango)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-slate-200">
                        {formatAed(fleetTotalsRow.bclApp)}
                      </td>
                    </>
                  )}
                  <td className="py-3 px-4 text-right font-mono-tabular text-white">
                    {formatAed(fleetTotalsRow.cod)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular text-emerald-400">
                    {formatAed(fleetTotalsRow.pos)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular text-emerald-400">
                    {formatAed(fleetTotalsRow.cash)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular text-amber-300">
                    {formatAed(fleetTotalsRow.pending)}
                  </td>
                  <td className="py-3 px-4" />
                  <td className="py-3 px-4" />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
