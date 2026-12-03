// Edge Function: simula el acceso de un usuario INTERNO (comercial/
// almacén/oficina/administrador) — hermana de simular-acceso (esa es
// para clientes). Solo un administrador puede llamarla, y es para
// poder validar qué ve exactamente otro usuario del equipo o
// diagnosticar un problema suyo, sin conocer ni reiniciar su
// contraseña: genera un enlace mágico de un solo uso vía la Admin API
// (requiere service_role, por eso vive aquí) y devuelve el token para
// que el frontend abra una sesión de ESE usuario en una pestaña
// aparte, con su propio almacenamiento — la sesión del administrador
// en su pestaña original no se toca en ningún momento (ver
// area-clientes/simular.html y supabase-client.js,
// resolverRolAreaClientesConSimulacion_).
//
// A diferencia de simular-acceso (de solo lectura salvo crear
// pedidos), aquí NO hay ningún bloqueo de acciones — es una sesión
// real de ese usuario, así que cualquier cosa que se haga durante la
// simulación queda registrada en BBDD como si la hubiera hecho esa
// persona. Se reutiliza la misma tabla de auditoría que la simulación
// de clientes ("simulaciones_acceso") — sus columnas ya son genéricas
// (referencian profiles(id), no la tabla "clientes").
//
// Despliegue: npx supabase functions deploy simular-acceso-interno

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

  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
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
  if (perfilLlamante.rol !== 'administrador') {
    return responder({ error: 'Solo un administrador puede simular el acceso de un usuario interno' }, 403);
  }

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = await req.json();
  } catch {
    return responder({ error: 'JSON inválido' }, 400);
  }

  const usuarioId = String(cuerpo.usuario_id || '');
  if (!usuarioId) return responder({ error: 'Falta usuario_id' }, 400);
  if (usuarioId === llamanteId) return responder({ error: 'No puedes simular tu propio acceso' }, 400);

  const { data: usuario, error: errorUsuario } = await admin
    .from('profiles')
    .select('email, nombre, apellidos, rol, activo')
    .eq('id', usuarioId)
    .single();

  if (errorUsuario || !usuario) return responder({ error: 'Usuario no encontrado' }, 404);
  if (usuario.rol === 'cliente') {
    return responder({ error: 'Para simular a un cliente usa la opción "Simular" del listado de Clientes' }, 400);
  }
  if (usuario.activo === false) return responder({ error: 'Esta cuenta está bloqueada — reactívala primero' }, 400);
  if (!usuario.email) return responder({ error: 'Este usuario no tiene email' }, 400);

  const { data: enlace, error: errorEnlace } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email: usuario.email,
  });

  if (errorEnlace || !enlace?.properties?.hashed_token) {
    return responder({ error: 'No se ha podido generar el acceso de simulación: ' + (errorEnlace?.message || 'error desconocido') }, 500);
  }

  // Registro de auditoría — siempre, pase lo que pase después en el
  // navegador. Si esto fallara no se entrega el token: sin registro,
  // no hay simulación.
  const { error: errorAuditoria } = await admin.from('simulaciones_acceso').insert({
    comercial_id: llamanteId,
    cliente_id: usuarioId,
    cliente_email: usuario.email,
  });

  if (errorAuditoria) {
    return responder({ error: 'No se ha podido registrar la simulación: ' + errorAuditoria.message }, 500);
  }

  return responder({
    ok: true,
    token_hash: enlace.properties.hashed_token,
    usuario_nombre: [usuario.nombre, usuario.apellidos].filter(Boolean).join(' '),
    usuario_rol: usuario.rol,
  });
});
