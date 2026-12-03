-- Área de Clientes — Fase 26: backfill de "profiles.cliente_id" para
-- clientes dados de alta con el bug de la Fase 15. Continuación de los
-- SQL anteriores — pégalo también entero en el SQL Editor. Idempotente
-- (solo toca filas que de verdad están rotas, se puede ejecutar varias
-- veces sin problema).
--
-- Bug real visto en producción el 3/12/2026: desde la Fase 15
-- (multiusuario), "alta-cliente" e "importar-clientes" creaban el
-- usuario de Auth y su fila en "clientes" (con "clientes.id" = el id
-- del propio usuario), pero NUNCA rellenaban "profiles.cliente_id" —
-- el trigger de alta de usuario solo lo rellena si se lo pasas en los
-- metadatos al crear el usuario, y esas dos Edge Functions no podían
-- hacerlo (no conocen el id hasta que Auth lo genera). Resultado: todo
-- cliente nuevo desde la Fase 15 tenía "cliente_id" en NULL y nunca
-- podía cargar su propio catálogo ("No se ha podido cargar tu ficha de
-- cliente. Contacta con tu comercial."). Ya corregido en el código de
-- ambas funciones (quedan desplegadas con un UPDATE aparte justo
-- después de crear la ficha de "clientes") — esto solo arregla los que
-- ya se crearon ROTOS mientras tanto.
--
-- Mismo criterio que el backfill original de la Fase 15: para el
-- contacto "original" de una empresa, "cliente_id" vale lo mismo que
-- su propio "id" — NUNCA toca las filas de usuarios ADICIONALES de una
-- empresa (esos sí llevan ya un "cliente_id" distinto de su "id",
-- puesto por "anadir-usuario-cliente", que no tiene este bug).
update public.profiles
set cliente_id = id
where rol = 'cliente'
  and cliente_id is null
  and exists (select 1 from public.clientes c where c.id = profiles.id);
