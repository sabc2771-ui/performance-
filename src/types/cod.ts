export type DatePreset =
  | 'all'
  | 'today'
  | 'yesterday'
  | 'last2'
  | 'last7'
  | 'thisMonth'
  | 'custom';

export interface DateFilterState {
  preset: DatePreset;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  selectedWeekKey: string; // '' for all weeks, or normalized week key e.g. '1st week'
}

export interface WeekOption {
  key: string;
  label: string;
  order: number;
}

export interface CodRecord {
  id: string;
  rowOrder: number;
  bclId: string;               // Unique driver number
  driverKey: string;           // Canonical grouping key (bclId when present, else driverName)
  driverName: string;
  shift: string;
  platform: string;
  poc: string;
  dateStr: string;             // Formatted DD/MM/YYYY or weekly label e.g. "1st week"
  isoDate: string;             // Normalized YYYY-MM-DD (empty if weekly text label)
  sortKey: string;             // Chronological / natural week sort key
  isPeriodLabel: boolean;      // True for weekly/text labels like "1st week"
  periodKey: string;           // Normalized lowercase label for filtering
  dateObj: Date | null;        // Local midnight Date when calendar date
  uberCod: number;             // Uber collected COD
  boltCod: number;             // Bolt collected COD
  yangoCod: number;            // Yango collected COD
  bclAppCod: number;           // BCL App collected COD
  codAmount: number;           // Total COD collected (AED)
  posAmount: number;           // POS deposit (AED)
  cashDepositedAmount: number; // Cash Deposited (AED)
  depositedAmount: number;     // Total Deposited = posAmount + cashDepositedAmount
  pendingAmount: number;       // Auto-calculated: codAmount - depositedAmount
  trips: number;
  status: string;
  sourceType: 'main' | 'deposit_tab';
}

export interface ColumnMapping {
  bclId: string | null;
  driverName: string | null;
  date: string | null;
  uberCod: string | null;
  boltCod: string | null;
  yangoCod: string | null;
  bclAppCod: string | null;
  codAmount: string | null;
  posAmount: string | null;
  cashDepositedAmount: string | null;
  genericDepositedAmount: string | null;
  pendingColumnInSheet: string | null;
  shift: string | null;
  platform: string | null;
  poc: string | null;
  trips: string | null;
  status: string | null;
}

export interface SchemaValidationResult {
  isValid: boolean;
  missingRequired: string[];
  detectedHeaders: string[];
  mapping: ColumnMapping;
  hasBclIdColumn: boolean;
  hasDepositedColumn: boolean;
  hasPlatformBreakdown: boolean;
}

export interface RawSheetPreview {
  headers: string[];
  rows: string[][];
}

export interface SheetSyncResult {
  spreadsheetId: string;
  spreadsheetTitle: string;
  availableSheets: string[];
  activeSheet: string;
  depositsSheetTab: string | null;
  records: CodRecord[];
  availableWeeks: WeekOption[];
  hasCalendarDates: boolean;
  rawPreview: RawSheetPreview;
  validation: SchemaValidationResult;
  totalRawRows: number;
  invalidDateRows: number;
  latencyMs: number;
  syncedAt: Date;
}

export interface DriverCodSummary {
  driverKey: string;
  bclId: string;
  driverName: string;
  shifts: string[];
  platforms: string[];
  pocs: string[];
  activeDays: number;
  entryCount: number;
  depositEntryCount: number;
  totalTrips: number;
  uberCod: number;
  boltCod: number;
  yangoCod: number;
  bclAppCod: number;
  totalCod: number;           // Total COD collected (AED)
  totalPos: number;           // Total POS (AED)
  totalCashDeposited: number; // Total Cash Deposited (AED)
  totalDeposited: number;     // Total Deposited = totalPos + totalCashDeposited (AED)
  pendingAmount: number;      // Auto-calculated: totalCod - totalDeposited (AED)
  depositProgressPct: number;
  settlementStatus: 'Settled' | 'Pending' | 'Credit';
  avgDailyCod: number;
  highestDayCod: number;
  highestDayDate: string;
  latestDate: string;
}

export type DashboardTab = 'driver' | 'fleet' | 'analytics' | 'system';

export type AutoSyncInterval = 0 | 30 | 60 | 300;
