import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "../../../components/Navbar";
import Footer from "../../../components/Footer";
import FloatingWhatsApp from "../../../components/FloatingWhatsApp";
import { getDictionary } from "../../../utils/get-dictionary";
import {
  USG_DAY_NAMES,
  fetchUsgScheduleServer,
  formatUsgTime,
  getActiveUsgDayNames,
  getActiveUsgSchedule,
  getUsgScheduleSummary,
  joinDayNames,
} from "@/lib/usgSchedule";

// Halaman jawaban USG (SEO/AEO/GEO) — harga dikonfirmasi 20 Desember 2026
// dan termasuk cetak hasil foto. Jadwal dibaca dari pengaturan owner di
// dashboard Harga & Jadwal USG; nilai bawaan per 31 Desember 2026 adalah
// Selasa 14.00–16.00, Jumat 13.00–15.00, Sabtu 14.00–16.00, dan
// Minggu 09.00–11.00 WIB. Klinik buka 06.00–20.00 WIB; bawa Buku KIA +
// KTP; USG bisa BPJS, langsung datang.

export async function generateMetadata(): Promise<Metadata> {
  const schedule = await fetchUsgScheduleServer();
  const activeDays = joinDayNames(getActiveUsgDayNames(schedule));

  return {
    title: "USG Kehamilan 2D, 3D, 4D di Turen, Malang — Harga & Jadwal | TPMB Nina Rahayu",
    description: `USG kehamilan 2D mulai Rp100.000, 3D mulai Rp150.000, 4D mulai Rp220.000 di TPMB Nina Rahayu, Gedog Wetan, Turen, Kab. Malang. Harga termasuk cetak hasil foto, bisa BPJS. Jadwal USG ${activeDays}. Reservasi online tersedia.`,
    alternates: {
      canonical: "https://www.tpmbnina.com/id/layanan/usg-kehamilan-turen",
    },
    openGraph: {
      title: "USG Kehamilan 2D, 3D, 4D di Turen, Malang — Harga & Jadwal",
      description:
        "Harga USG mulai Rp100.000 termasuk cetak hasil foto, bisa BPJS, di TPMB Nina Rahayu Gedog Wetan, Turen, Malang.",
      url: "https://www.tpmbnina.com/id/layanan/usg-kehamilan-turen",
      siteName: "TPMB Nina Rahayu",
      locale: "id_ID",
      type: "website",
    },
  };
}

const PAKET = [
  { nama: "USG 2D (Hitam Putih)", harga: 100000 },
  { nama: "USG 2D (Berwarna)", harga: 120000 },
  { nama: "Cek IUD", harga: 120000 },
  { nama: "Program Kehamilan", harga: 120000 },
  { nama: "Kesehatan Reproduksi", harga: 120000 },
  { nama: "USG 3D (Hitam Putih)", harga: 150000 },
  { nama: "USG 3D (Berwarna)", harga: 210000 },
  { nama: "USG 4D (Hitam Putih)", harga: 220000 },
  { nama: "USG 4D (Berwarna)", harga: 270000 },
];

const rupiah = (n: number) => `Rp${n.toLocaleString("id-ID")}`;

export default async function UsgKehamilanTuren({
  params,
}: {
  params: Promise<{ lang: "id" | "en" }>;
}) {
  const { lang } = await params;
  const dict = await getDictionary(lang);
  const schedule = await fetchUsgScheduleServer();
  const activeSchedule = getActiveUsgSchedule(schedule);
  const activeDays = joinDayNames(getActiveUsgDayNames(schedule));
  const scheduleSummary = getUsgScheduleSummary(schedule);
  const jadwal = activeSchedule.map((item) => ({
    hari: USG_DAY_NAMES[item.day_of_week],
    jam: `${formatUsgTime(item.start_time)}–${formatUsgTime(item.end_time)} WIB`,
  }));
  const faq = [
    {
      q: "Berapa harga USG 4D di TPMB Nina Rahayu?",
      a: "USG 4D hitam putih Rp220.000 dan USG 4D berwarna Rp270.000 (per 20 Desember 2026). Harga sudah termasuk cetak hasil foto.",
    },
    {
      q: "USG tersedia hari apa saja?",
      a: `Jadwal USG di TPMB Nina Rahayu: ${scheduleSummary} WIB. Reservasi online dibuka melalui halaman Reservasi USG.`,
    },
    {
      q: "Apakah USG bisa memakai BPJS?",
      a: "Bisa. USG di TPMB Nina Rahayu dapat memakai BPJS dan pasien bisa langsung datang, tanpa perlu rujukan terlebih dahulu.",
    },
    {
      q: "Apa yang perlu dibawa saat USG?",
      a: "Bawa Buku KIA dan KTP. Disarankan datang lebih awal dari jam jadwal USG.",
    },
    {
      q: "Di mana lokasi TPMB Nina Rahayu?",
      a: "Jl. Raya Lesti RT03/RW11, Gedog Wetan, Turen, Kabupaten Malang, Jawa Timur 65175. Klinik buka setiap hari pukul 06.00–20.00 WIB.",
    },
    {
      q: "Bagaimana cara reservasi USG?",
      a: `Isi formulir di halaman Reservasi USG tpmbnina.com, pilih tanggal pada hari jadwal USG (${activeDays}) dan paket yang diinginkan. Bisa juga menghubungi WhatsApp 0813-3583-0986.`,
    },
  ];
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "MedicalProcedure",
        name: "USG Kehamilan 2D, 3D, dan 4D",
        url: "https://www.tpmbnina.com/id/layanan/usg-kehamilan-turen",
        provider: { "@id": "https://www.tpmbnina.com/#klinik" },
        offers: PAKET.map((paket) => ({
          "@type": "Offer",
          name: paket.nama,
          price: paket.harga,
          priceCurrency: "IDR",
          availability: "https://schema.org/InStock",
        })),
      },
      {
        "@type": "FAQPage",
        mainEntity: faq.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: { "@type": "Answer", text: item.a },
        })),
      },
    ],
  };

  return (
    <main className="min-h-screen bg-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Navbar lang={lang} dict={dict.navbar} />

      <section className="max-w-3xl mx-auto px-5 pt-32 pb-16">
        <h1 className="text-3xl md:text-4xl font-bold text-gray-900 leading-tight mb-5">
          USG Kehamilan 2D, 3D, dan 4D di Turen, Malang
        </h1>
        <p className="text-gray-600 leading-relaxed mb-4">
          TPMB Nina Rahayu di Gedog Wetan, Turen, Kabupaten Malang melayani
          pemeriksaan USG kehamilan 2D, 3D, dan 4D bersama dr. Dian Nirmala
          Dewi. Harga USG mulai <strong>Rp100.000</strong> untuk USG 2D hitam
          putih dan sudah termasuk cetak hasil foto. USG juga bisa memakai
          BPJS — pasien bisa langsung datang.
        </p>
        <p className="text-gray-600 leading-relaxed mb-10">
          Jadwal USG tersedia setiap <strong>{activeDays}</strong>. Klinik
          buka setiap hari pukul 06.00–20.00 WIB.
          Reservasi bisa dilakukan online agar tidak perlu antre.
        </p>

        <h2 className="text-2xl font-bold text-gray-900 mb-2">Harga USG</h2>
        <p className="text-sm text-gray-500 mb-4">
          Harga berlaku saat ini, per 20 Desember 2026. Semua harga termasuk
          cetak hasil foto.
        </p>
        <div className="overflow-hidden rounded-2xl border border-pink-100 mb-12">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-pink-50 text-gray-800">
                <th className="px-5 py-3 font-bold">Paket</th>
                <th className="px-5 py-3 font-bold text-right">Harga</th>
              </tr>
            </thead>
            <tbody>
              {PAKET.map((p) => (
                <tr key={p.nama} className="border-t border-pink-50">
                  <td className="px-5 py-3 text-gray-700">{p.nama}</td>
                  <td className="px-5 py-3 text-right font-bold text-pink-600">
                    {rupiah(p.harga)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h2 className="text-2xl font-bold text-gray-900 mb-4">Jadwal USG & Reservasi</h2>
        <ul className="mb-6 space-y-2">
          {jadwal.map((j) => (
            <li key={j.hari} className="flex justify-between border-b border-gray-100 pb-2">
              <span className="font-bold text-gray-800">{j.hari}</span>
              <span className="text-gray-600">{j.jam}</span>
            </li>
          ))}
        </ul>
        <p className="text-gray-600 leading-relaxed mb-3">
          Alamat: Jl. Raya Lesti RT03/RW11, Gedog Wetan, Turen, Kab. Malang,
          Jawa Timur 65175. Telepon/WhatsApp: 0813-3583-0986.
        </p>
        <p className="text-gray-600 leading-relaxed mb-8">
          Saat datang, bawa <strong>Buku KIA dan KTP</strong>, dan disarankan
          datang lebih awal dari jam jadwal USG.
        </p>

        <div className="flex flex-wrap gap-3 mb-14">
          <Link
            href={`/${lang}/reservasi-usg`}
            className="bg-pink-500 hover:bg-pink-600 text-white font-bold px-6 py-3 rounded-xl shadow-lg shadow-pink-500/30 transition-all"
          >
            Reservasi USG Online
          </Link>
          <a
            href="https://wa.me/6281335830986?text=Halo%20Bidan%20Nina,%20saya%20ingin%20bertanya%20tentang%20USG%20kehamilan."
            target="_blank"
            className="border-2 border-pink-200 text-pink-600 hover:bg-pink-50 font-bold px-6 py-3 rounded-xl transition-all"
          >
            Tanya via WhatsApp
          </a>
        </div>

        <h2 className="text-2xl font-bold text-gray-900 mb-6">Pertanyaan yang Sering Ditanyakan</h2>
        <div className="space-y-6">
          {faq.map((f) => (
            <div key={f.q}>
              <h3 className="font-bold text-gray-900 mb-1">{f.q}</h3>
              <p className="text-gray-600 leading-relaxed">{f.a}</p>
            </div>
          ))}
        </div>
      </section>

      <Footer dict={dict.footer} />
      <FloatingWhatsApp dict={dict.floatingwhatsapp} />
    </main>
  );
}
