import type { Metadata } from "next";
import {
  fetchUsgScheduleServer,
  getUsgScheduleSummary,
} from "@/lib/usgSchedule";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  const isEn = lang === "en";
  const schedule = await fetchUsgScheduleServer();
  const scheduleSummary = getUsgScheduleSummary(schedule, isEn ? "en" : "id");

  return {
    title: isEn
      ? "Book a Pregnancy Ultrasound (USG) in Turen, Malang | TPMB Nina Rahayu"
      : "Reservasi USG Kehamilan 2D/3D/4D di Turen, Malang | TPMB Nina Rahayu",
    description: isEn
      ? `Book a 2D, 3D, or 4D pregnancy ultrasound at TPMB Nina Rahayu, Gedog Wetan, Turen, Malang. USG sessions: ${scheduleSummary} WIB. Prices from Rp100.000.`
      : `Reservasi USG kehamilan 2D, 3D, dan 4D di TPMB Nina Rahayu, Gedog Wetan, Turen, Kab. Malang. Jadwal USG: ${scheduleSummary} WIB. Harga mulai Rp100.000, daftar online tanpa antre.`,
    alternates: {
      canonical: `https://www.tpmbnina.com/${isEn ? "en" : "id"}/reservasi-usg`,
      languages: {
        id: "https://www.tpmbnina.com/id/reservasi-usg",
        en: "https://www.tpmbnina.com/en/reservasi-usg",
      },
    },
  };
}

export default function ReservasiUsgLayout({ children }: { children: React.ReactNode }) {
  return children;
}
