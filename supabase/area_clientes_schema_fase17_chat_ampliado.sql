-- Área de Clientes — Fase 17 (Bloque 5 de la hoja de ruta): chat
-- ampliado — adjuntar documentos (PDF/Word/Excel), compartir un
-- pedido concreto y enviar la referencia de un producto. Continuación
-- de los SQL anteriores — pégalo también entero en el SQL Editor.
-- Idempotente.

-- ── 1. Documentos (PDF/Word/Excel) ───────────────────────────────────
-- Mismo bucket privado "chat-adjuntos" que ya usan imagen/audio
-- (Fase 9c/9d) — solo se ampliá qué tipos admite. A diferencia de
-- imagen/audio, aquí SÍ hace falta guardar el nombre original del
-- archivo (nadie reconoce un documento por su UUID aleatorio).
alter table public.chat_mensajes add column if not exists adjunto_nombre_original text;
comment on column public.chat_mensajes.adjunto_nombre_original is
  'Nombre original del archivo subido — solo para tipo=''documento'' (imagen/audio no lo necesitan, no se muestran por su nombre de archivo).';

-- ── 2. Compartir un pedido concreto ──────────────────────────────────
alter table public.chat_mensajes add column if not exists pedido_id uuid references public.propuestas_pedido(id) on delete set null;
comment on column public.chat_mensajes.pedido_id is
  'Solo para tipo=''pedido'': qué pedido se comparte en este mensaje. Quien lo lea solo verá su información real si de verdad puede ver ese pedido (misma RLS de "propuestas_pedido" de siempre) — si no, la tarjeta se queda vacía/"no encontrado", nunca un error.';

-- ── 3. Referencia de producto (manual — no hay catálogo accesible
-- desde el chat, que vive tanto en el panel de gestión como en el
-- área de cliente) ───────────────────────────────────────────────────
-- "texto" guarda un JSON {"ref": "...", "nombre": "..."} cuando
-- tipo='producto' — se parsea en el frontend, nunca se interpreta en
-- la base de datos.

alter table public.chat_mensajes drop constraint if exists chat_mensajes_tipo_check;
alter table public.chat_mensajes
  add constraint chat_mensajes_tipo_check
  check (tipo in ('texto', 'imagen', 'audio', 'documento', 'producto', 'pedido'));

alter table public.chat_mensajes drop constraint if exists chat_mensajes_texto_check;
alter table public.chat_mensajes
  add constraint chat_mensajes_texto_check
  check (
    (tipo in ('imagen', 'audio') and adjunto_path is not null and length(texto) <= 4000)
    or (tipo = 'documento' and adjunto_path is not null and adjunto_nombre_original is not null and length(texto) <= 4000)
    or (tipo = 'producto' and length(trim(texto)) > 0 and length(texto) <= 4000)
    or (tipo = 'pedido' and pedido_id is not null and length(texto) <= 4000)
    or (tipo = 'texto' and length(trim(texto)) > 0 and length(texto) <= 4000)
  );

comment on column public.chat_mensajes.tipo is
  '"texto": el texto es el mensaje. "imagen"/"audio"/"documento": adjunto_path señala el archivo en el bucket "chat-adjuntos" (y "documento" guarda además el nombre original); texto es un pie opcional. "producto": texto guarda un JSON {ref, nombre} (sin precio real, puede variar por cliente). "pedido": pedido_id señala el pedido compartido; texto es un pie opcional.';

update storage.buckets
  set file_size_limit = 10485760,
      allowed_mime_types = array[
        'image/jpeg', 'image/png', 'image/webp', 'image/gif',
        'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav',
        'application/pdf', 'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      ]
  where id = 'chat-adjuntos';
