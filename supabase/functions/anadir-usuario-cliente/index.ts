// Edge Function: añade un usuario de acceso ADICIONAL a un cliente
// (empresa) ya existente — Fase 15 (Bloque 3). A diferencia de
// "alta-cliente" (que crea una empresa nueva), esta nunca crea una
// fila en "clientes": solo un nuevo usuario de Auth con
// profiles.cliente_id apuntando a la empresa ya existente, para que
// varios empleados de la misma empresa puedan entrar cada uno con su
// propio login y compartir catálogo/precios/pedidos/chat.
//
// Necesita el service_role key (Admin API de Auth) — igual que
// alta-cliente.
//
// Cómo desplegarla (una vez, desde un equipo con Supabase CLI):
//   supabase link --project-ref ptuwaqfrphmsmaadedta
//   supabase functions deploy anadir-usuario-cliente
//
// La llama el panel de gestión (area-clientes/gestion/clientes.html)
// pasando el JWT del comercial/oficina/administrador autenticado.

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
    return responder({ error: 'Solo comerciales, oficina o administradores pueden añadir usuarios a un cliente' }, 403);
  }

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = await req.json();
  } catch {
    return responder({ error: 'JSON inválido' }, 400);
  }

  const clienteId = String(cuerpo.cliente_id || '').trim();
  const email = String(cuerpo.email || '').trim().toLowerCase();
  const nombre = String(cuerpo.nombre || '').trim();
  const apellidos = String(cuerpo.apellidos || '').trim();
  if (!clienteId || !email || !nombre || !apellidos) {
    return responder({ error: 'Faltan cliente_id, email, nombre o apellidos' }, 400);
  }

  const { data: fichaCliente, error: errorFicha } = await admin
    .from('clientes')
    .select('id, comercial_id')
    .eq('id', clienteId)
    .maybeSingle();
  if (errorFicha || !fichaCliente) return responder({ error: 'Cliente no encontrado' }, 404);

  // Un comercial solo puede añadir usuarios a sus propios clientes
  // asignados — mismo criterio que ya aplica el resto de operaciones
  // sobre "clientes".
  if (perfilLlamante.rol === 'comercial' && fichaCliente.comercial_id !== llamanteId) {
    return responder({ error: 'Este cliente no está asignado a tu cartera' }, 403);
  }

  const { data: existente } = await admin
    .from('profiles')
    .select('id')
    .eq('email', email)
    .maybeSingle();
  if (existente) {
    return responder({ error: 'Ya existe una cuenta con ese email' }, 409);
  }

  const redirectTo = cuerpo.redirect_to ? String(cuerpo.redirect_to) : undefined;

  // El trigger on_auth_user_created_area_clientes (Fase 15) ya deja
  // "cliente_id" puesto desde los metadatos — no hace falta un UPDATE
  // aparte después de crear el usuario.
  const { data: altaAuth, error: errorAlta } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { rol: 'cliente', nombre, apellidos, cliente_id: clienteId },
    redirectTo,
  });

  if (errorAlta || !altaAuth?.user) {
    return responder({ error: 'No se ha podido crear el usuario: ' + (errorAlta?.message || 'error desconocido') }, 500);
  }

  return responder({ ok: true, id: altaAuth.user.id });
});
