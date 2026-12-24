-- PLAYZONE schema for Supabase (run in SQL Editor)
-- This script creates account profiles, virtual coin balances and reward limits.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null default 'Игрок',
  coins integer not null default 0 check (coins >= 0),
  xp integer not null default 0 check (xp >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.coin_transactions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  amount integer not null,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.coin_transactions enable row level security;

create policy "Users can read own profile" on public.profiles
  for select using (auth.uid() = id);
create policy "Users can update own username" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "Users can read own transactions" on public.coin_transactions
  for select using (auth.uid() = user_id);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, username)
  values (new.id, coalesce(nullif(split_part(new.email, '@', 1), ''), 'Игрок'));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Reward values are fixed on the server; clients cannot choose the amount.
create or replace function public.claim_game_reward(p_kind text)
returns json language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_reward integer;
  v_count integer;
  v_coins integer;
  v_xp integer;
begin
  if v_uid is null then raise exception 'Нужно войти в аккаунт'; end if;
  if p_kind not in ('rps','guess','ttt','reaction','memory') then
    raise exception 'Неизвестная игра';
  end if;
  select count(*) into v_count from public.coin_transactions
    where user_id = v_uid and kind = 'game:' || p_kind and created_at >= date_trunc('day', now());
  if v_count >= 10 then raise exception 'Лимит наград за эту игру на сегодня исчерпан'; end if;
  v_reward := case p_kind when 'rps' then 5 when 'guess' then 5 when 'ttt' then 5 when 'reaction' then 5 when 'memory' then 10 else 0 end;
  update public.profiles set coins = coins + v_reward, xp = xp + v_reward
    where id = v_uid returning coins, xp into v_coins, v_xp;
  insert into public.coin_transactions(user_id,kind,amount) values(v_uid,'game:'||p_kind,v_reward);
  return json_build_object('awarded',v_reward,'coins',v_coins,'xp',v_xp);
end;
$$;

create or replace function public.claim_daily_bonus()
returns json language plpgsql security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_coins integer;
  v_xp integer;
begin
  if v_uid is null then raise exception 'Нужно войти в аккаунт'; end if;
  if exists(select 1 from public.coin_transactions where user_id=v_uid and kind='daily_bonus' and created_at >= date_trunc('day',now())) then
    return json_build_object('awarded',false);
  end if;
  update public.profiles set coins=coins+15,xp=xp+15 where id=v_uid returning coins,xp into v_coins,v_xp;
  insert into public.coin_transactions(user_id,kind,amount) values(v_uid,'daily_bonus',15);
  return json_build_object('awarded',true,'coins',v_coins,'xp',v_xp);
end;
$$;

revoke all on function public.claim_game_reward(text) from public;
revoke all on function public.claim_daily_bonus() from public;
grant execute on function public.claim_game_reward(text) to authenticated;
grant execute on function public.claim_daily_bonus() to authenticated;
