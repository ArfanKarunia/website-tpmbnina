-- Pengaturan Jadwal USG TPMB (31 Des 2026)
--
-- Jadwal USG sebelumnya tertulis manual di halaman reservasi, Data USG,
-- dan halaman informasi USG. Tabel ini menjadi satu sumber pengaturan
-- yang dapat diubah owner/Bidan Nina dari dashboard Harga & Jadwal USG.
--
-- Jadwal awal:
--   Selasa 14.00-16.00 WIB
--   Jumat  13.00-15.00 WIB
--   Sabtu  14.00-16.00 WIB
--   Minggu 09.00-11.00 WIB
--
-- Jalankan sekali di SQL Editor project tpmb-nina-rahayu.
-- Rollback: 20261231_usg_schedule_settings_rollback.sql

begin;

create table if not exists public.usg_schedule_settings (
  day_of_week smallint primary key check (day_of_week between 0 and 6),
  is_active boolean not null default false,
  start_time time not null,
  end_time time not null,
  updated_at timestamptz not null default now(),
  check (end_time > start_time)
);

insert into public.usg_schedule_settings
  (day_of_week, is_active, start_time, end_time)
values
  (0, true,  time '09:00', time '11:00'), -- Minggu
  (1, false, time '14:00', time '16:00'), -- Senin
  (2, true,  time '14:00', time '16:00'), -- Selasa
  (3, false, time '14:00', time '16:00'), -- Rabu
  (4, false, time '14:00', time '16:00'), -- Kamis
  (5, true,  time '13:00', time '15:00'), -- Jumat
  (6, true,  time '14:00', time '16:00')  -- Sabtu
on conflict (day_of_week) do update
set
  is_active = excluded.is_active,
  start_time = excluded.start_time,
  end_time = excluded.end_time,
  updated_at = now();

alter table public.usg_schedule_settings enable row level security;

drop policy if exists "Publik bisa membaca jadwal USG"
  on public.usg_schedule_settings;
create policy "Publik bisa membaca jadwal USG"
  on public.usg_schedule_settings for select
  to anon, authenticated
  using (true);

drop policy if exists "Owner bisa menambah jadwal USG"
  on public.usg_schedule_settings;
create policy "Owner bisa menambah jadwal USG"
  on public.usg_schedule_settings for insert
  to authenticated
  with check (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'owner'
    )
  );

drop policy if exists "Owner bisa mengubah jadwal USG"
  on public.usg_schedule_settings;
create policy "Owner bisa mengubah jadwal USG"
  on public.usg_schedule_settings for update
  to authenticated
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'owner'
    )
  )
  with check (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'owner'
    )
  );

drop policy if exists "Owner bisa menghapus jadwal USG"
  on public.usg_schedule_settings;
create policy "Owner bisa menghapus jadwal USG"
  on public.usg_schedule_settings for delete
  to authenticated
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'owner'
    )
  );

revoke all on public.usg_schedule_settings from anon;
grant select on public.usg_schedule_settings to anon;
grant select, insert, update, delete
  on public.usg_schedule_settings to authenticated;

commit;
