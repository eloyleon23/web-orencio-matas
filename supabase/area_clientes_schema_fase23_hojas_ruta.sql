-- Área de Clientes — Fase 23: hojas de ruta del reparto. Continuación
-- de los SQL anteriores — pégalo también entero en el SQL Editor.
-- Idempotente.
--
-- Versión digital de la "hoja de ruta" en papel que se usa hoy en el
-- almacén (un listado de entregas del día, en el orden que le
-- conviene al repartidor) — se crea y edita desde el calendario del
-- panel de gestión (gestion/calendario.html). Cada línea puede venir
-- de un pedido ya gestionado (pedido_id) o ser una entrada suelta que
-- no pasa por el área de pedidos (pedido_id null) — en ambos casos
-- los mismos campos (cliente/población/bultos/etc.), copiados a mano
-- en vez de hechos "en vivo" contra el pedido, porque una hoja de
-- ruta es una foto fija del reparto de ese día: si el pedido cambia
-- después, la hoja ya impresa no debe cambiar sola.

create table if not exists public.hojas_ruta (
  id                uuid primary key default gen_random_uuid(),
  fecha             date not null,
  nombre            text,
  repartidor_nombre text,
  vehiculo          text,
  creado_por        uuid references public.profiles(id),
  creado_en         timestamptz not null default now(),
  actualizado_en    timestamptz not null default now()
);

comment on table public.hojas_ruta is
  'Hoja de ruta de un día de reparto (cabecera) — repartidor, vehículo y fecha. Las líneas de entrega van en hoja_ruta_lineas.';

create index if not exists hojas_ruta_fecha_idx on public.hojas_ruta (fecha);

create table if not exists public.hoja_ruta_lineas (
  id              uuid primary key default gen_random_uuid(),
  hoja_ruta_id    uuid not null references public.hojas_ruta(id) on delete cascade,
  orden           integer not null default 0,
  -- Pedido gestionado del que viene esta línea — null si es una
  -- entrada suelta (no todo lo que se reparte pasa por el área de
  -- pedidos: recogidas, clientes sin cuenta, etc.). "on delete set
  -- null" para que borrar el pedido nunca borre el histórico de la
  -- hoja de ruta ya impresa/repartida.
  pedido_id       uuid references public.propuestas_pedido(id) on delete set null,
  bultos          integer,
  cliente_nombre  text not null,
  poblacion       text,
  numero_fra_alb  text,
  cobro           text,
  recogida        text,
  creado_en       timestamptz not null default now()
);

comment on table public.hoja_ruta_lineas is
  'Líneas de una hoja de ruta (una por entrega/recogida), en el orden en que el repartidor debe hacerlas — "orden" es el único criterio de ordenación, se reasigna al arrastrar/reordenar en la modal.';

create index if not exists hoja_ruta_lineas_hoja_idx on public.hoja_ruta_lineas (hoja_ruta_id, orden);
create index if not exists hoja_ruta_lineas_pedido_idx on public.hoja_ruta_lineas (pedido_id);

alter table public.hojas_ruta enable row level security;
alter table public.hoja_ruta_lineas enable row level security;

-- Herramienta operativa de almacén/reparto — igual que el registro de
-- actividad o el histórico de estados, nunca la ve el cliente. A
-- diferencia de "registro_actividad" (donde comercial solo ve lo
-- suyo), aquí comercial ve y gestiona TODAS las hojas de ruta: el
-- reparto es compartido por toda la operación del almacén, no por
-- cliente/comercial.
drop policy if exists "gestión administra las hojas de ruta" on public.hojas_ruta;
create policy "gestión administra las hojas de ruta"
  on public.hojas_ruta
  for all
  to authenticated
  using (public.rol_actual_() in ('administrador', 'oficina', 'almacen', 'comercial'))
  with check (public.rol_actual_() in ('administrador', 'oficina', 'almacen', 'comercial'));

drop policy if exists "gestión administra las líneas de hoja de ruta" on public.hoja_ruta_lineas;
create policy "gestión administra las líneas de hoja de ruta"
  on public.hoja_ruta_lineas
  for all
  to authenticated
  using (public.rol_actual_() in ('administrador', 'oficina', 'almacen', 'comercial'))
  with check (public.rol_actual_() in ('administrador', 'oficina', 'almacen', 'comercial'));

create or replace function public.actualizar_marca_tiempo_hoja_ruta_()
returns trigger
language plpgsql
as $$
begin
  new.actualizado_en = now();
  return new;
end;
$$;

drop trigger if exists hojas_ruta_marca_tiempo on public.hojas_ruta;
create trigger hojas_ruta_marca_tiempo
  before update on public.hojas_ruta
  for each row execute function public.actualizar_marca_tiempo_hoja_ruta_();
