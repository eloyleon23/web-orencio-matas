-- Área de Clientes — Fase 18 (Bloque 7: seguridad y privacidad) —
-- primer/último acceso real por cuenta (para saber si está pendiente
-- de activar) y un historial de inicios de sesión, visible solo para
-- administrador en gestion/usuarios.html y la nueva gestion/accesos.html.
-- Continuación de los SQL anteriores — pégalo también entero en el SQL
-- Editor. Idempotente.

-- ── 1. Primer/último acceso REAL de cada cuenta ──────────────────────
-- "clientes.ultimo_acceso" (Fase 3b/15) es por EMPRESA, no por cuenta
-- — aquí hace falta por cuenta individual (incluye gestión, no solo
-- clientes), y sobre todo saber si todavía no ha entrado nunca: eso es
-- lo que distingue "pendiente de activar" de "activo". Nunca se marca
-- en una simulación (se llama solo desde index.html, tras un login
-- real con contraseña).
alter table public.profiles add column if not exists primer_acceso_en timestamptz;
alter table public.profiles add column if not exists ultimo_acceso_en timestamptz;

comment on column public.profiles.primer_acceso_en is
  'Momento del primer inicio de sesión real de ESTA cuenta (nunca una simulación). Sigue siendo null mientras la invitación está pendiente de activar — es lo que distingue el estado "Pendiente de activar" de "Activo" en gestion/usuarios.html.';
comment on column public.profiles.ultimo_acceso_en is
  'Momento del último inicio de sesión real de esta cuenta.';

-- ── 2. Historial de accesos — reutiliza "registro_actividad" (Fase 13)
-- con un tipo nuevo, en vez de crear una tabla aparte ──────────────────
alter table public.registro_actividad drop constraint if exists registro_actividad_tipo_check;
alter table public.registro_actividad add constraint registro_actividad_tipo_check
  check (tipo in (
    'pedido_estado', 'pedido_seguimiento', 'cliente_comercial', 'cliente_activo', 'usuario_activo', 'acceso'
  ));

-- La política de Fase 13 da acceso de lectura a todo el registro según
-- el rol, sin distinguir tipo — para "acceso" hace falta más
-- restrictivo (solo administrador, ni siquiera oficina/almacén/
-- comercial, que sí ven el resto): se reescribe añadiendo esa
-- excepción, el resto de tipos se comporta exactamente igual que antes.
drop policy if exists "gestión ve el registro de actividad" on public.registro_actividad;
create policy "gestión ve el registro de actividad"
  on public.registro_actividad
  for select
  to authenticated
  using (
    case when tipo = 'acceso' then public.rol_actual_() = 'administrador'
    else (
      public.rol_actual_() in ('administrador', 'oficina', 'almacen')
      or (
        public.rol_actual_() = 'comercial'
        and (
          cliente_id in (select id from public.clientes where comercial_id = auth.uid())
          or usuario_id = auth.uid()
        )
      )
    ) end
  );

-- ── 3. registrar_acceso_() — llamada una vez por login real ──────────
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

  insert into public.registro_actividad (tipo, usuario_id, actor_id)
    values ('acceso', auth.uid(), auth.uid());
end;
$$;

comment on function public.registrar_acceso_ is
  'Llamada desde index.html justo tras un inicio de sesión real con contraseña (nunca desde una simulación): marca el primer/último acceso de ESTA cuenta y añade una fila al historial de accesos.';

grant execute on function public.registrar_acceso_() to authenticated;
