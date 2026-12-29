-- Dispatch, in its own schema: the Supabase project is shared by the portfolio's apps.
create schema if not exists dispatch;
grant usage on schema dispatch to anon, authenticated, service_role;

-- Places are corners of the town's map: 50 to 950 across and 50 to 650 down, a block every 50.
create domain dispatch.across as smallint check (value between 50 and 950 and value % 50 = 0);
create domain dispatch.down as smallint check (value between 50 and 650 and value % 50 = 0);

create table dispatch.drivers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  plate text not null default '' check (char_length(plate) <= 16),
  colour smallint not null check (colour between 1 and 5),
  -- The driver's own page. It can't be guessed.
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  -- Where it last was, and when it left there: null while it waits at the depot.
  from_x dispatch.across not null default 500,
  from_y dispatch.down not null default 350,
  left_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  unique (owner_id, id)
);
create table dispatch.orders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  number integer generated always as identity (start with 4101),
  customer text not null check (char_length(customer) between 1 and 60),
  address text not null check (char_length(address) between 1 and 120),
  note text not null default '' check (char_length(note) <= 200),
  parcels smallint not null default 1 check (parcels between 1 and 99),
  x dispatch.across not null,
  y dispatch.down not null,
  -- The customer's page.
  code text not null unique default left(replace(gen_random_uuid()::text, '-', ''), 16),
  driver_id uuid,
  position smallint,
  status text not null default 'waiting' check (status in ('waiting', 'on_way', 'delivered', 'missed')),
  done_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (owner_id, driver_id) references dispatch.drivers (owner_id, id) on delete set null (driver_id),
  check (driver_id is not null or status <> 'on_way')
);
create index orders_owner_idx on dispatch.orders (owner_id, number desc);
create index orders_driver_idx on dispatch.orders (owner_id, driver_id, position);

alter table dispatch.drivers enable row level security;
alter table dispatch.orders enable row level security;
grant select, delete, insert (name, plate, colour), update (name, plate, colour) on dispatch.drivers to authenticated;
grant select, delete, insert (customer, address, note, parcels, x, y), update (customer, address, note, parcels) on dispatch.orders to authenticated;
grant all on all tables in schema dispatch to service_role;
create policy "People keep their drivers" on dispatch.drivers for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "People keep their orders" on dispatch.orders for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Gives a driver these orders, in this order. The ones it had and isn't given again are nobody's; what is done stays done.
create function dispatch.plan_run(driver uuid, stops uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  gone boolean;
begin
  select d.left_at is not null into gone from dispatch.drivers d where d.id = driver and d.owner_id = me for update;
  if not found then raise exception 'Not your driver' using errcode = '42501'; end if;
  update dispatch.orders set driver_id = null, position = null, status = 'waiting'
  where owner_id = me and driver_id = driver and status in ('waiting', 'on_way') and id <> all (stops);
  -- Someone already on the way keeps what they carry.
  update dispatch.orders o set driver_id = driver, position = s.position, status = case when gone then 'on_way' else 'waiting' end
  from unnest(stops) with ordinality s (id, position)
  where o.id = s.id and o.owner_id = me and (o.status = 'waiting' or (o.status = 'on_way' and o.driver_id = driver));
  if gone and cardinality(stops) = 0 then
    update dispatch.drivers set left_at = null, from_x = 500, from_y = 350 where id = driver;
  end if;
end $$;

create function dispatch.send_off(driver uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  update dispatch.orders set status = 'on_way' where owner_id = me and driver_id = driver and status = 'waiting';
  if not found then raise exception 'Nothing to carry' using errcode = '55000'; end if;
  update dispatch.drivers set left_at = clock_timestamp() where id = driver and owner_id = me and left_at is null;
end $$;

-- For whoever has the driver's link: their stops, and nobody else's.
create function dispatch.driver_view(token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', d.name, 'fromX', d.from_x, 'fromY', d.from_y, 'leftAt', d.left_at,
    'stops', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'number', o.number, 'customer', o.customer, 'address', o.address, 'note', o.note,
      'parcels', o.parcels, 'x', o.x, 'y', o.y, 'status', o.status) order by o.position) from dispatch.orders o
      where o.driver_id = d.id and (o.status in ('waiting', 'on_way') or o.done_at > now() - interval '12 hours')), '[]'))
  from dispatch.drivers d where d.token = driver_view.token;
$$;

-- The driver has been there: handed it over, or found nobody.
create function dispatch.finish_stop(token text, stop uuid, is_delivered boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d dispatch.drivers;
  o dispatch.orders;
begin
  select * into d from dispatch.drivers where drivers.token = finish_stop.token for update;
  update dispatch.orders set status = case when is_delivered then 'delivered' else 'missed' end, done_at = clock_timestamp()
  where id = stop and driver_id = d.id and status = 'on_way' returning * into o;
  if not found then raise exception 'Not on this run' using errcode = '55000'; end if;
  if exists (select 1 from dispatch.orders x where x.driver_id = d.id and x.status = 'on_way') then
    update dispatch.drivers set from_x = o.x, from_y = o.y, left_at = clock_timestamp() where id = d.id;
  else
    update dispatch.drivers set from_x = 500, from_y = 350, left_at = null where id = d.id;
  end if;
end $$;

-- For the customer: where their own order is, and how many stops come before it. Not whose.
create function dispatch.track(code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('number', o.number, 'status', o.status, 'parcels', o.parcels, 'doneAt', o.done_at, 'x', o.x, 'y', o.y,
    'driver', case when o.status = 'on_way' then split_part(d.name, ' ', 1) end,
    'fromX', d.from_x, 'fromY', d.from_y, 'leftAt', d.left_at,
    'before', case when o.status = 'on_way' then coalesce((select jsonb_agg(jsonb_build_object('x', b.x, 'y', b.y) order by b.position) from dispatch.orders b
      where b.driver_id = o.driver_id and b.status = 'on_way' and b.position < o.position), '[]') else '[]' end)
  from dispatch.orders o left join dispatch.drivers d on d.id = o.driver_id and o.status = 'on_way'
  where o.code = track.code;
$$;

-- Back on the list for tomorrow.
create function dispatch.try_again(missed uuid) returns void
language sql security definer set search_path = '' as $$
  update dispatch.orders set status = 'waiting', driver_id = null, position = null, done_at = null
  where id = missed and owner_id = (select auth.uid()) and status = 'missed';
$$;

-- Sample data for someone trying the app without an account: a morning's work, half of it on the road. Once each.
create function dispatch.fill_demo(language text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  is_ar boolean := language = 'ar';
  omar uuid;
  luis uuid;
  names text[] := case when is_ar then array['مخبز النخيل','مكتبة المدينة','د. حداد','محل رضا للدراجات','صيدلية النور','فندق الميناء','ورشة نوفاك','مدرسة الحديقة','أحمد سامي','مكتب عزيز','كينجي م.','مغسلة الركن','سالم ي.','مطعم الجسر','توم هـ.','ستوديو الشمال','بيتر ل.','محمصة موري']
    else array['Palm Bakery','City Library','Dr Haddad','Reda Bikes','Noor Pharmacy','Harbour Hotel','Novak Workshop','Park School','Ahmed Samy','Aziz Office','Kenji M.','Corner Laundry','Salem Y.','Bridge Restaurant','Tom H.','North Studio','Peter L.','Mori Coffee'] end;
  streets text[] := case when is_ar then array['شارع البرج','شارع النهر','طريق السوق','شارع المحطة','شارع الحديقة','طريق الميناء'] else array['Tower Street','River Street','Market Road','Station Street','Park Street','Harbour Road'] end;
begin
  if me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if exists (select 1 from dispatch.drivers where owner_id = me) then return; end if;
  insert into dispatch.drivers (owner_id, name, plate, colour, from_x, from_y, left_at)
  values (me, case when is_ar then 'عمر فؤاد' else 'Omar Fouad' end, 'VAN 12', 2, 250, 200, now() - interval '1 minute') returning id into omar;
  insert into dispatch.drivers (owner_id, name, plate, colour) values (me, case when is_ar then 'لويس مورينو' else 'Luis Moreno' end, 'VAN 07', 3) returning id into luis;
  insert into dispatch.drivers (owner_id, name, plate, colour) values (me, case when is_ar then 'آدم كول' else 'Adam Cole' end, 'BIKE 3', 4);
  insert into dispatch.orders (owner_id, customer, address, note, parcels, x, y, driver_id, position, status, done_at)
  select me, names[n], case when is_ar then streets[1 + n % 6] || ' ' || (n * 7) else (n * 7) || ' ' || streets[1 + n % 6] end,
    case when n = 4 then case when is_ar then 'الجرس لا يعمل، اتصل.' else 'The bell is broken, call.' end when n = 9 then case when is_ar then 'الدور الثالث.' else 'Third floor.' end else '' end,
    1 + n % 3, x, y, case d when 1 then omar when 2 then luis end, position, status, case when status in ('delivered', 'missed') then now() - make_interval(mins => 60 - n * 6) end
  from (values (1, 400, 250, 1, 1, 'delivered'), (2, 300, 300, 1, 2, 'missed'), (3, 250, 200, 1, 3, 'delivered'), (4, 150, 150, 1, 4, 'on_way'), (5, 100, 300, 1, 5, 'on_way'), (6, 200, 450, 1, 6, 'on_way'), (7, 350, 500, 1, 7, 'on_way'),
    (8, 700, 150, 2, 1, 'waiting'), (9, 850, 450, 2, 2, 'waiting'), (10, 600, 200, 2, 3, 'waiting'), (11, 800, 250, 2, 4, 'waiting'), (12, 750, 550, 2, 5, 'waiting'),
    (13, 500, 600, null, null, 'waiting'), (14, 650, 500, null, null, 'waiting'), (15, 550, 100, null, null, 'waiting'), (16, 900, 100, null, null, 'waiting'), (17, 450, 450, null, null, 'waiting'), (18, 600, 400, null, null, 'waiting')
  ) as v (n, x, y, d, position, status) order by n;
end $$;

revoke execute on all functions in schema dispatch from public;
grant execute on function dispatch.driver_view, dispatch.finish_stop, dispatch.track to anon, authenticated;
grant execute on function dispatch.plan_run, dispatch.send_off, dispatch.try_again, dispatch.fill_demo to authenticated;
