-- Keuangan Amplop TPMB + USG — Fase 1 (29 Des 2026)
--
-- Latar: diskusi user–Bidan Nina 28–29 Des 2026. Simulasi alokasi
-- persentase tidak berkurang oleh pengeluaran sehingga profit akhir
-- bulan tidak terlihat. Rancangan lengkap:
-- ~/workspace/projects/keuangan-amplop-tpmb/ARSITEKTUR_KEUANGAN_AMPLOP.md
--
-- Migrasi ini membuat:
--   1. envelope_transfers — log perpindahan sisa amplop (manual owner).
--      Log tidak bisa diubah/dihapus dari aplikasi (tidak ada policy
--      update/delete).
--   2. usg_expenses — catatan pengeluaran USG per pos distribusi.
--   3. Rename financial_splits 'Profit' → 'Laba Bersih'.
--
-- Jalankan sekali di SQL Editor project tpmb-nina-rahayu.
-- Rollback: 20261229_keuangan_amplop_rollback.sql

begin;

-- 1) Log perpindahan amplop
create table if not exists public.envelope_transfers (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  scope text not null check (scope in ('pmb', 'usg')),
  period text not null check (period ~ '^\d{4}-\d{2}$'),
  from_envelope text not null,
  to_envelope text not null,
  amount numeric not null check (amount > 0),
  kind text not null default 'manual' check (kind in ('manual', 'deficit_cover')),
  note text,
  created_by uuid
);

alter table public.envelope_transfers enable row level security;

create policy "Staff bisa membaca log perpindahan amplop"
  on public.envelope_transfers for select
  to authenticated
  using (true);

create policy "Owner bisa mencatat perpindahan amplop"
  on public.envelope_transfers for insert
  to authenticated
  with check (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'owner'
    )
  );

-- Sengaja tidak ada policy update/delete: log bersifat permanen.

-- 2) Pengeluaran USG per pos
create table if not exists public.usg_expenses (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  date date not null,
  envelope text not null check (
    envelope in ('dokter', 'operasional', 'cicilan', 'karyawan', 'laba')
  ),
  description text not null,
  amount numeric not null check (amount > 0),
  created_by uuid
);

alter table public.usg_expenses enable row level security;

create policy "Staff bisa membaca pengeluaran USG"
  on public.usg_expenses for select
  to authenticated
  using (true);

create policy "Owner bisa mencatat pengeluaran USG"
  on public.usg_expenses for insert
  to authenticated
  with check (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'owner'
    )
  );

create policy "Owner bisa menghapus pengeluaran USG"
  on public.usg_expenses for delete
  to authenticated
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'owner'
    )
  );

-- 3) Rename pos Profit → Laba Bersih
update public.financial_splits
set category_name = 'Laba Bersih'
where category_name ilike '%profit%';

commit;
