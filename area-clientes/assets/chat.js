// Chat cliente ↔ comercial (Fase 9, iteración 1: solo texto — editar/
// eliminar/citar/emoticonos/imágenes/audio quedan para iteraciones
// posteriores). Compartido por las páginas de cliente (catalogo.html,
// mis-pedidos.html, propuesta.html) y por gestion/clientes.html.
//
// window.abrirChatCliente_(cliente, miId, miRol, miToken, idCliente, nombreCliente)
// abre la modal (la reconstruye entera cada vez que se llama, mismo
// patrón que ya usa pintarModal_ en gestion/pedidos.html).
//
// window.montarBotonChatCliente_(cliente, miId, miToken) monta en el
// navbar (".navbar-om__usuario") el botón de chat con su propio aviso
// sin leer — para las páginas de CLIENTE, donde idCliente === miId.
window.abrirChatCliente_ = async function (cliente, miId, miRol, miToken, idCliente, nombreCliente) {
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
                '<h2>Chat' + (nombreCliente ? ' — ' + escapar_(nombreCliente) : '') + '</h2>' +
                '<button type="button" class="modal-notificaciones__cerrar" id="botonCerrarChat" aria-label="Cerrar">✕</button>' +
            '</div>' +
            '<div class="modal-chat__mensajes" id="chatMensajes"><div class="modal-notificaciones__vacio">Cargando…</div></div>' +
            '<div class="aviso aviso--error" id="chatAvisoError" style="margin:0 18px 10px;"></div>' +
            '<form class="modal-chat__formulario" id="chatFormulario">' +
                '<textarea id="chatTexto" rows="2" maxlength="4000" placeholder="Escribe un mensaje…" required></textarea>' +
                '<button type="submit" class="boton-principal" id="chatBotonEnviar" style="width:auto;">Enviar</button>' +
            '</form>' +
        '</div>';
    overlay.classList.add('activo');

    const contenedorMensajes = document.getElementById('chatMensajes');
    const avisoError = document.getElementById('chatAvisoError');
    const formulario = document.getElementById('chatFormulario');
    const textoInput = document.getElementById('chatTexto');
    const botonEnviar = document.getElementById('chatBotonEnviar');

    function cerrar_() { overlay.classList.remove('activo'); }
    document.getElementById('botonCerrarChat').addEventListener('click', cerrar_);
    overlay.addEventListener('click', function (ev) { if (ev.target === overlay) cerrar_(); });

    async function cargarYPintar_() {
        const { data: mensajes, error } = await cliente
            .from('chat_mensajes')
            .select('id, autor_id, autor_rol, texto, creado_en, profiles(nombre, apellidos)')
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

        if (!mensajes || mensajes.length === 0) {
            contenedorMensajes.innerHTML = '<div class="modal-notificaciones__vacio">Todavía no hay mensajes. Escribe el primero.</div>';
        } else {
            contenedorMensajes.innerHTML = mensajes.map(function (m) {
                const esMio = m.autor_id === miId;
                const perfilAutor = desenvolver_(m.profiles) || {};
                const nombreAutor = [perfilAutor.nombre, perfilAutor.apellidos].filter(Boolean).join(' ') || ROL_LABEL_[m.autor_rol] || 'Usuario';
                const lectores = (lecturasPorMensaje[m.id] || []).filter(function (l) { return l.id !== m.autor_id; });
                const textoLeido = lectores.length ? 'Visto por: ' + lectores.map(function (l) { return escapar_(l.nombre); }).join(', ') : '';
                return (
                    '<div class="mensaje-chat' + (esMio ? ' mensaje-chat--propio' : '') + '">' +
                        '<div class="mensaje-chat__cabecera">' + escapar_(nombreAutor) + ' <span class="mensaje-chat__rol">(' + (ROL_LABEL_[m.autor_rol] || m.autor_rol) + ')</span></div>' +
                        '<div class="mensaje-chat__texto">' + escapar_(m.texto) + '</div>' +
                        '<div class="mensaje-chat__meta">' + formatearFecha_(m.creado_en) + (textoLeido ? ' · ' + textoLeido : '') + '</div>' +
                    '</div>'
                );
            }).join('');
        }
        contenedorMensajes.scrollTop = contenedorMensajes.scrollHeight;

        // Marca como leído todo lo que no es mío y todavía no tengo
        // registrado — nunca hace falta marcar los propios mensajes.
        const sinLeerIds = (mensajes || [])
            .filter(function (m) { return m.autor_id !== miId && !(lecturasPorMensaje[m.id] || []).some(function (l) { return l.id === miId; }); })
            .map(function (m) { return m.id; });
        if (sinLeerIds.length) {
            await cliente.from('chat_lecturas').insert(sinLeerIds.map(function (id) { return { mensaje_id: id, lector_id: miId }; }));
        }
    }

    formulario.addEventListener('submit', async function (ev) {
        ev.preventDefault();
        const texto = textoInput.value.trim();
        if (!texto) return;
        botonEnviar.disabled = true;
        avisoError.classList.remove('activo');

        const { data: insertado, error } = await cliente
            .from('chat_mensajes')
            .insert({ cliente_id: idCliente, autor_id: miId, autor_rol: miRol, texto: texto })
            .select('id')
            .single();

        botonEnviar.disabled = false;
        if (error) {
            avisoError.textContent = 'No se ha podido enviar el mensaje: ' + error.message;
            avisoError.classList.add('activo');
            return;
        }
        textoInput.value = '';

        // Aviso por correo (solo cuando escribe el cliente) — nunca
        // bloquea ni deshace el envío si falla.
        if (miRol === 'cliente' && miToken) {
            fetch(window.SUPABASE_URL + '/functions/v1/chat-mensaje-email', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + miToken },
                body: JSON.stringify({ mensaje_id: insertado.id }),
            }).catch(function () {});
        }

        await cargarYPintar_();
    });

    await cargarYPintar_();
};

// Botón de chat en el navbar de las páginas de CLIENTE (idCliente ===
// miId, miRol es siempre 'cliente' aquí) — con aviso sin leer, igual
// patrón visual que la campana de notificaciones del gestor.
window.montarBotonChatCliente_ = async function (cliente, miId, miToken) {
    const contenedorUsuario = document.querySelector('.navbar-om__usuario');
    if (!contenedorUsuario) return;

    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'campana-notificaciones';
    boton.id = 'botonChatCliente';
    boton.title = 'Chat con tu comercial';
    boton.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>' +
        '</svg>' +
        '<span class="campana-notificaciones__badge" id="chatClienteBadge" hidden></span>';
    contenedorUsuario.insertBefore(boton, contenedorUsuario.firstChild);

    async function actualizarBadge_() {
        const { data: mensajes } = await cliente
            .from('chat_mensajes')
            .select('id, autor_id')
            .eq('cliente_id', miId)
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
        boton.classList.toggle('campana-notificaciones--con-avisos', sinLeer > 0);
    }

    boton.addEventListener('click', async function () {
        await window.abrirChatCliente_(cliente, miId, 'cliente', miToken, miId, null);
        actualizarBadge_();
    });

    await actualizarBadge_();
    setInterval(actualizarBadge_, 60000);
};
