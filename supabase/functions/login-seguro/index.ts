// Edge Function: login-seguro — Fase 35 (13/12/2026), a petición
// explícita de Eloy: "prevenir ataques... de fuerza bruta... en el
// área de clientes... solo lo que puedas hacer por código" y que
// avise a eloyleon23@gmail.com si se detecta un ataque junto con la
// solución ya aplicada.
//
// area-clientes/index.html YA NO llama a
// cliente.auth.signInWithPassword() directamente — pasa por aquí
// primero, que:
//   1. Si ese email está bloqueado (demasiados intentos fallidos
//      recientes), responde 429 sin ni siquiera intentar Auth, así un
//      script que automatice peticiones no puede seguir probando
//      contraseñas contra ese email mientras dure el bloqueo.
//   2. Si no, valida email+contraseña contra Supabase Auth (igual que
//      antes) y:
//        - si falla, cuenta el intento; al superar el umbral, bloquea
//          temporalmente ESE email y avisa por correo a
//          eloyleon23@gmail.com (como mucho un aviso por bloqueo, no
//          uno por cada intento adicional mientras sigue bloqueado).
//        - si acierta, limpia el contador y devuelve los tokens de la
//          sesión para que el navegador haga cliente.auth.setSession().
//
// La tabla public.intentos_login_fallidos (ver
// area_clientes_schema_fase35_bloqueo_login.sql) tiene RLS activado
// sin ninguna política — solo esta función, con la service role key,
// puede leerla o escribirla; igual que SUPABASE_URL/
// SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY también la inyecta
// Supabase automáticamente, no hace falta configurar ningún secreto
// nuevo para esto.
//
// BREVO_API_KEY/PEDIDOS_EMAIL_REMITENTE son los mismos secretos que ya
// usan notificar-pedido y el resto — si no estuvieran configurados, el
// bloqueo sigue funcionando igual, solo que sin mandar el aviso.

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

const INTENTOS_MAXIMOS_ = 5;
const VENTANA_MINUTOS_ = 10; // un intento fuera de esta ventana no cuenta — se reinicia el contador
const BLOQUEO_MINUTOS_ = 15;
const EMAIL_AVISO_SEGURIDAD_ = 'eloyleon23@gmail.com';

function escapeHtml_(valor: unknown): string {
  return String(valor ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

async function avisarPosibleAtaqueLogin_(email: string, intentos: number): Promise<void> {
  try {
    const BREVO_API_KEY = Deno.env.get('BREVO_API_KEY');
    const EMAIL_REMITENTE = Deno.env.get('PEDIDOS_EMAIL_REMITENTE');
    if (!BREVO_API_KEY || !EMAIL_REMITENTE) return;

    const html =
      '<div style="background:#f1f5f9; padding:28px 12px; font-family:Arial,sans-serif;">' +
      '<div style="max-width:560px; margin:0 auto; background:#ffffff; border-radius:12px; overflow:hidden; box-shadow:0 2px 10px rgba(15,23,42,0.08);">' +
      '<div style="padding:28px; color:#1e293b; font-size:15px; line-height:1.6;">' +
      '<h2 style="margin:0 0 14px; font-size:19px;">Posible ataque detectado — login del Área de Clientes</h2>' +
      '<p style="margin:0 0 12px;">Se han detectado <strong>' + intentos + ' intentos</strong> seguidos fallidos de iniciar sesión con el email ' +
      '<strong>' + escapeHtml_(email) + '</strong> en menos de ' + VENTANA_MINUTOS_ + ' minutos — un patrón típico de ataque por fuerza bruta ' +
      '(probar muchas contraseñas seguidas hasta acertar).</p>' +
      '<p style="margin:0 0 12px;"><strong>Solución ya aplicada automáticamente:</strong> se han bloqueado nuevos intentos de acceso con ese ' +
      'email durante ' + BLOQUEO_MINUTOS_ + ' minutos. Pasado ese tiempo el bloqueo se levanta solo y el contador vuelve a cero — no hace falta ' +
      'que hagas nada ahora mismo.</p>' +
      '<p style="margin:0;">Si este aviso se repite mucho con el mismo email, valora contactar con ese cliente/usuario para confirmar que es ' +
      'consciente, o desactivar su acceso desde el panel de Usuarios/Clientes.</p>' +
      '</div></div></div>';

    await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'api-key': BREVO_API_KEY },
      body: JSON.stringify({
        sender: { name: 'Orencio Matas — Seguridad', email: EMAIL_REMITENTE },
        to: [{ email: EMAIL_AVISO_SEGURIDAD_ }],
        subject: 'Posible ataque detectado — login del Área de Clientes',
        htmlContent: html,
      }),
    });
  } catch (e) {
    console.warn('No se ha podido avisar del posible ataque de login:', e);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CABECERAS_CORS });
  if (req.method !== 'POST') return responder({ error: 'Método no permitido' }, 405);

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = await req.json();
  } catch {
    return responder({ error: 'JSON inválido' }, 400);
  }

  const email = String(cuerpo.email || '').trim().toLowerCase();
  const password = String(cuerpo.password || '');
  if (!email || !password) return responder({ error: 'Email y contraseña son obligatorios' }, 400);

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
  const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
  // persistSession/autoRefreshToken en false: esto es una función de
  // servidor de un solo uso por petición, nunca un navegador — sin
  // esto, el cliente de Auth intentaría guardar la sesión y programar
  // su propio refresco en segundo plano dentro de la propia función.
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

  const ahora = new Date();

  const { data: fila } = await admin
    .from('intentos_login_fallidos')
    .select('intentos, bloqueado_hasta, ultimo_intento_en, aviso_enviado_en')
    .eq('email', email)
    .maybeSingle();

  if (fila?.bloqueado_hasta && new Date(fila.bloqueado_hasta) > ahora) {
    const segundosRestantes = Math.ceil((new Date(fila.bloqueado_hasta).getTime() - ahora.getTime()) / 1000);
    return responder({
      error: 'Demasiados intentos fallidos. Vuelve a intentarlo en unos minutos.',
      bloqueado: true,
      segundos_restantes: segundosRestantes,
    }, 429);
  }

  // Validación real contra Supabase Auth, con un cliente "anon" — se
  // tiene que comportar exactamente igual que si lo llamara el propio
  // navegador (nunca con la service role key para esto).
  const anonCliente = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: resultado, error } = await anonCliente.auth.signInWithPassword({ email, password });

  if (error || !resultado.session) {
    // Si el último intento es de fuera de la ventana, se reinicia el
    // contador en vez de seguir sumando sobre un fallo ya antiguo.
    const dentroDeVentana = !!fila?.ultimo_intento_en &&
      (ahora.getTime() - new Date(fila.ultimo_intento_en).getTime()) < VENTANA_MINUTOS_ * 60000;
    const intentosPrevios = dentroDeVentana ? (fila?.intentos || 0) : 0;
    const nuevosIntentos = intentosPrevios + 1;
    const superaUmbral = nuevosIntentos >= INTENTOS_MAXIMOS_;

    await admin.from('intentos_login_fallidos').upsert({
      email,
      intentos: nuevosIntentos,
      ultimo_intento_en: ahora.toISOString(),
      bloqueado_hasta: superaUmbral ? new Date(ahora.getTime() + BLOQUEO_MINUTOS_ * 60000).toISOString() : (fila?.bloqueado_hasta || null),
    });

    if (superaUmbral) {
      // Como mucho un aviso por bloqueo, no uno por cada intento
      // adicional mientras sigue bloqueado.
      const yaAvisadoDeEsteBloqueo = !!fila?.aviso_enviado_en &&
        (ahora.getTime() - new Date(fila.aviso_enviado_en).getTime()) < BLOQUEO_MINUTOS_ * 60000;
      if (!yaAvisadoDeEsteBloqueo) {
        await admin.from('intentos_login_fallidos').update({ aviso_enviado_en: ahora.toISOString() }).eq('email', email);
        await avisarPosibleAtaqueLogin_(email, nuevosIntentos);
      }
    }

    return responder({ error: 'Email o contraseña incorrectos.' }, 401);
  }

  // Login correcto: se limpia cualquier contador previo de este email.
  await admin.from('intentos_login_fallidos').delete().eq('email', email);

  return responder({
    access_token: resultado.session.access_token,
    refresh_token: resultado.session.refresh_token,
  });
});
