// Botón y modal de ayuda — panel de gestión (gestion/*.html). Fase B
// del desarrollo de ayuda (30/11/2026): mismo patrón que
// ayuda-cliente.js (acordeón nativo, modal accesible con foco
// atrapado/Escape/devolución de foco), pero con las secciones
// "Usuarios" y "Accesos" visibles SOLO si el rol conectado es
// administrador — el resto del contenido es igual para
// comercial/almacén/oficina/administrador.
//
// window.iniciarAyudaGestion_(rol) — "rol" es el rol ya resuelto por
// exigirRolAreaClientes_ en la propia página (resultado.perfil.rol).
window.iniciarAyudaGestion_ = function (rol) {
    const contenedorUsuario = document.querySelector('.navbar-om__usuario');
    const botonSalir = document.getElementById('botonSalir');
    if (!contenedorUsuario) return;

    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'boton-ayuda-navbar';
    boton.id = 'botonAyuda';
    boton.title = 'Ayuda';
    boton.setAttribute('aria-haspopup', 'dialog');
    boton.setAttribute('aria-label', 'Ayuda sobre el panel de gestión');
    boton.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<circle cx="12" cy="12" r="10"></circle>' +
            '<path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>' +
            '<line x1="12" y1="17" x2="12.01" y2="17"></line>' +
        '</svg>' +
        '<span class="boton-ayuda-navbar__texto">Ayuda</span>';
    // Igual que en ayuda-cliente.js: el menú de hamburguesa de
    // supabase-client.js puede haber movido ya "botonSalir" dentro de
    // su propio ".navbar-om__menu-panel" cuando esta función se
    // ejecuta — insertar relativo a SU padre actual funciona en los
    // dos casos.
    if (botonSalir && botonSalir.parentNode) botonSalir.parentNode.insertBefore(boton, botonSalir);
    else contenedorUsuario.appendChild(boton);

    const overlay = document.createElement('div');
    overlay.className = 'modal-ayuda-overlay';
    overlay.id = 'modalAyudaOverlay';
    overlay.innerHTML =
        '<div class="modal-ayuda" role="dialog" aria-modal="true" aria-labelledby="modalAyudaTitulo">' +
            '<div class="modal-ayuda__cabecera">' +
                '<h2 id="modalAyudaTitulo">Ayuda — Panel de gestión</h2>' +
                '<button type="button" class="modal-ayuda__cerrar" id="botonCerrarAyuda" aria-label="Cerrar ayuda">✕</button>' +
            '</div>' +
            '<div class="modal-ayuda__tour">' +
                '<button type="button" class="boton-secundario" id="botonIniciarTourGestion" style="width:auto; margin:0; padding:9px 16px;">' +
                    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px; margin-right:6px;"><polygon points="3 11 22 2 13 21 11 13 3 11"></polygon></svg>' +
                    'Hacer un recorrido guiado' +
                '</button>' +
            '</div>' +
            '<div class="modal-ayuda__cuerpo" id="modalAyudaCuerpo">' + contenidoAyudaGestion_(rol) + '</div>' +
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

    // Fase D (30/11/2026) — igual que en ayuda-cliente.js, bajo
    // demanda. Los pasos de Usuarios/Accesos se incluyen siempre:
    // tour.js solo los muestra si el enlace está VISIBLE de verdad en
    // esta página (lo decide el propio rol, ya resuelto más arriba en
    // la página), nunca por duplicar aquí esa comprobación. Los pasos
    // propios de la tabla de pedidos (filtros, exportar) se omiten
    // solos cuando el tour se lanza desde cualquier otra página de
    // gestión, al no existir ahí ese elemento.
    overlay.querySelector('#botonIniciarTourGestion').addEventListener('click', function () {
        cerrarModal_();
        window.iniciarTour_([
            { selector: '.panel-lateral a[href="clientes.html"]', titulo: 'Clientes', texto: 'Ficha, acciones (editar, bloquear, asignar comercial, personalizar catálogo), chat y «Simular acceso» de cada cliente.' },
            { selector: '.panel-lateral a[href="pedidos.html"]', titulo: 'Pedidos', texto: 'Todos los pedidos que llegan del portal de clientes, con sus filtros y su detalle.' },
            { selector: '#filtroEstado', titulo: 'Filtros de pedidos', texto: 'Filtra por estado, cliente, comercial y fechas, o busca por número de pedido.' },
            { selector: '#tablaPedidos', titulo: 'La tabla', texto: 'El menú de tres puntos de cada fila abre «Ver resumen» (solo consulta, con botón de imprimir) o «Editar», con las líneas, el histórico de estados y el seguimiento.' },
            { selector: '#botonExportarCsv', titulo: 'Exportar CSV', texto: 'Descarga la lista de pedidos filtrada tal como se ve en la tabla.' },
            { selector: '.panel-lateral a[href="calendario.html"]', titulo: 'Calendario', texto: 'Las entregas previstas, a partir de la fecha estimada de cada pedido. Se rellena solo. Desde aquí también se crean las hojas de ruta del reparto (botón «Crear hoja de ruta»).' },
            { selector: '.panel-lateral a[href="estadisticas.html"]', titulo: 'Estadísticas', texto: 'Una vista rápida del volumen de pedidos y la actividad de clientes y comerciales.' },
            { selector: '.panel-lateral a[href="actividad.html"]', titulo: 'Actividad', texto: 'El registro de auditoría: quién hizo cada cambio y cuándo.' },
            { selector: '.panel-lateral a[href="usuarios.html"]', titulo: 'Usuarios', texto: 'Altas internas del equipo y sus estados de cuenta. Solo lo ve un administrador.' },
            { selector: '.panel-lateral a[href="accesos.html"]', titulo: 'Accesos', texto: 'Historial de inicios de sesión reales. Solo lo ve un administrador.' },
            { selector: '#campanaNotificaciones', titulo: 'Notificaciones', texto: 'Avisa de pedidos nuevos y mensajes de chat nuevos. Se comprueba sola cada 60 segundos.' },
        ]);
    });
};

// Diagrama de flujo de estados (2/12/2026) — mismos colores e iconos
// que ICONOS_ESTADO_ en gestion/pedidos.html y gestion/calendario.html
// (duplicado aquí a propósito, cada página independiente). A
// diferencia de la versión de ayuda-cliente.js, aquí cada paso lleva
// además su detalle: qué rol actúa, qué pasa y qué se puede/no se
// puede hacer en ese estado.
const ESTADOS_DIAGRAMA_GESTION_ = [
    {
        id: 'recibida', etiqueta: 'Recibida', color: '#1976D2', soft: 'rgba(25,118,210,0.12)',
        icono: '<path d="M22 12h-6l-2 3h-4l-2-3H2"></path><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"></path>',
        rol: 'Comercial / oficina', ocurre: 'El cliente acaba de enviar el pedido desde su catálogo — todavía no lo ha visto nadie del equipo.',
        puede: 'Pasarlo a «En revisión».', noPuede: 'Editar sus líneas — el pedido llega tal como lo armó el cliente.',
    },
    {
        id: 'en_revision', etiqueta: 'En revisión', color: '#a16207', soft: 'rgba(161,98,7,0.12)',
        icono: '<circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>',
        rol: 'Comercial / oficina', ocurre: 'Alguien del equipo está comprobando stock, precios y condiciones antes de aceptarlo.',
        puede: 'Sustituir/quitar/añadir líneas, y pasarlo a «Confirmada» o a «Rechazada».', noPuede: 'El cliente todavía no puede ver el resultado de la revisión.',
    },
    {
        id: 'confirmada', etiqueta: 'Confirmada', color: '#0369a1', soft: 'rgba(3,105,161,0.12)',
        icono: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline>',
        rol: 'Comercial / oficina', ocurre: 'El pedido queda aceptado tal cual, listo para que almacén lo prepare.',
        puede: 'Pasarlo a «En preparación».', noPuede: 'Rechazarlo desde aquí — rechazar solo existe desde «En revisión».',
    },
    {
        id: 'en_preparacion', etiqueta: 'En preparación', color: '#b7791f', soft: 'rgba(183,121,31,0.14)',
        icono: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line>',
        rol: 'Almacén', ocurre: 'Se preparan físicamente los productos — aquí es normal que una cantidad pedida se rectifique por falta de stock.',
        puede: 'Rectificar cantidades servidas y pasarlo a «Lista para enviar».', noPuede: 'Rechazar el pedido — si hay un problema grave, se habla con comercial/oficina.',
    },
    {
        id: 'lista_para_enviar', etiqueta: 'Lista para enviar', color: '#6b46c1', soft: 'rgba(107,70,193,0.14)',
        icono: '<polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>',
        rol: 'Oficina / administrador', ocurre: 'Los bultos ya están preparados y, si hace falta, etiquetados — al llegar aquí se pide el número de bultos y si imprimir sus etiquetas.',
        puede: 'Añadirlo a una hoja de ruta y pasarlo a «En reparto».', noPuede: 'Modificar las líneas del pedido — cualquier cambio de contenido ya debió hacerse antes, en preparación.',
    },
    {
        id: 'en_reparto', etiqueta: 'En reparto', color: '#0f766e', soft: 'rgba(15,118,110,0.14)',
        icono: '<rect x="1" y="3" width="15" height="13"></rect><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon><circle cx="5.5" cy="18.5" r="2.5"></circle><circle cx="18.5" cy="18.5" r="2.5"></circle>',
        rol: 'Oficina / administrador', ocurre: 'El pedido ya ha salido con el repartidor — al llegar aquí se piden el número de albarán y de factura.',
        puede: 'Marcarlo como «Entregada» cuando el repartidor confirme la entrega.', noPuede: 'Nada más sobre el pedido en sí — el seguimiento real pasa por la hoja de ruta del día.',
    },
    {
        id: 'entregada', etiqueta: 'Entregada', color: '#388E3C', soft: 'rgba(56,142,60,0.12)',
        icono: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"></path><line x1="4" y1="22" x2="4" y2="15"></line>',
        rol: 'Oficina / administrador', ocurre: 'Fin del flujo — el cliente la ve como entregada en «Mis pedidos».',
        puede: 'Consultar su histórico completo.', noPuede: 'Avanzar más — solo administrador puede retroceder un pedido entregado si hiciera falta corregir algo.',
    },
];
const ESTADO_RECHAZADA_GESTION_ = {
    etiqueta: 'Rechazada', color: '#D32F2F', soft: 'rgba(211,47,47,0.12)',
    icono: '<circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line>',
    rol: 'Comercial / oficina', ocurre: 'Rama lateral desde «En revisión» — el pedido no se acepta (sin stock, error, petición del cliente…).',
    puede: 'Reactivarlo de vuelta a «En revisión» si hiciera falta.', noPuede: 'Seguir ningún otro paso del flujo normal mientras esté rechazada.',
};

function circuloEstadoDiagramaGestion_(e) {
    return '<div style="display:flex; flex-direction:column; align-items:center; gap:4px; width:84px; text-align:center;">' +
        '<div style="width:34px; height:34px; border-radius:50%; background:' + e.soft + '; color:' + e.color + '; display:flex; align-items:center; justify-content:center; flex:none;">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:17px; height:17px;" aria-hidden="true">' + e.icono + '</svg>' +
        '</div>' +
        '<span style="font-size:0.72rem; font-weight:700; color:' + e.color + ';">' + e.etiqueta + '</span>' +
    '</div>';
}

function diagramaEstadosGestion_() {
    let html = '<div style="display:flex; flex-wrap:wrap; align-items:center; gap:4px; margin:10px 0 14px;">' +
        ESTADOS_DIAGRAMA_GESTION_.map(function (e, i) {
            return (i ? '<span style="color:var(--muted); flex:none; font-size:1.1rem;" aria-hidden="true">→</span>' : '') + circuloEstadoDiagramaGestion_(e);
        }).join('') +
        '<span style="color:var(--muted); flex:none; font-size:1.1rem;" aria-hidden="true">(rama desde «En revisión»)</span>' +
        circuloEstadoDiagramaGestion_(ESTADO_RECHAZADA_GESTION_) +
    '</div>';
    html += '<table style="width:100%; border-collapse:collapse; font-size:0.84rem;">' +
        '<thead><tr style="text-align:left; color:var(--muted); font-size:0.74rem;">' +
            '<th style="padding:4px 8px 4px 0;">Estado</th><th style="padding:4px 8px;">Rol</th><th style="padding:4px 8px;">Qué ocurre</th><th style="padding:4px 8px;">Se puede</th><th style="padding:4px 0;">No se puede</th>' +
        '</tr></thead><tbody>' +
        ESTADOS_DIAGRAMA_GESTION_.concat([ESTADO_RECHAZADA_GESTION_]).map(function (e) {
            return '<tr style="border-top:1px solid var(--border);">' +
                '<td style="padding:6px 8px 6px 0; font-weight:700; color:' + e.color + '; white-space:nowrap;">' + e.etiqueta + '</td>' +
                '<td style="padding:6px 8px; white-space:nowrap;">' + e.rol + '</td>' +
                '<td style="padding:6px 8px;">' + e.ocurre + '</td>' +
                '<td style="padding:6px 8px;">' + e.puede + '</td>' +
                '<td style="padding:6px 0;">' + e.noPuede + '</td>' +
            '</tr>';
        }).join('') +
    '</tbody></table>';
    return html;
}

function contenidoAyudaGestion_(rol) {
    const esAdmin = rol === 'administrador';
    function seccion_(id, titulo, html, abierta) {
        return (
            '<details class="ayuda-acordeon__item"' + (abierta ? ' open' : '') + '>' +
                '<summary id="' + id + '">' + titulo + '</summary>' +
                '<div class="ayuda-acordeon__contenido">' + html + '</div>' +
            '</details>'
        );
    }
    let html = '<div class="ayuda-acordeon">';
    html += seccion_('ayudaPanel', 'Qué es el panel de gestión',
        '<p>Desde aquí el equipo atiende los pedidos que llegan del portal de clientes, gestiona la ficha de cada cliente y hace seguimiento de entregas y actividad.</p>' +
        '<p>Hay cuatro roles: <strong>comercial</strong> (solo sus clientes y pedidos asignados), <strong>almacén</strong> (preparación y envío), <strong>oficina</strong> (todo lo administrativo) y <strong>administrador</strong> (todo lo anterior, más Usuarios y Accesos).</p>', true);
    html += seccion_('ayudaClientes', 'Clientes',
        '<p>Alta individual o masiva, edición, bloqueo (corta el acceso sin borrar el historial), asignar comercial, personalizar catálogo/precios/condiciones, chat y «Simular acceso» (ver exactamente lo que ve el cliente, nunca para actuar en su nombre).</p>');
    html += seccion_('ayudaPedidos', 'Pedidos',
        '<p>La tabla se filtra por estado, cliente, comercial y fechas. Cada pedido sigue siempre esta secuencia, con «Rechazada» como única rama lateral (desde «En revisión»):</p>' +
        diagramaEstadosGestion_() +
        '<p>Al pasar a <strong>«Lista para enviar»</strong> se pide el número de bultos y si se quieren imprimir ya sus etiquetas; al pasar a <strong>«En reparto»</strong> se piden el albarán y la factura — los dos pasos son obligatorios, no se puede avanzar sin rellenarlos.</p>' +
        '<p>Desde el detalle se añaden además notas internas (nunca visibles para el cliente) y se puede exportar a CSV, generar etiquetas en PDF y añadir el pedido a una hoja de ruta.</p>');
    html += seccion_('ayudaCalendario', 'Calendario y hojas de ruta',
        '<p>El calendario se rellena solo, a partir de la fecha estimada de entrega de cada pedido — no hay que crear esa parte a mano. Se puede filtrar por comercial y por cliente.</p>' +
        '<p>Además, desde el botón <strong>«Crear hoja de ruta»</strong> se arma el reparto del día: un listado ordenado de entregas (bultos, cliente, población, nº de albarán/factura, cobro, recogida), con líneas que pueden venir de un pedido ya gestionado o añadirse sueltas. Los días con alguna hoja de ruta muestran un icono de camión — si hay varias ese día, se puede elegir cuál abrir. Desde la propia hoja se reordenan las entregas, se edita o se elimina, y se exporta/imprime en PDF para dársela al repartidor.</p>' +
        '<p>También se puede añadir un pedido a una hoja de ruta ya existente (o crear una nueva) directamente desde «Pedidos», en el menú de tres puntos de cada fila o en su detalle.</p>');
    html += seccion_('ayudaEstadisticas', 'Estadísticas',
        '<p>Una vista rápida del volumen de pedidos, su desglose por estado y los clientes/comerciales con más actividad.</p>');
    html += seccion_('ayudaActividad', 'Actividad',
        '<p>El registro de auditoría: quién hizo cada cambio y cuándo. Un comercial ve solo lo de sus propios clientes; administrador, oficina y almacén ven todo.</p>');
    if (esAdmin) {
        html += seccion_('ayudaUsuarios', 'Usuarios (administrador)',
            '<p>Altas internas del equipo (comercial, almacén, oficina, administrador) y sus estados de cuenta: pendiente de activar, activo o bloqueado.</p>');
        html += seccion_('ayudaAccesos', 'Accesos (administrador)',
            '<p>Historial de inicios de sesión reales — nunca cuenta como acceso entrar a una cuenta de cliente mediante «Simular acceso».</p>');
    }
    html += seccion_('ayudaNotificaciones', 'Notificaciones',
        '<p>La campana (arriba, junto a tu rol) avisa de:</p>' +
        '<ul style="margin:4px 0 10px; padding-left:20px; font-size:0.9rem;">' +
            '<li><strong>Pedidos nuevos</strong> — en cuanto un cliente envía uno, a comercial/oficina/administrador.</li>' +
            '<li><strong>Cambios de estado</strong> relevantes para tu rol — por ejemplo, almacén cuando un pedido pasa a «En preparación»; oficina/administrador cuando pasa a «Lista para enviar» o «En reparto».</li>' +
            '<li><strong>Mensajes de chat nuevos</strong> de cualquier cliente que tengas asignado (o de todos, si no eres comercial).</li>' +
        '</ul>' +
        '<p>El número rojo indica cuántos avisos tienes sin leer; se comprueba sola cada 60 segundos. Si tienes un chat abierto, se refresca solo al llegar un mensaje, sin esperar a ese ciclo.</p>' +
        '<p>El cliente, por su parte, solo recibe avisos de los cambios de estado de SUS pedidos y de los mensajes de SU chat — nunca ve el resto de la actividad interna.</p>');
    html += seccion_('ayudaBuenasPracticas', 'Buenas prácticas',
        '<p>Pasa un pedido a «En revisión» en cuanto lo mires. Usa «Simular acceso» solo para ver, nunca para actuar por el cliente. Las notas internas nunca las ve el cliente. No existe eliminar un cliente — bloquear conserva todo su historial.</p>');
    html += '</div>';
    return html;
}
