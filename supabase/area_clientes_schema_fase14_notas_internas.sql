-- Área de Clientes — Fase 14 (Bloque 2 de la hoja de ruta): notas
-- internas del pedido. Continuación de los SQL anteriores — pégalo
-- también entero en el SQL Editor. Idempotente.
--
-- Comentario de gestión sobre un pedido que el cliente NUNCA debe
-- ver — igual que albarán/factura/bultos, la protección real es que
-- el código del cliente (propuesta-cliente.js) nunca selecciona esta
-- columna, no una política de RLS distinta (Postgres no filtra por
-- columna) — mismo criterio ya aceptado para esos otros campos.

alter table public.propuestas_pedido
  add column if not exists comentario_interno text;

comment on column public.propuestas_pedido.comentario_interno is
  'Nota de gestión sobre el pedido (negociaciones, incidencias…) — nunca debe mostrarse al cliente. La única protección es que el código del cliente no selecciona esta columna; cualquier nuevo SELECT desde el lado cliente debe seguir excluyéndola a mano.';
