-- Hero Club site -> Hero Hub.
--
-- Lets the Hero Club website (heroclub-membership.netlify.app) add an item
-- to the "New leads" section of Tim's board in the Hero Hub when a customer
-- sends a membership request or a gift order.
--
-- Applied to the Hero Hub's Supabase project (nppnaqupnfxxfbnihcoy) on
-- 2026-12-08. The Hub's own repository (FragsTC/Hero-HubV2) keeps its
-- migrations in docs/migrations; a copy of this file belongs there too.
--
-- The website's server-side function calls public.hero_club_intake with a
-- secret key. Only the SHA-256 of the key is stored here. The key itself is
-- an environment variable on the Netlify project (HERO_HUB_INTAKE_KEY).
-- To change the key: put a new value in Netlify, and update key_sha256 below
-- to encode(sha256(convert_to('<new key>', 'UTF8')), 'hex').

create table if not exists hub_private.intake_keys (
  name        text primary key,
  key_sha256  text not null,
  created_at  timestamptz not null default now()
);
revoke all on hub_private.intake_keys from public, anon, authenticated;

-- A "Hero Club site" label on the Source column of Tim's board, so these
-- items can be filtered. Added once.
update public.hub_board_columns c
set settings = jsonb_set(c.settings, '{labels}',
      coalesce(c.settings -> 'labels', '[]'::jsonb) ||
      jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'done', false, 'name', 'Hero Club site', 'color', '#fcaf17')))
where c.board_id = hub_private.board_for_email('tim.cook@windowhero.com')
  and c.title = 'Source' and c.type = 'label'
  and not exists (select 1 from jsonb_array_elements(coalesce(c.settings -> 'labels', '[]'::jsonb)) l
                  where lower(l ->> 'name') = 'hero club site');

create or replace function public.hero_club_intake(
  p_key text, p_title text, p_contact text, p_details text, p_due date default null)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  bid uuid; gid uuid; n int; iid uuid; v jsonb;
  t text := trim(coalesce(p_title, ''));
  contact text := left(trim(coalesce(p_contact, '')), 300);
  details text := left(trim(coalesce(p_details, '')), 4000);
begin
  if p_key is null or char_length(p_key) < 32 or not exists (
      select 1 from hub_private.intake_keys k
      where k.name = 'hero-club-site'
        and k.key_sha256 = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')) then
    raise exception 'Not allowed.';
  end if;
  if t = '' then raise exception 'Give the item a title.'; end if;
  t := left(t, 200);

  bid := hub_private.board_for_email('tim.cook@windowhero.com');
  if (select b.archived from public.hub_boards b where b.id = bid) then raise exception 'This board is archived.'; end if;
  select count(*), min(g.id::text)::uuid into n, gid from public.hub_board_groups g
  where g.board_id = bid and lower(g.name) like '%new leads%';
  if n <> 1 then raise exception 'Expected one "New leads" section on the board, found %.', n; end if;

  v := hub_private.board_merge_vals(bid, '{}'::jsonb, jsonb_strip_nulls(jsonb_build_object(
         'Status', 'Not started',
         'Priority', 'High',
         'Source', 'Hero Club site',
         'Customer / contact', nullif(contact, ''),
         'Next step', nullif(details, ''),
         'Due date', to_char(p_due, 'YYYY-MM-DD'))), true, false);

  insert into public.hub_board_items (board_id, group_id, title, vals, pos, created_by, created_by_name, updated_by)
  values (bid, gid, t, v, hub_private.board_top_pos(bid, gid), null, 'Hero Club site', null)
  returning id into iid;
  return iid;
end $function$;

revoke all on function public.hero_club_intake(text, text, text, text, date) from public;
grant execute on function public.hero_club_intake(text, text, text, text, date) to anon, service_role;
