import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { requireOwner } from "@/app/utils/requireOwner";

// Hapus staf: hanya owner yang sedang login, target wajib staf,
// tidak bisa menghapus owner atau diri sendiri.
// Sebelumnya route ini menghapus akun Auth uid apa pun tanpa login.
export async function POST(request: Request) {
  const guard = await requireOwner(request);
  if (guard.error) return guard.error;

  try {
    const { uid } = await request.json();
    if (typeof uid !== "string" || uid === guard.user!.id) {
      return NextResponse.json({ error: "Data tidak valid." }, { status: 400 });
    }
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SERVICE_ROLE_KEY) {
      return NextResponse.json({ error: "Environment variable hilang." }, { status: 500 });
    }

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.SERVICE_ROLE_KEY
    );

    const { data: target } = await supabaseAdmin
      .from("profiles")
      .select("id, role")
      .eq("id", uid)
      .single();
    if (!target || target.role === "owner") {
      return NextResponse.json({ error: "Tidak berwenang." }, { status: 403 });
    }

    const { error: deleteAuthError } = await supabaseAdmin.auth.admin.deleteUser(uid);
    if (deleteAuthError) throw deleteAuthError;

    await supabaseAdmin.from("profiles").delete().eq("id", uid);

    return NextResponse.json({ success: true, message: "Pengguna berhasil dihapus!" });
  } catch (error: any) {
    console.error("API SERVER ERROR:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
