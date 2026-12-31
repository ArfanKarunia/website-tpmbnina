// Logika keuangan amplop TPMB + USG (29 Des 2026).
// Rancangan: ARSITEKTUR_KEUANGAN_AMPLOP.md
//
// Prinsip: jatah amplop = persentase × total pemasukan bulan berjalan.
// Pengeluaran memotong amplopnya sendiri. Laba Bersih tidak berkurang
// oleh pengeluaran pos lain, kecuali menutup defisit pos yang
// pengeluarannya melebihi jatah. Sisa amplop dipindah manual oleh owner
// dan tercatat di envelope_transfers.

export type PmbEnvelope =
  | "gaji_karyawan"
  | "operasional_1"
  | "operasional_2"
  | "maintenance"
  | "overhead"
  | "laba_bersih";

export type UsgEnvelope =
  | "dokter"
  | "operasional"
  | "cicilan"
  | "karyawan"
  | "laba";

export interface EnvelopeSplit {
  key: string;
  label: string;
  percentage: number;
}

export interface EnvelopeExpense {
  envelope: string;
  amount: number;
}

export interface EnvelopeTransfer {
  from_envelope: string;
  to_envelope: string;
  amount: number;
}

export interface EnvelopeResult {
  key: string;
  label: string;
  percentage: number;
  jatah: number;
  keluar: number;
  transferMasuk: number;
  transferKeluar: number;
  /** Sisa tampil; defisit sudah dipotongkan ke laba, jadi tidak negatif. */
  sisa: number;
  /** Kelebihan pengeluaran di atas jatah yang ditutup laba bersih. */
  defisit: number;
}

export interface EnvelopeComputation {
  envelopes: EnvelopeResult[];
  /** Laba bersih akhir: jatah laba + transfer masuk − transfer keluar − total defisit. */
  labaAkhir: number;
  totalDefisit: number;
}

// Pemetaan nama pos di financial_splits → kunci amplop PMB.
export function pmbEnvelopeKey(categoryName: string): PmbEnvelope {
  const n = categoryName.toLowerCase();
  if (n.includes("gaji")) return "gaji_karyawan";
  if (n.includes("operasional 1")) return "operasional_1";
  if (n.includes("operasional 2")) return "operasional_2";
  if (n.includes("maintenance")) return "maintenance";
  if (n.includes("overhead")) return "overhead";
  return "laba_bersih"; // "Profit" (lama) / "Laba Bersih" (baru)
}

// Klasifikasi pengeluaran PMB → amplop. Urutan prioritas disepakati
// user 29 Des 2026, dengan penyelamatan catatan lama per 31 Des 2026:
// sebelum kategori Operasional dibuka untuk staff, staff terpaksa
// mencatat "TAGIHAN ..." dan "BAYAR WIFI/LISTRIK/..." sebagai Lainnya.
// Keterangan yang sangat jelas itu tetap diarahkan ke amplop yang benar,
// sedangkan Lainnya lain (mis. "BAYAR MAKANAN IBUK") tetap Overhead.
export function classifyPmbExpense(
  category: string,
  description: string
): { envelope: PmbEnvelope; classified: boolean } {
  const cat = (category || "").trim();
  const desc = (description || "").toUpperCase();
  const isUtility = /\b(WIFI|WI-FI|LISTRIK|AIR|ATK|INTERNET)\b/.test(desc);

  if (cat === "Maintenance") return { envelope: "maintenance", classified: true };
  if (cat === "Obat & Vitamin" || cat === "Alat Kesehatan") {
    return { envelope: "operasional_1", classified: true };
  }
  if (isUtility && (desc.includes("BAYAR") || desc.includes("TAGIHAN"))) {
    return { envelope: "operasional_2", classified: true };
  }
  if (desc.includes("TAGIHAN")) return { envelope: "operasional_1", classified: true };
  if (desc.includes("GAJI")) return { envelope: "gaji_karyawan", classified: true };
  if (cat === "Operasional") return { envelope: "operasional_2", classified: true };
  if (cat === "Lainnya") return { envelope: "overhead", classified: true };
  if (desc.includes("BAYAR")) return { envelope: "operasional_2", classified: true };
  return { envelope: "overhead", classified: false };
}

export function computeEnvelopes(params: {
  income: number;
  splits: EnvelopeSplit[];
  expenses: EnvelopeExpense[];
  transfers: EnvelopeTransfer[];
  labaKey: string;
}): EnvelopeComputation {
  const { income, splits, expenses, transfers, labaKey } = params;

  // Jatah dibulatkan ke bawah; selisih pembulatan masuk laba bersih
  // agar total jatah = total pemasukan.
  const jatahMap = new Map<string, number>();
  let totalJatah = 0;
  for (const s of splits) {
    const jatah = Math.floor((income * s.percentage) / 100);
    jatahMap.set(s.key, (jatahMap.get(s.key) || 0) + jatah);
    totalJatah += jatah;
  }
  jatahMap.set(labaKey, (jatahMap.get(labaKey) || 0) + (income - totalJatah));

  const sumBy = (items: { envelope: string; amount: number }[]) => {
    const m = new Map<string, number>();
    for (const i of items) m.set(i.envelope, (m.get(i.envelope) || 0) + i.amount);
    return m;
  };
  const keluarMap = sumBy(expenses);
  const masukMap = sumBy(
    transfers.map((t) => ({ envelope: t.to_envelope, amount: t.amount }))
  );
  const keluarTransferMap = sumBy(
    transfers.map((t) => ({ envelope: t.from_envelope, amount: t.amount }))
  );

  let totalDefisit = 0;
  const envelopes: EnvelopeResult[] = splits.map((s) => {
    const jatah = jatahMap.get(s.key) || 0;
    const keluar = keluarMap.get(s.key) || 0;
    const transferMasuk = masukMap.get(s.key) || 0;
    const transferKeluar = keluarTransferMap.get(s.key) || 0;
    const sisaMentah = jatah - keluar + transferMasuk - transferKeluar;
    const defisit = s.key === labaKey ? 0 : Math.max(0, -sisaMentah);
    totalDefisit += defisit;
    return {
      key: s.key,
      label: s.label,
      percentage: s.percentage,
      jatah,
      keluar,
      transferMasuk,
      transferKeluar,
      sisa: Math.max(0, sisaMentah),
      defisit,
    };
  });

  const laba = envelopes.find((e) => e.key === labaKey);
  const labaAkhir = laba
    ? laba.jatah - laba.keluar + laba.transferMasuk - laba.transferKeluar - totalDefisit
    : 0;
  if (laba) laba.sisa = Math.max(0, labaAkhir);

  return { envelopes, labaAkhir, totalDefisit };
}

// Distribusi USG tetap (persen dari total pemasukan USG).
export const USG_SPLITS: EnvelopeSplit[] = [
  { key: "dokter", label: "Gaji Dokter", percentage: 17.5 },
  { key: "operasional", label: "Operasional USG", percentage: 20 },
  { key: "cicilan", label: "Biaya Belanja Awal", percentage: 40 },
  { key: "karyawan", label: "Fee Karyawan", percentage: 5 },
  { key: "laba", label: "Laba Bersih", percentage: 17.5 },
];

// Pos USG yang terkunci: tidak boleh jadi sumber perpindahan.
export const USG_LOCKED: UsgEnvelope[] = ["dokter", "karyawan"];
