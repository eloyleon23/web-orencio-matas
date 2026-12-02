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
//   filas: [{ nombre, ref, familia, precioSin, precioCon, etiqueta, promoTexto, fechaPromo, imagenUrl }],
//   cliente: { nombre, direccion },
//   incluirPrecios: bool (default true) — a petición de Eloy, poder
//     generar un folleto "solo catálogo" sin mostrar precios.
//   agruparPorFamilia: bool (default false) — agrupa las filas bajo
//     un encabezado por familia en vez de listarlas sin más.
// }

const EMPRESA_FOLLETO_CATALOGO_ = {
    nombre: 'Orencio Matas y Hnos, S.L.',
    direccion: 'Av. Alfred Nobel, 2 · 13005 Ciudad Real',
    horario: 'Lunes a Viernes: 9:00–14:00 y 16:30–19:30 · Sábados: 9:00–14:00 · Domingos: cerrado',
};

// El logo de la barra de navegación (logo-orencio.png, icono+texto) es
// un archivo pequeño (202×86 px) que se ve nítido en pantalla a ese
// tamaño, pero pixelado en el PDF — a petición explícita de Eloy, se
// usa en su lugar solo el icono (logo-icono.png, 458×545 px, mucha
// más resolución) y el nombre de la empresa se escribe aparte como
// texto vectorial (ya se hacía en varios sitios del folleto), que
// siempre sale nítido sea cual sea el zoom.
const LOGO_ICONO_FOLLETO_CATALOGO_ = 'assets/logo-icono.png';

// Color del precio en el folleto con imágenes — azul por defecto (a
// petición explícita de Eloy); el rojo de marca (colorAccent, el
// mismo de la franja/etiqueta de oferta) solo se usa cuando ese
// producto tiene de verdad una oferta o descuento vigente.
const COLOR_PRECIO_POR_DEFECTO_FOLLETO_CATALOGO_ = [25, 118, 210];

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
    const incluirPrecios = !(opciones && opciones.incluirPrecios === false);
    const agruparPorFamilia = !!(opciones && opciones.agruparPorFamilia);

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
        const logo = await cargarImagenComoDataUrlFolletoCatalogo_(LOGO_ICONO_FOLLETO_CATALOGO_);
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

    // Sin columna de Familia cuando se agrupa por familia (ya queda
    // dicho en el encabezado de cada grupo) — y sin las dos columnas
    // de precio cuando "incluirPrecios" está desactivado.
    const mostrarColumnaFamilia = !agruparPorFamilia;
    const cabecera = ['Producto', 'Referencia'];
    if (mostrarColumnaFamilia) cabecera.push('Familia');
    if (incluirPrecios) cabecera.push('P. unit. sin IVA', 'P. unit. con IVA');

    function filaDeTabla_(f) {
        let nombreCelda = f.nombre;
        if (f.etiqueta || f.promoTexto) {
            const prefijos = [];
            if (f.etiqueta) prefijos.push(f.etiqueta);
            if (f.promoTexto) prefijos.push(f.promoTexto.toString().toUpperCase());
            nombreCelda = '[' + prefijos.join(' · ') + '] ' + nombreCelda;
        }
        if (f.fechaPromo) nombreCelda += '\nVálido hasta el ' + f.fechaPromo;
        const fila = [nombreCelda, f.ref];
        if (mostrarColumnaFamilia) fila.push(f.familia || '—');
        if (incluirPrecios) fila.push(
            f.precioSin != null ? formatoEurosFolletoCatalogo_(f.precioSin) : '—',
            f.precioCon != null ? formatoEurosFolletoCatalogo_(f.precioCon) : 'Consultar'
        );
        return fila;
    }

    // Filas de encabezado de familia (colSpan a todo lo ancho) — se
    // marcan por índice para dárseles un estilo propio en didParseCell,
    // igual que ya hace el resto de folletos del sitio con sus filas
    // "especiales" (p.ej. "X ud. sin cargo" en la lista de la compra).
    const filasAgrupadorIndices_ = new Set();
    let filasTabla;
    if (agruparPorFamilia) {
        const porFamilia = {};
        filas.forEach(function (f) {
            const clave = f.familia || '—';
            (porFamilia[clave] = porFamilia[clave] || []).push(f);
        });
        filasTabla = [];
        Object.keys(porFamilia).sort(function (a, b) { return a.localeCompare(b, 'es'); }).forEach(function (familia) {
            filasAgrupadorIndices_.add(filasTabla.length);
            filasTabla.push([{ content: familia + ' (' + porFamilia[familia].length + ' producto(s))', colSpan: cabecera.length }]);
            porFamilia[familia].forEach(function (f) { filasTabla.push(filaDeTabla_(f)); });
        });
    } else {
        filasTabla = filas.map(filaDeTabla_);
    }

    const columnStyles = {};
    let indiceColumna = 2;
    if (mostrarColumnaFamilia) { columnStyles[indiceColumna] = { cellWidth: 70, overflow: 'ellipsize' }; indiceColumna++; }
    if (incluirPrecios) {
        columnStyles[indiceColumna] = { cellWidth: 75 }; indiceColumna++;
        columnStyles[indiceColumna] = { cellWidth: 75 }; indiceColumna++;
    }

    doc.autoTable({
        startY: y + 14,
        margin: { bottom: 50 },
        head: [cabecera],
        body: filasTabla,
        styles: { fontSize: 8, cellPadding: 5 },
        headStyles: { fillColor: [211, 47, 47], textColor: 255 },
        columnStyles: columnStyles,
        didParseCell: function (data) {
            if (data.section === 'body' && filasAgrupadorIndices_.has(data.row.index)) {
                data.cell.styles.fontStyle = 'bold';
                data.cell.styles.fillColor = [237, 240, 244];
                data.cell.styles.textColor = [40, 43, 50];
            }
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
    if (incluirPrecios) {
        dibujarAviso_('Los precios indicados pueden variar respecto a los de este documento en el momento de la compra.');
    }

    // El pie no se dibuja solo en didDrawPage de autoTable si al final
    // se añaden más líneas tras la tabla sin pasar por otra página —
    // se redibuja aquí por si acaso, para la página actual.
    dibujarPie_({ pageNumber: doc.internal.getNumberOfPages() });

    return doc;
};

// ── Folleto con imágenes (Fase 25, 2/12/2026) ───────────────────────
// Mismo dato de entrada que generarFolletoCatalogoPdf_, pero en vez de
// una tabla de texto dibuja una rejilla de tarjetas con foto — mismo
// planteamiento que el folleto de temporada/destacados de la web
// pública (construirDocumentoPdfListaCompraFolleto_ en index.html:
// 3 columnas x 3 filas por página, imágenes cargadas por tandas para
// no disparar un 429 de googleusercontent.com), adaptado y
// simplificado para el área de clientes (sin QR, sin perfil público/
// profesional — aquí SIEMPRE es precio de mayor).

function cargarImagenCatalogoFolleto_(url) {
    return new Promise(function (resolve) {
        if (!url) { resolve(null); return; }
        const img = new Image();
        img.crossOrigin = 'anonymous';
        let resuelto = false;
        const terminar = function (v) { if (!resuelto) { resuelto = true; resolve(v); } };
        const timer = setTimeout(function () { terminar(null); }, 9000);
        img.onload = function () {
            clearTimeout(timer);
            try {
                const canvas = document.createElement('canvas');
                canvas.width = img.naturalWidth || 300;
                canvas.height = img.naturalHeight || 300;
                canvas.getContext('2d').drawImage(img, 0, 0);
                terminar({ dataUrl: canvas.toDataURL('image/jpeg', 0.86), width: canvas.width, height: canvas.height });
            } catch (e) { terminar(null); } // canvas contaminado u otro fallo — la tarjeta cae al hueco "sin imagen"
        };
        img.onerror = function () { clearTimeout(timer); terminar(null); };
        img.src = url;
    });
}
async function cargarImagenCatalogoFolletoConReintento_(url) {
    if (!url) return null;
    const primero = await cargarImagenCatalogoFolleto_(url);
    if (primero) return primero;
    await new Promise(function (r) { setTimeout(r, 1200); });
    return cargarImagenCatalogoFolleto_(url);
}
// Tandas pequeñas y espaciadas — mismo motivo que en index.html/
// escaparate.html: pedir todas las fotos de golpe dispara un 429
// (Too Many Requests) de googleusercontent.com con más de un puñado
// de productos. onProgreso(completadas, total, msRestantesEstimados)
// se llama tras cada tanda con una estimación real a partir de la
// media de lo ya cargado.
async function cargarImagenesCatalogoFolletoEnTandas_(urls, onProgreso) {
    const TAMANO_TANDA = 2, ESPERA_MS = 550;
    const resultados = new Array(urls.length);
    const inicio = Date.now();
    for (let i = 0; i < urls.length; i += TAMANO_TANDA) {
        const tanda = urls.slice(i, i + TAMANO_TANDA);
        const parcial = await Promise.all(tanda.map(cargarImagenCatalogoFolletoConReintento_));
        parcial.forEach(function (r, j) { resultados[i + j] = r; });
        const completadas = Math.min(i + TAMANO_TANDA, urls.length);
        if (onProgreso) {
            const transcurridoMs = Date.now() - inicio;
            const msPorItem = transcurridoMs / completadas;
            const restantesMs = msPorItem * (urls.length - completadas);
            onProgreso(completadas, urls.length, restantesMs);
        }
        if (i + TAMANO_TANDA < urls.length) await new Promise(function (r) { setTimeout(r, ESPERA_MS); });
    }
    return resultados;
}

function dibujarTarjetaCatalogoImagenPdf_(doc, x, y, w, h, foto, f, colorAccent, incluirPrecios) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 228, 232);
    doc.setLineWidth(0.4);
    doc.roundedRect(x, y, w, h, 2.5, 2.5, 'FD');

    const pad = 3.2;
    const imgBoxH = h * (incluirPrecios ? 0.42 : 0.55);
    const imgBoxY = y + pad;
    if (foto) {
        const escala = Math.min((w - pad * 2) / foto.width, imgBoxH / foto.height);
        const dw = foto.width * escala, dh = foto.height * escala;
        doc.addImage(foto.dataUrl, 'JPEG', x + (w - dw) / 2, imgBoxY + (imgBoxH - dh) / 2, dw, dh);
    } else {
        doc.setFillColor(248, 249, 250);
        doc.rect(x + pad, imgBoxY, w - pad * 2, imgBoxH, 'F');
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7);
        doc.setTextColor(170, 173, 180);
        doc.text('Sin imagen', x + w / 2, imgBoxY + imgBoxH / 2, { align: 'center' });
    }

    if (f.etiqueta || f.promoTexto) {
        const txt = [f.etiqueta, f.promoTexto ? f.promoTexto.toString().toUpperCase() : null].filter(Boolean).join(' · ');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6);
        const tw = doc.getTextWidth(txt) + 5, th = 4.4;
        doc.setFillColor(colorAccent[0], colorAccent[1], colorAccent[2]);
        doc.roundedRect(x + pad, imgBoxY + 1.2, tw, th, 1.3, 1.3, 'F');
        doc.setTextColor(255, 255, 255);
        doc.text(txt, x + pad + tw / 2, imgBoxY + 1.2 + th / 2 + 0.8, { align: 'center' });
    }

    let ty = imgBoxY + imgBoxH + 5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(30, 33, 37);
    const nombreLineas = doc.splitTextToSize(f.nombre, w - pad * 2).slice(0, 2);
    doc.text(nombreLineas, x + pad, ty);
    ty += nombreLineas.length * 3.3 + 1.2;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.8);
    doc.setTextColor(140, 143, 150);
    let linea = 'Ref: ' + f.ref + (f.familia ? ' · ' + f.familia : '');
    const maxW = w - pad * 2;
    while (doc.getTextWidth(linea) > maxW && linea.length > 1) linea = linea.slice(0, -1);
    doc.text(linea, x + pad, ty);
    ty += 4.3;

    if (incluirPrecios) {
        if (f.precioCon == null) {
            doc.setFont('helvetica', 'italic');
            doc.setFontSize(7);
            doc.setTextColor(150, 153, 160);
            doc.text('Consultar precio', x + pad, ty);
        } else {
            // Azul por defecto — a petición explícita de Eloy, el rojo
            // (colorAccent, el mismo de la etiqueta de oferta) queda
            // reservado para cuando de verdad hay una oferta o
            // descuento vigente en ese producto.
            const colorPrecio = (f.etiqueta || f.promoTexto) ? colorAccent : COLOR_PRECIO_POR_DEFECTO_FOLLETO_CATALOGO_;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(12);
            doc.setTextColor(colorPrecio[0], colorPrecio[1], colorPrecio[2]);
            doc.text(formatoEurosFolletoCatalogo_(f.precioCon), x + pad, ty);
            ty += 5;
            if (f.precioSin != null) {
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(6);
                doc.setTextColor(140, 143, 150);
                doc.text(formatoEurosFolletoCatalogo_(f.precioSin) + ' sin IVA', x + pad, ty);
            }
        }
    }
    if (f.fechaPromo) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(5.5);
        doc.setTextColor(150, 153, 160);
        doc.text('Válido hasta ' + f.fechaPromo, x + pad, y + h - 2.2);
    }
}

window.generarFolletoCatalogoImagenesPdf_ = async function (opciones) {
    await cargarLibreriasFolletoCatalogo_();
    if (typeof window.jspdf === 'undefined') return null;
    let filas = (opciones && opciones.filas) || [];
    if (!filas.length) return null;
    const infoCliente = (opciones && opciones.cliente) || {};
    const incluirPrecios = !(opciones && opciones.incluirPrecios === false);
    const agruparPorFamilia = !!(opciones && opciones.agruparPorFamilia);
    const onProgreso = opciones && opciones.onProgreso;

    if (agruparPorFamilia) {
        filas = filas.slice().sort(function (a, b) {
            return (a.familia || '—').localeCompare(b.familia || '—', 'es') || a.nombre.localeCompare(b.nombre, 'es');
        });
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    const pageW = 210, margin = 14;
    const colorAccent = [211, 47, 47];
    // Hueco de cabecera algo mayor que el folleto de listado: aquí
    // también se repite el nombre/dirección del cliente en cada
    // página (y la familia actual, si se agrupa).
    const headerBottomY = agruparPorFamilia ? 37 : 32;
    const footerTopY = 264;
    const contentRight = pageW - margin;
    const contentWidth = contentRight - margin;

    const logo = await cargarImagenComoDataUrlFolletoCatalogo_(LOGO_ICONO_FOLLETO_CATALOGO_);

    function truncarAUnaLinea_(texto, maxW) {
        let linea = texto;
        while (doc.getTextWidth(linea) > maxW && linea.length > 1) linea = linea.slice(0, -1);
        return linea;
    }

    function dibujarCabecera_(familiaActual) {
        doc.setFillColor(colorAccent[0], colorAccent[1], colorAccent[2]);
        doc.rect(0, 0, pageW, 3, 'F');
        if (logo) {
            const logoH = 11, logoW = logoH * (logo.width / logo.height);
            doc.addImage(logo.dataUrl, 'PNG', margin, 8, logoW, logoH);
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(30, 33, 37);
        doc.text('FOLLETO DE PRODUCTOS', contentRight, 12, { align: 'right' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(120, 123, 130);
        doc.text('Precios profesionales (al por mayor) · Generado el ' + new Date().toLocaleDateString('es-ES'), contentRight, 17, { align: 'right' });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(90, 93, 100);
        const textoCliente = truncarAUnaLinea_('Cliente: ' + (infoCliente.nombre || '—') + (infoCliente.direccion ? ' — ' + infoCliente.direccion : ''), contentWidth);
        doc.text(textoCliente, margin, 24);
        if (familiaActual) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            doc.setTextColor(colorAccent[0], colorAccent[1], colorAccent[2]);
            doc.text(truncarAUnaLinea_('Familia: ' + familiaActual, contentWidth), margin, 29.5);
        }
        doc.setDrawColor(226, 228, 232);
        doc.setLineWidth(0.3);
        doc.line(margin, headerBottomY - 4, contentRight, headerBottomY - 4);
    }

    function dibujarPie_(numPagina, totalPaginas) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(6);
        doc.setTextColor(160, 163, 170);
        const lineas = doc.splitTextToSize(TEXTOS_DISCLAIMER_FOLLETO_CATALOGO_.join('  ·  '), contentWidth);
        lineas.forEach(function (linea, i) { doc.text(linea, (margin + contentRight) / 2, footerTopY - 10 + i * 2.6, { align: 'center' }); });
        doc.setDrawColor(226, 228, 232);
        doc.setLineWidth(0.3);
        doc.line(margin, footerTopY, contentRight, footerTopY);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(30, 33, 37);
        doc.text(EMPRESA_FOLLETO_CATALOGO_.nombre, margin, footerTopY + 6);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.6);
        doc.setTextColor(110, 113, 120);
        doc.text(EMPRESA_FOLLETO_CATALOGO_.direccion, margin, footerTopY + 10.5);
        doc.text(EMPRESA_FOLLETO_CATALOGO_.horario, margin, footerTopY + 14.5);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.6);
        doc.setTextColor(150, 153, 160);
        doc.text('Página ' + numPagina + ' de ' + totalPaginas, contentRight, footerTopY + 14.5, { align: 'right' });
    }

    const urls = filas.map(function (f) { return f.imagenUrl || null; });
    const fotos = await cargarImagenesCatalogoFolletoEnTandas_(urls, onProgreso);

    const numCols = 3, numFilas = 3;
    const colGap = 6, rowGap = 6;
    const colW = (contentWidth - colGap * (numCols - 1)) / numCols;
    const cardH = (footerTopY - headerBottomY - 6 - rowGap * (numFilas - 1)) / numFilas;
    const porPagina = numCols * numFilas;

    let familiaPagina = null;
    let indiceEnPagina = 0;
    filas.forEach(function (f, i) {
        const familiaDeEste = agruparPorFamilia ? (f.familia || '—') : null;
        const familiaCambia = agruparPorFamilia && familiaDeEste !== familiaPagina;
        const necesitaPagina = i === 0 || indiceEnPagina >= porPagina || familiaCambia;
        if (necesitaPagina) {
            if (i > 0) doc.addPage();
            familiaPagina = familiaDeEste;
            dibujarCabecera_(familiaPagina);
            indiceEnPagina = 0;
        }
        const fila = Math.floor(indiceEnPagina / numCols);
        const col = indiceEnPagina % numCols;
        const x = margin + col * (colW + colGap);
        const y = headerBottomY + 2 + fila * (cardH + rowGap);
        dibujarTarjetaCatalogoImagenPdf_(doc, x, y, colW, cardH, fotos[i], f, colorAccent, incluirPrecios);
        indiceEnPagina++;
    });

    const totalPaginas = doc.internal.getNumberOfPages();
    for (let pag = 1; pag <= totalPaginas; pag++) {
        doc.setPage(pag);
        dibujarPie_(pag, totalPaginas);
    }
    return doc;
};
