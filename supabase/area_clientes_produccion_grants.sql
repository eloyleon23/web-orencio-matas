-- Área de Clientes — PRODUCCIÓN: permisos base que faltan en un
-- proyecto nuevo de Supabase.
--
-- Al crear un proyecto, Supabase normalmente deja ya configurado que
-- los roles "anon"/"authenticated" puedan tocar las tablas del
-- esquema "public" (la seguridad de verdad la pone RLS, no este
-- permiso — por eso, aunque "anon" tenga este permiso, sigue sin ver
-- nada salvo que una política se lo permita explícitamente). En este
-- proyecto en concreto, por lo que sea, ese permiso base no estaba —
-- confirmado comparando con el proyecto de demo (que SÍ lo tiene,
-- probado contra su misma clave pública): sin este script, cualquier
-- consulta devuelve "permission denied" antes incluso de llegar a
-- evaluar RLS.
--
-- Idempotente — ejecutarlo varias veces no hace nada raro.

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant all on all routines in schema public to anon, authenticated, service_role;

-- Para que las tablas/funciones que se añadan en MIGRACIONES FUTURAS
-- también tengan este permiso automáticamente, sin tener que repetir
-- este script cada vez.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on routines to anon, authenticated, service_role;
