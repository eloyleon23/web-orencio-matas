// Botón y modal de ayuda — Área de Clientes (catálogo, Mis pedidos,
// propuesta). Fase A del desarrollo de ayuda (30/11/2026): guía
// estática en acordeón, accesible por teclado y lector de pantalla.
// Requiere un elemento ".navbar-om__usuario" con un "#botonSalir"
// dentro (igual que notificaciones.js) — se inserta justo antes.
//
// Usa <details>/<summary> nativos para el acordeón: foco, Enter/Espacio
// y el estado abierto/cerrado los da el navegador sin JS propio.
window.iniciarAyudaCliente_ = function () {
    const contenedorUsuario = document.querySelector('.navbar-om__usuario');
    const botonSalir = document.getElementById('botonSalir');
    if (!contenedorUsuario) return;

    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'boton-ayuda-navbar';
    boton.id = 'botonAyuda';
    boton.title = 'Ayuda';
    boton.setAttribute('aria-haspopup', 'dialog');
    boton.setAttribute('aria-label', 'Ayuda sobre el Área de Clientes');
    boton.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<circle cx="12" cy="12" r="10"></circle>' +
            '<path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>' +
            '<line x1="12" y1="17" x2="12.01" y2="17"></line>' +
        '</svg>' +
        '<span class="boton-ayuda-navbar__texto">Ayuda</span>';
    // El menú de hamburguesa de supabase-client.js envuelve, en cuanto
    // el DOM está listo, todo lo que hubiera entonces dentro de
    // ".navbar-om__usuario" en un ".navbar-om__menu-panel" propio —
    // así que "botonSalir" puede ya no colgar directamente de
    // "contenedorUsuario" cuando esta función se ejecuta (siempre
    // después, tras comprobar la sesión). Insertarlo en SU padre
    // actual (el panel, o el propio contenedor si el menú aún no se
    // ha montado) funciona en los dos casos.
    if (botonSalir && botonSalir.parentNode) botonSalir.parentNode.insertBefore(boton, botonSalir);
    else contenedorUsuario.appendChild(boton);

    const overlay = document.createElement('div');
    overlay.className = 'modal-ayuda-overlay';
    overlay.id = 'modalAyudaOverlay';
    overlay.innerHTML =
        '<div class="modal-ayuda" role="dialog" aria-modal="true" aria-labelledby="modalAyudaTitulo">' +
            '<div class="modal-ayuda__cabecera">' +
                '<h2 id="modalAyudaTitulo">Ayuda — Área de Clientes</h2>' +
                '<button type="button" class="modal-ayuda__cerrar" id="botonCerrarAyuda" aria-label="Cerrar ayuda">✕</button>' +
            '</div>' +
            '<div class="modal-ayuda__tour">' +
                '<button type="button" class="boton-secundario" id="botonIniciarTourCliente" style="width:auto; margin:0; padding:9px 16px;">' +
                    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px; margin-right:6px;"><polygon points="3 11 22 2 13 21 11 13 3 11"></polygon></svg>' +
                    'Hacer un recorrido guiado' +
                '</button>' +
            '</div>' +
            '<div class="modal-ayuda__cuerpo" id="modalAyudaCuerpo">' + contenidoAyudaCliente_() + '</div>' +
        '</div>';
    document.body.appendChild(overlay);

    const panel = overlay.querySelector('.modal-ayuda');
    const botonCerrar = overlay.querySelector('#botonCerrarAyuda');
    let foco_previo = null;

    function focosVisibles_() {
        return Array.prototype.filter.call(
            panel.querySelectorAll('button, [href], summary, input, select, textarea, [tabindex]:not([tabindex="-1"])'),
            function (el) { return !el.disabled && el.offsetParent !== null; }
        );
    }

    function abrirModal_() {
        foco_previo = document.activeElement;
        overlay.classList.add('activo');
        document.addEventListener('keydown', alTecleear_);
        botonCerrar.focus();
    }

    function cerrarModal_() {
        overlay.classList.remove('activo');
        document.removeEventListener('keydown', alTecleear_);
        if (foco_previo && typeof foco_previo.focus === 'function') foco_previo.focus();
    }

    function alTecleear_(ev) {
        if (ev.key === 'Escape') { ev.preventDefault(); cerrarModal_(); return; }
        if (ev.key !== 'Tab') return;
        const focos = focosVisibles_();
        if (focos.length === 0) return;
        const primero = focos[0], ultimo = focos[focos.length - 1];
        if (ev.shiftKey && document.activeElement === primero) { ev.preventDefault(); ultimo.focus(); }
        else if (!ev.shiftKey && document.activeElement === ultimo) { ev.preventDefault(); primero.focus(); }
    }

    boton.addEventListener('click', abrirModal_);
    botonCerrar.addEventListener('click', cerrarModal_);
    overlay.addEventListener('click', function (ev) { if (ev.target === overlay) cerrarModal_(); });

    // Fase C (30/11/2026) — el tour interactivo se lanza SOLO bajo
    // demanda desde aquí, nunca solo; cierra primero esta modal para
    // no tener dos overlays a la vez.
    overlay.querySelector('#botonIniciarTourCliente').addEventListener('click', function () {
        cerrarModal_();
        window.iniciarTour_([
            { selector: '#buscador', titulo: 'Busca en tu catálogo', texto: 'Escribe el nombre o la referencia de un producto para encontrarlo al momento.' },
            { selector: '.producto-tarjeta', titulo: 'Tu catálogo', texto: 'Cada tarjeta es un producto de tu catálogo personalizado, con tu precio y tus condiciones.' },
            { selector: '#btnMiPedido', titulo: 'Tu pedido en curso', texto: 'Aquí ves lo que llevas añadido. Pulsa para revisarlo antes de enviarlo.' },
            { selector: '#enlaceMisPedidos', titulo: 'Mis pedidos', texto: 'Desde aquí consultas el estado y el seguimiento de todos tus pedidos ya enviados.' },
            { selector: '#botonChatCliente', titulo: 'Habla con tu comercial', texto: 'Escribe directamente por el chat: texto, fotos, audio, documentos o un pedido compartido.' },
            { selector: '#campanaNotificaciones', titulo: 'Notificaciones', texto: 'Te avisa de cambios de estado en tus pedidos y de mensajes nuevos del chat.' },
        ]);
    });
};

// Diagrama de flujo de estados (2/12/2026) — mismos colores e iconos
// que usa el panel de gestión (ICONOS_ESTADO_ en gestion/pedidos.html
// y gestion/calendario.html), duplicados aquí a propósito (cada
// página independiente, mismo criterio que el resto del área de
// clientes) porque este archivo se carga también en páginas que no
// cargan esas otras. Aquí solo hace falta la secuencia — a diferencia
// de la versión de gestión, el cliente no necesita saber qué rol
// actúa en cada paso.
const ESTADOS_DIAGRAMA_CLIENTE_ = [
    { id: 'recibida', etiqueta: 'Recibida', color: '#1976D2', soft: 'rgba(25,118,210,0.12)', icono: '<path d="M22 12h-6l-2 3h-4l-2-3H2"></path><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"></path>' },
    { id: 'en_revision', etiqueta: 'En revisión', color: '#a16207', soft: 'rgba(161,98,7,0.12)', icono: '<circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>' },
    { id: 'confirmada', etiqueta: 'Confirmada', color: '#0369a1', soft: 'rgba(3,105,161,0.12)', icono: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline>' },
    { id: 'en_preparacion', etiqueta: 'En preparación', color: '#b7791f', soft: 'rgba(183,121,31,0.14)', icono: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line>' },
    { id: 'lista_para_enviar', etiqueta: 'Lista para enviar', color: '#6b46c1', soft: 'rgba(107,70,193,0.14)', icono: '<polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>' },
    { id: 'en_reparto', etiqueta: 'En reparto', color: '#0f766e', soft: 'rgba(15,118,110,0.14)', icono: '<rect x="1" y="3" width="15" height="13"></rect><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon><circle cx="5.5" cy="18.5" r="2.5"></circle><circle cx="18.5" cy="18.5" r="2.5"></circle>' },
    { id: 'entregada', etiqueta: 'Entregada', color: '#388E3C', soft: 'rgba(56,142,60,0.12)', icono: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"></path><line x1="4" y1="22" x2="4" y2="15"></line>' },
];
const ESTADO_RECHAZADA_DIAGRAMA_ = { etiqueta: 'Rechazada', color: '#D32F2F', soft: 'rgba(211,47,47,0.12)', icono: '<circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line>' };

function circuloEstadoDiagrama_(e) {
    return '<div style="display:flex; flex-direction:column; align-items:center; gap:4px; width:82px; text-align:center;">' +
        '<div style="width:34px; height:34px; border-radius:50%; background:' + e.soft + '; color:' + e.color + '; display:flex; align-items:center; justify-content:center; flex:none;">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:17px; height:17px;" aria-hidden="true">' + e.icono + '</svg>' +
        '</div>' +
        '<span style="font-size:0.72rem; font-weight:700; color:' + e.color + ';">' + e.etiqueta + '</span>' +
    '</div>';
}
function flechaDiagrama_() {
    return '<span style="color:var(--muted); flex:none; font-size:1.1rem;" aria-hidden="true">→</span>';
}

// Secuencia simple para el cliente: solo hace falta reconocer en qué
// fase va cada pedido, no el porqué de cada paso (eso es la versión de
// gestión, en ayuda-gestion.js).
function diagramaEstadosCliente_() {
    return '<div style="display:flex; flex-wrap:wrap; align-items:center; gap:4px; margin:10px 0 6px;">' +
        ESTADOS_DIAGRAMA_CLIENTE_.map(function (e, i) {
            return (i ? flechaDiagrama_() : '') + circuloEstadoDiagrama_(e);
        }).join('') +
    '</div>' +
    '<p style="font-size:0.78rem; color:var(--muted); margin:0;">' +
        'Desde «En revisión» tu comercial también puede rechazar el pedido: ' +
        '<span style="display:inline-flex; align-items:center; gap:4px; vertical-align:-6px;">' + circuloEstadoDiagrama_(ESTADO_RECHAZADA_DIAGRAMA_) + '</span>' +
        ' En ese caso puedes hablar con él por el chat para ver qué ha pasado.' +
    '</p>';
}

function contenidoAyudaCliente_() {
    function seccion_(id, titulo, html, abierta) {
        return (
            '<details class="ayuda-acordeon__item"' + (abierta ? ' open' : '') + '>' +
                '<summary id="' + id + '">' + titulo + '</summary>' +
                '<div class="ayuda-acordeon__contenido">' + html + '</div>' +
            '</details>'
        );
    }
    return (
        '<div class="ayuda-acordeon">' +
        seccion_('ayudaQueEs', 'Qué es el Área de Clientes',
            '<p>El Área de Clientes es donde consultas tu catálogo personalizado, añades productos a tu pedido y haces seguimiento de lo que ya has enviado, directamente con Orencio Matas, sin pasar por el correo o el teléfono.</p>', true) +
        seccion_('ayudaAcceso', 'Acceder a tu cuenta',
            '<p>Entra con el email y la contraseña que te haya dado tu comercial. La primera vez tendrás que establecer tu propia contraseña desde el enlace que recibiste por correo.</p>' +
            '<p>Si en tu empresa hay varias personas con acceso, cada una tiene su propio usuario, pero todas ven el mismo catálogo, precios y pedidos de la empresa.</p>') +
        seccion_('ayudaCatalogo', 'El catálogo',
            '<p>Ves solo los productos y precios que tu comercial ha configurado para tu empresa. Puedes buscar por nombre o referencia, filtrar por familia/subfamilia y marcar productos como destacados.</p>' +
            '<p>Al abrir un producto puedes ampliar la imagen haciendo clic sobre ella, y copiar su referencia con el botón de copiar.</p>') +
        seccion_('ayudaPedido', 'Hacer un pedido',
            '<p>Añade productos a <strong>«Mi pedido»</strong> desde el catálogo (sueltos o por cajas) y, cuando esté completo, pulsa <strong>«Enviar pedido»</strong>. Puedes añadir instrucciones generales o una nota a una línea concreta.</p>' +
            '<p>Una vez enviado, el pedido pasa al equipo de Orencio Matas para su revisión — ya no se puede editar desde tu lado.</p>') +
        seccion_('ayudaSeguimiento', 'Seguir tus pedidos',
            '<p>En <strong>«Mis pedidos»</strong> ves el estado de cada uno. Esta es la secuencia por la que pasa:</p>' +
            diagramaEstadosCliente_() +
            '<p>Al abrir un pedido ves también el transportista, el albarán y la fecha estimada de entrega, cuando el equipo los haya rellenado.</p>') +
        seccion_('ayudaChat', 'El chat',
            '<p>Desde el botón de chat puedes escribir directamente a tu comercial: texto, fotos, audio, documentos, referencias a productos, o compartir uno de tus pedidos. Se actualiza solo mientras lo tienes abierto.</p>') +
        seccion_('ayudaNotificaciones', 'Notificaciones',
            '<p>La campana (arriba, junto a tu nombre) te avisa de:</p>' +
            '<ul style="margin:4px 0 10px; padding-left:20px; font-size:0.9rem;">' +
                '<li>Cada cambio de estado de uno de tus pedidos — por ejemplo, en cuanto pasa a «En reparto».</li>' +
                '<li>Cada mensaje nuevo del chat con tu comercial.</li>' +
            '</ul>' +
            '<p>El número rojo sobre la campana indica cuántos avisos tienes sin leer; al abrirla se marcan como leídos. Se comprueba sola cada 60 segundos, así que no hace falta recargar la página para verlas llegar.</p>') +
        seccion_('ayudaFaq', 'Preguntas frecuentes',
            '<p><strong>¿Puedo cambiar un pedido después de enviarlo?</strong> No desde tu lado — escribe por el chat a tu comercial para pedir el cambio.</p>' +
            '<p><strong>¿Por qué no veo un producto que antes sí veía?</strong> Tu catálogo lo configura tu comercial; si falta algo, pregúntale por el chat.</p>' +
            '<p><strong>¿Qué hago si olvido mi contraseña?</strong> Usa el enlace «¿Has olvidado tu contraseña?» en la pantalla de acceso.</p>') +
        '</div>'
    );
}
