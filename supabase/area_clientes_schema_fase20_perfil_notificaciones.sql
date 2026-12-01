-- Área de Clientes — Fase 20: página "Perfil" (gestión y cliente) +
-- interruptor de notificaciones por correo.
--
-- Cómo aplicarlo: pega este archivo entero en el SQL Editor del mismo
-- proyecto de Supabase ya usado para el resto del área de clientes y
-- ejecútalo una vez. Es idempotente.

alter table public.profiles
  add column if not exists notificaciones_email boolean not null default true;

comment on column public.profiles.notificaciones_email is
  'Si está en false, ninguna Edge Function (notificar-pedido, notificar-cambio-estado, chat-mensaje-email) le envía avisos por correo a este usuario — se sigue viendo todo igual dentro de la app, solo deja de llegar por email. Por defecto true (habilitado) para no cambiar el comportamiento de nadie que ya tuviera cuenta.';

-- Nada más que tocar en RLS: la política ya existente "actualizar el
-- propio perfil (solo nombre/apellidos)" (area_clientes_schema.sql)
-- permite ya cualquier columna del propio perfil salvo rol/activo,
-- que el trigger "proteger_campos_sensibles_perfil" (Fase 7) protege
-- aparte — notificaciones_email queda libre para que cada cual la
-- cambie desde su propia página de Perfil.
