-- 공유 그림 하나만 남기고 온라인 저장을 잠급니다. schema.sql을 실행한 뒤에 씁니다.
-- 1. 아래 따옴표 안에 남길 공유 링크를 통째로 붙여넣습니다. (링크를 넣은 파일은 커밋하지 마세요. 링크를 알면 그림을 고칠 수 있습니다.)
-- 2. Supabase의 SQL Editor에서 전체를 실행합니다. 다른 그림은 지우지 않고 접근만 막습니다.
-- schema.sql을 다시 실행하면 잠금이 풀리니, 그때는 이 파일도 다시 실행하세요.
begin;

alter table public.diagrams add column if not exists open boolean not null default false;

do $$
declare
  v_link text := '여기에_공유_링크';
  v_id uuid := substring(lower(v_link) from '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}')::uuid;
begin
  if v_id is null then
    raise exception '공유 링크를 붙여넣어 주세요.';
  end if;
  update public.diagrams set open = (id = v_id);
  if not exists (select 1 from public.diagrams where open) then
    raise exception '그림을 찾을 수 없습니다. 링크를 확인해 주세요.';
  end if;
end;
$$;

create or replace function public.diagram_get(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('data', data, 'rev', rev)
  from public.diagrams where id = p_id and open;
$$;

create or replace function public.diagram_save(p_id uuid, p_data jsonb, p_rev integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_rev integer;
begin
  update public.diagrams set data = p_data, rev = rev + 1, updated_at = now()
  where id = p_id and rev = p_rev and open
  returning rev into v_rev;
  if found then
    return jsonb_build_object('ok', true, 'rev', v_rev);
  end if;
  select rev into v_rev from public.diagrams where id = p_id and open;
  if not found then
    return null;
  end if;
  return jsonb_build_object('ok', false, 'rev', v_rev);
end;
$$;

revoke all on function public.diagram_create(jsonb) from public, anon, authenticated;

commit;
