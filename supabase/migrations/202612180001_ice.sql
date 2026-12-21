begin;
create or replace function public.hq_create_ice(tx text,token uuid,owner_id uuid,league jsonb)
returns void language plpgsql security invoker set search_path = public as $$
begin
 insert into hq_leagues(id,code,member_ids,state)
 values ((league->>'id')::uuid,league->>'code',array[owner_id],league);
 update hq_app_store_transactions set status='used',league_id=(league->>'id')::uuid,
 reservation_token=null,used_at=now() where transaction_id=tx and user_id=owner_id
 and status='processing' and reservation_token=token;
 if not found then raise exception 'Invalid reservation'; end if;
end $$;
revoke all on function public.hq_create_ice(text,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.hq_create_ice(text,uuid,uuid,jsonb) to service_role;
create or replace function public.hq_ice_ready() returns boolean language sql security invoker
as $$ select to_regprocedure('public.hq_create_ice(text,uuid,uuid,jsonb)') is not null $$;
revoke all on function public.hq_ice_ready() from public,anon,authenticated;
grant execute on function public.hq_ice_ready() to service_role;
commit;
