-- Área de Clientes — Fase 21: notificaciones por correo granulares (por
-- acción/estado, además del interruptor general) + configuración a
-- nivel de empresa para el correo general y el kill-switch de
-- clientes — a petición de Eloy (1/12/2026).
--
-- Cómo aplicarlo: pega este archivo entero en el SQL Editor del
-- proyecto de Supabase correspondiente y ejecútalo una vez. Es
-- idempotente.

-- ── 1. profiles: detalle por acción + auditoría de quién/cuándo ─────
-- "notificaciones_email" (ya existente, Fase 20) sigue siendo el
-- interruptor general de ESTE usuario — el más restrictivo: si está
-- en false, no importa lo que diga "notificaciones_email_detalle".
-- "notificaciones_email_detalle" guarda, por clave de acción (ver
-- claves en el código de cada Edge Function), si esa notificación en
-- concreto está habilitada (true, o ausente = por defecto habilitada)
-- o deshabilitada (false) para este usuario.
alter table public.profiles
  add column if not exists notificaciones_email_detalle jsonb not null default '{}'::jsonb;
alter table public.profiles
  add column if not exists notificaciones_email_actualizado_en timestamptz;
alter table public.profiles
  add column if not exists notificaciones_email_actualizado_por uuid references public.profiles(id);

comment on column public.profiles.notificaciones_email_detalle is
  'Preferencias finas de notificaciones por correo, por clave de acción/estado (p. ej. "pedido_recibido", "estado_entregada", "chat_mensaje", "pedido_nuevo"...). Una clave ausente equivale a true (habilitada). "notificaciones_email" sigue siendo el interruptor general y más restrictivo: en false, ignora todo esto.';

-- ── 2. configuracion_notificaciones: fila única con la configuración
--    a nivel de empresa (correo general + kill-switch de clientes) ──
create table if not exists public.configuracion_notificaciones (
  id                               int primary key default 1,
  notificaciones_email             boolean not null default true,
  notificaciones_email_detalle     jsonb not null default '{}'::jsonb,
  notificaciones_clientes_habilitadas boolean not null default true,
  actualizado_en                   timestamptz,
  actualizado_por                  uuid references public.profiles(id),
  constraint configuracion_notificaciones_fila_unica check (id = 1)
);

comment on table public.configuracion_notificaciones is
  'Fila única (id=1) con la configuración de notificaciones a nivel de empresa: el interruptor general y el detalle por acción del correo general (EMAIL_DESTINO en las Edge Functions), y el kill-switch "notificaciones_clientes_habilitadas" — el más restrictivo de todos: si está en false, ningún cliente recibe avisos por correo aunque tenga su propio interruptor en true.';

insert into public.configuracion_notificaciones (id) values (1)
  on conflict (id) do nothing;

alter table public.configuracion_notificaciones enable row level security;

drop policy if exists "administrador ve y edita la configuración de notificaciones" on public.configuracion_notificaciones;
create policy "administrador ve y edita la configuración de notificaciones"
  on public.configuracion_notificaciones
  for all
  to authenticated
  using (public.rol_actual_() = 'administrador')
  with check (public.rol_actual_() = 'administrador' and id = 1);
