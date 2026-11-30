-- Área de Clientes — Fase 9 (iteración 5, última): mensajes de audio
-- en el chat cliente ↔ comercial. Continuación de los SQL
-- anteriores — pégalo también entero en el SQL Editor. Idempotente.
--
-- Reutiliza el mismo bucket privado "chat-adjuntos" que ya usan las
-- imágenes (Fase 9c) — mismas políticas de Storage, solo se amplía
-- qué tipos de archivo admite y el tamaño máximo (un audio corto pesa
-- más que una foto comprimida).

alter table public.chat_mensajes drop constraint if exists chat_mensajes_tipo_check;
alter table public.chat_mensajes
  add constraint chat_mensajes_tipo_check
  check (tipo in ('texto', 'imagen', 'audio'));

alter table public.chat_mensajes drop constraint if exists chat_mensajes_texto_check;
alter table public.chat_mensajes
  add constraint chat_mensajes_texto_check
  check (
    (tipo in ('imagen', 'audio') and adjunto_path is not null and length(texto) <= 4000)
    or
    (tipo = 'texto' and length(trim(texto)) > 0 and length(texto) <= 4000)
  );

comment on column public.chat_mensajes.tipo is
  '"texto": el texto es el mensaje. "imagen"/"audio": adjunto_path señala el archivo en el bucket "chat-adjuntos" y texto es un pie de foto opcional (puede ir vacío).';

update storage.buckets
  set file_size_limit = 8388608,
      allowed_mime_types = array[
        'image/jpeg', 'image/png', 'image/webp', 'image/gif',
        'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav'
      ]
  where id = 'chat-adjuntos';
