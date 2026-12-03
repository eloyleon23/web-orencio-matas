-- Área de Clientes — Fase 29: comercial "dueño" de cada pedido +
-- endurecimiento de permisos (menú y Actividad solo administrador,
-- Estadísticas sin oficina). Pégalo entero en el SQL Editor. Idempotente
-- (se puede volver a pegar sin problema).
--
-- A petición de Eloy (3/12/2026):
--
--   1. Si a un comercial le reasignan uno de sus clientes a otro
--      comercial, NO debe perder sus ventas ya hechas con ese cliente —
--      ni en "Estadísticas" ni de cara a seguir viendo esos pedidos
--      antiguos. Hasta ahora, las estadísticas y la propia RLS de
--      "propuestas_pedido" se basaban en el comercial ACTUAL del
--      cliente (clientes.comercial_id) — en cuanto se reasignaba el
--      cliente, el comercial anterior perdía el acceso a TODO lo suyo
--      de golpe, pedidos ya cerrados incluidos.
--
--   2. Las estadísticas de un comercial tienen que contarse por el
--      comercial que gestionó CADA pedido (nuevo campo
--      propuestas_pedido.comercial_id, fijado una única vez al crear
--      el pedido — por defecto el comercial asignado al cliente en
--      ESE momento, y ya nunca cambia aunque el cliente se reasigne
--      después), no por quien pulsó cada botón de confirmar/preparar/
--      cerrar/entregar (eso sigue siendo lo que se usa para las
--      estadísticas de almacén/oficina/administrador, que son de
--      "qué ha hecho cada uno", no de ventas).
--
--   3. "Actividad"/"Usuarios"/"Accesos"/"Configuración" pasan a ser
--      SOLO de administrador (antes "Actividad" la veía cualquier
--      interno) — esto ya se aplica en el frontend (ver
--      area-clientes/gestion/*.html), pero hace falta reforzarlo aquí
--      en la RLS de "registro_actividad" para que sea una restricción
--      real y no solo "el menú no se ve".

-- ── 1. Nueva columna: quién gestionó este pedido, para siempre ──────
alter table public.propuestas_pedido
  add column if not exists comercial_id uuid references public.profiles(id);

comment on column public.propuestas_pedido.comercial_id is
  'El comercial "dueño" de ESTE pedido — se fija una sola vez al crearlo (el comercial asignado al cliente en ese momento) y nunca cambia después, ni aunque el cliente se reasigne a otro comercial. Úsalo para estadísticas/ventas; para "quién es HOY el comercial de este cliente" sigue siendo clientes.comercial_id.';

-- Backfill de los pedidos que ya existían: su comercial "dueño" pasa a
-- ser el que esté asignado HOY al cliente (es la mejor aproximación
-- posible con los datos que hay — de aquí en adelante ya no hará falta,
-- lo fija solo el trigger de más abajo).
update public.propuestas_pedido pp
set comercial_id = c.comercial_id
from public.clientes c
where c.id = pp.cliente_id
  and pp.comercial_id is null
  and c.comercial_id is not null;

-- ── 2. Trigger: fija comercial_id al crear el pedido (si no viene ya
--    puesto a mano) — así ni el frontend del cliente ni ninguna Edge
--    Function tienen que saber nunca el comercial_id del cliente al
--    crear el borrador, se resuelve solo aquí. ───────────────────────
create or replace function public.fijar_comercial_pedido_()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.comercial_id is null then
    select comercial_id into new.comercial_id
    from public.clientes
    where id = new.cliente_id;
  end if;
  return new;
end;
$$;

drop trigger if exists fijar_comercial_pedido on public.propuestas_pedido;
create trigger fijar_comercial_pedido
  before insert on public.propuestas_pedido
  for each row
  execute function public.fijar_comercial_pedido_();

-- ── 3. RLS: el comercial ve (SELECT) sus pedidos de SIEMPRE, aunque el
--    cliente se haya reasignado después — se añade "comercial_id =
--    auth.uid()" a lo que ya había (cartera ACTUAL), nunca se quita
--    nada. Las políticas de UPDATE se dejan tal cual: quien edita un
--    pedido en curso sigue siendo el comercial ACTUAL del cliente (la
--    gestión operativa del día a día pasa al nuevo comercial; lo único
--    que se conserva para el de antes es poder VER sus ventas). ──────
drop policy if exists "comercial ve las propuestas de sus clientes" on public.propuestas_pedido;
create policy "comercial ve las propuestas de sus clientes"
  on public.propuestas_pedido
  for select
  to authenticated
  using (
    public.rol_actual_() = 'comercial'
    and (
      comercial_id = auth.uid()
      or cliente_id in (select id from public.clientes where comercial_id = auth.uid())
    )
  );

drop policy if exists "comercial ve lineas de propuestas de sus clientes" on public.propuesta_pedido_lineas;
create policy "comercial ve lineas de propuestas de sus clientes"
  on public.propuesta_pedido_lineas
  for select
  to authenticated
  using (
    propuesta_id in (
      select pp.id from public.propuestas_pedido pp
      left join public.clientes c on c.id = pp.cliente_id
      where public.rol_actual_() = 'comercial'
        and (pp.comercial_id = auth.uid() or c.comercial_id = auth.uid())
    )
  );

-- ── 4. "registro_actividad": ahora solo administrador, refuerza en
--    BBDD lo que ya hace el frontend (páginas restringidas + menú
--    oculto) — antes podían leerla también comercial/almacén/oficina.
drop policy if exists "gestión ve el registro de actividad" on public.registro_actividad;
create policy "administrador ve el registro de actividad"
  on public.registro_actividad
  for select
  to authenticated
  using (public.rol_actual_() = 'administrador');
