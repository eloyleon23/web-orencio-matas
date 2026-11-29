-- Área de Clientes — Fase 9 (ajuste posterior): al eliminar un
-- mensaje de chat con imagen o audio, borrar también el archivo del
-- bucket "chat-adjuntos" en vez de dejarlo huérfano para siempre.
-- Continuación de los SQL anteriores — pégalo también entero en el
-- SQL Editor. Idempotente.
--
-- Falta solo el permiso de borrado en Storage (subir y ver ya se
-- concedieron en la Fase 9c) — restringido al propio autor del
-- mensaje, igual que ya puede editar/eliminar el mensaje en sí
-- (política "autor edita o elimina su propio mensaje", Fase 9b).

drop policy if exists "chat adjuntos: borra si es su propio mensaje" on storage.objects;
create policy "chat adjuntos: borra si es su propio mensaje"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'chat-adjuntos'
    and exists (
      select 1 from public.chat_mensajes m
      where m.adjunto_path = storage.objects.name and m.autor_id = auth.uid()
    )
  );
