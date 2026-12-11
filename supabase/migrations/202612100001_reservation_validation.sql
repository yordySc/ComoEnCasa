-- Validaciones adicionales para solicitudes públicas.
-- Ejecutar después de 202612090001_initial_schema.sql.

create or replace function public.validate_reservation_capacity_limits()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_room public.rooms%rowtype;
  minimum_people integer;
  maximum_people integer;
begin
  select * into selected_room
  from public.rooms
  where id = new.room_id and active;

  if not found then
    raise exception 'El ambiente seleccionado no está disponible';
  end if;

  minimum_people := case
    when new.mode = 'day' then coalesce(selected_room.day_capacity_min, selected_room.capacity_min)
    else selected_room.capacity_min
  end;
  maximum_people := case
    when new.mode = 'day' then coalesce(selected_room.day_capacity_max, selected_room.capacity_max)
    else selected_room.capacity_max
  end;

  if new.people_count < minimum_people or new.people_count > maximum_people then
    raise exception 'La cantidad de personas debe estar entre % y %', minimum_people, maximum_people;
  end if;

  if new.entry_time is not null and (new.entry_time < '08:00' or new.entry_time > '22:00') then
    raise exception 'El horario de llegada debe estar entre las 08:00 y las 22:00';
  end if;

  return new;
end;
$$;

create trigger validate_reservation_capacity_limits_before_insert
before insert on public.reservations
for each row execute function public.validate_reservation_capacity_limits();

revoke all on function public.validate_reservation_capacity_limits() from public;
grant execute on function public.validate_reservation_capacity_limits() to anon, authenticated;


