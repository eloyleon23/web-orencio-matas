-- Área de Clientes — Fase 16 (Bloque 4 de la hoja de ruta): más
-- personalización comercial/funcional por cliente — ocultar precios,
-- impedir pedidos online, importe mínimo de pedido y condiciones
-- particulares. Continuación de los SQL anteriores — pégalo también
-- entero en el SQL Editor. Idempotente.
--
-- Fuera de esta fase, a propósito: precio personalizado POR PRODUCTO
-- (solo existe el descuento_pct global de siempre) — tocaría
-- demasiados puntos distintos de catalogo.html para hacerlo con
-- garantías en esta misma pasada; queda pendiente como su propio
-- bloque. "Pedidos que necesiten aprobación previa" ya queda cubierto
-- por el estado "en_revision" de la Fase 13 (todo pedido pasa por
-- revisión antes de confirmarse), así que no hace falta un interruptor
-- aparte para eso.

alter table public.clientes
  add column if not exists ver_precios boolean not null default true,
  add column if not exists permite_pedidos_online boolean not null default true,
  add column if not exists pedido_minimo_importe numeric,
  add column if not exists condiciones_particulares text;

comment on column public.clientes.ver_precios is
  'Si es false, el catálogo no le muestra ningún precio a este cliente — sus pedidos se guardan sin precio_unitario (como una solicitud de presupuesto, igual que un producto sin precio de mayor conocido).';
comment on column public.clientes.permite_pedidos_online is
  'Si es false, este cliente puede seguir navegando el catálogo pero no puede enviar pedidos por aquí — ni desde el botón (se oculta/desactiva) ni, por si acaso, desde la base de datos directamente (el trigger de abajo lo impide también).';
comment on column public.clientes.pedido_minimo_importe is
  'Importe mínimo (con IVA) para poder enviar un pedido — null = sin mínimo. Solo cuenta lo que tiene precio conocido.';
comment on column public.clientes.condiciones_particulares is
  'Nota libre de gestión sobre condiciones particulares de compra de este cliente — informativa, nunca la ve el cliente (se edita y se lee solo desde personalizar-cliente.html).';

-- Defensa en profundidad: aunque el botón "Enviar pedido" ya se oculta
-- o se bloquea en el frontend según estas dos columnas, el envío real
-- (borrador → recibida) queda también bloqueado aquí — un cliente no
-- puede saltarse esto llamando directamente a la API.
create or replace function public.validar_envio_pedido_()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_permite boolean;
  v_minimo numeric;
  v_total numeric;
begin
  if old.estado = 'borrador' and new.estado = 'recibida' then
    select permite_pedidos_online, pedido_minimo_importe into v_permite, v_minimo
    from public.clientes where id = new.cliente_id;

    if v_permite is false then
      raise exception 'Tu cuenta no permite enviar pedidos online — contacta con tu comercial.';
    end if;

    if v_minimo is not null then
      select coalesce(sum(cantidad * precio_unitario), 0) into v_total
      from public.propuesta_pedido_lineas
      where propuesta_id = new.id and precio_unitario is not null;

      if v_total < v_minimo then
        raise exception 'El importe mínimo de pedido es de % € — tu pedido actual es de % €.',
          trim(to_char(v_minimo, 'FM999999990.00')), trim(to_char(v_total, 'FM999999990.00'));
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists propuestas_pedido_validar_envio on public.propuestas_pedido;
create trigger propuestas_pedido_validar_envio
  before update on public.propuestas_pedido
  for each row execute function public.validar_envio_pedido_();
