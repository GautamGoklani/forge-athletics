create extension if not exists pgcrypto;
alter table memberships add column if not exists paused float8 default 0;
alter table memberships add column if not exists cycles int;
alter table ledger add column if not exists reason text;
alter table requests add column if not exists period int;
alter table enquiries add column if not exists account int references accounts on delete set null;
alter table enquiries add column if not exists reply text;
alter table enquiries add column if not exists replied timestamptz;
create table if not exists rewards(id serial primary key,account int references accounts on delete cascade,points int not null,kind text not null,membership int references memberships on delete cascade,period int,created timestamptz default now());
create index if not exists account_rewards on rewards(account);
-- Credit cycle for a date. Frozen time does not count, and leftover days stay in the last paid cycle.
create or replace function member_period(m memberships,at timestamptz) returns int language sql stable as $$
 select greatest(0,least(
  coalesce(m.cycles,greatest(1,ceil((extract(epoch from (m.ends-m.starts))-coalesce(m.paused,0))/2592000-0.000001)::int))-1,
  floor((extract(epoch from (at-m.starts))-coalesce(m.paused,0))/2592000)::int))
$$;
update requests r set period=member_period(m,r.starts) from memberships m where m.id=r.member_plan and r.period is null;
create index if not exists ledger_booking on ledger(booking);
create index if not exists ledger_membership on ledger(membership,period);
create index if not exists membership_bookings on bookings(membership);
create index if not exists membership_account on memberships(account);
create index if not exists token_account on tokens(account);
