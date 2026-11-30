-- Área de Clientes — Fase 8: notificaciones del panel de gestión.
-- Continuación de los SQL anteriores — pégalo también entero en el SQL
-- Editor. Idempotente.
--
-- Cada cambio de estado de un pedido genera UNA notificación
-- ("notificaciones") y, a partir de ella, UNA fila por cada usuario
-- interno que debe verla ("notificaciones_destinatarios") — así cada
-- usuario marca "vista" la suya sin afectar a los demás, aunque todos
-- vean el mismo aviso. Quien hizo el cambio nunca se notifica a sí
-- mismo (ya lo sabe, lo acaba de hacer).
--
-- Por ahora solo hay un tipo de notificación ("pedido_estado"); la
-- columna "tipo" deja sitio para añadir otros más adelante (p. ej. el
-- chat de la Fase 9) sin tener que crear otra tabla.

create table if not exists public.notificaciones (
  id              uuid primary key default gen_random_uuid(),
  tipo            text not null default 'pedido_estado',
  pedido_id       uuid references public.propuestas_pedido(id) on delete cascade,
  cliente_id      uuid references public.clientes(id) on delete cascade,
  estado_anterior text,
  estado_nuevo    text,
  actor_id        uuid references public.profiles(id) on delete set null,
  creado_en       timestamptz not null default now()
);

alter table public.notificaciones
  drop constraint if exists notificaciones_tipo_check;
alter table public.notificaciones
  add constraint notificaciones_tipo_check
  check (tipo in ('pedido_estado'));

comment on table public.notificaciones is
  'Un aviso (p. ej. "este pedido cambió de estado") — el contenido es compartido, quién lo ha visto vive en notificaciones_destinatarios.';

create index if not exists notificaciones_pedido_idx on public.notificaciones (pedido_id);
create index if not exists notificaciones_cliente_idx on public.notificaciones (cliente_id);

create table if not exists public.notificaciones_destinatarios (
  id              uuid primary key default gen_random_uuid(),
  notificacion_id uuid not null references public.notificaciones(id) on delete cascade,
  destinatario_id uuid not null references public.profiles(id) on delete cascade,
  leido_en        timestamptz,
  unique (notificacion_id, destinatario_id)
);

comment on table public.notificaciones_destinatarios is
  'Reparto de cada notificación a cada usuario que debe verla, con su propio estado de leído (leido_en null = sin leer).';

create index if not exists notificaciones_destinatarios_destinatario_idx
  on public.notificaciones_destinatarios (destinatario_id, leido_en);

alter table public.notificaciones enable row level security;
alter table public.notificaciones_destinatarios enable row level security;

-- Solo se puede ver el CONTENIDO de una notificación si eres uno de
-- sus destinatarios (nunca se inserta/actualiza/borra a mano desde el
-- cliente — eso lo hace el trigger de abajo, "security definer").
drop policy if exists "destinatario ve el contenido de sus notificaciones" on public.notificaciones;
create policy "destinatario ve el contenido de sus notificaciones"
  on public.notificaciones
  for select
  to authenticated
  using (
    exists (
      select 1 from public.notificaciones_destinatarios nd
      where nd.notificacion_id = notificaciones.id and nd.destinatario_id = auth.uid()
    )
  );

drop policy if exists "destinatario ve y marca sus propios repartos" on public.notificaciones_destinatarios;
create policy "destinatario ve y marca sus propios repartos"
  on public.notificaciones_destinatarios
  for select
  to authenticated
  using (destinatario_id = auth.uid());

-- Solo se puede tocar (marcar como leída/no leída) la fila propia, y
-- nunca cambiar de qué notificación o destinatario es.
drop policy if exists "destinatario marca su propio reparto como leido" on public.notificaciones_destinatarios;
create policy "destinatario marca su propio reparto como leido"
  on public.notificaciones_destinatarios
  for update
  to authenticated
  using (destinatario_id = auth.uid())
  with check (destinatario_id = auth.uid());

-- Genera la notificación y la reparte a quien tiene que verla, menos a
-- quien acaba de hacer el cambio (ya lo sabe, lo acaba de hacer):
-- almacén/oficina/administrador siempre (ven todos los pedidos
-- activos), y el comercial SOLO si el pedido es de uno de sus propios
-- clientes — así no le llegan avisos de clientes que ni siquiera puede
-- abrir. "security definer" porque quien dispara esto es quien cambió
-- el estado del pedido, no tiene ni debe tener permiso de INSERT
-- directo sobre estas dos tablas.
create or replace function public.generar_notificacion_cambio_estado_()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_notificacion_id uuid;
begin
  if new.estado is distinct from old.estado then
    insert into public.notificaciones (tipo, pedido_id, cliente_id, estado_anterior, estado_nuevo, actor_id)
    values ('pedido_estado', new.id, new.cliente_id, old.estado, new.estado, new.actualizado_por)
    returning id into v_notificacion_id;

    insert into public.notificaciones_destinatarios (notificacion_id, destinatario_id)
    select v_notificacion_id, p.id
    from public.profiles p
    where p.activo
      and (new.actualizado_por is null or p.id <> new.actualizado_por)
      and (
        p.rol in ('almacen', 'oficina', 'administrador')
        or (p.rol = 'comercial' and exists (
          select 1 from public.clientes c where c.id = new.cliente_id and c.comercial_id = p.id
        ))
      );
  end if;
  return new;
end;
$$;

drop trigger if exists propuestas_pedido_generar_notificacion on public.propuestas_pedido;
create trigger propuestas_pedido_generar_notificacion
  after update on public.propuestas_pedido
  for each row execute function public.generar_notificacion_cambio_estado_();
