-- Área de Clientes — Fase 27: rastro de qué persona del equipo ha
-- creado un pedido EN NOMBRE del cliente (durante una simulación).
-- Continuación de los SQL anteriores — pégalo también entero en el
-- SQL Editor. Idempotente.
--
-- A petición de Eloy (3/12/2026): comercial/oficina/administrador
-- pueden ahora crear y enviar un pedido mientras simulan a un cliente
-- (antes la simulación era solo de consulta) — para dejar constancia
-- de quién lo hizo, nunca a la vista del cliente, solo del panel de
-- gestión. "creado_por_staff_nombre" es una copia de texto (mismo
-- criterio que "editado_por_nombre", fase 10): aunque la cuenta del
-- comercial se borre algún día, el dato de quién lo creó no se pierde.
alter table public.propuestas_pedido
  add column if not exists creado_por_staff uuid references public.profiles(id),
  add column if not exists creado_por_staff_nombre text;

comment on column public.propuestas_pedido.creado_por_staff is
  'Si no es null, este pedido lo creó un comercial/oficina/administrador en nombre del cliente mientras lo simulaba (nunca el propio cliente) — quién, concretamente. Solo visible en el panel de gestión.';
comment on column public.propuestas_pedido.creado_por_staff_nombre is
  'Copia de texto del nombre de "creado_por_staff" en el momento de crear el pedido — sobrevive aunque esa cuenta se borre más adelante.';
