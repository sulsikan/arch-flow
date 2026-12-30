-- arch-flow 온라인 저장. Supabase의 SQL Editor에 전체를 붙여넣고 실행합니다.
-- 테이블은 직접 읽거나 쓸 수 없고, 그림 id를 아는 사람만 아래 함수로 접근합니다.

create table if not exists public.diagrams (
  id uuid primary key default gen_random_uuid(),
  data jsonb not null,
  rev integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint diagrams_shape check (
    jsonb_typeof(data) = 'object'
    and data ?& array['nodes', 'edges', 'groups']
    and octet_length(data::text) <= 2000000
  )
);

alter table public.diagrams enable row level security;
revoke all on public.diagrams from public, anon, authenticated;

create or replace function public.diagram_create(p_data jsonb)
returns jsonb language sql security definer set search_path = '' as $$
  insert into public.diagrams (data) values (p_data)
  returning jsonb_build_object('id', id, 'rev', rev);
$$;

-- 없는 그림이면 null
create or replace function public.diagram_get(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('data', data, 'rev', rev)
  from public.diagrams where id = p_id;
$$;

-- p_rev가 최신일 때만 저장합니다. 그 사이 다른 사람이 저장했다면 ok가 false, 없는 그림이면 null
create or replace function public.diagram_save(p_id uuid, p_data jsonb, p_rev integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_rev integer;
begin
  update public.diagrams set data = p_data, rev = rev + 1, updated_at = now()
  where id = p_id and rev = p_rev
  returning rev into v_rev;
  if found then
    return jsonb_build_object('ok', true, 'rev', v_rev);
  end if;
  select rev into v_rev from public.diagrams where id = p_id;
  if not found then
    return null;
  end if;
  return jsonb_build_object('ok', false, 'rev', v_rev);
end;
$$;

revoke all on function public.diagram_create(jsonb) from public;
revoke all on function public.diagram_get(uuid) from public;
revoke all on function public.diagram_save(uuid, jsonb, integer) from public;
grant execute on function public.diagram_create(jsonb) to anon, authenticated;
grant execute on function public.diagram_get(uuid) to anon, authenticated;
grant execute on function public.diagram_save(uuid, jsonb, integer) to anon, authenticated;
