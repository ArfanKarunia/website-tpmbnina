-- ==============================================================================
-- Migration: create_rujukan_table
-- Modul: Buku Rujukan - Kehamilan & Persalinan TPMB Nina Rahayu
-- ==============================================================================

-- 1. Tabel rujukan (Data pasien hamil yang dirujuk ke fasilitas lain)
create table if not exists public.rujukan (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid null references public.patients(id),
  tanggal date not null,
  no_sk text not null unique,
  nama text not null,
  umur integer null check (umur >= 0),
  gravida_ke integer null check (gravida_ke > 0),
  dugaan_diagnosa text not null,
  alamat text null,
  tindakan text null,
  tempat_rujukan text not null,
  ket text null,
  staff_name text null,
  created_at timestamptz not null default now()
);

-- Indexing untuk tanggal rujukan dan relasi pasien
create index if not exists idx_rujukan_tanggal on public.rujukan(tanggal);
create index if not exists idx_rujukan_patient_id on public.rujukan(patient_id);

-- 2. Row Level Security (RLS) mengikuti pola tabel persalinan
alter table public.rujukan enable row level security;

create policy "Staff bisa melakukan segalanya di rujukan"
  on public.rujukan for all to authenticated
  using (true) with check (true);

create policy "Enable all access for all users on rujukan"
  on public.rujukan for all to public
  using (true) with check (true);
