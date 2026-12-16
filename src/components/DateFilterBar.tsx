import React from 'react';
import { Calendar, CalendarRange } from 'lucide-react';
import type { DateFilterState, DatePreset, WeekOption } from '../types/cod';
import { resolvePresetRange } from '../utils/dateFilters';

interface DateFilterBarProps {
  value: DateFilterState;
  onChange: (next: DateFilterState) => void;
  availableWeeks: WeekOption[];
  hasCalendarDates: boolean;
}

const PRESETS: Array<{ id: DatePreset; label: string }> = [
  { id: 'all', label: 'All Dates' },
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'last2', label: 'Last 2 Days' },
  { id: 'last7', label: 'Last 7 Days' },
  { id: 'thisMonth', label: 'This Month' },
  { id: 'custom', label: 'Custom Range' },
];

export const DateFilterBar: React.FC<DateFilterBarProps> = ({
  value,
  onChange,
  availableWeeks,
  hasCalendarDates,
}) => {
  const handlePresetClick = (preset: DatePreset) => {
    if (preset === 'custom') {
      onChange({
        ...value,
        preset: 'custom',
        selectedWeekKey: '',
      });
      return;
    }
    const { startDate, endDate } = resolvePresetRange(preset);
    onChange({
      preset,
      startDate,
      endDate,
      selectedWeekKey: preset === 'all' ? value.selectedWeekKey : '',
    });
  };

  const handleWeekClick = (weekKey: string) => {
    onChange({
      preset: 'all',
      startDate: '',
      endDate: '',
      selectedWeekKey: weekKey,
    });
  };

  return (
    <div className="bg-[#12141A] border border-white/10 rounded-xl px-4 py-3 space-y-2.5">
      {/* Weekly Period Filter Row (shown whenever sheet contains weekly entries like "1st week") */}
      {availableWeeks.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 mr-1 whitespace-nowrap shrink-0">
            <CalendarRange className="w-3.5 h-3.5 text-[#D4AF37]" />
            Weekly Period
          </span>
          <div className="flex flex-wrap items-center gap-1 bg-[#0A0B0E] p-1 rounded-lg border border-white/5">
            <button
              type="button"
              onClick={() => handleWeekClick('')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                value.selectedWeekKey === '' && value.preset === 'all'
                  ? 'bg-[#D4AF37] text-[#0A0B0E] font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              All Weeks (Total Ledger)
            </button>
            {availableWeeks.map((week) => {
              const active = value.selectedWeekKey === week.key;
              return (
                <button
                  key={week.key}
                  type="button"
                  onClick={() => handleWeekClick(week.key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#D4AF37] text-[#0A0B0E] font-semibold'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {week.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Calendar Date Filter Row (shown when calendar dates exist, or if no week labels exist) */}
      {(hasCalendarDates || availableWeeks.length === 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 mr-2 whitespace-nowrap shrink-0">
              <Calendar className="w-3.5 h-3.5 text-[#D4AF37]" />
              Date Range
            </span>
            <div className="flex flex-wrap items-center gap-1 bg-[#0A0B0E] p-1 rounded-lg border border-white/5">
              {PRESETS.map((p) => {
                const active =
                  value.preset === p.id && value.selectedWeekKey === '';
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePresetClick(p.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#D4AF37] text-[#0A0B0E] font-semibold'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {value.preset === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="flex items-center gap-2 text-slate-400">
                <span>From</span>
                <input
                  type="date"
                  value={value.startDate}
                  onChange={(e) =>
                    onChange({
                      preset: 'custom',
                      startDate: e.target.value,
                      endDate: value.endDate,
                      selectedWeekKey: '',
                    })
                  }
                  className="bg-[#0A0B0E] border border-white/15 rounded-md px-2.5 py-1.5 text-xs text-white font-mono-tabular focus:outline-none focus:border-[#D4AF37]"
                />
              </label>
              <label className="flex items-center gap-2 text-slate-400">
                <span>To</span>
                <input
                  type="date"
                  value={value.endDate}
                  onChange={(e) =>
                    onChange({
                      preset: 'custom',
                      startDate: value.startDate,
                      endDate: e.target.value,
                      selectedWeekKey: '',
                    })
                  }
                  className="bg-[#0A0B0E] border border-white/15 rounded-md px-2.5 py-1.5 text-xs text-white font-mono-tabular focus:outline-none focus:border-[#D4AF37]"
                />
              </label>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
