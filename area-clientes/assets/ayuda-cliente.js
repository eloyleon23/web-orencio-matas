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
            '<p>En <strong>«Mis pedidos»</strong> ves el estado de cada uno: Recibida, En revisión, Confirmada, Rechazada, En preparación, Lista para enviar, En reparto o Entregada. Al abrir un pedido ves también el transportista, el albarán y la fecha estimada de entrega, cuando el equipo los haya rellenado.</p>') +
        seccion_('ayudaChat', 'El chat',
            '<p>Desde el botón de chat puedes escribir directamente a tu comercial: texto, fotos, audio, documentos, referencias a productos, o compartir uno de tus pedidos. Se actualiza solo mientras lo tienes abierto.</p>') +
        seccion_('ayudaNotificaciones', 'Notificaciones',
            '<p>La campana te avisa de cambios de estado en tus pedidos y de mensajes de chat nuevos. El número indica cuántos avisos tienes sin leer.</p>') +
        seccion_('ayudaFaq', 'Preguntas frecuentes',
            '<p><strong>¿Puedo cambiar un pedido después de enviarlo?</strong> No desde tu lado — escribe por el chat a tu comercial para pedir el cambio.</p>' +
            '<p><strong>¿Por qué no veo un producto que antes sí veía?</strong> Tu catálogo lo configura tu comercial; si falta algo, pregúntale por el chat.</p>' +
            '<p><strong>¿Qué hago si olvido mi contraseña?</strong> Usa el enlace «¿Has olvidado tu contraseña?» en la pantalla de acceso.</p>') +
        '</div>'
    );
}
