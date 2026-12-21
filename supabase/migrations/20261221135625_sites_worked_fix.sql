-- worked_at moves only when a value really changes. The deploy monitor rewrites prod_url with the
-- same value every 10 minutes, which must not count as work on the build.
drop trigger sites_worked on public.sites;
create trigger sites_worked before update of phase, label, design_url, preview_path, template_id, tags, prod_url,
  design_decision, design_notes, brief_md on public.sites
  for each row
  when (
    old.phase is distinct from new.phase or old.label is distinct from new.label
    or old.design_url is distinct from new.design_url or old.preview_path is distinct from new.preview_path
    or old.template_id is distinct from new.template_id or old.tags is distinct from new.tags
    or old.prod_url is distinct from new.prod_url or old.design_decision is distinct from new.design_decision
    or old.design_notes is distinct from new.design_notes or old.brief_md is distinct from new.brief_md
  )
  execute function private.site_worked();

-- Undo the resets the monitor caused since the library arrived on the hosted database (13:49 UTC).
update public.sites set worked_at = greatest(created_at, coalesce(brief_generated_at, created_at))
where worked_at >= timestamptz '2026-12-21 13:49:00+00' and created_at < timestamptz '2026-12-21 13:49:00+00';
