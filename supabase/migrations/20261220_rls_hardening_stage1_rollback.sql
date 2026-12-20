-- Rollback RLS Hardening Tahap 1 — HANYA jalankan bila aplikasi rusak
-- setelah 20261220_rls_hardening_stage1.sql dan penyebabnya belum ketemu.
-- Mengembalikan keadaan persis seperti inventaris 20 Des 2026
-- (termasuk lubang keamanannya — ini darurat, bukan keadaan akhir).

begin;

-- Kembalikan grant
grant select, insert, update, delete on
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
to anon;

grant insert, update, delete on public.articles to anon;
grant insert, update, delete on public.usg_closed_days to anon;
grant insert, update, delete on public.usg_prices to anon;
grant update, delete on public.usg_reservations to anon;
grant truncate, trigger, references on all tables in schema public to anon, authenticated;

-- Kembalikan policy publik tabel sensitif
create policy "Enable all access for all users" on public.medical_records
  for all to public using (true) with check (true);
create policy "Enable all access for all users" on public.medicines
  for all to public using (true) with check (true);
create policy "Enable all access for all users" on public.patients
  for all to public using (true) with check (true);
create policy "Enable all access for all users on persalinan" on public.persalinan
  for all to public using (true) with check (true);
create policy "Enable all access for all users on persalinan_bayi" on public.persalinan_bayi
  for all to public using (true) with check (true);
create policy "Enable all access for all users on rujukan" on public.rujukan
  for all to public using (true) with check (true);
create policy "Enable all access for all users" on public.transactions
  for all to public using (true) with check (true);
create policy "Enable access for all users" on public.visit_items
  for all to public using (true) with check (true);

-- Kembalikan queues
drop policy if exists "Staff kelola queues" on public.queues;
create policy "Enable insert for all users" on public.queues
  for insert to public with check (true);
create policy "Enable select for all users" on public.queues
  for select to public using (true);
create policy "Enable update for all users" on public.queues
  for update to public using (true);

-- Matikan lagi RLS 3 tabel + hapus policy barunya
drop policy if exists "Publik bisa membaca articles" on public.articles;
drop policy if exists "Staff kelola articles" on public.articles;
alter table public.articles disable row level security;

drop policy if exists "Publik bisa membaca usg_closed_days" on public.usg_closed_days;
drop policy if exists "Staff kelola usg_closed_days" on public.usg_closed_days;
alter table public.usg_closed_days disable row level security;

drop policy if exists "Publik bisa membaca usg_reservations" on public.usg_reservations;
alter table public.usg_reservations disable row level security;

commit;
