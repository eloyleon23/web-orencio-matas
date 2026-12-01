// Edge Function: aviso por correo de cada mensaje nuevo del chat, en
// cualquiera de los dos sentidos (Fase 9, iteración 2 — en la
// iteración 1 solo avisaba cuando escribía el cliente):
//   - Escribe EL CLIENTE → al comercial asignado, con copia al correo
//     general de la empresa.
//   - Escribe un USUARIO INTERNO → al cliente, a su email real o al de
//     pruebas según el MISMO interruptor que ya usan
//     notificar-pedido/notificar-cambio-estado
//     (PEDIDOS_ACTIVAR_CLIENTES_REALES) — nunca se le escribe a un
//     cliente real mientras se está probando.
//
// Reutiliza EXACTAMENTE los mismos secretos que ya usan esas dos
// funciones (ver su CONFIGURACION.md): BREVO_API_KEY,
// PEDIDOS_EMAIL_REMITENTE, PEDIDOS_EMAIL_DESTINO,
// PEDIDOS_ACTIVAR_CLIENTES_REALES, PEDIDOS_EMAIL_PRUEBA_CLIENTE,
// AREA_CLIENTES_URL. Nada nuevo que configurar.
//
// Un fallo aquí nunca deshace ni bloquea nada — el mensaje ya ha
// quedado guardado en BBDD antes de llamar a esta función.
//
// Despliegue: automático al hacer push a feature/area-clientes (ver
// .github/workflows/desplegar-supabase-functions.yml), o a mano con
// "npx supabase functions deploy chat-mensaje-email".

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

function listaDestinatarios_(valor: string | undefined | null): { email: string }[] {
  return (valor || '')
    .split(',')
    .map((e) => e.trim())
    .filter(Boolean)
    .map((email) => ({ email }));
}

async function enviarCorreoBrevo_(
  apiKey: string,
  remitente: { name: string; email: string },
  destinatarios: { email: string; name?: string }[],
  cc: { email: string }[],
  asunto: string,
  htmlContent: string
): Promise<{ ok: boolean; detalle?: string }> {
  if (!destinatarios.length) return { ok: false, detalle: 'Sin destinatarios' };
  const cuerpo: Record<string, unknown> = { sender: remitente, to: destinatarios, subject: asunto, htmlContent };
  if (cc.length) cuerpo.cc = cc;
  const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-key': apiKey },
    body: JSON.stringify(cuerpo),
  });
  if (resp.ok) return { ok: true };
  const texto = await resp.text().catch(() => '');
  return { ok: false, detalle: 'Brevo respondió ' + resp.status + ': ' + texto };
}

function escapeHtml_(valor: unknown): string {
  return String(valor ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const LOGO_URL_ = 'https://orenciomatas.es/assets/logos/logo-orencio.png';

// Misma plantilla que notificar-pedido/notificar-cambio-estado —
// duplicada a propósito, ver el comentario en esos archivos.
function construirEmailProfesional_(contenidoHtml: string, boton: { texto: string; url: string } | null): string {
  const botonHtml = boton
    ? '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 4px;"><tr><td style="border-radius:8px; background:#1976D2;">' +
      '<a href="' + escapeHtml_(boton.url) + '" target="_blank" rel="noopener" ' +
      'style="display:inline-block; padding:12px 26px; font-family:Arial,sans-serif; font-size:15px; font-weight:bold; color:#ffffff; text-decoration:none; border-radius:8px;">' +
      escapeHtml_(boton.texto) + ' →</a></td></tr></table>'
    : '';
  return (
    '<div style="background:#f1f5f9; padding:28px 12px; font-family:Arial,sans-serif;">' +
    '<div style="max-width:560px; margin:0 auto; background:#ffffff; border-radius:12px; overflow:hidden; box-shadow:0 2px 10px rgba(15,23,42,0.08);">' +
    '<div style="background:#0f172a; padding:22px 28px; text-align:center;">' +
    '<img src="' + LOGO_URL_ + '" alt="Orencio Matas y Hnos" height="42" style="height:42px; width:auto;">' +
    '</div>' +
    '<div style="padding:28px 28px 8px; color:#1e293b; font-size:15px; line-height:1.5;">' + contenidoHtml + botonHtml + '</div>' +
    '<div style="padding:18px 28px; border-top:1px solid #e2e8f0; color:#94a3b8; font-size:12px; text-align:center;">' +
    'Orencio Matas y Hnos, S.L. — Área de Clientes' +
    '</div></div></div>'
  );
}

// Preferencias finas de notificaciones (Fase 21) — ver el mismo bloque
// en notificar-pedido/index.ts, duplicado aquí a propósito.
type PerfilConPreferencias_ = {
  notificaciones_email?: boolean | null;
  notificaciones_email_detalle?: Record<string, boolean> | null;
} | null | undefined;
function permiteAviso_(perfil: PerfilConPreferencias_, accion: string): boolean {
  if (!perfil) return false;
  if (perfil.notificaciones_email === false) return false;
  return (perfil.notificaciones_email_detalle || {})[accion] !== false;
}
type ConfigNotificaciones_ = {
  notificaciones_email: boolean;
  notificaciones_email_detalle: Record<string, boolean>;
  notificaciones_clientes_habilitadas: boolean;
};
const CONFIG_NOTIFICACIONES_POR_DEFECTO_: ConfigNotificaciones_ = {
  notificaciones_email: true, notificaciones_email_detalle: {}, notificaciones_clientes_habilitadas: true,
};
async function obtenerConfigNotificaciones_(admin: ReturnType<typeof createClient>): Promise<ConfigNotificaciones_> {
  const { data } = await admin
    .from('configuracion_notificaciones')
    .select('notificaciones_email, notificaciones_email_detalle, notificaciones_clientes_habilitadas')
    .eq('id', 1)
    .maybeSingle();
  return (data as ConfigNotificaciones_) || CONFIG_NOTIFICACIONES_POR_DEFECTO_;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CABECERAS_CORS });
  if (req.method !== 'POST') return responder({ error: 'Método no permitido' }, 405);

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
  const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const BREVO_API_KEY = Deno.env.get('BREVO_API_KEY');
  const EMAIL_REMITENTE = Deno.env.get('PEDIDOS_EMAIL_REMITENTE');
  const EMAIL_DESTINO = Deno.env.get('PEDIDOS_EMAIL_DESTINO');
  const ACTIVAR_CLIENTES_REALES = (Deno.env.get('PEDIDOS_ACTIVAR_CLIENTES_REALES') || '').toLowerCase() === 'true';
  const EMAIL_PRUEBA_CLIENTE = Deno.env.get('PEDIDOS_EMAIL_PRUEBA_CLIENTE');
  const AREA_CLIENTES_URL = (Deno.env.get('AREA_CLIENTES_URL') || '').replace(/\/+$/, '');

  if (!BREVO_API_KEY || !EMAIL_REMITENTE) {
    return responder({ error: 'Correo no configurado (faltan secretos BREVO_API_KEY/PEDIDOS_EMAIL_REMITENTE)' }, 500);
  }

  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return responder({ error: 'Falta autenticación' }, 401);

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
  const { data: datosUsuario, error: errorToken } = await admin.auth.getUser(token);
  if (errorToken || !datosUsuario?.user) return responder({ error: 'Sesión no válida' }, 401);
  const llamanteId = datosUsuario.user.id;

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = await req.json();
  } catch {
    return responder({ error: 'JSON inválido' }, 400);
  }
  const mensajeId = String(cuerpo.mensaje_id || '').trim();
  if (!mensajeId) return responder({ error: 'Falta mensaje_id' }, 400);

  const { data: mensaje, error: errorMensaje } = await admin
    .from('chat_mensajes')
    .select('id, cliente_id, autor_id, autor_rol, texto, creado_en, cita_id, tipo, adjunto_path')
    .eq('id', mensajeId)
    .maybeSingle();
  if (errorMensaje || !mensaje) return responder({ error: 'Mensaje no encontrado' }, 404);

  // Se trae aparte (en vez de con un auto-embed de chat_mensajes sobre
  // sí misma) — PostgREST no distingue bien la dirección en una
  // relación reflexiva y devolvía la cita del lado equivocado.
  let cita: { texto: string; eliminado_en: string | null; tipo: string; profiles: any } | null = null;
  if (mensaje.cita_id) {
    const { data: citado } = await admin
      .from('chat_mensajes')
      .select('texto, eliminado_en, tipo, profiles(nombre, apellidos)')
      .eq('id', mensaje.cita_id)
      .maybeSingle();
    cita = citado as any;
  }

  // URL firmada del adjunto (si lo hay) — con el cliente de servicio,
  // que ignora la RLS de Storage, así que no depende de quién sea el
  // destinatario del correo. Una semana de validez: de sobra para que
  // el aviso siga funcionando aunque se lea tarde.
  let urlAdjuntoMensaje: string | null = null;
  if ((mensaje.tipo === 'imagen' || mensaje.tipo === 'audio') && mensaje.adjunto_path) {
    const { data: firmada } = await admin.storage.from('chat-adjuntos').createSignedUrl(mensaje.adjunto_path, 60 * 60 * 24 * 7);
    urlAdjuntoMensaje = firmada?.signedUrl || null;
  }

  // Solo el propio autor del mensaje puede disparar su aviso — nunca
  // en nombre de otro.
  if (mensaje.autor_id !== llamanteId) {
    return responder({ error: 'Este aviso solo lo dispara el autor del mensaje' }, 403);
  }

  const { data: clienteInfo } = await admin
    .from('clientes')
    .select('empresa, comercial:profiles!clientes_comercial_id_fkey(nombre, apellidos, email, notificaciones_email, notificaciones_email_detalle), profiles!clientes_id_fkey(nombre, apellidos, email, notificaciones_email, notificaciones_email_detalle)')
    .eq('id', mensaje.cliente_id)
    .maybeSingle();

  if (!clienteInfo) return responder({ error: 'Cliente no encontrado' }, 404);

  const comercial = Array.isArray((clienteInfo as any).comercial) ? (clienteInfo as any).comercial[0] : (clienteInfo as any).comercial;
  const perfilCliente = Array.isArray((clienteInfo as any).profiles) ? (clienteInfo as any).profiles[0] : (clienteInfo as any).profiles;
  const nombreCliente = [perfilCliente?.nombre, perfilCliente?.apellidos].filter(Boolean).join(' ') || '(sin nombre)';
  const empresa = (clienteInfo as any).empresa || null;

  const remitente = { name: 'Orencio Matas y Hnos — Área de Clientes', email: EMAIL_REMITENTE };

  // Si el mensaje cita a otro, se incluye también — da contexto sin
  // tener que abrir el chat para saber a qué responde.
  let citaHtml = '';
  if (cita) {
    const perfilCita = Array.isArray(cita.profiles) ? cita.profiles[0] : cita.profiles;
    const nombreCita = [perfilCita?.nombre, perfilCita?.apellidos].filter(Boolean).join(' ') || 'Alguien';
    const textoCita = cita.eliminado_en
      ? 'Mensaje eliminado'
      : cita.tipo === 'imagen'
        ? ('📷 Imagen' + (cita.texto ? ' — ' + cita.texto : ''))
        : cita.tipo === 'audio'
          ? ('🎤 Audio' + (cita.texto ? ' — ' + cita.texto : ''))
          : cita.texto;
    citaHtml =
      '<div style="margin:0 0 8px; padding:8px 12px; background:#f1f5f9; border-left:3px solid #cbd5e1; border-radius:6px; color:#475569; font-size:0.9em;">' +
      '<strong>' + escapeHtml_(nombreCita) + ':</strong> ' + escapeHtml_(textoCita) +
      '</div>';
  }

  // Cuerpo del mensaje — una imagen o un enlace para escuchar el audio
  // (los clientes de correo no reproducen <audio> de forma fiable,
  // así que se enlaza en vez de incrustarlo), cada uno con su pie de
  // foto opcional debajo, o el texto normal.
  let cuerpoMensajeHtml: string;
  if (mensaje.tipo === 'imagen') {
    cuerpoMensajeHtml =
      (urlAdjuntoMensaje
        ? '<img src="' + escapeHtml_(urlAdjuntoMensaje) + '" alt="Imagen adjunta" style="max-width:100%; border-radius:8px; display:block;' + (mensaje.texto ? ' margin-bottom:8px;' : '') + '">'
        : '<p style="margin:0; color:#94a3b8;">(No se ha podido generar el enlace a la imagen)</p>') +
      (mensaje.texto ? '<div style="white-space:pre-wrap;">' + escapeHtml_(mensaje.texto) + '</div>' : '');
  } else if (mensaje.tipo === 'audio') {
    cuerpoMensajeHtml =
      (urlAdjuntoMensaje
        ? '<a href="' + escapeHtml_(urlAdjuntoMensaje) + '" target="_blank" rel="noopener" style="display:inline-block; font-weight:bold; color:#1976D2;">🎤 Escuchar mensaje de audio →</a>'
        : '<p style="margin:0; color:#94a3b8;">(No se ha podido generar el enlace al audio)</p>') +
      (mensaje.texto ? '<div style="white-space:pre-wrap; margin-top:8px;">' + escapeHtml_(mensaje.texto) + '</div>' : '');
  } else {
    cuerpoMensajeHtml = '<div style="white-space:pre-wrap;">' + escapeHtml_(mensaje.texto) + '</div>';
  }

  if (mensaje.autor_rol === 'cliente') {
    // Al comercial asignado, con copia al correo general de la
    // empresa. Si no hay comercial asignado, el aviso no se pierde —
    // va directo al correo general como destinatario principal.
    const avisarComercial = Boolean(comercial?.email) && permiteAviso_(comercial, 'chat_mensaje');
    const destinoPrincipal = avisarComercial
      ? [{ email: comercial.email, name: [comercial.nombre, comercial.apellidos].filter(Boolean).join(' ') || undefined }]
      : listaDestinatarios_(EMAIL_DESTINO);
    const cc = avisarComercial ? listaDestinatarios_(EMAIL_DESTINO) : [];

    if (!destinoPrincipal.length) {
      return responder({ success: true, resultado: { ok: false, detalle: 'Sin comercial asignado ni PEDIDOS_EMAIL_DESTINO configurado — no hay a quién avisar' } });
    }

    const boton = AREA_CLIENTES_URL ? { texto: 'Ver chat', url: AREA_CLIENTES_URL + '/gestion/clientes.html?cliente=' + mensaje.cliente_id + '&chat=1' } : null;
    const html = construirEmailProfesional_(
      '<h2 style="margin:0 0 8px; font-size:19px;">Nuevo mensaje de ' + escapeHtml_(nombreCliente) + (empresa ? ' (' + escapeHtml_(empresa) + ')' : '') + '</h2>' +
      citaHtml +
      '<div style="margin:14px 0; padding:12px 14px; background:#f8fafc; border-left:3px solid #1976D2; border-radius:6px;">' +
      cuerpoMensajeHtml +
      '</div>' +
      '<p style="margin:10px 0 0; color:#94a3b8; font-size:0.85em;">Puedes responder directamente desde el chat del Área de Clientes.</p>',
      boton
    );
    const resultado = await enviarCorreoBrevo_(BREVO_API_KEY, remitente, destinoPrincipal, cc, 'Nuevo mensaje de ' + nombreCliente + ' — Área de Clientes', html);
    return responder({ success: true, resultado });
  }

  // Responde un usuario interno — al cliente, a su email real o al de
  // pruebas según el interruptor (mismo criterio que notificar-pedido/
  // notificar-cambio-estado: nunca se escribe a un cliente real
  // mientras ese interruptor siga sin activar).
  const configNotif = await obtenerConfigNotificaciones_(admin);
  const clienteQuiereAvisos = configNotif.notificaciones_clientes_habilitadas !== false && permiteAviso_(perfilCliente, 'chat_mensaje');
  const destinoCliente = (ACTIVAR_CLIENTES_REALES ? (clienteQuiereAvisos ? (perfilCliente?.email || '') : '') : (EMAIL_PRUEBA_CLIENTE || '')).trim();
  if (!destinoCliente) {
    return responder({
      success: true,
      resultado: {
        ok: false,
        detalle: ACTIVAR_CLIENTES_REALES
          ? (clienteQuiereAvisos ? 'El cliente no tiene email en su perfil' : 'El cliente ha desactivado este aviso, o está desactivado para todos los clientes en Configuración')
          : 'PEDIDOS_EMAIL_PRUEBA_CLIENTE no configurado',
      },
    });
  }
  const boton = AREA_CLIENTES_URL ? { texto: 'Ver chat', url: AREA_CLIENTES_URL + '/catalogo.html' } : null;
  const html = construirEmailProfesional_(
    '<h2 style="margin:0 0 8px; font-size:19px;">Tienes un mensaje nuevo</h2>' +
    citaHtml +
    '<div style="margin:14px 0; padding:12px 14px; background:#f8fafc; border-left:3px solid #1976D2; border-radius:6px;">' +
    cuerpoMensajeHtml +
    '</div>' +
    '<p style="margin:10px 0 0; color:#94a3b8; font-size:0.85em;">Puedes responder directamente desde el chat del Área de Clientes.</p>',
    boton
  );
  const resultado = await enviarCorreoBrevo_(
    BREVO_API_KEY, remitente,
    [{ email: destinoCliente, name: ACTIVAR_CLIENTES_REALES ? nombreCliente : undefined }],
    [],
    'Nuevo mensaje en tu Área de Clientes — Orencio Matas y Hnos',
    html
  );
  return responder({ success: true, resultado });
});
