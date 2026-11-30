-- Área de Clientes — Fase 12: número de bultos del pedido. Continuación
-- de los SQL anteriores — pégalo también entero en el SQL Editor.
-- Idempotente.
--
-- Número de cajas/paquetes (bultos) en que se reparte el pedido. Lo
-- rellena almacén/comercial/administrador desde el panel de gestión
-- (área-clientes/gestion/pedidos.html) y se usa como valor por defecto
-- al generar las etiquetas de bulto para el reparto.

alter table public.propuestas_pedido
  add column if not exists bultos integer;

comment on column public.propuestas_pedido.bultos is
  'Número de bultos (cajas/paquetes) en que se reparte el pedido — opcional, informativo y usado como valor por defecto al imprimir etiquetas de bulto.';

-- Nada nuevo que añadir a las políticas RLS: las de UPDATE de
-- comercial/almacén/administrador sobre propuestas_pedido (Fase 5) ya
-- cubren cualquier columna de la fila, esta incluida.
