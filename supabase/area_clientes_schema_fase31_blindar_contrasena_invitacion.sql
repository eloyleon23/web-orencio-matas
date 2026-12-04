-- Área de Clientes — Fase 31: impide que el enlace de invitación o de
-- recuperación deje entrar a la aplicación sin haber fijado antes la
-- contraseña. Continuación de los SQL anteriores — pégalo también
-- entero en el SQL Editor. Idempotente.
--
-- Bug real reportado por Eloy (4/12/2026): a un cliente se le dio de
-- alta; el enlace del correo para fijar la contraseña le daba error al
-- cargar; tras marcar su email como validado a mano, ese mismo enlace
-- le dejó entrar a la aplicación sin pedirle contraseña nunca.
--
-- Causa real (no depende de marcar nada a mano, pasaría igual sin
-- tocar profiles): supabase-js detecta solo el token del enlace de
-- invitación/recuperación (detectSessionInUrl, activado por defecto) y
-- deja ya una sesión real ACTIVA en cuanto se abre el enlace — antes
-- de que la persona escriba ninguna contraseña. index.html, app.html y
-- el resto de páginas, en cuanto ven una sesión activa, dejaban pasar
-- directamente sin comprobar que de verdad se hubiera llegado a fijar
-- una contraseña. Si ese enlace se reabre, se reenvía, o el correo lo
-- abre en otra pestaña/dispositivo, la sesión queda "dentro" sin que
-- exista contraseña real — y el error al cargar la página (frecuente
-- con un enlace de un solo uso ya consumido, o con el dominio de
-- redirección sin dar de alta en Supabase) es justo lo que deja a la
-- persona a medias en ese estado.
--
-- Esta migración añade una marca explícita de "esta cuenta ya fijó su
-- contraseña de verdad", que se comprueba (assets/supabase-client.js,
-- exigirSesionAreaClientes_) antes de dar acceso a CUALQUIER página de
-- la aplicación — si no está fijada, se cierra la sesión y se manda a
-- establecer-contrasena.html en vez de dejar pasar.

alter table public.profiles
  add column if not exists contrasena_establecida boolean not null default false;

comment on column public.profiles.contrasena_establecida is
  'true en cuanto la cuenta fija su contraseña de verdad (invitación o recuperación) desde establecer-contrasena.html — hasta entonces, una sesión "detectada" desde el enlace del correo no basta para entrar a la aplicación (ver exigirSesionAreaClientes_).';

-- Backfill: cualquier cuenta que ya tenga primer_acceso_en es porque ya
-- ha entrado y usado la aplicación con normalidad — no tiene sentido
-- obligarla a pasar otra vez por fijar contraseña.
update public.profiles set contrasena_establecida = true
  where primer_acceso_en is not null and contrasena_establecida is false;

create or replace function public.marcar_contrasena_establecida_()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles set contrasena_establecida = true where id = auth.uid();
end;
$$;
