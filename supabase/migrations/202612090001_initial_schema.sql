create extension if not exists btree_gist;

create table public.admin_users (
  id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users where id = (select auth.uid())
  );
$$;

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  location text not null default '',
  rules text not null default '',
  capacity_min integer not null default 1 check (capacity_min > 0),
  capacity_max integer not null default 1 check (capacity_max >= capacity_min),
  day_capacity_min integer check (day_capacity_min is null or day_capacity_min > 0),
  day_capacity_max integer check (day_capacity_max is null or day_capacity_max >= day_capacity_min),
  modes text[] not null default '{}'
    check (modes <@ array['stay', 'day']::text[] and cardinality(modes) > 0),
  amenities text[] not null default '{}',
  pricing jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.room_photos (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  path text not null,
  alt text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  customer_name text not null check (length(trim(customer_name)) > 0),
  customer_phone text not null check (length(trim(customer_phone)) >= 7),
  room_id uuid not null references public.rooms (id),
  mode text not null check (mode in ('stay', 'day')),
  start_date date not null,
  end_date date not null,
  people_count integer not null check (people_count > 0),
  entry_time text,
  notes text not null default '',
  estimated_total numeric(10, 2) check (estimated_total is null or estimated_total >= 0),
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'cancelled')),
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  cancelled_at timestamptz,
  check (
    (mode = 'stay' and end_date > start_date)
    or (mode = 'day' and end_date = start_date)
  ),
  exclude using gist (
    room_id with =,
    daterange(
      start_date,
      case when mode = 'day' then end_date + 1 else end_date end,
      '[)'
    ) with &&
  ) where (status = 'confirmed')
);

create or replace function public.validate_public_reservation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_room public.rooms%rowtype;
  nights integer;
  rate numeric;
  extra_rate numeric;
begin
  if new.status <> 'pending' then
    raise exception 'New public requests must be pending';
  end if;
  if new.start_date < (now() at time zone 'America/La_Paz')::date then
    raise exception 'The requested date cannot be in the past';
  end if;
  if length(regexp_replace(trim(new.customer_phone), '[^0-9]', '', 'g')) not between 7 and 15 then
    raise exception 'Enter a valid WhatsApp number';
  end if;
  if new.mode = 'stay' and new.entry_time is not null and new.entry_time < '12:00' then
    raise exception 'Check-in starts at 12:00';
  end if;

  select * into selected_room
  from public.rooms
  where id = new.room_id and active;
  if not found then
    raise exception 'This environment is not available';
  end if;
  if not new.mode = any(selected_room.modes) then
    raise exception 'This environment is not available for the selected mode';
  end if;
  if new.mode = 'day' then
    if new.people_count > coalesce(selected_room.day_capacity_max, selected_room.capacity_max) then
      raise exception 'The selected environment does not have enough capacity';
    end if;
  elsif new.people_count > selected_room.capacity_max and selected_room.slug <> 'casa' then
    raise exception 'The selected environment does not have enough capacity';
  end if;

  if new.mode = 'stay' then
    nights := new.end_date - new.start_date;
    if selected_room.slug = 'casa' and new.people_count > selected_room.capacity_max then
      new.estimated_total := null;
    else
      rate := (selected_room.pricing->'stay_per_person'->>new.people_count::text)::numeric;
      if rate is null and new.people_count > 3 then
        rate := (selected_room.pricing->'stay_per_person'->>'3')::numeric;
        extra_rate := (selected_room.pricing->>'stay_extra_person')::numeric;
        if rate is not null and extra_rate is not null then
          rate := rate + ((new.people_count - 3) * extra_rate);
        else
          rate := null;
        end if;
      end if;
      if rate is not null then
        new.estimated_total := rate * nights;
      else
        new.estimated_total := null;
      end if;
    end if;
  elsif selected_room.pricing->>'day_rate_type' = 'flat' then
    new.estimated_total := (selected_room.pricing->>'day_flat')::numeric;
  elsif selected_room.pricing->>'day_rate_type' = 'person' then
    rate := (selected_room.pricing->>'day_per_person')::numeric;
    new.estimated_total := case when rate is null then null else rate * new.people_count end;
  else
    new.estimated_total := null;
  end if;

  return new;
end;
$$;

create trigger validate_public_reservation_before_insert
before insert on public.reservations
for each row execute function public.validate_public_reservation();

create table public.date_blocks (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  start_date date not null,
  end_date date not null,
  mode text not null check (mode in ('stay', 'day')),
  reason text not null default '',
  created_at timestamptz not null default now(),
  check (end_date > start_date)
);

create table public.business_settings (
  id integer primary key default 1 check (id = 1),
  whatsapp_number text not null default '',
  address text not null default '',
  day_start_time time not null default '08:00',
  day_end_time time not null default '22:00',
  day_base_hours integer not null default 4,
  day_base_price numeric(10,2) not null default 500,
  day_extra_hour_price numeric(10,2) not null default 50,
  cleaning_fee numeric(10,2) not null default 150,
  guarantee_amount numeric(10,2) not null default 500,
  advance_percentage numeric(5,2) not null default 50,
  advance_min_hours integer not null default 24,
  advance_non_refundable boolean not null default true,
  request_message_note text not null default '',
  request_message_template text not null default '',
  updated_at timestamptz not null default now()
);

insert into public.business_settings (id) values (1) on conflict (id) do nothing;

create table public.availability_events (
  id bigint generated always as identity primary key,
  room_id uuid not null,
  updated_at timestamptz not null default now()
);

create or replace function public.notify_availability_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    insert into public.availability_events (room_id) values (old.room_id);
    return old;
  end if;

  insert into public.availability_events (room_id) values (new.room_id);
  return new;
end;
$$;

create trigger reservations_availability_changed
after insert or update or delete on public.reservations
for each row execute function public.notify_availability_change();

create trigger blocks_availability_changed
after insert or update or delete on public.date_blocks
for each row execute function public.notify_availability_change();

create or replace function public.confirm_reservation(reservation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  requested public.reservations%rowtype;
  range_end date;
begin
  if not public.is_admin() then
    raise exception 'Only an administrator can confirm reservations';
  end if;

  select * into requested
  from public.reservations
  where id = reservation_id
  for update;

  if not found then
    raise exception 'Reservation not found';
  end if;

  if requested.status <> 'pending' then
    raise exception 'Only pending reservations can be confirmed';
  end if;

  perform 1 from public.rooms where id = requested.room_id for update;
  range_end := case when requested.mode = 'day' then requested.end_date + 1 else requested.end_date end;

  if exists (
    select 1 from public.date_blocks b
    where b.room_id = requested.room_id
      and daterange(b.start_date, b.end_date, '[)') &&
          daterange(requested.start_date, range_end, '[)')
  ) then
    raise exception 'The selected dates are blocked';
  end if;

  if exists (
    select 1 from public.reservations r
    where r.room_id = requested.room_id
      and r.status = 'confirmed'
      and r.id <> requested.id
      and daterange(
        r.start_date,
        case when r.mode = 'day' then r.end_date + 1 else r.end_date end,
        '[)'
      ) && daterange(requested.start_date, range_end, '[)')
  ) then
    raise exception 'The selected dates conflict with another confirmed reservation';
  end if;

  update public.reservations
  set status = 'confirmed', confirmed_at = now(), cancelled_at = null
  where id = requested.id;
end;
$$;

create or replace function public.create_date_block(
  block_room_id uuid,
  block_start_date date,
  block_end_date date,
  block_mode text,
  block_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an administrator can create date blocks';
  end if;
  if block_start_date < (now() at time zone 'America/La_Paz')::date
     or block_end_date <= block_start_date then
    raise exception 'Choose a valid date range';
  end if;

  perform 1 from public.rooms where id = block_room_id for update;
  if not found then
    raise exception 'Environment not found';
  end if;

  if exists (
    select 1 from public.reservations r
    where r.room_id = block_room_id
      and r.status = 'confirmed'
      and daterange(
        r.start_date,
        case when r.mode = 'day' then r.end_date + 1 else r.end_date end,
        '[)'
      ) && daterange(block_start_date, block_end_date, '[)')
  ) then
    raise exception 'The selected dates overlap a confirmed reservation';
  end if;

  insert into public.date_blocks (room_id, start_date, end_date, mode, reason)
  values (block_room_id, block_start_date, block_end_date, block_mode, block_reason);
end;
$$;

create or replace function public.delete_date_block(block_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an administrator can remove date blocks';
  end if;
  delete from public.date_blocks where id = block_id;
  if not found then
    raise exception 'Date block not found';
  end if;
end;
$$;

create or replace view public.public_availability
with (security_barrier = true)
as
  select
    room_id,
    start_date,
    case when mode = 'day' then end_date + 1 else end_date end as end_date,
    mode,
    'reservation'::text as source
  from public.reservations
  where status = 'confirmed'
  union all
  select room_id, start_date, end_date, mode, 'block'::text as source
  from public.date_blocks;

alter table public.admin_users enable row level security;
alter table public.rooms enable row level security;
alter table public.room_photos enable row level security;
alter table public.reservations enable row level security;
alter table public.date_blocks enable row level security;
alter table public.business_settings enable row level security;
alter table public.availability_events enable row level security;

create policy "Admins can view admin accounts"
on public.admin_users for select to authenticated
using (id = (select auth.uid()) or public.is_admin());

create policy "Public can read active rooms"
on public.rooms for select
using (active or public.is_admin());
create policy "Admins manage rooms"
on public.rooms for all to authenticated
using (public.is_admin()) with check (public.is_admin());

create policy "Public can read photos for active rooms"
on public.room_photos for select
using (
  public.is_admin()
  or exists (select 1 from public.rooms r where r.id = room_id and r.active)
);
create policy "Admins manage room photos"
on public.room_photos for all to authenticated
using (public.is_admin()) with check (public.is_admin());

create policy "Public can submit pending reservations"
on public.reservations for insert to anon, authenticated
with check (status = 'pending');
create policy "Admins can view reservations"
on public.reservations for select to authenticated
using (public.is_admin());
create policy "Admins can update reservations"
on public.reservations for update to authenticated
using (public.is_admin()) with check (public.is_admin());

create policy "Admins manage date blocks"
on public.date_blocks for all to authenticated
using (public.is_admin()) with check (public.is_admin());

create policy "Public can read business settings"
on public.business_settings for select
using (true);
create policy "Admins update business settings"
on public.business_settings for update to authenticated
using (public.is_admin()) with check (public.is_admin());

create policy "Public can receive availability changes"
on public.availability_events for select
using (true);

grant select on public.public_availability to anon, authenticated;
grant select on public.rooms, public.room_photos, public.business_settings to anon, authenticated;
grant select, insert on public.reservations to anon, authenticated;
grant select on public.availability_events to anon, authenticated;
grant select on public.admin_users to authenticated;
grant insert, update, delete on public.rooms, public.room_photos to authenticated;
grant select, delete on public.date_blocks to authenticated;
grant update on public.reservations, public.business_settings to authenticated;
revoke all on function public.confirm_reservation(uuid) from public, anon;
grant execute on function public.confirm_reservation(uuid) to authenticated;
grant execute on function public.create_date_block(uuid, date, date, text, text) to authenticated;
grant execute on function public.delete_date_block(uuid) to authenticated;
revoke all on function public.create_date_block(uuid, date, date, text, text) from public, anon;
revoke all on function public.delete_date_block(uuid) from public, anon;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

create policy "Public can view room photos"
on storage.objects for select to anon, authenticated
using (bucket_id = 'room-photos');
create policy "Admins can upload room photos"
on storage.objects for insert to authenticated
with check (bucket_id = 'room-photos' and public.is_admin());
create policy "Admins can update room photos"
on storage.objects for update to authenticated
using (bucket_id = 'room-photos' and public.is_admin())
with check (bucket_id = 'room-photos' and public.is_admin());
create policy "Admins can delete room photos"
on storage.objects for delete to authenticated
using (bucket_id = 'room-photos' and public.is_admin());

insert into storage.buckets (id, name, public)
values ('room-photos', 'room-photos', true)
on conflict (id) do nothing;

alter publication supabase_realtime add table public.availability_events;

insert into public.rooms (
  slug, name, description, capacity_min, capacity_max,
  day_capacity_min, day_capacity_max, modes, amenities, pricing
)
values
  ('garzonier', 'Garzonier', 'Un espacio acogedor para descansar con comodidad.', 1, 3, null, null, array['stay'], array[]::text[], '{"stay_per_person":{}}'),
  ('monoambiente', 'Monoambiente', 'Un ambiente práctico y privado para tu estadía.', 1, 3, null, null, array['stay'], array[]::text[], '{"stay_per_person":{}}'),
  ('departamento', 'Departamento', 'Un departamento amplio para disfrutar como en casa.', 1, 3, null, null, array['stay'], array[]::text[], '{"stay_per_person":{}}'),
  ('casa', 'Casa', 'Una casa espaciosa para compartir momentos especiales.', 3, 25, 3, 25, array['stay', 'day'], array[]::text[], '{"stay_per_person":{},"day_rate_type":"flat"}'),
  ('quincho', 'Quincho', 'Un espacio social ideal para reuniones y celebraciones.', 3, 25, 3, 25, array['day'], array[]::text[], '{"day_rate_type":"person"}'),
  ('piscina', 'Piscina', 'Disfruta un día recreativo en un ambiente al aire libre.', 3, 25, 3, 25, array['day'], array[]::text[], '{"day_rate_type":"person"}')
on conflict (slug) do nothing;
