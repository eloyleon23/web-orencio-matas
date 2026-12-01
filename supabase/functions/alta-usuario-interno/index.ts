// Edge Function: alta de un usuario interno (comercial, almacén o
// administrador) en el Área de Clientes — solo administrador puede
// llamarla. Mismo patrón que alta-cliente (Admin API vía
// service_role), pero sin crear fila en "clientes": estos usuarios no
// son clientes.
//
// Cómo desplegarla (una vez, desde un equipo con Supabase CLI):
//   supabase link --project-ref ptuwaqfrphmsmaadedta
//   supabase functions deploy alta-usuario-interno
//
// La llama area-clientes/gestion/usuarios.html pasando el JWT del
// administrador autenticado.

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

const ROLES_INTERNOS = ['comercial', 'almacen', 'oficina', 'administrador'];

// Aviso al correo general de la empresa con el alta de un usuario
// interno nuevo (Fase 21, 1/12/2026) — mismo criterio que
// avisarAltaCliente_ en alta-cliente/index.ts: nunca bloquea el alta
// si el correo falla o está desactivado en Configuración.
function escapeHtml_(valor: unknown): string {
  return String(valor ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
const ETIQUETAS_ROL_: Record<string, string> = {
  comercial: 'Comercial', almacen: 'Almacén', oficina: 'Oficina', administrador: 'Administrador',
};
async function avisarAltaUsuario_(
  admin: ReturnType<typeof createClient>,
  datos: { email: string; nombre: string; apellidos: string; rol: string }
): Promise<void> {
  try {
    const BREVO_API_KEY = Deno.env.get('BREVO_API_KEY');
    const EMAIL_REMITENTE = Deno.env.get('PEDIDOS_EMAIL_REMITENTE');
    const EMAIL_DESTINO = Deno.env.get('PEDIDOS_EMAIL_DESTINO');
    if (!BREVO_API_KEY || !EMAIL_REMITENTE || !EMAIL_DESTINO) return;

    const { data: config } = await admin
      .from('configuracion_notificaciones')
      .select('notificaciones_email, notificaciones_email_detalle')
      .eq('id', 1)
      .maybeSingle();
    const notifEmail = config?.notificaciones_email !== false;
    const detalle = (config?.notificaciones_email_detalle || {}) as Record<string, boolean>;
    if (!notifEmail || detalle.alta_usuario === false) return;

    const html =
      '<div style="background:#f1f5f9; padding:28px 12px; font-family:Arial,sans-serif;">' +
      '<div style="max-width:560px; margin:0 auto; background:#ffffff; border-radius:12px; overflow:hidden; box-shadow:0 2px 10px rgba(15,23,42,0.08);">' +
      '<div style="padding:28px; color:#1e293b; font-size:15px; line-height:1.6;">' +
      '<h2 style="margin:0 0 14px; font-size:19px;">Nuevo usuario interno dado de alta</h2>' +
      '<p style="margin:0;"><strong>Nombre:</strong> ' + escapeHtml_(datos.nombre + ' ' + datos.apellidos) + '</p>' +
      '<p style="margin:0;"><strong>Email:</strong> ' + escapeHtml_(datos.email) + '</p>' +
      '<p style="margin:0;"><strong>Rol:</strong> ' + escapeHtml_(ETIQUETAS_ROL_[datos.rol] || datos.rol) + '</p>' +
      '</div></div></div>';

    await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-key': BREVO_API_KEY },
      body: JSON.stringify({
        sender: { name: 'Orencio Matas y Hnos — Área de Clientes', email: EMAIL_REMITENTE },
        to: EMAIL_DESTINO.split(',').map((e) => e.trim()).filter(Boolean).map((email) => ({ email })),
        subject: 'Nuevo usuario interno dado de alta — ' + datos.nombre + ' ' + datos.apellidos,
        htmlContent: html,
      }),
    });
  } catch (e) {
    console.warn('No se ha podido avisar del alta del usuario interno:', e);
  }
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
  if (perfilLlamante.rol !== 'administrador') {
    return responder({ error: 'Solo un administrador puede dar de alta usuarios internos' }, 403);
  }

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = await req.json();
  } catch {
    return responder({ error: 'JSON inválido' }, 400);
  }

  const email = String(cuerpo.email || '').trim().toLowerCase();
  const nombre = String(cuerpo.nombre || '').trim();
  const apellidos = String(cuerpo.apellidos || '').trim();
  const rol = String(cuerpo.rol || '').trim();

  if (!email || !nombre || !apellidos) {
    return responder({ error: 'Email, nombre y apellidos son obligatorios' }, 400);
  }
  if (!ROLES_INTERNOS.includes(rol)) {
    return responder({ error: 'Rol no válido — tiene que ser comercial, almacen o administrador' }, 400);
  }

  const { data: existente } = await admin
    .from('profiles')
    .select('id')
    .eq('email', email)
    .maybeSingle();

  if (existente) {
    return responder({ error: 'Ya existe una cuenta con ese email' }, 409);
  }

  // Igual que en alta-cliente: el "redirect_to" lo manda ya resuelto el
  // navegador que llama, para que el enlace del correo apunte siempre
  // al entorno correcto (preview hoy, producción el día de mañana).
  const redirectTo = cuerpo.redirect_to ? String(cuerpo.redirect_to) : undefined;

  const { data: altaAuth, error: errorAlta } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { rol, nombre, apellidos },
    redirectTo,
  });

  if (errorAlta || !altaAuth?.user) {
    return responder({ error: 'No se ha podido crear el usuario: ' + (errorAlta?.message || 'error desconocido') }, 500);
  }

  await avisarAltaUsuario_(admin, { email, nombre, apellidos, rol });

  return responder({ ok: true, id: altaAuth.user.id });
});
