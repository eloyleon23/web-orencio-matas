-- Fase 19 — Edición de líneas también en "en_revision", e historial
-- de cambios sobre los productos de un pedido (a petición de Eloy,
-- 1/12/2026, tras una ronda de pruebas reales creando pedidos).
--
-- 1) "puede_gestionar_lineas_()" (fase5e, redefinida en fase6b/6c) solo
--    dejaba sustituir/quitar/añadir líneas con el pedido en
--    ('recibida', 'en_preparacion'). "recibida" ya no debería ser
--    editable (nadie lo ha revisado todavía); "en_revision" SÍ debería
--    serlo (es justo donde se detectan los problemas de stock) y no lo
--    era — de ahí el error "new row violates row-level security
--    policy" al intentar añadir un producto con el pedido en
--    "en_revision" (sustituir/quitar fallaban igual, solo que nadie lo
--    había probado todavía en ese estado).
--
-- 2) Las dos políticas de RECTIFICAR cantidad (fase5, solo almacen/
--    administrador) tenían el mismo problema: solo "en_preparacion".
--    Ahora también "en_revision" — mismos permisos en los dos
--    estados, aunque en la práctica cada uno sirva para un propósito
--    distinto (revisar vs. preparar el envío).
--
-- 3) Tabla nueva "pedido_historial_lineas": sustituir/quitar/añadir un
--    producto o rectificar una cantidad no dejaba ningún rastro fuera
--    de la propia línea (y rectificar cantidad sí, pero solo "el
--    último valor", sin histórico). Se inserta a mano desde la app de
--    gestión (pedidos.html) — a diferencia de "pedido_historial_estados"
--    no hay un trigger genérico posible, porque la descripción de qué
--    cambió la arma el propio código al conocer el antes/después.

create or replace function public.puede_gestionar_lineas_(id_propuesta uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.propuestas_pedido pp
    left join public.clientes c on c.id = pp.cliente_id
    where pp.id = id_propuesta
      and pp.estado in ('en_revision', 'en_preparacion')
      and (
        public.rol_actual_() = 'administrador'
        or public.rol_actual_() = 'oficina'
        or public.rol_actual_() = 'almacen'
        or (public.rol_actual_() = 'comercial' and c.comercial_id = auth.uid())
      )
  );
$$;

create or replace function public.puede_rectificar_lineas_(id_propuesta uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.propuestas_pedido pp
    where pp.id = id_propuesta
      and pp.estado in ('en_revision', 'en_preparacion')
  );
$$;

drop policy if exists "almacen rectifica lineas en preparacion" on public.propuesta_pedido_lineas;
create policy "almacen rectifica lineas en preparacion"
  on public.propuesta_pedido_lineas
  for update
  to authenticated
  using (
    public.rol_actual_() = 'almacen'
    and public.puede_rectificar_lineas_(propuesta_id)
  )
  with check (
    public.rol_actual_() = 'almacen'
    and public.puede_rectificar_lineas_(propuesta_id)
  );

drop policy if exists "administrador rectifica lineas en preparacion" on public.propuesta_pedido_lineas;
create policy "administrador rectifica lineas en preparacion"
  on public.propuesta_pedido_lineas
  for update
  to authenticated
  using (
    public.rol_actual_() = 'administrador'
    and public.puede_rectificar_lineas_(propuesta_id)
  )
  with check (
    public.rol_actual_() = 'administrador'
    and public.puede_rectificar_lineas_(propuesta_id)
  );

-- ── Histórico de cambios sobre las líneas de un pedido ───────────────
create table if not exists public.pedido_historial_lineas (
  id            uuid primary key default gen_random_uuid(),
  propuesta_id  uuid not null references public.propuestas_pedido(id) on delete cascade,
  tipo_cambio   text not null check (tipo_cambio in ('sustituido', 'quitado', 'anadido', 'rectificado')),
  descripcion   text not null,
  motivo_codigo text,
  motivo_texto  text,
  estado_pedido text not null,
  cambiado_por  uuid references public.profiles(id),
  cambiado_en   timestamptz not null default now()
);

comment on table public.pedido_historial_lineas is
  'Histórico de cambios sobre las líneas de un pedido (sustituir/quitar/añadir producto, rectificar cantidad) — se inserta a mano desde la app de gestión, nunca por trigger (la descripción la arma el propio código al conocer el antes/después). "estado_pedido" es una foto del estado del pedido en el momento del cambio.';

create index if not exists pedido_historial_lineas_propuesta_idx on public.pedido_historial_lineas (propuesta_id, cambiado_en);

alter table public.pedido_historial_lineas enable row level security;

drop policy if exists "ver historial de lineas de un pedido visible" on public.pedido_historial_lineas;
create policy "ver historial de lineas de un pedido visible"
  on public.pedido_historial_lineas
  for select
  to authenticated
  using (
    exists (select 1 from public.propuestas_pedido pp where pp.id = pedido_historial_lineas.propuesta_id)
  );

drop policy if exists "gestion registra historial de lineas" on public.pedido_historial_lineas;
create policy "gestion registra historial de lineas"
  on public.pedido_historial_lineas
  for insert
  to authenticated
  with check (
    cambiado_por = auth.uid()
    and public.puede_gestionar_lineas_(propuesta_id)
  );
