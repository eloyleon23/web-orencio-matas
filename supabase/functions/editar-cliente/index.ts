// Edge Function: editar los parámetros de un cliente ya existente
// (ficha + perfil) desde el panel de gestión.
//
// Hace falta el service_role porque "nombre"/"apellidos" viven en
// "profiles", y ahí la RLS solo deja actualizar la fila propia o, si
// no, a un administrador (ver area_clientes_schema.sql /
// area_clientes_schema_fase5f_usuarios_y_cierre.sql) — un comercial u
// oficina editando la ficha de SU cliente no podría tocar esos dos
// campos de otra forma. Email e id nunca se tocan aquí — ni siquiera
// se leen del cuerpo de la petición.
//
// Cómo desplegarla (una vez, desde un equipo con Supabase CLI):
//   supabase link --project-ref ptuwaqfrphmsmaadedta
//   supabase functions deploy editar-cliente
//
// La llama el panel de gestión (area-clientes/gestion/clientes.html)
// pasando el JWT de quien ha iniciado sesión (comercial/oficina/
// administrador) y el cliente_id a editar.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const CABECERAS_CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function responder(cuerpo: unknown, status = 200) {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { ...CABECERAS_CORS, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CABECERAS_CORS });
  if (req.method !== 'POST') return responder({ error: 'Método no permitido' }, 405);

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
  const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  const cabeceraAuth = req.headers.get('Authorization') || '';
  const token = cabeceraAuth.replace(/^Bearer\s+/i, '');
  if (!token) return responder({ error: 'Falta autenticación' }, 401);

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  const { data: datosUsuario, error: errorToken } = await admin.auth.getUser(token);
  if (errorToken || !datosUsuario?.user) return responder({ error: 'Sesión no válida' }, 401);
  const llamanteId = datosUsuario.user.id;

  const { data: perfilLlamante, error: errorPerfil } = await admin
    .from('profiles')
    .select('rol')
    .eq('id', llamanteId)
    .single();

  if (errorPerfil || !perfilLlamante) return responder({ error: 'No se ha encontrado el perfil del usuario' }, 403);
  if (!['comercial', 'oficina', 'administrador'].includes(perfilLlamante.rol)) {
    return responder({ error: 'Solo comerciales, oficina o administradores pueden editar clientes' }, 403);
  }

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = await req.json();
  } catch {
    return responder({ error: 'JSON inválido' }, 400);
  }

  const clienteId = String(cuerpo.cliente_id || '').trim();
  if (!clienteId) return responder({ error: 'Falta cliente_id' }, 400);

  const { data: fichaActual, error: errorFicha } = await admin
    .from('clientes')
    .select('id, comercial_id')
    .eq('id', clienteId)
    .maybeSingle();
  if (errorFicha || !fichaActual) return responder({ error: 'Cliente no encontrado' }, 404);

  // Un comercial solo puede editar sus propios clientes asignados —
  // mismo criterio que ya aplica la RLS de "clientes" para el resto de
  // operaciones.
  if (perfilLlamante.rol === 'comercial' && fichaActual.comercial_id !== llamanteId) {
    return responder({ error: 'Este cliente no está asignado a tu cartera' }, 403);
  }

  const nombre = String(cuerpo.nombre || '').trim();
  const apellidos = String(cuerpo.apellidos || '').trim();
  if (!nombre || !apellidos) return responder({ error: 'Nombre y apellidos son obligatorios' }, 400);

  const empresa = cuerpo.empresa ? String(cuerpo.empresa).trim() : null;
  const telefono = cuerpo.telefono ? String(cuerpo.telefono).trim() : null;
  const crmId = cuerpo.crm_id ? String(cuerpo.crm_id).trim() : null;
  const direccionCalle = cuerpo.direccion_calle ? String(cuerpo.direccion_calle).trim() : null;
  const direccionCp = cuerpo.direccion_cp ? String(cuerpo.direccion_cp).trim() : null;
  const direccionPoblacion = cuerpo.direccion_poblacion ? String(cuerpo.direccion_poblacion).trim() : null;

  // Solo oficina/administrador pueden reasignar el comercial — un
  // comercial editando su propio cliente no puede "regalárselo" a
  // otro comercial desde este formulario.
  const datosClientes: Record<string, unknown> = {
    empresa, telefono, crm_id: crmId,
    direccion_calle: direccionCalle, direccion_cp: direccionCp, direccion_poblacion: direccionPoblacion,
  };
  if (['oficina', 'administrador'].includes(perfilLlamante.rol) && cuerpo.comercial_id) {
    datosClientes.comercial_id = String(cuerpo.comercial_id);
  }

  const { error: errorPerfilUpd } = await admin
    .from('profiles')
    .update({ nombre, apellidos })
    .eq('id', clienteId);
  if (errorPerfilUpd) return responder({ error: 'No se ha podido guardar el nombre: ' + errorPerfilUpd.message }, 500);

  const { error: errorClientesUpd } = await admin
    .from('clientes')
    .update(datosClientes)
    .eq('id', clienteId);
  if (errorClientesUpd) return responder({ error: 'No se ha podido guardar la ficha: ' + errorClientesUpd.message }, 500);

  // Registro de actividad: esta Edge Function usa la service role (hace
  // falta para poder tocar profiles.nombre/apellidos), así que el
  // trigger de la BBDD no puede ver quién llama (auth.uid() sería
  // null) — lo registra aquí, que sí lo conoce.
  if (
    typeof datosClientes.comercial_id === 'string'
    && datosClientes.comercial_id !== fichaActual.comercial_id
  ) {
    await admin.from('registro_actividad').insert({
      tipo: 'cliente_comercial',
      cliente_id: clienteId,
      actor_id: llamanteId,
      detalle: { de: fichaActual.comercial_id, a: datosClientes.comercial_id },
    });
  }

  return responder({ ok: true });
});
