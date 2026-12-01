// Chat cliente ↔ comercial — editar/eliminar/citar, reacciones de
// emoticono, imágenes y audio (Fase 9, iteraciones 1 a 5). Compartido
// por las páginas de cliente (catalogo.html, mis-pedidos.html,
// propuesta.html) y por gestion/clientes.html.
//
// window.abrirChatCliente_(cliente, miId, miRol, miToken, idCliente, nombreCliente)
// abre la modal (la reconstruye entera cada vez que se llama, mismo
// patrón que ya usa pintarModal_ en gestion/pedidos.html).
//
// window.montarBotonChatCliente_(cliente, miId, miToken) monta en el
// navbar (".navbar-om__usuario") el botón de chat con su propio aviso
// sin leer — para las páginas de CLIENTE, donde idCliente === miId.
// Nunca deja una consulta colgada para siempre con la modal/el botón
// atascados en el spinner — si no responde en este plazo se trata como
// un error de red cualquiera.
function conTiempoLimite_(promesa, ms, mensaje) {
    let temporizador;
    const limite = new Promise(function (_, reject) {
        temporizador = setTimeout(function () { reject(new Error(mensaje)); }, ms);
    });
    return Promise.race([promesa, limite]).finally(function () { clearTimeout(temporizador); });
}

const EMOJIS_RESPUESTA_RAPIDA_ = ['👍', '❤️', '😂', '😮', '👏', '✅', '🙏', '🎉', '🔥', '👌', '😍', '🤔', '😢', '😡', '👀', '💯'];
const TAMANO_MAXIMO_IMAGEN_ = 5 * 1024 * 1024;
const MIME_IMAGEN_PERMITIDOS_ = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const TAMANO_MAXIMO_AUDIO_ = 8 * 1024 * 1024;
const DURACION_MAXIMA_AUDIO_MS_ = 120000; // 2 minutos — corta sola la grabación a partir de ahí.
const TAMANO_MAXIMO_DOCUMENTO_ = 10 * 1024 * 1024;
const MIME_DOCUMENTO_PERMITIDOS_ = [
    'application/pdf', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
];
const ESTADOS_PEDIDO_LABEL_ = {
    borrador: 'Borrador', recibida: 'Recibida', en_revision: 'En revisión', confirmada: 'Confirmada', rechazada: 'Rechazada',
    en_preparacion: 'En preparación', lista_para_enviar: 'Lista para enviar', en_reparto: 'En reparto', entregada: 'Entregada',
};

// Iconos de línea (mismo estilo que el de enviar) en vez de los
// emoji de cámara/micrófono, que cada sistema operativo dibuja de una
// forma distinta — con estos el chat se ve igual en cualquier sitio.
const ICONO_CAMARA_ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3Z"></path><circle cx="12" cy="13" r="3.5"></circle></svg>';
const ICONO_MICROFONO_ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3Z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line></svg>';
const ICONO_DETENER_ = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"></rect></svg>';
// Mismo icono de "recargar" que usan las tablas del panel de gestión
// (gestion/clientes.html, usuarios.html, pedidos.html) — sin tener que
// volver a llamar a abrirChatCliente_ entera (que reconstruye toda la
// modal desde cero), solo refresca los mensajes.
const ICONO_RECARGAR_ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"></path><polyline points="21 3 21 9 15 9"></polyline></svg>';
// Misma burbuja que el botón flotante de chat — como distintivo
// superpuesto al logo en la cabecera de la modal.
const ICONO_BURBUJA_CHAT_ = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>';
// Iconos para el nuevo menú "+" (documento / producto / pedido) y
// para mostrar esos tres tipos de mensaje dentro del chat.
const ICONO_CLIP_ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05 12.25 20.24a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"></path></svg>';
const ICONO_DOCUMENTO_ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>';
const ICONO_ETIQUETA_ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41 13.42 20.6a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82Z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>';
const ICONO_CAJA_ = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7.5 4.27 9 5.15"></path><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"></path><path d="M3.3 6.96 12 12.01l8.7-5.05"></path><line x1="12" y1="22.08" x2="12" y2="12"></line></svg>';

// Ruta del logo sin texto, calculada a partir de dónde está ESTE
// script (siempre "assets/logo-icono.png" junto a él) — no a partir de
// la página que lo carga, que puede estar a distinta profundidad
// (area-clientes/*.html vs. area-clientes/gestion/*.html) y haría que
// una misma ruta relativa se resolviera distinto según desde dónde se
// abra el chat.
const RUTA_LOGO_CHAT_ = (document.currentScript ? document.currentScript.src.replace(/[^/]*$/, '') : 'assets/') + 'logo-icono.png';

// Llamado desde el ciclo de refresco de notificaciones
// (assets/notificaciones.js) en cuanto detecta un aviso NUEVO de
// chat_mensaje sin leer — si la modal de chat está abierta y es
// justo la conversación de ese cliente, la refresca para que el
// mensaje nuevo aparezca solo, sin tener que cerrarla y reabrirla.
// Si está cerrada, o es la conversación de otro cliente, no hace
// nada. Reutiliza el propio botón "Recargar" de la modal (mismo
// icono girando y todo) en vez de duplicar su lógica.
window.refrescarChatSiAbierto_ = function (idClienteAfectado) {
    const overlay = document.getElementById('modalChatOverlay');
    if (!overlay || !overlay.classList.contains('activo')) return;
    if (overlay.dataset.idCliente !== String(idClienteAfectado)) return;
    const botonRecargar = document.getElementById('botonRecargarChat');
    if (botonRecargar) botonRecargar.click();
};

// "alAbrirse" (opcional) se llama en cuanto la modal ya es visible en
// pantalla — antes de empezar a cargar los mensajes, que es lo que
// puede tardar. Así el botón que la abrió (flotante o de la fila de
// "gestion/clientes.html") puede quitar su propio spinner enseguida en
// vez de esperar a que termine de cargar, cosa que la modal ya avisa
// por su cuenta con el suyo.
window.abrirChatCliente_ = async function (cliente, miId, miRol, miToken, idCliente, nombreCliente, alAbrirse) {
    const ROL_LABEL_ = {
        cliente: 'Cliente', comercial: 'Comercial', almacen: 'Almacén', oficina: 'Oficina', administrador: 'Administrador',
    };

    function escapar_(s) { return String(s || '').replace(/</g, '&lt;'); }
    function desenvolver_(x) { return Array.isArray(x) ? x[0] : x; }
    function formatearFecha_(valor) {
        const f = new Date(valor);
        return f.toLocaleDateString('es-ES') + ' ' + f.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    }

    let overlay = document.getElementById('modalChatOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'modalChatOverlay';
        overlay.className = 'modal-chat-overlay';
        document.body.appendChild(overlay);
    }
    overlay.innerHTML =
        '<div class="modal-chat">' +
            '<div class="modal-chat__cabecera">' +
                '<div class="modal-chat__cabecera-marca">' +
                    '<span class="modal-chat__cabecera-icono">' +
                        '<img src="' + RUTA_LOGO_CHAT_ + '" alt="">' +
                        '<span class="modal-chat__cabecera-icono-burbuja">' + ICONO_BURBUJA_CHAT_ + '</span>' +
                    '</span>' +
                    (nombreCliente ? '<h2>' + escapar_(nombreCliente) + '</h2>' : '') +
                '</div>' +
                '<div class="modal-chat__cabecera-acciones">' +
                    '<button type="button" class="modal-chat__recargar" id="botonRecargarChat" title="Recargar mensajes" aria-label="Recargar mensajes">' + ICONO_RECARGAR_ + '</button>' +
                    '<button type="button" class="modal-notificaciones__cerrar" id="botonCerrarChat" aria-label="Cerrar">✕</button>' +
                '</div>' +
            '</div>' +
            '<div class="modal-chat__mensajes" id="chatMensajes"><div class="modal-chat__cargando"><span class="cargando-spinner cargando-spinner--oscuro"></span>Cargando mensajes…</div></div>' +
            '<div class="aviso aviso--error" id="chatAvisoError" style="margin:0 18px 10px;"></div>' +
            '<div class="modal-chat__cita-actual" id="chatCitaActual" style="display:none;"></div>' +
            '<div class="modal-chat__adjunto-pendiente" id="chatAdjuntoPendiente" style="display:none;"></div>' +
            '<div class="modal-chat__panel-producto" id="chatPanelProducto" style="display:none;"></div>' +
            '<div class="modal-chat__panel-pedido" id="chatPanelPedido" style="display:none;"></div>' +
            '<form class="modal-chat__formulario" id="chatFormulario">' +
                '<input type="file" id="chatArchivoImagen" accept="' + MIME_IMAGEN_PERMITIDOS_.join(',') + '" hidden>' +
                '<input type="file" id="chatArchivoDocumento" accept="' + MIME_DOCUMENTO_PERMITIDOS_.join(',') + '" hidden>' +
                '<button type="button" class="boton-fila" id="chatBotonImagen" title="Adjuntar imagen (máx. 5 MB)">' + ICONO_CAMARA_ + '</button>' +
                '<button type="button" class="boton-fila" id="chatBotonAudio" title="Grabar audio (máx. 2 min)">' + ICONO_MICROFONO_ + '</button>' +
                '<div class="modal-chat__mas-contenedor">' +
                    '<button type="button" class="boton-fila" id="chatBotonMas" title="Más opciones">' + ICONO_CLIP_ + '</button>' +
                    '<div class="modal-chat__menu-mas" id="chatMenuMas" hidden>' +
                        '<button type="button" class="modal-chat__menu-mas-opcion" id="chatOpcionDocumento">' + ICONO_DOCUMENTO_ + '<span>Documento (PDF/Word/Excel)</span></button>' +
                        '<button type="button" class="modal-chat__menu-mas-opcion" id="chatOpcionProducto">' + ICONO_ETIQUETA_ + '<span>Referencia de producto</span></button>' +
                        '<button type="button" class="modal-chat__menu-mas-opcion" id="chatOpcionPedido">' + ICONO_CAJA_ + '<span>Compartir un pedido</span></button>' +
                    '</div>' +
                '</div>' +
                '<textarea id="chatTexto" rows="1" maxlength="4000" placeholder="Escribe un mensaje…"></textarea>' +
                '<button type="submit" class="boton-principal" id="chatBotonEnviar" title="Enviar" aria-label="Enviar">' +
                    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
                        '<path d="M22 2 11 13"></path><path d="M22 2 15 22 11 13 2 9 22 2Z"></path>' +
                    '</svg>' +
                '</button>' +
            '</form>' +
        '</div>';
    overlay.classList.add('activo');
    // De qué conversación es la modal que está abierta AHORA — lo lee
    // refrescarChatSiAbierto_ (llamado desde el ciclo de
    // notificaciones) para saber si le toca refrescarse sola cuando
    // llega un mensaje nuevo, o si la modal está cerrada o es la de
    // otro cliente.
    overlay.dataset.idCliente = String(idCliente);
    if (typeof alAbrirse === 'function') alAbrirse();

    const contenedorMensajes = document.getElementById('chatMensajes');
    const avisoError = document.getElementById('chatAvisoError');
    const formulario = document.getElementById('chatFormulario');
    const textoInput = document.getElementById('chatTexto');
    const botonEnviar = document.getElementById('chatBotonEnviar');
    const citaActualDiv = document.getElementById('chatCitaActual');
    const adjuntoPendienteDiv = document.getElementById('chatAdjuntoPendiente');
    const botonImagen = document.getElementById('chatBotonImagen');
    const archivoImagenInput = document.getElementById('chatArchivoImagen');
    const botonAudio = document.getElementById('chatBotonAudio');
    const botonMas = document.getElementById('chatBotonMas');
    const menuMas = document.getElementById('chatMenuMas');
    const archivoDocumentoInput = document.getElementById('chatArchivoDocumento');
    const panelProducto = document.getElementById('chatPanelProducto');
    const panelPedido = document.getElementById('chatPanelPedido');

    // El campo de texto empieza del mismo alto que los botones de al
    // lado (una línea) y crece con lo que se escribe hasta un máximo
    // de 3-4 líneas (tope puesto en CSS, max-height) — a partir de ahí
    // ya no crece más, hace scroll por dentro en vez de seguir
    // agrandando la modal.
    function ajustarAlturaTexto_() {
        textoInput.style.height = 'auto';
        textoInput.style.height = textoInput.scrollHeight + 'px';
    }
    textoInput.addEventListener('input', ajustarAlturaTexto_);

    // Cierra cualquier selector de emoticonos abierto al tocar fuera
    // de él — se añade una sola vez (contenedorMensajes no se
    // sustituye entero en cada render, solo su innerHTML).
    contenedorMensajes.addEventListener('click', function (ev) {
        if (ev.target.closest('.mensaje-chat__reacciones')) return;
        contenedorMensajes.querySelectorAll('.selector-reaccion').forEach(function (s) { s.hidden = true; });
    });

    // Si se cierra la modal a media grabación, se para y se descarta
    // (nunca se envía sola) — sobre todo para soltar el micrófono, que
    // si no se queda activo indefinidamente.
    function cerrar_() {
        if (grabadorAudio_ && grabadorAudio_.state === 'recording') {
            grabacionDescartada_ = true;
            grabadorAudio_.stop();
        }
        limpiarAdjuntoPendiente_();
        overlay.classList.remove('activo');
        overlay.dataset.idCliente = '';
    }
    document.getElementById('botonCerrarChat').addEventListener('click', cerrar_);
    overlay.addEventListener('click', function (ev) {
        if (ev.target === overlay) { cerrar_(); return; }
        if (!ev.target.closest('#chatBotonMas') && !ev.target.closest('#chatMenuMas')) menuMas.hidden = true;
    });
    botonMas.addEventListener('click', function (ev) {
        ev.stopPropagation();
        menuMas.hidden = !menuMas.hidden;
    });

    document.getElementById('botonRecargarChat').addEventListener('click', async function () {
        const boton = this;
        boton.disabled = true;
        boton.classList.add('modal-chat__recargar--girando');
        await cargarYPintar_();
        boton.disabled = false;
        boton.classList.remove('modal-chat__recargar--girando');
    });

    let citaActual_ = null; // { id, autorNombre, texto } — mensaje al que se está respondiendo.
    let editandoId_ = null; // id del mensaje que se está editando ahora mismo (solo uno a la vez).
    let adjuntoPendiente_ = null; // { tipo: 'imagen'|'audio', blob, extension, urlPreview } — a falta de pulsar "enviar".

    function recortar_(s, n) {
        s = String(s || '');
        return s.length > n ? s.slice(0, n) + '…' : s;
    }

    function pintarCitaActual_() {
        if (!citaActual_) { citaActualDiv.style.display = 'none'; citaActualDiv.innerHTML = ''; return; }
        citaActualDiv.style.display = 'flex';
        citaActualDiv.innerHTML =
            '<div class="modal-chat__cita-actual-texto"><strong>' + escapar_(citaActual_.autorNombre) + '</strong>: ' + escapar_(recortar_(citaActual_.texto, 120)) + '</div>' +
            '<button type="button" class="modal-chat__cita-actual-cerrar" id="botonQuitarCita" aria-label="Quitar cita">✕</button>';
        document.getElementById('botonQuitarCita').addEventListener('click', function () { citaActual_ = null; pintarCitaActual_(); });
    }

    // Una imagen o un audio nunca se envían solos al elegirlos/grabarlos
    // — se quedan "pendientes" (con su propia vista previa) hasta que
    // se pulsa "enviar", igual que cualquier otra app de mensajería:
    // así se puede añadir un pie de foto o, simplemente, arrepentirse.
    function limpiarAdjuntoPendiente_() {
        if (adjuntoPendiente_ && adjuntoPendiente_.urlPreview) URL.revokeObjectURL(adjuntoPendiente_.urlPreview);
        adjuntoPendiente_ = null;
        textoInput.placeholder = 'Escribe un mensaje…';
        pintarAdjuntoPendiente_();
    }

    function pintarAdjuntoPendiente_() {
        if (!adjuntoPendiente_) { adjuntoPendienteDiv.style.display = 'none'; adjuntoPendienteDiv.innerHTML = ''; return; }
        adjuntoPendienteDiv.style.display = 'flex';
        const previa = adjuntoPendiente_.tipo === 'imagen'
            ? '<img src="' + adjuntoPendiente_.urlPreview + '" alt="Imagen a enviar">'
            : adjuntoPendiente_.tipo === 'audio'
                ? '<audio controls src="' + adjuntoPendiente_.urlPreview + '"></audio>'
                : '<div class="modal-chat__adjunto-pendiente-documento">' + ICONO_DOCUMENTO_ + '<span>' + escapar_(adjuntoPendiente_.nombreOriginal) + '</span></div>';
        adjuntoPendienteDiv.innerHTML =
            '<div class="modal-chat__adjunto-pendiente-previa">' + previa + '</div>' +
            '<button type="button" class="modal-chat__adjunto-pendiente-cerrar" id="botonQuitarAdjunto" aria-label="Quitar adjunto">✕</button>';
        document.getElementById('botonQuitarAdjunto').addEventListener('click', limpiarAdjuntoPendiente_);
    }

    // "nombreOriginal" solo se usa (y hace falta) para tipo="documento"
    // — una imagen o un audio no se muestran nunca por su nombre de
    // archivo, así que no se guarda para esos dos.
    function fijarAdjuntoPendiente_(tipo, blob, extension, nombreOriginal) {
        limpiarAdjuntoPendiente_(); // por si ya había uno a medias
        cerrarPanelesComponer_();
        adjuntoPendiente_ = { tipo: tipo, blob: blob, extension: extension, nombreOriginal: nombreOriginal || null, urlPreview: tipo === 'documento' ? null : URL.createObjectURL(blob) };
        textoInput.placeholder = tipo === 'documento' ? 'Añade un comentario (opcional)…' : 'Añade un pie de foto (opcional)…';
        pintarAdjuntoPendiente_();
        textoInput.focus();
    }

    // Cierra el mini-formulario de "producto" y el selector de "pedido"
    // si estaban abiertos — se llama al empezar cualquier otra acción de
    // envío (adjuntar imagen/audio/documento, o abrir el otro panel) para
    // no tener dos cosas a medio terminar a la vez.
    function cerrarPanelesComponer_() {
        panelProducto.style.display = 'none'; panelProducto.innerHTML = '';
        panelPedido.style.display = 'none'; panelPedido.innerHTML = '';
    }

    function validarImagen_(archivo) {
        if (!MIME_IMAGEN_PERMITIDOS_.includes(archivo.type)) {
            avisoError.textContent = 'Formato de imagen no admitido (solo JPG, PNG, WEBP o GIF).';
            avisoError.classList.add('activo');
            return false;
        }
        if (archivo.size > TAMANO_MAXIMO_IMAGEN_) {
            avisoError.textContent = 'La imagen pesa demasiado — el máximo es 5 MB.';
            avisoError.classList.add('activo');
            return false;
        }
        avisoError.classList.remove('activo');
        return true;
    }

    function validarDocumento_(archivo) {
        if (!MIME_DOCUMENTO_PERMITIDOS_.includes(archivo.type)) {
            avisoError.textContent = 'Formato de documento no admitido (solo PDF, Word o Excel).';
            avisoError.classList.add('activo');
            return false;
        }
        if (archivo.size > TAMANO_MAXIMO_DOCUMENTO_) {
            avisoError.textContent = 'El documento pesa demasiado — el máximo es 10 MB.';
            avisoError.classList.add('activo');
            return false;
        }
        avisoError.classList.remove('activo');
        return true;
    }

    async function cargarYPintar_() {
        const { data: mensajes, error } = await cliente
            .from('chat_mensajes')
            .select('id, autor_id, autor_rol, texto, creado_en, editado_en, eliminado_en, cita_id, tipo, adjunto_path, adjunto_nombre_original, pedido_id, profiles(nombre, apellidos)')
            .eq('cliente_id', idCliente)
            .order('creado_en', { ascending: true });

        if (error) {
            contenedorMensajes.innerHTML = '';
            avisoError.textContent = 'No se ha podido cargar el chat: ' + error.message;
            avisoError.classList.add('activo');
            return;
        }
        avisoError.classList.remove('activo');

        const idsMensajes = (mensajes || []).map(function (m) { return m.id; });
        let lecturasPorMensaje = {};
        if (idsMensajes.length) {
            const { data: lecturas } = await cliente
                .from('chat_lecturas')
                .select('mensaje_id, lector_id, profiles(nombre, apellidos)')
                .in('mensaje_id', idsMensajes);
            (lecturas || []).forEach(function (l) {
                if (!lecturasPorMensaje[l.mensaje_id]) lecturasPorMensaje[l.mensaje_id] = [];
                const perfil = desenvolver_(l.profiles) || {};
                lecturasPorMensaje[l.mensaje_id].push({ id: l.lector_id, nombre: [perfil.nombre, perfil.apellidos].filter(Boolean).join(' ') || 'alguien' });
            });
        }

        // Los mensajes citados se traen aparte (consulta propia por id)
        // en vez de con un auto-embed de chat_mensajes sobre sí misma —
        // PostgREST no distingue bien la dirección en una relación
        // reflexiva y devolvía la cita del lado equivocado.
        const idsCitados = Array.from(new Set((mensajes || []).map(function (m) { return m.cita_id; }).filter(Boolean)));
        let citasPorId = {};
        if (idsCitados.length) {
            const { data: citados } = await cliente
                .from('chat_mensajes')
                .select('id, texto, eliminado_en, autor_rol, tipo, adjunto_nombre_original, profiles(nombre, apellidos)')
                .in('id', idsCitados);
            (citados || []).forEach(function (c) { citasPorId[c.id] = c; });
        }

        // URLs firmadas de los adjuntos a mostrar (propios y citados) —
        // una sola llamada por lote en vez de una por mensaje. El bucket
        // es privado: sin firmar no hay forma de ver el archivo, ni
        // siquiera adivinando la ruta.
        const rutasAdjuntos = Array.from(new Set(
            (mensajes || [])
                .filter(function (m) { return (m.tipo === 'imagen' || m.tipo === 'audio' || m.tipo === 'documento') && !m.eliminado_en && m.adjunto_path; })
                .map(function (m) { return m.adjunto_path; })
        ));
        let urlPorRuta = {};
        if (rutasAdjuntos.length) {
            const { data: firmadas } = await cliente.storage.from('chat-adjuntos').createSignedUrls(rutasAdjuntos, 3600);
            (firmadas || []).forEach(function (f) { if (f && f.signedUrl && !f.error) urlPorRuta[f.path] = f.signedUrl; });
        }

        // Datos reales de los pedidos compartidos (tipo="pedido") — la
        // misma consulta/RLS que ya protege "propuestas_pedido" en
        // cualquier otra pantalla: si quien lee no puede ver ese pedido,
        // sencillamente no vuelve en el resultado y la tarjeta se queda
        // en "Pedido no disponible", nunca en un error.
        const idsPedidosCompartidos = Array.from(new Set(
            (mensajes || [])
                .filter(function (m) { return m.tipo === 'pedido' && !m.eliminado_en && m.pedido_id; })
                .map(function (m) { return m.pedido_id; })
        ));
        let pedidosPorId = {};
        if (idsPedidosCompartidos.length) {
            const { data: pedidosCompartidos } = await cliente
                .from('propuestas_pedido')
                .select('id, estado, creado_en, enviado_en')
                .in('id', idsPedidosCompartidos);
            (pedidosCompartidos || []).forEach(function (p) { pedidosPorId[p.id] = p; });
        }

        // Etiqueta de un mensaje cuando no se muestra entero (al citarlo
        // o en la vista previa de "Responder a…") — para imagen/audio no
        // hay texto que mostrar, así que se sustituye por un icono +
        // el pie de foto si lo hay. Lo mismo para documento/producto/pedido.
        function etiquetaMensaje_(msg) {
            if (msg.tipo === 'imagen') return '📷 Imagen' + (msg.texto && msg.texto.trim() ? ' — ' + msg.texto : '');
            if (msg.tipo === 'audio') return '🎤 Audio' + (msg.texto && msg.texto.trim() ? ' — ' + msg.texto : '');
            if (msg.tipo === 'documento') return '📄 ' + (msg.adjunto_nombre_original || 'Documento') + (msg.texto && msg.texto.trim() ? ' — ' + msg.texto : '');
            if (msg.tipo === 'producto') {
                try { const d = JSON.parse(msg.texto); return '🏷️ ' + (d.nombre || d.ref || 'Producto'); } catch (e) { return '🏷️ Producto'; }
            }
            if (msg.tipo === 'pedido') return '📦 Pedido ' + (msg.pedido_id ? msg.pedido_id.slice(0, 8) : '') + (msg.texto && msg.texto.trim() ? ' — ' + msg.texto : '');
            return msg.texto;
        }

        function nombreDe_(perfilEmbebido, rol) {
            const perfil = desenvolver_(perfilEmbebido) || {};
            return [perfil.nombre, perfil.apellidos].filter(Boolean).join(' ') || ROL_LABEL_[rol] || 'Usuario';
        }

        if (!mensajes || mensajes.length === 0) {
            contenedorMensajes.innerHTML = '<div class="modal-notificaciones__vacio">Todavía no hay mensajes. Escribe el primero.</div>';
        } else {
            contenedorMensajes.innerHTML = mensajes.map(function (m) {
                const esMio = m.autor_id === miId;
                const eliminado = !!m.eliminado_en;
                const nombreAutor = nombreDe_(m.profiles, m.autor_rol);
                const lectores = (lecturasPorMensaje[m.id] || []).filter(function (l) { return l.id !== m.autor_id; });
                const textoLeido = lectores.length ? 'Visto por: ' + lectores.map(function (l) { return escapar_(l.nombre); }).join(', ') : '';

                const cita = m.cita_id ? citasPorId[m.cita_id] : null;
                const textoCitaMostrado = cita
                    ? (cita.eliminado_en ? 'Mensaje eliminado' : etiquetaMensaje_(cita))
                    : '';
                const citaHtml = (!eliminado && cita)
                    ? '<div class="mensaje-chat__cita">' + escapar_(nombreDe_(cita.profiles, cita.autor_rol)) + ': ' +
                      escapar_(recortar_(textoCitaMostrado, 120)) + '</div>'
                    : '';
                const textoCitable = etiquetaMensaje_(m);

                if (editandoId_ === m.id) {
                    const urlAdjuntoEdicion = (m.tipo === 'imagen' || m.tipo === 'audio' || m.tipo === 'documento') ? urlPorRuta[m.adjunto_path] : null;
                    const previaAdjuntoEdicion = !urlAdjuntoEdicion ? '' : (
                        m.tipo === 'imagen'
                            ? '<div class="mensaje-chat__imagen"><img src="' + urlAdjuntoEdicion + '" alt="Imagen adjunta"></div>'
                            : m.tipo === 'audio'
                                ? '<div class="mensaje-chat__audio"><audio controls src="' + urlAdjuntoEdicion + '" preload="none"></audio></div>'
                                : '<div class="mensaje-chat__documento">' + ICONO_DOCUMENTO_ + '<span>' + escapar_(m.adjunto_nombre_original || 'Documento') + '</span></div>'
                    );
                    return (
                        '<div class="mensaje-chat' + (esMio ? ' mensaje-chat--propio' : '') + '" data-id="' + m.id + '">' +
                            '<div class="mensaje-chat__cabecera">' + escapar_(nombreAutor) + ' <span class="mensaje-chat__rol">(' + (ROL_LABEL_[m.autor_rol] || m.autor_rol) + ')</span></div>' +
                            citaHtml +
                            previaAdjuntoEdicion +
                            '<textarea class="mensaje-chat__editar-textarea" maxlength="4000" placeholder="' + (m.tipo === 'texto' ? 'Mensaje' : 'Comentario (opcional)') + '">' + escapar_(m.texto) + '</textarea>' +
                            '<div class="mensaje-chat__acciones">' +
                                '<button type="button" class="boton-fila boton-guardar-edicion" data-id="' + m.id + '">Guardar</button>' +
                                '<button type="button" class="boton-fila boton-cancelar-edicion">Cancelar</button>' +
                            '</div>' +
                        '</div>'
                    );
                }

                // Un único botón "😊" abre un selector propio con la
                // rejilla de emoticonos — siempre el mismo
                // comportamiento en cualquier dispositivo, en vez de
                // depender del teclado de emoticonos (que varía de un
                // móvil a otro y no existe igual en escritorio).
                const reaccionesHtml = eliminado ? '' : (
                    '<div class="mensaje-chat__reacciones">' +
                        '<button type="button" class="boton-reaccion-abrir" data-id="' + m.id + '" title="Reaccionar con un emoticono">😊</button>' +
                        '<div class="selector-reaccion" data-id="' + m.id + '" hidden>' +
                            EMOJIS_RESPUESTA_RAPIDA_.map(function (emoji) {
                                return '<button type="button" class="boton-reaccion-rapida" data-id="' + m.id + '" data-autor="' + escapar_(nombreAutor) + '" data-texto="' + escapar_(textoCitable) + '" title="Responder con ' + emoji + '">' + emoji + '</button>';
                            }).join('') +
                            '<form class="form-reaccion-otro" data-id="' + m.id + '">' +
                                '<input type="text" class="input-reaccion-otro" maxlength="8" placeholder="Otro…" autocomplete="off">' +
                            '</form>' +
                        '</div>' +
                    '</div>'
                );

                const accionesHtml = eliminado ? '' : (
                    '<div class="mensaje-chat__acciones">' +
                        '<button type="button" class="boton-citar-mensaje" data-id="' + m.id + '" data-autor="' + escapar_(nombreAutor) + '" data-texto="' + escapar_(textoCitable) + '">Responder</button>' +
                        (esMio && m.tipo !== 'producto' ? '<button type="button" class="boton-editar-mensaje" data-id="' + m.id + '">Editar</button>' : '') +
                        (esMio ? '<button type="button" class="boton-eliminar-mensaje" data-id="' + m.id + '">Eliminar</button>' : '') +
                    '</div>'
                );

                let cuerpoHtml;
                if (eliminado) {
                    cuerpoHtml = '<div class="mensaje-chat__texto"><em>Mensaje eliminado</em></div>';
                } else if (m.tipo === 'imagen') {
                    const urlImagen = urlPorRuta[m.adjunto_path];
                    cuerpoHtml =
                        '<div class="mensaje-chat__imagen">' +
                            (urlImagen
                                ? '<a href="' + urlImagen + '" target="_blank" rel="noopener"><img src="' + urlImagen + '" alt="Imagen adjunta" loading="lazy"></a>'
                                : '<div class="mensaje-chat__imagen-error">No se ha podido cargar la imagen.</div>') +
                        '</div>' +
                        (m.texto.trim() ? '<div class="mensaje-chat__texto">' + escapar_(m.texto) + '</div>' : '');
                } else if (m.tipo === 'audio') {
                    const urlAudio = urlPorRuta[m.adjunto_path];
                    cuerpoHtml =
                        '<div class="mensaje-chat__audio">' +
                            (urlAudio
                                ? '<audio controls src="' + urlAudio + '" preload="none"></audio>'
                                : '<div class="mensaje-chat__imagen-error">No se ha podido cargar el audio.</div>') +
                        '</div>' +
                        (m.texto.trim() ? '<div class="mensaje-chat__texto">' + escapar_(m.texto) + '</div>' : '');
                } else if (m.tipo === 'documento') {
                    const urlDocumento = urlPorRuta[m.adjunto_path];
                    cuerpoHtml =
                        (urlDocumento
                            ? '<a class="mensaje-chat__documento" href="' + urlDocumento + '" target="_blank" rel="noopener">' + ICONO_DOCUMENTO_ + '<span>' + escapar_(m.adjunto_nombre_original || 'Documento') + '</span></a>'
                            : '<div class="mensaje-chat__imagen-error">No se ha podido cargar el documento.</div>') +
                        (m.texto.trim() ? '<div class="mensaje-chat__texto">' + escapar_(m.texto) + '</div>' : '');
                } else if (m.tipo === 'producto') {
                    let datosProducto = null;
                    try { datosProducto = JSON.parse(m.texto); } catch (e) { /* queda null */ }
                    cuerpoHtml = (datosProducto && (datosProducto.ref || datosProducto.nombre))
                        ? '<div class="mensaje-chat__producto">' + ICONO_ETIQUETA_ +
                            '<div><div class="mensaje-chat__producto-nombre">' + escapar_(datosProducto.nombre || '(sin nombre)') + '</div>' +
                            '<div class="mensaje-chat__producto-ref">Ref. ' + escapar_(datosProducto.ref || '—') + '</div></div></div>'
                        : '<div class="mensaje-chat__imagen-error">Referencia de producto no válida.</div>';
                } else if (m.tipo === 'pedido') {
                    const pedidoCompartido = m.pedido_id ? pedidosPorId[m.pedido_id] : null;
                    // "miRol" dice en qué tipo de página está abierto este
                    // chat (cliente o gestión) — el enlace es siempre
                    // relativo a esa página, nunca a la del autor del
                    // mensaje, que puede ser la otra.
                    const enlacePedido = (miRol === 'cliente' ? 'mis-pedidos.html?pedido=' : 'pedidos.html?pedido=') + encodeURIComponent(m.pedido_id);
                    cuerpoHtml =
                        (pedidoCompartido
                            ? '<a class="mensaje-chat__pedido" href="' + enlacePedido + '">' + ICONO_CAJA_ +
                                '<div><span class="insignia-estado-pedido insignia-estado-pedido--' + pedidoCompartido.estado + '">' + (ESTADOS_PEDIDO_LABEL_[pedidoCompartido.estado] || pedidoCompartido.estado) + '</span>' +
                                '<div class="mensaje-chat__pedido-fecha">Pedido ' + m.pedido_id.slice(0, 8) + ' — ' + formatearFecha_(pedidoCompartido.enviado_en || pedidoCompartido.creado_en) + '</div></div></a>'
                            : '<div class="mensaje-chat__imagen-error">Pedido no disponible.</div>') +
                        (m.texto.trim() ? '<div class="mensaje-chat__texto">' + escapar_(m.texto) + '</div>' : '');
                } else {
                    cuerpoHtml = '<div class="mensaje-chat__texto">' + escapar_(m.texto) + '</div>';
                }

                return (
                    '<div class="mensaje-chat' + (esMio ? ' mensaje-chat--propio' : '') + (eliminado ? ' mensaje-chat--eliminado' : '') + '" data-id="' + m.id + '">' +
                        '<div class="mensaje-chat__cabecera">' + escapar_(nombreAutor) + ' <span class="mensaje-chat__rol">(' + (ROL_LABEL_[m.autor_rol] || m.autor_rol) + ')</span></div>' +
                        citaHtml +
                        cuerpoHtml +
                        '<div class="mensaje-chat__meta">' + formatearFecha_(m.creado_en) + (m.editado_en && !eliminado ? ' (editado)' : '') + (textoLeido ? ' · ' + textoLeido : '') + '</div>' +
                        reaccionesHtml +
                        accionesHtml +
                    '</div>'
                );
            }).join('');
        }
        contenedorMensajes.scrollTop = contenedorMensajes.scrollHeight;

        contenedorMensajes.querySelectorAll('.boton-citar-mensaje').forEach(function (boton) {
            boton.addEventListener('click', function () {
                citaActual_ = { id: boton.dataset.id, autorNombre: boton.dataset.autor, texto: boton.dataset.texto };
                pintarCitaActual_();
                textoInput.focus();
            });
        });
        contenedorMensajes.querySelectorAll('.boton-reaccion-rapida').forEach(function (boton) {
            boton.addEventListener('click', function () {
                if (boton.disabled) return;
                boton.disabled = true;
                enviarMensaje_(boton.textContent, boton.dataset.id);
            });
        });
        // Botón "😊" de cada mensaje — abre/cierra su selector de
        // emoticonos (solo uno abierto a la vez). Siempre el mismo
        // botón y la misma rejilla en cualquier dispositivo, en vez de
        // depender del teclado de emoticonos del móvil o del atajo de
        // escritorio, que no son iguales entre sí.
        contenedorMensajes.querySelectorAll('.boton-reaccion-abrir').forEach(function (boton) {
            boton.addEventListener('click', function (ev) {
                ev.stopPropagation();
                const selector = boton.nextElementSibling;
                const yaAbierto = !selector.hidden;
                contenedorMensajes.querySelectorAll('.selector-reaccion').forEach(function (s) { s.hidden = true; });
                selector.hidden = yaAbierto;
            });
        });
        contenedorMensajes.querySelectorAll('.form-reaccion-otro').forEach(function (formularioReaccion) {
            formularioReaccion.addEventListener('submit', function (ev) {
                ev.preventDefault();
                const input = formularioReaccion.querySelector('input');
                const valor = input.value.trim();
                if (!valor || input.disabled) return;
                input.disabled = true;
                enviarMensaje_(valor, formularioReaccion.dataset.id);
            });
        });
        contenedorMensajes.querySelectorAll('.boton-editar-mensaje').forEach(function (boton) {
            boton.addEventListener('click', function () { editandoId_ = boton.dataset.id; cargarYPintar_(); });
        });
        contenedorMensajes.querySelectorAll('.boton-cancelar-edicion').forEach(function (boton) {
            boton.addEventListener('click', function () { editandoId_ = null; cargarYPintar_(); });
        });
        contenedorMensajes.querySelectorAll('.boton-guardar-edicion').forEach(function (boton) {
            boton.addEventListener('click', async function () {
                const fila = boton.closest('.mensaje-chat');
                const nuevoTexto = fila.querySelector('.mensaje-chat__editar-textarea').value.trim();
                if (!nuevoTexto) return;
                boton.disabled = true;
                const { error: errorEditar } = await cliente
                    .from('chat_mensajes')
                    .update({ texto: nuevoTexto, editado_en: new Date().toISOString() })
                    .eq('id', boton.dataset.id);
                if (errorEditar) {
                    avisoError.textContent = 'No se ha podido editar el mensaje: ' + errorEditar.message;
                    avisoError.classList.add('activo');
                    boton.disabled = false;
                    return;
                }
                editandoId_ = null;
                await cargarYPintar_();
            });
        });
        contenedorMensajes.querySelectorAll('.boton-eliminar-mensaje').forEach(function (boton) {
            boton.addEventListener('click', async function () {
                const confirmado = await window.confirmarModal_('Eliminar mensaje', 'Se sustituirá por "Mensaje eliminado" para todos — no se puede deshacer.', 'Eliminar', true);
                if (!confirmado) return;
                const { error: errorEliminar } = await cliente
                    .from('chat_mensajes')
                    .update({ eliminado_en: new Date().toISOString() })
                    .eq('id', boton.dataset.id);
                if (errorEliminar) {
                    avisoError.textContent = 'No se ha podido eliminar el mensaje: ' + errorEliminar.message;
                    avisoError.classList.add('activo');
                    return;
                }
                // Si llevaba un adjunto, se borra también del bucket —
                // si no, se queda huérfano para siempre (nunca se vuelve
                // a mostrar, pero sigue ocupando espacio). Nunca deshace
                // la eliminación del mensaje si esto falla: ya ha
                // quedado marcado como eliminado, que es lo que importa.
                const mensajeBorrado = (mensajes || []).find(function (m) { return m.id === boton.dataset.id; });
                if (mensajeBorrado && mensajeBorrado.adjunto_path) {
                    await cliente.storage.from('chat-adjuntos').remove([mensajeBorrado.adjunto_path]).catch(function () {});
                }
                await cargarYPintar_();
            });
        });

        // Marca como leído todo lo que no es mío y todavía no tengo
        // registrado — nunca hace falta marcar los propios mensajes.
        const sinLeerIds = (mensajes || [])
            .filter(function (m) { return m.autor_id !== miId && !(lecturasPorMensaje[m.id] || []).some(function (l) { return l.id === miId; }); })
            .map(function (m) { return m.id; });
        if (sinLeerIds.length) {
            await cliente.from('chat_lecturas').insert(sinLeerIds.map(function (id) { return { mensaje_id: id, lector_id: miId }; }));
        }
    }

    // Aviso por correo — al comercial si escribe el cliente, o al
    // cliente si responde un usuario interno (la Edge Function decide
    // el destino según el rol de quien escribió). Nunca bloquea ni
    // deshace el envío si falla. Compartido por todas las formas de
    // mandar un mensaje (texto, reacción de emoticono o imagen).
    async function avisarYRecargar_(mensajeId) {
        if (miToken) {
            fetch(window.SUPABASE_URL + '/functions/v1/chat-mensaje-email', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + miToken },
                body: JSON.stringify({ mensaje_id: mensajeId }),
            }).catch(function () {});
        }
        await cargarYPintar_();
    }

    // Compartido entre el formulario normal y las reacciones rápidas de
    // emoticono (que son, por dentro, exactamente lo mismo: un mensaje
    // nuevo citando a otro — por eso el correo lleva automáticamente
    // el mensaje relacionado, igual que con cualquier otra cita).
    async function enviarMensaje_(texto, citaId) {
        const { data: insertado, error } = await cliente
            .from('chat_mensajes')
            .insert({ cliente_id: idCliente, autor_id: miId, autor_rol: miRol, texto: texto, cita_id: citaId || null })
            .select('id')
            .single();

        if (error) {
            avisoError.textContent = 'No se ha podido enviar el mensaje: ' + error.message;
            avisoError.classList.add('activo');
            return false;
        }

        await avisarYRecargar_(insertado.id);
        return true;
    }

    // Sube la imagen al bucket privado "chat-adjuntos" (ruta
    // "<cliente_id>/<archivo>", la misma regla de visibilidad que ya
    // tiene el chat decide quién puede leerla) y luego inserta el
    // mensaje de tipo 'imagen' — el texto que haya en el campo se usa
    // como pie de foto opcional, igual que un mensaje normal.
    async function enviarImagen_(archivo, extension, citaId) {
        const ruta = idCliente + '/' + crypto.randomUUID() + '.' + extension;
        const { error: errorSubida } = await cliente.storage.from('chat-adjuntos').upload(ruta, archivo, { contentType: archivo.type });
        if (errorSubida) {
            avisoError.textContent = 'No se ha podido subir la imagen: ' + errorSubida.message;
            avisoError.classList.add('activo');
            return false;
        }

        const { data: insertado, error } = await cliente
            .from('chat_mensajes')
            .insert({ cliente_id: idCliente, autor_id: miId, autor_rol: miRol, texto: textoInput.value.trim(), tipo: 'imagen', adjunto_path: ruta, cita_id: citaId || null })
            .select('id')
            .single();

        if (error) {
            avisoError.textContent = 'No se ha podido enviar la imagen: ' + error.message;
            avisoError.classList.add('activo');
            return false;
        }

        textoInput.value = '';
        await avisarYRecargar_(insertado.id);
        return true;
    }

    // Misma idea que enviarImagen_ pero con el audio grabado — el
    // blob que entrega MediaRecorder al parar la grabación.
    async function enviarAudio_(blob, extension, citaId) {
        const ruta = idCliente + '/' + crypto.randomUUID() + '.' + extension;
        const { error: errorSubida } = await cliente.storage.from('chat-adjuntos').upload(ruta, blob, { contentType: blob.type });
        if (errorSubida) {
            avisoError.textContent = 'No se ha podido subir el audio: ' + errorSubida.message;
            avisoError.classList.add('activo');
            return false;
        }

        const { data: insertado, error } = await cliente
            .from('chat_mensajes')
            .insert({ cliente_id: idCliente, autor_id: miId, autor_rol: miRol, texto: textoInput.value.trim(), tipo: 'audio', adjunto_path: ruta, cita_id: citaId || null })
            .select('id')
            .single();

        if (error) {
            avisoError.textContent = 'No se ha podido enviar el audio: ' + error.message;
            avisoError.classList.add('activo');
            return false;
        }

        textoInput.value = '';
        await avisarYRecargar_(insertado.id);
        return true;
    }

    // Misma idea que enviarImagen_/enviarAudio_ pero con un documento
    // (PDF/Word/Excel) — a diferencia de los otros dos, aquí SÍ se
    // guarda el nombre original del archivo (nadie lo reconoce por su
    // UUID aleatorio en el bucket).
    async function enviarDocumento_(archivo, extension, nombreOriginal, citaId) {
        const ruta = idCliente + '/' + crypto.randomUUID() + '.' + extension;
        const { error: errorSubida } = await cliente.storage.from('chat-adjuntos').upload(ruta, archivo, { contentType: archivo.type });
        if (errorSubida) {
            avisoError.textContent = 'No se ha podido subir el documento: ' + errorSubida.message;
            avisoError.classList.add('activo');
            return false;
        }

        const { data: insertado, error } = await cliente
            .from('chat_mensajes')
            .insert({ cliente_id: idCliente, autor_id: miId, autor_rol: miRol, texto: textoInput.value.trim(), tipo: 'documento', adjunto_path: ruta, adjunto_nombre_original: nombreOriginal, cita_id: citaId || null })
            .select('id')
            .single();

        if (error) {
            avisoError.textContent = 'No se ha podido enviar el documento: ' + error.message;
            avisoError.classList.add('activo');
            return false;
        }

        textoInput.value = '';
        await avisarYRecargar_(insertado.id);
        return true;
    }

    formulario.addEventListener('submit', async function (ev) {
        ev.preventDefault();
        const texto = textoInput.value.trim();
        if (!adjuntoPendiente_ && !texto) return; // nada que enviar

        const citaId = citaActual_ ? citaActual_.id : null;
        const habiaAdjunto = !!adjuntoPendiente_;
        botonEnviar.disabled = true;
        avisoError.classList.remove('activo');

        const ok = habiaAdjunto
            ? (adjuntoPendiente_.tipo === 'imagen'
                ? await enviarImagen_(adjuntoPendiente_.blob, adjuntoPendiente_.extension, citaId)
                : adjuntoPendiente_.tipo === 'audio'
                    ? await enviarAudio_(adjuntoPendiente_.blob, adjuntoPendiente_.extension, citaId)
                    : await enviarDocumento_(adjuntoPendiente_.blob, adjuntoPendiente_.extension, adjuntoPendiente_.nombreOriginal, citaId))
            : await enviarMensaje_(texto, citaId);

        botonEnviar.disabled = false;
        if (!ok) return;
        if (habiaAdjunto) limpiarAdjuntoPendiente_();
        textoInput.value = '';
        ajustarAlturaTexto_();
        citaActual_ = null;
        pintarCitaActual_();
    });

    botonImagen.addEventListener('click', function () { archivoImagenInput.click(); });
    archivoImagenInput.addEventListener('change', function () {
        const archivo = this.files && this.files[0];
        this.value = '';
        if (!archivo || !validarImagen_(archivo)) return;
        const extension = (archivo.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
        fijarAdjuntoPendiente_('imagen', archivo, extension);
    });

    document.getElementById('chatOpcionDocumento').addEventListener('click', function () {
        menuMas.hidden = true;
        archivoDocumentoInput.click();
    });
    archivoDocumentoInput.addEventListener('change', function () {
        const archivo = this.files && this.files[0];
        this.value = '';
        if (!archivo || !validarDocumento_(archivo)) return;
        const extension = (archivo.name.split('.').pop() || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, '') || 'pdf';
        fijarAdjuntoPendiente_('documento', archivo, extension, archivo.name);
    });

    // Mini-formulario de referencia de producto — sin catálogo
    // accesible desde el chat (vive a dos profundidades distintas según
    // la página, cliente o gestión), así que es una entrada manual de
    // ref+nombre en vez de un buscador. Se envía directamente, no pasa
    // por el campo de texto principal.
    function pintarPanelProducto_() {
        panelProducto.style.display = 'flex';
        panelProducto.innerHTML =
            '<div class="modal-chat__panel-campo">' +
                '<input type="text" id="chatProductoRef" maxlength="40" placeholder="Referencia" autocomplete="off">' +
                '<input type="text" id="chatProductoNombre" maxlength="120" placeholder="Nombre del producto" autocomplete="off">' +
            '</div>' +
            '<div class="modal-chat__panel-botones">' +
                '<button type="button" class="modal-chat__adjunto-pendiente-cerrar" id="chatProductoCancelar" aria-label="Cancelar">✕</button>' +
                '<button type="button" class="boton-principal" id="chatProductoEnviar">Enviar</button>' +
            '</div>';
        document.getElementById('chatProductoCancelar').addEventListener('click', cerrarPanelesComponer_);
        document.getElementById('chatProductoEnviar').addEventListener('click', async function () {
            const ref = document.getElementById('chatProductoRef').value.trim();
            const nombre = document.getElementById('chatProductoNombre').value.trim();
            if (!ref || !nombre) {
                avisoError.textContent = 'Indica referencia y nombre del producto.';
                avisoError.classList.add('activo');
                return;
            }
            this.disabled = true;
            const citaId = citaActual_ ? citaActual_.id : null;
            const { data: insertado, error } = await cliente
                .from('chat_mensajes')
                .insert({ cliente_id: idCliente, autor_id: miId, autor_rol: miRol, texto: JSON.stringify({ ref: ref, nombre: nombre }), tipo: 'producto', cita_id: citaId || null })
                .select('id')
                .single();
            if (error) {
                avisoError.textContent = 'No se ha podido enviar la referencia: ' + error.message;
                avisoError.classList.add('activo');
                this.disabled = false;
                return;
            }
            cerrarPanelesComponer_();
            citaActual_ = null;
            pintarCitaActual_();
            await avisarYRecargar_(insertado.id);
        });
    }
    document.getElementById('chatOpcionProducto').addEventListener('click', function () {
        menuMas.hidden = true;
        limpiarAdjuntoPendiente_();
        pintarPanelProducto_();
    });

    // Selector de "compartir un pedido" — lista los pedidos de esta
    // misma conversación ("idCliente" es la empresa, no un usuario
    // concreto) y, al elegir uno, lo envía directamente como mensaje de
    // tipo="pedido" (sin pasar por el campo de texto principal, igual
    // que la referencia de producto).
    document.getElementById('chatOpcionPedido').addEventListener('click', async function () {
        menuMas.hidden = true;
        limpiarAdjuntoPendiente_();
        panelProducto.style.display = 'none'; panelProducto.innerHTML = '';
        panelPedido.style.display = 'flex';
        panelPedido.innerHTML = '<div class="modal-chat__panel-cargando"><span class="cargando-spinner"></span>Cargando tus pedidos…</div>';

        const { data: pedidosParaCompartir, error } = await cliente
            .from('propuestas_pedido')
            .select('id, estado, creado_en, enviado_en')
            .eq('cliente_id', idCliente)
            .neq('estado', 'borrador')
            .order('creado_en', { ascending: false })
            .limit(20);

        if (error || !pedidosParaCompartir || !pedidosParaCompartir.length) {
            panelPedido.innerHTML =
                '<div class="modal-chat__panel-vacio">' + (error ? 'No se ha podido cargar la lista de pedidos.' : 'Todavía no hay ningún pedido para compartir.') + '</div>' +
                '<div class="modal-chat__panel-botones"><button type="button" class="modal-chat__adjunto-pendiente-cerrar" id="chatPedidoCancelar" aria-label="Cerrar">✕</button></div>';
            document.getElementById('chatPedidoCancelar').addEventListener('click', cerrarPanelesComponer_);
            return;
        }

        panelPedido.innerHTML =
            '<div class="modal-chat__panel-lista-pedidos">' +
                pedidosParaCompartir.map(function (p) {
                    // El id corto delante — sin él, dos pedidos del
                    // mismo día y mismo estado se ven idénticos en
                    // esta lista y no hay forma de saber cuál es cuál
                    // antes de compartirlo.
                    return '<button type="button" class="modal-chat__panel-pedido-opcion" data-id="' + p.id + '">' +
                        '<span style="font-family:monospace; color:var(--muted); font-size:0.78rem;">' + p.id.slice(0, 8) + '</span>' +
                        '<span class="insignia-estado-pedido insignia-estado-pedido--' + p.estado + '">' + (ESTADOS_PEDIDO_LABEL_[p.estado] || p.estado) + '</span>' +
                        '<span>' + formatearFecha_(p.enviado_en || p.creado_en) + '</span>' +
                    '</button>';
                }).join('') +
            '</div>' +
            '<div class="modal-chat__panel-botones"><button type="button" class="modal-chat__adjunto-pendiente-cerrar" id="chatPedidoCancelar" aria-label="Cerrar">✕</button></div>';
        document.getElementById('chatPedidoCancelar').addEventListener('click', cerrarPanelesComponer_);
        panelPedido.querySelectorAll('.modal-chat__panel-pedido-opcion').forEach(function (boton) {
            boton.addEventListener('click', async function () {
                if (boton.disabled) return;
                boton.disabled = true;
                const citaId = citaActual_ ? citaActual_.id : null;
                const { data: insertado, error: errorInsertar } = await cliente
                    .from('chat_mensajes')
                    .insert({ cliente_id: idCliente, autor_id: miId, autor_rol: miRol, texto: textoInput.value.trim(), tipo: 'pedido', pedido_id: boton.dataset.id, cita_id: citaId || null })
                    .select('id')
                    .single();
                if (errorInsertar) {
                    avisoError.textContent = 'No se ha podido compartir el pedido: ' + errorInsertar.message;
                    avisoError.classList.add('activo');
                    boton.disabled = false;
                    return;
                }
                textoInput.value = '';
                cerrarPanelesComponer_();
                citaActual_ = null;
                pintarCitaActual_();
                await avisarYRecargar_(insertado.id);
            });
        });
    });

    // Pegar una captura de pantalla (Ctrl+V / Cmd+V) directamente en el
    // campo de texto la adjunta como imagen, igual que elegirla con el
    // botón de la cámara — así no hace falta guardarla primero y
    // subirla a mano.
    textoInput.addEventListener('paste', function (ev) {
        const items = ev.clipboardData && ev.clipboardData.items;
        if (!items) return;
        for (let i = 0; i < items.length; i++) {
            if (!items[i].type || items[i].type.indexOf('image/') !== 0) continue;
            ev.preventDefault();
            const archivo = items[i].getAsFile();
            if (!archivo || !validarImagen_(archivo)) return;
            const extension = (archivo.type.split('/')[1] || 'png').split(';')[0];
            fijarAdjuntoPendiente_('imagen', archivo, extension);
            return;
        }
    });

    // Grabación de audio — un clic empieza, otro clic (o pasados los
    // 2 minutos) para; lo grabado se queda pendiente (con su propio
    // reproductor para escucharlo antes) hasta que se pulsa "enviar",
    // igual que una imagen.
    let grabadorAudio_ = null;
    let trozosAudio_ = [];
    let temporizadorMaxAudio_ = null;
    let grabacionDescartada_ = false;
    botonAudio.addEventListener('click', async function () {
        if (grabadorAudio_ && grabadorAudio_.state === 'recording') {
            grabadorAudio_.stop();
            return;
        }
        if (!navigator.mediaDevices || !window.MediaRecorder) {
            avisoError.textContent = 'Este dispositivo o navegador no admite grabar audio.';
            avisoError.classList.add('activo');
            return;
        }
        let flujo;
        try {
            flujo = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch (e) {
            avisoError.textContent = 'No se ha podido acceder al micrófono: ' + (e && e.message ? e.message : e);
            avisoError.classList.add('activo');
            return;
        }
        avisoError.classList.remove('activo');
        trozosAudio_ = [];
        grabacionDescartada_ = false;
        grabadorAudio_ = new MediaRecorder(flujo);
        grabadorAudio_.addEventListener('dataavailable', function (ev) {
            if (ev.data && ev.data.size) trozosAudio_.push(ev.data);
        });
        grabadorAudio_.addEventListener('stop', function () {
            flujo.getTracks().forEach(function (t) { t.stop(); });
            clearTimeout(temporizadorMaxAudio_);
            botonAudio.innerHTML = ICONO_MICROFONO_;
            botonAudio.classList.remove('boton-fila--grabando');
            if (grabacionDescartada_) return;

            const blob = new Blob(trozosAudio_, { type: grabadorAudio_.mimeType || 'audio/webm' });
            if (!blob.size) return;
            if (blob.size > TAMANO_MAXIMO_AUDIO_) {
                avisoError.textContent = 'El audio pesa demasiado — el máximo es 8 MB.';
                avisoError.classList.add('activo');
                return;
            }

            const extension = (blob.type.split('/')[1] || 'webm').split(';')[0];
            fijarAdjuntoPendiente_('audio', blob, extension);
        });
        grabadorAudio_.start();
        botonAudio.innerHTML = ICONO_DETENER_;
        botonAudio.classList.add('boton-fila--grabando');
        temporizadorMaxAudio_ = setTimeout(function () {
            if (grabadorAudio_ && grabadorAudio_.state === 'recording') grabadorAudio_.stop();
        }, DURACION_MAXIMA_AUDIO_MS_);
    });

    try {
        await conTiempoLimite_(cargarYPintar_(), 15000, 'Tiempo de espera agotado al cargar el chat — comprueba tu conexión e inténtalo de nuevo.');
    } catch (e) {
        contenedorMensajes.innerHTML = '';
        avisoError.textContent = 'No se ha podido cargar el chat: ' + (e && e.message ? e.message : e);
        avisoError.classList.add('activo');
    }
};

// Botón flotante de chat para las páginas de CLIENTE (idCliente ===
// miId, miRol es siempre 'cliente' aquí) — con aviso sin leer.
window.montarBotonChatCliente_ = async function (cliente, miId, miToken) {
    // La empresa (clientes.id), no el usuario — así cualquier usuario
    // de la misma empresa ve/escribe en LA MISMA conversación (Fase
    // 15). "miId" sigue siendo correcto para autor/lector de cada
    // mensaje concreto.
    const miClienteId = await window.obtenerMiClienteId_(cliente, miId);
    // Botón flotante (no en el navbar) — abajo a la derecha, siempre
    // accesible al hacer scroll, pero más arriba que "subir arriba"
    // (#btnSubirArriba) para no solaparse con él donde exista esa
    // página (catalogo.html); en las páginas que no lo tienen
    // (mis-pedidos.html, propuesta.html) no pasa nada por dejar ahí
    // el mismo margen, por coherencia visual entre páginas.
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'boton-chat-flotante';
    boton.id = 'botonChatCliente';
    boton.title = 'Chat con tu comercial';
    boton.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>' +
        '</svg>' +
        '<span>Chat</span>' +
        '<span class="boton-chat-navbar__badge" id="chatClienteBadge" hidden></span>';
    document.body.appendChild(boton);

    async function actualizarBadge_() {
        const { data: mensajes } = await cliente
            .from('chat_mensajes')
            .select('id, autor_id')
            .eq('cliente_id', miClienteId)
            .neq('autor_id', miId);
        if (!mensajes || mensajes.length === 0) { boton.querySelector('#chatClienteBadge').hidden = true; return; }
        const { data: leidos } = await cliente
            .from('chat_lecturas')
            .select('mensaje_id')
            .eq('lector_id', miId)
            .in('mensaje_id', mensajes.map(function (m) { return m.id; }));
        const idsLeidos = new Set((leidos || []).map(function (l) { return l.mensaje_id; }));
        const sinLeer = mensajes.filter(function (m) { return !idsLeidos.has(m.id); }).length;
        const badge = boton.querySelector('#chatClienteBadge');
        badge.hidden = sinLeer === 0;
        badge.textContent = sinLeer > 99 ? '99+' : String(sinLeer);
        boton.classList.toggle('boton-chat-flotante--con-avisos', sinLeer > 0);
    }

    const iconoOriginal_ = boton.innerHTML;
    boton.addEventListener('click', async function () {
        // Si la modal ya está abierta (p. ej. se vuelve a pulsar el
        // botón para refrescarla), el propio spinner de dentro de la
        // modal ya avisa de que está cargando — no hace falta duplicarlo
        // también en el botón.
        const overlayExistente = document.getElementById('modalChatOverlay');
        const yaAbierta = !!(overlayExistente && overlayExistente.classList.contains('activo'));
        if (!yaAbierta) {
            const badgeActual = boton.querySelector('#chatClienteBadge');
            const badgeHtml = badgeActual ? badgeActual.outerHTML : '';
            boton.innerHTML = '<span class="cargando-spinner"></span>' + badgeHtml;
            boton.disabled = true;
        }
        // Restaura el botón en cuanto la modal ya se ve en pantalla —
        // no cuando termine de cargar los mensajes, que puede tardar
        // unos segundos y la modal ya avisa de eso con su propio
        // spinner interno.
        function restaurarBoton_() {
            if (!yaAbierta) {
                boton.innerHTML = iconoOriginal_;
                boton.disabled = false;
            }
        }
        try {
            await window.abrirChatCliente_(cliente, miId, 'cliente', miToken, miClienteId, null, restaurarBoton_);
        } finally {
            restaurarBoton_();
        }
        actualizarBadge_();
    });

    await actualizarBadge_();
    setInterval(actualizarBadge_, 60000);
};
