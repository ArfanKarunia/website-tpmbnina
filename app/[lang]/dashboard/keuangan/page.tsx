"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { createClient } from "@/app/utils/supabase/client";
import { 
  Wallet, TrendingUp, TrendingDown, FileText, Download, Plus, RefreshCcw, 
  Filter, Box, Pencil, Trash2, Search, X, Calendar, Activity, Receipt, PieChart
} from "lucide-react";
import AddTransactionModal from "../AddTransactionModal";
import ActionModal from "../ActionModal";
import RekapHarianModal from "../RekapHarianModal";
import {
  classifyPmbExpense,
  computeEnvelopes,
  pmbEnvelopeKey,
  type EnvelopeTransfer,
} from "@/lib/envelope";

interface FinancialSplit {
  id: string;
  category_name: string;
  percentage: number;
}

interface Transaction {
  id: string;
  date: string;
  description: string;
  category: string;
  amount: number;
  quantity: number;
  type: 'in' | 'out';
  payment_method?: string | null;
}

export default function KeuanganPage() {
  const supabase = createClient();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  // ROLE STATE
  const [userRole, setUserRole] = useState<string | null>(null);

  // MODAL STATES
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);

  // ACTION MODAL STATES
  const [isActionModalOpen, setIsActionModalOpen] = useState(false);
  const [modalType, setModalType] = useState<"success" | "delete" | "confirm">("delete");
  const [deleteTarget, setDeleteTarget] = useState<{id: string, name: string} | null>(null);

  // FILTER TANGGAL STATES
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
  const firstDay = today.substring(0, 8) + '01';

  const [isFilterOpen, setIsFilterOpen] = useState(false); 
  const [searchTerm, setSearchTerm] = useState("");
  const [filterCategory, setFilterCategory] = useState("All");
  const [filterPaymentMethod, setFilterPaymentMethod] = useState("All");
  const [startDate, setStartDate] = useState(firstDay); 
  const [endDate, setEndDate] = useState(today); 

  // STATS STATE (Pemisahan Tunai & Non-Tunai)
  const [stats, setStats] = useState({
    income: 0,
    incomeTunai: 0,
    incomeNonTunai: 0,
    incomeQris: 0,
    incomeBpjs: 0,
    incomeBkkbn: 0,
    expense: 0,
    net: 0,
  });

  // FINANCIAL SPLITS STATE
  const [splits, setSplits] = useState<FinancialSplit[]>([]);

  // AMPLOP STATE (log perpindahan + modal pindah sisa)
  const [transfers, setTransfers] = useState<(EnvelopeTransfer & { id: string; created_at: string; note?: string | null })[]>([]);
  const [transferTarget, setTransferTarget] = useState<{ key: string; label: string; sisa: number } | null>(null);
  const [transferAmount, setTransferAmount] = useState("");
  const [transferNote, setTransferNote] = useState("");
  const [transferSaving, setTransferSaving] = useState(false);
  const [detailEnvelope, setDetailEnvelope] = useState<string | null>(null);

  const fetchTransfers = async () => {
    const period = (startDate || today).substring(0, 7);
    const { data, error } = await supabase
      .from("envelope_transfers")
      .select("id, created_at, from_envelope, to_envelope, amount, note")
      .eq("scope", "pmb")
      .eq("period", period)
      .order("created_at", { ascending: false });
    if (!error && data) setTransfers(data);
  };

  useEffect(() => { fetchTransfers(); }, [startDate]);

  const handleTransfer = async () => {
    if (!transferTarget) return;
    const amount = Number(transferAmount.replace(/[^0-9]/g, ""));
    if (!amount || amount <= 0 || amount > transferTarget.sisa) return;
    setTransferSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from("envelope_transfers").insert([{
      scope: "pmb",
      period: (startDate || today).substring(0, 7),
      from_envelope: transferTarget.key,
      to_envelope: "laba_bersih",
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
      fetchTransfers();
    }
  };

  const fetchSplits = async () => {
    const { data, error } = await supabase
      .from("financial_splits")
      .select("id, category_name, percentage")
      .order("created_at", { ascending: true });
    if (!error && data) {
      setSplits(data);
    }
  };

  // REKAP HARIAN STATES
  const [isRekapModalOpen, setIsRekapModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // AMBIL ROLE USER SAAT HALAMAN DIMUAT
  useEffect(() => {
    const fetchUserRole = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .single();
        if (data) setUserRole(data.role);
      }
    };
    fetchUserRole();
  }, [supabase]);

  // FUNGSI FETCH DARI SUPABASE
  const fetchTransactions = async (showLoading = true) => {
    if (showLoading) setIsLoading(true);
    
    let allFetchedData: Transaction[] = [];
    let fetchMore = true;
    let currPage = 0;
    const PAGE_SIZE = 1000; 

    while (fetchMore) {
      let query = supabase
        .from("transactions")
        .select("*")
        .order("date", { ascending: false })
        .order("created_at", { ascending: false })
        .range(currPage * PAGE_SIZE, (currPage + 1) * PAGE_SIZE - 1); 

      if (startDate) query = query.gte("date", startDate);
      if (endDate) query = query.lte("date", endDate);

      const { data, error } = await query;

      if (error) {
        console.error("Error fetching transactions:", error);
        break; 
      }

      if (data) {
        allFetchedData = [...allFetchedData, ...(data as Transaction[])];
        
        if (data.length < PAGE_SIZE) {
          fetchMore = false; 
        } else {
          currPage++; 
        }
      } else {
        fetchMore = false;
      }
    }

    const uniqueData = Array.from(new Map(allFetchedData.map(item => [item.id, item])).values())

    setTransactions(uniqueData);
    if (showLoading) setIsLoading(false);
    fetchSplits();
  };

  useEffect(() => { 
    fetchTransactions(); 
    fetchSplits();
  }, [startDate, endDate]);

  // Helper penentuan metode pembayaran (prioritas payment_method, fallback tag deskripsi, default CASH)
  const getTransactionMethod = (trx: Transaction): "CASH" | "QRIS" | "BPJS" | "BKKBN" => {
    if (trx.payment_method) {
      const pm = trx.payment_method.toUpperCase();
      if (pm === "QRIS") return "QRIS";
      if (pm === "BPJS") return "BPJS";
      if (pm === "BKKBN") return "BKKBN";
      return "CASH";
    }
    const desc = trx.description || "";
    if (desc.includes("[QRIS]")) return "QRIS";
    if (desc.includes("[BPJS]")) return "BPJS";
    if (desc.includes("[BKKBN]")) return "BKKBN";
    return "CASH";
  };

  const filteredTransactions = useMemo(() => {
    // Staff ikut mencatat pengeluaran berdasarkan aturan baru, jadi
    // transaksi Operasional & Maintenance juga tampil untuk staff.
    return transactions.filter((t) => {
      const matchSearch = t.description.toLowerCase().includes(searchTerm.toLowerCase());
      const matchCategory = filterCategory === "All" || t.category === filterCategory;
      
      // Filter Metode Pembayaran (HANYA aktif untuk role owner)
      let matchMethod = true;
      if (userRole === 'owner' && filterPaymentMethod !== "All") {
        const method = getTransactionMethod(t);
        if (filterPaymentMethod === "Tunai" || filterPaymentMethod === "CASH") {
          matchMethod = method === "CASH";
        } else {
          matchMethod = method === filterPaymentMethod;
        }
      }

      return matchSearch && matchCategory && matchMethod;
    });
  }, [transactions, searchTerm, filterCategory, filterPaymentMethod, userRole]);

  useEffect(() => {
    let totalIncome = 0;
    let incomeTunai = 0;
    let incomeQris = 0;
    let incomeBpjs = 0;
    let incomeBkkbn = 0;
    let totalExpense = 0;

    filteredTransactions.forEach((t) => {
      const amt = Number(t.amount) || 0;
      if (t.type === 'in') {
        totalIncome += amt;
        const method = getTransactionMethod(t);
        if (method === 'CASH') {
          incomeTunai += amt;
        } else if (method === 'QRIS') {
          incomeQris += amt;
        } else if (method === 'BPJS') {
          incomeBpjs += amt;
        } else if (method === 'BKKBN') {
          incomeBkkbn += amt;
        }
      } else {
        totalExpense += amt;
      }
    });

    const incomeNonTunai = incomeQris + incomeBpjs + incomeBkkbn;

    setStats({
      income: totalIncome,
      incomeTunai,
      incomeNonTunai,
      incomeQris,
      incomeBpjs,
      incomeBkkbn,
      expense: totalExpense,
      net: totalIncome - totalExpense,
    });
  }, [filteredTransactions]);


  const handleDeleteClick = (id: string, description: string) => {
    setDeleteTarget({ id, name: description });
    setModalType("delete"); 
    setIsActionModalOpen(true);
  };

  const executeAction = async () => {
    if (modalType === "delete" && deleteTarget) {
        const { error } = await supabase.from("transactions").delete().eq("id", deleteTarget.id);
        if (error) {
            alert("Gagal menghapus: " + error.message);
            setIsActionModalOpen(false);
        } else {
            setModalType("success");
            fetchTransactions(false);
        }
    }
  };

  const handleCloseActionModal = () => {
      setIsActionModalOpen(false);
      setDeleteTarget(null);
  };

  const handleEdit = (trx: Transaction) => {
    setEditingTransaction(trx);
    setIsModalOpen(true);
  };

  const handleAdd = () => {
    setEditingTransaction(null);
    setIsModalOpen(true);
  };

  const handleExportExcel = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const startPeriod = startDate.substring(0, 7);
      const endPeriod = endDate.substring(0, 7);
      const { data: transferData, error: transferError } = await supabase
        .from("envelope_transfers")
        .select("id, created_at, from_envelope, to_envelope, amount, note")
        .eq("scope", "pmb")
        .gte("period", startPeriod)
        .lte("period", endPeriod)
        .order("created_at", { ascending: true });
      if (transferError) throw transferError;

      const { buildKeuanganWorkbook } = await import("@/lib/keuanganExport");
      const workbook = buildKeuanganWorkbook({
        transactions,
        splits,
        transfers: transferData || [],
        startDate,
        endDate,
      });
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Laporan_Keuangan_TPMB_${startDate}_sampai_${endDate}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Gagal export Excel keuangan:", error);
      alert("Export Excel gagal. Coba lagi setelah data selesai dimuat.");
    } finally {
      setIsExporting(false);
    }
  };

  const formatRupiah = (num: number) => {
    return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(num);
  };

  const printDate = (dateStr: string) => {
    if(!dateStr) return "-";
    return new Date(dateStr).toLocaleDateString("id-ID", { day: 'numeric', month: 'short', year: 'numeric' });
  };

  return (
    <div className="space-y-6 md:space-y-8 animate-in fade-in duration-500 max-w-7xl mx-auto w-full min-w-0">
      
      {/* HEADER YANG DIPERBARUI AGAR RESPONSIVE 100% DI MOBILE */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-4 md:p-6 rounded-2xl shadow-sm border border-gray-100">
        <div className="w-full lg:w-auto">
          <h1 className="text-xl md:text-2xl font-bold text-gray-800">Laporan Keuangan</h1>
          <p className="text-gray-500 text-xs md:text-sm mt-1">
             Periode: <span className="font-bold text-gray-700 bg-gray-100 px-2 py-0.5 rounded-md inline-block mt-1 sm:mt-0">{printDate(startDate)} - {printDate(endDate)}</span>
          </p>
        </div>
        
        {/* 🔥 Trik Flex 2 Baris untuk HP, 1 Baris untuk Laptop */}
        <div className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto mt-2 lg:mt-0">
           {/* Baris 1 di HP */}
           <div className="flex gap-2 w-full sm:w-auto">
             <button onClick={() => fetchTransactions()} className="flex-shrink-0 flex items-center justify-center p-2.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors">
                <RefreshCcw size={18} className={isLoading ? "animate-spin" : ""} />
             </button>
             <button 
               onClick={() => setIsFilterOpen(!isFilterOpen)}
               className={`flex-1 sm:w-auto flex items-center justify-center gap-2 border px-3 py-2.5 rounded-xl transition-colors text-xs md:text-sm font-medium
                 ${isFilterOpen ? "bg-gray-100 border-gray-300 text-gray-900" : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"}
               `}
             >
               <Filter size={16} /> Filter
             </button>
           </div>
           
           {/* Baris 2 di HP */}
           <div className="flex gap-2 w-full sm:w-auto">
             <button onClick={() => setIsRekapModalOpen(true)} className="flex-1 sm:w-auto flex items-center justify-center gap-1.5 bg-pink-100 text-pink-700 border border-pink-200 px-3 py-2.5 rounded-xl hover:bg-pink-200 transition-colors text-xs md:text-sm font-bold truncate">
               <Receipt size={16} className="shrink-0" /> Rekap Harian
             </button>

             {userRole === "owner" && (
               <button
                 onClick={handleExportExcel}
                 disabled={isExporting || isLoading}
                 className="flex-1 sm:w-auto flex items-center justify-center gap-1.5 bg-green-600 text-white px-3 py-2.5 rounded-xl hover:bg-green-700 disabled:opacity-50 transition-colors text-xs md:text-sm font-bold shadow-md truncate"
               >
                 <Download size={16} className="shrink-0" /> {isExporting ? "Menyiapkan..." : "Export Excel"}
               </button>
             )}

             <button onClick={handleAdd} className="flex-1 sm:w-auto flex items-center justify-center gap-1.5 bg-blue-600 text-white px-3 py-2.5 rounded-xl hover:bg-blue-700 transition-colors text-xs md:text-sm font-bold shadow-md truncate">
               <Plus size={16} className="shrink-0" /> Catat Transaksi
             </button>
           </div>
        </div>
      </div>

      {/* FILTER PANEL */}
      {isFilterOpen && (
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm animate-in fade-in slide-in-from-top-2">
           <div className="flex flex-col md:flex-row gap-4 items-end flex-wrap">
              <div className="w-full md:flex-1 min-w-[180px]">
                 <label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Cari Transaksi</label>
                 <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input type="text" placeholder="Cari nama..." className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                 </div>
              </div>
              
              <div className="w-full md:flex-1 min-w-[220px] flex gap-2">
                 <div className="w-1/2">
                   <label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Dari Tanggal</label>
                   <input type="date" className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm text-gray-700" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                 </div>
                 <div className="w-1/2">
                   <label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Sampai Tanggal</label>
                   <input type="date" className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm text-gray-700" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                 </div>
              </div>

              <div className="w-full md:flex-1 min-w-[160px]">
                 <label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Kategori</label>
                 <select className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm" value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
                    <option value="All">Semua Kategori</option>
                    <option value="Layanan Medis">Layanan Medis</option>
                    <option value="Obat & Vitamin">Obat & Vitamin</option>
                    <option value="Alat Kesehatan">Alat Kesehatan</option>
                    <option value="Operasional">Operasional</option>
                    <option value="Maintenance">Maintenance</option>
                    <option value="Lainnya">Lainnya</option>
                 </select>
              </div>

              {/* Filter Metode Pembayaran (HANYA tampil untuk role owner) */}
              {userRole === "owner" && (
                <div className="w-full md:flex-1 min-w-[150px]">
                   <label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Metode Pembayaran</label>
                   <select 
                     className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm font-medium" 
                     value={filterPaymentMethod} 
                     onChange={(e) => setFilterPaymentMethod(e.target.value)}
                   >
                      <option value="All">Semua</option>
                      <option value="Tunai">Tunai</option>
                      <option value="QRIS">QRIS</option>
                      <option value="BPJS">BPJS</option>
                      <option value="BKKBN">BKKBN</option>
                   </select>
                </div>
              )}

              <button onClick={() => { setSearchTerm(""); setFilterCategory("All"); setFilterPaymentMethod("All"); setStartDate(firstDay); setEndDate(today); }} className="w-full md:w-auto px-4 py-2 text-gray-500 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors text-sm font-medium">Reset</button>
           </div>
        </div>
      )}

      {/* 🔥 STATS DENGAN ROLE-BASED ACCESS (HANYA MUNCUL JIKA OWNER) */}
      {userRole === "owner" && (
        <div className="space-y-4 md:space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
            <div className="bg-white p-5 md:p-6 rounded-2xl border border-gray-100 shadow-sm relative overflow-hidden group">
              <div className="relative z-10">
                <p className="text-[10px] md:text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Total Pemasukan (Terfilter)</p>
                <h3 className="text-xl md:text-2xl font-bold text-green-600">{isLoading ? "..." : formatRupiah(stats.income)}</h3>

                <div className="mt-3 pt-3 border-t border-gray-100 space-y-1.5 text-xs">
                  <div className="flex justify-between items-center text-gray-700">
                    <span className="font-medium flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span>
                      Tunai:
                    </span>
                    <span className="font-bold text-gray-900">{isLoading ? "..." : formatRupiah(stats.incomeTunai)}</span>
                  </div>
                  <div className="flex justify-between items-center text-gray-700">
                    <span className="font-medium flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-blue-500 inline-block"></span>
                      Non-Tunai:
                    </span>
                    <span className="font-bold text-gray-900">{isLoading ? "..." : formatRupiah(stats.incomeNonTunai)}</span>
                  </div>
                  <div className="pl-3.5 space-y-0.5 text-[11px] text-gray-500">
                    <div className="flex justify-between">
                      <span>• QRIS:</span>
                      <span className="font-semibold text-gray-700">{isLoading ? "..." : formatRupiah(stats.incomeQris)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>• BPJS:</span>
                      <span className="font-semibold text-gray-700">{isLoading ? "..." : formatRupiah(stats.incomeBpjs)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>• BKKBN:</span>
                      <span className="font-semibold text-gray-700">{isLoading ? "..." : formatRupiah(stats.incomeBkkbn)}</span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="absolute right-4 top-4 text-green-50 opacity-50 group-hover:scale-110 transition-transform"><Wallet size={60} className="md:w-20 md:h-20" /></div>
            </div>
            <div className="bg-white p-5 md:p-6 rounded-2xl border border-gray-100 shadow-sm relative overflow-hidden group">
              <div className="relative z-10">
                <p className="text-[10px] md:text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Pengeluaran (Terfilter)</p>
                <h3 className="text-xl md:text-2xl font-bold text-red-500">{isLoading ? "..." : formatRupiah(stats.expense)}</h3>
              </div>
              <div className="absolute right-4 top-4 text-red-50 opacity-50 group-hover:scale-110 transition-transform"><FileText size={60} className="md:w-20 md:h-20" /></div>
            </div>
            <div className="bg-blue-600 p-5 md:p-6 rounded-2xl shadow-lg shadow-blue-200 relative overflow-hidden text-white group">
              <div className="relative z-10">
                <p className="text-[10px] md:text-xs font-bold text-blue-200 uppercase tracking-wider mb-1">Saldo Bersih</p>
                <h3 className="text-2xl md:text-3xl font-bold">{isLoading ? "..." : formatRupiah(stats.net)}</h3>
              </div>
              <div className="absolute -right-4 -bottom-4 text-blue-500 opacity-40 group-hover:scale-110 transition-transform"><Wallet size={100} className="md:w-[120px] md:h-[120px]" /></div>
            </div>
          </div>

          {/* AMPLOP KEUANGAN BULAN INI */}
          {(() => {
            const periodIncome = transactions
              .filter((t) => t.type === "in")
              .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
            const classified = transactions
              .filter((t) => t.type === "out")
              .map((t) => ({ trx: t, ...classifyPmbExpense(t.category, t.description) }));
            const unclassified = classified.filter((c) => !c.classified);
            const result = computeEnvelopes({
              income: periodIncome,
              splits: splits.map((item) => ({
                key: pmbEnvelopeKey(item.category_name),
                label: item.category_name,
                percentage: Number(item.percentage),
              })),
              expenses: classified.map((c) => ({
                envelope: c.envelope,
                amount: Number(c.trx.amount) || 0,
              })),
              transfers,
              labaKey: "laba_bersih",
            });
            const labelOf = (key: string) =>
              result.envelopes.find((e) => e.key === key)?.label || key;
            return (
              <div className="bg-white p-5 md:p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
                  <div>
                    <h2 className="text-base md:text-lg font-bold text-gray-800 flex items-center gap-2">
                      <PieChart className="text-pink-500" size={20} />
                      Perhitungan Keuangan PMB
                    </h2>
                    <p className="text-gray-400 text-xs mt-0.5">
                      Jatah dari total pemasukan periode: <span className="font-bold text-green-600">{formatRupiah(periodIncome)}</span>.
                      Pengeluaran memotong amplopnya sendiri; laba bersih hanya berkurang untuk menutup defisit.
                    </p>
                  </div>
                  <Link
                    href="/dashboard/cms/pengaturan-keuangan"
                    className="text-xs font-semibold text-pink-600 hover:text-pink-700 hover:underline flex items-center gap-1 w-fit"
                  >
                    Kelola Persentase &rarr;
                  </Link>
                </div>

                {splits.length === 0 ? (
                  <p className="text-xs text-gray-400 italic">Belum ada data pengaturan alokasi persentase.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
                    {result.envelopes.map((env) => {
                      const isLaba = env.key === "laba_bersih";
                      const usedPct = env.jatah > 0 ? Math.min(100, (env.keluar / env.jatah) * 100) : 0;
                      return (
                        <div
                          key={env.key}
                          className={`p-4 rounded-2xl border flex flex-col justify-between gap-2 ${
                            isLaba
                              ? "border-green-200 bg-green-50/70"
                              : "border-gray-100 bg-gray-50/60"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-bold text-gray-700 line-clamp-1">{env.label}</span>
                            <span className="text-xs font-extrabold text-pink-600 bg-pink-50 px-2 py-0.5 rounded-full border border-pink-100 shrink-0">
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
                              <div className="flex justify-between"><span>Dipindah ke laba</span><span className="font-semibold text-gray-700">-{formatRupiah(env.transferKeluar)}</span></div>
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
                          <div className="flex items-end justify-between gap-2">
                            <div>
                              <p className="text-[10px] font-bold text-gray-400 uppercase">{isLaba ? "Laba Bersih Akhir" : "Sisa"}</p>
                              <p className={`text-base md:text-lg font-extrabold ${isLaba ? "text-green-700" : "text-gray-900"}`}>
                                {formatRupiah(isLaba ? result.labaAkhir : env.sisa)}
                              </p>
                            </div>
                            <button
                              onClick={() => setDetailEnvelope(detailEnvelope === env.key ? null : env.key)}
                              className="text-[11px] font-bold text-gray-600 bg-white border border-gray-200 hover:bg-gray-100 px-3 py-1.5 rounded-lg transition-colors shrink-0"
                            >
                              {detailEnvelope === env.key ? "Tutup Rincian" : "Lihat Rincian"}
                            </button>
                            {!isLaba && env.sisa > 0 && (
                              <button
                                onClick={() => {
                                  setTransferTarget({ key: env.key, label: env.label, sisa: env.sisa });
                                  setTransferAmount(String(env.sisa));
                                }}
                                className="text-[11px] font-bold text-white bg-green-600 hover:bg-green-700 px-3 py-1.5 rounded-lg transition-colors shrink-0"
                              >
                                Pindah ke Laba
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {detailEnvelope && (() => {
                  const env = result.envelopes.find((e) => e.key === detailEnvelope);
                  const items = classified
                    .filter((c) => c.envelope === detailEnvelope)
                    .sort((a, b) => (a.trx.date < b.trx.date ? 1 : -1));
                  if (!env) return null;
                  return (
                    <div className="border border-gray-200 rounded-2xl p-4 space-y-2 bg-gray-50/60 animate-in fade-in slide-in-from-top-2">
                      <div className="flex flex-wrap justify-between gap-2">
                        <p className="text-sm font-bold text-gray-800">Rincian Pengeluaran — {env.label}</p>
                        <p className="text-xs text-gray-500">
                          Total keluar <span className="font-black text-red-500">{formatRupiah(env.keluar)}</span>
                          {" "}dari jatah {formatRupiah(env.jatah)}
                        </p>
                      </div>
                      {items.length === 0 ? (
                        <p className="text-xs text-gray-400 italic">Belum ada pengeluaran dari amplop ini pada periode terpilih.</p>
                      ) : (
                        <div className="divide-y divide-gray-200/70">
                          {items.map((c) => (
                            <div key={c.trx.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                              <div className="min-w-0">
                                <p className="font-semibold text-gray-800 truncate">{c.trx.description}</p>
                                <p className="text-gray-400">
                                  {new Date(c.trx.date).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })}
                                  {" • "}{c.trx.category}
                                  {!c.classified ? " • belum terklasifikasi" : ""}
                                </p>
                              </div>
                              <span className="font-black text-red-500 shrink-0">-{formatRupiah(Number(c.trx.amount) || 0)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {unclassified.length > 0 && (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
                    {unclassified.length} pengeluaran belum terklasifikasi (masuk overhead):{" "}
                    {unclassified.slice(0, 3).map((c) => c.trx.description).join(", ")}
                    {unclassified.length > 3 ? ", …" : ""}. Perbaiki kategori/keterangan agar masuk amplop yang benar.
                  </p>
                )}

                {transfers.length > 0 && (
                  <div className="border-t border-gray-100 pt-3 space-y-1.5">
                    <p className="text-xs font-bold text-gray-600 uppercase tracking-wider">Log Perpindahan Amplop</p>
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
            );
          })()}
        </div>
      )}

      {/* TABEL RESPONSIVE */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden w-full min-w-0">
        <div className="overflow-x-auto w-full">
          <table className="w-full text-sm text-left min-w-[780px]">
            <thead className="bg-gray-50 text-gray-500 font-medium">
              <tr className="text-xs uppercase tracking-wider">
                <th className="px-4 py-4 md:px-6">Tanggal</th>
                <th className="px-4 py-4 md:px-6">Keterangan</th>
                <th className="px-4 py-4 md:px-6">Kategori</th>
                <th className="px-4 py-4 md:px-6 text-center">Metode</th>
                <th className="px-4 py-4 md:px-6 text-right">Jumlah</th>
                <th className="px-4 py-4 md:px-6 text-center">Status</th>
                <th className="px-4 py-4 md:px-6 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {isLoading && transactions.length === 0 ? (
                 <tr><td colSpan={7} className="px-6 py-8 text-center text-gray-400">Memuat data...</td></tr>
              ) : filteredTransactions.length > 0 ? (
                filteredTransactions.map((trx) => {
                  const method = getTransactionMethod(trx);
                  return (
                    <tr key={trx.id} className="hover:bg-gray-50 transition-colors group">
                      <td className="px-4 py-3 md:px-6 md:py-4 text-gray-500 w-28 md:w-32 whitespace-nowrap text-xs md:text-sm">
                        {new Date(trx.date).toLocaleDateString("id-ID", { day: 'numeric', month: 'short', year: 'numeric' })}
                      </td>
                      <td className="px-4 py-3 md:px-6 md:py-4">
                        <div className="font-bold text-gray-800 text-xs md:text-sm">{trx.description}</div>
                        {trx.quantity > 1 && (
                           <div className="flex items-center gap-1 mt-1 text-[10px] md:text-xs text-blue-600 bg-blue-50 w-fit px-2 py-0.5 rounded-md font-medium">
                              <Box size={10} className="md:w-3 md:h-3" /> {trx.quantity} Item x @{formatRupiah(trx.amount / trx.quantity)}
                           </div>
                        )}
                      </td>
                      <td className="px-4 py-3 md:px-6 md:py-4">
                        <span className={`px-2 py-1 md:px-3 rounded-full text-[9px] md:text-xs font-bold whitespace-nowrap 
                          ${trx.category === 'Obat & Vitamin' ? 'bg-purple-100 text-purple-700' : 
                            trx.category === 'Layanan Medis' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600'}`}>
                          {trx.category}
                        </span>
                      </td>
                      <td className="px-4 py-3 md:px-6 md:py-4 text-center">
                        <span className={`px-2.5 py-1 rounded-full text-[9px] md:text-xs font-bold whitespace-nowrap inline-block
                          ${method === 'QRIS' ? 'bg-blue-100 text-blue-700' : 
                            method === 'BPJS' ? 'bg-teal-100 text-teal-700' : 
                            method === 'BKKBN' ? 'bg-amber-100 text-amber-700' : 
                            'bg-emerald-100 text-emerald-700'}`}>
                          {method === 'CASH' ? 'Tunai' : method}
                        </span>
                      </td>
                      <td className={`px-4 py-3 md:px-6 md:py-4 text-right font-black whitespace-nowrap text-xs md:text-sm ${trx.type === 'in' ? 'text-green-600' : 'text-red-500'}`}>
                        {trx.type === 'in' ? '+' : '-'} {formatRupiah(trx.amount)}
                      </td>
                      <td className="px-4 py-3 md:px-6 md:py-4 text-center">
                        <span className="text-green-600 text-[10px] md:text-xs font-bold bg-green-50 px-2 py-1 rounded-md">Lunas</span>
                      </td>
                      <td className="px-4 py-3 md:px-6 md:py-4 text-center">
                         <div className="flex items-center justify-center gap-1.5 md:gap-2 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                            <button onClick={() => handleEdit(trx)} className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"><Pencil size={14} className="md:w-4 md:h-4" /></button>
                            <button onClick={() => handleDeleteClick(trx.id, trx.description)} className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"><Trash2 size={14} className="md:w-4 md:h-4" /></button>
                         </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr><td colSpan={7} className="px-6 py-12 text-center text-gray-400 italic">Data tidak ditemukan sesuai filter rentang tanggal.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL REKAP HARIAN */}
      <RekapHarianModal 
        isOpen={isRekapModalOpen} 
        onClose={() => setIsRekapModalOpen(false)} 
        transactions={transactions} 
        userRole={userRole} 
      />


      {/* MODAL PINDAH SISA AMPLOP KE LABA BERSIH */}
      {transferTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-xl w-full max-w-md p-6 space-y-4">
            <div>
              <h3 className="text-lg font-bold text-gray-800">Pindah Sisa ke Laba Bersih</h3>
              <p className="text-xs text-gray-500 mt-1">
                Dari amplop <span className="font-bold">{transferTarget.label}</span> (sisa {formatRupiah(transferTarget.sisa)}).
                Perpindahan tercatat permanen di log.
              </p>
            </div>
            <div>
              <label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Nominal (Rp)</label>
              <input
                type="text"
                inputMode="numeric"
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value.replace(/[^0-9]/g, ""))}
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 outline-none text-sm font-bold"
              />
              <p className="text-xs text-gray-400 mt-1">{formatRupiah(Number(transferAmount) || 0)}</p>
            </div>
            <div>
              <label className="text-xs font-bold text-gray-500 uppercase mb-1 block">Catatan (opsional)</label>
              <input
                type="text"
                value={transferNote}
                onChange={(e) => setTransferNote(e.target.value)}
                placeholder="mis. sisa akhir bulan"
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-green-500 outline-none text-sm"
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

      <AddTransactionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSaved={() => fetchTransactions(false)}
        transactionToEdit={editingTransaction}
      />
      <ActionModal isOpen={isActionModalOpen} onClose={handleCloseActionModal} onConfirm={executeAction} type={modalType} title={modalType === "delete" ? "Hapus Transaksi?" : "Berhasil!"} description={modalType === "delete" ? `Apakah Anda yakin ingin menghapus data "${deleteTarget?.name}"?` : "Data transaksi berhasil dihapus."} confirmText={modalType === "delete" ? "Hapus Sekarang" : "Tutup"} />
    </div>
  );
}
