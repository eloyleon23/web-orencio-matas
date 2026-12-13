-- Área de Clientes — Fase 35 (13/12/2026), a petición explícita de
-- Eloy: "prevenir ataques... de fuerza bruta... en el área de
-- clientes... solo lo que puedas hacer por código" y que avise a
-- eloyleon23@gmail.com si se detecta un ataque junto con la solución
-- aplicada.
--
-- Hasta ahora index.html llamaba directamente a
-- cliente.auth.signInWithPassword() — cualquiera podía automatizar
-- intentos de contraseña sin ningún límite propio de esta aplicación
-- (más allá de lo que ya haga Supabase por su cuenta, que no se toca
-- aquí: Eloy pidió explícitamente que esto fuera solo por código).
-- Ahora index.html pasa por la Edge Function login-seguro, que lleva
-- la cuenta de intentos fallidos en esta tabla y bloquea temporalmente
-- un email tras varios fallos seguidos.
--
-- Esta tabla NUNCA se lee ni se escribe desde el navegador: RLS
-- activado sin ninguna política, así que ni "anon" ni "authenticated"
-- pueden tocarla directamente (solo la Edge Function, con la
-- service role key, que siempre salta RLS). Pégalo entero en el SQL
-- Editor, en demo y luego en producción. Idempotente.

create table if not exists public.intentos_login_fallidos (
  email text primary key,
  intentos int not null default 0,
  ultimo_intento_en timestamptz not null default now(),
  bloqueado_hasta timestamptz,
  aviso_enviado_en timestamptz
);

comment on table public.intentos_login_fallidos is
  'Fase 35 — contador de intentos fallidos de login por email, para el bloqueo por fuerza bruta de login-seguro (Edge Function). Gestionada ÚNICAMENTE por esa función con la service role key: RLS activado sin políticas, anon/authenticated no tienen ningún acceso.';

alter table public.intentos_login_fallidos enable row level security;
