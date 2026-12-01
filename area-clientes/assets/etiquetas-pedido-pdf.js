// Genera el PDF de etiquetas de bulto de un pedido (para marcar cada
// caja/paquete y ayudar al reparto) — usado desde la acción "Imprimir
// etiquetas" en área-clientes/gestion/pedidos.html. Necesita jsPDF
// cargado antes que este script.
//
// "pedido" es uno de los objetos ya preparados en pedidos.html (con
// clienteNombre/clienteEmpresa/clienteDireccion/albaran/bultos ya
// calculados), no la fila cruda de Supabase.
//
// "opciones" (a petición de Eloy, 1/12/2026 — sustituye al antiguo
// ancho/alto en mm, que con un tamaño de página "individual" hecho a
// medida desbordaba el texto por el borde en algunos jsPDF):
//  - tamanoPapel: 'a4' | 'a5' | 'a6' | 'a7' — tamaño DE LA HOJA. jsPDF
//    conoce estos formatos de nombre, así que combinados con
//    "orientation" nunca dan el problema de desbordamiento que daba
//    el formato [ancho, alto] a medida.
//  - orientacion: 'vertical' | 'horizontal'.
//  - disposicion: 'agrupadas' (varias etiquetas de tamaño fijo
//    ETIQUETA_AGRUPADA_*, tantas como quepan por hoja — igual que el
//    antiguo formato "a4") | 'individual' (una sola etiqueta grande
//    por página, ocupando casi toda la hoja).
//  - destacarNombreDireccion / tamanoDestacado: igual que antes, pero
//    con tres niveles de tamaño en vez de uno solo.

const TAMANOS_PAPEL_VALIDOS_ = ['a4', 'a5', 'a6', 'a7'];
const MARGEN_HOJA_ETIQUETAS_ = 8;
const SEPARACION_ETIQUETAS_ = 3;
// Tamaño fijo de cada etiqueta cuando van "agrupadas en la misma
// hoja" — mismo tamaño de etiqueta de envío estándar que se usaba
// antes por defecto (90×50 mm), tantas como quepan en la hoja elegida.
const ETIQUETA_AGRUPADA_ANCHO_MM_ = 90;
const ETIQUETA_AGRUPADA_ALTO_MM_ = 50;

// Tres niveles de "Destacar nombre y dirección" — candidatos de mayor
// a menor tamaño de letra (pt); elegirTamanoQueQuepa_ se queda con el
// mayor que quepa de verdad en el hueco disponible de cada etiqueta.
const CANDIDATOS_DESTACADO_ = {
    grande: { nombre: [15, 13, 11, 9], direccion: [11, 10, 9, 8, 7.5] },
    muy_grande: { nombre: [20, 17, 15, 13, 11, 9], direccion: [14, 12, 10, 9, 8, 7.5] },
    extra_grande: { nombre: [28, 24, 20, 17, 15, 13, 11, 9], direccion: [18, 15, 13, 11, 10, 9, 8, 7.5] },
};

window.generarEtiquetasPedidoPdf_ = async function (pedido, numEtiquetas, opciones) {
    opciones = opciones || {};
    const tamanoPapel = TAMANOS_PAPEL_VALIDOS_.includes(opciones.tamanoPapel) ? opciones.tamanoPapel : 'a4';
    const horizontal = opciones.orientacion === 'horizontal';
    const unaPorPagina = opciones.disposicion === 'individual';
    const destacarNombreDireccion = !!opciones.destacarNombreDireccion;
    const nivelDestacado = CANDIDATOS_DESTACADO_[opciones.tamanoDestacado] ? opciones.tamanoDestacado : 'grande';

    const { jsPDF } = window.jspdf;
    const logo = await obtenerLogoEtiqueta_();
    const orientacionJsPdf = horizontal ? 'landscape' : 'portrait';
    const doc = new jsPDF({ unit: 'mm', format: tamanoPapel, orientation: orientacionJsPdf });
    const anchoHoja = doc.internal.pageSize.getWidth();
    const altoHoja = doc.internal.pageSize.getHeight();

    if (unaPorPagina) {
        const anchoEtiqueta = anchoHoja - MARGEN_HOJA_ETIQUETAS_ * 2;
        const altoEtiqueta = altoHoja - MARGEN_HOJA_ETIQUETAS_ * 2;
        for (let i = 0; i < numEtiquetas; i++) {
            if (i > 0) doc.addPage(tamanoPapel, orientacionJsPdf);
            dibujarEtiquetaPedido_(
                doc, pedido, logo, MARGEN_HOJA_ETIQUETAS_, MARGEN_HOJA_ETIQUETAS_, anchoEtiqueta, altoEtiqueta,
                i + 1, numEtiquetas, destacarNombreDireccion, nivelDestacado
            );
        }
        return doc;
    }

    const columnas = Math.max(1, Math.floor((anchoHoja - MARGEN_HOJA_ETIQUETAS_ * 2 + SEPARACION_ETIQUETAS_) / (ETIQUETA_AGRUPADA_ANCHO_MM_ + SEPARACION_ETIQUETAS_)));
    const filas = Math.max(1, Math.floor((altoHoja - MARGEN_HOJA_ETIQUETAS_ * 2 + SEPARACION_ETIQUETAS_) / (ETIQUETA_AGRUPADA_ALTO_MM_ + SEPARACION_ETIQUETAS_)));
    const porHoja = columnas * filas;

    for (let i = 0; i < numEtiquetas; i++) {
        const posEnHoja = i % porHoja;
        if (i > 0 && posEnHoja === 0) doc.addPage(tamanoPapel, orientacionJsPdf);
        const col = posEnHoja % columnas;
        const fila = Math.floor(posEnHoja / columnas);
        const x = MARGEN_HOJA_ETIQUETAS_ + col * (ETIQUETA_AGRUPADA_ANCHO_MM_ + SEPARACION_ETIQUETAS_);
        const y = MARGEN_HOJA_ETIQUETAS_ + fila * (ETIQUETA_AGRUPADA_ALTO_MM_ + SEPARACION_ETIQUETAS_);
        dibujarEtiquetaPedido_(
            doc, pedido, logo, x, y, ETIQUETA_AGRUPADA_ANCHO_MM_, ETIQUETA_AGRUPADA_ALTO_MM_,
            i + 1, numEtiquetas, destacarNombreDireccion, nivelDestacado
        );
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

// Prueba cada tamaño de letra de mayor a menor y se queda con el
// primero que quepa en "alturaMaxima" (en mm, aprox. fontSize*0.42 por
// línea) — si ninguno cabe, usa el más pequeño de la lista igualmente
// (nunca deja de imprimir el texto). Evita que "Destacar nombre y
// dirección" desborde etiquetas pequeñas o nombres largos que
// envuelven a varias líneas.
function elegirTamanoQueQuepa_(doc, texto, anchoUtil, candidatos, alturaMaxima) {
    let elegido = null;
    for (let i = 0; i < candidatos.length; i++) {
        doc.setFontSize(candidatos[i]);
        const lineas = doc.splitTextToSize(texto, anchoUtil);
        const altura = lineas.length * (candidatos[i] * 0.42);
        elegido = { fontSize: candidatos[i], lineas: lineas, altura: altura };
        if (altura <= alturaMaxima) break;
    }
    return elegido;
}

// Dibuja una sola etiqueta compacta en la posición (x, y) — genérica
// para cualquier tamaño de caja: solo lo imprescindible para el
// reparto (pedido, albarán, cliente, dirección, y al pie, en la misma
// línea, "Bulto X de N" a la izquierda y la fecha prevista de envío
// (si está informada) a la derecha). "destacarNombreDireccion" (a
// petición de Eloy, 30/11/2026) agranda el nombre del cliente y la
// dirección, que es lo que más debe reconocerse de un vistazo durante
// la carga/reparto; "nivelDestacado" decide cuánto.
function dibujarEtiquetaPedido_(doc, pedido, logo, x, y, ancho, alto, indice, total, destacarNombreDireccion, nivelDestacado) {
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

    // "Bulto X de N" (y "Env. previsto" en la misma línea, a la
    // derecha) se ancla al borde inferior; lo que queda entre el
    // cursor actual y ese pie es el hueco real disponible para
    // nombre + dirección.
    const fuenteBulto = Math.min(13, alto * 0.22);
    const yBulto = y + alto - margenInterior;
    const alturaDisponible = Math.max(6, (yBulto - (fuenteBulto * 0.42 + 1.5)) - cursorY);
    const candidatos = CANDIDATOS_DESTACADO_[nivelDestacado] || CANDIDATOS_DESTACADO_.grande;

    // doc.text(y) es la línea BASE del texto, no el borde superior del
    // bloque: a tamaños de letra grandes el ascendente de la primera
    // línea sube bastante por encima de esa "y" — si se dibuja justo
    // en cursorY (pensado como borde superior), se monta con la línea
    // de arriba ("Albarán ..."). Se reserva ese hueco explícitamente
    // antes de cada bloque, proporcional al tamaño elegido.
    const textoNombre = pedido.clienteNombre + (pedido.clienteEmpresa ? ' — ' + pedido.clienteEmpresa : '');
    const nombre = elegirTamanoQueQuepa_(
        doc, textoNombre, anchoUtil,
        destacarNombreDireccion ? candidatos.nombre : [9],
        alturaDisponible * (pedido.clienteDireccion ? 0.62 : 1)
    );
    const alturaLineaNombre = nombre.fontSize * 0.42;
    doc.setFont('helvetica', destacarNombreDireccion ? 'bold' : 'normal');
    doc.setFontSize(nombre.fontSize);
    doc.text(nombre.lineas, x + margenInterior, cursorY + alturaLineaNombre * 0.75);
    cursorY += nombre.altura + alturaLineaNombre * 0.25 + 1.5;

    if (pedido.clienteDireccion) {
        const direccion = elegirTamanoQueQuepa_(
            doc, pedido.clienteDireccion, anchoUtil,
            destacarNombreDireccion ? candidatos.direccion : [7.5],
            Math.max(3.5, alturaDisponible - (nombre.altura + 1.5))
        );
        const alturaLineaDireccion = direccion.fontSize * 0.42;
        doc.setFont('helvetica', destacarNombreDireccion ? 'bold' : 'normal');
        doc.setFontSize(direccion.fontSize);
        doc.text(direccion.lineas, x + margenInterior, cursorY + alturaLineaDireccion * 0.75);
    }

    const textoBulto = 'Bulto ' + indice + ' de ' + total;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(fuenteBulto);
    const anchoBulto = doc.getTextWidth(textoBulto);

    let textoEnvio = null, anchoEnvio = 0;
    if (pedido.fecha_estimada_entrega) {
        textoEnvio = 'Env. previsto: ' + formatearFechaEtiqueta_(pedido.fecha_estimada_entrega);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        anchoEnvio = doc.getTextWidth(textoEnvio);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(fuenteBulto);
    doc.text(textoBulto, x + margenInterior, yBulto);

    if (textoEnvio) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        // En etiquetas muy estrechas, "Bulto X de N" y "Env. previsto"
        // no caben uno junto al otro — si no caben, "Env. previsto" se
        // apila encima en vez de solaparse.
        const caben = anchoBulto + anchoEnvio + 4 <= anchoUtil;
        const yEnvio = caben ? yBulto : yBulto - fuenteBulto * 0.42 - 1;
        doc.text(textoEnvio, x + ancho - margenInterior, yEnvio, { align: 'right' });
    }
}
