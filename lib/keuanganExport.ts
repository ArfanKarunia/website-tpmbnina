import ExcelJS from "exceljs";
import {
  classifyPmbExpense,
  computeEnvelopes,
  pmbEnvelopeKey,
  type EnvelopeTransfer,
} from "./envelope";

export interface KeuanganExportTransaction {
  id: string;
  date: string;
  created_at?: string;
  description: string;
  category: string;
  amount: number;
  quantity?: number;
  type: "in" | "out";
  payment_method?: string | null;
}

export interface KeuanganExportSplit {
  category_name: string;
  percentage: number;
}

export type PaymentMethod = "CASH" | "QRIS" | "BPJS" | "BKKBN";
export type PatientGroup = "Umum (BP)" | "KIA - BPJS" | "KIA - Non BPJS" | "KB";

export const PAYMENT_METHODS: PaymentMethod[] = ["CASH", "QRIS", "BPJS", "BKKBN"];
export const PATIENT_GROUPS: PatientGroup[] = [
  "Umum (BP)",
  "KIA - BPJS",
  "KIA - Non BPJS",
  "KB",
];

const METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Tunai",
  QRIS: "QRIS",
  BPJS: "BPJS",
  BKKBN: "BKKBN",
};

export function getExportPaymentMethod(
  transaction: KeuanganExportTransaction
): PaymentMethod {
  const raw = (transaction.payment_method || "").toUpperCase();
  if (raw === "QRIS" || raw === "BPJS" || raw === "BKKBN") return raw;
  const description = transaction.description || "";
  if (description.includes("[QRIS]")) return "QRIS";
  if (description.includes("[BPJS]")) return "BPJS";
  if (description.includes("[BKKBN]")) return "BKKBN";
  return "CASH";
}

export function parsePatientTransaction(description: string): {
  name: string;
  group: PatientGroup;
} | null {
  const match = (description || "").match(/(?:Jasa|Obat):\s*(.*?)\s*\(/i);
  if (!match) return null;

  let group: PatientGroup | null = null;
  if (description.includes("(Umum (BP))")) group = "Umum (BP)";
  else if (description.includes("(KIA - BPJS)")) group = "KIA - BPJS";
  else if (description.includes("(KIA - Non BPJS)")) group = "KIA - Non BPJS";
  else if (description.includes("(KB)")) group = "KB";
  if (!group) return null;

  return { name: match[1].trim(), group };
}

const normalizeName = (name: string) => name.trim().replace(/\s+/g, " ").toUpperCase();
const amountOf = (transaction: KeuanganExportTransaction) =>
  Number(transaction.amount) || 0;

export interface PatientGroupSummary {
  group: PatientGroup;
  visits: number;
  uniquePatients: number;
  income: number;
  byMethod: Record<PaymentMethod, number>;
}

export interface DailyFinanceSummary {
  date: string;
  visitsByGroup: Record<PatientGroup, number>;
  totalKiaVisits: number;
  totalNonKiaVisits: number;
  totalVisits: number;
  incomeByMethod: Record<PaymentMethod, number>;
  expenseByMethod: Record<PaymentMethod, number>;
  income: number;
  expense: number;
  balance: number;
  cashBalance: number;
  nonCashBalance: number;
}

export interface KeuanganExportSummary {
  income: number;
  expense: number;
  balance: number;
  incomeByMethod: Record<PaymentMethod, number>;
  expenseByMethod: Record<PaymentMethod, number>;
  incomeCountByMethod: Record<PaymentMethod, number>;
  expenseCountByMethod: Record<PaymentMethod, number>;
  nonCashIncome: number;
  nonCashExpense: number;
  cashBalance: number;
  nonCashBalance: number;
  patientGroups: PatientGroupSummary[];
  totalKiaVisits: number;
  totalNonKiaVisits: number;
  totalVisits: number;
  uniquePatients: number;
  patientIncome: number;
  otherIncome: number;
  expenseByCategory: { category: string; count: number; amount: number }[];
  daily: DailyFinanceSummary[];
}

const emptyMethodTotals = (): Record<PaymentMethod, number> => ({
  CASH: 0,
  QRIS: 0,
  BPJS: 0,
  BKKBN: 0,
});

const emptyGroupVisits = (): Record<PatientGroup, number> => ({
  "Umum (BP)": 0,
  "KIA - BPJS": 0,
  "KIA - Non BPJS": 0,
  KB: 0,
});

function dateRange(startDate: string, endDate: string): string[] {
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
    return [];
  }
  const days = Math.floor((end.getTime() - start.getTime()) / 86400000) + 1;
  // Rentang sangat panjang cukup menampilkan tanggal yang ada transaksi,
  // agar file tidak dipenuhi ribuan baris kosong.
  if (days > 366) return [];
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(start.getTime() + index * 86400000);
    return date.toISOString().slice(0, 10);
  });
}

export function summarizeKeuangan(
  transactions: KeuanganExportTransaction[],
  startDate: string,
  endDate: string
): KeuanganExportSummary {
  const incomeByMethod = emptyMethodTotals();
  const expenseByMethod = emptyMethodTotals();
  const incomeCountByMethod = emptyMethodTotals();
  const expenseCountByMethod = emptyMethodTotals();
  const expenseCategoryMap = new Map<string, { count: number; amount: number }>();

  const visitKeysByGroup = new Map<PatientGroup, Set<string>>(
    PATIENT_GROUPS.map((group) => [group, new Set<string>()])
  );
  const uniqueByGroup = new Map<PatientGroup, Set<string>>(
    PATIENT_GROUPS.map((group) => [group, new Set<string>()])
  );
  const allUniquePatients = new Set<string>();
  const groupIncome = new Map<PatientGroup, number>(
    PATIENT_GROUPS.map((group) => [group, 0])
  );
  const groupIncomeByMethod = new Map<PatientGroup, Record<PaymentMethod, number>>(
    PATIENT_GROUPS.map((group) => [group, emptyMethodTotals()])
  );

  let income = 0;
  let expense = 0;
  let patientIncome = 0;

  const dailyMap = new Map<string, DailyFinanceSummary>();
  const ensureDaily = (date: string) => {
    if (!dailyMap.has(date)) {
      dailyMap.set(date, {
        date,
        visitsByGroup: emptyGroupVisits(),
        totalKiaVisits: 0,
        totalNonKiaVisits: 0,
        totalVisits: 0,
        incomeByMethod: emptyMethodTotals(),
        expenseByMethod: emptyMethodTotals(),
        income: 0,
        expense: 0,
        balance: 0,
        cashBalance: 0,
        nonCashBalance: 0,
      });
    }
    return dailyMap.get(date)!;
  };
  dateRange(startDate, endDate).forEach(ensureDaily);

  const dailyVisitKeys = new Set<string>();

  for (const transaction of transactions) {
    const amount = amountOf(transaction);
    const method = getExportPaymentMethod(transaction);
    const daily = ensureDaily(transaction.date);

    if (transaction.type === "in") {
      income += amount;
      incomeByMethod[method] += amount;
      incomeCountByMethod[method] += 1;
      daily.income += amount;
      daily.incomeByMethod[method] += amount;

      const patient = parsePatientTransaction(transaction.description);
      if (patient) {
        patientIncome += amount;
        groupIncome.set(patient.group, (groupIncome.get(patient.group) || 0) + amount);
        groupIncomeByMethod.get(patient.group)![method] += amount;

        const normalized = normalizeName(patient.name);
        uniqueByGroup.get(patient.group)!.add(normalized);
        allUniquePatients.add(normalized);

        const visitKey = `${transaction.date}|${patient.group}|${normalized}`;
        visitKeysByGroup.get(patient.group)!.add(visitKey);
        if (!dailyVisitKeys.has(visitKey)) {
          dailyVisitKeys.add(visitKey);
          daily.visitsByGroup[patient.group] += 1;
        }
      }
    } else {
      expense += amount;
      expenseByMethod[method] += amount;
      expenseCountByMethod[method] += 1;
      daily.expense += amount;
      daily.expenseByMethod[method] += amount;

      const category = transaction.category || "Tanpa Kategori";
      const current = expenseCategoryMap.get(category) || { count: 0, amount: 0 };
      current.count += 1;
      current.amount += amount;
      expenseCategoryMap.set(category, current);
    }
  }

  const daily = Array.from(dailyMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((item) => {
      const totalKiaVisits =
        item.visitsByGroup["KIA - BPJS"] + item.visitsByGroup["KIA - Non BPJS"];
      const totalNonKiaVisits =
        item.visitsByGroup["Umum (BP)"] + item.visitsByGroup.KB;
      const nonCashIncome =
        item.incomeByMethod.QRIS + item.incomeByMethod.BPJS + item.incomeByMethod.BKKBN;
      const nonCashExpense =
        item.expenseByMethod.QRIS + item.expenseByMethod.BPJS + item.expenseByMethod.BKKBN;
      return {
        ...item,
        totalKiaVisits,
        totalNonKiaVisits,
        totalVisits: totalKiaVisits + totalNonKiaVisits,
        balance: item.income - item.expense,
        cashBalance: item.incomeByMethod.CASH - item.expenseByMethod.CASH,
        nonCashBalance: nonCashIncome - nonCashExpense,
      };
    });

  const patientGroups = PATIENT_GROUPS.map((group) => ({
    group,
    visits: visitKeysByGroup.get(group)!.size,
    uniquePatients: uniqueByGroup.get(group)!.size,
    income: groupIncome.get(group) || 0,
    byMethod: groupIncomeByMethod.get(group)!,
  }));
  const totalKiaVisits =
    patientGroups[1].visits + patientGroups[2].visits;
  const totalNonKiaVisits =
    patientGroups[0].visits + patientGroups[3].visits;
  const nonCashIncome = incomeByMethod.QRIS + incomeByMethod.BPJS + incomeByMethod.BKKBN;
  const nonCashExpense =
    expenseByMethod.QRIS + expenseByMethod.BPJS + expenseByMethod.BKKBN;

  return {
    income,
    expense,
    balance: income - expense,
    incomeByMethod,
    expenseByMethod,
    incomeCountByMethod,
    expenseCountByMethod,
    nonCashIncome,
    nonCashExpense,
    cashBalance: incomeByMethod.CASH - expenseByMethod.CASH,
    nonCashBalance: nonCashIncome - nonCashExpense,
    patientGroups,
    totalKiaVisits,
    totalNonKiaVisits,
    totalVisits: totalKiaVisits + totalNonKiaVisits,
    uniquePatients: allUniquePatients.size,
    patientIncome,
    otherIncome: income - patientIncome,
    expenseByCategory: Array.from(expenseCategoryMap.entries())
      .map(([category, value]) => ({ category, ...value }))
      .sort((a, b) => b.amount - a.amount),
    daily,
  };
}

const COLORS = {
  pink: "EC4899",
  pinkDark: "BE185D",
  pinkLight: "FDF2F8",
  blue: "2563EB",
  blueLight: "EFF6FF",
  green: "059669",
  greenLight: "ECFDF5",
  red: "DC2626",
  redLight: "FEF2F2",
  gray: "475569",
  grayLight: "F1F5F9",
  border: "E2E8F0",
  white: "FFFFFF",
};

const thinBorder: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: COLORS.border } },
  left: { style: "thin", color: { argb: COLORS.border } },
  bottom: { style: "thin", color: { argb: COLORS.border } },
  right: { style: "thin", color: { argb: COLORS.border } },
};

function styleTitle(sheet: ExcelJS.Worksheet, row: number, lastColumn: number, title: string) {
  sheet.mergeCells(row, 1, row, lastColumn);
  const cell = sheet.getCell(row, 1);
  cell.value = title;
  cell.font = { name: "Calibri", size: 16, bold: true, color: { argb: COLORS.white } };
  cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.pinkDark } };
  cell.alignment = { vertical: "middle" };
  sheet.getRow(row).height = 28;
}

function styleSection(sheet: ExcelJS.Worksheet, row: number, lastColumn: number, title: string) {
  sheet.mergeCells(row, 1, row, lastColumn);
  const cell = sheet.getCell(row, 1);
  cell.value = title;
  cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: COLORS.pinkDark } };
  cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.pinkLight } };
  cell.alignment = { vertical: "middle" };
  sheet.getRow(row).height = 22;
}

function styleHeaderRow(sheet: ExcelJS.Worksheet, row: number, columns: number) {
  for (let column = 1; column <= columns; column += 1) {
    const cell = sheet.getCell(row, column);
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: COLORS.white } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.gray } };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = thinBorder;
  }
  sheet.getRow(row).height = 30;
}

function styleDataArea(
  sheet: ExcelJS.Worksheet,
  startRow: number,
  endRow: number,
  columns: number,
  totalRows: number[] = []
) {
  for (let row = startRow; row <= endRow; row += 1) {
    const isTotal = totalRows.includes(row);
    for (let column = 1; column <= columns; column += 1) {
      const cell = sheet.getCell(row, column);
      cell.font = {
        name: "Calibri",
        size: 10,
        bold: isTotal,
        color: { argb: "1E293B" },
      };
      cell.border = thinBorder;
      cell.alignment = {
        horizontal: typeof cell.value === "number" ? "right" : "left",
        vertical: "middle",
        wrapText: true,
      };
      if (isTotal) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.grayLight } };
      }
    }
  }
}

function styleDataRange(
  sheet: ExcelJS.Worksheet,
  startRow: number,
  endRow: number,
  startColumn: number,
  endColumn: number
) {
  for (let row = startRow; row <= endRow; row += 1) {
    for (let column = startColumn; column <= endColumn; column += 1) {
      const cell = sheet.getCell(row, column);
      cell.font = { name: "Calibri", size: 10, color: { argb: "1E293B" } };
      cell.border = thinBorder;
      cell.alignment = {
        horizontal: typeof cell.value === "number" ? "right" : "left",
        vertical: "middle",
        wrapText: true,
      };
    }
  }
}

function excelDate(dateString: string) {
  const [year, month, day] = dateString.split("-").map(Number);
  // Tengah hari UTC mencegah tanggal bergeser saat file dibuka di zona waktu lain.
  return new Date(Date.UTC(year, month - 1, day, 12));
}

function setPrintSetup(sheet: ExcelJS.Worksheet, orientation: "portrait" | "landscape" = "landscape") {
  sheet.pageSetup = {
    orientation,
    paperSize: 9, // A4
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
  };
  sheet.headerFooter.oddFooter =
    "&C&9TPMB Nina Rahayu — Laporan Keuangan — Halaman &P dari &N";
}

function freezePanes(sheet: ExcelJS.Worksheet, xSplit: number, ySplit: number) {
  sheet.views = [{ state: "frozen", xSplit, ySplit }];
}

const rupiahFormat = '#,##0;[Red]-#,##0';
const percentFormat = '0.0%';

function formatDateId(dateString: string) {
  return new Date(`${dateString}T00:00:00+07:00`).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}

function dayNameId(dateString: string) {
  return new Date(`${dateString}T00:00:00+07:00`).toLocaleDateString("id-ID", {
    weekday: "long",
    timeZone: "Asia/Jakarta",
  });
}

export interface BuildKeuanganWorkbookParams {
  transactions: KeuanganExportTransaction[];
  splits: KeuanganExportSplit[];
  transfers: (EnvelopeTransfer & { created_at?: string; note?: string | null })[];
  startDate: string;
  endDate: string;
}

export function buildKeuanganWorkbook({
  transactions,
  splits,
  transfers,
  startDate,
  endDate,
}: BuildKeuanganWorkbookParams): ExcelJS.Workbook {
  const summary = summarizeKeuangan(transactions, startDate, endDate);
  const sortedTransactions = [...transactions].sort((a, b) => {
    const dateCompare = a.date.localeCompare(b.date);
    if (dateCompare !== 0) return dateCompare;
    return (a.created_at || "").localeCompare(b.created_at || "");
  });

  const classifiedExpenses = transactions
    .filter((transaction) => transaction.type === "out")
    .map((transaction) => ({
      transaction,
      ...classifyPmbExpense(transaction.category, transaction.description),
    }));
  const envelopeResult = computeEnvelopes({
    income: summary.income,
    splits: splits.map((split) => ({
      key: pmbEnvelopeKey(split.category_name),
      label: split.category_name,
      percentage: Number(split.percentage) || 0,
    })),
    expenses: classifiedExpenses.map((item) => ({
      envelope: item.envelope,
      amount: amountOf(item.transaction),
    })),
    transfers,
    labaKey: "laba_bersih",
  });
  const envelopeLabel = (key: string) =>
    envelopeResult.envelopes.find((item) => item.key === key)?.label || key;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "TPMB Nina Rahayu";
  workbook.title = `Laporan Keuangan TPMB ${startDate} sampai ${endDate}`;
  workbook.created = new Date();

  // ---------------------------------------------------------------- Ringkasan
  const ringkasan = workbook.addWorksheet("Ringkasan");
  ringkasan.columns = [
    { width: 38 },
    { width: 20 },
    { width: 20 },
    { width: 20 },
    { width: 20 },
    { width: 24 },
  ];
  setPrintSetup(ringkasan, "portrait");
  styleTitle(ringkasan, 1, 6, "LAPORAN KEUANGAN TPMB NINA RAHAYU");
  ringkasan.mergeCells("A2:F2");
  ringkasan.getCell("A2").value = `Periode ${formatDateId(startDate)} – ${formatDateId(endDate)}`;
  ringkasan.getCell("A2").font = { name: "Calibri", size: 11, bold: true, color: { argb: COLORS.gray } };
  ringkasan.mergeCells("A3:F3");
  ringkasan.getCell("A3").value =
    "Export mengikuti rentang tanggal yang dipilih. Filter pencarian/kategori/metode di layar tidak diterapkan agar ringkasan periode tetap utuh.";
  ringkasan.getCell("A3").font = { name: "Calibri", size: 9, italic: true, color: { argb: COLORS.gray } };
  ringkasan.getCell("A3").alignment = { wrapText: true, vertical: "middle" };
  ringkasan.getRow(3).height = 28;

  let row = 5;
  styleSection(ringkasan, row, 6, "RINGKASAN UANG");
  row += 1;
  ringkasan.getRow(row).values = ["Keterangan", "Nominal (Rp)", "Keterangan", "Nominal (Rp)"];
  styleHeaderRow(ringkasan, row, 4);
  const moneyRows: [string, number, string, number][] = [
    ["Total pemasukan", summary.income, "Total pengeluaran", summary.expense],
    ["Pemasukan tunai (kas)", summary.incomeByMethod.CASH, "Pengeluaran tunai (kas)", summary.expenseByMethod.CASH],
    ["Pemasukan QRIS (rekening)", summary.incomeByMethod.QRIS, "Pengeluaran QRIS", summary.expenseByMethod.QRIS],
    ["Pemasukan BPJS (rekening)", summary.incomeByMethod.BPJS, "Pengeluaran BPJS", summary.expenseByMethod.BPJS],
    ["Pemasukan BKKBN (rekening)", summary.incomeByMethod.BKKBN, "Pengeluaran BKKBN", summary.expenseByMethod.BKKBN],
    ["Total pemasukan non-tunai", summary.nonCashIncome, "Total pengeluaran non-tunai", summary.nonCashExpense],
    ["Saldo bersih tunai (kas)", summary.cashBalance, "Saldo bersih non-tunai (rekening)", summary.nonCashBalance],
    ["SALDO BERSIH TOTAL", summary.balance, "Laba bersih akhir amplop", envelopeResult.labaAkhir],
  ];
  const moneyStart = row + 1;
  moneyRows.forEach((item, index) => {
    const current = moneyStart + index;
    ringkasan.getRow(current).values = [item[0], item[1], item[2], item[3]];
    ringkasan.getCell(current, 2).numFmt = rupiahFormat;
    ringkasan.getCell(current, 4).numFmt = rupiahFormat;
  });
  styleDataArea(ringkasan, moneyStart, moneyStart + moneyRows.length - 1, 4, [
    moneyStart + moneyRows.length - 1,
  ]);
  row = moneyStart + moneyRows.length + 1;

  styleSection(ringkasan, row, 6, "METODE PEMBAYARAN PEMASUKAN");
  row += 1;
  ringkasan.getRow(row).values = ["Metode", "Transaksi", "Nominal (Rp)", "% Pemasukan", "Masuk ke"];
  styleHeaderRow(ringkasan, row, 5);
  const methodStart = row + 1;
  PAYMENT_METHODS.forEach((method, index) => {
    const current = methodStart + index;
    ringkasan.getRow(current).values = [
      METHOD_LABELS[method],
      summary.incomeCountByMethod[method],
      summary.incomeByMethod[method],
      summary.income > 0 ? summary.incomeByMethod[method] / summary.income : 0,
      method === "CASH" ? "Kas tunai" : "Rekening Bidan Nina",
    ];
    ringkasan.getCell(current, 3).numFmt = rupiahFormat;
    ringkasan.getCell(current, 4).numFmt = percentFormat;
  });
  const methodTotalRow = methodStart + PAYMENT_METHODS.length;
  ringkasan.getRow(methodTotalRow).values = [
    "TOTAL PEMASUKAN",
    PAYMENT_METHODS.reduce((sum, method) => sum + summary.incomeCountByMethod[method], 0),
    summary.income,
    summary.income > 0 ? 1 : 0,
    "",
  ];
  ringkasan.getCell(methodTotalRow, 3).numFmt = rupiahFormat;
  ringkasan.getCell(methodTotalRow, 4).numFmt = percentFormat;
  styleDataArea(ringkasan, methodStart, methodTotalRow, 5, [methodTotalRow]);
  row = methodTotalRow + 2;

  styleSection(ringkasan, row, 6, "PASIEN KIA DAN NON-KIA");
  row += 1;
  ringkasan.getRow(row).values = [
    "Kelompok pasien",
    "Kunjungan",
    "Pasien unik",
    "Pemasukan (Rp)",
    "Tunai (Rp)",
    "QRIS (Rp)",
  ];
  styleHeaderRow(ringkasan, row, 6);
  const patientStart = row + 1;
  summary.patientGroups.forEach((item, index) => {
    const current = patientStart + index;
    ringkasan.getRow(current).values = [
      item.group,
      item.visits,
      item.uniquePatients,
      item.income,
      item.byMethod.CASH,
      item.byMethod.QRIS,
    ];
    [4, 5, 6].forEach((column) => {
      ringkasan.getCell(current, column).numFmt = rupiahFormat;
    });
  });
  const kiaRow = patientStart + summary.patientGroups.length;
  const nonKiaRow = kiaRow + 1;
  const patientTotalRow = nonKiaRow + 1;
  ringkasan.getRow(kiaRow).values = [
    "TOTAL KIA",
    summary.totalKiaVisits,
    summary.patientGroups[1].uniquePatients + summary.patientGroups[2].uniquePatients,
    summary.patientGroups[1].income + summary.patientGroups[2].income,
    summary.patientGroups[1].byMethod.CASH + summary.patientGroups[2].byMethod.CASH,
    summary.patientGroups[1].byMethod.QRIS + summary.patientGroups[2].byMethod.QRIS,
  ];
  ringkasan.getRow(nonKiaRow).values = [
    "TOTAL NON-KIA (Umum + KB)",
    summary.totalNonKiaVisits,
    summary.patientGroups[0].uniquePatients + summary.patientGroups[3].uniquePatients,
    summary.patientGroups[0].income + summary.patientGroups[3].income,
    summary.patientGroups[0].byMethod.CASH + summary.patientGroups[3].byMethod.CASH,
    summary.patientGroups[0].byMethod.QRIS + summary.patientGroups[3].byMethod.QRIS,
  ];
  ringkasan.getRow(patientTotalRow).values = [
    "TOTAL PASIEN TERIDENTIFIKASI",
    summary.totalVisits,
    summary.uniquePatients,
    summary.patientIncome,
    summary.patientGroups.reduce((sum, item) => sum + item.byMethod.CASH, 0),
    summary.patientGroups.reduce((sum, item) => sum + item.byMethod.QRIS, 0),
  ];
  [kiaRow, nonKiaRow, patientTotalRow].forEach((current) => {
    [4, 5, 6].forEach((column) => {
      ringkasan.getCell(current, column).numFmt = rupiahFormat;
    });
  });
  styleDataArea(ringkasan, patientStart, patientTotalRow, 6, [kiaRow, nonKiaRow, patientTotalRow]);
  row = patientTotalRow + 2;
  ringkasan.mergeCells(row, 1, row, 6);
  ringkasan.getCell(row, 1).value =
    `Pemasukan pasien teridentifikasi ${summary.patientIncome.toLocaleString("id-ID")} rupiah; pemasukan lain/tidak teridentifikasi kelompok pasien ${summary.otherIncome.toLocaleString("id-ID")} rupiah. Kunjungan dihitung per pasien per hari, sehingga pasien yang datang lagi di hari lain dihitung sebagai kunjungan baru.`;
  ringkasan.getCell(row, 1).font = { name: "Calibri", size: 9, italic: true, color: { argb: COLORS.gray } };
  ringkasan.getCell(row, 1).alignment = { wrapText: true, vertical: "middle" };
  ringkasan.getRow(row).height = 34;
  ringkasan.pageSetup.printTitlesRow = "1:3";

  // ---------------------------------------------------------------- Rekap Harian
  const harian = workbook.addWorksheet("Rekap Harian");
  const dailyHeaders = [
    "Tanggal",
    "Hari",
    "Umum (BP)",
    "KIA BPJS",
    "KIA Non BPJS",
    "Total KIA",
    "KB",
    "Total Non-KIA",
    "Total Pasien",
    "Tunai",
    "QRIS",
    "BPJS",
    "BKKBN",
    "Non-Tunai",
    "Total Pemasukan",
    "Pengeluaran",
    "Saldo Total",
    "Saldo Tunai",
    "Saldo Non-Tunai",
  ];
  harian.columns = dailyHeaders.map((_, index) => ({
    width: index === 0 ? 14 : index === 1 ? 13 : index >= 9 ? 16 : 12,
  }));
  setPrintSetup(harian);
  styleTitle(harian, 1, dailyHeaders.length, "REKAP KEUANGAN HARIAN TPMB NINA RAHAYU");
  harian.mergeCells(2, 1, 2, dailyHeaders.length);
  harian.getCell(2, 1).value = `Periode ${formatDateId(startDate)} – ${formatDateId(endDate)}`;
  harian.getCell(2, 1).font = { name: "Calibri", size: 11, bold: true, color: { argb: COLORS.gray } };
  harian.getRow(3).values = dailyHeaders;
  styleHeaderRow(harian, 3, dailyHeaders.length);
  harian.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: dailyHeaders.length } };
  freezePanes(harian, 2, 3);

  summary.daily.forEach((item, index) => {
    const current = 4 + index;
    harian.getRow(current).values = [
      excelDate(item.date),
      dayNameId(item.date),
      item.visitsByGroup["Umum (BP)"],
      item.visitsByGroup["KIA - BPJS"],
      item.visitsByGroup["KIA - Non BPJS"],
      item.totalKiaVisits,
      item.visitsByGroup.KB,
      item.totalNonKiaVisits,
      item.totalVisits,
      item.incomeByMethod.CASH,
      item.incomeByMethod.QRIS,
      item.incomeByMethod.BPJS,
      item.incomeByMethod.BKKBN,
      item.incomeByMethod.QRIS + item.incomeByMethod.BPJS + item.incomeByMethod.BKKBN,
      item.income,
      item.expense,
      item.balance,
      item.cashBalance,
      item.nonCashBalance,
    ];
    harian.getCell(current, 1).numFmt = "dd-mm-yyyy";
    for (let column = 10; column <= dailyHeaders.length; column += 1) {
      harian.getCell(current, column).numFmt = rupiahFormat;
    }
  });
  const dailyStart = 4;
  const dailyEnd = dailyStart + summary.daily.length - 1;
  const dailyTotalRow = dailyEnd + 1;
  if (summary.daily.length > 0) {
    harian.getCell(dailyTotalRow, 1).value = "TOTAL PERIODE";
    harian.mergeCells(dailyTotalRow, 1, dailyTotalRow, 2);
    for (let column = 3; column <= dailyHeaders.length; column += 1) {
      const letter = harian.getColumn(column).letter;
      harian.getCell(dailyTotalRow, column).value = {
        formula: `SUM(${letter}${dailyStart}:${letter}${dailyEnd})`,
      };
      if (column >= 10) harian.getCell(dailyTotalRow, column).numFmt = rupiahFormat;
    }
    styleDataArea(harian, dailyStart, dailyTotalRow, dailyHeaders.length, [dailyTotalRow]);
  }
  harian.pageSetup.printTitlesRow = "1:3";

  // ---------------------------------------------------------------- Pasien & Metode
  const pasien = workbook.addWorksheet("Pasien & Metode");
  pasien.columns = [
    { width: 30 },
    { width: 14 },
    { width: 14 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 20 },
  ];
  setPrintSetup(pasien);
  styleTitle(pasien, 1, 8, "PASIEN DAN METODE PEMBAYARAN");
  pasien.mergeCells("A2:H2");
  pasien.getCell("A2").value = `Periode ${formatDateId(startDate)} – ${formatDateId(endDate)}`;
  pasien.getCell("A2").font = { name: "Calibri", size: 11, bold: true, color: { argb: COLORS.gray } };
  pasien.getRow(3).values = [
    "Kelompok pasien",
    "Kunjungan",
    "Pasien unik",
    "Tunai (Rp)",
    "QRIS (Rp)",
    "BPJS (Rp)",
    "BKKBN (Rp)",
    "Total pemasukan (Rp)",
  ];
  styleHeaderRow(pasien, 3, 8);
  freezePanes(pasien, 1, 3);
  summary.patientGroups.forEach((item, index) => {
    const current = 4 + index;
    pasien.getRow(current).values = [
      item.group,
      item.visits,
      item.uniquePatients,
      item.byMethod.CASH,
      item.byMethod.QRIS,
      item.byMethod.BPJS,
      item.byMethod.BKKBN,
      item.income,
    ];
    for (let column = 4; column <= 8; column += 1) pasien.getCell(current, column).numFmt = rupiahFormat;
  });
  const pasienTotalRow = 4 + summary.patientGroups.length;
  pasien.getRow(pasienTotalRow).values = [
    "TOTAL PASIEN TERIDENTIFIKASI",
    summary.totalVisits,
    summary.uniquePatients,
    summary.patientGroups.reduce((sum, item) => sum + item.byMethod.CASH, 0),
    summary.patientGroups.reduce((sum, item) => sum + item.byMethod.QRIS, 0),
    summary.patientGroups.reduce((sum, item) => sum + item.byMethod.BPJS, 0),
    summary.patientGroups.reduce((sum, item) => sum + item.byMethod.BKKBN, 0),
    summary.patientIncome,
  ];
  for (let column = 4; column <= 8; column += 1) pasien.getCell(pasienTotalRow, column).numFmt = rupiahFormat;
  styleDataArea(pasien, 4, pasienTotalRow, 8, [pasienTotalRow]);
  pasien.mergeCells(pasienTotalRow + 2, 1, pasienTotalRow + 2, 8);
  pasien.getCell(pasienTotalRow + 2, 1).value =
    "Kunjungan = pasien unik per hari. Pasien unik = nama unik selama periode. Pemasukan pasien berasal dari transaksi Jasa/Obat yang kelompoknya terbaca dari keterangan.";
  pasien.getCell(pasienTotalRow + 2, 1).font = { name: "Calibri", size: 9, italic: true, color: { argb: COLORS.gray } };
  pasien.getCell(pasienTotalRow + 2, 1).alignment = { wrapText: true };
  pasien.pageSetup.printTitlesRow = "1:3";

  // ---------------------------------------------------------------- Pengeluaran
  const pengeluaran = workbook.addWorksheet("Pengeluaran");
  pengeluaran.columns = [
    { width: 34 },
    { width: 16 },
    { width: 20 },
    { width: 16 },
    { width: 34 },
    { width: 16 },
    { width: 20 },
  ];
  setPrintSetup(pengeluaran, "portrait");
  styleTitle(pengeluaran, 1, 7, "RINGKASAN PENGELUARAN");
  pengeluaran.mergeCells("A2:G2");
  pengeluaran.getCell("A2").value = `Periode ${formatDateId(startDate)} – ${formatDateId(endDate)}`;
  pengeluaran.getCell("A2").font = { name: "Calibri", size: 11, bold: true, color: { argb: COLORS.gray } };

  pengeluaran.mergeCells(4, 1, 4, 4);
  pengeluaran.getCell(4, 1).value = "PER KATEGORI";
  pengeluaran.getRow(5).values = ["Kategori", "Transaksi", "Nominal (Rp)", "% Pengeluaran"];
  styleHeaderRow(pengeluaran, 5, 4);
  summary.expenseByCategory.forEach((item, index) => {
    const current = 6 + index;
    pengeluaran.getRow(current).values = [
      item.category,
      item.count,
      item.amount,
      summary.expense > 0 ? item.amount / summary.expense : 0,
    ];
    pengeluaran.getCell(current, 3).numFmt = rupiahFormat;
    pengeluaran.getCell(current, 4).numFmt = percentFormat;
  });
  const categoryTotalRow = 6 + summary.expenseByCategory.length;
  pengeluaran.getRow(categoryTotalRow).values = [
    "TOTAL PENGELUARAN",
    summary.expenseByCategory.reduce((sum, item) => sum + item.count, 0),
    summary.expense,
    summary.expense > 0 ? 1 : 0,
  ];
  pengeluaran.getCell(categoryTotalRow, 3).numFmt = rupiahFormat;
  pengeluaran.getCell(categoryTotalRow, 4).numFmt = percentFormat;
  if (summary.expenseByCategory.length > 0) {
    styleDataArea(pengeluaran, 6, categoryTotalRow, 4, [categoryTotalRow]);
  }

  pengeluaran.mergeCells(4, 5, 4, 7);
  pengeluaran.getCell(4, 5).value = "PER AMPLOP";
  [1, 5].forEach((column) => {
    const cell = pengeluaran.getCell(4, column);
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: COLORS.pinkDark } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.pinkLight } };
  });
  pengeluaran.getCell(5, 5).value = "Amplop";
  pengeluaran.getCell(5, 6).value = "Transaksi";
  pengeluaran.getCell(5, 7).value = "Nominal (Rp)";
  styleHeaderRow(pengeluaran, 5, 7);
  envelopeResult.envelopes.forEach((item, index) => {
    const current = 6 + index;
    const count = classifiedExpenses.filter((entry) => entry.envelope === item.key).length;
    pengeluaran.getCell(current, 5).value = item.label;
    pengeluaran.getCell(current, 6).value = count;
    pengeluaran.getCell(current, 7).value = item.keluar;
    pengeluaran.getCell(current, 7).numFmt = rupiahFormat;
  });
  const envelopeExpenseEnd = 5 + envelopeResult.envelopes.length;
  if (envelopeResult.envelopes.length > 0) {
    styleDataRange(pengeluaran, 6, envelopeExpenseEnd, 5, 7);
  }
  pengeluaran.pageSetup.printTitlesRow = "1:2";

  // ---------------------------------------------------------------- Amplop PMB
  const amplop = workbook.addWorksheet("Amplop PMB");
  amplop.columns = [
    { width: 36 },
    { width: 12 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 20 },
  ];
  setPrintSetup(amplop);
  styleTitle(amplop, 1, 8, "PERHITUNGAN KEUANGAN PMB — AMPLOP");
  amplop.mergeCells("A2:H2");
  amplop.getCell("A2").value =
    `Periode ${formatDateId(startDate)} – ${formatDateId(endDate)} • Total pemasukan ${summary.income.toLocaleString("id-ID")} rupiah`;
  amplop.getCell("A2").font = { name: "Calibri", size: 11, bold: true, color: { argb: COLORS.gray } };
  amplop.getRow(3).values = [
    "Pos / Amplop",
    "Persentase",
    "Jatah (Rp)",
    "Keluar (Rp)",
    "Pindahan masuk (Rp)",
    "Dipindah keluar (Rp)",
    "Defisit (Rp)",
    "Sisa / Laba akhir (Rp)",
  ];
  styleHeaderRow(amplop, 3, 8);
  freezePanes(amplop, 1, 3);
  envelopeResult.envelopes.forEach((item, index) => {
    const current = 4 + index;
    amplop.getRow(current).values = [
      item.label,
      item.percentage / 100,
      item.jatah,
      item.keluar,
      item.transferMasuk,
      item.transferKeluar,
      item.key === "laba_bersih" ? envelopeResult.totalDefisit : item.defisit,
      item.key === "laba_bersih" ? envelopeResult.labaAkhir : item.sisa,
    ];
    amplop.getCell(current, 2).numFmt = percentFormat;
    for (let column = 3; column <= 8; column += 1) amplop.getCell(current, column).numFmt = rupiahFormat;
  });
  if (envelopeResult.envelopes.length > 0) {
    styleDataArea(amplop, 4, 3 + envelopeResult.envelopes.length, 8);
  }

  let transferRow = 5 + envelopeResult.envelopes.length;
  styleSection(amplop, transferRow, 8, "LOG PERPINDAHAN AMPLOP");
  transferRow += 1;
  amplop.getRow(transferRow).values = ["Tanggal", "Dari", "Ke", "Nominal (Rp)", "Catatan", "", "", ""];
  styleHeaderRow(amplop, transferRow, 5);
  const transferStart = transferRow + 1;
  transfers.forEach((transfer, index) => {
    const current = transferStart + index;
    amplop.getRow(current).values = [
      transfer.created_at ? new Date(transfer.created_at) : "",
      envelopeLabel(transfer.from_envelope),
      envelopeLabel(transfer.to_envelope),
      Number(transfer.amount) || 0,
      transfer.note || "",
    ];
    amplop.getCell(current, 1).numFmt = "dd-mm-yyyy hh:mm";
    amplop.getCell(current, 4).numFmt = rupiahFormat;
  });
  if (transfers.length === 0) {
    amplop.mergeCells(transferStart, 1, transferStart, 5);
    amplop.getCell(transferStart, 1).value = "Belum ada perpindahan amplop pada periode ini.";
    amplop.getCell(transferStart, 1).font = { name: "Calibri", size: 10, italic: true, color: { argb: COLORS.gray } };
  } else {
    styleDataArea(amplop, transferStart, transferStart + transfers.length - 1, 5);
  }
  amplop.pageSetup.printTitlesRow = "1:3";

  // ---------------------------------------------------------------- Detail Transaksi
  const detail = workbook.addWorksheet("Detail Transaksi");
  const detailHeaders = [
    "No",
    "Tanggal",
    "Tipe",
    "Kelompok Pasien",
    "Nama Pasien",
    "Kategori",
    "Amplop",
    "Metode",
    "Keterangan",
    "Qty",
    "Jumlah (Rp)",
    "Pemasukan (Rp)",
    "Pengeluaran (Rp)",
  ];
  detail.columns = [
    { width: 7 },
    { width: 14 },
    { width: 14 },
    { width: 18 },
    { width: 24 },
    { width: 20 },
    { width: 28 },
    { width: 12 },
    { width: 48 },
    { width: 8 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
  ];
  setPrintSetup(detail);
  styleTitle(detail, 1, detailHeaders.length, "DETAIL TRANSAKSI KEUANGAN TPMB");
  detail.mergeCells(2, 1, 2, detailHeaders.length);
  detail.getCell(2, 1).value = `Periode ${formatDateId(startDate)} – ${formatDateId(endDate)}`;
  detail.getCell(2, 1).font = { name: "Calibri", size: 11, bold: true, color: { argb: COLORS.gray } };
  detail.getRow(3).values = detailHeaders;
  styleHeaderRow(detail, 3, detailHeaders.length);
  detail.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: detailHeaders.length } };
  freezePanes(detail, 2, 3);

  sortedTransactions.forEach((transaction, index) => {
    const current = 4 + index;
    const patient = parsePatientTransaction(transaction.description);
    const classified =
      transaction.type === "out"
        ? classifyPmbExpense(transaction.category, transaction.description)
        : null;
    const amount = amountOf(transaction);
    detail.getRow(current).values = [
      index + 1,
      excelDate(transaction.date),
      transaction.type === "in" ? "Pemasukan" : "Pengeluaran",
      patient?.group || "",
      patient?.name || "",
      transaction.category,
      classified ? envelopeLabel(classified.envelope) : "",
      METHOD_LABELS[getExportPaymentMethod(transaction)],
      transaction.description,
      Number(transaction.quantity) || 1,
      amount,
      transaction.type === "in" ? amount : 0,
      transaction.type === "out" ? amount : 0,
    ];
    detail.getCell(current, 2).numFmt = "dd-mm-yyyy";
    [11, 12, 13].forEach((column) => {
      detail.getCell(current, column).numFmt = rupiahFormat;
    });
    detail.getCell(current, 3).font = {
      name: "Calibri",
      size: 10,
      bold: true,
      color: { argb: transaction.type === "in" ? COLORS.green : COLORS.red },
    };
  });
  const detailStart = 4;
  const detailEnd = detailStart + sortedTransactions.length - 1;
  const detailTotalRow = detailEnd + 1;
  if (sortedTransactions.length > 0) {
    detail.mergeCells(detailTotalRow, 1, detailTotalRow, 10);
    detail.getCell(detailTotalRow, 1).value = "TOTAL PERIODE";
    detail.getCell(detailTotalRow, 1).alignment = { horizontal: "right" };
    [12, 13].forEach((column) => {
      const letter = detail.getColumn(column).letter;
      detail.getCell(detailTotalRow, column).value = {
        formula: `SUM(${letter}${detailStart}:${letter}${detailEnd})`,
      };
      detail.getCell(detailTotalRow, column).numFmt = rupiahFormat;
    });
    styleDataArea(detail, detailStart, detailTotalRow, detailHeaders.length, [detailTotalRow]);
    // Warna tipe dipertahankan setelah styling umum.
    sortedTransactions.forEach((transaction, index) => {
      detail.getCell(detailStart + index, 3).font = {
        name: "Calibri",
        size: 10,
        bold: true,
        color: { argb: transaction.type === "in" ? COLORS.green : COLORS.red },
      };
    });
  }
  detail.pageSetup.printTitlesRow = "1:3";

  // ---------------------------------------------------------------- Catatan
  const catatan = workbook.addWorksheet("Catatan");
  catatan.columns = [{ width: 34 }, { width: 110 }];
  setPrintSetup(catatan, "portrait");
  styleTitle(catatan, 1, 2, "CATATAN DAN CARA MEMBACA LAPORAN");
  const notes: [string, string][] = [
    ["Periode", `${formatDateId(startDate)} – ${formatDateId(endDate)}`],
    ["Sumber data", "Seluruh transaksi pada rentang tanggal terpilih. Filter pencarian, kategori, dan metode di layar tidak diterapkan agar total periode utuh."],
    ["Tunai", "Uang masuk/keluar kas tunai TPMB."],
    ["QRIS, BPJS, BKKBN", "Pemasukan non-tunai yang masuk rekening Bidan Nina, bukan kas tunai."],
    ["Saldo tunai", "Pemasukan tunai dikurangi pengeluaran tunai."],
    ["Saldo non-tunai", "Pemasukan QRIS/BPJS/BKKBN dikurangi pengeluaran non-tunai."],
    ["Kunjungan pasien", "Satu pasien dihitung satu kunjungan per hari per kelompok. Jasa dan Obat pada hari yang sama tidak dihitung dua kali."],
    ["Pasien unik", "Nama pasien unik selama periode. Nama yang sama dengan ejaan berbeda dapat terhitung terpisah."],
    ["KIA", "KIA - BPJS ditambah KIA - Non BPJS."],
    ["Non-KIA", "Umum (BP) ditambah KB."],
    ["Pemasukan pasien", "Transaksi pemasukan Jasa/Obat yang kelompok pasiennya terbaca dari keterangan. Pemasukan lain tetap masuk total pemasukan."],
    ["Amplop", "Jatah dihitung dari total pemasukan periode dan persentase pengaturan keuangan. Pengeluaran memotong amplop sesuai kategori/kata kunci aturan staf."],
    ["Catatan lama", "TAGIHAN obat/alkes yang terlanjur berkategori Lainnya diarahkan ke Operasional 1; BAYAR wifi/listrik/air/ATK/internet diarahkan ke Operasional 2."],
    ["Metode lama", "Transaksi lama tanpa payment_method dibaca dari tag [QRIS]/[BPJS]/[BKKBN] pada keterangan; bila tidak ada tag, dianggap Tunai."],
  ];
  notes.forEach((note, index) => {
    const current = 3 + index;
    catatan.getRow(current).values = note;
    catatan.getRow(current).height = 34;
  });
  styleDataArea(catatan, 3, 2 + notes.length, 2);
  for (let current = 3; current < 3 + notes.length; current += 1) {
    catatan.getCell(current, 1).font = { name: "Calibri", size: 10, bold: true, color: { argb: COLORS.pinkDark } };
    catatan.getCell(current, 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.pinkLight } };
  }

  return workbook;
}
