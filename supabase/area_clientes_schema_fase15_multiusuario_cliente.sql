-- Área de Clientes — Fase 15 (Bloque 3 de la hoja de ruta): varios
-- usuarios de acceso para un mismo cliente (empresa). Continuación de
-- los SQL anteriores — pégalo también entero en el SQL Editor.
-- Idempotente.
--
-- Hasta ahora "clientes.id" era SIEMPRE el mismo uuid que el
-- "profiles.id" de quien inicia sesión — una cuenta de login = una
-- empresa cliente. Para poder dar de alta a varios empleados de la
-- misma empresa, cada uno con su propio login, pero compartiendo
-- catálogo/precios/pedidos/chat, se añade "profiles.cliente_id": a
-- qué empresa (fila de "clientes") pertenece ese usuario. Para el
-- contacto original de cada empresa (el que ya existía) sigue
-- siendo el mismo uuid que su propio id — cero migración de datos de
-- riesgo. Los usuarios adicionales que se den de alta a partir de
-- ahora (Edge Function "anadir-usuario-cliente") tendrán un
-- "profiles.id" propio distinto de "clientes.id", apuntando los dos a
-- la MISMA fila de "clientes".
--
-- A partir de aquí, en cualquier sitio donde antes se comprobaba
-- "cliente_id = auth.uid()" (dando por hecho que el usuario ES la
-- empresa), hay que comprobar "cliente_id = public.mi_cliente_id_()"
-- — la empresa a la que pertenece el usuario autenticado, sea el
-- contacto original o uno de los adicionales.

-- ── 1. profiles.cliente_id ────────────────────────────────────────────
alter table public.profiles
  add column if not exists cliente_id uuid references public.clientes(id);

comment on column public.profiles.cliente_id is
  'Solo para rol=cliente: a qué empresa (fila de "clientes") pertenece este usuario — varios profiles pueden compartir el mismo cliente_id (varios empleados de la misma empresa, cada uno con su login). Para el contacto original de cada empresa es el mismo uuid que su propio id.';

create index if not exists profiles_cliente_id_idx on public.profiles (cliente_id);

-- Backfill: el contacto original de cada empresa ya existente pasa a
-- apuntar a sí mismo — exactamente el comportamiento de siempre, solo
-- que ahora explícito en vez de asumido.
update public.profiles set cliente_id = id where rol = 'cliente' and cliente_id is null;

-- ── 1b. El trigger de alta de usuario (Fase 1) ya rellenaba
-- rol/nombre/apellidos/email desde los metadatos del usuario de Auth
-- — se añade "cliente_id" al mismo paso, así la Edge Function de alta
-- de un usuario adicional (anadir-usuario-cliente) no necesita un
-- segundo UPDATE después de crear el usuario.
create or replace function public.gestionar_nuevo_usuario_area_clientes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, rol, nombre, apellidos, email, cliente_id)
  values (
    new.id,
    coalesce((new.raw_user_meta_data->>'rol')::public.rol_area_clientes, 'cliente'),
    new.raw_user_meta_data->>'nombre',
    new.raw_user_meta_data->>'apellidos',
    new.email,
    (new.raw_user_meta_data->>'cliente_id')::uuid
  );
  return new;
end;
$$;

-- ── 2. Función auxiliar: empresa (clientes.id) del usuario actual ────
-- Mismo patrón que public.rol_actual_() — security definer para poder
-- leer profiles sin pasar otra vez por sus propias políticas.
create or replace function public.mi_cliente_id_()
returns uuid
language sql
security definer
set search_path = public
stable
as $$
  select cliente_id from public.profiles where id = auth.uid();
$$;

comment on function public.mi_cliente_id_() is
  'La empresa (clientes.id) a la que pertenece el usuario autenticado — el contacto original de una empresa y cualquier usuario adicional de la misma devuelven el mismo valor. Null para quien no sea rol=cliente.';

-- ── 3. clientes: ver la propia ficha ─────────────────────────────────
drop policy if exists "cliente ve su propia fila" on public.clientes;
create policy "cliente ve su propia fila"
  on public.clientes
  for select
  to authenticated
  using (id = public.mi_cliente_id_());

-- ── 4. propuestas_pedido / propuesta_pedido_lineas: todo lo del
-- cliente pasa a verse por empresa, no por usuario individual — así
-- cualquier usuario de la empresa ve (y puede seguir editando
-- mientras esté en borrador) EL MISMO carrito/historial que sus
-- compañeros, no uno cada uno. ────────────────────────────────────────
drop policy if exists "cliente ve sus propias propuestas" on public.propuestas_pedido;
create policy "cliente ve sus propias propuestas"
  on public.propuestas_pedido
  for select
  to authenticated
  using (cliente_id = public.mi_cliente_id_());

drop policy if exists "cliente crea sus propias propuestas en borrador" on public.propuestas_pedido;
create policy "cliente crea sus propias propuestas en borrador"
  on public.propuestas_pedido
  for insert
  to authenticated
  with check (cliente_id = public.mi_cliente_id_() and estado = 'borrador');

drop policy if exists "cliente edita sus propuestas en borrador" on public.propuestas_pedido;
create policy "cliente edita sus propuestas en borrador"
  on public.propuestas_pedido
  for update
  to authenticated
  using (cliente_id = public.mi_cliente_id_() and estado = 'borrador')
  with check (cliente_id = public.mi_cliente_id_());

drop policy if exists "cliente borra sus propuestas en borrador" on public.propuestas_pedido;
create policy "cliente borra sus propuestas en borrador"
  on public.propuestas_pedido
  for delete
  to authenticated
  using (cliente_id = public.mi_cliente_id_() and estado = 'borrador');

drop policy if exists "cliente ve las lineas de sus propuestas" on public.propuesta_pedido_lineas;
create policy "cliente ve las lineas de sus propuestas"
  on public.propuesta_pedido_lineas
  for select
  to authenticated
  using (
    propuesta_id in (select id from public.propuestas_pedido where cliente_id = public.mi_cliente_id_())
  );

drop policy if exists "cliente edita lineas de sus propuestas en borrador" on public.propuesta_pedido_lineas;
create policy "cliente edita lineas de sus propuestas en borrador"
  on public.propuesta_pedido_lineas
  for all
  to authenticated
  using (
    propuesta_id in (
      select id from public.propuestas_pedido where cliente_id = public.mi_cliente_id_() and estado = 'borrador'
    )
  )
  with check (
    propuesta_id in (
      select id from public.propuestas_pedido where cliente_id = public.mi_cliente_id_() and estado = 'borrador'
    )
  );

-- ── 5. Chat: "puede_ver_cliente_" también por empresa ────────────────
create or replace function public.puede_ver_cliente_(id_cliente uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select case public.rol_actual_()
    when 'cliente' then id_cliente = public.mi_cliente_id_()
    when 'comercial' then exists (select 1 from public.clientes where id = id_cliente and comercial_id = auth.uid())
    when 'almacen' then public.cliente_tiene_pedido_activo_(id_cliente)
    when 'oficina' then true
    when 'administrador' then true
    else false
  end;
$$;

-- ── 6. Último acceso: se marca para la EMPRESA, no para el usuario
-- individual (sigue siendo "el último acceso de este cliente", solo
-- que ahora cualquiera de sus usuarios lo puede actualizar). ─────────
create or replace function public.registrar_ultimo_acceso_()
returns void
language sql
security definer
set search_path = public
as $$
  update public.clientes set ultimo_acceso = now() where id = public.mi_cliente_id_();
$$;

-- ── 7. Notificaciones: avisar a TODOS los usuarios de la empresa, no
-- solo a quien por casualidad compartía uuid con "clientes.id" ───────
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
        -- Cualquier usuario de la empresa dueña del pedido (antes solo
        -- el contacto cuyo id coincidía con clientes.id).
        or (p.rol = 'cliente' and p.cliente_id = new.cliente_id)
      );
  end if;
  return new;
end;
$$;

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

  -- A cada usuario de la empresa, salvo a quien acaba de escribir
  -- (antes comprobaba "autor_id <> cliente_id", que solo funcionaba
  -- para el contacto original — un usuario adicional escribiendo
  -- nunca coincidía con ese uuid y se notificaba a sí mismo).
  insert into public.notificaciones (tipo, cliente_id, actor_id)
  select 'chat_mensaje', new.cliente_id, new.autor_id
  where exists (
    select 1 from public.profiles p
    where p.cliente_id = new.cliente_id and p.rol = 'cliente' and p.id <> new.autor_id and p.activo
  )
  returning id into v_notificacion_id;

  if v_notificacion_id is not null then
    insert into public.notificaciones_destinatarios (notificacion_id, destinatario_id)
    select v_notificacion_id, p.id
    from public.profiles p
    where p.cliente_id = new.cliente_id and p.rol = 'cliente' and p.id <> new.autor_id and p.activo;
  end if;

  return new;
end;
$$;
