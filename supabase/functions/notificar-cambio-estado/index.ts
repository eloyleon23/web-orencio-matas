// Edge Function: avisos por correo de la Fase 6 — cierre del pedido
// (en_reparto/entregada) y solicitud de copia de factura por el
// cliente. Separada de notificar-pedido (que solo cubre el aviso de
// "pedido recibido") para no mezclar responsabilidades, pero
// comparte los MISMOS secretos de esa función — es la misma familia
// de avisos "sobre un pedido", solo que de fases distintas:
//
//   BREVO_API_KEY, PEDIDOS_EMAIL_REMITENTE, PEDIDOS_EMAIL_DESTINO,
//   PEDIDOS_ACTIVAR_CLIENTES_REALES, PEDIDOS_EMAIL_PRUEBA_CLIENTE,
//   AREA_CLIENTES_URL — ver supabase/functions/notificar-pedido/
//   CONFIGURACION.md, el mismo documento aplica aquí.
//
// Cinco "tipo" de aviso, body: { propuesta_id, tipo }:
//   'en_preparacion'    — lo llama comercial/administrador al confirmar
//                         el pedido — avisa a almacén y administrador
//                         de que ya hay un pedido para preparar.
//   'lista_para_enviar' — lo llama almacén/administrador al terminar de
//                         preparar el pedido — avisa a oficina y
//                         administrador de que ya puede hacer el
//                         albarán/factura y cerrarlo.
//   'en_reparto'        — lo llama oficina/administrador al cerrar el
//                         pedido (nº de albarán/factura ya puestos) —
//                         avisa al cliente de que está en camino.
//   'entregada'         — lo llama oficina/administrador al marcar la
//                         entrega — avisa al cliente de que ya lo tiene.
//   'solicitud_factura' — lo llama EL CLIENTE desde "Mis pedidos" en
//                         un pedido ya entregado — avisa a gestión
//                         (PEDIDOS_EMAIL_DESTINO) de que pide copia.
//
// Un fallo aquí nunca deshace ni bloquea nada — el cambio de estado ya
// ha quedado guardado en BBDD antes de llamar a esta función.
//
// Despliegue: se despliega solo con el workflow de GitHub Actions
// "Desplegar Edge Functions de Supabase" en cuanto cambie este
// archivo (o a mano: npx supabase functions deploy notificar-cambio-estado).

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

// Misma plantilla que notificar-pedido (ver ese archivo para más
// detalle) — duplicada a propósito: Deno no puede importar el JS del
// navegador, y este proyecto ya acepta esa pequeña duplicación entre
// funciones a cambio de que cada una siga siendo independiente.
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
function permiteAvisoEmpresa_(config: ConfigNotificaciones_, accion: string): boolean {
  if (config.notificaciones_email === false) return false;
  return (config.notificaciones_email_detalle || {})[accion] !== false;
}

const TIPOS_VALIDOS = [
  'en_revision', 'confirmada', 'rechazada',
  'en_preparacion', 'lista_para_enviar', 'en_reparto', 'entregada', 'solicitud_factura',
];
// A qué estado tiene que estar la propuesta para que tenga sentido
// cada aviso — evita notificar un cambio que no ha pasado de verdad.
const ESTADO_ESPERADO: Record<string, string> = {
  en_revision: 'en_revision',
  confirmada: 'confirmada',
  rechazada: 'rechazada',
  en_preparacion: 'en_preparacion',
  lista_para_enviar: 'lista_para_enviar',
  en_reparto: 'en_reparto',
  entregada: 'entregada',
  solicitud_factura: 'entregada',
};
// Quién puede avisar de cada tipo (además de administrador, que puede
// con todos — es el rol sin limitaciones).
const QUIEN_AVISA: Record<string, string[]> = {
  en_revision: ['comercial', 'oficina', 'administrador'],
  confirmada: ['comercial', 'oficina', 'administrador'],
  rechazada: ['comercial', 'oficina', 'administrador'],
  en_preparacion: ['comercial', 'oficina', 'administrador'],
  lista_para_enviar: ['almacen', 'administrador'],
  en_reparto: ['oficina', 'administrador'],
  entregada: ['oficina', 'administrador'],
};
// 'en_revision'/'confirmada'/'rechazada' avisan al CLIENTE (igual
// familia que 'en_reparto'/'entregada', ver más abajo), no a gestión
// interna — por eso no entran en el bloque "aviso interno" de más
// abajo (en_preparacion/lista_para_enviar).
const TIPOS_AVISO_CLIENTE = ['en_revision', 'confirmada', 'rechazada', 'en_reparto', 'entregada'];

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
    return responder({ error: 'Notificaciones de pedido no configuradas (faltan secretos BREVO_API_KEY/PEDIDOS_EMAIL_REMITENTE)' }, 500);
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
  const propuestaId = String(cuerpo.propuesta_id || '').trim();
  const tipo = String(cuerpo.tipo || '').trim();
  if (!propuestaId || !TIPOS_VALIDOS.includes(tipo)) {
    return responder({ error: 'Falta propuesta_id o "tipo" no es válido' }, 400);
  }

  const { data: perfilLlamante } = await admin
    .from('profiles')
    .select('rol, email, nombre, apellidos, activo, notificaciones_email, notificaciones_email_detalle')
    .eq('id', llamanteId)
    .single();
  const esCliente = tipo === 'solicitud_factura';
  if (esCliente) {
    // Solo el propio cliente puede pedir la copia de SU factura.
    if (!perfilLlamante || perfilLlamante.rol !== 'cliente') {
      return responder({ error: 'Solo un cliente puede solicitar la copia de su factura' }, 403);
    }
  } else if (!perfilLlamante || !QUIEN_AVISA[tipo]?.includes(perfilLlamante.rol)) {
    return responder({ error: 'Tu rol no puede avisar de este cambio (' + tipo + ')' }, 403);
  }

  // Para el cliente, además de la propuesta, se exige que sea SUYA
  // (cliente_id = quien llama) — para el staff basta con el id, el
  // chequeo de rol de arriba ya decide si puede avisar o no.
  let consultaPropuesta = admin
    .from('propuestas_pedido')
    .select('id, cliente_id, estado, transportista, numero_seguimiento, albaran, factura, clientes(empresa, comercial_id, profiles!clientes_id_fkey(nombre, apellidos, email, notificaciones_email, notificaciones_email_detalle))')
    .eq('id', propuestaId);
  if (esCliente) consultaPropuesta = consultaPropuesta.eq('cliente_id', llamanteId);
  const { data: propuesta, error: errorPropuesta } = await consultaPropuesta.maybeSingle();

  if (errorPropuesta || !propuesta) {
    return responder({ error: 'Pedido no encontrado' + (esCliente ? ' o no es tuyo' : '') }, 404);
  }
  if ((propuesta as any).estado !== ESTADO_ESPERADO[tipo]) {
    return responder({ error: 'El pedido no está en el estado esperado para este aviso (está en "' + (propuesta as any).estado + '")' }, 409);
  }

  const clienteAnidado = Array.isArray((propuesta as any).clientes) ? (propuesta as any).clientes[0] : (propuesta as any).clientes;
  const profileAnidado = clienteAnidado && Array.isArray(clienteAnidado.profiles) ? clienteAnidado.profiles[0] : clienteAnidado?.profiles;
  const nombreCliente = [profileAnidado?.nombre, profileAnidado?.apellidos].filter(Boolean).join(' ') || '(sin nombre)';
  const emailCliente = profileAnidado?.email || '';
  const empresaAnidada = clienteAnidado?.empresa || null;
  const comercialId = clienteAnidado?.comercial_id || null;

  const remitente = { name: 'Orencio Matas y Hnos — Área de Clientes', email: EMAIL_REMITENTE };
  const botonCliente = AREA_CLIENTES_URL ? { texto: 'Ir a mi pedido', url: AREA_CLIENTES_URL + '/mis-pedidos.html' } : null;
  const botonInterno = AREA_CLIENTES_URL ? { texto: 'Ver pedidos', url: AREA_CLIENTES_URL + '/gestion/pedidos.html' } : null;
  const configNotif = await obtenerConfigNotificaciones_(admin);

  // El comercial asignado a este cliente y quien realiza la acción —
  // a petición de Eloy (3/12/2026): hasta ahora, cualquier cambio de
  // estado solo avisaba a un puñado de roles fijos (almacén/oficina/
  // administrador según el tipo) o al cliente, pero NUNCA al comercial
  // concreto de ESE cliente si no encajaba en esos roles (el caso
  // normal: un comercial no es ni almacén ni oficina), ni a quien
  // acababa de hacer el cambio (para que le quede constancia por
  // correo de lo que acaba de hacer). Se añaden como destinatarios
  // EXTRA en todas las ramas de abajo, cada uno respetando sus propias
  // preferencias de notificación (nunca "porque sí").
  const { data: perfilComercial } = comercialId
    ? await admin.from('profiles').select('email, nombre, activo, notificaciones_email, notificaciones_email_detalle').eq('id', comercialId).maybeSingle()
    : { data: null };
  // El propio cliente NUNCA entra por aquí como "quien realiza la
  // acción" — para 'solicitud_factura' el que llama ES el cliente
  // (único tipo que puede disparar un cliente, ver QUIEN_AVISA/esCliente
  // más arriba), y ya recibe su propio aviso por otro lado si toca;
  // añadirlo aquí le mandaría el correo PARA EL EQUIPO hablando de él
  // en tercera persona, dirigido a él mismo.
  const perfilActorStaff_ = perfilLlamante && perfilLlamante.rol !== 'cliente' ? perfilLlamante : null;
  function destinatariosExtra_(claveAviso: string, yaIncluidos: string[]): { email: string; name?: string }[] {
    const vistos = new Set(yaIncluidos.map((e) => e.toLowerCase()));
    const extra: { email: string; name?: string }[] = [];
    [perfilComercial, perfilActorStaff_].forEach((u) => {
      const email = (u?.email || '').trim();
      if (!email || vistos.has(email.toLowerCase())) return;
      if (!u?.activo || !permiteAviso_(u, claveAviso)) return;
      vistos.add(email.toLowerCase());
      extra.push({ email, name: u?.nombre || undefined });
    });
    return extra;
  }

  if (tipo === 'solicitud_factura') {
    if (!permiteAvisoEmpresa_(configNotif, 'solicitud_factura')) {
      return responder({ success: true, resultado: { ok: false, detalle: 'El aviso de "solicitud de factura" al correo general está desactivado en Configuración' } });
    }
    if (!EMAIL_DESTINO) return responder({ error: 'PEDIDOS_EMAIL_DESTINO no configurado — no hay a quién avisar' }, 500);
    const html = construirEmailProfesional_(
      '<h2 style="margin:0 0 8px; font-size:19px;">Solicitud de copia de factura</h2>' +
      '<p style="margin:0 0 4px; color:#475569;"><strong>Cliente:</strong> ' + escapeHtml_(nombreCliente) + ' (' + escapeHtml_(emailCliente) + ')' +
      (empresaAnidada ? ' — ' + escapeHtml_(empresaAnidada) : '') + '</p>' +
      '<p style="margin:10px 0 0;">Pide la copia de la factura de su pedido' +
      ((propuesta as any).factura ? ' (nº de factura: <strong>' + escapeHtml_((propuesta as any).factura) + '</strong>)' : ' (todavía sin nº de factura registrado)') +
      '.</p>',
      botonInterno
    );
    const destinatariosFactura = listaDestinatarios_(EMAIL_DESTINO);
    destinatariosFactura.push(...destinatariosExtra_('solicitud_factura', destinatariosFactura.map((d) => d.email)));
    const resultado = await enviarCorreoBrevo_(BREVO_API_KEY, remitente, destinatariosFactura, 'Solicitud de copia de factura — ' + nombreCliente, html);
    return responder({ success: true, resultado });
  }

  // 'en_preparacion' / 'lista_para_enviar' — aviso interno a quien
  // sigue con el pedido en la fase siguiente (no al cliente).
  if (tipo === 'en_preparacion' || tipo === 'lista_para_enviar') {
    const rolesDestino = tipo === 'en_preparacion' ? ['almacen', 'administrador'] : ['oficina', 'administrador'];
    const claveAviso = 'estado_' + tipo;
    const { data: destinatariosInternos } = await admin
      .from('profiles')
      .select('email, nombre, notificaciones_email, notificaciones_email_detalle')
      .in('rol', rolesDestino)
      .eq('activo', true)
      .not('email', 'is', null);
    const destinatarios = (destinatariosInternos || [])
      .filter((u) => permiteAviso_(u, claveAviso))
      .map((u) => ({ email: (u.email || '').trim(), name: u.nombre || undefined }))
      .filter((d) => d.email);
    // Comercial del cliente + quien hace el cambio — y el correo
    // general (si la empresa lo tiene activado para este aviso) —
    // además de los roles de arriba (a petición de Eloy, 3/12/2026).
    destinatarios.push(...destinatariosExtra_(claveAviso, destinatarios.map((d) => d.email)));
    if (EMAIL_DESTINO && permiteAvisoEmpresa_(configNotif, claveAviso)) {
      listaDestinatarios_(EMAIL_DESTINO).forEach((d) => {
        if (!destinatarios.some((x) => x.email.toLowerCase() === d.email.toLowerCase())) destinatarios.push(d);
      });
    }
    if (!destinatarios.length) {
      return responder({ success: true, resultado: { ok: false, detalle: 'No hay ningún usuario ' + rolesDestino.join('/') + ' con email para avisar' } });
    }
    const contenido = tipo === 'en_preparacion'
      ? '<h2 style="margin:0 0 8px; font-size:19px;">Pedido confirmado, listo para preparar</h2>' +
        '<p style="margin:0 0 4px; color:#475569;"><strong>Cliente:</strong> ' + escapeHtml_(nombreCliente) +
        (empresaAnidada ? ' — ' + escapeHtml_(empresaAnidada) : '') + '</p>' +
        '<p style="margin:10px 0 0;">El comercial ha confirmado este pedido. Ya se puede preparar en almacén.</p>'
      : '<h2 style="margin:0 0 8px; font-size:19px;">Pedido listo para albarán/factura</h2>' +
        '<p style="margin:0 0 4px; color:#475569;"><strong>Cliente:</strong> ' + escapeHtml_(nombreCliente) +
        (empresaAnidada ? ' — ' + escapeHtml_(empresaAnidada) : '') + '</p>' +
        '<p style="margin:10px 0 0;">Almacén ha terminado de preparar este pedido. Ya se puede hacer el albarán/factura y pasarlo a "En reparto".</p>';
    const asunto = (tipo === 'en_preparacion' ? 'Pedido listo para preparar — ' : 'Pedido listo para albarán/factura — ') + nombreCliente;
    const html = construirEmailProfesional_(contenido, botonInterno);
    const resultado = await enviarCorreoBrevo_(BREVO_API_KEY, remitente, destinatarios, asunto, html);
    return responder({ success: true, resultado });
  }

  // 'en_revision' / 'confirmada' / 'rechazada' / 'en_reparto' /
  // 'entregada' — aviso al cliente (siempre se envía, igual criterio
  // que notificar-pedido: al email real o al de pruebas según
  // PEDIDOS_ACTIVAR_CLIENTES_REALES).
  const CONTENIDO_POR_TIPO: Record<string, { asunto: string; html: string }> = {
    en_revision: {
      asunto: 'Tu pedido está siendo revisado — Orencio Matas y Hnos',
      html: '<h2 style="margin:0 0 8px; font-size:19px;">Tu pedido está en revisión</h2>' +
        '<p style="margin:0 0 4px; color:#475569;">Tu comercial ya lo está revisando. Te avisaremos en cuanto quede confirmado.</p>',
    },
    confirmada: {
      asunto: 'Tu pedido ha sido confirmado — Orencio Matas y Hnos',
      html: '<h2 style="margin:0 0 8px; font-size:19px;">Tu pedido ha sido confirmado</h2>' +
        '<p style="margin:0 0 4px; color:#475569;">Ya está aceptado y pasa a preparación.</p>',
    },
    rechazada: {
      asunto: 'Tu pedido ha sido rechazado — Orencio Matas y Hnos',
      html: '<h2 style="margin:0 0 8px; font-size:19px;">Tu pedido ha sido rechazado</h2>' +
        '<p style="margin:0 0 4px; color:#475569;">Contacta con tu comercial para más información o para revisarlo de nuevo.</p>',
    },
    en_reparto: {
      asunto: 'Tu pedido está en camino — Orencio Matas y Hnos',
      html: '<h2 style="margin:0 0 8px; font-size:19px;">Tu pedido está en camino</h2>' +
        '<p style="margin:0 0 4px; color:#475569;">Ya hemos preparado tu pedido y está en reparto.</p>' +
        '<p style="margin:10px 0 0;"><strong>Transportista:</strong> ' + escapeHtml_((propuesta as any).transportista || 'Reparto propio') +
        ((propuesta as any).numero_seguimiento ? '<br><strong>Nº de seguimiento:</strong> ' + escapeHtml_((propuesta as any).numero_seguimiento) : '') +
        '</p>',
    },
    entregada: {
      asunto: 'Tu pedido ha sido entregado — Orencio Matas y Hnos',
      html: '<h2 style="margin:0 0 8px; font-size:19px;">Tu pedido ha sido entregado</h2>' +
        '<p style="margin:0 0 4px; color:#475569;">Ya consta como entregado. Si falta algo o hay cualquier incidencia, contacta con tu comercial.</p>' +
        '<p style="margin:10px 0 0; color:#94a3b8; font-size:0.9em;">Puedes pedir la copia de la factura desde "Mis pedidos".</p>',
    },
  };
  if (!TIPOS_AVISO_CLIENTE.includes(tipo) || !CONTENIDO_POR_TIPO[tipo]) {
    return responder({ error: 'Tipo de aviso no reconocido' }, 400);
  }
  const { asunto, html: contenido } = CONTENIDO_POR_TIPO[tipo];

  const html = construirEmailProfesional_(contenido, botonCliente);
  const clienteQuiereAvisos = configNotif.notificaciones_clientes_habilitadas !== false && permiteAviso_(profileAnidado, 'estado_' + tipo);
  const destinoCliente = (ACTIVAR_CLIENTES_REALES ? (clienteQuiereAvisos ? emailCliente : '') : (EMAIL_PRUEBA_CLIENTE || '')).trim();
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
  const resultado = await enviarCorreoBrevo_(
    BREVO_API_KEY, remitente, [{ email: destinoCliente, name: ACTIVAR_CLIENTES_REALES ? nombreCliente : undefined }],
    asunto, html
  );

  // Copia para el equipo (comercial del cliente + quien ha hecho el
  // cambio + correo general) — a petición de Eloy (3/12/2026): antes
  // este aviso de cambio de estado solo llegaba al cliente, nadie del
  // equipo se enteraba por correo. Envío aparte (nunca mezclado con el
  // "to" del cliente): ni el cliente ve las direcciones del equipo ni
  // al revés, y el texto puede hablar del cliente en tercera persona
  // en vez de "tu pedido". No bloquea ni cambia el resultado de
  // arriba si falla — es un aviso adicional, no el principal.
  const claveAvisoEquipo = 'estado_' + tipo;
  const destinatariosEquipo = destinatariosExtra_(claveAvisoEquipo, []);
  if (EMAIL_DESTINO && permiteAvisoEmpresa_(configNotif, claveAvisoEquipo)) {
    listaDestinatarios_(EMAIL_DESTINO).forEach((d) => {
      if (!destinatariosEquipo.some((x) => x.email.toLowerCase() === d.email.toLowerCase())) destinatariosEquipo.push(d);
    });
  }
  if (destinatariosEquipo.length) {
    const htmlEquipo = construirEmailProfesional_(
      '<h2 style="margin:0 0 8px; font-size:19px;">' + escapeHtml_(asunto.replace('Tu pedido', 'Pedido de ' + nombreCliente)) + '</h2>' +
      '<p style="margin:0 0 4px; color:#475569;"><strong>Cliente:</strong> ' + escapeHtml_(nombreCliente) +
      (empresaAnidada ? ' — ' + escapeHtml_(empresaAnidada) : '') + '</p>',
      botonInterno
    );
    await enviarCorreoBrevo_(BREVO_API_KEY, remitente, destinatariosEquipo, 'Aviso: ' + asunto.replace('Tu pedido', 'pedido de ' + nombreCliente), htmlEquipo);
  }

  return responder({ success: true, resultado });
});
