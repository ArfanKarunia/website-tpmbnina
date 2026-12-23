import { NextRequest, NextResponse } from "next/server";

// Mengirim notif reservasi USG baru ke grup Telegram Resepsionis TPMB NINA.
// Token bot + chat ID hanya hidup di env server (TELEGRAM_BOT_TOKEN,
// TELEGRAM_CHAT_ID) — tidak pernah dikirim ke browser pasien.
// Route ini publik (dipanggil setelah reservasi tersimpan), jadi payload
// divalidasi ketat dan pesan disusun di server agar tidak jadi relay bebas.

function teks(v: unknown, maks: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  if (!t || t.length > maks) return null;
  return t;
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) {
    return NextResponse.json({ ok: false }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const nama = teks(body.nama, 100);
  const jenis = teks(body.jenis_usg, 80);
  const tanggal = teks(body.tanggal_reservasi, 10);
  const jam = teks(body.jam_reservasi, 20);
  const referensi = body.kode_referensi ? teks(body.kode_referensi, 30) : null;
  const phoneRaw = teks(body.phone, 20);
  const antrian = Number(body.no_antrian);

  if (!nama || !jenis || !tanggal || !jam || !phoneRaw) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const digits = phoneRaw.replace(/\D/g, "");
  if (digits.length < 9 || digits.length > 15) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (!Number.isInteger(antrian) || antrian < 1 || antrian > 100) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    console.error("[RESERVASI NOTIF] Env TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID belum diatur.");
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  const wa = digits.startsWith("0") ? "62" + digits.substring(1) : digits;
  const tgl = new Date(tanggal + "T00:00:00+07:00").toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
  });
  const refText = referensi ? `\n*Referensi:* ${referensi.toUpperCase()}` : "";
  const message =
    `🚨 *PASIEN USG BARU MASUK* 🚨${refText}\n\n*Nama:* ${nama}\n` +
    `*Kontak:* [Chat WhatsApp Sekarang](https://wa.me/${wa})\n` +
    `*Layanan:* ${jenis}\n*Jadwal:* ${tgl} (${jam})\n*No. Antrian:* ${antrian}\n\n` +
    `_Mohon staf bersiap di jam tersebut._`;

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: message, parse_mode: "Markdown" }),
    });
    if (!res.ok) {
      console.error("[RESERVASI NOTIF] Telegram menolak pengiriman, status:", res.status);
      return NextResponse.json({ ok: false }, { status: 502 });
    }
  } catch {
    console.error("[RESERVASI NOTIF] Gagal menghubungi Telegram.");
    return NextResponse.json({ ok: false }, { status: 502 });
  }

  return NextResponse.json({ ok: true });
}
