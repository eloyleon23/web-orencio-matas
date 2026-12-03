// Genera el PDF de una hoja de ruta (para imprimir y dar al
// repartidor) — usado desde gestion/calendario.html. Necesita jsPDF
// cargado antes que este script (ver pedido-pdf.js, mismo criterio:
// logo del propio sitio, nunca bloquea la descarga si el logo falla).
//
// Mismo aspecto que la hoja en papel que ya se usa en el almacén:
// cabecera (día, repartidor, vehículo) y una fila por cliente con
// Bultos/Cliente/Población/Nº Fra·Alb/Cobro/Recogida.
//
// "hoja" = { fecha, nombre, repartidor_nombre, vehiculo, lineas: [
//   { bultos, cliente_nombre, poblacion, numero_fra_alb, cobro, recogida }
// ] }.

window.generarHojaRutaPdf_ = async function (hoja) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const margen = 36;
    let y = margen;
    const anchoUtil = doc.internal.pageSize.getWidth() - margen * 2;

    function saltoDePaginaSiHaceFalta_(alturaNecesaria) {
        if (y + alturaNecesaria > doc.internal.pageSize.getHeight() - margen) {
            doc.addPage();
            y = margen;
        }
    }
    function formatearFecha_(valor) {
        if (!valor) return '—';
        const [anio, mes, dia] = valor.split('-');
        return dia + '/' + mes + '/' + anio;
    }

    const alturaLogo = 30;
    let anchoLogo = 0;
    try {
        const { dataUrl, anchoNatural, altoNatural } = await new Promise(function (resolve, reject) {
            const img = new Image();
            img.onload = function () {
                const canvas = document.createElement('canvas');
                canvas.width = img.naturalWidth;
                canvas.height = img.naturalHeight;
                canvas.getContext('2d').drawImage(img, 0, 0);
                resolve({ dataUrl: canvas.toDataURL('image/png'), anchoNatural: img.naturalWidth, altoNatural: img.naturalHeight });
            };
            img.onerror = reject;
            const logoEnNavbar = document.querySelector('.navbar-om__logo');
            img.src = logoEnNavbar ? logoEnNavbar.currentSrc || logoEnNavbar.src : '../assets/logo-orencio.png';
        });
        anchoLogo = alturaLogo * (anchoNatural / altoNatural);
        doc.addImage(dataUrl, 'PNG', margen, y, anchoLogo, alturaLogo);
    } catch (e) { /* sin logo, no pasa nada */ }

    // Recuadro "Salida" / "Llegada" (hora + km), a rellenar a mano
    // durante el reparto — mismo campo que ya trae la hoja en papel
    // (ahí solo para "Llegada"; aquí se añade también "Salida"). En
    // la esquina superior derecha, en paralelo al logo/título/día de
    // la izquierda — a petición de Eloy (3/12/2026) — no debajo de
    // Conductor/Vehículo como en el primer intento.
    const ANCHO_CAJA_SALIDA_LLEGADA_ = 210;
    function pintarCajaSalidaLlegada_(x, yInicio) {
        const anchoMitad = ANCHO_CAJA_SALIDA_LLEGADA_ / 2;
        const alturaCabeceraCaja = 16;
        const alturaFilaCaja = 20;
        const alturaCaja = alturaCabeceraCaja + alturaFilaCaja * 2;

        doc.setDrawColor(120, 120, 120);
        doc.rect(x, yInicio, ANCHO_CAJA_SALIDA_LLEGADA_, alturaCaja);
        doc.line(x + anchoMitad, yInicio, x + anchoMitad, yInicio + alturaCaja);
        doc.line(x, yInicio + alturaCabeceraCaja, x + ANCHO_CAJA_SALIDA_LLEGADA_, yInicio + alturaCabeceraCaja);
        doc.line(x, yInicio + alturaCabeceraCaja + alturaFilaCaja, x + ANCHO_CAJA_SALIDA_LLEGADA_, yInicio + alturaCabeceraCaja + alturaFilaCaja);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.text('SALIDA', x + 6, yInicio + 11);
        doc.text('LLEGADA', x + anchoMitad + 6, yInicio + 11);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        const yHora = yInicio + alturaCabeceraCaja + 14;
        const yKm = yInicio + alturaCabeceraCaja + alturaFilaCaja + 14;
        doc.text('Hora:', x + 6, yHora);
        doc.text('Hora:', x + anchoMitad + 6, yHora);
        doc.text('Km.:', x + 6, yKm);
        doc.text('Km.:', x + anchoMitad + 6, yKm);

        return alturaCaja;
    }
    const alturaCajaSalidaLlegada_ = pintarCajaSalidaLlegada_(margen + anchoUtil - ANCHO_CAJA_SALIDA_LLEGADA_, y);

    const inicioTextoCabecera = margen + (anchoLogo ? anchoLogo + 14 : 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('Hoja de ruta' + (hoja.nombre ? ' — ' + hoja.nombre : ''), inicioTextoCabecera, y + 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text('Día: ' + formatearFecha_(hoja.fecha), inicioTextoCabecera, y + 28);
    y += Math.max(alturaLogo, 34, alturaCajaSalidaLlegada_) + 10;

    doc.setFontSize(10);
    const filasCabecera = [
        ['Conductor', hoja.repartidor_nombre || '—'],
        ['Vehículo', hoja.vehiculo || '—'],
    ];
    filasCabecera.forEach(function (fila) {
        doc.setFont('helvetica', 'bold');
        doc.text(fila[0] + ':', margen, y);
        doc.setFont('helvetica', 'normal');
        doc.text(String(fila[1]), margen + 70, y);
        y += 15;
    });
    y += 6;

    doc.setDrawColor(190, 190, 190);
    doc.line(margen, y, margen + anchoUtil, y);
    y += 18;

    // Mismas columnas (y en el mismo orden) que la hoja en papel —
    // anchos relativos al ancho útil de la página.
    const columnas = [
        { etiqueta: 'Bultos', ancho: 0.08 },
        { etiqueta: 'Cliente', ancho: 0.26 },
        { etiqueta: 'Población', ancho: 0.16 },
        { etiqueta: 'Nº Fra/Alb.', ancho: 0.16 },
        { etiqueta: 'Cobro', ancho: 0.17 },
        { etiqueta: 'Recogida', ancho: 0.17 },
    ];
    let xColumna = [];
    (function () {
        let x = margen;
        columnas.forEach(function (c) { xColumna.push(x); x += anchoUtil * c.ancho; });
    })();

    // Líneas de separación verticales (una por cada borde de columna,
    // incluidos los dos bordes exteriores de la tabla) — a petición de
    // Eloy (2/12/2026): tabla "de verdad", con rejilla completa por
    // fila y columna, no solo una línea fina bajo cada fila.
    const xBordesColumnas_ = xColumna.concat([margen + anchoUtil]);
    function dibujarBordesVerticales_(yDesde, yHasta) {
        doc.setDrawColor(170, 170, 170);
        xBordesColumnas_.forEach(function (x) { doc.line(x, yDesde, x, yHasta); });
    }

    const PADDING_CELDA_X_ = 4;
    const ALTURA_CABECERA_TABLA_ = 22;
    // Más margen vertical dentro de cada fila (a petición de Eloy) —
    // deja hueco de sobra para anotar algo a mano sobre el PDF ya
    // impreso, no solo el texto justo.
    const PADDING_FILA_V_ = 14;

    function pintarCabeceraTabla_() {
        const yInicio = y;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        const yTexto = y + ALTURA_CABECERA_TABLA_ / 2 + 4;
        columnas.forEach(function (c, i) { doc.text(c.etiqueta, xColumna[i] + PADDING_CELDA_X_, yTexto); });
        y += ALTURA_CABECERA_TABLA_;
        doc.setDrawColor(120, 120, 120);
        doc.line(margen, yInicio, margen + anchoUtil, yInicio);
        doc.line(margen, y, margen + anchoUtil, y);
        dibujarBordesVerticales_(yInicio, y);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(11);
    }
    pintarCabeceraTabla_();

    (hoja.lineas || []).forEach(function (l) {
        const anchoColCliente = anchoUtil * columnas[1].ancho - PADDING_CELDA_X_ * 2;
        const lineasCliente = doc.splitTextToSize(l.cliente_nombre || '—', anchoColCliente);
        const alturaFila = Math.max(24, lineasCliente.length * 14 + PADDING_FILA_V_);
        saltoDePaginaSiHaceFalta_(alturaFila);
        if (y === margen) pintarCabeceraTabla_();

        const yInicioFila = y;
        const yTexto = y + 14;
        // Campo vacío = celda en blanco (nunca un "—") — a petición de
        // Eloy: la rejilla ya marca dónde escribir a mano si hace
        // falta, un guion ahí solo estorba.
        if (l.bultos) doc.text(String(l.bultos), xColumna[0] + PADDING_CELDA_X_, yTexto);
        doc.text(lineasCliente, xColumna[1] + PADDING_CELDA_X_, yTexto);
        if (l.poblacion) doc.text(l.poblacion, xColumna[2] + PADDING_CELDA_X_, yTexto);
        if (l.numero_fra_alb) doc.text(l.numero_fra_alb, xColumna[3] + PADDING_CELDA_X_, yTexto);
        if (l.cobro) doc.text(l.cobro, xColumna[4] + PADDING_CELDA_X_, yTexto);
        if (l.recogida) doc.text(l.recogida, xColumna[5] + PADDING_CELDA_X_, yTexto);
        y += alturaFila;
        doc.setDrawColor(170, 170, 170);
        doc.line(margen, y, margen + anchoUtil, y);
        dibujarBordesVerticales_(yInicioFila, y);
    });

    return doc;
};
