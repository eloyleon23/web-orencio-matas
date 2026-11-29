// Notificaciones del panel de gestión — campana + modal, compartidas
// por todas las páginas de gestion/*.html. Requiere que la página ya
// haya cargado supabase-client.js, tenga en el DOM un elemento
// ".navbar-om__usuario" (la campana se inserta ahí, antes de lo que ya
// hubiera) y haya pasado ya por exigirRolAreaClientes_ (o similar).
//
// window.iniciarNotificaciones_(cliente, miId) monta la UI y devuelve
// { pedidosSinLeer, clientesSinLeer, onCambio(fn) } — dos Set() vivos
// (siempre leen el estado actual, aunque se reasignen por dentro) con
// los id de pedido/cliente que tienen algún aviso sin leer para este
// usuario, y una forma de suscribirse a cuando cambie algo (marcar
// como leído, o el refresco periódico) para repintar la tabla.
window.iniciarNotificaciones_ = async function (cliente, miId) {
    const ESTADOS_LABEL_ = {
        recibida: 'Recibida', en_preparacion: 'En preparación', lista_para_enviar: 'Lista para enviar',
        en_reparto: 'En reparto', entregada: 'Entregada',
    };

    function escapar_(s) { return String(s || '').replace(/</g, '&lt;'); }
    function desenvolver_(x) { return Array.isArray(x) ? x[0] : x; }
    function hace_(fechaIso) {
        const minutos = Math.round((Date.now() - new Date(fechaIso).getTime()) / 60000);
        if (minutos < 1) return 'ahora mismo';
        if (minutos < 60) return 'hace ' + minutos + ' min';
        const horas = Math.round(minutos / 60);
        if (horas < 24) return 'hace ' + horas + ' h';
        return 'hace ' + Math.round(horas / 24) + ' d';
    }
    function ordenarAvisos_(lista) {
        lista.sort(function (a, b) {
            const aLeido = a.leido_en ? 1 : 0, bLeido = b.leido_en ? 1 : 0;
            if (aLeido !== bLeido) return aLeido - bLeido;
            return new Date(b.creado_en).getTime() - new Date(a.creado_en).getTime();
        });
    }

    const estado_ = { avisos: [], listeners: [], pedidosSinLeer: new Set(), clientesSinLeer: new Set() };

    function notificarCambio_() { estado_.listeners.forEach(function (fn) { fn(); }); }

    function recalcularSets_() {
        const pedidos = new Set();
        const clientes = new Set();
        estado_.avisos.forEach(function (a) {
            if (a.leido_en) return;
            if (a.pedido_id) pedidos.add(a.pedido_id);
            if (a.cliente_id) clientes.add(a.cliente_id);
        });
        estado_.pedidosSinLeer = pedidos;
        estado_.clientesSinLeer = clientes;
    }

    async function cargar_() {
        const { data, error } = await cliente
            .from('notificaciones_destinatarios')
            .select('id, leido_en, notificaciones(id, tipo, pedido_id, cliente_id, estado_anterior, estado_nuevo, creado_en, clientes(empresa, profiles!clientes_id_fkey(nombre, apellidos)))')
            .eq('destinatario_id', miId)
            .order('creado_en', { foreignTable: 'notificaciones', ascending: false })
            .limit(200);
        if (error) { console.warn('No se han podido cargar las notificaciones:', error.message); return; }

        estado_.avisos = (data || []).map(function (fila) {
            const n = desenvolver_(fila.notificaciones) || {};
            const clienteInfo = desenvolver_(n.clientes) || {};
            const perfilCliente = desenvolver_(clienteInfo.profiles) || {};
            return {
                id: fila.id, leido_en: fila.leido_en, tipo: n.tipo,
                pedido_id: n.pedido_id, cliente_id: n.cliente_id,
                estado_anterior: n.estado_anterior, estado_nuevo: n.estado_nuevo, creado_en: n.creado_en,
                clienteNombre: clienteInfo.empresa || [perfilCliente.nombre, perfilCliente.apellidos].filter(Boolean).join(' ') || 'un cliente',
            };
        });
        ordenarAvisos_(estado_.avisos);
        recalcularSets_();
    }

    // ── UI: campana en el navbar ─────────────────────────────────────
    const contenedorUsuario = document.querySelector('.navbar-om__usuario');
    const campana = document.createElement('button');
    campana.type = 'button';
    campana.className = 'campana-notificaciones';
    campana.id = 'campanaNotificaciones';
    campana.title = 'Notificaciones';
    campana.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"></path>' +
            '<path d="M13.73 21a2 2 0 0 1-3.46 0"></path>' +
        '</svg>' +
        '<span class="campana-notificaciones__badge" id="campanaBadge" hidden></span>';
    if (contenedorUsuario) contenedorUsuario.insertBefore(campana, contenedorUsuario.firstChild);

    const overlay = document.createElement('div');
    overlay.className = 'modal-notificaciones-overlay';
    overlay.id = 'modalNotificacionesOverlay';
    overlay.innerHTML =
        '<div class="modal-notificaciones">' +
            '<div class="modal-notificaciones__cabecera">' +
                '<h2>Notificaciones</h2>' +
                '<div style="display:flex; gap:8px; align-items:center;">' +
                    '<button type="button" class="boton-secundario" id="botonMarcarTodasLeidas" style="width:auto; margin:0; padding:6px 12px; font-size:0.8rem;">Marcar todas como leídas</button>' +
                    '<button type="button" class="modal-notificaciones__cerrar" id="botonCerrarNotificaciones" aria-label="Cerrar">✕</button>' +
                '</div>' +
            '</div>' +
            '<div class="modal-notificaciones__lista" id="listaNotificaciones"></div>' +
        '</div>';
    document.body.appendChild(overlay);

    const badge = campana.querySelector('#campanaBadge');
    const lista = overlay.querySelector('#listaNotificaciones');

    function actualizarBadge_() {
        const sinLeer = estado_.avisos.filter(function (a) { return !a.leido_en; }).length;
        badge.hidden = sinLeer === 0;
        badge.textContent = sinLeer > 99 ? '99+' : String(sinLeer);
        campana.classList.toggle('campana-notificaciones--con-avisos', sinLeer > 0);
    }

    async function marcarLeida_(id, leida) {
        const aviso = estado_.avisos.find(function (a) { return a.id === id; });
        if (!aviso) return;
        const valor = leida ? new Date().toISOString() : null;
        const { error } = await cliente.from('notificaciones_destinatarios').update({ leido_en: valor }).eq('id', id);
        if (error) { console.warn('No se ha podido marcar la notificación:', error.message); return; }
        aviso.leido_en = valor;
        ordenarAvisos_(estado_.avisos);
        recalcularSets_();
        pintarLista_();
        actualizarBadge_();
        notificarCambio_();
    }

    async function marcarTodasLeidas_() {
        const sinLeerIds = estado_.avisos.filter(function (a) { return !a.leido_en; }).map(function (a) { return a.id; });
        if (sinLeerIds.length === 0) return;
        const ahora = new Date().toISOString();
        const { error } = await cliente.from('notificaciones_destinatarios').update({ leido_en: ahora }).in('id', sinLeerIds);
        if (error) { console.warn('No se han podido marcar las notificaciones:', error.message); return; }
        estado_.avisos.forEach(function (a) { if (!a.leido_en) a.leido_en = ahora; });
        recalcularSets_();
        pintarLista_();
        actualizarBadge_();
        notificarCambio_();
    }

    function textoAviso_(a) {
        if (a.tipo === 'chat_mensaje') {
            return '<strong>' + escapar_(a.clienteNombre) + '</strong> te ha escrito un mensaje en el chat.';
        }
        const antes = ESTADOS_LABEL_[a.estado_anterior] || a.estado_anterior;
        const despues = ESTADOS_LABEL_[a.estado_nuevo] || a.estado_nuevo;
        return 'El pedido de <strong>' + escapar_(a.clienteNombre) + '</strong> pasó de «' + escapar_(antes) + '» a «' + escapar_(despues) + '».';
    }

    function pintarLista_() {
        if (estado_.avisos.length === 0) {
            lista.innerHTML = '<div class="modal-notificaciones__vacio">No hay notificaciones todavía.</div>';
            return;
        }
        lista.innerHTML = estado_.avisos.map(function (a) {
            return (
                '<div class="item-notificacion' + (a.leido_en ? '' : ' item-notificacion--sin-leer') + '">' +
                    '<span class="item-notificacion__punto"></span>' +
                    '<div class="item-notificacion__cuerpo">' +
                        '<div class="item-notificacion__texto">' + textoAviso_(a) + '</div>' +
                        '<div class="item-notificacion__meta">' +
                            hace_(a.creado_en) +
                            (a.pedido_id ? ' · <a href="pedidos.html?pedido=' + a.pedido_id + '" data-id-aviso="' + a.id + '" class="enlace-aviso-pedido">Ver pedido</a>' : '') +
                            (a.tipo === 'chat_mensaje' && a.cliente_id
                                ? ' · <a href="clientes.html?cliente=' + a.cliente_id + '&chat=1" data-id-aviso="' + a.id + '" class="enlace-aviso-cliente">Ver chat</a>'
                                : (a.cliente_id ? ' · <a href="clientes.html?cliente=' + a.cliente_id + '" data-id-aviso="' + a.id + '" class="enlace-aviso-cliente">Ver cliente</a>' : '')) +
                        '</div>' +
                    '</div>' +
                    '<button type="button" class="item-notificacion__marcar" data-id="' + a.id + '" data-leido="' + (a.leido_en ? '1' : '0') + '" title="' + (a.leido_en ? 'Marcar como no leída' : 'Marcar como leída') + '">' + (a.leido_en ? '↺' : '✓') + '</button>' +
                '</div>'
            );
        }).join('');

        lista.querySelectorAll('.item-notificacion__marcar').forEach(function (boton) {
            boton.addEventListener('click', function () { marcarLeida_(boton.dataset.id, boton.dataset.leido !== '1'); });
        });
        lista.querySelectorAll('.enlace-aviso-pedido, .enlace-aviso-cliente').forEach(function (enlace) {
            enlace.addEventListener('click', function (ev) {
                ev.preventDefault();
                const destino = enlace.getAttribute('href');
                marcarLeida_(enlace.dataset.idAviso, true).then(function () { window.location.href = destino; });
            });
        });
    }

    function abrirModal_() { pintarLista_(); overlay.classList.add('activo'); }
    function cerrarModal_() { overlay.classList.remove('activo'); }

    campana.addEventListener('click', abrirModal_);
    overlay.querySelector('#botonCerrarNotificaciones').addEventListener('click', cerrarModal_);
    overlay.addEventListener('click', function (ev) { if (ev.target === overlay) cerrarModal_(); });
    overlay.querySelector('#botonMarcarTodasLeidas').addEventListener('click', marcarTodasLeidas_);

    await cargar_();
    actualizarBadge_();

    // Refresco periódico — así un cambio de estado hecho por otro
    // usuario (u otra pestaña propia) acaba encendiendo la campana sin
    // tener que recargar la página.
    setInterval(async function () {
        await cargar_();
        actualizarBadge_();
        if (overlay.classList.contains('activo')) pintarLista_();
        notificarCambio_();
    }, 60000);

    return {
        get pedidosSinLeer() { return estado_.pedidosSinLeer; },
        get clientesSinLeer() { return estado_.clientesSinLeer; },
        onCambio: function (fn) { estado_.listeners.push(fn); },
    };
};
