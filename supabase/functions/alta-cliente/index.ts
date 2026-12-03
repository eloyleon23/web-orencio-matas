// Edge Function: alta individual de un cliente en el Área de Clientes.
//
// Necesita el service_role key (nunca expuesto en el frontend) para
// poder crear usuarios en Supabase Auth vía la Admin API — por eso
// esto vive en una función de servidor y no en el HTML. Supabase
// inyecta SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY automáticamente en
// el entorno de la función; no hace falta configurarlos a mano.
//
// Cómo desplegarla (una vez, desde un equipo con Supabase CLI):
//   supabase link --project-ref ptuwaqfrphmsmaadedta
//   supabase functions deploy alta-cliente
//
// La llama el panel de gestión (area-clientes/gestion/alta-cliente.html)
// pasando el JWT del comercial/administrador autenticado.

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

// Aviso al correo general de la empresa con el alta de un cliente
// nuevo (Fase 21, 1/12/2026 — antes esto no avisaba a nadie, solo
// mandaba el correo de invitación de Supabase al propio cliente).
// Reutiliza los MISMOS secretos que notificar-pedido (BREVO_API_KEY,
// PEDIDOS_EMAIL_REMITENTE, PEDIDOS_EMAIL_DESTINO) y respeta la
// configuración de notificaciones a nivel de empresa — nunca bloquea
// el alta si el correo falla o está desactivado.
function escapeHtml_(valor: unknown): string {
  return String(valor ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
async function avisarAltaCliente_(
  admin: ReturnType<typeof createClient>,
  datos: { email: string; nombre: string; apellidos: string; empresa: string | null; telefono: string | null; crmId: string | null; comercialId: string }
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
    if (!notifEmail || detalle.alta_cliente === false) return;

    const { data: perfilComercial } = await admin.from('profiles').select('nombre, apellidos').eq('id', datos.comercialId).maybeSingle();
    const nombreComercial = perfilComercial ? [perfilComercial.nombre, perfilComercial.apellidos].filter(Boolean).join(' ') : '—';

    const html =
      '<div style="background:#f1f5f9; padding:28px 12px; font-family:Arial,sans-serif;">' +
      '<div style="max-width:560px; margin:0 auto; background:#ffffff; border-radius:12px; overflow:hidden; box-shadow:0 2px 10px rgba(15,23,42,0.08);">' +
      '<div style="padding:28px; color:#1e293b; font-size:15px; line-height:1.6;">' +
      '<h2 style="margin:0 0 14px; font-size:19px;">Nuevo cliente dado de alta</h2>' +
      '<p style="margin:0;"><strong>Nombre:</strong> ' + escapeHtml_(datos.nombre + ' ' + datos.apellidos) + '</p>' +
      '<p style="margin:0;"><strong>Email:</strong> ' + escapeHtml_(datos.email) + '</p>' +
      (datos.empresa ? '<p style="margin:0;"><strong>Empresa:</strong> ' + escapeHtml_(datos.empresa) + '</p>' : '') +
      (datos.telefono ? '<p style="margin:0;"><strong>Teléfono:</strong> ' + escapeHtml_(datos.telefono) + '</p>' : '') +
      (datos.crmId ? '<p style="margin:0;"><strong>ID CRM/Sage:</strong> ' + escapeHtml_(datos.crmId) + '</p>' : '') +
      '<p style="margin:0;"><strong>Comercial asignado:</strong> ' + escapeHtml_(nombreComercial) + '</p>' +
      '</div></div></div>';

    await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-key': BREVO_API_KEY },
      body: JSON.stringify({
        sender: { name: 'Orencio Matas y Hnos — Área de Clientes', email: EMAIL_REMITENTE },
        to: EMAIL_DESTINO.split(',').map((e) => e.trim()).filter(Boolean).map((email) => ({ email })),
        subject: 'Nuevo cliente dado de alta — ' + datos.nombre + ' ' + datos.apellidos,
        htmlContent: html,
      }),
    });
  } catch (e) {
    console.warn('No se ha podido avisar del alta del cliente:', e);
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

  // Cliente con la clave de servicio: puede todo, así que primero
  // identificamos y validamos al llamante antes de hacer nada.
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
    return responder({ error: 'Solo comerciales, oficina o administradores pueden dar de alta clientes' }, 403);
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
  const empresa = cuerpo.empresa ? String(cuerpo.empresa).trim() : null;
  const telefono = cuerpo.telefono ? String(cuerpo.telefono).trim() : null;
  const crmId = cuerpo.crm_id ? String(cuerpo.crm_id).trim() : null;
  const direccionCalle = cuerpo.direccion_calle ? String(cuerpo.direccion_calle).trim() : null;
  const direccionCp = cuerpo.direccion_cp ? String(cuerpo.direccion_cp).trim() : null;
  const direccionPoblacion = cuerpo.direccion_poblacion ? String(cuerpo.direccion_poblacion).trim() : null;

  if (!email || !nombre || !apellidos) {
    return responder({ error: 'Email, nombre y apellidos son obligatorios' }, 400);
  }

  // Un comercial solo puede darse de alta clientes a sí mismo asignados;
  // oficina/administrador pueden asignar el cliente a cualquier comercial.
  let comercialId = llamanteId;
  if (['oficina', 'administrador'].includes(perfilLlamante.rol) && cuerpo.comercial_id) {
    comercialId = String(cuerpo.comercial_id);
  }

  // Verificación explícita de duplicado — a petición de Eloy, antes de
  // intentar crear nada.
  const { data: existente } = await admin
    .from('profiles')
    .select('id')
    .eq('email', email)
    .maybeSingle();

  if (existente) {
    return responder({ error: 'Ya existe una cuenta con ese email' }, 409);
  }

  // "redirect_to" lo manda ya resuelto el navegador que llama (p. ej.
  // la previsualización hoy, clientes.orenciomatas.es el día de
  // mañana) — así el enlace del correo apunta siempre al sitio
  // correcto sin tener que tocar esta función al cambiar de entorno.
  // Si por lo que sea no llega, cae en el Site URL configurado en el
  // propio proyecto de Supabase.
  const redirectTo = cuerpo.redirect_to ? String(cuerpo.redirect_to) : undefined;

  // Crea el usuario en Auth e, inmediatamente, envía el correo de
  // acceso de Supabase (enlace para fijar contraseña). El trigger
  // on_auth_user_created_area_clientes crea su fila en profiles solo.
  // IMPORTANTE: para que Supabase respete este "redirectTo" en vez de
  // caer en el Site URL por defecto, la URL de destino tiene que estar
  // en la lista de "Redirect URLs" permitidas (Authentication → URL
  // Configuration, en el panel de Supabase).
  const { data: altaAuth, error: errorAlta } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { rol: 'cliente', nombre, apellidos },
    redirectTo,
  });

  if (errorAlta || !altaAuth?.user) {
    return responder({ error: 'No se ha podido crear el usuario: ' + (errorAlta?.message || 'error desconocido') }, 500);
  }

  const nuevoId = altaAuth.user.id;

  const { error: errorClientes } = await admin.from('clientes').insert({
    id: nuevoId,
    comercial_id: comercialId,
    crm_id: crmId,
    empresa,
    telefono,
    direccion_calle: direccionCalle,
    direccion_cp: direccionCp,
    direccion_poblacion: direccionPoblacion,
  });

  if (errorClientes) {
    // El usuario de Auth ya se creó — no lo deshacemos automáticamente
    // (podría haber recibido ya el correo); se informa del fallo para
    // completar la ficha a mano desde el panel.
    return responder({
      error: 'Usuario creado pero no se ha podido guardar su ficha de cliente: ' + errorClientes.message,
      id: nuevoId,
    }, 500);
  }

  // "profiles.cliente_id" (Fase 15, multiusuario) — para el contacto
  // ORIGINAL de una empresa nueva vale lo mismo que su propio id (el
  // de "clientes" de arriba), pero ese id no existe todavía cuando se
  // llama a "inviteUserByEmail" (lo genera Auth en ese mismo momento),
  // así que no se puede meter en sus metadatos como si fuera un alta
  // de usuario ADICIONAL (ver anadir-usuario-cliente, que sí conoce
  // de antemano el cliente_id de la empresa ya existente). Hace falta
  // este UPDATE aparte — bug real visto en producción el 3/12/2026:
  // sin él, "cliente_id" quedaba NULL y el cliente nunca podía cargar
  // su propio catálogo ("No se ha podido cargar tu ficha de cliente").
  const { error: errorClienteId } = await admin.from('profiles').update({ cliente_id: nuevoId }).eq('id', nuevoId);
  if (errorClienteId) {
    return responder({
      error: 'Usuario y ficha creados pero no se ha podido enlazar el perfil: ' + errorClienteId.message,
      id: nuevoId,
    }, 500);
  }

  await avisarAltaCliente_(admin, { email, nombre, apellidos, empresa, telefono, crmId, comercialId });

  return responder({ ok: true, id: nuevoId });
});
