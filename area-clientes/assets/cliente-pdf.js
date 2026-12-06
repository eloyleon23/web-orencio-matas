// Genera el PDF del resumen de un cliente — usado desde
// area-clientes/gestion/clientes.html ("Ver resumen"). Necesita jsPDF
// cargado antes que este script (ver el <script> de jspdf en la
// página). Mismo patrón que assets/pedido-pdf.js.
//
// "resumen" es el objeto ya preparado por abrirModalResumenCliente_ en
// clientes.html: { cliente, config, descFamilia, descArticulo,
// numPedidos, ultimoPedidoFecha, volumenVentas }.

window.generarResumenClientePdf_ = async function (resumen) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const margen = 40;
    let y = margen;
    const anchoUtil = doc.internal.pageSize.getWidth() - margen * 2;

    function formatearEuros_(n) { return Number(n || 0).toFixed(2).replace('.', ',') + ' €'; }
    function formatearFecha_(valor) {
        if (!valor) return '—';
        const f = new Date(valor);
        return f.toLocaleDateString('es-ES') + ' ' + f.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    }
    function saltoDePaginaSiHaceFalta_(alturaNecesaria) {
        if (y + alturaNecesaria > doc.internal.pageSize.getHeight() - margen) {
            doc.addPage();
            y = margen;
        }
    }
    function tituloSeccion_(texto) {
        saltoDePaginaSiHaceFalta_(34);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.text(texto, margen, y);
        y += 8;
        doc.setDrawColor(220, 220, 220);
        doc.line(margen, y, margen + anchoUtil, y);
        y += 18;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
    }
    function filaDatos_(filas) {
        filas.forEach(function (fila) {
            saltoDePaginaSiHaceFalta_(18);
            doc.setFont('helvetica', 'bold');
            doc.text(fila[0] + ':', margen, y);
            doc.setFont('helvetica', 'normal');
            doc.text(String(fila[1]), margen + 150, y);
            y += 16;
        });
    }

    const c = resumen.cliente;
    const config = resumen.config || {};

    // Logo del propio sitio — mismo mecanismo que pedido-pdf.js.
    const alturaLogo = 32;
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
            img.src = logoEnNavbar ? logoEnNavbar.currentSrc || logoEnNavbar.src : 'assets/logo-orencio.png';
        });
        anchoLogo = alturaLogo * (anchoNatural / altoNatural);
        doc.addImage(dataUrl, 'PNG', margen, y, anchoLogo, alturaLogo);
    } catch (e) { /* sin logo, no pasa nada */ }

    const inicioTextoCabecera = margen + (anchoLogo ? anchoLogo + 14 : 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('Orencio Matas y Hnos, S.L.', inicioTextoCabecera, y + 14);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text('Resumen de cliente', inicioTextoCabecera, y + 30);
    y += Math.max(alturaLogo, 40) + 16;

    tituloSeccion_('Datos principales');
    filaDatos_([
        ['Nombre', c.nombre],
        ['Empresa', c.empresa || '—'],
        ['Email', c.email || '—'],
        ['Teléfono', c.telefono || '—'],
        ['Dirección', c.direccion || '—'],
        ['CRM/Sage', c.crm || '—'],
        ['Comercial asignado', c.comercialNombre || '—'],
        ['Estado', c.activo ? 'Activo' : 'Desactivado'],
        ['Último acceso', c.ultimoAccesoTexto],
    ]);
    y += 6;

    tituloSeccion_('Validación y pedidos online');
    filaDatos_([
        ['Cliente validado', config.validado ? 'Sí' : 'No'],
        ['Fecha de validación', config.validado && config.validado_en ? formatearFecha_(config.validado_en) : '—'],
        ['Puede hacer pedidos online', config.permite_pedidos_online ? 'Habilitado' : 'Deshabilitado'],
    ]);
    y += 6;

    tituloSeccion_('Configuración comercial');
    filaDatos_([
        ['Descuento general', (config.descuento_pct || 0) + ' %'],
        ['Pedido mínimo', config.pedido_minimo_importe !== null && config.pedido_minimo_importe !== undefined ? formatearEuros_(config.pedido_minimo_importe) : 'Sin mínimo'],
        ['Portes', config.portes_incluidos === false ? 'Facturados aparte' : 'Incluidos en el pedido'],
        ['Transporte', config.transporte_tipo === 'agencia' ? 'Agencia de transporte' : 'Transporte propio'],
        ['Transporte gratis desde', config.transporte_minimo_gratis !== null && config.transporte_minimo_gratis !== undefined ? formatearEuros_(config.transporte_minimo_gratis) : 'No aplica'],
        ['Gastos de envío', config.gastos_envio !== null && config.gastos_envio !== undefined ? formatearEuros_(config.gastos_envio) : '—'],
        ['Ve precios en el catálogo', config.ver_precios === false ? 'No' : 'Sí'],
        ['Puede enviar pedidos online', config.permite_pedidos_online === false ? 'No' : 'Sí'],
    ]);

    if ((resumen.descFamilia || []).length) {
        y += 6;
        saltoDePaginaSiHaceFalta_(16);
        doc.setFont('helvetica', 'bold');
        doc.text('Descuentos por familia:', margen, y);
        y += 14;
        doc.setFont('helvetica', 'normal');
        resumen.descFamilia.forEach(function (f) {
            saltoDePaginaSiHaceFalta_(14);
            doc.text('- ' + f.familia + ': ' + f.descuento_pct + ' %', margen + 10, y);
            y += 14;
        });
    }
    if ((resumen.descArticulo || []).length) {
        y += 6;
        saltoDePaginaSiHaceFalta_(16);
        doc.setFont('helvetica', 'bold');
        doc.text('Descuentos por artículo:', margen, y);
        y += 14;
        doc.setFont('helvetica', 'normal');
        resumen.descArticulo.forEach(function (a) {
            saltoDePaginaSiHaceFalta_(14);
            doc.text('- ' + a.ref + ': ' + a.descuento_pct + ' %', margen + 10, y);
            y += 14;
        });
    }

    if (config.condiciones_particulares) {
        y += 10;
        saltoDePaginaSiHaceFalta_(30);
        doc.setFont('helvetica', 'bold');
        doc.text('Condiciones particulares:', margen, y);
        y += 14;
        doc.setFont('helvetica', 'normal');
        const lineasCond = doc.splitTextToSize(config.condiciones_particulares, anchoUtil);
        doc.text(lineasCond, margen, y);
        y += lineasCond.length * 13;
    }
    y += 10;

    tituloSeccion_('Actividad de pedidos');
    filaDatos_([
        ['Número de pedidos', String(resumen.numPedidos || 0)],
        ['Último pedido', resumen.ultimoPedidoFecha ? formatearFecha_(resumen.ultimoPedidoFecha) : 'Ninguno todavía'],
        ['Volumen de ventas', formatearEuros_(resumen.volumenVentas)],
    ]);

    return doc;
};
