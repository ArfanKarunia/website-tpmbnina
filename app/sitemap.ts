import type { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";

export const revalidate = 3600;

const BASE = "https://www.tpmbnina.com";
const LANGS = ["id", "en"] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPages: MetadataRoute.Sitemap = [
    ...LANGS.flatMap((lang) => [
      { url: `${BASE}/${lang}`, changeFrequency: "weekly" as const, priority: 1 },
      { url: `${BASE}/${lang}/reservasi-usg`, changeFrequency: "weekly" as const, priority: 0.9 },
      { url: `${BASE}/${lang}/gallery`, changeFrequency: "monthly" as const, priority: 0.6 },
    ]),
    {
      url: `${BASE}/id/layanan/usg-kehamilan-turen`,
      changeFrequency: "weekly" as const,
      priority: 0.9,
    },
  ];

  // Artikel edukasi dari CMS — kalau Supabase tidak terjangkau saat build,
  // sitemap tetap terbit dengan halaman statis saja.
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) return staticPages;

    const supabase = createClient(url, anonKey);
    const { data: articles } = await supabase
      .from("articles")
      .select("id, created_at")
      .order("created_at", { ascending: false });

    if (!articles?.length) return staticPages;

    const articlePages: MetadataRoute.Sitemap = articles.flatMap((article) =>
      LANGS.map((lang) => ({
        url: `${BASE}/${lang}/article/${article.id}`,
        lastModified: article.created_at ? new Date(article.created_at) : undefined,
        changeFrequency: "monthly" as const,
        priority: 0.7,
      }))
    );

    return [...staticPages, ...articlePages];
  } catch {
    return staticPages;
  }
}
