-- Área de Clientes — Fase 9 (iteración 1): chat básico cliente ↔
-- comercial. Continuación de los SQL anteriores — pégalo también
-- entero en el SQL Editor. Idempotente.
--
-- Solo texto por ahora (editar/eliminar/citar/emoticonos/imágenes/
-- audio quedan para iteraciones posteriores, a propósito — ver
-- docs/area-clientes/PLAN.md). Un único hilo por cliente: todos los
-- mensajes de todos los usuarios (el cliente y cualquier interno)
-- conviven en la misma conversación, visible para cualquiera que ya
-- pueda ver la ficha de ese cliente — exactamente el mismo criterio
-- que ya usa la tabla "clientes" por rol, centralizado aquí en una
-- única función para no duplicar esa lógica.

create or replace function public.puede_ver_cliente_(id_cliente uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select case public.rol_actual_()
    when 'cliente' then id_cliente = auth.uid()
    when 'comercial' then exists (select 1 from public.clientes where id = id_cliente and comercial_id = auth.uid())
    when 'almacen' then public.cliente_tiene_pedido_activo_(id_cliente)
    when 'oficina' then true
    when 'administrador' then true
    else false
  end;
$$;

comment on function public.puede_ver_cliente_(uuid) is
  'Mismo criterio de visibilidad que ya aplican las políticas de "clientes" por rol, centralizado para reutilizarlo en el chat (Fase 9) sin duplicar la lógica en cada política.';

create table if not exists public.chat_mensajes (
  id         uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  autor_id   uuid references public.profiles(id) on delete set null,
  autor_rol  public.rol_area_clientes not null,
  texto      text not null,
  creado_en  timestamptz not null default now()
);

alter table public.chat_mensajes
  drop constraint if exists chat_mensajes_texto_check;
alter table public.chat_mensajes
  add constraint chat_mensajes_texto_check
  check (length(trim(texto)) > 0 and length(texto) <= 4000);

comment on table public.chat_mensajes is
  'Chat del cliente — un único hilo por cliente, mensajes de texto del cliente o de cualquier usuario interno. "autor_rol" es una foto del rol al escribir (si luego cambia de rol, el mensaje histórico no cambia de autoría mostrada).';

create index if not exists chat_mensajes_cliente_idx on public.chat_mensajes (cliente_id, creado_en);

create table if not exists public.chat_lecturas (
  id         uuid primary key default gen_random_uuid(),
  mensaje_id uuid not null references public.chat_mensajes(id) on delete cascade,
  lector_id  uuid not null references public.profiles(id) on delete cascade,
  leido_en   timestamptz not null default now(),
  unique (mensaje_id, lector_id)
);

comment on table public.chat_lecturas is
  'Quién ha leído cada mensaje y cuándo — una fila por (mensaje, usuario). Se inserta sola al abrir el chat (nunca a mano desde el cliente de Supabase).';

create index if not exists chat_lecturas_mensaje_idx on public.chat_lecturas (mensaje_id);

alter table public.chat_mensajes enable row level security;
alter table public.chat_lecturas enable row level security;

drop policy if exists "ve el chat de un cliente que puede ver" on public.chat_mensajes;
create policy "ve el chat de un cliente que puede ver"
  on public.chat_mensajes
  for select
  to authenticated
  using (public.puede_ver_cliente_(cliente_id));

drop policy if exists "escribe en el chat de un cliente que puede ver" on public.chat_mensajes;
create policy "escribe en el chat de un cliente que puede ver"
  on public.chat_mensajes
  for insert
  to authenticated
  with check (public.puede_ver_cliente_(cliente_id) and autor_id = auth.uid() and autor_rol = public.rol_actual_());

drop policy if exists "ve las lecturas de mensajes que puede ver" on public.chat_lecturas;
create policy "ve las lecturas de mensajes que puede ver"
  on public.chat_lecturas
  for select
  to authenticated
  using (
    exists (
      select 1 from public.chat_mensajes m
      where m.id = chat_lecturas.mensaje_id and public.puede_ver_cliente_(m.cliente_id)
    )
  );

drop policy if exists "marca como leido lo que puede ver" on public.chat_lecturas;
create policy "marca como leido lo que puede ver"
  on public.chat_lecturas
  for insert
  to authenticated
  with check (
    lector_id = auth.uid()
    and exists (
      select 1 from public.chat_mensajes m
      where m.id = chat_lecturas.mensaje_id and public.puede_ver_cliente_(m.cliente_id)
    )
  );

-- ── Notificación al comercial ───────────────────────────────────────
-- Reutiliza la tabla de notificaciones ya creada en la Fase 8 — nuevo
-- "tipo" ('chat_mensaje'), pedido_id siempre null. Solo avisa al
-- comercial asignado al cliente (nunca a oficina/almacén/
-- administrador, aunque todos puedan leer el chat), y nunca a quien
-- acaba de escribir el mensaje.
alter table public.notificaciones
  drop constraint if exists notificaciones_tipo_check;
alter table public.notificaciones
  add constraint notificaciones_tipo_check
  check (tipo in ('pedido_estado', 'chat_mensaje'));

create or replace function public.generar_notificacion_chat_mensaje_()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_comercial_id uuid;
  v_notificacion_id uuid;
begin
  select comercial_id into v_comercial_id from public.clientes where id = new.cliente_id;

  if v_comercial_id is not null and v_comercial_id <> new.autor_id then
    insert into public.notificaciones (tipo, cliente_id, actor_id)
    values ('chat_mensaje', new.cliente_id, new.autor_id)
    returning id into v_notificacion_id;

    insert into public.notificaciones_destinatarios (notificacion_id, destinatario_id)
    values (v_notificacion_id, v_comercial_id);
  end if;

  return new;
end;
$$;

drop trigger if exists chat_mensajes_generar_notificacion on public.chat_mensajes;
create trigger chat_mensajes_generar_notificacion
  after insert on public.chat_mensajes
  for each row execute function public.generar_notificacion_chat_mensaje_();
