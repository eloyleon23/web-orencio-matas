// Notificaciones — campana + modal, compartidas por TODAS las páginas
// del área de clientes: tanto el panel de gestión (gestion/*.html)
// como las páginas del propio cliente (catalogo.html, mis-pedidos.html,
// propuesta.html). Requiere que la página ya haya cargado
// supabase-client.js, tenga en el DOM un elemento ".navbar-om__usuario"
// (la campana se inserta ahí, antes de lo que ya hubiera) y haya
// pasado ya por exigirRolAreaClientes_/exigirSesionAreaClientes_ (o
// similar).
//
// window.iniciarNotificaciones_(cliente, miId, miToken) monta la UI y
// devuelve { pedidosSinLeer, clientesSinLeer, onCambio(fn) } — dos
// Set() vivos (siempre leen el estado actual, aunque se reasignen por
// dentro) con los id de pedido/cliente que tienen algún aviso sin leer
// para este usuario, y una forma de suscribirse a cuando cambie algo
// (marcar como leído, o el refresco periódico) para repintar la tabla.
// "miToken" solo hace falta para los propios clientes (para poder
// abrir su chat directamente desde el aviso) — en gestión se puede
// omitir.
//
// Cada aviso ("notificaciones") se reparte a varios destinatarios
// ("notificaciones_destinatarios") — entre ellos, desde la Fase 11,
// también el propio cliente del pedido/chat en cuestión. Un mismo
// aviso se lee de forma distinta según quién lo mire: "esParaMi" marca
// cuando el destinatario ES el cliente del aviso (nunca un miembro del
// equipo viendo el aviso de OTRO cliente), y cambia tanto el texto
// ("Tu pedido..." en vez de "El pedido de Fulanito...") como el enlace
// (a mis-pedidos.html/el propio chat flotante, en vez de a
// gestion/pedidos.html o gestion/clientes.html).
window.iniciarNotificaciones_ = async function (cliente, miId, miToken) {
    // Solo tiene valor real para un cliente (varios usuarios de la
    // misma empresa comparten "esParaMi" — Fase 15); para gestión
    // siempre sale null, que es justo lo que ya se quería (nunca
    // "esParaMi" para un interno viendo el aviso de un cliente).
    const miClienteId = await window.obtenerMiClienteId_(cliente, miId);

    const ESTADOS_LABEL_ = {
        recibida: 'Recibida', en_preparacion: 'En preparación', lista_para_enviar: 'Lista para enviar',
        en_reparto: 'En reparto', entregada: 'Entregada',
    };

    // Un icono distinto por tipo de aviso — mismo criterio visual que
    // el resto del área de clientes (burbuja de chat ya usada en el
    // botón flotante y en la cabecera de la modal del chat).
    const ICONO_CHAT_NOTIF_ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>';
    const ICONO_PEDIDO_NOTIF_ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg>';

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
            .select(
                'id, leido_en, notificaciones(id, tipo, pedido_id, cliente_id, estado_anterior, estado_nuevo, creado_en, ' +
                'clientes(empresa, profiles!clientes_id_fkey(nombre, apellidos)), ' +
                'actor:profiles!notificaciones_actor_id_fkey(nombre, apellidos))'
            )
            .eq('destinatario_id', miId)
            .order('creado_en', { foreignTable: 'notificaciones', ascending: false })
            .limit(200);
        if (error) { console.warn('No se han podido cargar las notificaciones:', error.message); return; }

        estado_.avisos = (data || []).map(function (fila) {
            const n = desenvolver_(fila.notificaciones) || {};
            const clienteInfo = desenvolver_(n.clientes) || {};
            const perfilCliente = desenvolver_(clienteInfo.profiles) || {};
            const perfilActor = desenvolver_(n.actor) || {};
            return {
                id: fila.id, leido_en: fila.leido_en, tipo: n.tipo,
                pedido_id: n.pedido_id, cliente_id: n.cliente_id,
                estado_anterior: n.estado_anterior, estado_nuevo: n.estado_nuevo, creado_en: n.creado_en,
                clienteNombre: clienteInfo.empresa || [perfilCliente.nombre, perfilCliente.apellidos].filter(Boolean).join(' ') || 'un cliente',
                actorNombre: [perfilActor.nombre, perfilActor.apellidos].filter(Boolean).join(' ') || 'Alguien del equipo',
                // El aviso es "para mí como cliente" cuando SOY el
                // cliente del pedido/chat en cuestión — nunca pasa para
                // un miembro del equipo viendo el aviso de otro cliente.
                esParaMi: !!miClienteId && n.cliente_id === miClienteId,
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
                    '<button type="button" class="boton-recargar-tabla" id="botonRecargarNotificaciones" title="Recargar" aria-label="Recargar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"></path><polyline points="21 3 21 9 15 9"></polyline></svg></button>' +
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
        if (a.esParaMi) {
            if (a.tipo === 'chat_mensaje') {
                return '<strong>' + escapar_(a.actorNombre) + '</strong> te ha escrito un mensaje en el chat.';
            }
            const antesPropio = ESTADOS_LABEL_[a.estado_anterior] || a.estado_anterior;
            const despuesPropio = ESTADOS_LABEL_[a.estado_nuevo] || a.estado_nuevo;
            return 'Tu pedido pasó de «' + escapar_(antesPropio) + '» a «' + escapar_(despuesPropio) + '».';
        }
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
                    '<span class="item-notificacion__icono item-notificacion__icono--' + (a.tipo === 'chat_mensaje' ? 'chat' : 'pedido') + '" title="' + (a.tipo === 'chat_mensaje' ? 'Mensaje de chat' : 'Pedido') + '">' +
                        (a.tipo === 'chat_mensaje' ? ICONO_CHAT_NOTIF_ : ICONO_PEDIDO_NOTIF_) +
                    '</span>' +
                    '<div class="item-notificacion__cuerpo">' +
                        '<div class="item-notificacion__texto">' + textoAviso_(a) + '</div>' +
                        '<div class="item-notificacion__meta">' +
                            hace_(a.creado_en) +
                            (a.pedido_id
                                ? (a.esParaMi
                                    ? ' · <a href="mis-pedidos.html?pedido=' + a.pedido_id + '" data-id-aviso="' + a.id + '" class="enlace-aviso-pedido">Ver pedido</a>'
                                    : ' · <a href="pedidos.html?pedido=' + a.pedido_id + '" data-id-aviso="' + a.id + '" class="enlace-aviso-pedido">Ver pedido</a>')
                                : '') +
                            (a.tipo === 'chat_mensaje' && a.cliente_id
                                ? (a.esParaMi
                                    ? ' · <a href="#" data-id-aviso="' + a.id + '" class="enlace-aviso-chat-propio">Ver chat</a>'
                                    : ' · <a href="clientes.html?cliente=' + a.cliente_id + '&chat=1" data-id-aviso="' + a.id + '" class="enlace-aviso-cliente">Ver chat</a>')
                                : (a.cliente_id && !a.esParaMi ? ' · <a href="clientes.html?cliente=' + a.cliente_id + '" data-id-aviso="' + a.id + '" class="enlace-aviso-cliente">Ver cliente</a>' : '')) +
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
        // "Ver chat" en un aviso del propio cliente — abre directamente
        // su chat flotante (window.abrirChatCliente_, cargado por
        // assets/chat.js en estas páginas) en vez de navegar a otra
        // URL, que no tiene sentido para un cliente (su chat es siempre
        // el mismo, consigo mismo — no hay "ir al chat de otro").
        lista.querySelectorAll('.enlace-aviso-chat-propio').forEach(function (enlace) {
            enlace.addEventListener('click', function (ev) {
                ev.preventDefault();
                cerrarModal_();
                marcarLeida_(enlace.dataset.idAviso, true);
                if (window.abrirChatCliente_) window.abrirChatCliente_(cliente, miId, 'cliente', miToken, miClienteId, null);
            });
        });
    }

    function abrirModal_() { pintarLista_(); overlay.classList.add('activo'); }
    function cerrarModal_() { overlay.classList.remove('activo'); }

    campana.addEventListener('click', abrirModal_);
    overlay.querySelector('#botonCerrarNotificaciones').addEventListener('click', cerrarModal_);
    overlay.addEventListener('click', function (ev) { if (ev.target === overlay) cerrarModal_(); });
    overlay.querySelector('#botonMarcarTodasLeidas').addEventListener('click', marcarTodasLeidas_);
    overlay.querySelector('#botonRecargarNotificaciones').addEventListener('click', async function () {
        const boton = this;
        boton.disabled = true;
        boton.classList.add('boton-recargar-tabla--girando');
        await cargar_();
        actualizarBadge_();
        pintarLista_();
        notificarCambio_();
        boton.disabled = false;
        boton.classList.remove('boton-recargar-tabla--girando');
    });

    // Fase 34 (6/12/2026): solo para un cliente (en gestión
    // "miClienteId" sale siempre null, ver más arriba) — en cada
    // refresco se comprueba si se le ha bloqueado el acceso
    // (clientes.activo) o si se le ha activado/desactivado la
    // posibilidad de hacer pedidos online, por si pasa mientras ya
    // tiene la página abierta, sin esperar a que recargue o vuelva a
    // entrar. Nunca bloquea nada si la consulta falla.
    let permitePedidosConocido_ = null;
    function mostrarAvisoCambioPedidos_(activado) {
        let banner = document.getElementById('avisoCambioPedidosOnline');
        if (!banner) {
            banner = document.createElement('div');
            banner.id = 'avisoCambioPedidosOnline';
            banner.style.cssText =
                'position:fixed; left:0; right:0; bottom:0; z-index:500; padding:12px 16px; ' +
                'display:flex; align-items:center; justify-content:center; gap:12px; flex-wrap:wrap; ' +
                'font-size:0.9rem; font-weight:600; box-shadow:0 -2px 10px rgba(15,23,42,0.15);';
            document.body.appendChild(banner);
        }
        banner.style.background = activado ? 'var(--ok-soft)' : 'var(--danger-soft)';
        banner.style.color = activado ? 'var(--ok)' : 'var(--danger)';
        banner.innerHTML =
            '<span>' + (activado ? 'Ya puedes hacer pedidos online — recarga la página para empezar.' : 'Se ha deshabilitado temporalmente la realización de pedidos online.') + '</span>' +
            '<button type="button" class="boton-principal" style="width:auto; margin:0; padding:8px 16px;" id="botonRecargarAvisoPedidos">Recargar</button>' +
            '<button type="button" class="boton-secundario" style="width:auto; margin:0; padding:8px 16px;" id="botonCerrarAvisoPedidos" aria-label="Cerrar">✕</button>';
        document.getElementById('botonRecargarAvisoPedidos').addEventListener('click', function () { window.location.reload(); });
        document.getElementById('botonCerrarAvisoPedidos').addEventListener('click', function () { banner.remove(); });
    }
    async function comprobarEstadoCliente_() {
        if (!miClienteId) return;
        try {
            const { data: estadoCliente } = await cliente.from('clientes').select('activo, permite_pedidos_online').eq('id', miClienteId).maybeSingle();
            if (!estadoCliente) return;
            if (estadoCliente.activo === false) {
                await cliente.auth.signOut();
                window.location.href = 'index.html';
                return;
            }
            const permiteAhora = estadoCliente.permite_pedidos_online !== false;
            if (permitePedidosConocido_ === null) {
                permitePedidosConocido_ = permiteAhora;
            } else if (permiteAhora !== permitePedidosConocido_) {
                permitePedidosConocido_ = permiteAhora;
                mostrarAvisoCambioPedidos_(permiteAhora);
            }
        } catch (e) { /* nunca bloquea nada si falla */ }
    }

    await cargar_();
    actualizarBadge_();
    await comprobarEstadoCliente_();

    // Refresco periódico — así un cambio de estado hecho por otro
    // usuario (u otra pestaña propia) acaba encendiendo la campana sin
    // tener que recargar la página.
    setInterval(async function () {
        await comprobarEstadoCliente_();
        // Para detectar qué avisos son NUEVOS desde el refresco
        // anterior (y no simplemente "todavía sin leer") — si la
        // modal de chat está abierta y le llega un mensaje nuevo, se
        // refresca sola (ver chat.js); si no hay nada nuevo, no se
        // toca para no interrumpir si se está escribiendo.
        const idsAntes_ = new Set(estado_.avisos.map(function (a) { return a.id; }));
        await cargar_();
        actualizarBadge_();
        if (overlay.classList.contains('activo')) pintarLista_();
        if (window.refrescarChatSiAbierto_) {
            const clientesConMensajeNuevo_ = new Set();
            estado_.avisos.forEach(function (a) {
                if (a.tipo === 'chat_mensaje' && !a.leido_en && !idsAntes_.has(a.id) && a.cliente_id) {
                    clientesConMensajeNuevo_.add(a.cliente_id);
                }
            });
            clientesConMensajeNuevo_.forEach(function (idCliente) { window.refrescarChatSiAbierto_(idCliente); });
        }
        notificarCambio_();
    }, 60000);

    return {
        get pedidosSinLeer() { return estado_.pedidosSinLeer; },
        get clientesSinLeer() { return estado_.clientesSinLeer; },
        onCambio: function (fn) { estado_.listeners.push(fn); },
    };
};
