import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { requireOwner } from "@/app/utils/requireOwner";

// Reset password staf: hanya owner yang sedang login.
// Sebelumnya route ini menerima uid + newPassword dari siapa pun tanpa
// verifikasi sesi, sehingga password akun mana pun (termasuk owner)
// bisa diganti tanpa login.
export async function POST(request: Request) {
  const guard = await requireOwner(request);
  if (guard.error) return guard.error;

  try {
    const { uid, newPassword } = await request.json();
    if (typeof uid !== "string" || typeof newPassword !== "string" || newPassword.length < 8) {
      return NextResponse.json({ error: "Data tidak valid." }, { status: 400 });
    }
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SERVICE_ROLE_KEY) {
      return NextResponse.json({ error: "Environment variable hilang." }, { status: 500 });
    }

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.SERVICE_ROLE_KEY
    );

    // Target wajib ada di profiles dan bukan owner lain.
    const { data: target } = await supabaseAdmin
      .from("profiles")
      .select("id, role")
      .eq("id", uid)
      .single();
    if (!target || (target.role === "owner" && uid !== guard.user!.id)) {
      return NextResponse.json({ error: "Tidak berwenang." }, { status: 403 });
    }

    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(uid, {
      password: newPassword,
      user_metadata: { pwd_version: Date.now() },
    });
    if (updateError) throw updateError;

    return NextResponse.json({ success: true, message: "Password berhasil diubah!" });
  } catch (error: any) {
    console.error("API SERVER ERROR:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
