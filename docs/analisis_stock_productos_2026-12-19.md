# Análisis: gestión de stock de productos

**Fecha:** 2026-12-19
**Estado:** Análisis y propuesta de diseño. **No implementado.** Pendiente de iniciar desarrollo cuando se decida.
**Alcance de este documento:** únicamente la gestión de disponibilidad/stock de productos (web pública y Área de Clientes). No sustituye al documento de contexto completo de la aplicación (`contexto_completo_aplicacion_2026-12-19.md`), que cubre el resto de la arquitectura.

## 1. Petición original del usuario

> Analizar y hacer una propuesta de mejora para gestionar los productos incluyendo la información de stock. De momento solo análisis, ya que se tiene previsto incluirlo pero aún no:
> - Almacenamiento en la sheet recogida desde la sheet de sincronización y almacenamiento en Google Sheet. Propuesta de añadir el stock de productos a Supabase para no tener que tocar Google Sheet durante el proceso de compra.
> - Mostrar información de stock no disponible en los productos tanto en la web como en Área de Clientes.
> - En el Área de Clientes al añadir al carrito, si el usuario selecciona más productos de los disponibles, limitar el carrito a los disponibles pero sin mostrar los disponibles, solo informar y limitar.
> - Actualizar los catálogos en la sincronización incluyendo solo los productos con stock disponible.
> - En la web se mostrarán los productos aunque no haya stock, indicando que no están temporalmente disponibles.
> - Si un cliente hace una compra en Área de Clientes, debería restar el stock disponible en BBDD.

## 2. Situación actual (hallazgos de la investigación, previos a cualquier cambio)

Investigación realizada por un subagente de exploración (solo lectura) sobre el repositorio `/home/user/web-orencio-matas`.

### 2.1. No existe ningún concepto de stock hoy
- No hay ningún campo de stock/disponibilidad en el Google Sheet leído por `scripts/generar_productos_json.py`, ni en `data/productos.json`, ni en Supabase.
- Grep de `stock|disponib` sobre `data/productos.json` → 0 resultados.
- En `scripts/apps_script_trigger.js` solo aparecen menciones genéricas a "stock" como concepto del CRM en comentarios (líneas 3569, 9375), no como columna real leída de la hoja `Productos`.

### 2.2. Flujo actual de productos (sin stock)
- Origen: Google Sheet (hojas `Productos`, `FamiliaProductos`, `SubfamiliaProductos`), leído vía export CSV de Google.
- `scripts/generar_productos_json.py` (`leer_productos()` líneas 106-126, `exportar_productos_json()` líneas 129-348) filtra productos de baja (`fecha_baja`), no incluidos en catálogo (`incluir_en_catalogo=no`) y no visibles para usuario normal (`visible_usuario_normal=no`), y exporta `data/productos.json` con campos: `ref, nombre, area, familia, subfamilia, img, oferta, mostrar_precio, precio_sin, precio_con, iva, fecha, fecha_alta, espacios, imagen_validada, fecha_actualizacion_imagen, relacionados, relacionados_gestionado, ficha_url, grupo, info_adicional, envase_cantidad, envase_unidad, envase_tipo, fabricante`.
- Protección "efecto trinquete" (líneas 15-37, 307-319): compara contra un máximo histórico guardado en `data/productos_maximo_historico.json` para abortar si la lectura del Sheet parece incompleta (nunca sobrescribe con un resultado sospechosamente pequeño). **Esto es relevante**: cualquier escritura futura de stock en este mismo pipeline debería protegerse con la misma cautela.
- Workflow `generar_productos_json.yml`: triggers `workflow_dispatch`, `repository_dispatch` (tipo `generar_productos_json`, disparado por el CRM/Apps Script) y cron horario (`0 * * * *`). Genera el JSON → sincroniza caché en Drive (`scripts_ci/sincronizar_cache_drive.py`) → commit+push.
- **`area-clientes/data/productos.json` es una copia MANUAL** del de la raíz (comentario explícito en `area-clientes/catalogo.html:956-972`: "hay que refrescarla a mano de vez en cuando... no se actualiza sola"). No hay ningún workflow que la sincronice automáticamente.

### 2.3. Consumo actual en web pública (`index.html`)
- Estrategia "estático primero, en vivo después": carga inmediata de `./data/productos.json` (línea 10876) y después se complementa/reemplaza con la respuesta en vivo de Apps Script (`accion=obtener_productos`, línea 10877), que decide si incluir precio de mayor según PIN profesional válido.
- No hay ningún campo ni filtro de disponibilidad/stock. Solo existen avisos de texto fijo y genérico al usuario ("Los precios pueden variar y los productos mostrados están sujetos a disponibilidad...", línea 7136 y similar en 7568) — un disclaimer estático, no un dato real por producto.

### 2.4. Consumo actual en Área de Clientes
- `area-clientes/catalogo.html:955` usa el **mismo** Apps Script en vivo que la web pública (reutiliza solo la capa de datos).
- `area-clientes/catalogo.html:972`: el estático apunta a `area-clientes/data/productos.json` (la copia manual citada arriba) — con un bug histórico ya corregido relacionado con rutas relativas (`../data/productos.json` escalaba fuera del dominio `clientes.orenciomatas.es`).
- El catálogo del Área de Clientes **no viene de Supabase**: Supabase ahí solo guarda perfiles/clientes/pedidos/chat, nunca productos.

### 2.5. Carrito y pedidos en Área de Clientes
- No hay página "carrito" separada: la "propuesta de pedido" (`propuestas_pedido` / `propuesta_pedido_lineas`) hace de carrito + pedido en el mismo flujo.
- Validación de cantidad al añadir/editar un producto: **solo** `Math.max(1, parseInt(...) || 1)` (modal en `area-clientes/catalogo.html`, líneas ~1292-1317). **No hay ningún tope máximo ni comprobación de stock.**
- Confirmar línea → `area-clientes/assets/propuesta-cliente.js` → `establecerCantidadLinea_()` → upsert sobre `propuesta_pedido_lineas` (clave única `propuesta_id, ref`).
- Envío del pedido (`borrador` → `recibida`) dispara la Edge Function `supabase/functions/notificar-pedido/index.ts` (avisos por email vía Brevo). No toca stock.
- **No existe ningún descuento de stock en BBDD tras una compra.** Hueco funcional total, confirmado.

### 2.6. Esquema de Supabase relacionado
- **No existe ninguna tabla de productos en Supabase.** El catálogo vive solo como JSON generado desde el Sheet.
- `propuesta_pedido_lineas` (`area_clientes_schema_fase4.sql:37-57`): `id, propuesta_id (FK), ref (text, SIN FK a tabla de productos), nombre, cantidad (numeric, check > 0), precio_unitario (numeric), creado_en`. `nombre` y `precio_unitario` son una **foto** del catálogo en el momento de añadir la línea (comentario línea 55): un pedido ya hecho no cambia si el catálogo cambia después.
- `search_event_products.product_ref` (`supabase/schema.sql:62-69`): mismo patrón, `ref` como texto libre, "nunca se duplica nombre/marca/precio aquí".
- Conclusión: Supabase referencia productos siempre por `ref` (texto, sin FK), nunca por una tabla de productos propia — porque esa tabla no existe hoy. Encaja de forma natural añadir una tabla nueva de stock por `ref` sin romper nada existente.

### 2.7. Consistencia del campo `ref`
- Google Sheet → columna `referencia` (`generar_productos_json.py:198-200`, productos sin referencia se descartan).
- `data/productos.json` (y su copia manual) → exportado como `ref` (línea 274).
- Supabase (`propuesta_pedido_lineas.ref`, `search_event_products.product_ref`) → `text` plano, sin FK ni constraint de formato. La consistencia depende enteramente de que el frontend copie el `ref` tal cual del JSON/Apps Script al insertar la línea — consistente en la práctica por construcción del código actual, pero sin garantía a nivel de base de datos.

## 3. Propuesta de diseño

### 3.1. Almacenamiento del stock — Supabase como fuente de verdad del proceso de compra

Tabla nueva `productos_stock`, clave `ref` (texto, misma convención que el resto del proyecto, sin FK a ninguna tabla de productos porque esa tabla no existe):

```sql
create table public.productos_stock (
  ref text primary key,
  stock_disponible integer not null default 0,
  stock_sheet_ultimo_valor integer,   -- último valor leído del Sheet, para detectar deltas
  actualizado_en timestamptz not null default now()
);
```

**Reparto de responsabilidades (decisión central del diseño):**
- El **Google Sheet (CRM)** sigue siendo donde el almacén anota reposiciones y roturas/mermas detectadas por el proceso de sincronización ERP/CRM — es su sitio natural, no cambia el hábito de trabajo.
- **Supabase es la única fuente que lee/escribe el proceso de compra** (Área de Clientes) — nunca se toca el Sheet durante una venta online.
- **Riesgo identificado y mitigación**: si la sincronización horaria (ya existente, `generar_productos_json.yml`) sobrescribiera `stock_disponible` con el valor crudo del Sheet en cada pasada, se perderían las ventas ya descontadas en Supabase entre una sincronización y la siguiente. Mitigación propuesta: la sincronización no escribe el valor absoluto, escribe la **diferencia** respecto a `stock_sheet_ultimo_valor` (reposición o corrección manual detectada en el Sheet desde la última sincronización), dejando intacto lo que las ventas ya hayan descontado en Supabase.
  - Pseudocódigo: `delta = nuevo_valor_sheet - stock_sheet_ultimo_valor; if delta != 0: stock_disponible += delta; stock_sheet_ultimo_valor = nuevo_valor_sheet`.
- **Acuerdo operativo necesario** (no solo técnico): si una venta sale por Área de Clientes, no debe volver a descontarse a mano en el Sheet. Si en algún momento hace falta reflejar ventas de tienda física que sí afectan al mismo stock, habrá que diseñar esa reconciliación aparte (no cubierto por este análisis).

### 3.2. Mostrar "sin stock" en productos — web pública y Área de Clientes

- Añadir la disponibilidad (booleano, **no la cantidad exacta** — ver 3.3) al objeto de producto que ya manejan ambos frontends.
- Vía de acceso: el navegador consulta `productos_stock` directamente contra Supabase (clave anónima, solo lectura) en paralelo a la carga del JSON estático actual — **sin tocar Apps Script ni el Google Sheet** en este camino de lectura.
- Comportamiento visual, **diferenciado por superficie** (ver aclaración del usuario en 3.4):
  - **Web pública** (`index.html`): el producto se sigue mostrando igual, pero con una etiqueta tipo "No disponible temporalmente" cuando `stock_disponible = false`. No se oculta.
  - **Área de Clientes** (`catalogo.html`): también se muestra visualmente la falta de disponibilidad en el grid/detalle, pero sin revelar nunca el número exacto, igual que en la web.

### 3.3. Carrito en Área de Clientes — limitar sin mostrar el disponible

Dos capas, porque una sola no es suficiente:

1. **Aviso en el momento (UX, en el navegador)**: al intentar añadir más unidades de las disponibles, se recorta la cantidad automáticamente y se informa con un mensaje genérico (p. ej. "Se ha ajustado la cantidad porque no hay stock suficiente de este producto"), **sin revelar el número real** disponible. Se engancha en `establecerCantidadLinea_()` / el modal de `catalogo.html`.
2. **Comprobación real al confirmar el pedido (seguridad, en servidor)**: el aviso del carrito es solo orientativo, porque el stock puede cambiar entre que el cliente lo mira y lo confirma, y dos clientes podrían comprar casi a la vez (condición de carrera). El descuento real (ver 3.6) debe hacerse con una operación atómica en BBDD, nunca confiando solo en lo validado en el navegador:
   ```sql
   update productos_stock
      set stock_disponible = stock_disponible - :cantidad
    where ref = :ref
      and stock_disponible >= :cantidad
   returning *;
   ```
   Si la fila no se actualiza (0 filas afectadas), significa que no había stock suficiente en ese instante.

### 3.4. Filtro "solo con stock" en la sincronización — **aclarado por el usuario**

Pregunta abierta en el análisis inicial, **ya resuelta**: el filtro de "incluir solo productos con stock disponible" en la sincronización se aplica **únicamente a los PDFs de catálogo comercial** (`scripts/generar_catalogo_comercial.py`, `scripts/catalogo_comercial/*` — folletos de droguería/perfumería/pinturas/talleres), **no** al grid de Área de Clientes ni a la web pública. Esto es coherente con que ambas superficies online muestran los productos sin stock con aviso (3.2), mientras que los documentos PDF generados periódicamente no deben incluir artículos agotados.

### 3.5. Web pública — mostrar productos sin stock con aviso (ya cubierto en 3.2)

Confirmado por el usuario: en la web pública (`index.html`) los productos se seguirán mostrando aunque no haya stock, indicando "no disponible temporalmente". Ver 3.2.

### 3.6. Descuento de stock al confirmar un pedido en Área de Clientes

- Se engancha en el paso que ya existe de pasar la propuesta de `borrador` a `recibida` (justo antes o dentro de la Edge Function `notificar-pedido`), usando la operación atómica de 3.3.2.
- Si alguna línea falla por falta de stock en ese momento: bloquear el envío completo y reabrir el carrito con las cantidades ajustadas — mismo criterio de "informar y limitar sin mostrar el número" que en 3.3, para mantener el comportamiento consistente en todo el flujo.
- **Seguridad**: el descuento de stock tiene que hacerse por una función de servidor (RPC con `SECURITY DEFINER` o Edge Function), **nunca por una escritura directa del cliente** a `productos_stock` — mismo criterio ya aplicado en el resto del proyecto a validaciones sensibles (PIN, brute force, etc.).

### 3.7. Edición/cancelación de pedidos desde el panel de gestión — **aclarado por el usuario**

- Si se **cancela** un pedido desde `area-clientes/gestion/pedidos.html`: se debe **sumar de nuevo** el stock descontado a `productos_stock` para cada línea del pedido cancelado.
- Si se **edita** una línea (cambia la cantidad) desde el panel de gestión: se debe ajustar `productos_stock` sumando o restando la diferencia exacta entre la cantidad anterior y la nueva, o indicando que no hay stock disponible si la nueva cantidad no se puede cubrir, según proceda.
- Esto implica que la lógica de "tocar `productos_stock`" no vive solo en el flujo de compra del cliente (3.6), sino también en cualquier mutación de líneas de pedido hecha desde el panel de gestión — debe centralizarse en una única función/RPC reutilizada desde ambos sitios para evitar duplicar la lógica de atomicidad y que los dos caminos diverjan con el tiempo.

### 3.8. Ajuste manual de stock — **aclarado por el usuario**

- Debe existir una pantalla/acción de **ajuste manual de stock** en el panel de gestión, para corregir diferencias por rotura, merma, o descuadres entre el proceso de sincronización ERP/CRM y Supabase (que pasa a ser la fuente de verdad **operativa** del stock, aunque el Sheet siga siendo donde se registra la reposición — ver 3.1).
- No se ha diseñado todavía la interfaz ni el flujo exacto de este ajuste (quién puede hacerlo, si queda registrado en un histórico de movimientos de stock) — queda pendiente para la fase de implementación.

## 4. Resumen de huecos a cubrir en la implementación (cuando se decida empezar)

1. Columna/hoja de stock en el Google Sheet (si no existe ya) y lectura en `generar_productos_json.py` o en un script nuevo de sincronización específico de stock.
2. Tabla `productos_stock` en Supabase + política de sincronización por delta (3.1).
3. RLS de `productos_stock`: lectura pública (anon), escritura **solo** vía función de servidor.
4. Función/RPC atómica de descuento de stock, reutilizada por: compra del cliente (3.6), edición de pedido desde gestión (3.7), cancelación de pedido desde gestión (3.7, suma).
5. Frontend: anotar productos con disponibilidad en `index.html` y `area-clientes/catalogo.html` (lectura directa a Supabase, sin tocar Apps Script).
6. Frontend: lógica de "limitar sin mostrar" en el carrito de Área de Clientes (3.3.1).
7. Filtro de "solo con stock" en la generación de catálogos PDF comerciales (3.4).
8. Pantalla de ajuste manual de stock en el panel de gestión (3.8) — diseño de interfaz pendiente.
9. Histórico de movimientos de stock (altas/bajas/ajustes) — a decidir si se registra o no; no mencionado explícitamente por el usuario pero sería una mejora natural para auditar los ajustes manuales del punto 8.

## 5. Preguntas que quedaron abiertas y su resolución

| # | Pregunta planteada | Resolución del usuario |
|---|---|---|
| 1 | ¿"Los catálogos" del filtro de sincronización son el grid de Área de Clientes, los PDFs comerciales, o ambos? | Solo los **PDFs comerciales**. |
| 2 | ¿Qué pasa con el stock si un pedido se cancela o se edita desde el panel de gestión? | Se debe editar el stock en Supabase sumando o restando según corresponda; si se cancela, se suma de nuevo el stock del pedido cancelado. |
| 3 | ¿Quién ajusta el stock a mano por roturas/mermas? | Debe existir un ajuste manual en el panel de gestión, para roturas, mermas o diferencias entre los procesos de sincronización ERP/CRM y Supabase, que será donde se gestione el stock. |

---

**Estado final:** análisis cerrado y documentado. No se ha modificado ningún código ni la base de datos. Pendiente de retomar como trabajo de implementación cuando el usuario lo indique.
