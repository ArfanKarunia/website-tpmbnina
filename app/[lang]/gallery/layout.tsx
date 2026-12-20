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
      ? "Gallery | TPMB Nina Rahayu, Turen, Malang"
      : "Galeri | TPMB Nina Rahayu, Turen, Malang",
    description: isEn
      ? "Photos of TPMB Nina Rahayu midwifery clinic activities and facilities in Gedog Wetan, Turen, Malang."
      : "Foto kegiatan dan fasilitas klinik bidan TPMB Nina Rahayu di Gedog Wetan, Turen, Kab. Malang.",
    alternates: {
      canonical: `https://www.tpmbnina.com/${isEn ? "en" : "id"}/gallery`,
      languages: {
        id: "https://www.tpmbnina.com/id/gallery",
        en: "https://www.tpmbnina.com/en/gallery",
      },
    },
  };
}

export default function GalleryLayout({ children }: { children: React.ReactNode }) {
  return children;
}
