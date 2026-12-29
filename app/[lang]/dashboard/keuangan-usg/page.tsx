"use client";

import { useState, useEffect, useCallback } from "react";
import { createClient } from "@/app/utils/supabase/client";
import {
  DollarSign, PieChart, Activity, Wallet, Calendar, ArrowLeft,
  BarChart3, Plus, Trash2, Lock,
} from "lucide-react";
import Link from "next/link";
import {
  computeEnvelopes,
  USG_SPLITS,
  USG_LOCKED,
  type EnvelopeTransfer,
} from "@/lib/envelope";

interface UsgExpense {
  id: string;
  date: string;
  envelope: string;
  description: string;
  amount: number;
}

const ENVELOPE_STYLE: Record<string, { border: string; badge: string }> = {
  cicilan: { border: "border-t-red-500", badge: "bg-red-100 text-red-700" },
  operasional: { border: "border-t-orange-500", badge: "bg-orange-100 text-orange-700" },
  laba: { border: "border-t-green-500", badge: "bg-green-100 text-green-700" },
  dokter: { border: "border-t-blue-500", badge: "bg-blue-100 text-blue-700" },
  karyawan: { border: "border-t-purple-500", badge: "bg-purple-100 text-purple-700" },
};

export default function KeuanganUSGPage() {
  const supabase = createClient();

  const [selectedMonth, setSelectedMonth] = useState(
    new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }).substring(0, 7)
  );
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState<string | null>(null);

  const [totalPendapatan, setTotalPendapatan] = useState(0);
  const [totalPasien, setTotalPasien] = useState(0);
  const [rekapMingguan, setRekapMingguan] = useState({ m1: 0, m2: 0, m3: 0, m4: 0 });
  const [expenses, setExpenses] = useState<UsgExpense[]>([]);
  const [transfers, setTransfers] = useState<
    (EnvelopeTransfer & { id: string; created_at: string; note?: string | null })[]
  >([]);

  // Form pengeluaran
  const [expDate, setExpDate] = useState(
    new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" })
  );
  const [expEnvelope, setExpEnvelope] = useState("operasional");
  const [expDesc, setExpDesc] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expSaving, setExpSaving] = useState(false);

  // Modal pindah sisa
  const [transferTarget, setTransferTarget] = useState<{
    key: string; label: string; sisa: number; destinations: { key: string; label: string }[];
  } | null>(null);
  const [transferDest, setTransferDest] = useState("");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferNote, setTransferNote] = useState("");
  const [transferSaving, setTransferSaving] = useState(false);
  const [detailEnvelope, setDetailEnvelope] = useState<string | null>(null);

  useEffect(() => {
    const fetchRole = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase
          .from("profiles").select("role").eq("id", user.id).single();
        if (data) setUserRole(data.role);
      }
    };
    fetchRole();
  }, [supabase]);

  const fetchKeuangan = useCallback(async () => {
    setLoading(true);
    const year = parseInt(selectedMonth.split("-")[0]);
    const month = parseInt(selectedMonth.split("-")[1]);
    const startDate = `${year}-${String(month).padStart(2, "0")}-01`;
    const lastDay = new Date(year, month, 0).getDate();
    const endDate = `${year}-${String(month).padStart(2, "0")}-${lastDay}`;

    const { data, error } = await supabase
      .from("usg_reservations")
      .select("harga, tanggal_reservasi")
      .gte("tanggal_reservasi", startDate)
      .lte("tanggal_reservasi", endDate)
      .eq("status", "selesai");

    if (!error && data) {
      let total = 0;
      let m1 = 0, m2 = 0, m3 = 0, m4 = 0;
      data.forEach((p) => {
        total += p.harga;
        const day = parseInt(p.tanggal_reservasi.split("-")[2]);
        if (day <= 7) m1 += p.harga;
        else if (day <= 14) m2 += p.harga;
        else if (day <= 21) m3 += p.harga;
        else m4 += p.harga;
      });
      setTotalPendapatan(total);
      setTotalPasien(data.length);
      setRekapMingguan({ m1, m2, m3, m4 });
    }

    const { data: expData } = await supabase
      .from("usg_expenses")
      .select("id, date, envelope, description, amount")
      .gte("date", startDate)
      .lte("date", endDate)
      .order("date", { ascending: false });
    setExpenses(expData || []);

    const { data: trData } = await supabase
      .from("envelope_transfers")
      .select("id, created_at, from_envelope, to_envelope, amount, note")
      .eq("scope", "usg")
      .eq("period", selectedMonth)
      .order("created_at", { ascending: false });
    setTransfers(trData || []);

    setLoading(false);
  }, [selectedMonth, supabase]);

  useEffect(() => { fetchKeuangan(); }, [fetchKeuangan]);

  const result = computeEnvelopes({
    income: totalPendapatan,
    splits: USG_SPLITS,
    expenses: expenses.map((e) => ({ envelope: e.envelope, amount: Number(e.amount) || 0 })),
    transfers,
    labaKey: "laba",
  });
  const labelOf = (key: string) =>
    USG_SPLITS.find((s) => s.key === key)?.label || key;

  const handleAddExpense = async () => {
    const amount = Number(expAmount.replace(/[^0-9]/g, ""));
    if (!expDesc.trim() || !amount || amount <= 0) return;
    setExpSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from("usg_expenses").insert([{
      date: expDate,
      envelope: expEnvelope,
      description: expDesc.trim(),
      amount,
      created_by: user?.id || null,
    }]);
    setExpSaving(false);
    if (!error) {
      setExpDesc("");
      setExpAmount("");
      fetchKeuangan();
    }
  };

  const handleDeleteExpense = async (id: string) => {
    const { error } = await supabase.from("usg_expenses").delete().eq("id", id);
    if (!error) fetchKeuangan();
  };

  const openTransfer = (key: string, label: string, sisa: number) => {
    const destinations =
      key === "operasional"
        ? [
            { key: "laba", label: "Laba Bersih" },
            { key: "cicilan", label: "Biaya Belanja Awal" },
          ]
        : [{ key: "cicilan", label: "Biaya Belanja Awal" }];
    setTransferTarget({ key, label, sisa, destinations });
    setTransferDest(destinations[0].key);
    setTransferAmount(String(sisa));
  };

  const handleTransfer = async () => {
    if (!transferTarget) return;
    const amount = Number(transferAmount.replace(/[^0-9]/g, ""));
    if (!amount || amount <= 0 || amount > transferTarget.sisa) return;
    setTransferSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from("envelope_transfers").insert([{
      scope: "usg",
      period: selectedMonth,
      from_envelope: transferTarget.key,
      to_envelope: transferDest,
      amount,
      kind: "manual",
      note: transferNote || null,
      created_by: user?.id || null,
    }]);
    setTransferSaving(false);
    if (!error) {
      setTransferTarget(null);
      setTransferAmount("");
      setTransferNote("");
      fetchKeuangan();
    }
  };

  const formatRupiah = (angka: number) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency", currency: "IDR", minimumFractionDigits: 0,
    }).format(angka);

  const isOwner = userRole === "owner";

  return (
    <div className="space-y-8 animate-in fade-in duration-500 max-w-7xl mx-auto">
      {/* HEADER & FILTER BULAN */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link href="/dashboard" className="text-gray-400 hover:text-gray-600"><ArrowLeft size={20} /></Link>
            <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
              <Wallet className="text-pink-500" /> Manajemen Keuangan USG
            </h1>
          </div>
          <p className="text-gray-500 text-sm ml-7">Perhitungan bagi hasil, pengeluaran, dan sisa tiap pos khusus Owner.</p>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-sm font-bold text-gray-600 flex items-center gap-2">
            <Calendar size={18} /> Pilih Bulan:
          </label>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-4 py-2 border border-gray-200 rounded-xl focus:ring-2 focus:ring-pink-500 font-bold text-pink-600 bg-pink-50"
          />
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center items-center py-20 text-pink-500">
          <Activity className="animate-pulse w-10 h-10" />
        </div>
      ) : (
        <>
          {/* CARD TOTAL PENDAPATAN HERO */}
          <div className="bg-gradient-to-br from-pink-500 to-rose-600 rounded-3xl p-8 text-white shadow-lg relative overflow-hidden">
            <div className="absolute -right-10 -top-10 opacity-20">
              <PieChart size={200} />
            </div>
            <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div>
                <p className="text-pink-100 font-medium mb-2 flex items-center gap-2">
                  <DollarSign size={18} /> Total Pemasukan USG Kotor
                </p>
                <h2 className="text-4xl md:text-5xl font-black mb-2">{formatRupiah(totalPendapatan)}</h2>
                <p className="text-sm bg-white/20 inline-block px-3 py-1 rounded-full backdrop-blur-sm">
                  Dari total <b>{totalPasien}</b> pasien selesai bulan ini
                </p>
              </div>
              <div className="bg-white/15 rounded-2xl px-5 py-4 backdrop-blur-sm">
                <p className="text-pink-100 text-xs font-bold uppercase tracking-wider">Laba Bersih Akhir</p>
                <p className="text-2xl md:text-3xl font-black">{formatRupiah(result.labaAkhir)}</p>
              </div>
            </div>
          </div>

          {/* AMPLOP DISTRIBUSI BAGI HASIL */}
          <h3 className="text-xl font-bold text-gray-800 mt-10 mb-4 flex items-center gap-2">
            <Activity size={24} className="text-blue-500" /> Distribusi Bagi Hasil
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {result.envelopes.map((env) => {
              const style = ENVELOPE_STYLE[env.key] || ENVELOPE_STYLE.operasional;
              const locked = (USG_LOCKED as string[]).includes(env.key);
              const isLaba = env.key === "laba";
              const canTransfer =
                isOwner && !locked && env.sisa > 0 &&
                (env.key === "operasional" || env.key === "laba");
              const usedPct = env.jatah > 0 ? Math.min(100, (env.keluar / env.jatah) * 100) : 0;
              return (
                <div
                  key={env.key}
                  className={`bg-white p-6 rounded-2xl border-t-4 ${style.border} shadow-sm hover:shadow-md transition-all flex flex-col gap-3`}
                >
                  <div className="flex justify-between items-start">
                    <p className="text-gray-700 font-bold flex items-center gap-1.5">
                      {env.label}
                      {locked && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                          <Lock size={10} /> Terkunci
                        </span>
                      )}
                    </p>
                    <span className={`text-xs font-bold px-2 py-1 rounded-full ${style.badge}`}>
                      {env.percentage}%
                    </span>
                  </div>
                  <div className="space-y-1 text-xs text-gray-500">
                    <div className="flex justify-between"><span>Jatah</span><span className="font-semibold text-gray-700">{formatRupiah(env.jatah)}</span></div>
                    <div className="flex justify-between"><span>Keluar</span><span className="font-semibold text-red-500">{formatRupiah(env.keluar)}</span></div>
                    {env.transferMasuk > 0 && (
                      <div className="flex justify-between"><span>Pindahan masuk</span><span className="font-semibold text-green-600">+{formatRupiah(env.transferMasuk)}</span></div>
                    )}
                    {env.transferKeluar > 0 && (
                      <div className="flex justify-between"><span>Dipindah keluar</span><span className="font-semibold text-gray-700">-{formatRupiah(env.transferKeluar)}</span></div>
                    )}
                    {env.defisit > 0 && (
                      <div className="flex justify-between text-red-600 font-semibold"><span>Defisit ditutup laba</span><span>{formatRupiah(env.defisit)}</span></div>
                    )}
                    {isLaba && result.totalDefisit > 0 && (
                      <div className="flex justify-between text-red-600 font-semibold"><span>Tutup defisit pos lain</span><span>-{formatRupiah(result.totalDefisit)}</span></div>
                    )}
                  </div>
                  <div className="h-1.5 rounded-full bg-gray-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${env.defisit > 0 ? "bg-red-500" : "bg-pink-500"}`}
                      style={{ width: `${usedPct}%` }}
                    />
                  </div>
                  <div className="flex items-end justify-between gap-2 mt-auto">
                    <div>
                      <p className="text-[10px] font-bold text-gray-400 uppercase">{isLaba ? "Laba Bersih Akhir" : "Sisa"}</p>
                      <p className={`text-xl font-black ${isLaba ? "text-green-600" : "text-gray-900"}`}>
                        {formatRupiah(isLaba ? result.labaAkhir : env.sisa)}
                      </p>
                    </div>
                    <button
                      onClick={() => setDetailEnvelope(detailEnvelope === env.key ? null : env.key)}
                      className="text-[11px] font-bold text-gray-600 bg-white border border-gray-200 hover:bg-gray-100 px-3 py-1.5 rounded-lg transition-colors shrink-0"
                    >
                      {detailEnvelope === env.key ? "Tutup Rincian" : "Lihat Rincian"}
                    </button>
                    {canTransfer && (
                      <button
                        onClick={() => openTransfer(env.key, env.label, isLaba ? result.labaAkhir : env.sisa)}
                        className="text-[11px] font-bold text-white bg-green-600 hover:bg-green-700 px-3 py-1.5 rounded-lg transition-colors shrink-0"
                      >
                        Pindah Sisa
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* RINCIAN PENGELUARAN PER AMPLOP */}
          {detailEnvelope && (() => {
            const env = result.envelopes.find((e) => e.key === detailEnvelope);
            const items = expenses.filter((e) => e.envelope === detailEnvelope);
            if (!env) return null;
            return (
              <div className="bg-white border border-gray-200 rounded-3xl p-6 space-y-2 shadow-sm animate-in fade-in slide-in-from-top-2">
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="text-sm font-bold text-gray-800">Rincian Pengeluaran — {env.label}</p>
                  <p className="text-xs text-gray-500">
                    Total keluar <span className="font-black text-red-500">{formatRupiah(env.keluar)}</span>
                    {" "}dari jatah {formatRupiah(env.jatah)}
                  </p>
                </div>
                {items.length === 0 ? (
                  <p className="text-xs text-gray-400 italic">Belum ada pengeluaran dari amplop ini bulan ini.</p>
                ) : (
                  <div className="divide-y divide-gray-100">
                    {items.map((e) => (
                      <div key={e.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-gray-800 truncate">{e.description}</p>
                          <p className="text-gray-400">
                            {new Date(e.date).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}
                          </p>
                        </div>
                        <span className="font-black text-red-500 shrink-0">-{formatRupiah(Number(e.amount))}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* CATAT PENGELUARAN USG */}
          <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 mt-10 space-y-4">
            <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
              <Wallet size={20} className="text-pink-500" /> Pengeluaran USG Bulan Ini
            </h3>

            {isOwner && (
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                <input
                  type="date"
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none text-sm focus:ring-2 focus:ring-pink-500"
                />
                <select
                  value={expEnvelope}
                  onChange={(e) => setExpEnvelope(e.target.value)}
                  className="px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none text-sm focus:ring-2 focus:ring-pink-500"
                >
                  {USG_SPLITS.map((s) => (
                    <option key={s.key} value={s.key}>{s.label}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  placeholder="Keterangan, mis. kertas USG"
                  className="md:col-span-2 px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none text-sm focus:ring-2 focus:ring-pink-500"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value.replace(/[^0-9]/g, ""))}
                    placeholder="Nominal"
                    className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none text-sm font-bold focus:ring-2 focus:ring-pink-500"
                  />
                  <button
                    onClick={handleAddExpense}
                    disabled={expSaving || !expDesc.trim() || !Number(expAmount)}
                    className="shrink-0 inline-flex items-center gap-1 bg-pink-600 hover:bg-pink-700 disabled:opacity-40 text-white font-bold text-sm px-4 rounded-xl transition-colors"
                  >
                    <Plus size={16} /> Catat
                  </button>
                </div>
              </div>
            )}

            {expenses.length === 0 ? (
              <p className="text-sm text-gray-400 italic">Belum ada pengeluaran USG tercatat bulan ini.</p>
            ) : (
              <div className="divide-y divide-gray-100">
                {expenses.map((e) => (
                  <div key={e.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-800 truncate">{e.description}</p>
                      <p className="text-xs text-gray-400">
                        {new Date(e.date).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}
                        {" • "}{labelOf(e.envelope)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-black text-red-500">-{formatRupiah(Number(e.amount))}</span>
                      {isOwner && (
                        <button
                          onClick={() => handleDeleteExpense(e.id)}
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {transfers.length > 0 && (
              <div className="border-t border-gray-100 pt-3 space-y-1.5">
                <p className="text-xs font-bold text-gray-600 uppercase tracking-wider">Log Perpindahan Amplop USG</p>
                {transfers.map((t) => (
                  <div key={t.id} className="flex flex-wrap justify-between gap-2 text-xs text-gray-600">
                    <span>
                      {new Date(t.created_at).toLocaleDateString("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" })} —{" "}
                      {labelOf(t.from_envelope)} &rarr; {labelOf(t.to_envelope)}
                      {t.note ? ` (${t.note})` : ""}
                    </span>
                    <span className="font-bold text-gray-800">{formatRupiah(Number(t.amount))}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* REKAP MINGGU 1 - 4 */}
          <div className="mt-10">
            <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
              <BarChart3 size={20} className="text-gray-400" /> Detail Pemasukan per Minggu
            </h3>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: "Minggu 1", value: rekapMingguan.m1 },
                { label: "Minggu 2", value: rekapMingguan.m2 },
                { label: "Minggu 3", value: rekapMingguan.m3 },
                { label: "Minggu 4", value: rekapMingguan.m4 },
              ].map((w) => (
                <div key={w.label} className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm text-center">
                  <p className="text-xs font-bold text-gray-500 mb-2">{w.label}</p>
                  <h4 className="text-lg font-black text-gray-800">{formatRupiah(w.value)}</h4>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* MODAL PINDAH SISA AMPLOP USG */}
      {transferTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-xl w-full max-w-md p-6 space-y-4">
            <div>
              <h3 className="text-lg font-bold text-gray-800">Pindah Sisa {transferTarget.label}</h3>
              <p className="text-xs text-gray-500 mt-1">
                Sisa tersedia {formatRupiah(transferTarget.sisa)}. Perpindahan tercatat permanen di log.
              </p>
            </div>
            <div>
              <label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Tujuan</label>
              <select
                value={transferDest}
                onChange={(e) => setTransferDest(e.target.value)}
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none text-sm focus:ring-2 focus:ring-green-500"
              >
                {transferTarget.destinations.map((d) => (
                  <option key={d.key} value={d.key}>{d.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Nominal (Rp)</label>
              <input
                type="text"
                inputMode="numeric"
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value.replace(/[^0-9]/g, ""))}
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none text-sm font-bold focus:ring-2 focus:ring-green-500"
              />
              <p className="text-xs text-gray-400 mt-1">{formatRupiah(Number(transferAmount) || 0)}</p>
            </div>
            <div>
              <label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Catatan (opsional)</label>
              <input
                type="text"
                value={transferNote}
                onChange={(e) => setTransferNote(e.target.value)}
                placeholder="mis. tambah cicilan mesin"
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none text-sm focus:ring-2 focus:ring-green-500"
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setTransferTarget(null)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 text-gray-600 font-bold text-sm hover:bg-gray-50 transition-colors"
              >
                Batal
              </button>
              <button
                onClick={handleTransfer}
                disabled={transferSaving || !Number(transferAmount) || Number(transferAmount) > transferTarget.sisa}
                className="flex-1 px-4 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 disabled:opacity-40 text-white font-bold text-sm transition-colors"
              >
                {transferSaving ? "Menyimpan..." : "Pindahkan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
