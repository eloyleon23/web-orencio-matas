// Edge Function: aviso de "pedidos online activados" — Fase 34
// (6/12/2026). La llama clientes.html justo después de confirmar la
// activación manual del slide "Permite hacer pedidos" (nunca al
// desactivarlo, ni al simple "Cliente validado" — solo cuando el
// cliente pasa de verdad a poder enviar pedidos).
//
// Dos destinatarios, cada uno con su propia plantilla:
//   - El propio cliente: su perfil ya está completo y puede empezar a
//     pedir — incluye un enlace a "catalogo.html?guia=1", que abre
//     la ayuda/recorrido guiado automáticamente (ver assets/
//     ayuda-cliente.js).
//   - El correo general de la empresa (PEDIDOS_EMAIL_DESTINO): aviso
//     informativo de que ese cliente ya está validado y con los
//     pedidos activados.
//
// Mismos secretos y mismo mecanismo de pruebas que notificar-pedido/
// notificar-cambio-estado (BREVO_API_KEY, PEDIDOS_EMAIL_REMITENTE,
// PEDIDOS_EMAIL_DESTINO, PEDIDOS_ACTIVAR_CLIENTES_REALES,
// PEDIDOS_EMAIL_PRUEBA_CLIENTE, AREA_CLIENTES_URL) — ver
// supabase/functions/notificar-pedido/CONFIGURACION.md.
//
// Un fallo aquí nunca deshace la activación — el campo
// "permite_pedidos_online" ya se guardó en BBDD antes de llamar a
// esta función.
//
// Despliegue: automático con el workflow de GitHub Actions al cambiar
// este archivo (ver desplegar-supabase-functions.yml).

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
  asunto: string,
  htmlContent: string
): Promise<{ ok: boolean; detalle?: string }> {
  if (!destinatarios.length) return { ok: false, detalle: 'Sin destinatarios' };
  const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-key': apiKey },
    body: JSON.stringify({ sender: remitente, to: destinatarios, subject: asunto, htmlContent }),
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
// duplicada a propósito (Deno no puede importar el JS del navegador).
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
function permiteAvisoEmpresa_(config: ConfigNotificaciones_, accion: string): boolean {
  if (config.notificaciones_email === false) return false;
  return (config.notificaciones_email_detalle || {})[accion] !== false;
}

// Guía de uso — mismos cuatro bloques pedidos por Eloy (6/12/2026):
// cómo hacer un pedido, los estados por los que pasa, el chat y el
// ajuste de notificaciones del perfil. El enlace del botón lleva
// directo al catálogo con "?guia=1", que abre la ayuda/recorrido
// guiado interactivo de la propia app (ver abrirGuiaSiProcede_ en
// catalogo.html) — esto de aquí es el resumen por si no hacen clic.
function guiaHtml_(): string {
  return (
    '<h3 style="margin:22px 0 8px; font-size:16px;">Cómo hacer tu primer pedido</h3>' +
    '<ol style="margin:0 0 4px; padding-left:20px;">' +
    '<li>Entra en tu catálogo y busca los productos por nombre, referencia o familia.</li>' +
    '<li>Añádelos al pedido con el botón del carrito — puedes indicar unidades sueltas o cajas.</li>' +
    '<li>Revisa "Mi pedido" (arriba a la derecha) y pulsa "Enviar pedido" cuando esté listo.</li>' +
    '</ol>' +
    '<h3 style="margin:18px 0 8px; font-size:16px;">Por qué estados pasa tu pedido</h3>' +
    '<p style="margin:0 0 4px;">Recibida → En revisión → Confirmada → En preparación → Lista para enviar → En reparto → Entregada. Puedes seguirlo en todo momento desde "Mis pedidos".</p>' +
    '<h3 style="margin:18px 0 8px; font-size:16px;">Habla con tu comercial por el chat</h3>' +
    '<p style="margin:0 0 4px;">Desde el botón de ayuda/chat puedes escribirle directamente — por ejemplo, para preguntar por un producto o el estado de un pedido.</p>' +
    '<h3 style="margin:18px 0 8px; font-size:16px;">Tus notificaciones</h3>' +
    '<p style="margin:0;">En tu perfil puedes ajustar qué avisos por correo quieres recibir (nuevo pedido confirmado, en reparto, entregado…).</p>'
  );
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
    return responder({ error: 'Notificaciones no configuradas (faltan secretos BREVO_API_KEY/PEDIDOS_EMAIL_REMITENTE)' }, 500);
  }

  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return responder({ error: 'Falta autenticación' }, 401);

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
  const { data: datosUsuario, error: errorToken } = await admin.auth.getUser(token);
  if (errorToken || !datosUsuario?.user) return responder({ error: 'Sesión no válida' }, 401);
  const llamanteId = datosUsuario.user.id;

  const { data: perfilLlamante } = await admin.from('profiles').select('rol, nombre, apellidos').eq('id', llamanteId).single();
  if (!perfilLlamante || !['comercial', 'oficina', 'administrador'].includes(perfilLlamante.rol)) {
    return responder({ error: 'Tu rol no puede activar pedidos de un cliente' }, 403);
  }

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = await req.json();
  } catch {
    return responder({ error: 'JSON inválido' }, 400);
  }
  const clienteId = String(cuerpo.cliente_id || '').trim();
  if (!clienteId) return responder({ error: 'Falta cliente_id' }, 400);

  const { data: clienteFila, error: errorCliente } = await admin
    .from('clientes')
    .select('empresa, comercial_id, validado, permite_pedidos_online, profiles!clientes_id_fkey(nombre, apellidos, email, notificaciones_email, notificaciones_email_detalle)')
    .eq('id', clienteId)
    .maybeSingle();

  if (errorCliente || !clienteFila) return responder({ error: 'Cliente no encontrado' }, 404);
  // Defensa en profundidad — este aviso solo tiene sentido si el
  // cliente está de verdad validado y con los pedidos ya activados
  // (el front ya hace este mismo cambio justo antes de llamar aquí).
  if (!clienteFila.validado || clienteFila.permite_pedidos_online === false) {
    return responder({ error: 'El cliente todavía no está validado y con los pedidos activados' }, 409);
  }

  const perfilCliente = Array.isArray(clienteFila.profiles) ? clienteFila.profiles[0] : clienteFila.profiles;
  const nombreCliente = [perfilCliente?.nombre, perfilCliente?.apellidos].filter(Boolean).join(' ') || '(sin nombre)';
  const emailCliente = perfilCliente?.email || '';
  const empresaCliente = clienteFila.empresa || null;

  const remitente = { name: 'Orencio Matas y Hnos — Área de Clientes', email: EMAIL_REMITENTE };
  const configNotif = await obtenerConfigNotificaciones_(admin);
  const resultados: Record<string, unknown> = {};

  // Aviso al cliente, con la guía de uso — mismo mecanismo de pruebas
  // que el resto de avisos "a un cliente real": en preproducción,
  // mientras PEDIDOS_ACTIVAR_CLIENTES_REALES no esté en "true", el
  // correo se manda a PEDIDOS_EMAIL_PRUEBA_CLIENTE en su lugar, nunca
  // a la dirección real del cliente.
  const clienteQuiereAvisos = configNotif.notificaciones_clientes_habilitadas !== false && permiteAviso_(perfilCliente, 'cliente_activado');
  const destinoCliente = (ACTIVAR_CLIENTES_REALES ? (clienteQuiereAvisos ? emailCliente : '') : (EMAIL_PRUEBA_CLIENTE || '')).trim();
  if (destinoCliente) {
    const botonGuia = AREA_CLIENTES_URL ? { texto: 'Ver mi catálogo y la guía', url: AREA_CLIENTES_URL + '/catalogo.html?guia=1' } : null;
    const htmlCliente = construirEmailProfesional_(
      '<h2 style="margin:0 0 14px; font-size:19px;">¡Tu cuenta ya está lista para pedir!</h2>' +
      '<p style="margin:0 0 4px;">Hola' + (nombreCliente !== '(sin nombre)' ? ' ' + escapeHtml_(nombreCliente) : '') + ', tu perfil ya se ha completado y ya puedes enviar pedidos online desde tu catálogo personalizado.</p>' +
      guiaHtml_(),
      botonGuia
    );
    resultados.cliente = await enviarCorreoBrevo_(
      BREVO_API_KEY, remitente,
      [{ email: destinoCliente, name: ACTIVAR_CLIENTES_REALES ? nombreCliente : undefined }],
      'Ya puedes hacer pedidos online — Orencio Matas y Hnos',
      htmlCliente
    );
  } else {
    resultados.cliente = { ok: false, detalle: !clienteQuiereAvisos ? 'El cliente tiene desactivado este aviso' : 'Sin dirección de prueba configurada (PEDIDOS_EMAIL_PRUEBA_CLIENTE)' };
  }

  // Aviso al correo general — siempre a la dirección real de gestión,
  // nunca pasa por el mecanismo de pruebas de arriba (no es un cliente).
  if (EMAIL_DESTINO && permiteAvisoEmpresa_(configNotif, 'cliente_activado')) {
    const botonInterno = AREA_CLIENTES_URL ? { texto: 'Ver cliente', url: AREA_CLIENTES_URL + '/gestion/clientes.html?cliente=' + clienteId } : null;
    const htmlInterno = construirEmailProfesional_(
      '<h2 style="margin:0 0 14px; font-size:19px;">Cliente validado y pedidos activados</h2>' +
      '<p style="margin:0;"><strong>Cliente:</strong> ' + escapeHtml_(nombreCliente) + '</p>' +
      (empresaCliente ? '<p style="margin:0;"><strong>Empresa:</strong> ' + escapeHtml_(empresaCliente) + '</p>' : '') +
      '<p style="margin:0;"><strong>Email:</strong> ' + escapeHtml_(emailCliente) + '</p>' +
      '<p style="margin:14px 0 0;">Ya puede recibir y enviar pedidos online.</p>',
      botonInterno
    );
    resultados.interno = await enviarCorreoBrevo_(BREVO_API_KEY, remitente, listaDestinatarios_(EMAIL_DESTINO), 'Cliente validado y pedidos activados — ' + nombreCliente, htmlInterno);
  } else {
    resultados.interno = { ok: false, detalle: !EMAIL_DESTINO ? 'PEDIDOS_EMAIL_DESTINO no configurado' : 'El aviso de "cliente activado" al correo general está desactivado en Configuración' };
  }

  return responder({ ok: true, resultados });
});
