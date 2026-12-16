import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type { CodRecord, DriverCodSummary } from '../types/cod';
import { formatAed, toIsoDate } from './dateFilters';

function sanitizeFileName(name: string): string {
  return name.trim().replace(/[^a-zA-Z0-9_-]+/g, '_');
}

export function exportDriverCodPdf(
  summary: DriverCodSummary,
  records: CodRecord[],
  dateRangeLabel: string,
  hasPlatformBreakdown: boolean
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(12, 14, 18);
  doc.rect(0, 0, pageWidth, 88, 'F');
  doc.setFillColor(212, 175, 55);
  doc.rect(0, 86, pageWidth, 2.5, 'F');

  doc.setTextColor(212, 175, 55);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('BLACK COAT LIMOUSINE', 40, 38);

  doc.setTextColor(240, 242, 245);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text('Driver COD & Deposit Settlement Statement', 40, 58);

  doc.setTextColor(180, 186, 196);
  doc.setFontSize(9);
  doc.text(`Period: ${dateRangeLabel}`, pageWidth - 40, 38, { align: 'right' });
  doc.text(`Generated: ${new Date().toLocaleString('en-AE')}`, pageWidth - 40, 54, {
    align: 'right',
  });

  doc.setTextColor(20, 24, 32);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`Driver: ${summary.driverName}   (BCL ID: ${summary.bclId})`, 40, 118);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(80, 88, 102);
  doc.text(
    `Status: ${summary.settlementStatus} (${summary.depositProgressPct.toFixed(1)}% deposited)   |   Active Days: ${summary.activeDays}`,
    40,
    136
  );

  const kpiRows = [
    ['BCL ID (Unique Number)', summary.bclId],
    ...(hasPlatformBreakdown
      ? [
          ['Uber Collected COD', formatAed(summary.uberCod)],
          ['Bolt Collected COD', formatAed(summary.boltCod)],
          ['Yango Collected COD', formatAed(summary.yangoCod)],
          ['BCL App Collected COD', formatAed(summary.bclAppCod)],
        ]
      : []),
    ['Total COD Collected (AED)', formatAed(summary.totalCod)],
    ['POS Deposited (AED)', formatAed(summary.totalPos)],
    ['Cash Deposited (AED)', formatAed(summary.totalCashDeposited)],
    ['Total Deposited (POS + Cash)', formatAed(summary.totalDeposited)],
    ['Pending Balance (AED)', formatAed(summary.pendingAmount)],
  ];

  autoTable(doc, {
    startY: 150,
    head: [['COD & Deposit Summary', 'Amount']],
    body: kpiRows,
    theme: 'grid',
    headStyles: {
      fillColor: [22, 25, 32],
      textColor: [212, 175, 55],
      fontStyle: 'bold',
    },
    styles: {
      fontSize: 9.5,
      cellPadding: 5.5,
    },
    columnStyles: {
      1: { halign: 'right', fontStyle: 'bold' },
    },
  });

  const sortedRecords = [...records].sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  const detailHead = hasPlatformBreakdown
    ? [
        'Date',
        'BCL ID',
        'Uber COD',
        'Bolt COD',
        'Yango COD',
        'BCL App COD',
        'Total COD',
        'POS',
        'Cash Deposited',
        'Pending (AED)',
      ]
    : ['Date', 'BCL ID', 'Total COD', 'POS', 'Cash Deposited', 'Total Deposited', 'Pending (AED)'];

  const detailBody = sortedRecords.map((r) =>
    hasPlatformBreakdown
      ? [
          r.dateStr,
          r.bclId,
          formatAed(r.uberCod),
          formatAed(r.boltCod),
          formatAed(r.yangoCod),
          formatAed(r.bclAppCod),
          formatAed(r.codAmount),
          formatAed(r.posAmount),
          formatAed(r.cashDepositedAmount),
          formatAed(r.pendingAmount),
        ]
      : [
          r.dateStr,
          r.bclId,
          formatAed(r.codAmount),
          formatAed(r.posAmount),
          formatAed(r.cashDepositedAmount),
          formatAed(r.depositedAmount),
          formatAed(r.pendingAmount),
        ]
  );

  const afterKpiY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 320;

  autoTable(doc, {
    startY: afterKpiY + 18,
    head: [detailHead],
    body: detailBody,
    theme: 'striped',
    headStyles: {
      fillColor: [22, 25, 32],
      textColor: [248, 250, 252],
      fontStyle: 'bold',
    },
    styles: {
      fontSize: 8,
      cellPadding: 4.5,
    },
  });

  const fileDate = toIsoDate(new Date());
  const idPart = summary.bclId !== '—' ? `${sanitizeFileName(summary.bclId)}_` : '';
  doc.save(`COD_Report_${idPart}${sanitizeFileName(summary.driverName)}_${fileDate}.pdf`);
}

export function exportDriverCodExcel(
  summary: DriverCodSummary,
  records: CodRecord[],
  dateRangeLabel: string,
  hasPlatformBreakdown: boolean
): void {
  const wb = XLSX.utils.book_new();

  const summarySheetData = [
    ['Black Coat Limousine — Driver COD & Deposit Statement'],
    ['Period', dateRangeLabel],
    ['BCL ID', summary.bclId],
    ['Driver Name', summary.driverName],
    ['Active Days', summary.activeDays],
    ...(hasPlatformBreakdown
      ? [
          ['Uber Collected COD (AED)', Number(summary.uberCod.toFixed(2))],
          ['Bolt Collected COD (AED)', Number(summary.boltCod.toFixed(2))],
          ['Yango Collected COD (AED)', Number(summary.yangoCod.toFixed(2))],
          ['BCL App Collected COD (AED)', Number(summary.bclAppCod.toFixed(2))],
        ]
      : []),
    ['Total COD Collected (AED)', Number(summary.totalCod.toFixed(2))],
    ['POS Deposited (AED)', Number(summary.totalPos.toFixed(2))],
    ['Cash Deposited (AED)', Number(summary.totalCashDeposited.toFixed(2))],
    ['Total Deposited (POS + Cash) (AED)', Number(summary.totalDeposited.toFixed(2))],
    ['Pending Balance (AED)', Number(summary.pendingAmount.toFixed(2))],
    ['Settlement Status', summary.settlementStatus],
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summarySheetData);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'COD Summary');

  const sortedRecords = [...records].sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  const detailRows = sortedRecords.map((r) => {
    const row: Record<string, string | number> = {
      Date: r.dateStr,
      'BCL ID': r.bclId,
      'Driver Name': r.driverName,
    };
    if (hasPlatformBreakdown) {
      row['Uber collected COD'] = Number(r.uberCod.toFixed(2));
      row['Bolt collected COD'] = Number(r.boltCod.toFixed(2));
      row['Yango collected COD'] = Number(r.yangoCod.toFixed(2));
      row['BCL App collected COD'] = Number(r.bclAppCod.toFixed(2));
    }
    row['Total COD collected'] = Number(r.codAmount.toFixed(2));
    row['POS'] = Number(r.posAmount.toFixed(2));
    row['Cash Deposited'] = Number(r.cashDepositedAmount.toFixed(2));
    row['Total Deposited'] = Number(r.depositedAmount.toFixed(2));
    row['Pending (AED)'] = Number(r.pendingAmount.toFixed(2));
    return row;
  });

  const wsLedger = XLSX.utils.json_to_sheet(detailRows);
  XLSX.utils.book_append_sheet(wb, wsLedger, 'Daily COD Ledger');

  const fileDate = toIsoDate(new Date());
  const idPart = summary.bclId !== '—' ? `${sanitizeFileName(summary.bclId)}_` : '';
  XLSX.writeFile(wb, `COD_Report_${idPart}${sanitizeFileName(summary.driverName)}_${fileDate}.xlsx`);
}

export function exportFleetCodPdf(
  summaries: DriverCodSummary[],
  dateRangeLabel: string,
  hasPlatformBreakdown: boolean
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(12, 14, 18);
  doc.rect(0, 0, pageWidth, 86, 'F');
  doc.setFillColor(212, 175, 55);
  doc.rect(0, 84, pageWidth, 2.5, 'F');

  doc.setTextColor(212, 175, 55);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('BLACK COAT LIMOUSINE — FLEET COD & DEPOSIT REPORT', 40, 38);

  doc.setTextColor(240, 242, 245);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const totalCod = summaries.reduce((acc, s) => acc + s.totalCod, 0);
  const totalDeposited = summaries.reduce((acc, s) => acc + s.totalDeposited, 0);
  const totalPending = summaries.reduce((acc, s) => acc + s.pendingAmount, 0);
  doc.text(
    `Drivers: ${summaries.length}  |  Total COD: ${formatAed(totalCod)}  |  Deposited: ${formatAed(totalDeposited)}  |  Pending: ${formatAed(totalPending)}  |  ${dateRangeLabel}`,
    40,
    58
  );

  const head = hasPlatformBreakdown
    ? [
        'BCL ID',
        'Driver Name',
        'Uber',
        'Bolt',
        'Yango',
        'BCL App',
        'Total COD',
        'POS',
        'Cash Dep.',
        'Pending (AED)',
        'Status',
      ]
    : ['BCL ID', 'Driver Name', 'Total COD', 'POS', 'Cash Deposited', 'Total Deposited', 'Pending (AED)', 'Status'];

  const body = summaries.map((s) =>
    hasPlatformBreakdown
      ? [
          s.bclId,
          s.driverName,
          formatAed(s.uberCod),
          formatAed(s.boltCod),
          formatAed(s.yangoCod),
          formatAed(s.bclAppCod),
          formatAed(s.totalCod),
          formatAed(s.totalPos),
          formatAed(s.totalCashDeposited),
          formatAed(s.pendingAmount),
          s.settlementStatus,
        ]
      : [
          s.bclId,
          s.driverName,
          formatAed(s.totalCod),
          formatAed(s.totalPos),
          formatAed(s.totalCashDeposited),
          formatAed(s.totalDeposited),
          formatAed(s.pendingAmount),
          s.settlementStatus,
        ]
  );

  autoTable(doc, {
    startY: 106,
    head: [head],
    body,
    theme: 'striped',
    headStyles: {
      fillColor: [22, 25, 32],
      textColor: [212, 175, 55],
      fontStyle: 'bold',
    },
    styles: {
      fontSize: 8,
      cellPadding: 4.5,
    },
  });

  doc.save(`Fleet_COD_Deposit_Summary_${toIsoDate(new Date())}.pdf`);
}

export function exportFleetCodExcel(
  summaries: DriverCodSummary[],
  hasPlatformBreakdown: boolean
): void {
  const wb = XLSX.utils.book_new();
  const rows = summaries.map((s) => {
    const row: Record<string, string | number> = {
      'BCL ID': s.bclId,
      'Driver Name': s.driverName,
      'Active Days': s.activeDays,
    };
    if (hasPlatformBreakdown) {
      row['Uber collected COD'] = Number(s.uberCod.toFixed(2));
      row['Bolt collected COD'] = Number(s.boltCod.toFixed(2));
      row['Yango collected COD'] = Number(s.yangoCod.toFixed(2));
      row['BCL App collected COD'] = Number(s.bclAppCod.toFixed(2));
    }
    row['Total COD collected'] = Number(s.totalCod.toFixed(2));
    row['POS'] = Number(s.totalPos.toFixed(2));
    row['Cash Deposited'] = Number(s.totalCashDeposited.toFixed(2));
    row['Total Deposited (POS + Cash)'] = Number(s.totalDeposited.toFixed(2));
    row['Pending Balance (AED)'] = Number(s.pendingAmount.toFixed(2));
    row['Settlement Status'] = s.settlementStatus;
    return row;
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Fleet COD & Deposits');
  XLSX.writeFile(wb, `Fleet_COD_Deposit_Summary_${toIsoDate(new Date())}.xlsx`);
}
