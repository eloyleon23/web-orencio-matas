-- Área de Clientes — Fase 10: nombre de quien edita realmente cada
-- pedido, a mano. Continuación de los SQL anteriores — pégalo también
-- entero en el SQL Editor. Idempotente.
--
-- Motivo: en la gran mayoría de los casos varias personas distintas
-- usan la MISMA cuenta/email interna (comercial, almacén u oficina)
-- para gestionar pedidos — "actualizado_por"/"editorNombre" solo sabe
-- identificar la CUENTA que tocó el pedido por última vez, nunca a la
-- persona real detrás de ella. Este campo es texto libre, escrito a
-- mano desde el panel de gestión (gestion/pedidos.html) cada vez que
-- se guarda un cambio, y se muestra en la tabla de pedidos junto a la
-- fecha de última edición y la cuenta que la hizo.

alter table public.propuestas_pedido
  add column if not exists editado_por_nombre text;

comment on column public.propuestas_pedido.editado_por_nombre is
  'Nombre escrito a mano de la persona que hizo el último cambio desde el panel de gestión — complementa a "actualizado_por" (la CUENTA) cuando varias personas comparten una misma cuenta interna.';
