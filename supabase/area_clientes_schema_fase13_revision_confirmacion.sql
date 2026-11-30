-- Área de Clientes — Fase 13 (Bloque 1 de la hoja de ruta): estados
-- "En revisión"/"Confirmado"/"Rechazada", fecha estimada de entrega,
-- histórico de cambios de estado y registro de actividad general.
-- Continuación de los SQL anteriores — pégalo también entero en el
-- SQL Editor. Idempotente.

-- ── 1. Nuevos estados del pedido ─────────────────────────────────────
-- Secuencia completa ahora: borrador → recibida → en_revision →
-- confirmada → en_preparacion → lista_para_enviar → en_reparto →
-- entregada, con "rechazada" como rama lateral únicamente alcanzable
-- desde "en_revision" (y reactivable de vuelta a "en_revision").
--   en_revision  comercial/oficina están revisando el pedido recién
--                recibido (antes se pasaba directo a en_preparacion).
--   confirmada   el pedido ya está aceptado — listo para que almacén
--                lo prepare.
--   rechazada    el pedido no se acepta — el cliente lo ve y puede
--                hablar con su comercial; no sigue ningún otro flujo.
alter table public.propuestas_pedido
  drop constraint if exists propuestas_pedido_estado_check;
alter table public.propuestas_pedido
  add constraint propuestas_pedido_estado_check
  check (estado in (
    'borrador', 'recibida', 'en_revision', 'confirmada', 'rechazada',
    'en_preparacion', 'lista_para_enviar', 'en_reparto', 'entregada'
  ));

-- comercial/oficina ahora llevan el tramo inicial en tres pasos en vez
-- de uno (recibida → en_revision → confirmada → en_preparacion), con
-- la opción de rechazar desde "en_revision" o reactivar una
-- "rechazada" de vuelta a revisión. administrador sigue sin límites
-- (primera condición del "or").
create or replace function public.transicion_pedido_permitida_(rol public.rol_area_clientes, estado_actual text, estado_nuevo text)
returns boolean
language sql
immutable
as $$
  select
    estado_actual = estado_nuevo
    or (rol = 'administrador') -- administrador: sin limitaciones, cualquier transición
    or (rol = 'cliente' and estado_actual = 'borrador' and estado_nuevo = 'recibida')
    or (rol in ('comercial', 'oficina') and estado_actual = 'recibida' and estado_nuevo = 'en_revision')
    or (rol in ('comercial', 'oficina') and estado_actual = 'en_revision' and estado_nuevo = 'confirmada')
    or (rol in ('comercial', 'oficina') and estado_actual = 'en_revision' and estado_nuevo = 'rechazada')
    or (rol in ('comercial', 'oficina') and estado_actual = 'rechazada' and estado_nuevo = 'en_revision')
    or (rol in ('comercial', 'oficina') and estado_actual = 'confirmada' and estado_nuevo = 'en_preparacion')
    or (rol = 'almacen' and estado_actual = 'en_preparacion' and estado_nuevo = 'lista_para_enviar')
    or (rol = 'oficina' and estado_actual = 'lista_para_enviar' and estado_nuevo = 'en_reparto')
    or (rol = 'oficina' and estado_actual = 'en_reparto' and estado_nuevo = 'entregada')
$$;

-- ── 2. Fecha estimada de entrega ─────────────────────────────────────
alter table public.propuestas_pedido
  add column if not exists fecha_estimada_entrega date;

comment on column public.propuestas_pedido.fecha_estimada_entrega is
  'Fecha orientativa en que se espera entregar el pedido — informativa, la fija oficina/administrador y la ve también el cliente en "Mis pedidos".';

-- ── 3. Histórico de cambios de estado ────────────────────────────────
-- Una fila por cada transición real de estado (nunca por un guardado
-- que no cambia el estado) — para poder ver la línea de tiempo
-- completa de un pedido en su detalle de gestión.
create table if not exists public.pedido_historial_estados (
  id             uuid primary key default gen_random_uuid(),
  propuesta_id   uuid not null references public.propuestas_pedido(id) on delete cascade,
  estado_anterior text,
  estado_nuevo    text not null,
  cambiado_por    uuid references public.profiles(id),
  cambiado_en     timestamptz not null default now()
);

comment on table public.pedido_historial_estados is
  'Línea de tiempo de los cambios de estado de un pedido — una fila por transición, alimentada automáticamente por un trigger (nunca se inserta a mano).';

create index if not exists pedido_historial_estados_propuesta_idx on public.pedido_historial_estados (propuesta_id, cambiado_en);

alter table public.pedido_historial_estados enable row level security;

-- Mismo criterio de visibilidad que el propio pedido: si la RLS de
-- "propuestas_pedido" ya le deja ver esa fila a quien pregunta (la
-- subconsulta aplica TAMBIÉN la RLS de esa tabla, no la saltea), puede
-- ver su histórico. Así no hay que duplicar aquí las reglas de cada
-- rol.
drop policy if exists "ver historial de un pedido visible" on public.pedido_historial_estados;
create policy "ver historial de un pedido visible"
  on public.pedido_historial_estados
  for select
  to authenticated
  using (
    exists (select 1 from public.propuestas_pedido pp where pp.id = pedido_historial_estados.propuesta_id)
  );

create or replace function public.registrar_historial_estado_pedido_()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.estado is distinct from old.estado then
    insert into public.pedido_historial_estados (propuesta_id, estado_anterior, estado_nuevo, cambiado_por)
    values (new.id, old.estado, new.estado, new.actualizado_por);
  end if;
  return new;
end;
$$;

drop trigger if exists propuestas_pedido_registrar_historial on public.propuestas_pedido;
create trigger propuestas_pedido_registrar_historial
  after update on public.propuestas_pedido
  for each row execute function public.registrar_historial_estado_pedido_();

-- ── 4. Registro de actividad general ─────────────────────────────────
-- Log de gestión interna (nunca lo ve el cliente): cambios de estado
-- de un pedido, ediciones del bloque de seguimiento (albarán/factura/
-- bultos/transportista/fecha estimada), reasignación de comercial y
-- activar/desactivar un cliente o un usuario. "detalle" guarda el
-- antes/después mínimo de cada cambio, en JSON, para no tener que
-- fijar de antemano un texto para cada tipo.
create table if not exists public.registro_actividad (
  id            uuid primary key default gen_random_uuid(),
  tipo          text not null check (tipo in (
    'pedido_estado', 'pedido_seguimiento', 'cliente_comercial', 'cliente_activo', 'usuario_activo'
  )),
  propuesta_id  uuid references public.propuestas_pedido(id) on delete cascade,
  cliente_id    uuid references public.clientes(id) on delete cascade,
  usuario_id    uuid references public.profiles(id) on delete cascade,
  actor_id      uuid references public.profiles(id),
  detalle       jsonb,
  creado_en     timestamptz not null default now()
);

comment on table public.registro_actividad is
  'Registro de actividad de gestión (nunca visible al cliente): quién cambió qué y cuándo — pedidos, clientes y usuarios. Alimentado solo por triggers, nunca a mano.';

create index if not exists registro_actividad_creado_idx on public.registro_actividad (creado_en desc);
create index if not exists registro_actividad_cliente_idx on public.registro_actividad (cliente_id);

alter table public.registro_actividad enable row level security;

-- Solo gestión interna, nunca el cliente. administrador/oficina/
-- almacén ven todo; comercial solo lo de sus propios clientes (mismo
-- criterio que el resto de tablas de gestión).
drop policy if exists "gestión ve el registro de actividad" on public.registro_actividad;
create policy "gestión ve el registro de actividad"
  on public.registro_actividad
  for select
  to authenticated
  using (
    public.rol_actual_() in ('administrador', 'oficina', 'almacen')
    or (
      public.rol_actual_() = 'comercial'
      and (
        cliente_id in (select id from public.clientes where comercial_id = auth.uid())
        or usuario_id = auth.uid()
      )
    )
  );

-- 4a) Pedidos: estado y seguimiento.
create or replace function public.registrar_actividad_pedido_()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.estado is distinct from old.estado then
    insert into public.registro_actividad (tipo, propuesta_id, cliente_id, actor_id, detalle)
    values ('pedido_estado', new.id, new.cliente_id, new.actualizado_por, jsonb_build_object('de', old.estado, 'a', new.estado));
  elsif (
    new.transportista is distinct from old.transportista
    or new.numero_seguimiento is distinct from old.numero_seguimiento
    or new.albaran is distinct from old.albaran
    or new.factura is distinct from old.factura
    or new.bultos is distinct from old.bultos
    or new.fecha_estimada_entrega is distinct from old.fecha_estimada_entrega
  ) then
    insert into public.registro_actividad (tipo, propuesta_id, cliente_id, actor_id, detalle)
    values ('pedido_seguimiento', new.id, new.cliente_id, new.actualizado_por, jsonb_strip_nulls(jsonb_build_object(
      'transportista', case when new.transportista is distinct from old.transportista then new.transportista end,
      'numero_seguimiento', case when new.numero_seguimiento is distinct from old.numero_seguimiento then new.numero_seguimiento end,
      'albaran', case when new.albaran is distinct from old.albaran then new.albaran end,
      'factura', case when new.factura is distinct from old.factura then new.factura end,
      'bultos', case when new.bultos is distinct from old.bultos then new.bultos end,
      'fecha_estimada_entrega', case when new.fecha_estimada_entrega is distinct from old.fecha_estimada_entrega then new.fecha_estimada_entrega end
    )));
  end if;
  return new;
end;
$$;

drop trigger if exists propuestas_pedido_registrar_actividad on public.propuestas_pedido;
create trigger propuestas_pedido_registrar_actividad
  after update on public.propuestas_pedido
  for each row execute function public.registrar_actividad_pedido_();

-- 4b) Clientes: activar/desactivar — se hace siempre con la sesión
-- propia de quien gestiona (clientes.html), así que auth.uid() es
-- fiable aquí. La reasignación de comercial, en cambio, la hace la
-- Edge Function "editar-cliente" con la service role (hace falta para
-- poder tocar también profiles.nombre/apellidos) — ahí auth.uid()
-- sería siempre null, así que ESA la registra la propia Edge Function
-- (que sí conoce quién llama) en vez de este trigger.
create or replace function public.registrar_actividad_cliente_()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.activo is distinct from old.activo then
    insert into public.registro_actividad (tipo, cliente_id, actor_id, detalle)
    values ('cliente_activo', new.id, auth.uid(), jsonb_build_object('activo', new.activo));
  end if;
  return new;
end;
$$;

drop trigger if exists clientes_registrar_actividad on public.clientes;
create trigger clientes_registrar_actividad
  after update on public.clientes
  for each row execute function public.registrar_actividad_cliente_();

-- 4c) Usuarios: bloquear/activar cualquier perfil (gestión o cliente).
create or replace function public.registrar_actividad_usuario_()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.activo is distinct from old.activo then
    insert into public.registro_actividad (tipo, usuario_id, actor_id, detalle)
    values ('usuario_activo', new.id, auth.uid(), jsonb_build_object('activo', new.activo));
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_registrar_actividad on public.profiles;
create trigger profiles_registrar_actividad
  after update on public.profiles
  for each row execute function public.registrar_actividad_usuario_();
