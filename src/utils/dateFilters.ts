import type { CodRecord, DateFilterState, DatePreset, WeekOption } from '../types/cod';

export function formatAed(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `AED ${safe.toLocaleString('en-AE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatTimeHHMMSS(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function formatDateDDMMYYYY(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

export function toIsoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const MONTH_NAMES: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function buildValidLocalDate(year: number, month: number, day: number): Date | null {
  const fullYear = year < 100 ? 2000 + year : year;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(fullYear, month - 1, day);
  if (
    dt.getFullYear() === fullYear &&
    dt.getMonth() === month - 1 &&
    dt.getDate() === day
  ) {
    return dt;
  }
  return null;
}

export function parseSheetDate(raw: string): Date | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Reject pure week labels like "1st week" so native Date doesn't misparse "1"
  if (/week/i.test(trimmed) || /^w\d+$/i.test(trimmed)) {
    return null;
  }

  const dateOnly = trimmed.split(/[T\s]+(?=\d{1,2}:\d{2})/)[0].trim();

  // 1. YYYY-MM-DD or YYYY/MM/DD
  const iso = dateOnly.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
  if (iso) {
    return buildValidLocalDate(
      Number.parseInt(iso[1], 10),
      Number.parseInt(iso[2], 10),
      Number.parseInt(iso[3], 10)
    );
  }

  // 2. DD/MM/YYYY or DD/MM/YY (with fallback to MM/DD/YYYY if 2nd part > 12)
  const slashOrDash = dateOnly.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2}|\d{4})$/);
  if (slashOrDash) {
    const p1 = Number.parseInt(slashOrDash[1], 10);
    const p2 = Number.parseInt(slashOrDash[2], 10);
    const yr = Number.parseInt(slashOrDash[3], 10);

    const dmy = buildValidLocalDate(yr, p2, p1);
    if (dmy) return dmy;

    const mdy = buildValidLocalDate(yr, p1, p2);
    if (mdy) return mdy;

    return null;
  }

  // 3. DD-MMM-YYYY or DD MMM YYYY (e.g. 26-Nov-2026)
  const dMonY = dateOnly.match(/^(\d{1,2})[/\-\s]+([a-zA-Z]+)[/\-\s,]+(\d{2}|\d{4})$/);
  if (dMonY) {
    const day = Number.parseInt(dMonY[1], 10);
    const mon = MONTH_NAMES[dMonY[2].toLowerCase()];
    const yr = Number.parseInt(dMonY[3], 10);
    if (mon) return buildValidLocalDate(yr, mon, day);
  }

  // 4. MMM DD, YYYY (e.g. Nov 26, 2026)
  const monDY = dateOnly.match(/^([a-zA-Z]+)\s+(\d{1,2}),?\s+(\d{2}|\d{4})$/);
  if (monDY) {
    const mon = MONTH_NAMES[monDY[1].toLowerCase()];
    const day = Number.parseInt(monDY[2], 10);
    const yr = Number.parseInt(monDY[3], 10);
    if (mon) return buildValidLocalDate(yr, mon, day);
  }

  // 5. Google Sheets serial number
  if (/^\d{5}(\.\d+)?$/.test(dateOnly)) {
    const serial = Number.parseFloat(dateOnly);
    if (serial > 30000 && serial < 70000) {
      const utcMs = Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000;
      const d = new Date(utcMs);
      return buildValidLocalDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    }
  }

  return null;
}

export function extractWeekOrder(label: string): number {
  const numMatch = label.match(/(\d+)/);
  if (numMatch?.[1]) {
    return Number.parseInt(numMatch[1], 10);
  }
  const wordMap: Record<string, number> = {
    first: 1,
    second: 2,
    third: 3,
    fourth: 4,
    fifth: 5,
  };
  const lower = label.toLowerCase();
  for (const [word, num] of Object.entries(wordMap)) {
    if (lower.includes(word)) return num;
  }
  return 999;
}

export function buildPeriodSortKey(label: string, rowOrder: number): string {
  const weekOrder = extractWeekOrder(label);
  const paddedWeek = String(weekOrder).padStart(3, '0');
  const paddedRow = String(rowOrder).padStart(6, '0');
  return `9999-${paddedWeek}-${paddedRow}-${label.toLowerCase()}`;
}

export function resolvePresetRange(preset: DatePreset): {
  startDate: string;
  endDate: string;
} {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const shiftDays = (base: Date, delta: number) =>
    new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta);

  switch (preset) {
    case 'today': {
      const iso = toIsoDate(today);
      return { startDate: iso, endDate: iso };
    }
    case 'yesterday': {
      const yest = shiftDays(today, -1);
      const iso = toIsoDate(yest);
      return { startDate: iso, endDate: iso };
    }
    case 'last2': {
      return {
        startDate: toIsoDate(shiftDays(today, -1)),
        endDate: toIsoDate(today),
      };
    }
    case 'last7': {
      return {
        startDate: toIsoDate(shiftDays(today, -6)),
        endDate: toIsoDate(today),
      };
    }
    case 'thisMonth': {
      const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
      return {
        startDate: toIsoDate(monthStart),
        endDate: toIsoDate(today),
      };
    }
    case 'all':
    default:
      return { startDate: '', endDate: '' };
  }
}

export function filterRecordsByDate(
  records: CodRecord[],
  filter: DateFilterState
): CodRecord[] {
  return records.filter((rec) => {
    // 1. If a specific week (e.g., "1st week") is selected, filter directly to that week
    if (filter.selectedWeekKey) {
      if (rec.periodKey !== filter.selectedWeekKey) return false;
    }

    // 2. If calendar date range is active, filter calendar dates (period-only rows match 'all')
    if (filter.preset !== 'all') {
      if (rec.isPeriodLabel || !rec.isoDate) return false;
      if (filter.startDate && rec.isoDate < filter.startDate) return false;
      if (filter.endDate && rec.isoDate > filter.endDate) return false;
    }

    return true;
  });
}

export function describeDateRange(
  filter: DateFilterState,
  availableWeeks?: WeekOption[]
): string {
  const weekPart = filter.selectedWeekKey
    ? availableWeeks?.find((w) => w.key === filter.selectedWeekKey)?.label ||
      filter.selectedWeekKey
    : '';

  let datePart = 'All Dates & Weeks';
  if (filter.preset !== 'all') {
    if (filter.startDate && filter.endDate) {
      const startParts = filter.startDate.split('-');
      const endParts = filter.endDate.split('-');
      const startFmt = `${startParts[2]}/${startParts[1]}/${startParts[0]}`;
      const endFmt = `${endParts[2]}/${endParts[1]}/${endParts[0]}`;
      datePart = startFmt === endFmt ? startFmt : `${startFmt} – ${endFmt}`;
    } else {
      datePart = 'Custom Range';
    }
  }

  if (weekPart && filter.preset === 'all') return weekPart;
  if (weekPart) return `${weekPart} · ${datePart}`;
  return datePart;
}
