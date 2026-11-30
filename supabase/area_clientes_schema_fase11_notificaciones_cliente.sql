-- Área de Clientes — Fase 11: notificaciones también para el cliente
-- (antes solo avisaban a comercial/almacén/oficina/administrador).
-- Continuación de los SQL anteriores — pégalo también entero en el SQL
-- Editor. Idempotente.
--
-- Dos triggers de la Fase 8/9 se reutilizan tal cual, solo se añade UN
-- destinatario más a cada uno: el propio cliente del pedido/chat en
-- cuestión (su "clientes.id" es el mismo uuid que su "profiles.id").
-- Nunca se le notifica de un cambio que haya hecho él mismo (no puede
-- cambiar el estado de un pedido, pero sí escribir en el chat — ahí sí
-- hace falta la comprobación).

-- ── 1. Cambio de estado de un pedido: también al cliente dueño ──────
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
        -- El propio cliente — para que vea en su campana que su pedido
        -- ha avanzado, sin tener que refrescar la página.
        or p.id = new.cliente_id
      );
  end if;
  return new;
end;
$$;

-- ── 2. Mensaje de chat: también al cliente cuando escribe un interno ─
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

  -- Al cliente, solo cuando quien escribe NO es él mismo (un interno
  -- cualquiera, no solo su comercial asignado — oficina/almacén/
  -- administrador también pueden escribirle).
  if new.autor_id <> new.cliente_id then
    insert into public.notificaciones (tipo, cliente_id, actor_id)
    values ('chat_mensaje', new.cliente_id, new.autor_id)
    returning id into v_notificacion_id;

    insert into public.notificaciones_destinatarios (notificacion_id, destinatario_id)
    values (v_notificacion_id, new.cliente_id);
  end if;

  return new;
end;
$$;

-- ── 3. El cliente necesita ver el NOMBRE de quien le escribió o le
--    cambió el pedido (actor_id) para el texto de su notificación —
--    hasta ahora solo podía ver su propio perfil. Alcance mínimo:
--    nunca el perfil de otro cliente, solo perfiles de gestión (sus
--    nombres no son un dato sensible de cara a quien ya habla con
--    ellos por el chat). ────────────────────────────────────────────
drop policy if exists "cliente ve el nombre de los perfiles de gestion" on public.profiles;
create policy "cliente ve el nombre de los perfiles de gestion"
  on public.profiles
  for select
  to authenticated
  using (
    public.rol_actual_() = 'cliente'
    and rol in ('comercial', 'almacen', 'oficina', 'administrador')
  );
