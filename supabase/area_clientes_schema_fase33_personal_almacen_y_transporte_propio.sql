-- Área de Clientes — Fase 33 (petición de Eloy, 4/12/2026):
--   1. El transporte por defecto de un cliente pasa a ser "propio" (la
--      Fase 32 lo dejó en "agencia" por defecto; como se acaba de
--      desplegar y todavía nadie ha tocado este campo a propósito, se
--      actualiza también a las filas ya existentes).
--   2. Maestro de personal de almacén: nombre + número de relación con
--      Sage, con baja lógica — se gestiona desde Configuración (solo
--      administrador) y sirve para elegir "quién edita" un pedido
--      (Fase 34, siguiente).
-- Continuación de los SQL anteriores (incluida la Fase 32, que hay que
-- haber ejecutado ya) — pégalo también entero en el SQL Editor.
-- Idempotente.

-- ── 1. Transporte por defecto: propio ────────────────────────────────
alter table public.clientes alter column transporte_tipo set default 'propio';

update public.clientes set transporte_tipo = 'propio'
  where transporte_tipo = 'agencia';

-- ── 2. Maestro de personal de almacén ────────────────────────────────
create table if not exists public.personal_almacen (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  numero_sage text not null,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  creado_por uuid references public.profiles(id)
);

comment on table public.personal_almacen is
  'Personas que trabajan en la gestión de pedidos (no tienen por qué tener usuario de acceso propio) — nombre + número que las relaciona con Sage. Baja lógica con "activo"; nunca se borra de verdad. Se gestiona desde Configuración (solo administrador) y se usa para elegir "quién edita" un pedido (Fase 34).';
comment on column public.personal_almacen.numero_sage is
  'El mismo número que tiene esa persona en Sage, para poder relacionar — no es un identificador interno nuestro.';

alter table public.personal_almacen enable row level security;

-- Cualquier rol de gestión necesita LEER esta lista (para el selector
-- de "quién edita" al abrir un pedido) — solo administrador la
-- mantiene (alta, edición, baja lógica), igual que el resto de
-- Configuración.
drop policy if exists "gestion lee el personal de almacen" on public.personal_almacen;
create policy "gestion lee el personal de almacen"
  on public.personal_almacen
  for select
  to authenticated
  using (public.rol_actual_() in ('comercial', 'almacen', 'oficina', 'administrador'));

drop policy if exists "administrador gestiona el personal de almacen" on public.personal_almacen;
create policy "administrador gestiona el personal de almacen"
  on public.personal_almacen
  for all
  to authenticated
  using (public.rol_actual_() = 'administrador')
  with check (public.rol_actual_() = 'administrador');
