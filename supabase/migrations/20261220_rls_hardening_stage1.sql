-- RLS Hardening Tahap 1 — TPMB Nina Rahayu (20 Des 2026)
--
-- Latar: inventaris read-only 20 Des 2026 menemukan:
--   * RLS mati di articles, usg_closed_days, usg_reservations.
--   * Policy "Enable all access for all users" (public, ALL, true) di tabel
--     sensitif: patients, medical_records, transactions, medicines,
--     visit_items, persalinan, persalinan_bayi, rujukan — artinya siapa pun
--     dengan anon key (yang ada di bundle browser) bisa membaca/mengubah/
--     menghapus data pasien, rekam medis, dan keuangan.
--   * queues punya policy publik INSERT/SELECT/UPDATE, padahal di kode
--     queues hanya dipakai halaman dashboard (authenticated).
--
-- Pemakaian nyata dari kode (diverifikasi 20 Des 2026):
--   * Tabel sensitif di atas: hanya file dashboard (authenticated).
--   * articles: dibaca halaman publik (landing + detail), dikelola CMS dashboard.
--   * usg_closed_days: dibaca halaman reservasi publik, dikelola dashboard.
--   * usg_reservations: halaman reservasi publik SELECT (nomor antrian) +
--     INSERT; dashboard mengelola. Policy lama (authenticated ALL, anon
--     INSERT) belum cukup karena SELECT publik belum diizinkan.
--   * usg_prices: sudah benar (publik SELECT, tulis authenticated) — tidak diubah.
--   * financial_splits, profiles, protocol_*, visits: sudah authenticated-only.
--
-- Migrasi ini tidak mengubah perilaku pengguna sah. Jalankan sekali di
-- SQL Editor project tpmb-nina-rahayu, lalu langsung tes: website publik,
-- halaman reservasi USG, login staff + dashboard.
-- Rollback: supabase/migrations/20261220_rls_hardening_stage1_rollback.sql

begin;

-- 1) Aktifkan RLS di 3 tabel yang mati + policy sesuai pemakaian nyata
alter table public.articles enable row level security;
create policy "Publik bisa membaca articles"
  on public.articles for select
  to anon, authenticated
  using (true);
create policy "Staff kelola articles"
  on public.articles for all
  to authenticated
  using (true)
  with check (true);

alter table public.usg_closed_days enable row level security;
create policy "Publik bisa membaca usg_closed_days"
  on public.usg_closed_days for select
  to anon, authenticated
  using (true);
create policy "Staff kelola usg_closed_days"
  on public.usg_closed_days for all
  to authenticated
  using (true)
  with check (true);

alter table public.usg_reservations enable row level security;
-- Policy lama dipertahankan: "Enable all access for authenticated users"
-- (authenticated ALL) dan "Enable insert for anon" (anon INSERT).
-- Tambahan: anon SELECT, dipakai halaman reservasi publik untuk
-- menghitung nomor antrian. Catatan tindak lanjut: pindahkan baca/tulis
-- reservasi publik ke API route server-side agar SELECT anon bisa dicabut.
create policy "Publik bisa membaca usg_reservations"
  on public.usg_reservations for select
  to anon
  using (true);

-- 2) Cabut akses publik penuh ke tabel sensitif (policy authenticated tetap)
drop policy if exists "Enable all access for all users" on public.medical_records;
-- Policy publik kedua di medical_records, ketahuan saat verifikasi pasca-migrasi
-- 20 Des 2026 (baris ke-43 inventaris yang namanya tidak tertangkap):
drop policy if exists "Enable all access" on public.medical_records;
drop policy if exists "Enable all access for all users" on public.medicines;
drop policy if exists "Enable all access for all users" on public.patients;
drop policy if exists "Enable all access for all users on persalinan" on public.persalinan;
drop policy if exists "Enable all access for all users on persalinan_bayi" on public.persalinan_bayi;
drop policy if exists "Enable all access for all users on rujukan" on public.rujukan;
drop policy if exists "Enable all access for all users" on public.transactions;
drop policy if exists "Enable access for all users" on public.visit_items;

-- 3) queues hanya dipakai dashboard — cabut policy publik, beri authenticated
drop policy if exists "Enable insert for all users" on public.queues;
drop policy if exists "Enable select for all users" on public.queues;
drop policy if exists "Enable update for all users" on public.queues;
create policy "Staff kelola queues"
  on public.queues for all
  to authenticated
  using (true)
  with check (true);

-- 4) Pertahanan berlapis di level grant:
--    anon tidak butuh akses apa pun ke tabel internal.
revoke select, insert, update, delete on
  public.patients,
  public.medical_records,
  public.transactions,
  public.medicines,
  public.visit_items,
  public.persalinan,
  public.persalinan_bayi,
  public.rujukan,
  public.queues,
  public.profiles,
  public.protocol_entries,
  public.protocol_diagnosis_aliases,
  public.protocol_consultations,
  public.financial_splits,
  public.visits
from anon;

--    Tabel publik: anon hanya membaca (reservasi: membaca + menambah).
revoke insert, update, delete on public.articles from anon;
revoke insert, update, delete on public.usg_closed_days from anon;
revoke insert, update, delete on public.usg_prices from anon;
revoke update, delete on public.usg_reservations from anon;

--    Hak berbahaya yang tidak pernah dibutuhkan aplikasi.
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;

commit;
