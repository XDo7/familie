-- Run once on existing projects before deploying the vacation feature.
begin;

alter table public.visitation_days
  drop constraint if exists visitation_days_status_check;

alter table public.visitation_days
  add constraint visitation_days_status_check
  check (status in ('none', 'pappa', 'mamma', 'pappa_mamma', 'mamma_pappa', 'pappa_ferie', 'mamma_ferie'));

commit;
