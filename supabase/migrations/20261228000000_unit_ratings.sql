alter table public.user_titles add column if not exists unit_ratings jsonb not null default '{}'::jsonb;

create or replace function public.set_unit_rating(p_item uuid, p_key text, p_score numeric)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if p_key is null or p_key !~ '^(s:[0-9]+|e:[0-9]+:[0-9]+)$'
     or p_score is null or p_score not between 0 and 10 or mod(p_score, 0.5) <> 0 then
    raise exception 'Invalid episode or season rating';
  end if;
  update public.user_titles
    set unit_ratings = case when p_score = 0 then unit_ratings - p_key
      else jsonb_set(unit_ratings, array[p_key], to_jsonb(p_score)) end
    where id = p_item and user_id = auth.uid();
  if not found then raise exception 'Library entry unavailable'; end if;
end;
$$;
revoke all on function public.set_unit_rating(uuid,text,numeric) from public, anon;
grant execute on function public.set_unit_rating(uuid,text,numeric) to authenticated;
