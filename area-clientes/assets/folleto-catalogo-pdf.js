// Genera el folleto en PDF de productos del catálogo del área de
// clientes, a partir de los filtros aplicados en el momento — usado
// desde area-clientes/catalogo.html ("Generar folleto"). Mismo
// aspecto (cabecera con logo+título, tabla roja estilo jsPDF-autoTable,
// disclaimer + dirección/horario en el pie) que el folleto/lista de la
// compra de la web pública (ver construirDocumentoPdfListaCompra_ en
// index.html) — deliberadamente duplicado aquí en vez de compartido,
// mismo criterio que el resto de generadores de PDF de este sitio
// (cada uno se queda independiente).
//
// "opciones.filas" ya viene con los precios YA resueltos (precio de
// mayor + descuento/condiciones del cliente + promoción vigente, si
// la hay — ver calcularPrecioFolletoProducto_ en catalogo.html) — este
// archivo solo dibuja, nunca vuelve a calcular ningún precio.
//
// opciones = {
//   filas: [{ nombre, ref, familia, precioSin, precioCon, etiqueta, promoTexto, fechaPromo }],
//   cliente: { nombre, direccion },
// }

const EMPRESA_FOLLETO_CATALOGO_ = {
    nombre: 'Orencio Matas y Hnos, S.L.',
    direccion: 'Av. Alfred Nobel, 2 · 13005 Ciudad Real',
    horario: 'Lunes a Viernes: 9:00–14:00 y 16:30–19:30 · Sábados: 9:00–14:00 · Domingos: cerrado',
};

const TEXTOS_DISCLAIMER_FOLLETO_CATALOGO_ = [
    'Productos sujetos a disponibilidad.',
    'La imagen mostrada puede no coincidir exactamente con el producto real.',
    'Los precios pueden variar.',
];

let promesaLibreriasFolletoCatalogo_ = null;
function cargarLibreriasFolletoCatalogo_() {
    if (window.jspdf && window.jspdf.jsPDF && typeof window.jspdf.jsPDF.API.autoTable === 'function') return Promise.resolve();
    if (promesaLibreriasFolletoCatalogo_) return promesaLibreriasFolletoCatalogo_;
    function cargarScript_(src) {
        return new Promise(function (resolve, reject) {
            const s = document.createElement('script');
            s.src = src;
            s.onload = resolve;
            s.onerror = function () { reject(new Error('No se ha podido cargar ' + src)); };
            document.head.appendChild(s);
        });
    }
    promesaLibreriasFolletoCatalogo_ = cargarScript_('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js')
        .then(function () { return cargarScript_('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js'); })
        .catch(function (e) { promesaLibreriasFolletoCatalogo_ = null; throw e; });
    return promesaLibreriasFolletoCatalogo_;
}

function formatoEurosFolletoCatalogo_(numero) {
    return Number(numero).toFixed(2).replace('.', ',') + ' €';
}

function cargarImagenComoDataUrlFolletoCatalogo_(src) {
    return new Promise(function (resolve) {
        try {
            const img = new Image();
            img.onload = function () {
                try {
                    const canvas = document.createElement('canvas');
                    canvas.width = img.naturalWidth;
                    canvas.height = img.naturalHeight;
                    canvas.getContext('2d').drawImage(img, 0, 0);
                    resolve({ dataUrl: canvas.toDataURL('image/png'), width: img.naturalWidth, height: img.naturalHeight });
                } catch (e) { resolve(null); }
            };
            img.onerror = function () { resolve(null); };
            img.src = src;
        } catch (e) { resolve(null); }
    });
}

window.generarFolletoCatalogoPdf_ = async function (opciones) {
    await cargarLibreriasFolletoCatalogo_();
    if (typeof window.jspdf === 'undefined') return null;
    const filas = (opciones && opciones.filas) || [];
    if (!filas.length) return null;
    const infoCliente = (opciones && opciones.cliente) || {};

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const anchoPagina = doc.internal.pageSize.getWidth();
    const alturaPagina = doc.internal.pageSize.getHeight();
    const pieTexto = EMPRESA_FOLLETO_CATALOGO_.direccion + '  ·  ' + EMPRESA_FOLLETO_CATALOGO_.horario;

    const dibujarPie_ = function (datos) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(6.5);
        doc.setTextColor(160);
        const lineasDisclaimer = doc.splitTextToSize(TEXTOS_DISCLAIMER_FOLLETO_CATALOGO_.join('  ·  '), anchoPagina - 60);
        lineasDisclaimer.forEach(function (linea, i) { doc.text(linea, anchoPagina / 2, alturaPagina - 34 + i * 8, { align: 'center' }); });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(120);
        doc.text(pieTexto, anchoPagina / 2, alturaPagina - 18, { align: 'center', maxWidth: anchoPagina - 60 });
        doc.text('Página ' + datos.pageNumber, anchoPagina - 40, alturaPagina - 18);
    };

    // Cabecera: logo (opcional — si falla, el folleto se genera igual,
    // solo sin logo) + título + fecha + aviso de que los precios son
    // profesionales (mayorista) y propios de este cliente.
    const alturaLogo = 32;
    try {
        const logoEnNavbar = document.querySelector('.navbar-om__logo');
        const logo = await cargarImagenComoDataUrlFolletoCatalogo_(logoEnNavbar ? (logoEnNavbar.currentSrc || logoEnNavbar.src) : 'assets/logo-orencio.png');
        if (logo) {
            const anchoLogo = alturaLogo * (logo.width / logo.height);
            doc.addImage(logo.dataUrl, 'PNG', 40, 28, anchoLogo, alturaLogo);
        }
    } catch (e) { /* sin logo, no es crítico */ }

    doc.setFontSize(16);
    doc.setTextColor(30);
    doc.text('Folleto de productos', 40, 85);
    doc.setFontSize(9.5);
    doc.setTextColor(100);
    doc.text('Precios profesionales (al por mayor) · Generado el ' + new Date().toLocaleDateString('es-ES'), 40, 102);
    doc.text(EMPRESA_FOLLETO_CATALOGO_.nombre, anchoPagina - 40, 85, { align: 'right' });

    // Bloque "Cliente" — a petición explícita de Eloy: deja constancia
    // de que estos precios y condiciones son los establecidos para
    // ESTE cliente, no un folleto genérico, junto con su dirección.
    let y = 122;
    doc.setDrawColor(220, 220, 220);
    doc.line(40, y, anchoPagina - 40, y);
    y += 16;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(60);
    doc.text('Cliente:', 40, y);
    doc.setFont('helvetica', 'normal');
    doc.text(infoCliente.nombre || '—', 85, y, { maxWidth: 220 });
    if (infoCliente.direccion) {
        doc.setFont('helvetica', 'bold');
        doc.text('Dirección:', 320, y);
        doc.setFont('helvetica', 'normal');
        doc.text(infoCliente.direccion, 375, y, { maxWidth: anchoPagina - 415 });
    }
    y += 10;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(140, 100, 20);
    doc.text('Los precios y condiciones de este folleto son los establecidos específicamente para este cliente.', 40, y + 12);
    doc.setFont('helvetica', 'normal');
    y += 20;

    const filasTabla = filas.map(function (f) {
        let nombreCelda = f.nombre;
        if (f.etiqueta || f.promoTexto) {
            const prefijos = [];
            if (f.etiqueta) prefijos.push(f.etiqueta);
            if (f.promoTexto) prefijos.push(f.promoTexto.toString().toUpperCase());
            nombreCelda = '[' + prefijos.join(' · ') + '] ' + nombreCelda;
        }
        if (f.fechaPromo) nombreCelda += '\nVálido hasta el ' + f.fechaPromo;
        return [
            nombreCelda,
            f.ref,
            f.familia || '—',
            f.precioSin != null ? formatoEurosFolletoCatalogo_(f.precioSin) : '—',
            f.precioCon != null ? formatoEurosFolletoCatalogo_(f.precioCon) : 'Consultar',
        ];
    });

    doc.autoTable({
        startY: y + 14,
        margin: { bottom: 50 },
        head: [['Producto', 'Referencia', 'Familia', 'P. unit. sin IVA', 'P. unit. con IVA']],
        body: filasTabla,
        styles: { fontSize: 8, cellPadding: 5 },
        headStyles: { fillColor: [211, 47, 47], textColor: 255 },
        columnStyles: {
            2: { cellWidth: 70, overflow: 'ellipsize' },
            3: { cellWidth: 75 },
            4: { cellWidth: 75 },
        },
        didDrawPage: dibujarPie_,
    });

    let yFinal = doc.lastAutoTable.finalY + 20;
    if (yFinal > alturaPagina - 90) { doc.addPage(); dibujarPie_({ pageNumber: doc.internal.getNumberOfPages() }); yFinal = 50; }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(60);
    doc.text('Total de productos: ' + filasTabla.length, 40, yFinal);

    const dibujarAviso_ = function (texto) {
        yFinal += 22;
        if (yFinal > alturaPagina - 70) { doc.addPage(); dibujarPie_({ pageNumber: doc.internal.getNumberOfPages() }); yFinal = 50; }
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8.5);
        doc.setTextColor(140, 100, 20);
        const lineas = doc.splitTextToSize(texto, anchoPagina - 80);
        lineas.forEach(function (linea) {
            if (yFinal > alturaPagina - 50) { doc.addPage(); dibujarPie_({ pageNumber: doc.internal.getNumberOfPages() }); yFinal = 50; }
            doc.text(linea, 40, yFinal);
            yFinal += 11;
        });
        doc.setFont('helvetica', 'normal');
    };
    dibujarAviso_('Los precios indicados pueden variar respecto a los de este documento en el momento de la compra.');

    // El pie no se dibuja solo en didDrawPage de autoTable si al final
    // se añaden más líneas tras la tabla sin pasar por otra página —
    // se redibuja aquí por si acaso, para la página actual.
    dibujarPie_({ pageNumber: doc.internal.getNumberOfPages() });

    return doc;
};
