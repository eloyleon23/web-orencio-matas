// Genera el PDF del mes del calendario (apaisado) — pedidos y hojas de
// ruta de cada día, uno debajo de otro — usado desde el botón
// "Exportar mes" en gestion/calendario.html. Necesita jsPDF cargado
// antes que este script (mismo criterio que el resto de PDF del área
// de clientes: logo del propio sitio, nunca bloquea la generación si
// el logo falla).
//
// "datos" = { tituloMes, dias: [
//   { fecha: 'YYYY-MM-DD', diaSemana, pedidos: [
//       { clienteNombre, estadoLabel, transportista, bultos }
//     ], rutas: [
//       { nombre, repartidor_nombre, vehiculo, lineas: [
//           { bultos, cliente_nombre, poblacion, numero_fra_alb, cobro, recogida }
//         ] }
//     ] }
// ] } — "dias" ya viene solo con los días que tienen algo (pedidos o
// rutas), ordenados por fecha.

window.generarCalendarioMesPdf_ = async function (datos) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' });
    const margen = 36;
    let y = margen;
    const anchoUtil = doc.internal.pageSize.getWidth() - margen * 2;
    const altoPagina = doc.internal.pageSize.getHeight();

    function saltoDePaginaSiHaceFalta_(alturaNecesaria) {
        if (y + alturaNecesaria > altoPagina - margen) {
            doc.addPage();
            y = margen;
        }
    }
    function formatearFecha_(valor) {
        const [anio, mes, dia] = valor.split('-');
        return dia + '/' + mes + '/' + anio;
    }

    const alturaLogo = 26;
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

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('Calendario de entregas — ' + datos.tituloMes, margen + (anchoLogo ? anchoLogo + 14 : 0), y + 19);
    y += Math.max(alturaLogo, 26) + 16;

    if (!datos.dias.length) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(11);
        doc.text('No hay pedidos ni hojas de ruta este mes.', margen, y);
        return doc;
    }

    // Tabla genérica con rejilla completa (mismo criterio visual que
    // hoja-ruta-pdf.js) — una celda vacía se deja en blanco, nunca un
    // "—". "fila" es un array de strings en el mismo orden que
    // "columnas".
    function pintarTabla_(columnas, filas) {
        const xCols = [];
        (function () { let x = margen; columnas.forEach(function (c) { xCols.push(x); x += anchoUtil * c.ancho; }); })();
        const xBordes = xCols.concat([margen + anchoUtil]);
        function bordesVerticales_(y0, y1) {
            doc.setDrawColor(190, 190, 190);
            xBordes.forEach(function (x) { doc.line(x, y0, x, y1); });
        }
        function cabecera_() {
            const y0 = y;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9.5);
            columnas.forEach(function (c, i) { doc.text(c.etiqueta, xCols[i] + 4, y + 13); });
            y += 19;
            doc.setDrawColor(140, 140, 140);
            doc.line(margen, y0, margen + anchoUtil, y0);
            doc.line(margen, y, margen + anchoUtil, y);
            bordesVerticales_(y0, y);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(9.5);
        }
        cabecera_();
        filas.forEach(function (fila) {
            const alturaFila = 18;
            saltoDePaginaSiHaceFalta_(alturaFila);
            if (y === margen) cabecera_();
            const y0 = y;
            fila.forEach(function (valor, i) {
                if (valor) doc.text(String(valor), xCols[i] + 4, y + 13);
            });
            y += alturaFila;
            doc.setDrawColor(190, 190, 190);
            doc.line(margen, y, margen + anchoUtil, y);
            bordesVerticales_(y0, y);
        });
        y += 10;
    }

    const COLUMNAS_PEDIDOS_ = [
        { etiqueta: 'Cliente', ancho: 0.36 },
        { etiqueta: 'Estado', ancho: 0.22 },
        { etiqueta: 'Transportista', ancho: 0.24 },
        { etiqueta: 'Bultos', ancho: 0.18 },
    ];
    const COLUMNAS_RUTA_ = [
        { etiqueta: 'Bultos', ancho: 0.08 },
        { etiqueta: 'Cliente', ancho: 0.26 },
        { etiqueta: 'Población', ancho: 0.16 },
        { etiqueta: 'Nº Fra/Alb.', ancho: 0.16 },
        { etiqueta: 'Cobro', ancho: 0.17 },
        { etiqueta: 'Recogida', ancho: 0.17 },
    ];

    datos.dias.forEach(function (dia) {
        saltoDePaginaSiHaceFalta_(34);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12.5);
        doc.setTextColor(0, 0, 0);
        doc.text(formatearFecha_(dia.fecha) + (dia.diaSemana ? ' — ' + dia.diaSemana : ''), margen, y + 10);
        y += 22;

        if (dia.pedidos && dia.pedidos.length) {
            saltoDePaginaSiHaceFalta_(30);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(10.5);
            doc.text('Pedidos (' + dia.pedidos.length + ')', margen, y + 9);
            y += 16;
            pintarTabla_(COLUMNAS_PEDIDOS_, dia.pedidos.map(function (p) {
                return [p.clienteNombre, p.estadoLabel, p.transportista, p.bultos ? String(p.bultos) : ''];
            }));
        }

        (dia.rutas || []).forEach(function (r) {
            saltoDePaginaSiHaceFalta_(30);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(10.5);
            doc.text(
                'Hoja de ruta' + (r.nombre ? ' — ' + r.nombre : '') +
                (r.repartidor_nombre ? ' · Repartidor: ' + r.repartidor_nombre : '') +
                (r.vehiculo ? ' · Vehículo: ' + r.vehiculo : ''),
                margen, y + 9
            );
            y += 16;
            if (r.lineas && r.lineas.length) {
                pintarTabla_(COLUMNAS_RUTA_, r.lineas.map(function (l) {
                    return [l.bultos ? String(l.bultos) : '', l.cliente_nombre || '', l.poblacion || '', l.numero_fra_alb || '', l.cobro || '', l.recogida || ''];
                }));
            }
        });

        y += 8;
        doc.setDrawColor(220, 220, 220);
        doc.line(margen, y - 4, margen + anchoUtil, y - 4);
        y += 6;
    });

    return doc;
};
