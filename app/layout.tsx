import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";

// Setup Font Poppins (Global)
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-poppins",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.tpmbnina.com"),
  verification: {
    google: "QRUC2dKPH8wpQFZxkbzYE_r3IBnk2V9OkSOl2h8obbo",
  },
  // 1. Meta Dasar
  title: "TPMB Nina Rahayu | Klinik Bidan & USG Kehamilan di Malang",
  description: "Klinik TPMB Nina Rahayu menyediakan layanan kebidanan profesional, pemeriksaan kehamilan, persalinan, serta USG 2D/3D/4D terpercaya di wilayah Malang.",
  keywords: ["Bidan Malang", "Klinik Kandungan Malang", "USG Kehamilan Malang", "USG 4D Malang", "TPMB Nina Rahayu", "Bidan Terpercaya"],
  
  // 2. Favicon & Apple Icon
  icons: {
    icon: "/assets/logo-bidandelima.png",
    shortcut: "/assets/logo-bidandelima.png",
    apple: "/assets/logo-bidandelima.png",
  },
  
  // 3. Canonical Tag (Menghindari Duplicate Content)
  alternates: {
    canonical: "https://www.tpmbnina.com/id",
    languages: {
      'id': 'https://www.tpmbnina.com/id',
      'en': 'https://www.tpmbnina.com/en', 
    },
  },
  
  // 4. Open Graph (Untuk Preview link saat di-share di WhatsApp / Sosmed)
  openGraph: {
    title: "TPMB Nina Rahayu | Klinik Bidan & USG Kehamilan",
    description: "Layanan kebidanan profesional dan USG 2D/3D/4D terpercaya di Malang.",
    url: "https://www.tpmbnina.com",
    siteName: "TPMB Nina Rahayu",
    images: [
      {
        url: "/assets/logo-bidandelima.png", // Idealnya ganti dengan banner foto klinik ukuran 1200x630px jika ada
        width: 800,
        height: 600,
        alt: "Logo Klinik TPMB Nina Rahayu",
      },
    ],
    locale: "id_ID",
    type: "website",
  },

  // 5. Twitter Card
  twitter: {
    card: "summary_large_image",
    title: "TPMB Nina Rahayu | Klinik Bidan & USG Kehamilan di Malang",
    description: "Layanan kebidanan profesional dan USG 2D/3D/4D terpercaya di Malang.",
    images: ["/assets/logo-bidandelima.png"],
  },
};

// Structured data entitas klinik (SEO/AEO/GEO) — fakta sesuai footer &
// halaman reservasi: alamat, telepon/WhatsApp, Instagram, layanan, jadwal USG.
const clinicJsonLd = {
  "@context": "https://schema.org",
  "@type": "MedicalClinic",
  "@id": "https://www.tpmbnina.com/#klinik",
  name: "TPMB Nina Rahayu",
  url: "https://www.tpmbnina.com/id",
  logo: "https://www.tpmbnina.com/assets/logo-bidandelima.png",
  image: "https://www.tpmbnina.com/assets/logo-bidandelima.png",
  description:
    "Tempat Praktik Mandiri Bidan (TPMB) Nina Rahayu di Gedog Wetan, Turen, Kab. Malang. Layanan pemeriksaan kehamilan, persalinan, USG 2D/3D/4D, KB, dan kesehatan ibu & anak. Berpraktik sejak lebih dari 30 tahun.",
  telephone: "+6281335830986",
  address: {
    "@type": "PostalAddress",
    streetAddress: "Jl. Raya Lesti RT03/RW11, Gedog Wetan",
    addressLocality: "Turen",
    addressRegion: "Jawa Timur",
    postalCode: "65175",
    addressCountry: "ID",
  },
  areaServed: ["Turen", "Kabupaten Malang", "Malang"],
  openingHoursSpecification: {
    "@type": "OpeningHoursSpecification",
    dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
    opens: "06:00",
    closes: "20:00",
  },
  sameAs: ["https://www.instagram.com/sobatbidan.nina"],
  medicalSpecialty: "Midwifery",
  availableService: [
    { "@type": "MedicalProcedure", name: "Pemeriksaan Kehamilan (ANC)" },
    { "@type": "MedicalProcedure", name: "Persalinan" },
    { "@type": "MedicalProcedure", name: "USG Kehamilan 2D/3D/4D" },
    { "@type": "MedicalProcedure", name: "Keluarga Berencana (KB)" },
    { "@type": "MedicalProcedure", name: "Kesehatan Ibu & Anak" },
  ],
  potentialAction: {
    "@type": "ReserveAction",
    target: "https://www.tpmbnina.com/id/reservasi-usg",
    name: "Reservasi USG Online",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="scroll-smooth">
      <body className={poppins.className}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(clinicJsonLd) }}
        />
        {children}
      </body>
    </html>
  );
}