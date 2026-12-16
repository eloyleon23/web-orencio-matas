// Cliente Supabase compartido por todas las páginas del área de
// clientes. La clave "anon" es pública por diseño de Supabase: lo que
// protege los datos es Row Level Security, nunca el secreto de esta
// clave.
//
// window.SUPABASE_URL/SUPABASE_ANON_KEY NUNCA se hardcodean aquí — los
// define assets/entorno.js (que tiene que cargarse ANTES que este
// archivo en cada página), para poder apuntar a demo o a producción
// sin tocar ni una línea de este archivo. Si faltan, falla ruidosamente
// en vez de intentar seguir con un cliente roto o sin definir.
if (!window.SUPABASE_URL || !window.SUPABASE_ANON_KEY) {
    throw new Error('Falta assets/entorno.js (o no se cargó antes que supabase-client.js) — SUPABASE_URL/SUPABASE_ANON_KEY sin definir.');
}

// Botón de mostrar/ocultar contraseña — a petición de Eloy, en cualquier
// campo type="password" del Área de Clientes. Se usa junto a la clase
// .campo-con-ver-contrasena (ver estilos.css): envuelve el <input> en un
// <div class="campo-con-ver-contrasena"> con este botón dentro, y se
// llama una vez por campo con el id del input y el id del botón. No usa
// Font Awesome (ninguna página del Área de Clientes lo carga) — iconos
// SVG en línea, mismo estilo trazado que ICONO_MENU_/ICONO_CERRAR_MENU_
// más abajo en este mismo archivo.
const OM_ICONO_OJO_ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7Z"></path><circle cx="12" cy="12" r="3"></circle></svg>';
const OM_ICONO_OJO_TACHADO_ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 7 11 7a18.5 18.5 0 0 1-2.16 3.19m-3.27 2.6A10.94 10.94 0 0 1 12 18c-7 0-11-7-11-7a18.5 18.5 0 0 1 4.22-5.19"></path>' +
    '<path d="M1 1l22 22"></path><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"></path></svg>';
window.activarVerContrasena_ = function (idInput, idBoton) {
    const input = document.getElementById(idInput);
    const boton = document.getElementById(idBoton);
    if (!input || !boton) return;
    boton.innerHTML = OM_ICONO_OJO_;
    boton.setAttribute('aria-label', 'Mostrar contraseña');
    boton.title = 'Mostrar contraseña';
    boton.addEventListener('click', function () {
        const mostrando = input.type === 'text';
        input.type = mostrando ? 'password' : 'text';
        boton.innerHTML = mostrando ? OM_ICONO_OJO_ : OM_ICONO_OJO_TACHADO_;
        boton.title = mostrando ? 'Mostrar contraseña' : 'Ocultar contraseña';
        boton.setAttribute('aria-label', boton.title);
    });
};

// Avisos flotantes (toast), compartidos por todas las páginas del área
// de clientes — a petición de Eloy (4/12/2026): varios avisos de éxito
// o error se pintaban en un <div> fijo de la página (p. ej.
// "modalAvisoError" en gestion/pedidos.html) que podía quedar fuera de
// la vista ("más abajo") sin que el usuario llegara a verlo — el caso
// real que lo disparó: al intentar añadir un producto que ya estaba en
// el pedido, saltaba un error de "duplicate key" que nadie veía.
// Tres tonos, cada uno con su color: 'confirmacion' (azul, acción
// completada con éxito), 'aviso' (amarillo, restricción o advertencia
// — no ha pasado nada malo, pero no se ha podido hacer lo pedido) y
// 'error' (rojo, fallo real). Se crea el contenedor la primera vez que
// hace falta, flotante y por encima de cualquier modal.
window.mostrarAvisoToast_ = function (mensaje, tipo) {
    let contenedor = document.getElementById('om-toast-contenedor');
    if (!contenedor) {
        contenedor = document.createElement('div');
        contenedor.id = 'om-toast-contenedor';
        contenedor.style.cssText =
            'position:fixed; top:16px; right:16px; z-index:99999; display:flex; flex-direction:column; ' +
            'gap:8px; max-width:360px; pointer-events:none;';
        document.body.appendChild(contenedor);
    }
    const ESTILOS_TOAST_ = {
        confirmacion: { bg: '#1976D2', borde: '#125a9c' },
        aviso: { bg: '#b7791f', borde: '#8a5a14' },
        error: { bg: '#dc2626', borde: '#991b1b' },
    };
    const estilo = ESTILOS_TOAST_[tipo] || ESTILOS_TOAST_.confirmacion;
    const toast = document.createElement('div');
    toast.style.cssText =
        'padding:12px 16px; background:' + estilo.bg + '; border-left:4px solid ' + estilo.borde + '; ' +
        'border-radius:8px; box-shadow:0 4px 14px rgba(0,0,0,0.2); color:#fff; font-size:0.86rem; ' +
        'font-weight:600; line-height:1.35; opacity:0; transform:translateY(-8px); ' +
        'transition:opacity .25s ease, transform .25s ease; pointer-events:auto;';
    toast.textContent = mensaje;
    contenedor.appendChild(toast);
    requestAnimationFrame(function () { toast.style.opacity = '1'; toast.style.transform = 'translateY(0)'; });
    const vida = tipo === 'error' ? 6000 : 4000;
    setTimeout(function () {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(-8px)';
        setTimeout(function () { toast.remove(); }, 260);
    }, vida);
};

// "simulacion", si se pasa true, usa una clave de almacenamiento
// distinta ('sb-simulacion-auth') — así la sesión de simulación de un
// cliente vive aparte de la sesión normal del comercial/administrador
// en el mismo navegador (misma pestaña o distinta, da igual): abrir
// una simulación nunca puede cerrar ni pisar la sesión de quien la
// abre. Ver area-clientes/simular.html.
// Si no se indica explícitamente (true/false), se usa el valor
// ambiente "window.enSimulacionAreaClientes_" — lo fija cada página
// nada más detectar "?simulacion=1" (catalogo.html, mis-pedidos.html,
// propuesta.html) y vale "false"/"undefined" en cualquier otra
// página, así que esto nunca cambia nada fuera de esas tres. Hace
// falta porque las funciones compartidas de assets/propuesta-cliente.js
// (obtenerOCrearBorradorPropuesta_, listarPropuestasCliente_…) llaman
// a esta función SIN pasarle nada — si no fuera por este valor
// ambiente, usarían siempre el almacenamiento normal (el de quien está
// simulando) en vez del de la simulación, por mucho que la propia
// página ya hubiera resuelto bien su "cliente" local.
window.obtenerClienteSupabase_ = function (simulacion) {
    const usarSimulacion = simulacion !== undefined ? simulacion : !!window.enSimulacionAreaClientes_;
    const clave = usarSimulacion ? '_clienteSupabaseSimulacion' : '_clienteSupabase';
    if (!window[clave]) {
        window[clave] = window.supabase.createClient(
            window.SUPABASE_URL,
            window.SUPABASE_ANON_KEY,
            usarSimulacion ? { auth: { storageKey: 'sb-simulacion-auth' } } : undefined
        );
    }
    return window[clave];
};

// Quién ha abierto la simulación en curso en ESTA pestaña (id +
// nombre del comercial/oficina/administrador) — lo deja en
// sessionStorage simular.html nada más entrar (ver ese archivo).
// Devuelve null fuera de una simulación o si no se pudo leer. Usado
// al crear/enviar un pedido en nombre del cliente durante la
// simulación, para dejar constancia de quién lo hizo (a petición de
// Eloy, 3/12/2026) — ver window.enviarPropuesta_ en propuesta-cliente.js.
window.obtenerStaffSimulacion_ = function () {
    if (!window.enSimulacionAreaClientes_) return null;
    try {
        const bruto = sessionStorage.getItem('om_simulacion_staff_');
        return bruto ? JSON.parse(bruto) : null;
    } catch (e) {
        return null;
    }
};

// Empresa (clientes.id) a la que pertenece el usuario autenticado —
// Fase 15 (varios usuarios de acceso por cliente). El contacto
// original de cada empresa sigue teniendo el mismo uuid que su propio
// id; un usuario adicional tiene uno distinto, apuntando a la misma
// empresa vía profiles.cliente_id. TODO el código del lado cliente
// (catálogo, pedidos, chat, notificaciones) debe usar esto como "mi
// cliente_id" en vez de su propio id de usuario — su propio id sigue
// siendo correcto para lo que de verdad es por-usuario (autor de un
// mensaje de chat, lector, destinatario de una notificación…).
window.obtenerMiClienteId_ = async function (cliente, miId) {
    const { data, error } = await cliente.from('profiles').select('cliente_id').eq('id', miId).single();
    if (error || !data) return null;
    return data.cliente_id;
};

// Comprueba que haya una sesión activa; si no, redirige al login.
// Usarlo al principio de cualquier página que requiera estar logueado.
// "rutaLogin" varía según la profundidad de la página (p. ej.
// '../index.html' desde dentro de gestion/).
//
// Se añade "?next=<URL completa de esta página>" al login — así, tras
// iniciar sesión, index.html puede volver exactamente a donde se
// quería ir (p. ej. el enlace "Ver chat" de un aviso por correo,
// gestion/clientes.html?cliente=...&chat=1) en vez de acabar siempre
// en la pantalla por defecto de su rol, que no llevaba ningún parámetro.
// Sin esto, cualquier enlace profundo abierto sin sesión activa en ese
// navegador (el caso típico: el correo se abre en el móvil, no en el
// ordenador donde ya se había iniciado sesión) se perdía en el salto
// por el login.
window.exigirSesionAreaClientes_ = async function (rutaLogin) {
    const cliente = window.obtenerClienteSupabase_();
    const { data } = await cliente.auth.getSession();
    if (!data.session) {
        const base = rutaLogin || 'index.html';
        const separador = base.indexOf('?') === -1 ? '?' : '&';
        window.location.href = base + separador + 'next=' + encodeURIComponent(window.location.href);
        return null;
    }

    // Defensa en profundidad (Fase 31, bug real 4/12/2026): el enlace
    // de invitación/recuperación de Supabase deja una sesión ACTIVA en
    // cuanto se abre, antes de que la persona escriba ninguna
    // contraseña (detectSessionInUrl, ver establecer-contrasena.html).
    // Ninguna página de la aplicación debe fiarse de "hay sesión" a
    // secas: hace falta además que esta cuenta haya fijado de verdad su
    // contraseña, y que no esté desactivada.
    const { data: perfil } = await cliente.from('profiles')
        .select('activo, contrasena_establecida').eq('id', data.session.user.id).maybeSingle();
    const dir = (rutaLogin || 'index.html').replace(/[^/]*$/, '');
    if (perfil && perfil.activo === false) {
        await cliente.auth.signOut();
        window.location.href = dir + 'index.html';
        return null;
    }
    if (perfil && perfil.contrasena_establecida === false) {
        await cliente.auth.signOut();
        window.location.href = dir + 'establecer-contrasena.html';
        return null;
    }
    return data.session;
};

// Exige además que el rol del usuario sea uno de los permitidos — para
// las páginas del panel de gestión. Si no hay sesión o el rol no
// cuadra, redirige y no deja seguir.
window.exigirRolAreaClientes_ = async function (rolesPermitidos, rutaLogin, rutaSinPermiso) {
    const sesion = await window.exigirSesionAreaClientes_(rutaLogin);
    if (!sesion) return null;

    const cliente = window.obtenerClienteSupabase_();
    const { data: perfil, error } = await cliente
        .from('profiles')
        .select('rol, nombre, apellidos')
        .eq('id', sesion.user.id)
        .single();

    if (error || !perfil || !rolesPermitidos.includes(perfil.rol)) {
        window.location.href = rutaSinPermiso || rutaLogin || 'index.html';
        return null;
    }
    // Se guarda el rol ya confirmado para que la página de gestión
    // SIGUIENTE pueda mostrar de entrada los enlaces de "Usuarios"/
    // "Accesos" sin esperar a esta misma consulta (ver
    // aplicarCacheRolSidebar_ más abajo) — nunca se usa para decidir
    // permisos de verdad, solo para no hacer parpadear el sidebar
    // mientras se repite esta comprobación real en cada página.
    try { sessionStorage.setItem('om_rol_cache_', perfil.rol); } catch (e) { /* almacenamiento no disponible */ }
    return { sesion, perfil };
};

// Aplica YA, sin esperar red, el último rol confirmado (si lo hay) a
// los enlaces de sidebar que solo ve administrador — para que no se
// vean parpadear (aparecer tarde) al navegar entre páginas de gestión.
// Se llama como primera línea del script de cada página, antes del
// "await exigirRolAreaClientes_"; ese await, al resolver, confirma o
// corrige esto con el dato real (siempre gana la comprobación real).
window.aplicarCacheRolSidebar_ = function () {
    // Durante una simulación interna (ver resolverRolAreaClientesConSimulacion_
    // más abajo) este caché pertenece a la sesión REAL de quien simula
    // (normalmente administrador), nunca al rol simulado — mostrar aquí
    // "Usuarios"/"Accesos" antes de tiempo estaría mal casi siempre
    // (el rol simulado normalmente no es administrador). Se deja sin
    // aplicar; la comprobación real de más abajo corrige enseguida.
    if (new URLSearchParams(window.location.search).get('simulacion') === '1') return;
    try {
        if (sessionStorage.getItem('om_rol_cache_') === 'administrador') {
            document.querySelectorAll('#enlaceUsuarios, #enlaceAccesos, #enlaceActividad').forEach(function (el) { el.style.display = 'block'; });
        }
    } catch (e) { /* almacenamiento no disponible — se queda como estaba, sin parpadeo que evitar */ }
};

// Enlaces del menú lateral de gestión que son solo de administrador
// (Usuarios/Accesos/Configuración/Actividad) — a petición de Eloy
// (3/12/2026): antes "Actividad" la veía cualquier interno, y daba
// demasiada información de la empresa (altas, bajas, accesos…) a quien
// no debía. "Estadísticas" solo la ven comercial y administrador —
// oficina y almacén NO (petición de Eloy, 3/12/2026 y, tras validar,
// ampliada el 4/12/2026 para excluir también a almacén). Centralizado
// aquí porque las 10 páginas de gestión
// repetían exactamente la misma lógica — se llama con el ROL YA
// CONFIRMADO por exigirRolAreaClientes_/resolverRolAreaClientesConSimulacion_
// (real o, durante una simulación interna, el del usuario simulado),
// nunca antes de esa comprobación.
window.aplicarVisibilidadMenuGestion_ = function (rol) {
    ['enlaceUsuarios', 'enlaceAccesos', 'enlaceConfiguracion', 'enlaceActividad'].forEach(function (id) {
        document.querySelectorAll('#' + id).forEach(function (el) { el.style.display = rol === 'administrador' ? 'block' : 'none'; });
    });
    document.querySelectorAll('#enlaceEstadisticas').forEach(function (el) { el.style.display = (rol === 'comercial' || rol === 'administrador') ? 'block' : 'none'; });
};

// Igual que exigirRolAreaClientes_, pero además entiende "?simulacion=1"
// en la URL (petición de Eloy, 3/12/2026: un administrador tiene que
// poder "ver como" cualquier usuario interno — comercial/almacén/
// oficina — para validar qué ve o diagnosticar un problema, sin usar
// su contraseña ni tocar su propia sesión). El enlace lo genera la
// Edge Function simular-acceso-interno (solo administrador puede
// llamarla) y lo abre area-clientes/simular.html en una pestaña
// aparte, que ya deja la sesión simulada lista en su propio
// almacenamiento (storageKey "sb-simulacion-auth", ver
// obtenerClienteSupabase_ más arriba) antes de redirigir aquí con
// "?simulacion=1" — por eso esta función NUNCA pide credenciales de
// nuevo, solo recoge esa sesión ya abierta.
//
// OJO: a diferencia de la simulación de CLIENTES (de solo lectura,
// salvo crear pedidos), aquí NO hay ningún bloqueo de acciones — es
// una sesión real de ese usuario, así que cualquier cosa que se haga
// mientras se simula queda registrada en BBDD como si la hubiera hecho
// esa persona (p. ej. "confirmado_por" sería su id, no el del
// administrador). Por eso el aviso de la banda lo deja explícito.
window.resolverRolAreaClientesConSimulacion_ = async function (rolesPermitidos, rutaLogin, rutaSinPermiso) {
    const enSimulacion = new URLSearchParams(window.location.search).get('simulacion') === '1';
    // Mismo criterio que catalogo.html/mis-pedidos.html/propuesta.html:
    // se fija YA, antes de cualquier llamada a obtenerClienteSupabase_()
    // sin argumentos (incluida la de aquí abajo), para que use siempre
    // el almacenamiento de la simulación y nunca el de quien simula.
    window.enSimulacionAreaClientes_ = enSimulacion;
    if (!enSimulacion) {
        const resultado = await window.exigirRolAreaClientes_(rolesPermitidos, rutaLogin, rutaSinPermiso);
        return resultado ? Object.assign({ enSimulacion: false }, resultado) : null;
    }

    const cliente = window.obtenerClienteSupabase_(true);
    const { data } = await cliente.auth.getSession();
    if (!data.session) {
        document.body.innerHTML =
            '<div class="envoltorio-centrado"><div class="tarjeta"><h1>La simulación ha caducado.</h1>' +
            '<p class="ayuda">Vuelve a generarla desde el listado de Usuarios.</p></div></div>';
        return null;
    }
    const { data: perfil, error } = await cliente
        .from('profiles')
        .select('rol, nombre, apellidos')
        .eq('id', data.session.user.id)
        .single();
    if (error || !perfil || !rolesPermitidos.includes(perfil.rol)) {
        document.body.innerHTML =
            '<div class="envoltorio-centrado"><div class="tarjeta"><h1>Sin acceso.</h1>' +
            '<p class="ayuda">El usuario simulado no tiene permiso para ver esta página.</p></div></div>';
        return null;
    }

    const nombreSimulado = [perfil.nombre, perfil.apellidos].filter(Boolean).join(' ') || '(sin nombre)';
    const banda = document.createElement('div');
    banda.className = 'banda-simulacion';
    banda.style.display = 'flex';
    banda.style.alignItems = 'center';
    banda.style.justifyContent = 'center';
    banda.style.gap = '14px';
    banda.style.flexWrap = 'wrap';
    const textoBanda = document.createElement('span');
    textoBanda.textContent = 'MODO SIMULACIÓN — estás viendo el panel como ' + nombreSimulado + ' (' + perfil.rol +
        '). Cualquier acción que hagas aquí queda registrada como si la hubiera hecho esa persona.';
    // Botón propio de salir — igual que en la simulación de clientes
    // (catalogo.html): cierra la sesión simulada (nunca la de quien
    // simula, que vive en otro almacenamiento) y cierra la pestaña.
    // Se añade aquí, no reutilizando el "Cerrar sesión" normal del
    // navbar (cada página de gestión ya lo cablea a su manera después
    // de esta llamada), para no pisarle su propio manejador. Bug real
    // reportado por Eloy (4/12/2026): faltaba este botón.
    const botonSalirSimulacion = document.createElement('button');
    botonSalirSimulacion.type = 'button';
    botonSalirSimulacion.textContent = 'Salir de la simulación';
    botonSalirSimulacion.style.cssText =
        'flex:none; width:auto; margin:0; padding:5px 12px; font-size:0.8rem; font-weight:700; ' +
        'border:1px solid rgba(255,255,255,0.6); border-radius:6px; background:transparent; color:#fff; cursor:pointer;';
    botonSalirSimulacion.addEventListener('click', async function () {
        botonSalirSimulacion.disabled = true;
        try { await cliente.auth.signOut(); } catch (e) { /* no crítico — se cierra igual */ }
        window.close();
    });
    banda.appendChild(textoBanda);
    banda.appendChild(botonSalirSimulacion);
    document.body.prepend(banda);
    document.body.style.paddingTop = '34px';

    return { sesion: data.session, perfil: perfil, enSimulacion: true };
};

// Modal de confirmación con estilo propio, en vez del confirm()
// nativo del navegador (sin marca y sin forma de resaltar que la
// acción es delicada). Crea la modal en el DOM la primera vez que se
// llama y la reutiliza después. Devuelve una promesa: true si se
// confirma, false si se cancela o se cierra de cualquier otra forma.
window.confirmarModal_ = function (titulo, texto, textoBotonConfirmar, peligroso) {
    let overlay = document.getElementById('modalConfirmarOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'modalConfirmarOverlay';
        overlay.className = 'modal-confirmar-overlay';
        overlay.innerHTML =
            '<div class="modal-confirmar">' +
                '<h3 class="modal-confirmar__titulo" id="modalConfirmarTitulo"></h3>' +
                '<p class="modal-confirmar__texto" id="modalConfirmarTexto"></p>' +
                '<div class="modal-confirmar__botones">' +
                    '<button type="button" class="boton-secundario" id="modalConfirmarCancelar">Cancelar</button>' +
                    '<button type="button" class="boton-principal" id="modalConfirmarAceptar"></button>' +
                '</div>' +
            '</div>';
        document.body.appendChild(overlay);
    }

    document.getElementById('modalConfirmarTitulo').textContent = titulo;
    document.getElementById('modalConfirmarTexto').textContent = texto;
    const botonAceptar = document.getElementById('modalConfirmarAceptar');
    botonAceptar.textContent = textoBotonConfirmar || 'Confirmar';
    botonAceptar.style.background = peligroso ? 'var(--danger)' : '';

    overlay.classList.add('activo');

    return new Promise(function (resolve) {
        function cerrar_(resultado) {
            overlay.classList.remove('activo');
            botonAceptar.removeEventListener('click', onAceptar_);
            document.getElementById('modalConfirmarCancelar').removeEventListener('click', onCancelar_);
            overlay.removeEventListener('click', onFondo_);
            resolve(resultado);
        }
        function onAceptar_() { cerrar_(true); }
        function onCancelar_() { cerrar_(false); }
        function onFondo_(ev) { if (ev.target === overlay) cerrar_(false); }

        botonAceptar.addEventListener('click', onAceptar_);
        document.getElementById('modalConfirmarCancelar').addEventListener('click', onCancelar_);
        overlay.addEventListener('click', onFondo_);
    });
};

// Menú de hamburguesa de ".navbar-om__usuario" en móvil — se monta
// solo, sin que cada página tenga que llamarlo ni tocar su HTML: en
// cuanto el DOM está listo, si hay un ".navbar-om__usuario" (lo tienen
// todas las páginas del área de clientes), envuelve todo lo que ya
// hubiera ahí (insignia de rol, "Mis pedidos", campana de avisos,
// "Cerrar sesión"...) en un panel propio y le añade delante el botón
// de hamburguesa. En escritorio no se nota (el panel es
// "display:contents" — sus hijos se comportan como si colgaran
// directamente de ".navbar-om__usuario", igual que antes). En móvil,
// el botón es lo único que se ve siempre EN SU SITIO (nunca se mueve
// ni pasa a formar parte del desplegable) y solo cambia de icono
// (☰ / ✕); el panel es lo único que se abre y cierra debajo. También
// sirve de sitio único para alojar lo que se añada ahí en el futuro,
// sin volver a amontonar botones envueltos en varias líneas.
document.addEventListener('DOMContentLoaded', function () {
    const contenedor = document.querySelector('.navbar-om__usuario');
    if (!contenedor || contenedor.querySelector('.navbar-om__menu-boton')) return;

    const panel = document.createElement('div');
    panel.className = 'navbar-om__menu-panel';
    while (contenedor.firstChild) panel.appendChild(contenedor.firstChild);

    // Páginas de gestion/*.html: el menú lateral ("Clientes", "Dar de
    // alta", "Pedidos"...) se amontonaba envuelto en varias líneas en
    // móvil — se clonan sus enlaces (nunca se mueven: en escritorio
    // tiene que seguir viéndose el propio menú lateral) delante de lo
    // demás, con un separador, y ".panel-lateral" se oculta en móvil
    // por CSS a partir de aquí en adelante.
    const menuLateral = document.querySelector('.panel-lateral');
    if (menuLateral) {
        const grupoLateral = document.createDocumentFragment();
        menuLateral.querySelectorAll('a').forEach(function (a) {
            const clon = a.cloneNode(true);
            clon.classList.add('navbar-om__enlace-lateral');
            grupoLateral.appendChild(clon);
        });
        const separador = document.createElement('div');
        separador.className = 'navbar-om__menu-separador';
        grupoLateral.appendChild(separador);
        panel.insertBefore(grupoLateral, panel.firstChild);
    }

    const ICONO_MENU_ =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
            '<line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="18" x2="21" y2="18"></line>' +
        '</svg>';
    const ICONO_CERRAR_MENU_ =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
            '<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>' +
        '</svg>';
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'navbar-om__menu-boton';
    boton.setAttribute('aria-label', 'Menú');
    boton.innerHTML = ICONO_MENU_;

    contenedor.appendChild(boton);
    contenedor.appendChild(panel);

    function alternar_(abrir) {
        panel.classList.toggle('navbar-om__menu-panel--abierto', abrir);
        boton.innerHTML = abrir ? ICONO_CERRAR_MENU_ : ICONO_MENU_;
    }

    boton.addEventListener('click', function (ev) {
        ev.stopPropagation();
        alternar_(!panel.classList.contains('navbar-om__menu-panel--abierto'));
    });
    document.addEventListener('click', function (ev) {
        if (!panel.classList.contains('navbar-om__menu-panel--abierto')) return;
        if (!ev.target.closest('.navbar-om__usuario')) alternar_(false);
    });
    window.addEventListener('resize', function () {
        if (window.innerWidth > 640) alternar_(false);
    });
});

// Menú de acciones (⋮) de cada fila de tabla (gestion/clientes.html,
// usuarios.html, pedidos.html) — ".menu-fila-panel" vive normalmente
// dentro de su celda, posicionado "position:absolute" relativo a ella.
// El problema: esa celda está dentro de ".tabla-scroll" (overflow-x:
// auto para las tablas anchas), y un contenedor con overflow en un eje
// recorta TAMBIÉN el otro eje (y a cualquier descendiente, aunque sea
// "position:fixed" — el recorte de "overflow" ocurre al pintar, no
// depende de qué posicionamiento use el descendiente) — así que el
// menú desplegable se quedaba cortado por el borde de la tabla en vez
// de flotar por encima de lo que hubiera debajo. Única forma real de
// librarlo del recorte: sacarlo del todo de ".tabla-scroll" mientras
// esté abierto (se teletransporta a <body>, con position:fixed y sus
// coordenadas calculadas a mano) y devolverlo a su sitio original al
// cerrarse — dónde estaba se guarda con un comentario-marcador en el
// DOM. Los botones de dentro del panel siguen siendo exactamente los
// mismos nodos (nunca se clonan), así que cualquier "addEventListener"
// puesto sobre ellos sigue funcionando iguel; lo único que cambia es
// que la delegación de clics de cada página tiene que escuchar en
// "document" en vez de en el cuerpo de la tabla, para seguir oyendo
// los clics de un panel que, mientras está abierto, ya no cuelga de
// ahí.
window.abrirMenuFila_ = function (boton, panel) {
    if (!panel.dataset.flotando) {
        const marcador = document.createComment('menu-fila-marcador');
        panel.before(marcador);
        panel._marcadorMenuFila = marcador;
        document.body.appendChild(panel);
        panel.dataset.flotando = '1';
    }
    panel.style.position = 'fixed';
    const r = boton.getBoundingClientRect();
    const anchoMenu = panel.offsetWidth || 200;
    let izquierda = r.right - anchoMenu;
    if (izquierda < 8) izquierda = 8;
    const alturaMenu = panel.offsetHeight || 0;
    // Si no cabe debajo del botón, se abre hacia arriba en su lugar —
    // para filas cerca del final de la pantalla.
    const arriba = (r.bottom + alturaMenu + 8) > window.innerHeight && r.top > alturaMenu;
    panel.style.top = (arriba ? (r.top - alturaMenu - 4) : (r.bottom + 4)) + 'px';
    panel.style.left = izquierda + 'px';
};
window.cerrarMenuFila_ = function (panel) {
    if (panel.dataset.flotando && panel._marcadorMenuFila && panel._marcadorMenuFila.parentNode) {
        panel._marcadorMenuFila.replaceWith(panel);
        panel.style.position = '';
        panel.style.top = '';
        panel.style.left = '';
        delete panel.dataset.flotando;
    }
    panel.classList.remove('menu-fila-panel--abierto');
};
// Cierra cualquier menú de fila abierto en la página — se usa tanto al
// hacer clic fuera como antes de abrir otro distinto (solo uno a la
// vez) y antes de repintar la tabla entera.
window.cerrarMenusFilaAbiertos_ = function () {
    document.querySelectorAll('.menu-fila-panel--abierto').forEach(window.cerrarMenuFila_);
};
document.addEventListener('scroll', function () { window.cerrarMenusFilaAbiertos_(); }, true);
window.addEventListener('resize', function () { window.cerrarMenusFilaAbiertos_(); });
