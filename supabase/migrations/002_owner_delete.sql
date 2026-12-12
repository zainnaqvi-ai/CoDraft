begin;

-- DELETE is separate from read/edit access. Existing memberships cascade on removal.
create policy owner_delete on public.documents
  for delete to authenticated
  using (owner_id = (select auth.uid()));

grant delete on public.documents to authenticated;

commit;
