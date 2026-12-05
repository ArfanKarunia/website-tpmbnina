/**
 * lib/laporanTahunanKehamilan.ts
 *
 * Pure builder untuk menyusun Workbook Excel Laporan Tahunan Kehamilan, Persalinan & Rujukan
 * TPMB Nina Rahayu (2 sheet: "Bersalin" dan "Rujukan").
 * Tidak mengimpor Supabase atau komponen UI agar mudah diuji secara independen.
 */

import ExcelJS from "exceljs";

export interface LaporanTahunanBayiInput {
  id?: string;
  nama_bayi?: string | null;
  jenis_kelamin?: "L" | "P" | null;
  bbl_gram?: number | string | null;
  pbl_cm?: number | string | null;
}

export interface LaporanTahunanPersalinanInput {
  id: string;
  delivery_datetime: string;
  tempat: "TPMB" | "LUAR";
  tempat_luar_nama?: string | null;
  patients?: {
    name?: string | null;
    husband_name?: string | null;
  } | null;
  persalinan_bayi?: LaporanTahunanBayiInput[] | null;
}

export interface LaporanTahunanRujukanInput {
  id?: string;
  tanggal: string;
  no_sk: string;
  nama: string;
  umur?: number | null;
  gravida_ke?: number | null;
  dugaan_diagnosa: string;
  alamat?: string | null;
  tindakan?: string | null;
  tempat_rujukan: string;
  ket?: string | null;
}

export interface BuildLaporanTahunanParams {
  year: number;
  persalinanRows: LaporanTahunanPersalinanInput[];
  rujukanRows: LaporanTahunanRujukanInput[];
}

interface JakartaDateParts {
  year: number;
  month: string;
  day: string;
  hour: string;
  minute: string;
  weekdayName: string;
}

const JAKARTA_PARTS_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  weekday: "short",
});

const HARI_INDONESIA: Record<string, string> = {
  Sun: "Minggu",
  Mon: "Senin",
  Tue: "Selasa",
  Wed: "Rabu",
  Thu: "Kamis",
  Fri: "Jumat",
  Sat: "Sabtu",
};

function getJakartaDateParts(dateInput: string | null | undefined): JakartaDateParts | null {
  if (!dateInput) return null;
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return null;

  const parts = JAKARTA_PARTS_FORMATTER.formatToParts(d);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = part.value;
    }
  }

  return {
    year: Number(map.year),
    month: map.month || "01",
    day: map.day || "01",
    hour: map.hour === "24" ? "00" : map.hour || "00",
    minute: map.minute || "00",
    weekdayName: HARI_INDONESIA[map.weekday] || map.weekday || "",
  };
}

export function formatTanggalDDMMYYYY(dateStr: string | null | undefined): string {
  if (!dateStr) return "";
  const trimmed = dateStr.trim();
  const dateOnlyMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnlyMatch) {
    return `${dateOnlyMatch[3]}/${dateOnlyMatch[2]}/${dateOnlyMatch[1]}`;
  }

  const parts = getJakartaDateParts(trimmed);
  if (!parts) return trimmed;
  return `${parts.day}/${parts.month}/${parts.year}`;
}

export function formatHariDanJamJakarta(dateStr: string | null | undefined): string {
  const parts = getJakartaDateParts(dateStr);
  if (!parts) return "";
  return `${parts.weekdayName}, ${parts.hour}:${parts.minute}`;
}

function getTimeMillis(dateStr: string | null | undefined): number {
  if (!dateStr) return 0;
  const t = new Date(dateStr).getTime();
  return Number.isFinite(t) ? t : 0;
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFD1D5DB" } },
  left: { style: "thin", color: { argb: "FFD1D5DB" } },
  bottom: { style: "thin", color: { argb: "FFD1D5DB" } },
  right: { style: "thin", color: { argb: "FFD1D5DB" } },
};

function applyCellStyle(
  cell: ExcelJS.Cell,
  options: {
    bold?: boolean;
    size?: number;
    color?: string;
    fillArgb?: string;
    align?: ExcelJS.Alignment["horizontal"];
    border?: boolean;
  } = {}
) {
  cell.font = {
    name: "Calibri",
    size: options.size ?? 11,
    bold: options.bold ?? false,
    color: options.color ? { argb: options.color } : undefined,
  };
  if (options.fillArgb) {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: options.fillArgb },
    };
  }
  cell.alignment = {
    vertical: "middle",
    horizontal: options.align ?? "left",
    wrapText: true,
  };
  if (options.border) {
    cell.border = THIN_BORDER;
  }
}

function populateBersalinSheet(
  wb: ExcelJS.Workbook,
  year: number,
  persalinanRows: LaporanTahunanPersalinanInput[]
) {
  const ws = wb.addWorksheet("Bersalin");

  // Saring tahun terpilih berdasarkan zona Asia/Jakarta dan urutkan delivery_datetime menaik
  const filteredSorted = [...persalinanRows]
    .filter((row) => {
      const parts = getJakartaDateParts(row.delivery_datetime);
      return parts ? parts.year === year : false;
    })
    .sort((a, b) => getTimeMillis(a.delivery_datetime) - getTimeMillis(b.delivery_datetime));

  // Hitungan ringkasan berbasis kejadian persalinan / ibu (BUKAN jumlah baris tabel)
  let totalTpmbIbu = 0;
  let totalLuarIbu = 0;
  let totalBayiTpmb = 0;

  for (const row of filteredSorted) {
    if (row.tempat === "TPMB") {
      totalTpmbIbu += 1;
      totalBayiTpmb += Array.isArray(row.persalinan_bayi) ? row.persalinan_bayi.length : 0;
    } else {
      totalLuarIbu += 1;
    }
  }
  const totalSemuaIbu = totalTpmbIbu + totalLuarIbu;

  // Judul (Baris 1)
  ws.mergeCells("A1:I1");
  const titleCell = ws.getCell("A1");
  titleCell.value = `LAPORAN PERSALINAN TPMB NINA RAHAYU — TAHUN ${year}`;
  applyCellStyle(titleCell, { bold: true, size: 14, align: "left", color: "FF1F2937" });
  ws.getRow(1).height = 28;

  // Blok Ringkasan (Baris 3-6)
  const summaryLines: Array<[string, string]> = [
    ["Total Bersalin di TPMB", `${totalTpmbIbu} ibu`],
    ["Total Bersalin di Luar", `${totalLuarIbu} ibu`],
    ["Total", `${totalSemuaIbu} ibu`],
    ["Total Bayi lahir di TPMB", `${totalBayiTpmb} bayi`],
  ];

  summaryLines.forEach(([label, val], idx) => {
    const r = 3 + idx;
    ws.mergeCells(`A${r}:B${r}`);
    const labelCell = ws.getCell(`A${r}`);
    labelCell.value = `${label}:`;
    applyCellStyle(labelCell, { bold: idx === 2, size: 11, fillArgb: "FFF9FAFB", border: true });
    applyCellStyle(ws.getCell(`B${r}`), { border: true, fillArgb: "FFF9FAFB" });

    const valCell = ws.getCell(`C${r}`);
    valCell.value = val;
    applyCellStyle(valCell, { bold: true, size: 11, fillArgb: "FFF9FAFB", border: true });
    ws.getRow(r).height = 20;
  });

  // Header Tabel (Baris 8)
  const headerRowIdx = 8;
  const headers = [
    "No",
    "Nama Ibu",
    "Ayah",
    "Bayi",
    "Tanggal Lahir Bayi",
    "Dimana Lahirnya",
    "Hari & Jam",
    "BB (gram)",
    "PB (cm)",
  ];
  const headerRow = ws.getRow(headerRowIdx);
  headerRow.values = headers;
  headerRow.height = 24;
  for (let c = 1; c <= headers.length; c++) {
    applyCellStyle(headerRow.getCell(c), {
      bold: true,
      size: 11,
      color: "FFFFFFFF",
      fillArgb: "FF7E22CE",
      align: c === 1 || c >= 5 ? "center" : "left",
      border: true,
    });
  }

  // Isi Baris Tabel
  let rowIndex = headerRowIdx + 1;
  let noUrut = 1;

  for (const rec of filteredSorted) {
    const namaIbu = rec.patients?.name || "";
    const namaAyah = rec.patients?.husband_name || "";
    const tanggalLahir = formatTanggalDDMMYYYY(rec.delivery_datetime);
    const hariJam = formatHariDanJamJakarta(rec.delivery_datetime);
    const dimana = rec.tempat === "TPMB" ? "TPMB" : rec.tempat_luar_nama || "LUAR";

    if (rec.tempat === "TPMB") {
      const babies =
        Array.isArray(rec.persalinan_bayi) && rec.persalinan_bayi.length > 0
          ? rec.persalinan_bayi
          : [null];

      for (const baby of babies) {
        const bbl =
          baby && baby.bbl_gram !== null && baby.bbl_gram !== undefined && baby.bbl_gram !== ""
            ? Number(baby.bbl_gram)
            : "";
        const pbl =
          baby && baby.pbl_cm !== null && baby.pbl_cm !== undefined && baby.pbl_cm !== ""
            ? Number(baby.pbl_cm)
            : "";

        const dataRow = ws.getRow(rowIndex);
        dataRow.values = [
          noUrut++,
          namaIbu,
          namaAyah,
          baby?.nama_bayi || "",
          tanggalLahir,
          dimana,
          hariJam,
          Number.isFinite(bbl) ? bbl : "",
          Number.isFinite(pbl) ? pbl : "",
        ];
        dataRow.height = 20;

        for (let c = 1; c <= headers.length; c++) {
          applyCellStyle(dataRow.getCell(c), {
            align: c === 1 || c === 5 || c === 6 || c >= 8 ? "center" : "left",
            border: true,
          });
        }
        rowIndex++;
      }
    } else {
      // Tempat LUAR: satu baris per PERSALINAN, kolom Bayi / BB / PB dikosongkan
      const dataRow = ws.getRow(rowIndex);
      dataRow.values = [
        noUrut++,
        namaIbu,
        namaAyah,
        "",
        tanggalLahir,
        dimana,
        hariJam,
        "",
        "",
      ];
      dataRow.height = 20;

      for (let c = 1; c <= headers.length; c++) {
        applyCellStyle(dataRow.getCell(c), {
          align: c === 1 || c === 5 || c === 6 || c >= 8 ? "center" : "left",
          border: true,
        });
      }
      rowIndex++;
    }
  }

  ws.columns = [
    { width: 6 },
    { width: 28 },
    { width: 25 },
    { width: 28 },
    { width: 18 },
    { width: 22 },
    { width: 18 },
    { width: 12 },
    { width: 12 },
  ];
}

function populateRujukanSheet(
  wb: ExcelJS.Workbook,
  year: number,
  rujukanRows: LaporanTahunanRujukanInput[]
) {
  const ws = wb.addWorksheet("Rujukan");

  // Filter tahun terpilih dan urutkan Tanggal menaik lalu NO SK menaik
  const filteredSorted = [...rujukanRows]
    .filter((row) => Number(String(row.tanggal || "").slice(0, 4)) === year)
    .sort((a, b) => {
      const dateCmp = String(a.tanggal || "").localeCompare(String(b.tanggal || ""));
      if (dateCmp !== 0) return dateCmp;
      return String(a.no_sk || "").localeCompare(String(b.no_sk || ""));
    });

  // Judul (Baris 1)
  ws.mergeCells("A1:J1");
  const titleCell = ws.getCell("A1");
  titleCell.value = `BUKU RUJUKAN TPMB NINA RAHAYU — TAHUN ${year}`;
  applyCellStyle(titleCell, { bold: true, size: 14, align: "left", color: "FF1F2937" });
  ws.getRow(1).height = 28;

  // Header Tabel (Baris 3)
  const headerRowIdx = 3;
  const headers = [
    "Tanggal",
    "NO SK",
    "Nama Yang Dirujuk",
    "Umur",
    "Gravida ke",
    "Dugaan Diagnosa",
    "Alamat",
    "Tindakan",
    "Tempat Rujukan",
    "Ket",
  ];
  const headerRow = ws.getRow(headerRowIdx);
  headerRow.values = headers;
  headerRow.height = 24;
  for (let c = 1; c <= headers.length; c++) {
    applyCellStyle(headerRow.getCell(c), {
      bold: true,
      size: 11,
      color: "FFFFFFFF",
      fillArgb: "FF0F766E",
      align: c === 1 || c === 4 || c === 5 ? "center" : "left",
      border: true,
    });
  }

  let rowIndex = headerRowIdx + 1;
  for (const row of filteredSorted) {
    const dataRow = ws.getRow(rowIndex);
    dataRow.values = [
      formatTanggalDDMMYYYY(row.tanggal),
      row.no_sk || "",
      row.nama || "",
      row.umur ?? "",
      row.gravida_ke ?? "",
      row.dugaan_diagnosa || "",
      row.alamat || "",
      row.tindakan || "",
      row.tempat_rujukan || "",
      row.ket || "",
    ];
    dataRow.height = 20;

    for (let c = 1; c <= headers.length; c++) {
      applyCellStyle(dataRow.getCell(c), {
        align: c === 1 || c === 4 || c === 5 ? "center" : "left",
        border: true,
      });
    }
    rowIndex++;
  }

  ws.columns = [
    { width: 14 },
    { width: 26 },
    { width: 26 },
    { width: 10 },
    { width: 12 },
    { width: 28 },
    { width: 30 },
    { width: 28 },
    { width: 24 },
    { width: 24 },
  ];
}

/**
 * Membangun Workbook ExcelJS laporan tahunan dengan 2 sheet: "Bersalin" dan "Rujukan".
 */
export function buildLaporanTahunanKehamilanWorkbook({
  year,
  persalinanRows,
  rujukanRows,
}: BuildLaporanTahunanParams): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = "TPMB Nina Rahayu";
  wb.created = new Date();

  populateBersalinSheet(wb, year, persalinanRows);
  populateRujukanSheet(wb, year, rujukanRows);

  return wb;
}
