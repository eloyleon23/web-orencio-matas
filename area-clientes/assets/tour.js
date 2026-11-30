// Motor genérico del tour interactivo — Fases C/D del desarrollo de
// ayuda (30/11/2026). Un recorrido guiado, paso a paso, SOLO bajo
// demanda (nunca automático): resalta un elemento real de la
// interfaz con un halo y muestra una burbuja con su explicación,
// "Anterior"/"Siguiente", contador de pasos y cierre con Escape o con
// el botón de cerrar. Un paso cuyo elemento no existe en esta página o
// para este usuario (p. ej. el chat en simulación, o una sección que
// el rol conectado no ve) se omite solo, sin hueco en blanco ni error.
//
// window.iniciarTour_(pasos) — "pasos" = [{selector, titulo, texto}],
// en el orden en que se deben mostrar. Devuelve nada; gestiona todo su
// propio ciclo de vida (se desmonta solo al terminar o cancelar).
window.iniciarTour_ = function (pasos) {
    // Solo se descartan al principio los pasos cuyo elemento no existe
    // EN NINGÚN momento en esta página (chat/notificaciones en
    // simulación, secciones que el rol conectado no ve...). El
    // elemento de cada paso que sí queda se vuelve a buscar en cada
    // "pintarPaso_": el catálogo recarga sus tarjetas en segundo plano
    // mientras el tour está abierto, y una referencia guardada aquí al
    // principio podría quedar obsoleta (nodo desprendido del árbol,
    // con un rect de 0×0) para cuando el usuario llega a ese paso.
    //
    // "visible_": algunos enlaces del panel de gestión (Usuarios/
    // Accesos) siguen en el DOM pero ocultos con "display:none" por
    // JS según el rol — comprobar solo que exista no basta para
    // respetar ese filtrado por rol, hace falta comprobar también que
    // se vea de verdad. "offsetParent" es null tanto en el propio
    // elemento oculto como en cualquier antecesor suyo que lo esté.
    function visible_(el) { return !!el && el.offsetParent !== null; }
    const disponibles = pasos.filter(function (p) { return visible_(document.querySelector(p.selector)); });
    if (disponibles.length === 0) return;

    const overlay = document.createElement('div');
    overlay.className = 'tour-overlay';
    overlay.innerHTML =
        '<div class="tour-halo" id="tourHalo"></div>' +
        '<div class="tour-burbuja" id="tourBurbuja" role="dialog" aria-modal="true" aria-labelledby="tourTitulo" aria-describedby="tourTexto">' +
            '<button type="button" class="tour-burbuja__cerrar" id="tourCerrar" aria-label="Terminar el recorrido guiado">✕</button>' +
            '<p class="tour-burbuja__contador" id="tourContador"></p>' +
            '<h3 class="tour-burbuja__titulo" id="tourTitulo"></h3>' +
            '<p class="tour-burbuja__texto" id="tourTexto"></p>' +
            '<div class="tour-burbuja__acciones">' +
                '<button type="button" class="boton-secundario" id="tourAnterior" style="width:auto; margin:0; padding:8px 14px;">Anterior</button>' +
                '<button type="button" class="boton-principal" id="tourSiguiente" style="width:auto; margin:0; padding:8px 16px;">Siguiente</button>' +
            '</div>' +
        '</div>';
    document.body.appendChild(overlay);

    const halo = overlay.querySelector('#tourHalo');
    const burbuja = overlay.querySelector('#tourBurbuja');
    const contador = overlay.querySelector('#tourContador');
    const titulo = overlay.querySelector('#tourTitulo');
    const texto = overlay.querySelector('#tourTexto');
    const botonAnterior = overlay.querySelector('#tourAnterior');
    const botonSiguiente = overlay.querySelector('#tourSiguiente');
    const botonCerrar = overlay.querySelector('#tourCerrar');

    let indice = 0;
    const foco_previo = document.activeElement;

    // Lleva el elemento del paso actual a la vista — SOLO al cambiar
    // de paso, nunca desde el listener de scroll (ver "posicionar_" y
    // su comentario): si no, cada scroll del usuario dispararía este
    // mismo scrollIntoView, devolviéndolo siempre al mismo sitio y sin
    // dejarle desplazarse de verdad por un elemento más alto que la
    // ventana (la tabla de pedidos entera, por ejemplo).
    function irAlPaso_() {
        const el = document.querySelector(disponibles[indice].selector);
        if (visible_(el)) el.scrollIntoView({ block: 'center', behavior: 'auto' });
        requestAnimationFrame(posicionar_);
    }

    // Solo mide y repinta el halo/la burbuja según la posición ACTUAL
    // del elemento — se llama en cada paso (tras "irAlPaso_") y
    // también en cada scroll/resize, pero sin forzar ningún scroll
    // propio: así el usuario puede desplazarse libremente por un
    // elemento más grande que la ventana sin que el tour se lo impida.
    function posicionar_() {
        const el = document.querySelector(disponibles[indice].selector);
        if (!visible_(el)) return;
        requestAnimationFrame(function () {
            const r = el.getBoundingClientRect();
            const margen = 6;
            halo.style.left = (r.left - margen) + 'px';
            halo.style.top = (r.top - margen) + 'px';
            halo.style.width = (r.width + margen * 2) + 'px';
            halo.style.height = (r.height + margen * 2) + 'px';

            const burbujaAlto = burbuja.offsetHeight || 160;
            const espacioAbajo = window.innerHeight - r.bottom;
            const arriba = espacioAbajo < burbujaAlto + 24 && r.top > burbujaAlto + 24;
            let arriba_px = arriba ? (r.top - burbujaAlto - 16) : (r.bottom + 16);
            // Un elemento más alto que la ventana (la tabla de pedidos
            // entera, por ejemplo) deja "r.bottom" muy por debajo del
            // final de la ventana tras centrarlo — la burbuja
            // calculada así queda fuera de la vista, con "Siguiente"
            // inalcanzable sin saber que hay que seguir bajando.
            // Encajarla siempre dentro de la ventana visible evita
            // depender de que el usuario encuentre el hueco exacto.
            arriba_px = Math.max(16, Math.min(arriba_px, window.innerHeight - burbujaAlto - 16));
            burbuja.style.top = arriba_px + 'px';
            let izquierda = r.left;
            const anchoBurbuja = burbuja.offsetWidth || 320;
            if (izquierda + anchoBurbuja > window.innerWidth - 16) izquierda = window.innerWidth - anchoBurbuja - 16;
            if (izquierda < 16) izquierda = 16;
            burbuja.style.left = izquierda + 'px';
        });
    }

    function pintarPaso_() {
        const actual = disponibles[indice];
        contador.textContent = 'Paso ' + (indice + 1) + ' de ' + disponibles.length;
        titulo.textContent = actual.titulo;
        texto.textContent = actual.texto;
        botonAnterior.disabled = indice === 0;
        botonSiguiente.textContent = indice === disponibles.length - 1 ? 'Terminar' : 'Siguiente';
        irAlPaso_();
        titulo.focus();
    }

    function terminar_() {
        window.removeEventListener('resize', posicionar_);
        window.removeEventListener('scroll', posicionar_, true);
        document.removeEventListener('keydown', alTecleear_);
        overlay.remove();
        if (foco_previo && typeof foco_previo.focus === 'function') foco_previo.focus();
    }

    function siguiente_() {
        if (indice >= disponibles.length - 1) { terminar_(); return; }
        indice += 1;
        pintarPaso_();
    }

    function anterior_() {
        if (indice === 0) return;
        indice -= 1;
        pintarPaso_();
    }

    function alTecleear_(ev) {
        if (ev.key === 'Escape') { ev.preventDefault(); terminar_(); return; }
        if (ev.key === 'ArrowRight' || ev.key === 'Enter') { ev.preventDefault(); siguiente_(); return; }
        if (ev.key === 'ArrowLeft') { ev.preventDefault(); anterior_(); return; }
        if (ev.key !== 'Tab') return;
        const focos = [botonAnterior, botonSiguiente, botonCerrar].filter(function (b) { return !b.disabled; });
        const i = focos.indexOf(document.activeElement);
        if (i === -1) return;
        ev.preventDefault();
        const siguienteIndice = ev.shiftKey ? (i - 1 + focos.length) % focos.length : (i + 1) % focos.length;
        focos[siguienteIndice].focus();
    }

    titulo.tabIndex = -1;
    botonSiguiente.addEventListener('click', siguiente_);
    botonAnterior.addEventListener('click', anterior_);
    botonCerrar.addEventListener('click', terminar_);
    // Clic fuera de la burbuja (sobre el fondo oscurecido, que es lo
    // único que puede recibir el clic ahí: el halo no intercepta,
    // "pointer-events:none") también termina el tour, igual que en
    // las modales de ayuda — consistencia para quien usa el ratón.
    overlay.addEventListener('click', function (ev) { if (ev.target === overlay) terminar_(); });
    document.addEventListener('keydown', alTecleear_);
    window.addEventListener('resize', posicionar_);
    window.addEventListener('scroll', posicionar_, true);

    pintarPaso_();
};
