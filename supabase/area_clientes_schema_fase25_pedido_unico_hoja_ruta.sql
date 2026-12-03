-- Área de Clientes — Fase 25: un pedido no puede estar en más de una
-- hoja de ruta activa a la vez. Continuación de los SQL anteriores —
-- pégalo también entero en el SQL Editor. Idempotente.
--
-- La interfaz (gestion/pedidos.html y gestion/calendario.html) ya
-- evita ofrecer un pedido que esté en otra hoja de ruta activa, pero
-- esto añade la misma regla a nivel de base de datos — por si dos
-- personas de almacén/comercial lo intentan a la vez desde dos
-- pestañas distintas. Una hoja de ruta "eliminada" (baja lógica,
-- fase 24) no cuenta: sus líneas no bloquean nada, el pedido queda
-- libre para ir a otra.

create or replace function public.evitar_pedido_duplicado_en_hoja_ruta_()
returns trigger
language plpgsql
as $$
declare
  ya_asociado boolean;
begin
  if new.pedido_id is not null then
    select exists (
      select 1
      from public.hoja_ruta_lineas l
      join public.hojas_ruta h on h.id = l.hoja_ruta_id
      where l.pedido_id = new.pedido_id
        and h.activo = true
        and l.id <> new.id
        and l.hoja_ruta_id <> new.hoja_ruta_id
    ) into ya_asociado;
    if ya_asociado then
      raise exception 'Este pedido ya está asociado a otra hoja de ruta activa.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists hoja_ruta_lineas_evitar_pedido_duplicado on public.hoja_ruta_lineas;
create trigger hoja_ruta_lineas_evitar_pedido_duplicado
  before insert or update on public.hoja_ruta_lineas
  for each row execute function public.evitar_pedido_duplicado_en_hoja_ruta_();
