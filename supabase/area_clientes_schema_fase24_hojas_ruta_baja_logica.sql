-- Área de Clientes — Fase 24: baja lógica de hojas de ruta. Continuación
-- de los SQL anteriores — pégalo también entero en el SQL Editor.
-- Idempotente.
--
-- "Eliminar" una hoja de ruta desde el listado (gestion/calendario.html)
-- nunca borra la fila de verdad — mismo criterio que "bloquear" en
-- clientes/usuarios — para conservar el histórico de reparto. El
-- listado y los icono de camión del calendario solo muestran las
-- activas.

alter table public.hojas_ruta
  add column if not exists activo boolean not null default true;

comment on column public.hojas_ruta.activo is
  'Baja lógica — false cuando se "elimina" desde el listado de hojas de ruta; nunca se borra la fila de verdad, para conservar el histórico de reparto.';
