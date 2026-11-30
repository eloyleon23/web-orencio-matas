-- Área de Clientes — Fase 9 (iteración 2): editar/eliminar mensajes y
-- citar un mensaje para responder sobre él. Continuación de
-- area_clientes_schema_fase9_chat_basico.sql — pégalo también entero
-- en el SQL Editor. Idempotente.
--
-- "Eliminar" es baja lógica (eliminado_en) — nunca se borra la fila:
-- así las citas a ese mensaje y los registros de lectura ya hechos
-- siguen teniendo sentido, solo que el texto deja de mostrarse (lo
-- sustituye "Mensaje eliminado" en la interfaz).

alter table public.chat_mensajes
  add column if not exists editado_en timestamptz,
  add column if not exists eliminado_en timestamptz,
  add column if not exists cita_id uuid references public.chat_mensajes(id) on delete set null;

comment on column public.chat_mensajes.editado_en is 'Cuándo se editó por última vez (null = nunca editado).';
comment on column public.chat_mensajes.eliminado_en is 'Baja lógica — null = visible. El texto no se borra, solo se deja de mostrar.';
comment on column public.chat_mensajes.cita_id is 'Mensaje al que responde este, si se citó alguno (de la misma conversación).';

drop policy if exists "autor edita o elimina su propio mensaje" on public.chat_mensajes;
create policy "autor edita o elimina su propio mensaje"
  on public.chat_mensajes
  for update
  to authenticated
  using (autor_id = auth.uid())
  with check (autor_id = auth.uid());
