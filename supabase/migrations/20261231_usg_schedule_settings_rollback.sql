-- Rollback pengaturan jadwal USG TPMB.
-- Setelah rollback, aplikasi kembali memakai jadwal bawaan di
-- lib/usgSchedule.ts, tetapi owner tidak dapat mengubahnya dari dashboard.

begin;

drop table if exists public.usg_schedule_settings;

commit;
