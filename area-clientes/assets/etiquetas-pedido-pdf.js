// Genera el PDF de etiquetas de bulto de un pedido (para marcar cada
// caja/paquete y ayudar al reparto) — usado desde la acción "Imprimir
// etiquetas" en área-clientes/gestion/pedidos.html. Necesita jsPDF
// cargado antes que este script.
//
// "pedido" es uno de los objetos ya preparados en pedidos.html (con
// clienteNombre/clienteEmpresa/clienteDireccion/albaran/bultos ya
// calculados), no la fila cruda de Supabase.
//
// Dos formatos, pensados para no atarse a un único tamaño de caja ni
// a una única impresora:
//  - "a4": varias etiquetas pequeñas por hoja DIN A4 (para imprimir en
//    cualquier impresora normal y recortar).
//  - "individual": una etiqueta por página, del tamaño exacto pedido
//    (pensado para una futura impresora de etiquetas dedicada).
// En ambos casos el tamaño de cada etiqueta (ancho/alto en mm) lo
// decide quien imprime, vía "opciones".

window.generarEtiquetasPedidoPdf_ = async function (pedido, numEtiquetas, opciones) {
    opciones = opciones || {};
    const formato = opciones.formato === 'individual' ? 'individual' : 'a4';
    const anchoMm = Number(opciones.anchoMm) || 90;
    const altoMm = Number(opciones.altoMm) || 50;
    const destacarNombreDireccion = !!opciones.destacarNombreDireccion;

    const { jsPDF } = window.jspdf;
    const logo = await obtenerLogoEtiqueta_();
    let doc;

    if (formato === 'individual') {
        doc = new jsPDF({ unit: 'mm', format: [anchoMm, altoMm] });
        for (let i = 0; i < numEtiquetas; i++) {
            if (i > 0) doc.addPage([anchoMm, altoMm]);
            dibujarEtiquetaPedido_(doc, pedido, logo, 0, 0, anchoMm, altoMm, i + 1, numEtiquetas, destacarNombreDireccion);
        }
        return doc;
    }

    doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const margenHoja = 8;
    const separacion = 3;
    const anchoHoja = doc.internal.pageSize.getWidth();
    const altoHoja = doc.internal.pageSize.getHeight();
    const columnas = Math.max(1, Math.floor((anchoHoja - margenHoja * 2 + separacion) / (anchoMm + separacion)));
    const filas = Math.max(1, Math.floor((altoHoja - margenHoja * 2 + separacion) / (altoMm + separacion)));
    const porHoja = columnas * filas;

    for (let i = 0; i < numEtiquetas; i++) {
        const posEnHoja = i % porHoja;
        if (i > 0 && posEnHoja === 0) doc.addPage();
        const col = posEnHoja % columnas;
        const fila = Math.floor(posEnHoja / columnas);
        const x = margenHoja + col * (anchoMm + separacion);
        const y = margenHoja + fila * (altoMm + separacion);
        dibujarEtiquetaPedido_(doc, pedido, logo, x, y, anchoMm, altoMm, i + 1, numEtiquetas, destacarNombreDireccion);
    }
    return doc;
};

// "YYYY-MM-DD" (sin hora) -> "DD/MM/AAAA" en local, igual que el resto
// del área de clientes — nunca toISOString/Date directo sin mediodía,
// que correría el día en husos horarios negativos.
function formatearFechaEtiqueta_(valorFecha) {
    const f = new Date(valorFecha + 'T12:00:00');
    return String(f.getDate()).padStart(2, '0') + '/' + String(f.getMonth() + 1).padStart(2, '0') + '/' + f.getFullYear();
}

// Carga una sola vez el logo de la barra de navegación (mismo origen
// que la página, nunca choca con CORS) — si falla, las etiquetas se
// generan igual, solo sin logo.
async function obtenerLogoEtiqueta_() {
    try {
        return await new Promise(function (resolve, reject) {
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
    } catch (e) {
        return null;
    }
}

// Dibuja una sola etiqueta compacta en la posición (x, y) — genérica
// para cualquier tamaño de caja: solo lo imprescindible para el
// reparto (pedido, albarán, cliente, dirección, fecha prevista de
// envío si está informada, y qué bulto es). "destacarNombreDireccion"
// (a petición de Eloy, 30/11/2026) agranda el nombre del cliente y la
// dirección, que es lo que más debe reconocerse de un vistazo durante
// la carga/reparto.
function dibujarEtiquetaPedido_(doc, pedido, logo, x, y, ancho, alto, indice, total, destacarNombreDireccion) {
    doc.setDrawColor(190, 190, 190);
    doc.rect(x, y, ancho, alto);

    const margenInterior = 3;
    const anchoUtil = ancho - margenInterior * 2;
    let cursorY = y + margenInterior;

    let anchoLogo = 0;
    const alturaLogo = Math.min(7, alto * 0.14);
    if (logo) {
        anchoLogo = alturaLogo * (logo.anchoNatural / logo.altoNatural);
        doc.addImage(logo.dataUrl, 'PNG', x + margenInterior, cursorY, anchoLogo, alturaLogo);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('Orencio Matas y Hnos, S.L.', x + margenInterior + (anchoLogo ? anchoLogo + 2 : 0), cursorY + alturaLogo / 2 + 1.5);
    cursorY += Math.max(alturaLogo, 6) + 2;

    doc.setDrawColor(0, 0, 0);
    doc.line(x + margenInterior, cursorY, x + ancho - margenInterior, cursorY);
    cursorY += 4;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Pedido ' + pedido.id.slice(0, 8), x + margenInterior, cursorY);
    cursorY += 4.5;
    if (pedido.albaran) {
        doc.text('Albarán ' + pedido.albaran, x + margenInterior, cursorY);
        cursorY += 4.5;
    }
    cursorY += 1;

    const fuenteNombre = destacarNombreDireccion ? 15 : 9;
    const fuenteDireccion = destacarNombreDireccion ? 11 : 7.5;

    doc.setFont('helvetica', destacarNombreDireccion ? 'bold' : 'normal');
    doc.setFontSize(fuenteNombre);
    const nombreCliente = doc.splitTextToSize(
        pedido.clienteNombre + (pedido.clienteEmpresa ? ' — ' + pedido.clienteEmpresa : ''),
        anchoUtil
    );
    doc.text(nombreCliente, x + margenInterior, cursorY);
    cursorY += nombreCliente.length * (fuenteNombre * 0.42) + 1.5;

    if (pedido.clienteDireccion) {
        doc.setFont('helvetica', destacarNombreDireccion ? 'bold' : 'normal');
        doc.setFontSize(fuenteDireccion);
        const direccionLineas = doc.splitTextToSize(pedido.clienteDireccion, anchoUtil);
        doc.text(direccionLineas, x + margenInterior, cursorY);
        cursorY += direccionLineas.length * (fuenteDireccion * 0.42) + 1.5;
    }

    // "Bulto X de N" bien grande, pegado abajo, para identificar cada
    // caja de un vistazo durante la carga/reparto. Se ancla desde el
    // borde inferior (no desde el cursor que viene bajando con el
    // nombre/dirección) para que nunca se monte con "Env. previsto",
    // que va justo encima suyo, también anclada desde abajo.
    const fuenteBulto = Math.min(13, alto * 0.22);
    const yBulto = y + alto - margenInterior;

    if (pedido.fecha_estimada_entrega) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.text('Env. previsto: ' + formatearFechaEtiqueta_(pedido.fecha_estimada_entrega), x + margenInterior, yBulto - fuenteBulto * 0.42 - 1.5);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(fuenteBulto);
    doc.text('Bulto ' + indice + ' de ' + total, x + margenInterior, yBulto);
}
