-- Reglas editables para el uso de la casa y los quinchos.
alter table public.business_settings
  add column if not exists day_start_time time not null default '08:00',
  add column if not exists day_end_time time not null default '22:00',
  add column if not exists day_base_hours integer not null default 4,
  add column if not exists day_base_price numeric(10,2) not null default 500,
  add column if not exists day_extra_hour_price numeric(10,2) not null default 50,
  add column if not exists cleaning_fee numeric(10,2) not null default 150,
  add column if not exists guarantee_amount numeric(10,2) not null default 500,
  add column if not exists advance_percentage numeric(5,2) not null default 50,
  add column if not exists advance_min_hours integer not null default 24,
  add column if not exists advance_non_refundable boolean not null default true,
  add column if not exists request_message_note text not null default '',
  add column if not exists request_message_template text not null default '';

update public.rooms
set capacity_min = 3,
    capacity_max = 25,
    day_capacity_min = 3,
    day_capacity_max = 25
where slug in ('casa', 'quincho', 'piscina');

alter table public.rooms
  add column if not exists rules text not null default '';

update public.rooms
set rules = case
  when slug in ('quincho', 'piscina') then 'Horario disponible: de 08:00 a 22:00. Se alquila por horas: 4 horas por Bs 500; desde la quinta hora se suman Bs 50 por cada hora adicional. Limpieza opcional: Bs 150, sin cobro si el ambiente se entrega en las mismas condiciones. Garantía: Bs 500, devuelta al finalizar si la casa se entrega en buenas condiciones. La hora finaliza a las 22:00 por ser zona residencial. La reserva se confirma con el pago del 50% del monto total con al menos 24 horas de anticipación. El anticipo no es reembolsable.'
  when slug = 'casa' then 'Capacidad permitida: de 3 a 25 personas.'
  else rules
end
where slug in ('casa', 'quincho', 'piscina');
