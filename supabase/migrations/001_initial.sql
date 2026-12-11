-- Выполните один раз в SQL Editor вашего проекта Supabase.
begin;
create table public.cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  word text not null check (length(trim(word)) between 1 and 120),
  definition text not null check (length(trim(definition)) between 1 and 2000),
  language text not null check (length(language) between 1 and 80),
  example text not null default '' check (length(example) <= 500),
  created_at timestamptz not null default now(),
  due_at timestamptz not null default now(),
  interval_minutes integer not null default 0 check (interval_minutes >= 0),
  reviews integer not null default 0 check (reviews >= 0)
);
create unique index cards_unique_word on public.cards (user_id, language, lower(word));
create index cards_user_due on public.cards(user_id, due_at);
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references public.cards(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  rating text not null check (rating in ('again','hard','good')),
  reviewed_at timestamptz not null default now()
);
create index reviews_user_date on public.reviews(user_id, reviewed_at);
alter table public.cards enable row level security;
alter table public.reviews enable row level security;
create policy cards_read on public.cards for select to authenticated using ((select auth.uid()) = user_id);
create policy cards_insert on public.cards for insert to authenticated with check ((select auth.uid()) = user_id);
create policy cards_delete on public.cards for delete to authenticated using ((select auth.uid()) = user_id);
create policy reviews_read on public.reviews for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.cards, public.reviews from anon, authenticated;
grant select, delete on public.cards to authenticated;
grant insert (user_id, word, definition, language, example) on public.cards to authenticated;
grant select on public.reviews to authenticated;

-- Расписание и журнал записываются атомарно. Блокировка и счётчик защищают от двойного клика и второй вкладки.
create function public.review_card(p_card_id uuid, p_rating text, p_expected_reviews integer)
returns public.cards language plpgsql security definer set search_path = '' as $$
declare c public.cards; minutes integer;
begin
  if auth.uid() is null then raise exception 'Войдите в аккаунт'; end if;
  if p_rating is null or p_rating not in ('again','hard','good') then raise exception 'Неизвестная оценка'; end if;
  select * into c from public.cards where id = p_card_id and user_id = auth.uid() for update;
  if not found then raise exception 'Карточка не найдена'; end if;
  if p_expected_reviews is null or c.reviews <> p_expected_reviews or c.due_at > now() then
    raise exception 'Карточка уже изменена. Обновите тренировку.';
  end if;
  minutes := case p_rating when 'again' then 10 when 'hard' then greatest(60, round(c.interval_minutes * 1.2)::integer) else greatest(1440, round(c.interval_minutes * 2.5)::integer) end;
  update public.cards set interval_minutes = minutes, reviews = reviews + 1, due_at = now() + make_interval(mins => minutes) where id = c.id returning * into c;
  insert into public.reviews(card_id, user_id, rating) values(c.id, auth.uid(), p_rating);
  return c;
end;
$$;
revoke all on function public.review_card(uuid,text,integer) from public, anon;
grant execute on function public.review_card(uuid,text,integer) to authenticated;
commit;
