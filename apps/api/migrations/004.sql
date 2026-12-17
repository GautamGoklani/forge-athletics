-- Schedule and demo data. They run inside PostgreSQL, so a request sends one statement instead of a dozen.
create or replace function seed_space(target text) returns void language plpgsql as $$
declare fresh boolean;
begin
 perform pg_advisory_xact_lock(hashtext(target));
 fresh=not exists(select id from accounts where space=target and email='1@sample.invalid');
 if fresh then
 insert into accounts(space,name,email,role) select target,(array['Riya','Neel','Isha','Karan','Diya','Rohan','Sahil','Aditi'])[1+i%8]||' '||(array['Roy','Kumar','Rao','Shah','Das','Kapoor','Jain','Nair'])[1+(i-1)/8],i||'@sample.invalid','member' from generate_series(1,64)i;
 insert into memberships(account,plan,starts,ends) select id,3,current_date-60,current_date+90 from accounts where space=target and email like '%@sample.invalid';
 end if;
 with candidates as (
 select p.id,p.coach,(array['The Yard','Studio A','Studio B'])[1+p.id%3] room,current_date+d+(array[6,7,8,10,12,16,18,19])[i+1]*interval '1 hour' at_time
 from generate_series(case when fresh then -35 else 0 end,42)d cross join generate_series(0,7)i join programmes p on p.id=(i+extract(doy from current_date+d)::int)%8
 where current_date+d>coalesce((select through_day from schedule_seed where space=target),current_date-36)
 ),added as (
 insert into sessions(space,programme,coach,room,starts,capacity,generated)
 select target,c.id,c.coach,c.room,c.at_time,12,true from candidates c
 where not exists(select 1 from sessions s join programmes x on x.id=s.programme where s.space=target and (s.room=c.room or s.coach=c.coach) and s.starts<c.at_time+interval '1 hour' and s.starts+coalesce(s.duration,x.minutes)*interval '1 minute'>c.at_time)
 and not exists(select 1 from blocks b where b.space=target and (b.room=c.room or b.coach=c.coach) and b.starts<c.at_time+interval '1 hour' and b.ends>c.at_time)
 and not exists(select 1 from requests r join accounts a on a.id=r.account where a.space=target and r.kind='Private training' and r.status in ('Pending','Approved') and r.coach=c.coach and r.starts<c.at_time+interval '1 hour' and r.ends>c.at_time)
 and not exists(select 1 from studio_config where space=target and settings->'programmes'->(c.id::text)->>'archived'='true')
 on conflict do nothing returning *)
 insert into bookings(account,session,membership,status)
 select a.id,s.id,m.id,case when s.starts<now() then 'Attended' when n>12 then 'Waitlisted' else 'Confirmed' end
 from added s cross join lateral generate_series(1,case when s.id%7=0 then 13 else 3+s.id%9 end)n
 join accounts a on a.space=target and a.email=((s.id*13+n)%64+1)||'@sample.invalid'
 join memberships m on m.account=a.id and m.status='active' where s.starts>now() or n<=12;
 insert into schedule_seed values(target,current_date+42) on conflict(space) do update set through_day=excluded.through_day;
end $$;
-- Creates a private demo space with member activity and returns its signed-in account.
create or replace function open_demo(target text,as_role text) returns int language plpgsql as $$
declare guest int; plan_id int;
begin
 perform seed_space(target);
 insert into accounts(space,name,email,role,coach) values(target,case as_role when 'trainer' then 'Arjun Mehta' when 'admin' then 'Studio Manager' else 'Aarav Rao' end,'guest@demo.invalid',as_role,case when as_role='trainer' then 0 end) returning id into guest;
 update accounts set created=now()-interval '1 day'*(id%125+1),
 preferences=jsonb_build_object('avatar',id%16,'publicScore',id%4=1)
 where space=target and email like '%@sample.invalid';
 update memberships m set amount=case when a.id%6=0 then 5999 else 3499 end,
 plan=case when a.id%6=0 then 4 else 3 end,ends=current_date+case when a.id%9=0 then 4 else 60 end
 from accounts a where m.account=a.id and a.space=target;
 insert into memberships(account,plan,starts,ends,status,amount)
 select id,2,current_date-90,current_date-60,'expired',2499 from accounts where space=target and id%3=0;
 update bookings b set status=case when b.id%13=0 then 'No-show' else 'Attended' end,
 rating=case when b.id%13<>0 and b.id%5=0 then 3+b.id%3 end
 from sessions s where b.session=s.id and s.space=target and b.status='Attended';
 insert into enquiries(space,email,message) values
 (target,'nina@example.invalid','Can I try the Saturday morning strength class before joining?'),
 (target,'dev@example.invalid','I would like to schedule a private session focused on running form.');
 insert into requests(account,kind,coach,starts,ends,message)
 select a.id,'Availability',c.id,current_date+2+interval '8 hours',current_date+2+interval '11 hours','Available for extra morning classes'
 from accounts a join coaches c on c.id=a.coach where a.space=target and a.role='trainer';
 if as_role='member' then
 insert into memberships(account,plan,starts,ends,amount,cycles) values(guest,4,now()-interval '20 days',now()+interval '70 days',16197,3) returning id into plan_id;
 insert into rewards(account,points,kind) values(guest,400,'Welcome bonus');
 with added as (insert into bookings(account,session,membership,status) select guest,id,plan_id,'Attended' from sessions where space=target and starts between now()-interval '19 days' and now()-interval '1 hour' and id%17=0 returning id)
 insert into ledger(membership,booking,period,delta) select plan_id,id,0,-1 from added;
 end if;
 insert into events(account,message) values(guest,'Welcome to your Forge demo. All activity in this space is private.');
 return guest;
end $$;
