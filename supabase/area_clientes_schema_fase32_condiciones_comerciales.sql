-- Área de Clientes — Fase 32: más condiciones comerciales por cliente
-- (petición de Eloy, 4/12/2026) — portes incluidos o facturados aparte,
-- transporte propio o por agencia, descuento por familia, descuento
-- por artículo, importe mínimo para transporte gratuito, gastos de
-- envío — y blinda el pedido mínimo también dentro de gestión: un
-- pedido no puede avanzar de estado si su total queda por debajo del
-- mínimo del cliente, aunque ya hubiera sido enviado estando por
-- encima. Continuación de los SQL anteriores — pégalo también entero
-- en el SQL Editor. Idempotente.
--
-- El pedido mínimo (clientes.pedido_minimo_importe) YA EXISTÍA desde la
-- Fase 16 y ya se comprobaba al enviar el pedido (borrador → recibida,
-- validar_envio_pedido_). Lo que faltaba:
--   1. El botón "Enviar pedido" del modal "Mi pedido" (catalogo.html)
--      no comprobaba el mínimo en el frontend (solo lo hacía
--      propuesta.html) — ya corregido en esa misma página.
--   2. Nada impedía que, tras recibido el pedido, alguien en gestión
--      quitara líneas o bajara cantidades dejando el total por debajo
--      del mínimo y aun así lo siguiera avanzando de estado con
--      normalidad. Se corrige abajo, ampliando el trigger de la
--      máquina de estados (Fase 5f).

-- ── 1. Nuevas columnas de condiciones comerciales ────────────────────
alter table public.clientes
  add column if not exists portes_incluidos boolean not null default true,
  add column if not exists transporte_tipo text not null default 'agencia',
  add column if not exists transporte_minimo_gratis numeric,
  add column if not exists gastos_envio numeric;

alter table public.clientes drop constraint if exists clientes_transporte_tipo_check;
alter table public.clientes add constraint clientes_transporte_tipo_check
  check (transporte_tipo in ('propio', 'agencia'));

comment on column public.clientes.portes_incluidos is
  'Si es true (por defecto), los portes van incluidos en el pedido — si es false, se facturan aparte en la factura final (nunca se añade como línea del pedido online, es un aviso para facturación).';
comment on column public.clientes.transporte_tipo is
  '"propio" (reparto con medios de la empresa) o "agencia" (transportista externo) — informativo, para hojas de ruta y logística.';
comment on column public.clientes.transporte_minimo_gratis is
  'Importe (con IVA) a partir del cual el transporte es gratuito para este cliente — null = no aplica / no está definido.';
comment on column public.clientes.gastos_envio is
  'Importe de los gastos de envío cuando el pedido no alcanza transporte_minimo_gratis — null = sin gastos de envío definidos (no se cobran, o se acuerdan caso a caso).';

-- ── 2. Descuento por familia y por artículo ──────────────────────────
-- Hasta ahora solo existía un descuento_pct único y global por cliente
-- (Fase 3). Esto añade overrides más finos: si un producto tiene un
-- descuento propio por artículo, ese manda; si no, pero su familia
-- tiene uno, manda ese; si no hay ninguno de los dos, se aplica el
-- descuento_pct general de siempre. La aplicación real del descuento
-- (qué manda sobre qué) vive en el frontend (catalogo.html) — aquí
-- solo se guardan los datos.
create table if not exists public.clientes_descuento_familia (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  familia text not null,
  descuento_pct numeric not null,
  creado_en timestamptz not null default now(),
  unique (cliente_id, familia)
);
alter table public.clientes_descuento_familia drop constraint if exists clientes_descuento_familia_pct_check;
alter table public.clientes_descuento_familia add constraint clientes_descuento_familia_pct_check
  check (descuento_pct >= 0 and descuento_pct <= 100);

create table if not exists public.clientes_descuento_articulo (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes(id) on delete cascade,
  ref text not null,
  descuento_pct numeric not null,
  creado_en timestamptz not null default now(),
  unique (cliente_id, ref)
);
alter table public.clientes_descuento_articulo drop constraint if exists clientes_descuento_articulo_pct_check;
alter table public.clientes_descuento_articulo add constraint clientes_descuento_articulo_pct_check
  check (descuento_pct >= 0 and descuento_pct <= 100);

comment on table public.clientes_descuento_familia is
  'Descuento (%) que sustituye, para esa familia de producto, al descuento_pct general de ese cliente — ver personalizar-cliente.html.';
comment on table public.clientes_descuento_articulo is
  'Descuento (%) que sustituye, para esa referencia concreta, al descuento_pct general (y al de familia si lo hubiera) de ese cliente — ver personalizar-cliente.html.';

alter table public.clientes_descuento_familia enable row level security;
alter table public.clientes_descuento_articulo enable row level security;

-- Gestión: mismo criterio que ya rige el resto de la ficha de
-- personalización — el comercial asignado a ese cliente, u oficina/
-- administrador sin restricción.
drop policy if exists "gestion gestiona descuentos por familia" on public.clientes_descuento_familia;
create policy "gestion gestiona descuentos por familia"
  on public.clientes_descuento_familia
  for all
  to authenticated
  using (exists (
    select 1 from public.clientes c where c.id = clientes_descuento_familia.cliente_id
      and (public.rol_actual_() in ('oficina', 'administrador')
           or (public.rol_actual_() = 'comercial' and c.comercial_id = auth.uid()))
  ))
  with check (exists (
    select 1 from public.clientes c where c.id = clientes_descuento_familia.cliente_id
      and (public.rol_actual_() in ('oficina', 'administrador')
           or (public.rol_actual_() = 'comercial' and c.comercial_id = auth.uid()))
  ));

drop policy if exists "gestion gestiona descuentos por articulo" on public.clientes_descuento_articulo;
create policy "gestion gestiona descuentos por articulo"
  on public.clientes_descuento_articulo
  for all
  to authenticated
  using (exists (
    select 1 from public.clientes c where c.id = clientes_descuento_articulo.cliente_id
      and (public.rol_actual_() in ('oficina', 'administrador')
           or (public.rol_actual_() = 'comercial' and c.comercial_id = auth.uid()))
  ))
  with check (exists (
    select 1 from public.clientes c where c.id = clientes_descuento_articulo.cliente_id
      and (public.rol_actual_() in ('oficina', 'administrador')
           or (public.rol_actual_() = 'comercial' and c.comercial_id = auth.uid()))
  ));

-- El propio cliente solo puede LEER sus descuentos (los necesita el
-- catálogo para calcular su precio final) — nunca tocarlos.
drop policy if exists "cliente lee sus descuentos por familia" on public.clientes_descuento_familia;
create policy "cliente lee sus descuentos por familia"
  on public.clientes_descuento_familia
  for select
  to authenticated
  using (cliente_id = public.mi_cliente_id_());

drop policy if exists "cliente lee sus descuentos por articulo" on public.clientes_descuento_articulo;
create policy "cliente lee sus descuentos por articulo"
  on public.clientes_descuento_articulo
  for select
  to authenticated
  using (cliente_id = public.mi_cliente_id_());

-- ── 3. Pedido mínimo también dentro de gestión ───────────────────────
-- Se amplía el mismo trigger de la máquina de estados (Fase 5/5d/5f):
-- cualquier transición que AVANCE el pedido (es decir, que no sea
-- rechazarlo) queda bloqueada si el total de sus líneas con precio
-- conocido no llega al mínimo del cliente. Se excluye a propósito
-- borrador → recibida (ese paso ya lo cubre, con su propio mensaje,
-- validar_envio_pedido_ de la Fase 16) para no duplicar el aviso.
create or replace function public.validar_transicion_pedido_()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_minimo numeric;
  v_total numeric;
begin
  if new.estado is distinct from old.estado then
    if not public.transicion_pedido_permitida_(public.rol_actual_(), old.estado, new.estado) then
      raise exception 'No tienes permiso para pasar un pedido de "%" a "%"', old.estado, new.estado;
    end if;

    if old.estado <> 'borrador' and new.estado <> 'rechazada' then
      select pedido_minimo_importe into v_minimo from public.clientes where id = new.cliente_id;
      if v_minimo is not null then
        select coalesce(sum(cantidad * precio_unitario), 0) into v_total
        from public.propuesta_pedido_lineas
        where propuesta_id = new.id and precio_unitario is not null;

        if v_total < v_minimo then
          raise exception 'El pedido no llega al importe mínimo del cliente (% € — el pedido está en % €). Ajusta las líneas antes de avanzarlo de estado, o recházalo.',
            trim(to_char(v_minimo, 'FM999999990.00')), trim(to_char(v_total, 'FM999999990.00'));
        end if;
      end if;
    end if;

    if old.estado = 'recibida' and new.estado = 'en_preparacion' then
      new.confirmado_por := auth.uid();
    elsif old.estado = 'en_preparacion' and new.estado = 'lista_para_enviar' then
      new.preparado_por := auth.uid();
    elsif old.estado = 'lista_para_enviar' and new.estado = 'en_reparto' then
      new.cerrado_por := auth.uid();
    end if;
    if new.estado = 'entregada' and old.estado is distinct from 'entregada' then
      new.entregado_en := now();
    end if;
  end if;
  new.actualizado_por := auth.uid();
  return new;
end;
$$;
