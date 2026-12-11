-- Ubicacion individual para cada ambiente.
alter table public.rooms
add column if not exists location text not null default '';
