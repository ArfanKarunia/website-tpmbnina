import type { Metadata } from "next";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  const isEn = lang === "en";

  return {
    title: isEn
      ? "Book a Pregnancy Ultrasound (USG) in Turen, Malang | TPMB Nina Rahayu"
      : "Reservasi USG Kehamilan 2D/3D/4D di Turen, Malang | TPMB Nina Rahayu",
    description: isEn
      ? "Book a 2D, 3D, or 4D pregnancy ultrasound at TPMB Nina Rahayu, Gedog Wetan, Turen, Malang. USG sessions: Tuesday 15.00–17.00, Friday 13.00–15.00, Saturday & Sunday 14.00–16.00 WIB. Prices from Rp100.000."
      : "Reservasi USG kehamilan 2D, 3D, dan 4D di TPMB Nina Rahayu, Gedog Wetan, Turen, Kab. Malang. Jadwal USG: Selasa 15.00–17.00, Jumat 13.00–15.00, Sabtu & Minggu 14.00–16.00 WIB. Harga mulai Rp100.000, daftar online tanpa antre.",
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
