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

    const inicioTextoCabecera = margen + (anchoLogo ? anchoLogo + 14 : 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('Hoja de ruta' + (hoja.nombre ? ' — ' + hoja.nombre : ''), inicioTextoCabecera, y + 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text('Día: ' + formatearFecha_(hoja.fecha), inicioTextoCabecera, y + 28);
    y += Math.max(alturaLogo, 34) + 10;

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

    function pintarCabeceraTabla_() {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        columnas.forEach(function (c, i) { doc.text(c.etiqueta, xColumna[i], y); });
        y += 6;
        doc.line(margen, y, margen + anchoUtil, y);
        y += 14;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
    }
    pintarCabeceraTabla_();

    (hoja.lineas || []).forEach(function (l, indice) {
        const anchoColCliente = anchoUtil * columnas[1].ancho - 6;
        const lineasCliente = doc.splitTextToSize(l.cliente_nombre || '—', anchoColCliente);
        const alturaFila = Math.max(14, lineasCliente.length * 11 + 3);
        saltoDePaginaSiHaceFalta_(alturaFila + 10);
        if (y === margen) pintarCabeceraTabla_();

        doc.text(String(indice + 1) + '.', xColumna[0], y);
        doc.text(l.bultos ? String(l.bultos) : '—', xColumna[0] + 14, y);
        doc.text(lineasCliente, xColumna[1], y);
        doc.text(l.poblacion || '—', xColumna[2], y);
        doc.text(l.numero_fra_alb || '—', xColumna[3], y);
        doc.text(l.cobro || '—', xColumna[4], y);
        doc.text(l.recogida || '—', xColumna[5], y);
        y += alturaFila;
        doc.setDrawColor(230, 230, 230);
        doc.line(margen, y - 4, margen + anchoUtil, y - 4);
    });

    return doc;
};
