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
            { selector: '#tablaPedidos', titulo: 'La tabla', texto: 'El menú de tres puntos de cada fila abre «Ver detalle», con las líneas, el histórico de estados y el seguimiento.' },
            { selector: '#botonExportarCsv', titulo: 'Exportar CSV', texto: 'Descarga la lista de pedidos filtrada tal como se ve en la tabla.' },
            { selector: '.panel-lateral a[href="calendario.html"]', titulo: 'Calendario', texto: 'Las entregas previstas, a partir de la fecha estimada de cada pedido. Se rellena solo.' },
            { selector: '.panel-lateral a[href="estadisticas.html"]', titulo: 'Estadísticas', texto: 'Una vista rápida del volumen de pedidos y la actividad de clientes y comerciales.' },
            { selector: '.panel-lateral a[href="actividad.html"]', titulo: 'Actividad', texto: 'El registro de auditoría: quién hizo cada cambio y cuándo.' },
            { selector: '.panel-lateral a[href="usuarios.html"]', titulo: 'Usuarios', texto: 'Altas internas del equipo y sus estados de cuenta. Solo lo ve un administrador.' },
            { selector: '.panel-lateral a[href="accesos.html"]', titulo: 'Accesos', texto: 'Historial de inicios de sesión reales. Solo lo ve un administrador.' },
            { selector: '#campanaNotificaciones', titulo: 'Notificaciones', texto: 'Avisa de pedidos nuevos y mensajes de chat nuevos. Se comprueba sola cada 60 segundos.' },
        ]);
    });
};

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
        '<p>La tabla se filtra por estado, cliente, comercial y fechas. Cada pedido sigue siempre esta secuencia: <strong>Recibida → En revisión → Confirmada (o Rechazada) → En preparación → Lista para enviar → En reparto → Entregada</strong>.</p>' +
        '<p>Desde el detalle se añaden notas internas (nunca visibles para el cliente) y los datos de seguimiento (transportista, albarán, factura, bultos, fecha estimada). También se puede exportar a CSV y generar etiquetas en PDF.</p>');
    html += seccion_('ayudaCalendario', 'Calendario de entregas',
        '<p>Se rellena solo, a partir de la fecha estimada de entrega de cada pedido — no hay pantalla propia para crear una entrada a mano. Se puede filtrar por comercial.</p>');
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
        '<p>La campana avisa de pedidos nuevos y mensajes de chat nuevos. Se comprueba sola cada 60 segundos; si tienes un chat abierto, se refresca solo al llegar un mensaje.</p>');
    html += seccion_('ayudaBuenasPracticas', 'Buenas prácticas',
        '<p>Pasa un pedido a «En revisión» en cuanto lo mires. Usa «Simular acceso» solo para ver, nunca para actuar por el cliente. Las notas internas nunca las ve el cliente. No existe eliminar un cliente — bloquear conserva todo su historial.</p>');
    html += '</div>';
    return html;
}
