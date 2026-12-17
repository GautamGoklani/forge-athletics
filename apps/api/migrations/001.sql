create table if not exists plans(id int primary key,name text unique,price int check(price>=0),credits int,pt int default 0);
insert into plans values(0,'Trial',0,1,0),(1,'Starter',1499,8,0),(2,'Performance',2499,16,0),(3,'Unlimited',3499,null,0),(4,'Elite',5999,null,2) on conflict do nothing;
create table if not exists coaches(id int primary key,name text unique,bio text);
create table if not exists programmes(id int primary key,name text unique,minutes int check(minutes>0),intensity text,gear text,description text,coach int references coaches);
create table if not exists accounts(id serial primary key,space text not null,name text not null,email text not null,password text,role text check(role in ('member','admin','trainer')),coach int references coaches,verified boolean default false,goal int default 12,created timestamptz default now(),unique(space,email));
create table if not exists tokens(hash text primary key,account int references accounts on delete cascade,kind text,expires timestamptz);
create table if not exists memberships(id serial primary key,account int references accounts on delete cascade,plan int references plans,starts timestamptz default now(),ends timestamptz not null,status text default 'active',frozen timestamptz,amount int default 0);
create unique index if not exists one_active on memberships(account) where status in ('active','frozen');
create table if not exists sessions(id serial primary key,space text not null,programme int references programmes,coach int references coaches,room text,starts timestamptz not null,capacity int check(capacity between 1 and 100),cancelled boolean default false,unique(space,room,starts),unique(space,coach,starts));
create table if not exists bookings(id serial primary key,account int references accounts on delete cascade,session int references sessions on delete cascade,membership int references memberships on delete cascade,status text check(status in ('Confirmed','Waitlisted','Cancelled','Attended','No-show','Expired')),created timestamptz default now(),rating int check(rating between 1 and 5),unique(account,session));
create index if not exists queue on bookings(session,status,created);
create table if not exists ledger(id serial primary key,membership int references memberships on delete cascade,booking int references bookings on delete cascade,delta int,period int,created timestamptz default now());
create table if not exists events(id serial primary key,account int references accounts on delete cascade,message text,created timestamptz default now());
create table if not exists enquiries(id serial primary key,space text,email text,message text,created timestamptz default now());

alter table bookings add column if not exists pass uuid default gen_random_uuid();
create unique index if not exists checkin_pass on bookings(pass);
create table if not exists challenges(account int references accounts on delete cascade,goal int check(goal in (3,10,20)),joined timestamptz default now(),primary key(account,goal));
