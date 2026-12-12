begin;

create schema codraft_private;
revoke all on schema codraft_private from public, anon, authenticated;

-- Accept only the editor's limited JSON vocabulary, never arbitrary HTML/attributes.
create function codraft_private.valid_node(n jsonb, parent text, depth int)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  kind text := n->>'type';
  children jsonb := coalesce(n->'content', '[]');
  child jsonb;
  attrs jsonb := coalesce(n->'attrs', '{}');
  mark jsonb;
  last_mark integer := 0;
  mark_rank integer;
begin
  if depth > 16 or jsonb_typeof(n) <> 'object' or kind is null
    or (n - array['type','attrs','content','text','marks']) <> '{}'
    or jsonb_typeof(children) <> 'array' or jsonb_typeof(attrs) <> 'object'
    then return false; end if;

  if not (case
    when parent = 'root' then kind = 'doc'
    when parent in ('paragraph','heading') then kind in ('text','hardBreak')
    when parent in ('bulletList','orderedList') then kind = 'listItem'
    when parent in ('doc','listItem') then kind in ('paragraph','heading','orderedList','bulletList')
    else false end) then return false; end if;

  if kind = 'heading' then
    if attrs not in ('{"level":1}', '{"level":2}', '{"level":3}') then return false; end if;
  elsif kind = 'orderedList' then
    if (attrs - array['start','type']) <> '{}' or coalesce(attrs->'type','null') not in ('null','"1"','"a"','"A"','"i"','"I"')
      or jsonb_typeof(attrs->'start') is distinct from 'number'
      or (attrs->>'start') !~ '^[0-9]{1,9}$' then return false; end if;
  elsif attrs <> '{}' then return false;
  end if;

  if kind in ('text','hardBreak') then
    if (kind = 'text' and (jsonb_typeof(n->'text') is distinct from 'string' or n->>'text' = ''))
      or (kind = 'hardBreak' and n ? 'text')
      or n ? 'content' or (n ? 'marks' and jsonb_typeof(n->'marks') <> 'array')
      then return false; end if;
    if jsonb_array_length(n->'marks') > 3 then return false; end if;
    for mark in select jsonb_array_elements(n->'marks') loop
      mark_rank := case mark
        when '{"type":"bold"}' then 1 when '{"type":"italic"}' then 2
        when '{"type":"underline"}' then 3 else 0 end;
      if mark_rank <= last_mark then return false; end if;
      last_mark := mark_rank;
    end loop;
  elsif n ?| array['text','marks'] then return false;
  end if;

  if kind in ('doc','listItem','orderedList','bulletList') and jsonb_array_length(children) = 0
    then return false; end if;
  if kind = 'listItem' and children->0->>'type' is distinct from 'paragraph' then return false; end if;
  for child in select jsonb_array_elements(children) loop
    if not codraft_private.valid_node(child,kind,depth+1) then return false; end if;
  end loop;
  return true;
end $$;

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120 and title ~ '[^[:space:]]' and title !~ '[[:cntrl:]]'),
  content jsonb not null,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index documents_recent on public.documents(updated_at desc, id);
create index documents_owner on public.documents(owner_id, updated_at desc);

create table public.document_editors (
  document_id uuid references public.documents(id) on delete cascade,
  editor_id uuid references auth.users(id) on delete cascade,
  primary key(document_id, editor_id)
);
create index editors_by_user on public.document_editors(editor_id, document_id);

alter table public.documents enable row level security;
alter table public.document_editors enable row level security;
revoke all on public.documents, public.document_editors from public, anon, authenticated;
grant usage on schema public to authenticated;
grant select, insert(title,content), update(title,content) on public.documents to authenticated;
grant select on public.document_editors to authenticated;

create policy my_memberships on public.document_editors for select to authenticated
  using (editor_id = (select auth.uid()));
create policy readable on public.documents for select to authenticated
  using (owner_id = (select auth.uid()) or id in (select document_id from public.document_editors));
create policy creatable on public.documents for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy editable on public.documents for update to authenticated
  using (owner_id = (select auth.uid()) or id in (select document_id from public.document_editors))
  with check (owner_id = (select auth.uid()) or id in (select document_id from public.document_editors));

create function codraft_private.before_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if octet_length(new.content::text) > 524288 then
    raise exception 'Document exceeds 512 KiB' using errcode = '22001';
  end if;
  if not codraft_private.valid_node(new.content,'root',0) then
    raise exception 'Invalid document structure' using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' then
    new.revision := old.revision + 1;
    new.updated_at := clock_timestamp();
  end if;
  return new;
end $$;
revoke all on all functions in schema codraft_private from public, anon, authenticated;
create trigger document_write before insert or update on public.documents
  for each row execute function codraft_private.before_write();

-- RPCs are the only route to managing memberships. No public user directory.
create function public.list_editors(doc uuid) returns table(editor_id uuid, email text)
language sql stable security definer set search_path = '' as $$
  select e.editor_id, u.email::text
  from public.document_editors e join auth.users u on u.id = e.editor_id
  join public.documents d on d.id = e.document_id
  where d.id = doc and d.owner_id = auth.uid()
  order by u.email;
$$;

create function public.share_document(doc uuid, recipient text) returns void
language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  perform 1 from public.documents where id = doc and owner_id = auth.uid() for update;
  if not found then raise insufficient_privilege; end if;
  if char_length(recipient) <= 254 then
    select id into target from auth.users where lower(email) = lower(btrim(recipient))
      and email_confirmed_at is not null and deleted_at is null and id <> auth.uid();
  end if;
  if target is null then raise exception 'Recipient unavailable' using errcode = '22023'; end if;
  if (select count(*) from public.document_editors where document_id = doc) >= 20 then
    raise exception 'Editor limit' using errcode = '54000';
  end if;
  insert into public.document_editors(document_id,editor_id) values(doc,target)
    on conflict do nothing;
end $$;

create function public.revoke_editor(doc uuid, editor uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.documents where id = doc and owner_id = auth.uid() for update;
  if not found then raise insufficient_privilege; end if;
  delete from public.document_editors where document_id = doc and editor_id = editor;
end $$;
revoke all on function public.list_editors(uuid), public.share_document(uuid,text),
  public.revoke_editor(uuid,uuid) from public, anon, authenticated;
grant execute on function public.list_editors(uuid), public.share_document(uuid,text),
  public.revoke_editor(uuid,uuid) to authenticated;
commit;
