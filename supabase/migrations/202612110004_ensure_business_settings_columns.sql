-- Compatibilidad para instalaciones que ejecutaron el esquema inicial antes
-- de agregar las opciones editables de configuración y mensajes.
alter table public.business_settings
  add column if not exists request_message_note text not null default '',
  add column if not exists request_message_template text not null default '',
  add column if not exists day_start_time time not null default '08:00',
  add column if not exists day_end_time time not null default '22:00',
  add column if not exists day_base_hours integer not null default 4,
  add column if not exists day_base_price numeric(10,2) not null default 500,
  add column if not exists day_extra_hour_price numeric(10,2) not null default 50,
  add column if not exists cleaning_fee numeric(10,2) not null default 150,
  add column if not exists guarantee_amount numeric(10,2) not null default 500,
  add column if not exists advance_percentage numeric(5,2) not null default 50,
  add column if not exists advance_min_hours integer not null default 24,
  add column if not exists advance_non_refundable boolean not null default true;
