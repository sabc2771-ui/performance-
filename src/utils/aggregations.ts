import type { CodRecord, DriverCodSummary } from '../types/cod';

export function buildDriverSummaries(records: CodRecord[]): DriverCodSummary[] {
  const byDriver = new Map<string, CodRecord[]>();

  for (const rec of records) {
    const key = rec.driverKey || rec.bclId || rec.driverName;
    const existing = byDriver.get(key);
    if (existing) {
      existing.push(rec);
    } else {
      byDriver.set(key, [rec]);
    }
  }

  const summaries: DriverCodSummary[] = [];

  for (const [driverKey, rows] of byDriver.entries()) {
    const shiftsSet = new Set<string>();
    const platformsSet = new Set<string>();
    const pocsSet = new Set<string>();
    const periodCodTotals = new Map<string, { cod: number; dateStr: string }>();

    let bclId = '—';
    let driverName = '';
    let uberCod = 0;
    let boltCod = 0;
    let yangoCod = 0;
    let bclAppCod = 0;
    let totalCod = 0;
    let totalPos = 0;
    let totalCashDeposited = 0;
    let totalDeposited = 0;
    let totalTrips = 0;
    let depositEntryCount = 0;
    let latestSortKey = '';
    let latestDateStr = '';

    for (const r of rows) {
      if (r.bclId && r.bclId !== '—') bclId = r.bclId;
      if (r.driverName && (!driverName || !r.driverName.startsWith('Driver '))) {
        driverName = r.driverName;
      }

      if (r.shift) shiftsSet.add(r.shift);
      if (r.uberCod > 0) platformsSet.add('Uber');
      if (r.boltCod > 0) platformsSet.add('Bolt');
      if (r.yangoCod > 0) platformsSet.add('Yango');
      if (r.bclAppCod > 0) platformsSet.add('BCL App');
      if (
        r.uberCod === 0 &&
        r.boltCod === 0 &&
        r.yangoCod === 0 &&
        r.bclAppCod === 0 &&
        r.platform
      ) {
        platformsSet.add(r.platform);
      }
      if (r.poc) pocsSet.add(r.poc);

      uberCod += r.uberCod;
      boltCod += r.boltCod;
      yangoCod += r.yangoCod;
      bclAppCod += r.bclAppCod;
      totalCod += r.codAmount;
      totalPos += r.posAmount;
      totalCashDeposited += r.cashDepositedAmount;
      totalDeposited += r.depositedAmount;
      totalTrips += r.trips;
      if (r.depositedAmount > 0) depositEntryCount += 1;

      if (r.sortKey >= latestSortKey) {
        latestSortKey = r.sortKey;
        latestDateStr = r.dateStr;
      }

      const periodBucket = r.isPeriodLabel
        ? `period:${r.periodKey || r.dateStr}`
        : `date:${r.isoDate}`;

      if (r.codAmount > 0 || r.sourceType === 'main') {
        const prev = periodCodTotals.get(periodBucket);
        if (prev) {
          prev.cod += r.codAmount;
        } else {
          periodCodTotals.set(periodBucket, { cod: r.codAmount, dateStr: r.dateStr });
        }
      }
    }

    const activeDays = periodCodTotals.size;
    let highestDayCod = 0;
    let highestDayDate = '';

    for (const entry of periodCodTotals.values()) {
      if (entry.cod >= highestDayCod) {
        highestDayCod = entry.cod;
        highestDayDate = entry.dateStr;
      }
    }

    const pendingAmount = totalCod - totalDeposited;
    const depositProgressPct =
      totalCod > 0
        ? Math.min(100, Math.max(0, (totalDeposited / totalCod) * 100))
        : totalDeposited > 0
        ? 100
        : 0;

    const settlementStatus: DriverCodSummary['settlementStatus'] =
      pendingAmount > 0.01
        ? 'Pending'
        : pendingAmount < -0.01
        ? 'Credit'
        : 'Settled';

    summaries.push({
      driverKey,
      bclId,
      driverName: driverName || `Driver ${bclId}`,
      shifts: Array.from(shiftsSet).sort(),
      platforms: Array.from(platformsSet),
      pocs: Array.from(pocsSet).sort(),
      activeDays,
      entryCount: rows.length,
      depositEntryCount,
      totalTrips,
      uberCod,
      boltCod,
      yangoCod,
      bclAppCod,
      totalCod,
      totalPos,
      totalCashDeposited,
      totalDeposited,
      pendingAmount,
      depositProgressPct,
      settlementStatus,
      avgDailyCod: activeDays > 0 ? totalCod / activeDays : 0,
      highestDayCod,
      highestDayDate,
      latestDate: latestDateStr,
    });
  }

  return summaries.sort((a, b) => b.pendingAmount - a.pendingAmount || b.totalCod - a.totalCod);
}
