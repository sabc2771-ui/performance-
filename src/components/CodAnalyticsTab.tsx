import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { ArrowUpRight } from 'lucide-react';
import type { CodRecord } from '../types/cod';
import { buildDriverSummaries } from '../utils/aggregations';
import { formatAed } from '../utils/dateFilters';

interface CodAnalyticsTabProps {
  records: CodRecord[];
  hasPlatformBreakdown: boolean;
  onInspectDriver: (driverKey: string) => void;
}

export const CodAnalyticsTab: React.FC<CodAnalyticsTabProps> = ({
  records,
  hasPlatformBreakdown,
  onInspectDriver,
}) => {
  const dailyFleetTrend = useMemo(() => {
    const map = new Map<
      string,
      { sortKey: string; date: string; cod: number; deposited: number }
    >();
    for (const r of records) {
      const bucket = r.isPeriodLabel ? `w:${r.periodKey || r.dateStr}` : `d:${r.isoDate}`;
      const prev = map.get(bucket);
      if (prev) {
        prev.cod += r.codAmount;
        prev.deposited += r.depositedAmount;
      } else {
        map.set(bucket, {
          sortKey: r.sortKey,
          date: r.dateStr,
          cod: r.codAmount,
          deposited: r.depositedAmount,
        });
      }
    }
    return Array.from(map.values())
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
      .map((d) => ({
        date: d.date,
        cod: Number(d.cod.toFixed(2)),
        deposited: Number(d.deposited.toFixed(2)),
      }));
  }, [records]);

  const codByPlatform = useMemo(() => {
    if (hasPlatformBreakdown) {
      let uber = 0;
      let bolt = 0;
      let yango = 0;
      let bclApp = 0;
      for (const r of records) {
        uber += r.uberCod;
        bolt += r.boltCod;
        yango += r.yangoCod;
        bclApp += r.bclAppCod;
      }
      return [
        { name: 'Uber', cod: Number(uber.toFixed(2)) },
        { name: 'Bolt', cod: Number(bolt.toFixed(2)) },
        { name: 'Yango', cod: Number(yango.toFixed(2)) },
        { name: 'BCL App', cod: Number(bclApp.toFixed(2)) },
      ];
    }

    const map = new Map<string, number>();
    for (const r of records) {
      map.set(r.platform, (map.get(r.platform) ?? 0) + r.codAmount);
    }
    return Array.from(map.entries())
      .map(([name, cod]) => ({ name, cod: Number(cod.toFixed(2)) }))
      .sort((a, b) => b.cod - a.cod);
  }, [records, hasPlatformBreakdown]);

  const settlementMix = useMemo(() => {
    let pos = 0;
    let cash = 0;
    let totalCod = 0;
    for (const r of records) {
      pos += r.posAmount;
      cash += r.cashDepositedAmount;
      totalCod += r.codAmount;
    }
    const pending = Math.max(0, totalCod - (pos + cash));
    return [
      { name: 'POS', amount: Number(pos.toFixed(2)) },
      { name: 'Cash Deposited', amount: Number(cash.toFixed(2)) },
      { name: 'Pending Balance', amount: Number(pending.toFixed(2)) },
    ];
  }, [records]);

  const top10PendingDrivers = useMemo(() => {
    return buildDriverSummaries(records)
      .filter((d) => d.pendingAmount > 0.01)
      .sort((a, b) => b.pendingAmount - a.pendingAmount)
      .slice(0, 10);
  }, [records]);

  if (records.length === 0) {
    return (
      <div className="bg-[#12141A] border border-white/10 rounded-xl p-10 text-center space-y-2">
        <p className="font-display text-base font-semibold text-white">
          No analytics data in the selected range
        </p>
        <p className="text-sm text-slate-400">
          Select a wider date range or sync your Google Sheet to view fleet COD and deposit trends.
        </p>
      </div>
    );
  }

  const maxPending = top10PendingDrivers[0]?.pendingAmount || 1;

  return (
    <div className="space-y-6">
      {/* Daily Fleet COD vs Deposited Trend */}
      <div className="bg-[#12141A] border border-white/10 rounded-xl p-5">
        <div className="mb-4">
          <h3 className="font-display text-base font-semibold text-white">
            Fleet-Wide Daily COD vs Deposited Trend (AED)
          </h3>
          <p className="text-xs text-slate-400">
            Daily comparison of Total COD collected vs POS + Cash Deposited across all BCL IDs
          </p>
        </div>
        <div className="h-[290px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dailyFleetTrend} margin={{ top: 10, right: 16, left: 6, bottom: 0 }}>
              <defs>
                <linearGradient id="fleetCodGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#D4AF37" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#D4AF37" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="fleetDepGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#34D399" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#34D399" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
              <XAxis
                dataKey="date"
                tick={{ fill: '#94A3B8', fontSize: 11 }}
                axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                tickLine={false}
              />
              <YAxis tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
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
              <Area
                type="monotone"
                dataKey="cod"
                name="Total COD collected"
                stroke="#D4AF37"
                strokeWidth={2.2}
                fill="url(#fleetCodGrad)"
              />
              <Area
                type="monotone"
                dataKey="deposited"
                name="Deposited (POS + Cash)"
                stroke="#34D399"
                strokeWidth={2.2}
                fill="url(#fleetDepGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Platform Breakdown & Settlement Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-[#12141A] border border-white/10 rounded-xl p-5">
          <div className="mb-4">
            <h3 className="font-display text-sm font-semibold text-white">
              COD Collected by Platform (AED)
            </h3>
            <p className="text-xs text-slate-400">
              Uber, Bolt, Yango, and BCL App cash collections
            </p>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={codByPlatform} margin={{ top: 6, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#CBD5E1', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                  tickLine={false}
                />
                <YAxis tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#161922',
                    border: '1px solid rgba(212,175,55,0.35)',
                    borderRadius: '8px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                  formatter={(val) => [formatAed(Number(val ?? 0)), 'COD Collected']}
                />
                <Bar dataKey="cod" name="COD Collected" fill="#D4AF37" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#12141A] border border-white/10 rounded-xl p-5">
          <div className="mb-4">
            <h3 className="font-display text-sm font-semibold text-white">
              Settlement Mix: POS vs Cash Deposited vs Pending (AED)
            </h3>
            <p className="text-xs text-slate-400">
              Total deposit channels compared against remaining pending COD
            </p>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={settlementMix} margin={{ top: 6, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#CBD5E1', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
                  tickLine={false}
                />
                <YAxis tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#161922',
                    border: '1px solid rgba(212,175,55,0.35)',
                    borderRadius: '8px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                  formatter={(val) => [formatAed(Number(val ?? 0)), 'Amount']}
                />
                <Bar dataKey="amount" name="AED" fill="#34D399" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Top 10 Drivers by Pending Balance Leaderboard */}
      <div className="bg-[#12141A] border border-white/10 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10">
          <h3 className="font-display text-sm font-semibold text-white">
            Top 10 Drivers with Pending COD Balance (AED)
          </h3>
          <p className="text-xs text-slate-400">
            Ranked by auto-calculated Pending Balance (Total COD − (POS + Cash Deposited)). Click to inspect.
          </p>
        </div>

        {top10PendingDrivers.length === 0 ? (
          <div className="p-8 text-center text-xs text-emerald-400">
            All drivers in the selected period have zero pending COD balance.
          </div>
        ) : (
          <div className="divide-y divide-white/5">
            {top10PendingDrivers.map((driver, index) => {
              const pct = Math.max(4, Math.round((driver.pendingAmount / maxPending) * 100));
              return (
                <div
                  key={driver.driverKey}
                  className="px-5 py-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 hover:bg-white/[0.03] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-[240px]">
                    <span className="font-mono-tabular text-xs text-[#D4AF37] w-6">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-white">
                        {driver.driverName}{' '}
                        <span className="font-mono-tabular text-xs text-[#D4AF37]">
                          ({driver.bclId})
                        </span>
                      </p>
                      <p className="text-xs text-slate-400 font-mono-tabular">
                        COD {formatAed(driver.totalCod)} · POS {formatAed(driver.totalPos)} · Cash{' '}
                        {formatAed(driver.totalCashDeposited)}
                      </p>
                    </div>
                  </div>

                  <div className="flex-1 max-w-md hidden md:block">
                    <div className="h-2 bg-[#0A0B0E] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-amber-400 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <span className="font-mono-tabular text-sm font-semibold text-amber-300">
                      {formatAed(driver.pendingAmount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onInspectDriver(driver.driverKey)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-300 hover:text-[#D4AF37] transition-colors whitespace-nowrap"
                    >
                      View
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
