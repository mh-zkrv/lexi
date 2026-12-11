-- Запускать в SQL Editor тестового/нового проекта после 001_initial.sql.
-- Все созданные записи откатываются. Пароли и учётные данные не создаются.
begin;
insert into auth.users(id) values ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
insert into public.cards(id,user_id,word,definition,language) values
('11111111-aaaa-4111-8111-111111111111','11111111-1111-4111-8111-111111111111','rls-test-owner','test','Test'),
('22222222-aaaa-4222-8222-222222222222','22222222-2222-4222-8222-222222222222','rls-test-other','test','Test');
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $$ declare denied boolean; c public.cards; begin
 if (select count(*) from public.cards) <> 1 then raise exception 'FAIL: isolation'; end if;
 insert into public.cards(user_id,word,definition,language) values(auth.uid(),'rls-test-insert','test','Test');
 denied := false;
 begin insert into public.cards(user_id,word,definition,language) values('22222222-2222-4222-8222-222222222222','rls-test-forbidden','test','Test'); exception when insufficient_privilege then denied := true; end;
 if not denied then raise exception 'FAIL: foreign insert'; end if;
 denied := false;
 begin perform public.review_card('22222222-aaaa-4222-8222-222222222222','good',0); exception when others then denied := SQLERRM = 'Карточка не найдена'; end;
 if not denied then raise exception 'FAIL: foreign review'; end if;
 c := public.review_card('11111111-aaaa-4111-8111-111111111111','good',0);
 if c.reviews <> 1 or c.interval_minutes <> 1440 or c.due_at <> now() + interval '1 day' then raise exception 'FAIL: schedule'; end if;
 if (select count(*) from public.reviews) <> 1 then raise exception 'FAIL: history'; end if;
 denied := false;
 begin perform public.review_card('11111111-aaaa-4111-8111-111111111111','again',0); exception when others then denied := SQLERRM like 'Карточка уже изменена%'; end;
 if not denied then raise exception 'FAIL: duplicate review'; end if;
 denied := false;
 begin update public.cards set reviews = 100; exception when insufficient_privilege then denied := true; end;
 if not denied then raise exception 'FAIL: direct schedule update'; end if;
end $$;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
do $$ begin
 if (select count(*) from public.cards) <> 1 or (select count(*) from public.reviews) <> 0 then raise exception 'FAIL: second account isolation'; end if;
end $$;
set local role anon;
do $$ declare denied boolean := false; begin
 begin perform count(*) from public.cards; exception when insufficient_privilege then denied := true; end;
 if not denied then raise exception 'FAIL: anonymous access'; end if;
end $$;
reset role;
select 'PASS: two-user RLS, insert, review, schedule, history, duplicate and anonymous access' as verification;
rollback;
