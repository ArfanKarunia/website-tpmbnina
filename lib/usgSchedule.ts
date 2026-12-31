// Pengaturan jadwal USG TPMB.
//
// Sumber kebenaran setelah migrasi 20261231 dijalankan adalah tabel
// public.usg_schedule_settings, yang diubah owner dari dashboard
// Harga & Jadwal USG. Nilai bawaan di bawah ini dipakai sebelum migrasi
// aktif atau bila pembacaan database gagal, supaya reservasi tidak ikut
// berhenti hanya karena pengaturan belum terbaca.
//
// Jadwal bawaan per 31 Desember 2026:
// Selasa 14.00–16.00, Jumat 13.00–15.00,
// Sabtu 14.00–16.00, Minggu 09.00–11.00 WIB.

export interface UsgScheduleSetting {
  day_of_week: number; // 0 = Minggu, 1 = Senin, ..., 6 = Sabtu
  is_active: boolean;
  start_time: string; // HH:MM
  end_time: string; // HH:MM
}

export const USG_DAY_NAMES = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
] as const;

export const USG_DAY_SHORT_NAMES = [
  "Min",
  "Sen",
  "Sel",
  "Rab",
  "Kam",
  "Jum",
  "Sab",
] as const;

export const USG_DAY_NAMES_EN = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

// Urutan tampil Senin–Minggu untuk panel pengaturan.
export const USG_SCHEDULE_DISPLAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export const DEFAULT_USG_SCHEDULE: UsgScheduleSetting[] = [
  { day_of_week: 0, is_active: true, start_time: "09:00", end_time: "11:00" },
  { day_of_week: 1, is_active: false, start_time: "14:00", end_time: "16:00" },
  { day_of_week: 2, is_active: true, start_time: "14:00", end_time: "16:00" },
  { day_of_week: 3, is_active: false, start_time: "14:00", end_time: "16:00" },
  { day_of_week: 4, is_active: false, start_time: "14:00", end_time: "16:00" },
  { day_of_week: 5, is_active: true, start_time: "13:00", end_time: "15:00" },
  { day_of_week: 6, is_active: true, start_time: "14:00", end_time: "16:00" },
];

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;

export function normalizeUsgTime(value: unknown, fallback: string): string {
  if (typeof value !== "string" || !TIME_PATTERN.test(value)) return fallback;
  return value.slice(0, 5);
}

export function normalizeUsgSchedule(
  rows: Partial<UsgScheduleSetting>[] | null | undefined
): UsgScheduleSetting[] {
  const byDay = new Map<number, Partial<UsgScheduleSetting>>();
  for (const row of rows || []) {
    const day = Number(row.day_of_week);
    if (Number.isInteger(day) && day >= 0 && day <= 6) byDay.set(day, row);
  }

  return DEFAULT_USG_SCHEDULE.map((fallback) => {
    const row = byDay.get(fallback.day_of_week);
    if (!row) return { ...fallback };

    const start = normalizeUsgTime(row.start_time, fallback.start_time);
    const end = normalizeUsgTime(row.end_time, fallback.end_time);
    const validRange = timeToMinutes(end) > timeToMinutes(start);

    return {
      day_of_week: fallback.day_of_week,
      is_active: typeof row.is_active === "boolean" ? row.is_active : fallback.is_active,
      start_time: validRange ? start : fallback.start_time,
      end_time: validRange ? end : fallback.end_time,
    };
  });
}

export function timeToMinutes(value: string): number {
  const [hour, minute] = value.slice(0, 5).split(":").map(Number);
  return hour * 60 + minute;
}

export function formatUsgTime(value: string): string {
  return value.slice(0, 5).replace(":", ".");
}

export function formatUsgScheduleRange(setting: UsgScheduleSetting): string {
  return `${formatUsgTime(setting.start_time)} - ${formatUsgTime(setting.end_time)} WIB`;
}

export function getUsgScheduleForDate(
  schedule: UsgScheduleSetting[],
  dateString: string
): UsgScheduleSetting | null {
  if (!dateString) return null;
  const [year, month, day] = dateString.split("-").map(Number);
  if (!year || !month || !day) return null;
  const dayOfWeek = new Date(year, month - 1, day).getDay();
  return schedule.find((item) => item.day_of_week === dayOfWeek) || null;
}

export function getUsgOperationalHours(
  schedule: UsgScheduleSetting[],
  dateString: string
): string {
  const setting = getUsgScheduleForDate(schedule, dateString);
  return setting?.is_active ? formatUsgScheduleRange(setting) : "";
}

export function getActiveUsgSchedule(
  schedule: UsgScheduleSetting[]
): UsgScheduleSetting[] {
  return USG_SCHEDULE_DISPLAY_ORDER.map((day) =>
    schedule.find((item) => item.day_of_week === day)
  ).filter((item): item is UsgScheduleSetting => Boolean(item?.is_active));
}

export function getActiveUsgDayNames(
  schedule: UsgScheduleSetting[],
  language: "id" | "en" = "id"
): string[] {
  const names = language === "en" ? USG_DAY_NAMES_EN : USG_DAY_NAMES;
  return getActiveUsgSchedule(schedule).map((item) => names[item.day_of_week]);
}

export function joinDayNames(names: string[], language: "id" | "en" = "id"): string {
  if (names.length === 0) return language === "en" ? "no scheduled days" : "belum ada hari aktif";
  if (names.length === 1) return names[0];
  const conjunction = language === "en" ? "and" : "dan";
  return `${names.slice(0, -1).join(", ")}, ${conjunction} ${names[names.length - 1]}`;
}

export function getUsgScheduleSummary(
  schedule: UsgScheduleSetting[],
  language: "id" | "en" = "id"
): string {
  const names = language === "en" ? USG_DAY_NAMES_EN : USG_DAY_NAMES;
  return getActiveUsgSchedule(schedule)
    .map(
      (item) =>
        `${names[item.day_of_week]} ${formatUsgTime(item.start_time)}–${formatUsgTime(item.end_time)}`
    )
    .join(", ");
}

interface SupabaseLike {
  from: (table: string) => {
    select: (columns: string) => PromiseLike<{
      data: Partial<UsgScheduleSetting>[] | null;
      error: unknown;
    }>;
  };
}

export async function fetchUsgSchedule(
  supabase: SupabaseLike
): Promise<{ schedule: UsgScheduleSetting[]; error: unknown | null }> {
  const { data, error } = await supabase
    .from("usg_schedule_settings")
    .select("day_of_week, is_active, start_time, end_time");

  return {
    schedule: error ? normalizeUsgSchedule(null) : normalizeUsgSchedule(data),
    error: error || null,
  };
}

export async function fetchUsgScheduleServer(): Promise<UsgScheduleSetting[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return normalizeUsgSchedule(null);

  try {
    const response = await fetch(
      `${url}/rest/v1/usg_schedule_settings?select=day_of_week,is_active,start_time,end_time`,
      {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
        },
        next: { revalidate: 60 },
      }
    );
    if (!response.ok) return normalizeUsgSchedule(null);
    return normalizeUsgSchedule(await response.json());
  } catch {
    return normalizeUsgSchedule(null);
  }
}
