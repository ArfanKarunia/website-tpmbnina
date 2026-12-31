"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/app/utils/supabase/client";
import {
  Pencil,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
  Settings2,
  RefreshCcw,
  Save,
  X,
  Clock,
} from "lucide-react";
import {
  DEFAULT_USG_SCHEDULE,
  USG_DAY_NAMES,
  USG_SCHEDULE_DISPLAY_ORDER,
  fetchUsgSchedule,
  timeToMinutes,
  type UsgScheduleSetting,
} from "@/lib/usgSchedule";

interface USGPrice {
  id: string;
  package_name: string;
  price: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export default function HargaUSGCMSPage() {
  const supabase = createClient();
  const [prices, setPrices] = useState<USGPrice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [userRole, setUserRole] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPrice, setEditingPrice] = useState<USGPrice | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    package_name: "",
    price: 0,
    is_active: true,
  });
  const [isSaving, setIsSaving] = useState(false);

  // Pengaturan jadwal USG (diubah owner/Bidan Nina tanpa perlu edit kode)
  const [schedule, setSchedule] = useState<UsgScheduleSetting[]>(DEFAULT_USG_SCHEDULE);
  const [isScheduleLoading, setIsScheduleLoading] = useState(true);
  const [isScheduleSaving, setIsScheduleSaving] = useState(false);
  const [scheduleMessage, setScheduleMessage] = useState("");
  const [scheduleError, setScheduleError] = useState("");

  useEffect(() => {
    fetchData();
  }, [supabase]);

  const fetchData = async () => {
    setIsLoading(true);
    // Cek role user
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();
      setUserRole(profile?.role || null);
    }

    // Ambil data harga
    const { data, error } = await supabase
      .from("usg_prices")
      .select("*")
      .order("price", { ascending: true });

    if (!error && data) {
      setPrices(data);
    }

    const scheduleResult = await fetchUsgSchedule(supabase);
    setSchedule(scheduleResult.schedule);
    setScheduleError(
      scheduleResult.error
        ? "Pengaturan jadwal dari database belum terbaca. Jadwal bawaan tetap dipakai; pastikan migrasi jadwal USG sudah dijalankan sebelum menyimpan perubahan."
        : ""
    );
    setIsScheduleLoading(false);
    setIsLoading(false);
  };

  const handleOpenModal = (priceItem: USGPrice | null = null) => {
    if (priceItem) {
      setEditingPrice(priceItem);
      setFormData({
        package_name: priceItem.package_name,
        price: priceItem.price,
        is_active: priceItem.is_active,
      });
    } else {
      setEditingPrice(null);
      setFormData({ package_name: "", price: 0, is_active: true });
    }
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);

    try {
      if (editingPrice) {
        // Update
        const { error } = await supabase
          .from("usg_prices")
          .update({
            package_name: formData.package_name,
            price: formData.price,
            is_active: formData.is_active,
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingPrice.id);

        if (error) throw error;
      } else {
        // Insert
        const { error } = await supabase.from("usg_prices").insert([
          {
            package_name: formData.package_name,
            price: formData.price,
            is_active: formData.is_active,
          },
        ]);

        if (error) throw error;
      }

      setIsModalOpen(false);
      fetchData();
    } catch (error: any) {
      alert("Gagal menyimpan: " + error.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (confirm(`Apakah Anda yakin ingin menghapus paket "${name}"?`)) {
      const { error } = await supabase.from("usg_prices").delete().eq("id", id);
      if (error) alert("Gagal menghapus: " + error.message);
      else fetchData();
    }
  };

  const updateScheduleDay = (
    dayOfWeek: number,
    patch: Partial<UsgScheduleSetting>
  ) => {
    setSchedule((current) =>
      current.map((item) =>
        item.day_of_week === dayOfWeek ? { ...item, ...patch } : item
      )
    );
    setScheduleMessage("");
  };

  const handleSaveSchedule = async () => {
    const activeDays = schedule.filter((item) => item.is_active);
    if (activeDays.length === 0) {
      setScheduleError("Minimal satu hari USG harus aktif.");
      return;
    }

    const invalidDay = schedule.find(
      (item) => timeToMinutes(item.end_time) <= timeToMinutes(item.start_time)
    );
    if (invalidDay) {
      setScheduleError(
        `Jam selesai ${USG_DAY_NAMES[invalidDay.day_of_week]} harus lebih akhir dari jam mulai.`
      );
      return;
    }

    setIsScheduleSaving(true);
    setScheduleError("");
    setScheduleMessage("");

    const { error } = await supabase
      .from("usg_schedule_settings")
      .upsert(
        schedule.map((item) => ({
          day_of_week: item.day_of_week,
          is_active: item.is_active,
          start_time: item.start_time,
          end_time: item.end_time,
          updated_at: new Date().toISOString(),
        })),
        { onConflict: "day_of_week" }
      );

    setIsScheduleSaving(false);
    if (error) {
      setScheduleError(
        "Jadwal belum tersimpan. Pastikan migrasi pengaturan jadwal USG sudah dijalankan dan akun yang dipakai adalah owner."
      );
      return;
    }

    setScheduleMessage(
      "Jadwal USG tersimpan. Halaman reservasi dan informasi USG akan mengikuti jadwal terbaru."
    );
  };

  const formatRupiah = (num: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      minimumFractionDigits: 0,
    }).format(num);
  };

  if (isLoading && !userRole) {
    return (
      <div className="flex justify-center items-center h-64">
        <RefreshCcw className="animate-spin text-pink-500" size={32} />
      </div>
    );
  }

  if (userRole !== "owner") {
    return (
      <div className="flex flex-col items-center justify-center h-96 text-center">
        <XCircle className="w-16 h-16 text-red-500 mb-4" />
        <h2 className="text-2xl font-bold text-gray-800">Akses Ditolak</h2>
        <p className="text-gray-500 mt-2">
          Halaman ini hanya dapat diakses oleh Owner.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 md:space-y-8 animate-in fade-in duration-500 max-w-7xl mx-auto w-full">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 md:p-6 rounded-2xl shadow-sm border border-gray-100">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-gray-800 flex items-center gap-2">
            <Settings2 className="text-pink-600" /> Harga & Jadwal USG
          </h1>
          <p className="text-gray-500 text-xs md:text-sm mt-1">
            Kelola tarif, hari, dan jam USG secara dinamis.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => fetchData()}
            className="p-2.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors"
          >
            <RefreshCcw size={18} className={isLoading ? "animate-spin" : ""} />
          </button>
          <button
            onClick={() => handleOpenModal()}
            className="flex items-center gap-1.5 bg-pink-600 text-white px-4 py-2.5 rounded-xl hover:bg-pink-700 transition-colors text-sm font-bold shadow-md"
          >
            <Plus size={16} /> Tambah Paket
          </button>
        </div>
      </div>

      <section className="bg-white rounded-2xl border border-pink-100 shadow-sm overflow-hidden">
        <div className="p-4 md:p-6 border-b border-pink-50 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-base md:text-lg font-bold text-gray-800 flex items-center gap-2">
              <Clock className="text-pink-600" size={20} /> Pengaturan Jadwal USG
            </h2>
            <p className="text-gray-500 text-xs md:text-sm mt-1">
              Aktifkan hari layanan dan atur jamnya. Perubahan berlaku untuk
              reservasi online dan halaman informasi USG.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSaveSchedule}
            disabled={isScheduleLoading || isScheduleSaving}
            className="inline-flex items-center justify-center gap-2 bg-pink-600 text-white px-4 py-2.5 rounded-xl hover:bg-pink-700 disabled:opacity-50 transition-colors text-sm font-bold shadow-md shrink-0"
          >
            {isScheduleSaving ? (
              <RefreshCcw size={16} className="animate-spin" />
            ) : (
              <Save size={16} />
            )}
            Simpan Jadwal
          </button>
        </div>

        <div className="p-4 md:p-6 space-y-3">
          {scheduleError && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-3 text-xs md:text-sm">
              {scheduleError}
            </div>
          )}
          {scheduleMessage && (
            <div className="bg-green-50 border border-green-200 text-green-700 rounded-xl px-4 py-3 text-xs md:text-sm font-medium">
              {scheduleMessage}
            </div>
          )}

          {USG_SCHEDULE_DISPLAY_ORDER.map((dayOfWeek) => {
            const item = schedule.find((row) => row.day_of_week === dayOfWeek);
            if (!item) return null;
            return (
              <div
                key={dayOfWeek}
                className={`grid grid-cols-[1fr_auto] md:grid-cols-[180px_1fr_1fr_auto] items-center gap-3 rounded-2xl border px-4 py-3 transition-colors ${
                  item.is_active
                    ? "border-pink-100 bg-pink-50/50"
                    : "border-gray-100 bg-gray-50/70"
                }`}
              >
                <div>
                  <p className="font-bold text-gray-800 text-sm md:text-base">
                    {USG_DAY_NAMES[dayOfWeek]}
                  </p>
                  <p className={`text-xs font-semibold ${item.is_active ? "text-green-600" : "text-gray-400"}`}>
                    {item.is_active ? "USG buka" : "USG tutup"}
                  </p>
                </div>

                <label className="block">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                    Jam mulai
                  </span>
                  <input
                    type="time"
                    value={item.start_time}
                    disabled={!item.is_active || isScheduleLoading}
                    onChange={(e) =>
                      updateScheduleDay(dayOfWeek, { start_time: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-pink-500 outline-none text-sm font-bold text-gray-700 disabled:opacity-40"
                  />
                </label>

                <label className="block">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                    Jam selesai
                  </span>
                  <input
                    type="time"
                    value={item.end_time}
                    disabled={!item.is_active || isScheduleLoading}
                    onChange={(e) =>
                      updateScheduleDay(dayOfWeek, { end_time: e.target.value })
                    }
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-pink-500 outline-none text-sm font-bold text-gray-700 disabled:opacity-40"
                  />
                </label>

                <label className="relative inline-flex items-center cursor-pointer justify-self-end">
                  <input
                    type="checkbox"
                    className="sr-only peer"
                    checked={item.is_active}
                    disabled={isScheduleLoading}
                    onChange={(e) =>
                      updateScheduleDay(dayOfWeek, { is_active: e.target.checked })
                    }
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-pink-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-pink-600"></div>
                  <span className="sr-only">
                    Aktifkan USG hari {USG_DAY_NAMES[dayOfWeek]}
                  </span>
                </label>
              </div>
            );
          })}

          <p className="text-xs text-gray-400">
            Semua jam memakai WIB. Hari yang dimatikan tidak dapat dipilih
            pasien pada formulir reservasi.
          </p>
        </div>
      </section>

      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 text-gray-500 font-medium border-b border-gray-100">
              <tr className="text-xs uppercase tracking-wider">
                <th className="px-6 py-4">Nama Paket</th>
                <th className="px-6 py-4">Harga (Rp)</th>
                <th className="px-6 py-4 text-center">Status</th>
                <th className="px-6 py-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-6 py-8 text-center text-gray-400"
                  >
                    Memuat data...
                  </td>
                </tr>
              ) : prices.length > 0 ? (
                prices.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 font-bold text-gray-800">
                      {p.package_name}
                    </td>
                    <td className="px-6 py-4 font-black text-pink-600">
                      {formatRupiah(p.price)}
                    </td>
                    <td className="px-6 py-4 text-center">
                      {p.is_active ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold bg-green-50 text-green-600 px-2.5 py-1 rounded-full">
                          <CheckCircle2 size={14} /> Aktif
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-bold bg-red-50 text-red-600 px-2.5 py-1 rounded-full">
                          <XCircle size={14} /> Nonaktif
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => handleOpenModal(p)}
                          className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          onClick={() => handleDelete(p.id, p.package_name)}
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={4}
                    className="px-6 py-12 text-center text-gray-400 italic"
                  >
                    Belum ada data paket USG.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl flex flex-col animate-in fade-in zoom-in duration-200 overflow-hidden">
            <div className="bg-gradient-to-r from-pink-600 to-indigo-600 p-5 text-white relative flex justify-between items-center">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Settings2 size={20} />{" "}
                {editingPrice ? "Edit Paket USG" : "Tambah Paket Baru"}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="bg-white/20 hover:bg-white/30 p-1.5 rounded-full transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">
                  Nama Paket
                </label>
                <input
                  required
                  type="text"
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-pink-500 outline-none font-medium text-sm text-gray-800"
                  value={formData.package_name}
                  onChange={(e) =>
                    setFormData({ ...formData, package_name: e.target.value })
                  }
                  placeholder="Contoh: 2D (Hitam Putih)"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">
                  Harga (Rp)
                </label>
                <input
                  required
                  type="number"
                  min="0"
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-pink-500 outline-none font-medium text-sm text-gray-800"
                  value={formData.price}
                  onChange={(e) =>
                    setFormData({ ...formData, price: Number(e.target.value) })
                  }
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    className="sr-only peer"
                    checked={formData.is_active}
                    onChange={(e) =>
                      setFormData({ ...formData, is_active: e.target.checked })
                    }
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-pink-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-pink-600"></div>
                </label>
                <span className="text-sm font-bold text-gray-700">
                  {formData.is_active ? "Status Aktif" : "Status Nonaktif"}
                </span>
              </div>

              <div className="pt-4 flex gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 px-4 py-2.5 bg-white border border-gray-200 text-gray-700 font-bold rounded-xl hover:bg-gray-100 transition-colors text-sm"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex-1 px-4 py-2.5 bg-pink-600 text-white font-bold rounded-xl shadow-lg shadow-pink-200 hover:bg-pink-700 transition-colors text-sm flex justify-center items-center gap-2"
                >
                  {isSaving ? (
                    <RefreshCcw size={16} className="animate-spin" />
                  ) : (
                    <Save size={16} />
                  )}{" "}
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
