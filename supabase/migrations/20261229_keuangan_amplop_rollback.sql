-- Rollback Keuangan Amplop Fase 1 (29 Des 2026)
-- PERINGATAN: menghapus tabel log perpindahan dan pengeluaran USG
-- beserta isinya. Hanya jalankan bila memang membatalkan fitur ini.

begin;

drop table if exists public.usg_expenses;
drop table if exists public.envelope_transfers;

update public.financial_splits
set category_name = 'Profit'
where category_name = 'Laba Bersih';

commit;
