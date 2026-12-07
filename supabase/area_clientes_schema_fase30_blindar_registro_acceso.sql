-- Área de Clientes — Fase 30: blinda registrar_acceso_() para que un
-- fallo al escribir el historial de accesos NUNCA pueda impedir que se
-- marque primer_acceso_en/ultimo_acceso_en. Pégalo entero en el SQL
-- Editor. Idempotente.
--
-- Bug real reportado por Eloy (4/12/2026): varios usuarios internos
-- nuevos (comercial/administrador) entraron de verdad, cambiaron su
-- contraseña y usaron el panel con normalidad, pero seguían saliendo
-- "Pendiente de activar" en gestion/usuarios.html.
--
-- Causa más probable: registrar_acceso_() (Fase 18) hace, en una sola
-- transacción, (1) el UPDATE que marca primer_acceso_en/ultimo_acceso_en
-- y (2) un INSERT en registro_actividad con tipo='acceso' — pero esa
-- restricción de la tabla ("registro_actividad_tipo_check") no
-- empezaba a aceptar 'acceso' hasta esa misma Fase 18. Si por lo que
-- sea el INSERT llega a fallar (esa restricción desactualizada, o
-- cualquier otro problema futuro), TODA la función se deshace — el
-- UPDATE incluido — y como el frontend llama a esta función con
-- try/catch silencioso (nunca debe bloquear el login), el fallo pasa
-- completamente desapercibido: la cuenta se queda "Pendiente de
-- activar" para siempre aunque el usuario ya esté entrando con
-- normalidad.
--
-- Esta migración:
--   1. Vuelve a asegurar (por si acaso) que la restricción acepta
--      'acceso' — ya se hacía en Fase 18, aquí es solo cinturón y
--      tirantes, no hace daño repetirlo.
--   2. Reescribe registrar_acceso_() para que el INSERT del historial
--      vaya en su propio bloque con manejo de excepción: si falla por
--      lo que sea, se ignora y la función sigue — el UPDATE de
--      primer_acceso_en/ultimo_acceso_en YA se hizo antes y queda
--      guardado pase lo que pase después.

alter table public.registro_actividad drop constraint if exists registro_actividad_tipo_check;
alter table public.registro_actividad add constraint registro_actividad_tipo_check
  check (tipo in (
    'pedido_estado', 'pedido_seguimiento', 'cliente_comercial', 'cliente_activo', 'usuario_activo', 'acceso'
  ));

create or replace function public.registrar_acceso_()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
    set primer_acceso_en = coalesce(primer_acceso_en, now()),
        ultimo_acceso_en = now()
    where id = auth.uid();

  -- Lo de abajo es solo auditoría — nunca debe poder deshacer el
  -- UPDATE de arriba, que es lo que de verdad importa para que la
  -- cuenta deje de aparecer "Pendiente de activar".
  begin
    insert into public.registro_actividad (tipo, usuario_id, actor_id)
      values ('acceso', auth.uid(), auth.uid());
  exception when others then
    null;
  end;
end;
$$;
