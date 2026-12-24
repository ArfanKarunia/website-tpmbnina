import { createClient } from "@/app/utils/supabase/server";
import { NextResponse } from "next/server";

// Penjaga bersama API staf TPMB: identitas dari sesi login (bukan body),
// cek origin (CSRF), pemanggil wajib owner menurut tabel profiles.
// Pola sesi sama seperti app/api/staff-otp/route.ts yang sudah benar.
export async function requireOwner(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && host && new URL(origin).host !== host) {
    return { error: NextResponse.json({ error: "Tidak berwenang." }, { status: 403 }) };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: NextResponse.json({ error: "Tidak berwenang." }, { status: 401 }) };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (profile?.role !== "owner") {
    return { error: NextResponse.json({ error: "Tidak berwenang." }, { status: 403 }) };
  }

  return { user };
}
