-- Área de Clientes — Fase 28: backfill de "profiles.primer_acceso_en"
-- para cuentas que ya habían entrado de verdad pero seguían marcadas
-- "Pendiente de activar". Continuación de los SQL anteriores — pégalo
-- también entero en el SQL Editor. Idempotente (solo toca las filas
-- que de verdad están mal, se puede ejecutar varias veces sin problema).
--
-- Bug real visto en producción el 3/12/2026: fijar la contraseña desde
-- el enlace de invitación/recuperación (establecer-contrasena.html)
-- redirigía directo a app.html sin pasar nunca por el formulario de
-- login de index.html — el único sitio que llamaba a
-- "registrar_acceso_()" (la función que rellena "primer_acceso_en").
-- Resultado: toda cuenta activada así se quedaba para siempre como
-- "Pendiente de activar" en gestion/usuarios.html, aunque ya hubiera
-- entrado y estuviera usando la aplicación con normalidad. Ya
-- corregido en establecer-contrasena.html (llama a esa misma función
-- antes de redirigir) — esto solo arregla las cuentas que ya se
-- activaron así mientras tanto.
--
-- "auth.users.last_sign_in_at" no es exactamente el PRIMER acceso,
-- pero si no es null significa que la cuenta SÍ ha entrado alguna vez
-- de verdad — suficiente para dejar de marcarla "pendiente". Se usa
-- como aproximación tanto para "primer_acceso_en" como para
-- "ultimo_acceso_en" (mejor una fecha aproximada que ninguna).
update public.profiles
set primer_acceso_en = coalesce(primer_acceso_en, au.last_sign_in_at),
    ultimo_acceso_en = greatest(coalesce(ultimo_acceso_en, au.last_sign_in_at), au.last_sign_in_at)
from auth.users au
where au.id = profiles.id
  and profiles.primer_acceso_en is null
  and au.last_sign_in_at is not null;
