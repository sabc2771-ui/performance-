import type {
  CodRecord,
  ColumnMapping,
  SchemaValidationResult,
  SheetSyncResult,
  WeekOption,
} from '../types/cod';
import {
  buildPeriodSortKey,
  extractWeekOrder,
  formatDateDDMMYYYY,
  parseSheetDate,
  toIsoDate,
} from '../utils/dateFilters';

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }

  if (/^[a-zA-Z0-9-_]{15,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

function normalizeHeader(header: string): string {
  return header
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function findMatchingHeader(headers: string[], candidates: string[]): string | null {
  const normalizedMap = headers.map((raw) => ({
    raw,
    norm: normalizeHeader(raw),
  }));

  for (const candidate of candidates) {
    const found = normalizedMap.find((h) => h.norm === candidate);
    if (found) return found.raw;
  }

  for (const candidate of candidates) {
    const found = normalizedMap.find((h) => h.norm.includes(candidate));
    if (found) return found.raw;
  }

  return null;
}

function parseNumericCell(value: string | undefined): number {
  if (!value) return 0;
  const trimmed = value.trim();
  const isParenNegative = /^\(.*\)$/.test(trimmed);
  const cleaned = trimmed
    .replace(/aed/gi, '')
    .replace(/,/g, '')
    .replace(/[^\d.-]/g, '')
    .trim();
  if (!cleaned || cleaned === '-') return 0;
  const parsed = Number.parseFloat(cleaned);
  if (!Number.isFinite(parsed)) return 0;
  return isParenNegative ? -Math.abs(parsed) : parsed;
}

export function validateAndMapColumns(rawHeaders: string[]): SchemaValidationResult {
  const cleanHeaders = rawHeaders.filter((h) => h.trim() !== '');

  const uberCod = findMatchingHeader(cleanHeaders, [
    'uber collected cod',
    'uber cod',
    'uber',
  ]);
  const boltCod = findMatchingHeader(cleanHeaders, [
    'bolt collected cod',
    'bolt cod',
    'bolt',
  ]);
  const yangoCod = findMatchingHeader(cleanHeaders, [
    'yango collected cod',
    'yango cod',
    'yango',
  ]);
  const bclAppCod = findMatchingHeader(cleanHeaders, [
    'bcl app collected cod',
    'bcl app cod',
    'bcl app',
  ]);

  const posAmount = findMatchingHeader(cleanHeaders, [
    'pos',
    'pos amount',
    'pos deposit',
    'pos deposited',
  ]);

  const cashDepositedAmount = findMatchingHeader(cleanHeaders, [
    'cash deposited',
    'cash deposit',
    'cash paid',
  ]);

  const codAmount = findMatchingHeader(cleanHeaders, [
    'total cod collected',
    'total cod',
    'cod collected',
    'cod amount',
    'cod aed',
    'cash on delivery',
    'cash collected',
    'net cod',
    'cod',
  ]);

  const usedCols = new Set(
    [
      uberCod,
      boltCod,
      yangoCod,
      bclAppCod,
      posAmount,
      cashDepositedAmount,
      codAmount,
    ].filter((v): v is string => Boolean(v))
  );

  const genericDepositedAmount = findMatchingHeader(
    cleanHeaders.filter((h) => !usedCols.has(h)),
    [
      'deposited amount',
      'amount deposited',
      'cod deposited',
      'deposited',
      'deposit amount',
      'deposit',
      'paid',
      'settled',
    ]
  );

  const mapping: ColumnMapping = {
    bclId: findMatchingHeader(cleanHeaders, [
      'bcl id',
      'bclid',
      'bcl no',
      'bcl number',
      'driver id',
      'unique id',
    ]),
    driverName: findMatchingHeader(cleanHeaders, [
      'driver name',
      'driver',
      'chauffeur name',
      'chauffeur',
      'captain name',
      'captain',
      'name',
    ]),
    date: findMatchingHeader(cleanHeaders, [
      'date',
      'week',
      'period',
      'trip date',
      'shift date',
    ]),
    uberCod,
    boltCod,
    yangoCod,
    bclAppCod,
    codAmount,
    posAmount,
    cashDepositedAmount,
    genericDepositedAmount,
    pendingColumnInSheet: findMatchingHeader(cleanHeaders, [
      'pending cod',
      'pending amount',
      'cod pending',
      'pending',
      'remaining',
      'balance',
      'due',
    ]),
    shift: findMatchingHeader(cleanHeaders, ['shift', 'shift type']),
    platform: findMatchingHeader(cleanHeaders, ['platform', 'app', 'channel']),
    poc: findMatchingHeader(cleanHeaders, [
      'poc',
      'point of contact',
      'supervisor',
      'team lead',
      'manager',
    ]),
    trips: findMatchingHeader(cleanHeaders, ['cod trips', 'total trips', 'trips']),
    status: findMatchingHeader(cleanHeaders, ['status', 'cod status', 'settlement status']),
  };

  const hasPlatformBreakdown = Boolean(
    uberCod || boltCod || yangoCod || bclAppCod
  );
  const hasDepositedColumn = Boolean(
    posAmount || cashDepositedAmount || genericDepositedAmount
  );

  const missingRequired: string[] = [];
  if (!mapping.bclId && !mapping.driverName) {
    missingRequired.push('BCL ID or Driver Name');
  }
  if (!mapping.date) {
    missingRequired.push('Date');
  }
  if (!mapping.codAmount && !hasPlatformBreakdown && !hasDepositedColumn) {
    missingRequired.push('Total COD collected (or Platform COD columns)');
  }

  return {
    isValid: missingRequired.length === 0,
    missingRequired,
    detectedHeaders: cleanHeaders,
    mapping,
    hasBclIdColumn: Boolean(mapping.bclId),
    hasDepositedColumn,
    hasPlatformBreakdown,
  };
}

function detectHeaderRowIndex(rawGrid: string[][]): number {
  const limit = Math.min(rawGrid.length, 10);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < limit; i++) {
    const candidateHeaders = (rawGrid[i] ?? []).map((h) => String(h ?? ''));
    const check = validateAndMapColumns(candidateHeaders);
    const matchedCount = Object.values(check.mapping).filter(Boolean).length;
    const score = (check.isValid ? 100 : 0) + matchedCount;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestIdx;
}

function parseRowsFromGrid(
  rawGrid: string[][],
  sourceType: 'main' | 'deposit_tab'
): {
  records: CodRecord[];
  validation: SchemaValidationResult;
  headers: string[];
  previewRows: string[][];
  totalRawRows: number;
  invalidDateRows: number;
} {
  if (rawGrid.length === 0) {
    return {
      records: [],
      validation: {
        isValid: false,
        missingRequired: ['BCL ID or Driver Name', 'Date', 'Total COD collected'],
        detectedHeaders: [],
        mapping: {
          bclId: null,
          driverName: null,
          date: null,
          uberCod: null,
          boltCod: null,
          yangoCod: null,
          bclAppCod: null,
          codAmount: null,
          posAmount: null,
          cashDepositedAmount: null,
          genericDepositedAmount: null,
          pendingColumnInSheet: null,
          shift: null,
          platform: null,
          poc: null,
          trips: null,
          status: null,
        },
        hasBclIdColumn: false,
        hasDepositedColumn: false,
        hasPlatformBreakdown: false,
      },
      headers: [],
      previewRows: [],
      totalRawRows: 0,
      invalidDateRows: 0,
    };
  }

  const headerRowIdx = detectHeaderRowIndex(rawGrid);
  const rawHeaders = rawGrid[headerRowIdx].map((h) => String(h ?? ''));
  const validation = validateAndMapColumns(rawHeaders);

  const dataRows = rawGrid
    .slice(headerRowIdx + 1)
    .filter((row) => row.some((cell) => String(cell ?? '').trim() !== ''));

  const previewRows = dataRows.map((row) =>
    rawHeaders.map((_, idx) => String(row[idx] ?? '').trim())
  );

  const headerIndex = (colName: string | null): number =>
    colName ? rawHeaders.indexOf(colName) : -1;

  const idxBclId = headerIndex(validation.mapping.bclId);
  const idxDriver = headerIndex(validation.mapping.driverName);
  const idxDate = headerIndex(validation.mapping.date);
  const idxUber = headerIndex(validation.mapping.uberCod);
  const idxBolt = headerIndex(validation.mapping.boltCod);
  const idxYango = headerIndex(validation.mapping.yangoCod);
  const idxBclApp = headerIndex(validation.mapping.bclAppCod);
  const idxCod = headerIndex(validation.mapping.codAmount);
  const idxPos = headerIndex(validation.mapping.posAmount);
  const idxCashDep = headerIndex(validation.mapping.cashDepositedAmount);
  const idxGenericDep = headerIndex(validation.mapping.genericDepositedAmount);
  const idxShift = headerIndex(validation.mapping.shift);
  const idxPlatform = headerIndex(validation.mapping.platform);
  const idxPoc = headerIndex(validation.mapping.poc);
  const idxTrips = headerIndex(validation.mapping.trips);
  const idxStatus = headerIndex(validation.mapping.status);

  const records: CodRecord[] = [];
  let invalidDateRows = 0;
  let lastValidDateToken: {
    dateObj: Date | null;
    dateStr: string;
    isoDate: string;
    isPeriodLabel: boolean;
    periodKey: string;
  } | null = null;

  if (validation.isValid) {
    dataRows.forEach((row, i) => {
      const bclId = idxBclId >= 0 ? String(row[idxBclId] ?? '').trim() : '';
      const rawDriverName = idxDriver >= 0 ? String(row[idxDriver] ?? '').trim() : '';

      // Skip sheet footer Total / Grand Total summary rows
      if (!bclId && /^(grand\s*)?total$/i.test(rawDriverName)) return;

      const driverName = rawDriverName || (bclId ? `Driver ${bclId}` : '');
      if (!driverName && !bclId) return;

      const driverKey = bclId || driverName.toLowerCase();

      const rawDateVal = idxDate >= 0 ? String(row[idxDate] ?? '').trim() : '';

      let dateObj: Date | null = null;
      let dateStr = '';
      let isoDate = '';
      let isPeriodLabel = false;
      let periodKey = '';

      if (rawDateVal) {
        const parsed = parseSheetDate(rawDateVal);
        if (parsed) {
          dateObj = parsed;
          dateStr = formatDateDDMMYYYY(parsed);
          isoDate = toIsoDate(parsed);
          isPeriodLabel = false;
          periodKey = '';
        } else {
          // Weekly / text period label (e.g., "1st week", "2nd week", "Week 1")
          dateObj = null;
          dateStr = rawDateVal;
          isoDate = '';
          isPeriodLabel = true;
          periodKey = rawDateVal.toLowerCase().replace(/\s+/g, ' ').trim();
        }
        lastValidDateToken = { dateObj, dateStr, isoDate, isPeriodLabel, periodKey };
      } else if (lastValidDateToken) {
        // Carry forward date/week for vertically merged cells
        dateObj = lastValidDateToken.dateObj;
        dateStr = lastValidDateToken.dateStr;
        isoDate = lastValidDateToken.isoDate;
        isPeriodLabel = lastValidDateToken.isPeriodLabel;
        periodKey = lastValidDateToken.periodKey;
      } else {
        dateStr = 'Unspecified';
        isPeriodLabel = true;
        periodKey = 'unspecified';
        invalidDateRows += 1;
      }

      const sortKey = isPeriodLabel
        ? buildPeriodSortKey(dateStr, i)
        : `${isoDate}-${String(i).padStart(6, '0')}`;

      const uberCod = idxUber >= 0 ? parseNumericCell(row[idxUber]) : 0;
      const boltCod = idxBolt >= 0 ? parseNumericCell(row[idxBolt]) : 0;
      const yangoCod = idxYango >= 0 ? parseNumericCell(row[idxYango]) : 0;
      const bclAppCod = idxBclApp >= 0 ? parseNumericCell(row[idxBclApp]) : 0;
      const platformSum = uberCod + boltCod + yangoCod + bclAppCod;

      const rawCodCell = idxCod >= 0 ? String(row[idxCod] ?? '').trim() : '';
      let codAmount = rawCodCell ? parseNumericCell(rawCodCell) : platformSum;

      const posAmount = idxPos >= 0 ? parseNumericCell(row[idxPos]) : 0;
      let cashDepositedAmount =
        idxCashDep >= 0 ? parseNumericCell(row[idxCashDep]) : 0;

      let depositedAmount =
        idxPos >= 0 || idxCashDep >= 0
          ? posAmount + cashDepositedAmount
          : idxGenericDep >= 0
          ? parseNumericCell(row[idxGenericDep])
          : 0;

      if (sourceType === 'deposit_tab' && depositedAmount === 0 && codAmount > 0) {
        cashDepositedAmount = codAmount;
        depositedAmount = codAmount;
        codAmount = 0;
      }

      const pendingAmount = codAmount - depositedAmount;

      const activePlatforms: string[] = [];
      if (uberCod > 0) activePlatforms.push('Uber');
      if (boltCod > 0) activePlatforms.push('Bolt');
      if (yangoCod > 0) activePlatforms.push('Yango');
      if (bclAppCod > 0) activePlatforms.push('BCL App');

      const shift =
        idxShift >= 0 ? String(row[idxShift] ?? '').trim() || 'Standard' : 'Standard';
      const platform =
        idxPlatform >= 0
          ? String(row[idxPlatform] ?? '').trim() || 'General'
          : activePlatforms.length > 0
          ? activePlatforms.join(', ')
          : 'General';
      const poc = idxPoc >= 0 ? String(row[idxPoc] ?? '').trim() : '';
      const trips =
        idxTrips >= 0 ? Math.max(0, Math.round(parseNumericCell(row[idxTrips]))) : 0;
      const status = idxStatus >= 0 ? String(row[idxStatus] ?? '').trim() : '';

      records.push({
        id: `${sourceType}-${i}-${driverKey}-${dateStr}`,
        rowOrder: i,
        bclId: bclId || '—',
        driverKey,
        driverName,
        shift,
        platform,
        poc,
        dateStr,
        isoDate,
        sortKey,
        isPeriodLabel,
        periodKey,
        dateObj,
        uberCod,
        boltCod,
        yangoCod,
        bclAppCod,
        codAmount,
        posAmount,
        cashDepositedAmount,
        depositedAmount,
        pendingAmount,
        trips,
        status,
        sourceType,
      });
    });
  }

  return {
    records,
    validation,
    headers: rawHeaders.map((h) => h.trim()),
    previewRows,
    totalRawRows: dataRows.length,
    invalidDateRows,
  };
}

interface ServerSyncPayload {
  spreadsheetId: string;
  title: string;
  sheets: string[];
  activeSheet: string;
  depositSheet: string | null;
  grids: Record<string, string[][]>;
  error?: string;
}

export async function syncCodFromGoogleSheet(
  spreadsheetId: string,
  preferredSheet?: string,
  preferredDepositSheet?: string
): Promise<SheetSyncResult> {
  const startTime = performance.now();

  const params = new URLSearchParams({ spreadsheetId });
  if (preferredSheet) params.set('sheet', preferredSheet);
  if (preferredDepositSheet) params.set('depositSheet', preferredDepositSheet);

  const res = await fetch(`/api/sheets/sync?${params.toString()}`, {
    method: 'GET',
    cache: 'no-store',
  });

  const payload = (await res.json().catch(() => ({}))) as Partial<ServerSyncPayload>;

  if (!res.ok) {
    throw new Error(
      payload.error || `Failed to sync Google Sheet (status ${res.status}).`
    );
  }

  const sheets = payload.sheets ?? [];
  const activeSheet = payload.activeSheet || sheets[0] || 'Sheet1';
  const grids = payload.grids ?? {};
  const mainGrid = grids[activeSheet] ?? [];
  const mainParsed = parseRowsFromGrid(mainGrid, 'main');

  let combinedRecords = [...mainParsed.records];
  let depositsSheetTab: string | null = null;
  let totalRawRows = mainParsed.totalRawRows;
  let invalidDateRows = mainParsed.invalidDateRows;
  let hasDepositedColumn = mainParsed.validation.hasDepositedColumn;

  const shouldUseDepositTab =
    payload.depositSheet &&
    payload.depositSheet !== activeSheet &&
    (!mainParsed.validation.hasDepositedColumn || Boolean(preferredDepositSheet)) &&
    Boolean(grids[payload.depositSheet]);

  if (shouldUseDepositTab && payload.depositSheet) {
    const depParsed = parseRowsFromGrid(
      grids[payload.depositSheet],
      'deposit_tab'
    );
    if (depParsed.records.length > 0) {
      const nameByBclId = new Map<string, string>();
      for (const r of mainParsed.records) {
        if (r.bclId && r.bclId !== '—' && r.driverName) {
          nameByBclId.set(r.bclId, r.driverName);
        }
      }
      const enrichedDepositRecords = depParsed.records.map((dr) => {
        if (dr.bclId !== '—' && nameByBclId.has(dr.bclId)) {
          return {
            ...dr,
            driverName: nameByBclId.get(dr.bclId) || dr.driverName,
          };
        }
        return dr;
      });

      combinedRecords = [...combinedRecords, ...enrichedDepositRecords];
      depositsSheetTab = payload.depositSheet;
      totalRawRows += depParsed.totalRawRows;
      invalidDateRows += depParsed.invalidDateRows;
      hasDepositedColumn = true;
    }
  }

  // Collect all unique weekly/period labels in natural order (1st week, 2nd week, ...)
  const weekMap = new Map<string, WeekOption>();
  let hasCalendarDates = false;
  for (const r of combinedRecords) {
    if (!r.isPeriodLabel && r.isoDate) {
      hasCalendarDates = true;
    }
    if (r.isPeriodLabel && r.periodKey && r.periodKey !== 'unspecified') {
      if (!weekMap.has(r.periodKey)) {
        weekMap.set(r.periodKey, {
          key: r.periodKey,
          label: r.dateStr,
          order: extractWeekOrder(r.dateStr),
        });
      }
    }
  }

  const availableWeeks = Array.from(weekMap.values()).sort(
    (a, b) => a.order - b.order || a.label.localeCompare(b.label)
  );

  const latencyMs = Math.round(performance.now() - startTime);

  return {
    spreadsheetId,
    spreadsheetTitle: payload.title || 'Black Coat COD Sheet',
    availableSheets: sheets,
    activeSheet,
    depositsSheetTab,
    records: combinedRecords,
    availableWeeks,
    hasCalendarDates,
    rawPreview: {
      headers: mainParsed.headers,
      rows: mainParsed.previewRows,
    },
    validation: {
      ...mainParsed.validation,
      hasDepositedColumn,
    },
    totalRawRows,
    invalidDateRows,
    latencyMs,
    syncedAt: new Date(),
  };
}
