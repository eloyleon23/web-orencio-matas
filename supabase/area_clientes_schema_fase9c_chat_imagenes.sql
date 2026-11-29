-- Área de Clientes — Fase 9 (iteración 4): imágenes en el chat
-- cliente ↔ comercial. Continuación de los SQL anteriores — pégalo
-- también entero en el SQL Editor. Idempotente.
--
-- Un mensaje de tipo 'imagen' guarda el archivo en el bucket de
-- Storage "chat-adjuntos" (privado, 5 MB máximo por archivo) bajo la
-- ruta "<cliente_id>/<archivo>"; "texto" pasa a ser un pie de foto
-- opcional para ese tipo de mensaje. Reutiliza exactamente la misma
-- regla de visibilidad que ya tiene el propio chat (puede_ver_cliente_,
-- Fase 9 iteración 1) para decidir quién puede subir o descargar cada
-- archivo — nadie ve ni sube adjuntos de un cliente que no podría ver
-- en el chat.

alter table public.chat_mensajes add column if not exists tipo text not null default 'texto';
alter table public.chat_mensajes add column if not exists adjunto_path text;

alter table public.chat_mensajes drop constraint if exists chat_mensajes_tipo_check;
alter table public.chat_mensajes
  add constraint chat_mensajes_tipo_check
  check (tipo in ('texto', 'imagen'));

alter table public.chat_mensajes drop constraint if exists chat_mensajes_texto_check;
alter table public.chat_mensajes
  add constraint chat_mensajes_texto_check
  check (
    (tipo = 'imagen' and adjunto_path is not null and length(texto) <= 4000)
    or
    (tipo = 'texto' and length(trim(texto)) > 0 and length(texto) <= 4000)
  );

comment on column public.chat_mensajes.tipo is
  '"texto": el texto es el mensaje. "imagen": adjunto_path señala el archivo en el bucket "chat-adjuntos" y texto es un pie de foto opcional (puede ir vacío).';
comment on column public.chat_mensajes.adjunto_path is
  'Ruta dentro del bucket de Storage "chat-adjuntos" — solo cuando tipo = ''imagen''. Formato: "<cliente_id>/<archivo>".';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-adjuntos', 'chat-adjuntos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update
  set file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

drop policy if exists "chat adjuntos: ve si puede ver el cliente" on storage.objects;
create policy "chat adjuntos: ve si puede ver el cliente"
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'chat-adjuntos' and public.puede_ver_cliente_(((storage.foldername(name))[1])::uuid));

drop policy if exists "chat adjuntos: sube si puede ver el cliente" on storage.objects;
create policy "chat adjuntos: sube si puede ver el cliente"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'chat-adjuntos' and public.puede_ver_cliente_(((storage.foldername(name))[1])::uuid));
