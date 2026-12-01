-- Fase 22 — Mostrar también el nombre manual (de la modal "¿Quién
-- hace este cambio?") en el Histórico de cambios y en Actividad,
-- junto al nombre de la cuenta logada que ya se mostraba.
--
-- "pedido_historial_estados" y "registro_actividad" se rellenan
-- mediante triggers "after update" sobre propuestas_pedido, que solo
-- pueden leer columnas ya persistidas en la fila (NEW/OLD) — nunca
-- variables de JS. Por eso el nombre manual tiene que venir ya
-- guardado en propuestas_pedido.editado_por_nombre EN LA MISMA fila
-- que dispara el trigger: el frontend (pedidos.html) pasa a incluir
-- "editado_por_nombre" en el mismo update() que cambia el estado o el
-- seguimiento, en vez de en una llamada aparte y posterior como hacía
-- hasta ahora (que dejaba el trigger viendo el nombre manual todavía
-- desactualizado de la acción anterior).

-- 1) pedido_historial_estados: columna nueva + trigger actualizado.
alter table public.pedido_historial_estados
  add column if not exists editado_por_nombre text;

create or replace function public.registrar_historial_estado_pedido_()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.estado is distinct from old.estado then
    insert into public.pedido_historial_estados (propuesta_id, estado_anterior, estado_nuevo, cambiado_por, editado_por_nombre)
    values (new.id, old.estado, new.estado, new.actualizado_por, new.editado_por_nombre);
  end if;
  return new;
end;
$$;

-- 2) registro_actividad: el nombre manual entra en el "detalle" jsonb
-- ya existente (no hace falta columna nueva), tanto para los cambios
-- de estado como para los de seguimiento.
create or replace function public.registrar_actividad_pedido_()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.estado is distinct from old.estado then
    insert into public.registro_actividad (tipo, propuesta_id, cliente_id, actor_id, detalle)
    values ('pedido_estado', new.id, new.cliente_id, new.actualizado_por, jsonb_build_object(
      'de', old.estado, 'a', new.estado, 'editado_por_nombre', new.editado_por_nombre
    ));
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
      'fecha_estimada_entrega', case when new.fecha_estimada_entrega is distinct from old.fecha_estimada_entrega then new.fecha_estimada_entrega end,
      'editado_por_nombre', new.editado_por_nombre
    )));
  end if;
  return new;
end;
$$;

-- 3) pedido_historial_lineas: se inserta a mano desde pedidos.html
-- (sustituir/quitar/añadir/rectificar), no por trigger — basta con la
-- columna nueva; el frontend pasa a rellenarla en el mismo insert.
alter table public.pedido_historial_lineas
  add column if not exists editado_por_nombre text;
