-- Área de Clientes — Fase 34: validación de la ficha de un cliente
-- nuevo y activación manual de "puede hacer pedidos online". Pégalo
-- entero en el SQL Editor de Supabase (preproducción y, cuando esté
-- probado, producción). Idempotente.
--
-- Flujo que soporta (ver clientes.html, "Editar cliente"):
--   1. Se da de alta un cliente -> "validado" = false, "validado_en" =
--      null, "permite_pedidos_online" = false (nuevo valor por
--      defecto). El slide de "Permite hacer pedidos" sale deshabilitado
--      hasta que se valide.
--   2. El comercial revisa/actualiza la configuración comercial
--      (personalizar-cliente.html) y pulsa "Cliente validado" — se
--      pregunta confirmación, y al aceptar se guarda "validado" = true
--      y "validado_en" = now(). El botón queda deshabilitado y se
--      muestra la fecha.
--   3. Con el cliente ya validado, el slide de pedidos se habilita
--      (sigue en false) — activarlo es una acción manual aparte, con
--      su propia confirmación, y dispara el aviso al cliente + al
--      correo general (ver Edge Function "notificar-cliente-activado").

alter table public.clientes
  add column if not exists validado boolean not null default false,
  add column if not exists validado_en timestamptz;

comment on column public.clientes.validado is
  'Si el comercial ya ha revisado y actualizado la configuración comercial de este cliente tras darlo de alta — mientras sea false, el slide de "Permite hacer pedidos" queda deshabilitado.';
comment on column public.clientes.validado_en is
  'Cuándo se marcó "validado" por última vez — se muestra junto al botón "Cliente validado" una vez pulsado.';

-- A partir de ahora, un cliente nuevo nace SIN poder hacer pedidos
-- hasta que se active a mano (antes nacía ya activo) — no afecta a
-- clientes ya existentes, que conservan el valor que ya tuvieran.
alter table public.clientes
  alter column permite_pedidos_online set default false;

-- Backfill: un cliente YA ACTIVO antes de esta fase (permite_pedidos_
-- online = true) se da por válido — si no, este cambio bloquearía de
-- golpe el slide de clientes que llevan tiempo operando con
-- normalidad, obligando a "revalidarlos" sin necesidad real.
update public.clientes
set validado = true, validado_en = coalesce(validado_en, now())
where permite_pedidos_online = true and validado = false;

-- Defensa en profundidad: el front ya deshabilita el slide mientras no
-- esté validado, pero esto lo impide también a nivel de base de datos
-- (p. ej. ante una llamada directa a la API) — nunca puede quedar
-- permite_pedidos_online=true en un cliente sin validar. El backfill
-- de arriba ya deja esto consistente antes de añadir la restricción.
alter table public.clientes
  drop constraint if exists clientes_pedidos_requiere_validado_check;
alter table public.clientes
  add constraint clientes_pedidos_requiere_validado_check
  check (permite_pedidos_online = false or validado = true);
