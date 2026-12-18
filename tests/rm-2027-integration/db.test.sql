\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
create temp table results(name text, pass boolean, detail text);
-- sync idempotency
select rm2027_sync_cases() \gset first_
select rm2027_sync_cases() \gset second_
insert into results select 'sync opens cases once', (select count(*) from rm_recovery_cases)=(select count(*) from rm2027_agent_signals() where eligible and category in ('critical','emergency')) and (:'second_rm2027_sync_cases'::jsonb->>'opened')::int=0, :'first_rm2027_sync_cases'||' / '||:'second_rm2027_sync_cases';
insert into results select 'one initial action per case, no duplicates', (select count(*) from rm_next_actions where idempotency_key like 'case:%:initial')=(select count(*) from rm_recovery_cases), (select count(*) from rm_next_actions)::text;
insert into results select 'emergency cases get director request', (select count(*) from rm_next_actions where kind='director_request')=(select count(*) from rm_recovery_cases where severity='emergency'), '';
insert into results select 'excluded agents never get cases', not exists(select 1 from rm_recovery_cases r join rm2027_agent_signals() s on s.agent_key=rm2027_key(r.agent_name) where not s.eligible), '';
-- escalation: critical case becomes emergency without duplicate
create temp table crit as select id, agent_name from rm_recovery_cases where severity='critical' limit 1;
update rm_retention_config set value='60' where key='emergency_days';
select rm2027_sync_cases();
insert into results select 'critical escalates to emergency in place', (select severity from rm_recovery_cases where id=(select id from crit))='emergency' and (select count(*) from rm_recovery_cases where agent_name=(select agent_name from crit))=1, '';
update rm_retention_config set value='90' where key='emergency_days';
-- boundaries using a synthetic agent
insert into agent_profiles(agent_name,tier,relationship_status,retained) values ('Boundary Test','C','active',false);
insert into agent_assignments(agent_name,lp,rm) values ('Boundary Test','Gavin','Amanda');
create temp table bnd(days int, expect text);
insert into bnd values (13,'healthy'),(14,'healthy'),(29,'healthy'),(30,'needs_attention'),(59,'needs_attention'),(60,'critical'),(89,'critical'),(90,'emergency');
create temp table bres(days int, got text, expect text);
do $$ declare r record; asof date; begin
 select as_of into asof from rm2027_agent_signals() limit 1;
 for r in select * from bnd loop
   delete from velocify_leads where referral_partner_name='Boundary Test';
   insert into velocify_leads(id,referral_partner_name,date_added,status,lead_key,created_at) values (900000+r.days,'Boundary Test',(asof-r.days)::text,'Started','bt'||r.days,(select max(created_at) from velocify_leads));
   insert into bres select r.days,(select category from rm2027_agent_signals() where agent_name='Boundary Test'),r.expect;
 end loop; end $$;
insert into results select 'boundary '||days||'d', got=expect, got from bres;
-- early warning requires history: frequent partner at 14 days
delete from velocify_leads where referral_partner_name='Boundary Test';
do $$ declare asof date; i int; begin select as_of into asof from rm2027_agent_signals() limit 1;
 for i in 0..7 loop insert into velocify_leads(id,referral_partner_name,date_added,status,lead_key,created_at) values (910000+i,'Boundary Test',(asof-35-i*10)::text,'Started','hx'||i,now()); end loop;
 insert into velocify_leads(id,referral_partner_name,date_added,status,lead_key,created_at) values (910100,'Boundary Test',(asof-20)::text,'Started','hx-last',now());
end $$;
insert into results select 'frequent partner 20d gap = early warning', (select category from rm2027_agent_signals() where agent_name='Boundary Test')='early_warning', (select evidence from rm2027_agent_signals() where agent_name='Boundary Test');
-- duplicate lead rows do not inflate
insert into velocify_leads(id,referral_partner_name,date_added,status,lead_key,created_at) select 920000,'Boundary Test',date_added,status,lead_key,now() from velocify_leads where lead_key='hx-last';
insert into results select 'duplicate lead_key counted once', (select count(*) from rm2027_referrals where agent_key='boundary test')=9, (select count(*) from rm2027_referrals where agent_key='boundary test')::text;
-- closing does not reset referral date
update agent_profiles set latest_close_date=(select as_of from rm2027_agent_signals() limit 1) where agent_name='Boundary Test';
insert into results select 'closing does not reset last referral', (select days_since_referral from rm2027_agent_signals() where agent_name='Boundary Test')=20, '';
-- guided outreach save: atomic + idempotent
select rm2027_save_outreach('{"client_key":"t1","agent_name":"boundary test","group":"Connected","outcome":"Business has slowed","learned":"Inventory is tight","reason":"Market slowdown","strategy":"Business planning to rebuild pipeline","employee":"Amanda","actions":[{"key":"a1","type":"business_planning","strategy":"Help grow their business","title":"Arrange business planning","detail":"Offer Jan planning session","owner":"Amanda","due":"2027-01-05"},{"key":"a2","type":"director_review","strategy":"Leadership intervention","title":"Request Director review","detail":"Discuss marketing support","owner":"Amanda","due":"2027-01-06"}]}'::jsonb) \gset s1_
select rm2027_save_outreach('{"client_key":"t1","agent_name":"boundary test","group":"Connected","outcome":"Business has slowed","actions":[{"key":"a1","type":"business_planning","title":"x","detail":"y","owner":"Amanda","due":"2027-01-05"}]}'::jsonb) \gset s2_
insert into results select 'retry returns same save (no duplicate activity)', (:'s2_rm2027_save_outreach'::jsonb->>'duplicate')::bool and (select count(*) from amanda_activities where agent_name='Boundary Test')=1, :'s1_rm2027_save_outreach';
insert into results select 'business planning action sets status invited', (select status from rm_business_plans where agent_key='boundary test')='invited', '';
insert into results select 'director review lands with Nyny', exists(select 1 from rm_next_actions where agent_key='boundary test' and kind='director_request' and owner='Nyny'), '';
insert into results select 'meaningful conversation updates last meaningful contact', (select last_meaningful_contact_date from agent_profiles where agent_name='Boundary Test') is not null, '';
-- failure rolls back everything
do $$ begin perform rm2027_save_outreach('{"client_key":"t-bad","agent_name":"Boundary Test","group":"Connected","outcome":"Relationship going well","actions":[{"key":"a1","type":"growth","title":"ok","detail":"ok","owner":"Amanda","due":"2027-01-05"},{"key":"a2","type":"growth","title":"","detail":"","owner":"","due":"bad"}]}'::jsonb); exception when others then null; end $$;
insert into results select 'invalid action rolls back whole save', not exists(select 1 from rm_outreach_log where client_key='t-bad') and (select count(*) from amanda_activities where agent_name='Boundary Test')=1, '';
-- unanswered is not meaningful
select rm2027_save_outreach('{"client_key":"t2","agent_name":"Boundary Test","group":"Unable to connect","outcome":"Voicemail left","actions":[{"key":"a1","type":"outreach","strategy":"Reconnect","title":"Schedule another purposeful outreach attempt","detail":"Try text Thursday","owner":"Amanda","due":"2027-01-07"}]}'::jsonb);
insert into results select 'voicemail is attempt, not meaningful', (select meaningful from rm_outreach_log where client_key='t2')=false and (select a.outcome from amanda_activities a join rm_outreach_log o on o.activity_id=a.id where o.client_key='t2')='Left voicemail', '';
-- multiple commitments independent owners
select rm2027_save_outreach('{"client_key":"t3","agent_name":"Boundary Test","group":"Meeting or engagement","outcome":"Business planning completed","goals":"12 buyers in 2027","employee":"Amanda","actions":[{"key":"c1","type":"resources","strategy":"Help grow their business","title":"Deliver requested resources","detail":"Send buyer guide","owner":"Amanda","due":"2027-01-03"},{"key":"c2","type":"introduction","strategy":"Strengthen team connection","title":"Coordinate warm introduction","detail":"Intro to Gavin","owner":"Gavin","due":"2027-01-08"}]}'::jsonb);
insert into results select 'planning completed -> green + meeting recorded', (select status from rm_business_plans where agent_key='boundary test')='completed' and (select count(*) from rm_business_plan_meetings where agent_key='boundary test')=1, '';
insert into results select 'independent owners/deadlines', (select count(distinct owner) from rm_next_actions where idempotency_key like 't3:%')=2, '';
-- repeat meeting does not inflate unique completion
select rm2027_save_business_plan('{"agent_name":"Boundary Test","status":"completed","completed_on":"2026-12-10","by":"Amanda"}'::jsonb);
insert into results select 'repeat meetings: unique agent count stays 1', (select count(distinct agent_key) from rm2027_business_planning where status='completed' and agent_key='boundary test')=1 and (select total_meetings from rm2027_business_planning where agent_key='boundary test')=2, (select total_meetings::text from rm2027_business_planning where agent_key='boundary test');
-- suppression
select rm2027_save_outreach('{"client_key":"t4","agent_name":"Boundary Test","group":"Relationship status changed","outcome":"Requested no further outreach","actions":[{"key":"s","type":"suppress_outreach","strategy":"Long-term nurture","title":"Stop outreach and update preferences","detail":"Asked to stop calls","owner":"Amanda","due":"2026-12-17"}]}'::jsonb);
insert into results select 'do-not-contact persisted and open outreach cancelled', (select do_not_contact from agent_profiles where agent_name='Boundary Test') and not exists(select 1 from rm_next_actions where agent_key='boundary test' and status='open' and kind not in ('director_request','review') and idempotency_key not like 't4:%'), '';
insert into results select 'suppressed agent excluded from risk', (select category from rm2027_agent_signals() where agent_name='Boundary Test')='excluded', '';
do $$ begin perform rm2027_save_outreach('{"client_key":"t5","agent_name":"Boundary Test","group":"Connected","outcome":"Relationship going well","actions":[{"key":"a","type":"growth","title":"x","detail":"y","owner":"Amanda","due":"2027-01-05"}]}'::jsonb); raise exception 'should have failed'; exception when others then if sqlerrm='should have failed' then raise; end if; end $$;
insert into results values ('suppressed agent blocks new outreach', true, '');
-- recovery verification from later business
create temp table rc as select r.id, r.agent_name from rm_recovery_cases r where recovery_status='action_needed' limit 1;
update rm_recovery_cases set opened_at=opened_at where false;
insert into velocify_leads(id,referral_partner_name,date_added,status,lead_key,created_at) select 930000, agent_name, ((now() at time zone 'America/New_York')::date+1)::text,'Started','recov',now() from rc;
select rm2027_sync_cases();
insert into results select 'later verified referral marks recovered + 30-day plan', (select recovery_status from rm_recovery_cases where id=(select id from rc))='recovered' and (select count(*) from rm_next_actions where case_id=(select id from rc) and kind='post_recovery')=3, '';
select name||' :: '||case when pass then 'PASS' else 'FAIL' end||' '||coalesce(detail,'') from results;
