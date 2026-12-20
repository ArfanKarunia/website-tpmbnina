import { NextResponse } from "next/server";
import { createClient } from "@/app/utils/supabase/server";

export const dynamic = "force-dynamic";

// Mengirim OTP login staff ke Telegram Bidan Nina.
// Token bot + chat ID hanya hidup di env server (TELEGRAM_BOT_TOKEN,
// TELEGRAM_CHAT_ID) — tidak pernah dikirim ke browser.
export async function POST(request: Request) {
  try {
    const { otp } = await request.json();

    if (typeof otp !== "string" || !/^\d{4}$/.test(otp)) {
      return NextResponse.json({ error: "OTP tidak valid." }, { status: 400 });
    }

    // Hanya sesi staff yang sudah lolos email+password yang boleh memicu OTP,
    // supaya route ini tidak jadi relay terbuka ke Telegram Bidan Nina.
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || user.email?.toLowerCase() !== "staff@tpmbnina.com") {
      return NextResponse.json({ error: "Tidak berwenang." }, { status: 401 });
    }

    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;

    if (!token || !chatId) {
      console.error("[STAFF OTP] Env TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID belum diatur.");
      return NextResponse.json({ error: "Layanan OTP belum siap." }, { status: 500 });
    }

    const message =
      `🚨 *LOGIN STAF TERDETEKSI*\n\n` +
      `Seseorang mencoba masuk ke aplikasi SIBIDAN menggunakan akun Staf.\n\n` +
      `Kode OTP: *${otp}*\n\n` +
      `_Berikan kode ini kepada staf yang meminta._`;

    const telegramResponse = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text: message, parse_mode: "Markdown" }),
      }
    );

    if (!telegramResponse.ok) {
      console.error("[STAFF OTP] Telegram menolak pengiriman, status:", telegramResponse.status);
      return NextResponse.json({ error: "Gagal mengirim OTP." }, { status: 502 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[STAFF OTP] Error:", error);
    return NextResponse.json({ error: "Gagal mengirim OTP." }, { status: 500 });
  }
}
