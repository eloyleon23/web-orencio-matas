# Contexto completo de la aplicación — Orencio Matas y Hnos, S.L.

**Fecha de redacción:** 2026-12-19
**Propósito:** documento de referencia exhaustivo para retomar el proyecto en cualquier conversación nueva sin perder contexto. Cubre web pública, Área de Clientes, modelos de datos (Google Sheet + Supabase), integración con el ERP/CRM (Sage), gestión de correo (Brevo), entornos de desarrollo/preproducción/producción, despliegue a IONOS, y todos los puntos de gestión embebidos usados desde preproducción.
**Método:** compilado a partir de 4 investigaciones de solo lectura sobre el repositorio `eloyleon23/web-orencio-matas`, más el conocimiento acumulado de sesiones anteriores de Claude. Todo lo citado como `archivo:línea` es verificable releyendo el archivo. No se ha modificado ningún archivo para producir este documento.

---

## 0. Visión general de la arquitectura

El proyecto tiene **dos aplicaciones independientes** que conviven en el mismo repositorio Git y se despliegan por separado:

1. **Web pública** (raíz del repo, pieza central `index.html`, 31.454 líneas): catálogo/buscador de productos, páginas corporativas, escaparates, Centro de Soluciones, catálogos comerciales PDF, y TODOS los paneles de gestión de contenido (destacados, temporadas, campañas, imágenes, etc.). Backend: **Google Apps Script** (`scripts/apps_script_trigger.js`, 13.326 líneas) desplegado como Web App, que lee/escribe un **Google Sheet** que hace de catálogo maestro y CRM ligero.
2. **Área de Clientes** (`area-clientes/`): portal de pedidos B2B para los clientes de la empresa (SPA de páginas HTML sueltas, sin framework). Backend: **Supabase** (Postgres + Auth + Edge Functions + Storage), con proyectos separados para demo/preproducción y producción.

Ambas comparten: el mismo repositorio Git, el mismo catálogo de productos como fuente última de verdad (el Google Sheet), el mismo proveedor de email transaccional (**Brevo**), y el mismo proceso de despliegue a **IONOS** (hosting de producción, por SFTP).

Hay además una integración con **Sage 200cloud** (el ERP/CRM real de la empresa) para mantener el catálogo de productos actualizado, hoy basada en correo electrónico con Excel adjunto, con una vía de sustitución futura por conexión SQL directa (`sage_sync/`, en fase exploratoria).

---

## 1. Estructura general del repositorio

Carpetas/archivos principales de primer nivel:

- `index.html` — la web pública entera (ver sección 2).
- Páginas públicas sueltas: `acceso-profesional.html`, `actualidad.html`, `anuncios.html`, `aviso-legal.html`, `empresa.html`, `escaparate-campanas.html`, `escaparate.html`, `historia.html`, `homepage-tailwind.html` (prototipo no enlazado), `politica-cookies.html`, `politica-privacidad.html`, `profesionales.html`, `quienes-somos.html`, `servicios.html`, `centro-soluciones.html`.
- Catálogos standalone: `catalogo_drogueria.html`, `catalogo_perfumeria.html`, `catalogo_pinturas.html`, `catalogo_talleres.html`, `productos.html` (selector), `visor_catalogo.html` (visor genérico por `?ref=`).
- `panel_admin.html` — panel de gestión móvil, PIN propio, comparte backend con `index.html`.
- `area-clientes/` — la aplicación del Área de Clientes (sección 5).
- `assets/` — `css/`, `js/` (incluye `entorno.js`, pieza clave de detección de entorno), `fotos/`, `fotos-thumbs/`, `imagenes_talleres/`, `infografias/`, `logos/`, `mapa/`, `marcas/`, `placeholders/`, `productos/`, `proveedores/`.
- `components/` — fragmentos Markdown/HTML de diseño/prototipo, no necesariamente integrados en `index.html` actual.
- Documentos de contexto en la raíz: `contexto_catalogo_comercial_talleres.md`, `contexto_centro_soluciones_22082026.md`, `contexto_centro_soluciones_23082026.md`, `contexto_proyecto_om_02092026.md`.
- `data/` — `productos.json` (4.7 MB, catálogo estático), `productos_talleres.json`, `productos_glasurit.json`, `productos_besa.json`, `productos_baslac.json` (catálogos de prueba de otro dominio/sector, no el catálogo real de droguería/perfumería), `manifiesto.json`/`manifiesto_mayor.json`, `productos_version.json`, `productos_maximo_historico.json` (salvaguarda anti-lectura-parcial), `catalogos/` (PDFs), `catalogo_comercial_prueba/`.
- `design/design-system.md` — paleta y principios visuales breves.
- `docs/` — documentación formal (detalle más abajo, sección 13).
- `email_sage/` — automatización paralela de correo con Sage (`README.md` + `apps_script_email_registro_productos.js`).
- `imagenes_tool/` — scripts Python para buscar/casar/validar imágenes de producto (APIs de Pexels/Pixabay/Unsplash, barcode, descripción).
- `lab/` — minijuegos HTML/JS de marca, sección de entretenimiento/engagement sin relación con gestión de catálogo.
- `prompts/` — prompts cortos para agentes (`copy-agent.md`, `ui-agent.md`, `wordpress-agent.md`).
- `relacionados_tool/` — scripts Python para generar sugerencias de productos relacionados (normal + IA).
- `sage_sync/` — exploración de sincronización SQL directa con Sage 200cloud (`README.md` + `explorar_esquema.py`).
- `scripts/` — núcleo del backend Apps Script y generadores de catálogos PDF (detalle sección 8/12).
- `scripts_ci/` — scripts de CI/CD (builds de producción, sincronización de cachés) (detalle sección 11).
- `soluciones/` — `solucion.html` y `solucion-ia.html`, plantillas de ficha del Centro de Soluciones.
- `src/` — otra copia/prototipo (`src/index.html`, `src/js/config-buscador.js` — este último históricamente tuvo un token de GitHub expuesto, sin confirmar si sigue en uso).
- `supabase/` — todo el backend de datos del Área de Clientes (detalle sección 6/7).

**No existe ningún `CLAUDE.md` en el repo.** No existe `README.md` en la raíz (sí en subcarpetas: `email_sage/`, `imagenes_tool/`, `relacionados_tool/`, `sage_sync/`).

---

## 2. Web pública — `index.html` (31.454 líneas)

### 2.1. Qué es

Es fundamentalmente el **buscador/catálogo de productos**: filtros (área, familia, acabado, formato, etc.), grid de resultados, y una enorme cantidad de modales superpuestos para fichas de producto y para los paneles de gestión. No es una landing de marketing clásica — ese contenido vive en páginas separadas (`empresa.html`, `historia.html`, `servicios.html`, etc.).

### 2.2. Carga del catálogo — estático + Apps Script en vivo

- Carga inicial desde `./data/productos.json` (JSON estático del repo, 4.7 MB) para pintar rápido.
- Después se reconcilia con la fuente **en vivo**: `index.html:10877` — `PRODUCTOS_REMOTO_URL_BASE` apunta a `accion=obtener_productos` del Web App de Apps Script (`https://script.google.com/macros/s/AKfycbwqJOASK7XTqZ_XH2wt512Es5DlItsjIQn24JYGuuNMcuolzvi5P8L-m0N5Sf0oHzQ7/exec`).
- Mapa de endpoints usados vía `fetch` (`index.html:9886-9890`): `obtener_productos`, `obtener_destacados`, `obtener_temporadas`, `obtener_campanas` (escaparate), `obtener_bloques_categorias`.
- Dos cachés independientes: el JSON estático (regenerado por workflow de GitHub, cron horario) y la caché en vivo de Apps Script/Drive (instantánea, actualizada por el propio Apps Script o por sincronización desde CI).

### 2.3. Sistema de PIN — dos PINes completamente distintos

Script Properties separadas en Apps Script (`scripts/apps_script_trigger.js:12223-12249`):

1. **`PIN_PROFESIONAL`** — lo teclea cualquier cliente final en la web pública vía `acceso-profesional.html` para ver precios y catálogos al por mayor. Acceso de SOLO LECTURA. Validado con `accion=validar_pin_profesional` → `verificarPinProfesional_()` (`scripts/apps_script_trigger.js:12234`). Sesión reflejada en `window.PerfilProfesional`/`window.OM_SESION_PROFESIONAL_ACTIVA` (`index.html:9995`).
2. **`PANEL_PIN`** — protege TODA la gestión interna de contenido (escritura de productos, campañas, destacados, temporadas, etc.). Usado por `panel_admin.html` (persistido en `localStorage` `panelPinOM`) y por los paneles embebidos en `index.html`, cada uno con su propia clave de `localStorage` (`omDestacadosPin`, `omTemporadasPin`, `omBloquesCategoriasPin`, `omPanelAnaliticaPin`), todas validadas contra el **mismo** `PANEL_PIN` vía `accion=panel_validar_pin` → `verificarPin_()` (`scripts/apps_script_trigger.js:12202`).

Son deliberadamente valores distintos (comentario `12223-12233`): compartir el mismo PIN expondría la gestión interna a cualquiera que probara el acceso profesional público.

### 2.4. Puntos de gestión embebidos en `index.html` — inventario completo

Todos son modales con overlay, cada uno con flujo PIN→vista→editor, y todos gobernados por `window.OM_PREPRODUCCION` (ver sección 4 y 11.3).

**a) Gestión de destacados** — `index.html:8959-9052` (modal `modal-destacados-overlay`).
- Botón flotante "Gestionar destacados" (`index.html:7151`), visible si `window.MOSTRAR_GESTION_DESTACADOS`.
- Funciones: `destacadosValidarPinYArrancar_` (`14261`), `destacadosGuardarConfigGlobal_` (`14295`), `destacadosRenderizarListadoGestion_` (`14325`), `destacadosRetirarProducto_` (`14367`), `destacadosBuscarYRenderizar_` (`14403`), `destacadosAbrirEditor_` (`14469`), `destacadosGuardarProductoEditor_` (`14503`).
- Lectura: `accion=obtener_destacados`. Escritura: `guardar_config_destacados`, `guardar_destacado`, `eliminar_destacado` (todas con `PANEL_PIN`).

**b) Gestión de productos de temporada** — `index.html:9244-9418` (modal `temporadas-modal-overlay`, título "Productos de temporada").
- Botón "Gestionar productos de temporada" (`7218-7219`), visible si `window.MOSTRAR_GESTION_TEMPORADAS`.
- Interfaz completa: listado de temporadas, editor por temporada (nombre, emoji, permanente/fechas inicio-fin, activa), "Familias incluidas" (checklist), "Productos concretos incluidos" (chips + añadido masivo por textarea de referencias, buscador con filtro área/familia y selección múltiple), "Productos excluidos" con el mismo patrón.
- Lectura: `accion=obtener_temporadas` (`14641`). Escritura: `guardar_temporada`, `actualizar_items_temporada`, `eliminar_temporada` (con `PANEL_PIN`).

**c) Escaparates — NO hay panel de gestión embebido en `index.html`**. `index.html` solo CONSUME campañas de escaparate en vivo (`cargarCampanasEscaparate_`/`cargarCampanasEscaparateInterno_`, `14176-14190`, leyendo `accion=obtener_campanas`) para mostrarlas en ficha de producto y buscador. La **gestión real** vive en el archivo separado `escaparate-campanas.html` (enlazado desde el menú como "Exposición", `index.html:6711`), protegida por el mismo `OM_PREPRODUCCION`/PIN. `escaparate.html` es la página pública que muestra el escaparate.

**d) "Centro de Soluciones" — tampoco es un panel embebido en `index.html`**. Es una página separada: `centro-soluciones.html` + `assets/js/soluciones-data.js` (guías, `recommendedProducts`, cartas de colores, fichas técnicas) + plantillas `soluciones/solucion.html` y `soluciones/solucion-ia.html`. `index.html` solo tiene un **asistente/buscador integrado** que reutiliza ese backend (`buscarSolucionesCombinado()`, comentario `6084, 6630-6633`): combina el motor de texto del hero y un mapa curado de sinónimos (`diagnosticarPorTexto`), con fallback al catálogo real, y enlaza "Ver más en nuestro Centro de Soluciones" (`11631`) hacia `centro-soluciones.html`. La gestión de guías (crear/editar) está fuera de `index.html`, en `centro-soluciones.html` con su propio flag derivado también de `OM_PREPRODUCCION`.

**e) "Sigue explorando" / bloques de categorías** — `index.html:9053-9123` (modal `bc-modal-overlay`, título real **"Editar 'Sigue explorando'"**).
- Botón `btn-gestionar-bloques-categorias`, visible si `window.MOSTRAR_GESTION_BLOQUES_CATEGORIAS`.
- Cada "bloque" es un registro de texto suelto (comentario `19250-19252`): título, palabras clave, área opcional, estación/temporada opcional (`frio`/`calor`) — sin producto ni archivo asociado. Dinamiza el buscador con bloques de categoría relacionada.
- Funciones: `bcAbrirModal_`/`bcCerrarModal_` (`19412-19430`), `bcValidarPinYArrancar_` (`19273`), `bcRenderizarListado_` (`19297`), `bcAbrirEditor_`/`bcEliminar_` (`19327-19328`), `bcFetchPost_` (`19257`). Lectura: `accion=obtener_bloques_categorias` (`19034`).

**f) Gestión de imágenes de productos** — no es un modal independiente, son controles embebidos en la ficha de producto y en los filtros:
- `window.MOSTRAR_BOTON_REPORTAR_IMAGEN` (`9694`) y `window.MOSTRAR_BOTON_VALIDAR_IMAGEN` (`9696`) — ambos = `OM_PREPRODUCCION`.
- `window.MOSTRAR_FILTRO_IMAGENES_REVISADAS` (`9705`) — filtro de imágenes validadas/sin validar en el panel de filtros.
- Modal "¡Validar imagen!" (`8674-8690`), confirmación antes de marcarla validada.
- Bloque principal "Validar imagen de producto" (`29345` en adelante), manejo de errores en `validarImagen` (`29447`).
- Herramientas externas de apoyo: `imagenes_tool/` (scripts Python de búsqueda/validación masiva) y `docs/INSTRUCCIONES_REPORTAR_IMAGEN.md`.
- `panel_admin.html` añade botones rápidos "✅ Validar imagen" / "🚫 Marcar sin imagen" por referencia.
- Backend: acciones `actualizar_imagen` (con doble verificación de PIN), `validar_imagen` (sin PIN, viene de la galería pública de validación), `marcar_sin_imagen`.

**g) Otros paneles/modales de gestión embebidos**, todos gobernados por `OM_PREPRODUCCION`:
- **Panel de analítica** (`pa-modal-overlay`, botón `btn-panel-analitica`, PIN propio `omPanelAnaliticaPin`) — resúmenes de bloques de "Sigue explorando" más pulsados, etc.
- **Editar ficha técnica** (`modal-producto-editar-ficha-tecnica`) — flag `MOSTRAR_EDITAR_FICHA_TECNICA`.
- **Editar información adicional** (`modal-producto-editar-info-adicional`) — flag `MOSTRAR_EDITAR_INFO_ADICIONAL`.
- **Editar envase** (`modal-producto-editar-envase`) — flag `MOSTRAR_EDITAR_ENVASE`.
- **Editar subfamilia** (`modal-producto-editar-subfamilia`) — flag `MOSTRAR_EDITAR_SUBFAMILIA`.
- **Etiqueta de precio** (`modal-producto-etiqueta-precio`, `btn-lista-compra-etiquetas`) — flag `MOSTRAR_ETIQUETA_PRECIO`.
- **Gestionar relacionados** (`modal-producto-gestionar-relacionados`) — flag `MOSTRAR_GESTION_RELACIONADOS`.
- **Editar visibilidad** (`modal-producto-editar-visibilidad`, `index.html:7703-7753`) — el icono/botón "ojo" que controla visibilidad normal/profesional por producto; flag `window.MOSTRAR_BOTON_EDITAR_VISIBILIDAD = window.OM_PREPRODUCCION` (`9722`). **No aparece en producción (IONOS) por diseño**, porque `preparar_build_ionos.py` fuerza `OM_PREPRODUCCION=false` en esa copia.
- Botón "Dar de baja" / deshabilitar catálogo (`MOSTRAR_BOTON_GESTION_BAJA`, `MOSTRAR_BOTON_DESHABILITAR_CATALOGO`).
- Previsualización de precio mayor para perfil normal en preproducción (`MOSTRAR_PRECIO_MAYOR`, distinto del acceso real de perfil profesional; nunca se activa en la build de IONOS).

---

## 3. Otros HTML standalone en la raíz

- **`panel_admin.html`** (76 KB) — panel de gestión móvil "Panel Orencio Matas" (PWA-like), PIN propio en `localStorage` (`panelPinOM`) contra el mismo `PANEL_PIN`/Apps Script. Añade funciones que no están en `index.html`: alta/edición completa de producto por formulario (nombre, marca, área, precios con/sin IVA normal y mayor, visibilidad normal/profesional, oferta, espacios, URL de ficha técnica, editor de texto enriquecido para info adicional, imagen Drive ID), toggle de sincronización automática con el CRM, envío manual de aviso CRM, resúmenes de analítica de búsquedas y del Centro de Soluciones, y gestor de "Anuncios y recursos" (comparte backend con `anuncios.html`).
- **`catalogo_talleres.html`, `catalogo_perfumeria.html`, `catalogo_drogueria.html`, `catalogo_pinturas.html`** — cuatro catálogos públicos por área de negocio, estructura casi idéntica (perfumería/droguería/pinturas ~15 KB; talleres ~22 KB, algo más completo). Enlazados desde `productos.html` y desde el menú de `index.html`.
- **`productos.html`** — landing/selector que enlaza a los 4 catálogos anteriores.
- **`visor_catalogo.html`** — visor genérico de catálogo recibido vía `?ref=`; si hay sesión de perfil profesional validada por PIN, pide el catálogo al por mayor (`accion=obtener_catalogos_mayor`, con PIN) en vez del público normal.

Todos comparten el mismo Web App de Apps Script y, cuando aplica, el mismo par de PINes.

---

## 4. Seguridad del panel/profesional

### 4.1. Punto único de verdad de entorno

- **Sitio principal**: `assets/js/entorno.js` — `window.OM_PREPRODUCCION = true` en el repositorio (rama `main`). El script de build de producción (`scripts_ci/preparar_build_ionos.py`) cambia **únicamente esta línea** a `false` en la copia que sube a IONOS. Ningún otro sitio del código necesita tocarse para desactivar toda la administración (buscador, `escaparate.html`, `escaparate-campanas.html`, `centro-soluciones.html`) a la vez.
- **Área de Clientes**: `area-clientes/assets/entorno.js` — no es un flag de preproducción, sino `window.SUPABASE_URL`/`SUPABASE_ANON_KEY`, que determina a qué proyecto de Supabase habla (ver sección 11.5).

### 4.2. Protección anti fuerza bruta de los PIN (web pública)

`scripts/apps_script_trigger.js:12145-12249` (a petición explícita del usuario, 13/12/2026, para recibir aviso por email de ataques y la mitigación aplicada):

- Constantes: `INTENTOS_PIN_MAXIMOS_ = 5`, `VENTANA_PIN_SEGUNDOS_ = 300` (5 min), `BLOQUEO_PIN_SEGUNDOS_ = 900` (15 min), `AVISO_EMAIL_SEGURIDAD_ = 'eloyleon23@gmail.com'`.
- `pinBloqueadoPorFuerzaBruta_(clave)` (`12166`) — consulta `CacheService.getScriptCache()`.
- `registrarIntentoPinFallido_(tipoLegible, clave)` (`12170`) — incrementa contador con TTL de la ventana; al llegar al umbral, bloquea 15 min y dispara el aviso.
- `avisarPosibleAtaquePin_(tipoLegible, intentos)` (`12181`) — UN SOLO email por bloqueo (no por intento), vía `MailApp.sendEmail` (Gmail nativo de Apps Script, **no Brevo**), explicando intentos, que el bloqueo ya se aplicó, cuánto dura, y cómo cambiar el PIN si insiste.
- `verificarPin_(pin)` (`12202`) y `verificarPinProfesional_(pin)` (`12234`) — cada uno corta temprano si el PIN llega vacío, para no contar tráfico normal sin PIN como intento fallido. Este corte se añadió tras un bug real (16/12/2026): `verificarPinProfesional_` se llama en CADA petición de `obtener_productos` (la acción más frecuente de toda la web, la haga cualquier visita tenga o no PIN); sin el corte, el tráfico normal disparaba bloqueos y avisos de "ataque" falsos.
- No hay ningún otro mecanismo de seguridad adicional (rate limiting de red, CAPTCHA, 2FA) para estos dos PIN públicos — la única defensa es este bloqueo temporal + aviso por email.

### 4.3. Seguridad equivalente en Área de Clientes

- Login vía Edge Function `login-seguro` (no `signInWithPassword()` directo) con tabla `intentos_login_fallidos` y aviso por email (Brevo) a `eloyleon23@gmail.com` ante posible ataque.
- Auditoría de seguridad RLS completa el 28/11/2026, con hallazgos críticos corregidos: auto-ascenso a administrador, suplantación de cliente, entre otros (ver `docs/area-clientes/PLAN.md`).

---

## 5. Área de Clientes (`area-clientes/`)

### 5.1. Páginas — listado completo

**Raíz (cliente y login)**:

| Archivo | Qué hace |
|---|---|
| `index.html` | Login (email+contraseña) vía Edge Function `login-seguro`. Icono "ver contraseña" cableado. |
| `app.html` | Router post-login: lee `profiles.rol` y redirige — cliente→`catalogo.html`; almacén/comercial/oficina/administrador→`gestion/pedidos.html`. |
| `catalogo.html` (3.660 líneas, la más grande) | Catálogo del cliente con personalización (familias/áreas/referencias visibles, descuentos), carrito/"Mi pedido", folleto PDF, modo simulación. |
| `mis-pedidos.html` | Historial de pedidos, estados, seguimiento, "reutilizar pedido", solicitud de factura. |
| `propuesta.html` | "Mi pedido" — el borrador actual (carrito): líneas, cantidades, notas, enviar pedido. |
| `perfil.html` | Perfil del cliente (nombre/apellidos, interruptor de notificaciones por email). |
| `establecer-contrasena.html` | Fijar contraseña desde enlace de invitación/recuperación. Icono "ver contraseña" cableado (dos campos). |
| `recuperar-acceso.html` | Recuperar contraseña olvidada. |
| `solicitar-acceso.html` | Formulario público (sin login) para pedir alta como cliente → `solicitudes_acceso`. |
| `simular.html` | Abre una sesión de simulación (cliente o interno) en pestaña aparte. |

**`area-clientes/gestion/` (panel interno)**:

| Archivo | Roles permitidos | Qué hace |
|---|---|---|
| `pedidos.html` (3.458 líneas, la más grande de gestión) | comercial, almacén, oficina, administrador | Máquina de estados completa, bultos, etiquetas, albarán/factura, chat, PDF. |
| `clientes.html` (1.751 líneas) | comercial, oficina, administrador | Alta/edición, condiciones comerciales, simulación de acceso, importación masiva, resumen PDF. |
| `calendario.html` (1.489 líneas) | comercial, almacén, oficina, administrador | Hojas de ruta, PDF de hoja de ruta/mes. |
| `usuarios.html` | administrador | Alta/edición/bloqueo de usuarios internos, simulación de acceso interno. |
| `personalizar-cliente.html` | comercial, oficina, administrador | Catálogo personalizado por cliente, descuentos por familia/artículo. |
| `configuracion.html` | administrador | Notificaciones de empresa, maestro de personal de almacén. |
| `accesos.html` | administrador | Historial/auditoría de accesos (logins). |
| `actividad.html` | administrador | Registro de actividad interna. |
| `estadisticas.html` | comercial, administrador (NO oficina, NO almacén) | Estadísticas de ventas/trabajo por persona y periodo. |
| `perfil.html` | comercial, almacén, oficina, administrador | Perfil del usuario interno. |

No existe ningún otro `.html` en `gestion/` fuera de estos 10.

### 5.2. Autenticación y roles

**Roles** (`public.rol_area_clientes`, enum): `cliente`, `comercial`, `almacen`, `oficina`, `administrador`.

Historia de responsabilidades (relevante para quien retome el proyecto):
- Hasta Fase 6b: `administrador` lo hacía todo.
- Fase 6b intentó recortarlo a solo "Usuarios" y crear `oficina` para el resto — fue un malentendido.
- Fase 6c lo corrigió: *"el administrador es el único que gestiona usuarios pero todo lo demás también, es el rol que no debe tener limitaciones"*. Desde entonces:
  - `administrador`: sin límites — todo, además único que gestiona Usuarios/Accesos/Configuración/Actividad.
  - `oficina`: todos los clientes/pedidos, alta de clientes, albarán/factura, cierra pedido.
  - `comercial`: solo sus clientes asignados; confirma pedidos.
  - `almacen`: prepara pedidos, rectifica por stock.
- Fase 29: "Actividad"/"Usuarios"/"Accesos"/"Configuración" solo administrador; "Estadísticas" solo comercial+administrador.

**Mecánica de login**:
- `index.html` pasa por la Edge Function `login-seguro` (bloqueo de fuerza bruta vía `intentos_login_fallidos`, aviso por correo a `eloyleon23@gmail.com`).
- `assets/supabase-client.js:165-196` (`exigirSesionAreaClientes_`): comprueba sesión + `profiles.activo` + `profiles.contrasena_establecida` (defensa Fase 31: el enlace de invitación deja sesión activa antes de fijar contraseña real — se fuerza paso por `establecer-contrasena.html`).
- `assets/supabase-client.js:201-224` (`exigirRolAreaClientes_`): exige sesión + que `profiles.rol` esté en la lista de roles permitidos de la página.
- `assets/supabase-client.js:285-352` (`resolverRolAreaClientesConSimulacion_`): usada por todas las páginas de `gestion/*`; además entiende `?simulacion=1` para "ver como" otro usuario interno (vía Edge Function `simular-acceso-interno`, solo administrador puede generarlo).
- **Acceso a `gestion/*` vs. cliente**: no hay protección de servidor por ruta (todo es estático) — cada página de `gestion/` llama a `resolverRolAreaClientesConSimulacion_(rolesPermitidos, ...)`; si el rol no está en la lista, redirige a `../app.html` sin pintar contenido.
- **`profiles.cliente_id`** (Fase 15): permite varios usuarios de login por empresa cliente — el contacto original tiene `cliente_id = id`; usuarios adicionales (alta vía Edge Function `anadir-usuario-cliente`) comparten el mismo `cliente_id`. Todo el código cliente debe usar `obtenerMiClienteId_()`, no `auth.uid()` directamente.

**Icono "ver contraseña" (`window.activarVerContrasena_`, `assets/supabase-client.js:28-42`)**: solo cableado en `area-clientes/index.html` (login) y `area-clientes/establecer-contrasena.html` (fijar contraseña). No existe en ninguna otra página del Área de Clientes — si se esperara en otro formulario de contraseña (p.ej. "Mi perfil"), no existe tal campo allí o el icono aún no se ha añadido.

### 5.3. Carrito y propuesta de pedido

Lógica centralizada en `area-clientes/assets/propuesta-cliente.js` (333 líneas), compartida por `catalogo.html`, `propuesta.html` y `mis-pedidos.html`:

- `obtenerOCrearBorradorPropuesta_()` (15-44): obtiene o crea el único borrador ("carrito") por empresa cliente (comparte carrito entre usuarios de la misma empresa).
- `establecerCantidadLinea_()` (106-133): fija cantidad exacta de una referencia (upsert `onConflict: 'propuesta_id,ref'`); guarda una "foto" de nombre/precio/formato de envase en el momento de añadir — un cambio posterior en catálogo no afecta a pedidos ya hechos. **Única validación de cantidad: `Math.max(1, parseInt(...) || 1)` — no hay tope máximo ni comprobación de stock.**
- `incrementarCantidadLinea_()` (157-175): usado por "Añadir al pedido" del catálogo, acumulativo; si cambia el modo de compra (unidad↔envase), sustituye en vez de mezclar.
- `enviarPropuesta_()` (197-210): pasa de `borrador` a `recibida` (RLS impide más cambios del cliente a partir de aquí); si hay simulación de staff detrás, lo registra en `creado_por_staff`/`creado_por_staff_nombre`.
- `notificarPedidoPorCorreo_()` (227-244): llama a la Edge Function `notificar-pedido` con `keepalive: true` (necesario porque `propuesta.html` navega a `mis-pedidos.html` 1-2s después de enviar).
- `listarPropuestasCliente_()` (249-271): historial completo con líneas anidadas en una consulta.
- `duplicarPropuestaComoBorrador_()` (295-333): "reutilizar pedido anterior".
- **No existe descuento de stock en BBDD** al confirmar el pedido (hueco funcional, ver documento de análisis de stock).
- No se encontró generación de PDF del pedido desde el lado cliente; solo desde gestión (`assets/pedido-pdf.js`, `assets/cliente-pdf.js` "resumen de cliente", `assets/folleto-catalogo-pdf.js` folleto del catálogo).

### 5.4. Funcionalidades de gestión (`area-clientes/gestion/`)

- **`pedidos.html`**: máquina de estados completa (borrador→recibida→en_revision→confirmada/rechazada→en_preparacion→lista_para_enviar→en_reparto→entregada); rectificar cantidades, sustituir/añadir/quitar líneas; bultos/albarán/factura/transportista/seguimiento/fecha estimada; etiquetas de bulto y PDF del pedido; chat con el cliente; histórico de cambios; selector de "quién edita"; "Añadir a hoja de ruta".
- **`clientes.html`**: alta individual/masiva, edición de ficha (datos + condiciones comerciales: descuento global/familia/artículo, transporte, pedido mínimo, portes), "Cliente validado" y "Permite hacer pedidos", simulación de acceso, resumen PDF.
- **`calendario.html`**: hojas de ruta por día (cabecera repartidor/vehículo + líneas de entrega ordenables, desde un pedido o sueltas); un pedido no puede estar en 2 hojas activas a la vez; PDF de hoja de ruta y PDF mensual.
- **Chat**: integrado en la ficha del cliente (no hay página separada) — texto, imágenes, audio, documentos, citar mensaje, compartir pedido/referencia de producto; editar/eliminar con baja lógica.
- **`accesos.html`/`usuarios.html`**: alta/edición/bloqueo de usuarios internos, historial de accesos, simulación de acceso interno (solo administrador).
- **`estadisticas.html`**: ventas por comercial (usa `propuestas_pedido.comercial_id`, fijado una vez, no afectado por reasignaciones posteriores) y trabajo por persona/mes.
- **`personalizar-cliente.html`**: catálogo personalizado por cliente (familias/áreas/referencias visibles, modo incluir/excluir/solo), descuentos por familia/artículo.
- **`configuracion.html`**: notificaciones a nivel de empresa (kill-switch general y de clientes, detalle por acción), maestro `personal_almacen`.
- **`actividad.html`**: registro de actividad interna — cambios de estado, seguimiento, reasignación de comercial, activar/desactivar cliente o usuario — nunca visible al cliente.

---

## 6. Modelo de datos en Supabase (Área de Clientes)

No existe carpeta `supabase/migrations/` — el esquema vive como ficheros SQL numerados por fase, pegados a mano en el SQL Editor de Supabase (confirmado por los comentarios de cabecera de cada fichero).

### 6.1. Ficheros SQL por fase (orden cronológico)

| Fichero | Qué crea/modifica |
|---|---|
| `area_clientes_schema.sql` (fase 1) | Enum `rol_area_clientes`; tabla `profiles`; tabla `solicitudes_acceso`; trigger de alta automática de perfil. |
| `area_clientes_schema_fase2.sql` | Tabla `clientes`; función `rol_actual_()`; RLS por rol. |
| `area_clientes_schema_fase2b.sql` | Tabla `simulaciones_acceso` (auditoría). |
| `area_clientes_schema_fase3.sql` | `clientes.familias_visibles`/`areas_visibles`/`productos_visibles`/`descuento_pct`. |
| `area_clientes_schema_fase3b_ultimo_acceso.sql` | `clientes.ultimo_acceso` + `registrar_ultimo_acceso_()`. |
| `area_clientes_schema_fase3c_modo_productos.sql` | `clientes.modo_productos_visibles` (incluir/excluir/solo). |
| `area_clientes_schema_fase4.sql` | Tablas `propuestas_pedido` y `propuesta_pedido_lineas` (el carrito). |
| `area_clientes_schema_fase4b_formato_pedido.sql` | Compra por envase en `propuesta_pedido_lineas`. |
| `area_clientes_schema_fase4c_notas.sql` | `propuesta_pedido_lineas.notas`. |
| `area_clientes_schema_fase5.sql` | Máquina de estados; `cantidad_confirmada`/`motivo_rectificacion`; `transicion_pedido_permitida_()`. |
| `area_clientes_schema_fase5b_seguimiento.sql` | `transportista`, `numero_seguimiento`. |
| `area_clientes_schema_fase5c_fix_recursion.sql` | Fix de recursión infinita en RLS. |
| `area_clientes_schema_fase5d_metadatos.sql` | `actualizado_por`, `entregado_en`. |
| `area_clientes_schema_fase5e_editar_lineas.sql` | Gestión añade/sustituye/quita líneas. |
| `area_clientes_schema_fase5f_usuarios_y_cierre.sql` | Administrador edita cualquier perfil; `albaran`, `factura`, `confirmado_por`/`preparado_por`/`cerrado_por`. |
| `area_clientes_schema_fase6_entregado_por.sql` | `entregado_por`, timestamps para estadísticas. |
| `area_clientes_schema_fase6b_rol_oficina_1_enum.sql` / `_2_permisos.sql` | Rol `oficina` (paso 2 fue el malentendido corregido en 6c). |
| `area_clientes_schema_fase6c_admin_sin_limitaciones.sql` | Corrige 6b. |
| `area_clientes_schema_fase6d_fix_cliente_enviar_pedido.sql` | Fix crítico: cliente no podía enviar pedido. |
| `area_clientes_schema_fase7_seguridad_rls.sql` | Auditoría: evita auto-ascenso a admin, simulación falsa, restringe almacén/oficina. |
| `area_clientes_fase7_volumen_carga.sql` / `_limpieza.sql` | Carga/borrado de ~100 clientes sintéticos de prueba. |
| `area_clientes_schema_fase8_notificaciones.sql` | `notificaciones` y `notificaciones_destinatarios`. |
| `area_clientes_schema_fase9_chat_basico.sql` | `chat_mensajes`, `chat_lecturas`; `puede_ver_cliente_()`. |
| `area_clientes_schema_fase9b_chat_editar_citar.sql` | Editar/eliminar (baja lógica), citar. |
| `area_clientes_schema_fase9c_chat_imagenes.sql` | Imágenes en chat (bucket Storage `chat-adjuntos`). |
| `area_clientes_schema_fase9d_chat_audio.sql` | Audio en chat. |
| `area_clientes_schema_fase9e_chat_borrar_adjuntos.sql` | Borra archivo de Storage al eliminar mensaje. |
| `area_clientes_schema_fase10_editor_manual.sql` | `propuestas_pedido.editado_por_nombre`. |
| `area_clientes_schema_fase11_notificaciones_cliente.sql` | Notificaciones también al cliente. |
| `area_clientes_schema_fase12_bultos.sql` | `propuestas_pedido.bultos`. |
| `area_clientes_schema_fase13_revision_confirmacion.sql` | Estados `en_revision`/`confirmada`/`rechazada`; `fecha_estimada_entrega`; `pedido_historial_estados`, `registro_actividad`. |
| `area_clientes_schema_fase14_notas_internas.sql` | `comentario_interno` (nunca visible al cliente). |
| `area_clientes_schema_fase15_multiusuario_cliente.sql` | `profiles.cliente_id` (multiusuario por empresa). |
| `area_clientes_schema_fase16_personalizacion_comercial.sql` | `ver_precios`, `permite_pedidos_online`, `pedido_minimo_importe`, `condiciones_particulares`. |
| `area_clientes_schema_fase17_chat_ampliado.sql` | Documentos adjuntos, compartir pedido/referencia. |
| `area_clientes_schema_fase18_seguridad_accesos.sql` | `primer_acceso_en`/`ultimo_acceso_en`. |
| `area_clientes_schema_fase19_edicion_en_revision.sql` | Edita líneas también en `en_revision`; `pedido_historial_lineas`. |
| `area_clientes_schema_fase20_perfil_notificaciones.sql` | `profiles.notificaciones_email`. |
| `area_clientes_schema_fase21_notificaciones_granulares.sql` | `notificaciones_email_detalle` (jsonb); `configuracion_notificaciones` (fila única, kill-switch). |
| `area_clientes_schema_fase22_nombre_manual_en_historico.sql` | Nombre manual en histórico/actividad. |
| `area_clientes_schema_fase23_hojas_ruta.sql` | `hojas_ruta`, `hoja_ruta_lineas`. |
| `area_clientes_schema_fase24_hojas_ruta_baja_logica.sql` | `hojas_ruta.activo`. |
| `area_clientes_schema_fase25_pedido_unico_hoja_ruta.sql` | Trigger: un pedido no en 2 hojas activas a la vez. |
| `area_clientes_schema_fase26_backfill_cliente_id.sql` | Backfill de bug de Fase 15. |
| `area_clientes_schema_fase27_pedido_creado_por_staff.sql` | `creado_por_staff`/`_nombre`. |
| `area_clientes_schema_fase28_backfill_primer_acceso.sql` | Backfill de bug de activación por invitación. |
| `area_clientes_schema_fase29_comercial_pedido_y_permisos.sql` | `comercial_id` fijo al crear; endurecimiento de menú. |
| `area_clientes_schema_fase30_blindar_registro_acceso.sql` | Blinda `registrar_acceso_()`. |
| `area_clientes_schema_fase31_blindar_contrasena_invitacion.sql` | `contrasena_establecida` + `marcar_contrasena_establecida_()`. |
| `area_clientes_schema_fase32_condiciones_comerciales.sql` | Portes/transporte/gastos de envío; `clientes_descuento_familia`, `clientes_descuento_articulo`. |
| `area_clientes_schema_fase33_personal_almacen_y_transporte_propio.sql` | Transporte por defecto "propio"; tabla `personal_almacen`. |
| `area_clientes_schema_fase34_validacion_cliente_y_pedidos.sql` | `clientes.validado`/`validado_en`; `permite_pedidos_online` por defecto `false` hasta validar. |
| `area_clientes_schema_fase35_bloqueo_login.sql` | `intentos_login_fallidos` (RLS sin políticas — solo Edge Function con service_role). |
| `area_clientes_produccion_grants.sql` | Grants específicos de producción (no numerada por fase). |

El fichero `supabase/schema.sql` (y `02_fase2_vistas_agregadas.sql`, `03_fase3_centro_soluciones.sql`, `03_fase3_resumen_panel.sql`, `04_fase4_product_viewed.sql`, `04_fase4_vistas_centro_soluciones.sql`, `05_fase5_candidatas_ia_json.sql`) pertenecen al **proyecto de analítica del buscador de la web pública** (`search_events`, `search_event_products`) — mismo proyecto Supabase pero deliberadamente aislado del Área de Clientes (comentario explícito en `area_clientes_schema.sql:5-10`).

### 6.2. Vista de conjunto de todas las tablas (Área de Clientes)

| Tabla | Columnas principales |
|---|---|
| `profiles` | id (=auth.users.id), rol, nombre, apellidos, email, activo, cliente_id, primer_acceso_en, ultimo_acceso_en, contrasena_establecida, notificaciones_email, notificaciones_email_detalle (jsonb) |
| `clientes` | id, comercial_id, crm_id, empresa, teléfono/dirección, activo, familias_visibles/areas_visibles/productos_visibles (jsonb), modo_productos_visibles, descuento_pct, ultimo_acceso, ver_precios, permite_pedidos_online, pedido_minimo_importe, condiciones_particulares, portes_incluidos, transporte_tipo, transporte_minimo_gratis, gastos_envio, validado, validado_en |
| `clientes_descuento_familia` / `clientes_descuento_articulo` | cliente_id, familia/ref, descuento_pct |
| `solicitudes_acceso` | datos de contacto + comentario + atendida |
| `simulaciones_acceso` | comercial_id, cliente_id, cliente_email, iniciada_en |
| `propuestas_pedido` | id, cliente_id, comercial_id, estado (borrador/recibida/en_revision/confirmada/rechazada/en_preparacion/lista_para_enviar/en_reparto/entregada), notas, comentario_interno, transportista, numero_seguimiento, fecha_estimada_entrega, bultos, albaran, factura, confirmado_por/en, preparado_por/en, cerrado_por/en, entregado_por/en, actualizado_por, editado_por_nombre, creado_por_staff/_nombre |
| `propuesta_pedido_lineas` | id, propuesta_id, ref (texto, SIN FK), nombre, cantidad, precio_unitario, modo_compra, cantidad_envases, envase_*, notas, cantidad_confirmada, motivo_rectificacion |
| `pedido_historial_estados` | propuesta_id, estado_anterior/nuevo, cambiado_por, editado_por_nombre, cambiado_en |
| `pedido_historial_lineas` | histórico de cambios de producto dentro de un pedido |
| `registro_actividad` | tipo, propuesta_id, cliente_id, usuario_id, actor_id, detalle (jsonb) |
| `notificaciones` / `notificaciones_destinatarios` | aviso compartido + marca de "visto" por destinatario |
| `configuracion_notificaciones` | fila única: kill-switch general/clientes, detalle por acción |
| `chat_mensajes` | cliente_id, autor_id, autor_rol, texto, tipo (texto/imagen/audio/documento/pedido/referencia), adjunto_path/_nombre_original, cita_id, editado_en, eliminado_en, pedido_id |
| `chat_lecturas` | marca de lectura por usuario |
| `hojas_ruta` | fecha, nombre, repartidor_nombre, vehiculo, activo |
| `hoja_ruta_lineas` | hoja_ruta_id, orden, pedido_id, bultos, cliente_nombre, poblacion, numero_fra_alb, cobro, recogida |
| `personal_almacen` | nombre, numero_sage, activo |
| `intentos_login_fallidos` | email (PK), intentos, ultimo_intento_en, bloqueado_hasta, aviso_enviado_en |

**No existe ninguna tabla de productos en Supabase.** El catálogo vive solo como JSON generado desde el Google Sheet (sección 8). `propuesta_pedido_lineas.ref` referencia el producto como texto libre (sin FK, sin tabla de productos), igual que `search_event_products.product_ref` (`supabase/schema.sql:62-69`, comentario: "referencia real del catálogo — nunca se duplica nombre/marca/precio aquí"). `nombre` y `precio_unitario` en `propuesta_pedido_lineas` son una **foto** del catálogo en el momento de añadir la línea.

### 6.3. Consistencia del campo `ref`

- Google Sheet → columna `referencia` (productos sin referencia se descartan al exportar).
- `data/productos.json` (y su copia manual en `area-clientes/data/productos.json`) → exportado como `ref`.
- Supabase (`propuesta_pedido_lineas.ref`, `search_event_products.product_ref`) → `text` plano, sin FK ni constraint de formato.

La consistencia depende enteramente de que el frontend copie el `ref` tal cual venga del JSON/Apps Script al insertar la línea — consistente en la práctica por construcción del código, sin garantía a nivel de base de datos.

---

## 7. Edge Functions de Supabase (`supabase/functions/*`)

Exactamente 12:

| Función | Qué hace | Tabla(s) | Email (Brevo) |
|---|---|---|---|
| `alta-cliente` | Alta individual de cliente (Admin API de Auth + fila en `clientes`) | `profiles`, `clientes`, `configuracion_notificaciones` | Sí |
| `alta-usuario-interno` | Alta de usuario interno — solo administrador | `profiles` | Sí |
| `anadir-usuario-cliente` | Añade un usuario de acceso adicional a una empresa cliente ya existente | `profiles` (mismo `cliente_id`) | No visible en el código revisado |
| `chat-mensaje-email` | Avisa por correo de cada mensaje nuevo de chat (ambos sentidos) | `chat_mensajes` | Sí |
| `editar-cliente` | Edita ficha+perfil de un cliente existente (necesita service_role, RLS no deja a comercial/oficina tocar `profiles` de otro) | `profiles`, `clientes` | No |
| `importar-clientes` | Alta masiva desde CSV/Excel; nunca reenvía invitación si el email ya existe | `profiles`, `clientes` | Invitación de Auth solo en altas nuevas |
| `login-seguro` | Sustituye a `signInWithPassword()` directo; bloquea fuerza bruta, avisa a `eloyleon23@gmail.com` | `intentos_login_fallidos` | Sí (aviso de ataque) |
| `notificar-cambio-estado` | 5 tipos de aviso: en_preparacion, lista_para_enviar, en_reparto, entregada, solicitud_factura | `propuestas_pedido` | Sí |
| `notificar-cliente-activado` | Aviso cuando se activa "Permite hacer pedidos" | `clientes` | Sí |
| `notificar-pedido` | Aviso al enviar un pedido (borrador→recibida); tiene su propio `CONFIGURACION.md` con los secretos documentados | `propuestas_pedido` | Sí |
| `simular-acceso` | Magic-link de solo lectura para simular a un CLIENTE | `simulaciones_acceso` | No |
| `simular-acceso-interno` | Magic-link para simular a un usuario INTERNO, sesión real — solo administrador | `simulaciones_acceso` | No |

Todas usan `@supabase/supabase-js@2.45.4` vía esm.sh, CORS abierto, y el mismo patrón: token Bearer del llamante validado con `admin.auth.getUser(token)` + comprobación de `profiles.rol`.

Secretos de email compartidos entre funciones: `BREVO_API_KEY`, `PEDIDOS_EMAIL_REMITENTE`, `PEDIDOS_EMAIL_DESTINO`, `PEDIDOS_ACTIVAR_CLIENTES_REALES`, `PEDIDOS_EMAIL_PRUEBA_CLIENTE`, `AREA_CLIENTES_URL` (documentados en `supabase/functions/notificar-pedido/CONFIGURACION.md`).

Despliegue: automático vía GitHub Actions al hacer push (ver sección 11), o manual con `supabase functions deploy <nombre>`.

---

## 8. Google Sheet y Apps Script (web pública)

### 8.1. Google Sheet

SHEET_ID principal: `1T-MZUPPmhh_t4miezHVCfRCxVpWcxQgdZGNVvFeA_cw` (leído también vía variable de entorno `SHEET_ID` en GitHub Actions).

**Hojas**:
- **Productos** — hoja maestra de artículos.
- **FamiliaProductos** — niveles/orden de familia.
- **SubfamiliaProductos** — niveles/orden de subfamilia por familia.
- **Configuracion** — tabla clave/valor genérica (modo mantenimiento, interruptor IA, estado de sincronización CRM `crm_sync_*`, caducidad de avisos, etc.).
- **RegistroProductos** — hoja de entrada intermedia donde se vuelca el Excel exportado de Sage (manual o vía `email_sage/`), sobre la que corre `sincronizarRegistroProductos` antes de pasar a `Productos`.

**Columnas exactas leídas/usadas** (normalizadas por `generar_productos_json.py`): `referencia`, `nombre`, `area`, `tipologia` (exportado como "familia"), `subfamilia`, `imagen_drive_id` (valor especial `NO_TIENE_FOTO`), `oferta`, `mostrar_precio`, `precio_sin_iva`, `precio_con_iva`, `iva`, `fecha_registro`, `fecha_alta`, `fecha_baja`, `espacios_a_ocupar`, `imagen_validada`, `fecha_actualizacion_imagen`, `relacionados`, `relacionados_gestionado`, `ficha_url`, `grupo`, `info_adicional`, `envase_cantidad`, `envase_unidad`, `envase_tipo`, `marca` (exportado como "fabricante"), `incluir_en_catalogo`, `visible_usuario_normal`, `visible_usuario_profesional`. **No hay ninguna columna de stock.** El precio de mayor (`precio_mayor_sin_iva`/`precio_mayor_con_iva`) nunca se exporta al JSON estático — solo viaja en vivo vía Apps Script con PIN profesional válido.

Columnas del Excel que llega desde Sage/CRM (constante `COLUMNAS_CRM_EXCEL`): `CodigoEAN`, `DescripcionArticulo`, `PrecioMayorSinIVA`, `PrecioPublicoSinIVA`, `IVA`, `CodigoFamilia`, `Familia`, `FechaAlta`.

**Forma de lectura**: Python (`generar_productos_json.py`, `generar_catalogos.py`, `generar_catalogos_mayor.py`) usa export CSV público (`gviz/tq?tqx=out:csv&sheet=<nombre>`), sin autenticación — de ahí la salvaguarda del "efecto trinquete" (`data/productos_maximo_historico.json`, aborta si la lectura parece incompleta, tras un incidente real 24-26/11/2026). Apps Script usa acceso directo vía `SpreadsheetApp.openById(SHEET_ID)`.

### 8.2. `scripts/apps_script_trigger.js` — inventario de acciones (13.326 líneas)

Dos funciones de entrada del Web App:
- `doGet(e)` (`4293-4583`) — 13 acciones, todas de solo lectura.
- `doPost(e)` (`4586-4916`) — 57 acciones, de escritura/consulta privilegiada.

**A) Catálogo público / lectura (`doGet`, sin PIN salvo donde se indica)**:

| accion | qué hace | PIN |
|---|---|---|
| `obtener_mantenimiento` | estado on/off del modo mantenimiento por sección | no |
| `panel_config` | lista de botones del panel admin | no |
| `obtener_productos` | catálogo completo (o filtrado por `?refs=`) desde caché en Drive; decide en servidor si incluir precio de mayor y qué visibilidad aplicar | parcial |
| `obtener_campanas` | campañas de Escaparate OM | no |
| `obtener_temporadas` | productos de temporada | no |
| `obtener_propuesta` | lee una propuesta comercial compartida por enlace | no (a propósito) |
| `obtener_destacados` | sección Destacados + config activo/fecha fin | no |
| `obtener_soluciones` | Centro de Soluciones (guías) | no |
| `obtener_anuncios` | anuncios/recursos | no |
| `obtener_bloques_categorias` | bloques "Sigue explorando" | no |
| `estado_ia` | cuota de IA (Gemini) disponible | no |
| `obtener_catalogos` | manifiesto de catálogos PDF normales | no |
| `obtener_catalogos_mayor` | igual, catálogos al por mayor | sí (`verificarPinProfesional_`) |

**B) Gestión de producto (`doPost`)**: `actualizar_imagen`, `validar_imagen` (sin PIN, viene de la galería pública de validación), `actualizar_relacionados`, `actualizar_ficha_url`, `actualizar_info_adicional`, `actualizar_grupo_producto`, `actualizar_envase_producto`, `actualizar_subfamilia_producto`, `dar_baja_producto`, `reactivar_producto`, `deshabilitar_producto_catalogo`, `habilitar_producto_catalogo`, `actualizar_visibilidad_producto`, `marcar_sin_imagen` — todas PIN-protegidas excepto `validar_imagen`.

**C) Escaparate OM / campañas y temporadas**: `guardar_campana`, `actualizar_productos_campana`, `eliminar_campana`, `actualizar_imagen_campana`, `eliminar_imagen_campana`, `sugerir_categorias_campana_ia` (sin PIN), `guardar_temporada`, `actualizar_items_temporada`, `eliminar_temporada`.

**D) Propuestas comerciales / contacto / profesional (sin PIN por diseño)**: `guardar_propuesta`, `solicitar_codigo_profesional`, `enviar_contacto`, `validar_pin_profesional`.

**E) Destacados / Centro de Soluciones / Anuncios / Bloques categoría**: `guardar_config_destacados`, `guardar_destacado`, `eliminar_destacado`, `buscar_solucion_ia` (sin PIN), `guardar_solucion`, `eliminar_solucion`, `guardar_anuncio`, `actualizar_archivo_anuncio`, `eliminar_anuncio`, `guardar_bloque_categoria`, `eliminar_bloque_categoria`, `actualizar_imagen_bloque_contenido`, `eliminar_imagen_bloque_contenido`.

**F) Analítica interna**: `registrar_evento` (sin PIN), `reportar_error_interno` (sin PIN, manda email de alerta al admin), `obtener_resumen_analitica` (con PIN), `registrar_evento_juego` (sin PIN, minijuegos de `lab/`), `obtener_estadisticas_juegos` (con PIN).

**G) IA (buscador, sin PIN)**: `buscar_producto_ia`, `sugerir_complementarios_ia`.

**H) Sincronización de caché/catálogos (invocadas desde GitHub Actions/`scripts_ci`, sin PIN)**: `sincronizar_cache_completo`, `sincronizar_catalogos`, `sincronizar_catalogos_mayor`.

**I) Panel de administración móvil (con PIN)**: `panel_ejecutar`, `panel_buscar_producto`, `panel_guardar_producto`, `panel_validar_pin`.

**J) Aviso de sincronización pendiente desde el CRM (con PIN)**: `panel_crm_sync_estado`, `panel_crm_sync_toggle`, `panel_crm_sync_enviar_ahora`.

**Resumen de seguridad**: la mayoría de acciones de escritura/gestión están protegidas por `verificarPin_` (PANEL_PIN). Las de perfil profesional usan `PIN_PROFESIONAL`/`verificarPinProfesional_`. Quedan sin PIN deliberadamente: todo lo de solo lectura pública, analítica/eventos de cualquier visitante, IA pública, contacto/propuestas, y las tres acciones de sincronización invocadas por CI (se asume que solo el propio pipeline conoce la URL del Web App).

### 8.3. `scripts/productos.gs`

Proyecto/archivo distinto y mucho más pequeño (157 líneas) que `apps_script_trigger.js`; se despliega como Web App separado. Solo implementa `doPost` con una única acción (`validar_imagen`) que marca `imagen_validada='Sí'` y graba `fecha_actualizacion_imagen` en la hoja Productos, buscando la fila por `referencia`. Es, en esencia, una versión mínima/standalone de la misma acción `validar_imagen` que también existe en `apps_script_trigger.js` — no hay referencia cruzada entre ambos ficheros, no está claro si siguen desplegados ambos en paralelo o si es un prototipo anterior absorbido por el grande.

---

## 9. Sincronización con el ERP/CRM — Sage 200cloud

Sistema externo: **Sage 200cloud** (ERP/gestión comercial, base de datos SQL Server).

**Flujo real en producción** (vía correo, no webhook):
- Alguien exporta un listado de Sage y lo envía por correo (remitente `correo@orenciomatas.es`, asunto `Listado de productos actualizado`).
- Un trigger de Apps Script (`revisarCorreoListadoProductos`, cada 2h) busca ese correo vía `GmailApp.search`, procesa el Excel adjunto (columnas `COLUMNAS_CRM_EXCEL`), vuelca filas en `RegistroProductos`/`Productos`, y marca el hilo con la etiqueta `CRM-Listado-Procesado`.
- Protección contra ejecuciones solapadas (LockService + `crm_sync_hilo_en_curso`, TTL 3h) y aviso si pasan ≥7 días sin sincronizar (email al equipo; en fallos críticos, solo a Eloy vía `notificarErrorCriticoCRM_`).

No hay ningún `repository_dispatch` disparado **desde** Apps Script hacia GitHub en el código actual — los `repository_dispatch` que sí existen (`actualizar_zaphiro`, `enviar_catalogo_personalizado`, `generar_catalogos`, `generar_catalogos_mayor`, `generar_catalogo_comercial`) están preparados para dispararse desde fuera (futura integración), pero hoy solo se usan vía `workflow_dispatch` manual o cron.

**`email_sage/`**: automatización paralela/alternativa — en vez de pegar a mano el Excel en `RegistroProductos`, un Apps Script separado (`apps_script_email_registro_productos.js`) revisa el correo cada 30 min, filtrado por remitente exacto, vuelca el adjunto y dispara `sincronizarRegistroProductos`/`deshabilitarProductosSinFoto`. Cabo suelto pendiente documentado: `sincronizar_drive_sheet.py` actualiza `imagen_drive_id` pero no reactiva `incluir_en_catalogo`.

**`sage_sync/`**: fase exploratoria de sincronización **directa por SQL** con Sage 200cloud, en sustitución del correo. `explorar_esquema.py` es de solo lectura (usuario SQL Server con permiso `db_datareader` únicamente, credenciales en `credenciales_sage.json`, gitignored, nunca en el repo), ejecutado desde un equipo DENTRO de la red de la empresa (nunca GitHub Actions ni nube). Es la Fase 1 (explorar el esquema); la Fase 2 (sincronización periódica real SQL→Sheet) está pendiente del resultado de la Fase 1.

Conclusión: hay dos vías de integración CRM conviviendo (correo → Apps Script, y SQL directo en exploración), ambas junto al flujo manual tradicional de pegar el Excel a mano.

---

## 10. Brevo — gestión de correo

Servicio de email transaccional (API `https://api.brevo.com/v3/smtp/email`), usado en dos capas separadas:

**A) Apps Script (sitio principal)** — `BREVO_API_KEY` como Script Property (antes vivía en un `config.js` público del repo, se migró server-side por seguridad). Usos: formulario de contacto (`procesarEnviarContacto`), envío del código de acceso profesional (`solicitar_codigo_profesional`), catálogo PDF personalizado/comercial. Nota operativa: Brevo exige remitente verificado; hay que re-verificar si se edita la entrada en Brevo.

**B) Supabase Edge Functions (Área de Clientes)** — secreto `BREVO_API_KEY` compartido entre funciones (`Deno.env.get('BREVO_API_KEY')`). Funciones que envían correo: `alta-cliente`, `alta-usuario-interno`, `login-seguro` (alerta de seguridad), `notificar-cliente-activado`, `notificar-cambio-estado`, `notificar-pedido`, `chat-mensaje-email`.

**Flujos de email que pasan por Brevo**: contacto desde la web, solicitud de código profesional, envío de catálogo PDF personalizado/comercial, alta de cliente y de usuario interno, aviso de seguridad en login (Área de Clientes), activación de cliente/pedidos, cambio de estado de pedido y solicitud de factura, notificación de pedido nuevo (equipo/comercial/cliente), mensajes de chat reenviados por email.

**No pasa por Brevo**: los avisos de ataque/fuerza bruta de los PIN de la web pública y los errores críticos del CRM usan `MailApp.sendEmail` nativo de Apps Script (Gmail), no Brevo.

**Pendiente conocido** (`supabase/PRODUCCION.md`): configurar SMTP personalizado de Brevo en Supabase Auth (ambos proyectos, demo y producción) — el servicio de email integrado de Supabase Auth tiene un límite de pocas unidades/hora para invitaciones/recuperación de contraseña.

---

## 11. Entornos y despliegue

### 11.1. Los tres entornos

| Entorno | Rama | Dominio | Flags |
|---|---|---|---|
| **Preview** | `feature/area-clientes` | repo externo `eloyleon23/web-orencio-matas-preview` (GitHub Pages propio, sincronizado cada 15 min — no hay workflow local que lo dispare, vive fuera de este repo) | `OM_PREPRODUCCION=true`; Área de Clientes apunta siempre al Supabase demo |
| **Preproducción** | `main` | `eloyleon23.github.io/web-orencio-matas` (GitHub Pages) | `OM_PREPRODUCCION=true`; Área de Clientes apunta siempre al Supabase demo |
| **Producción** | ramas `release` / `release-area-clientes` (resultado de un build, no históricos incrementales) | IONOS — `orenciomatas.es` (web pública) y `clientes.orenciomatas.es` (Área de Clientes, subdominio **hermano**, nunca anidado) | `OM_PREPRODUCCION=false`; Área de Clientes apunta al Supabase de producción |

Importante: **preview y preproducción son indistinguibles en cuanto a flags** (ambos sirven el repo tal cual, `OM_PREPRODUCCION=true`) — la única copia con administración desactivada es la de IONOS.

### 11.2. `scripts_ci/preparar_build_ionos.py` — diferencias preproducción vs. producción (sitio principal)

Se ejecuta en `preparar-release-ionos.yml`, partiendo de `main`, publicando en la rama `release` (nunca toca `main`). Transformaciones que SOLO ocurren en esta build:

1. **Exclusión de archivos/carpetas**: `.git`, `.github`, `.nojekyll`, `imagenes_tool`, `email_sage`, `sage_sync`, `scripts`, `scripts_ci`, `docs`, `prompts`, `components`, `design`, `panel_admin.html`, `homepage-tailwind.html`, `zaphiro_config.json`, `marcas_dominios.json`, `requirements.txt`, `CLAUDE.md`, y **`area-clientes` completo** (excluido explícitamente por seguridad — tiene su propio pipeline/dominio/Supabase).
2. **Exclusión parcial**: solo `data/catalogos` (PDFs); el resto de `data/` (JSON de productos) sí se publica.
3. **`desactivar_entorno_preproduccion()`**: cambia `window.OM_PREPRODUCCION = true` → `false` en la copia de `assets/js/entorno.js`. Falla en seco si no encuentra el patrón exacto.
4. **`apuntar_enlaces_area_clientes_a_produccion()`**: en todos los `.html` de la copia, sustituye el prefijo de preview del Área de Clientes por `https://clientes.orenciomatas.es/`. Falla en seco si no encuentra ninguna ocurrencia.
5. **Red de seguridad**: tras copiar todo, vuelve a comprobar que `area-clientes/` NO llegó a la salida — aborta el build si aparece.
6. **`.htaccess` generado desde cero** (solo existe en IONOS): fuerza HTTPS, redirige `/buscador.html`→`/` (301), `/defaultsite`→raíz, `Cache-Control: no-cache, must-revalidate` en `.html`/`.json`, compresión gzip vía `mod_deflate` — IONOS no comprime nada por defecto (a diferencia de GitHub Pages); `productos.json` pasaba de 4.4MB a ~540KB comprimido.
7. **`defaultsite/index.html`** con meta-refresh a `/`, fallback si `.htaccess` no se lee.
8. **`publicar_marcas_dominios()`**: copia solo `imagenes_tool/marcas_dominios.json` para que "Marcas más buscadas" funcione en IONOS, aunque el resto de `imagenes_tool/` esté excluido.

Nada de esto toca `window.SUPABASE_URL`/`SUPABASE_ANON_KEY` del sitio principal (analítica de búsquedas, `index.html:9815-9816`) — ese proyecto (`ptuwaqfrphmsmaadedta`) es el **mismo** en preproducción y en IONOS/producción; no hay separación demo/producción para ese Supabase.

### 11.3. `scripts_ci/preparar_build_ionos_area_clientes.py`

Pipeline hermano, mucho más simple: copia `area-clientes/` tal cual (sin exclusiones) y SOLO reescribe `area-clientes/assets/entorno.js`, cambiando `SUPABASE_URL`/`SUPABASE_ANON_KEY` del proyecto demo (`ptuwaqfrphmsmaadedta`) al de producción (`xexdfyvrtrbctzcioogs`). Falla en seco si el patrón no aparece; comprueba al final que la copia ya no contiene el ref de demo. Se ejecuta en `preparar-release-ionos-area-clientes.yml` partiendo de `feature/area-clientes`, publicando en `release-area-clientes`.

### 11.4. Detección de entorno en tiempo de ejecución

- `window.URL_AREA_CLIENTES_` (`index.html:9763-9775`) detecta el entorno por `window.location.hostname`/`pathname` en tiempo de ejecución (no en build): `orenciomatas.es`→producción; ruta `/web-orencio-matas-preview/`→preview; ruta `/web-orencio-matas/`→preproducción; cualquier otro caso (local/`file://`)→cae a preproducción por defecto. Corrige un bug real (16/12/2026): el enlace al Área de Clientes estaba fijo a la URL de preview en todos los entornos.
- `verificarTokenAreaClientes_` (Apps Script, `12278-12281`): valida el token de sesión del Área de Clientes probando PRIMERO contra demo y, si falla, contra producción (lista `SUPABASE_PROYECTOS_AREA_CLIENTES_` con ambos) — corrige un bug real visto en producción el 3/12/2026, donde cualquier sesión de producción fallaba la validación del precio de mayor.

### 11.5. Entornos de Supabase

**Proyectos distintos** solo para el Área de Clientes (no para el sitio principal):
- **Demo/preproducción**: `ptuwaqfrphmsmaadedta`. Usado por el Área de Clientes en `feature/area-clientes`, y también por la analítica/Centro de Soluciones del sitio principal en **todos** los entornos (incluida IONOS).
- **Producción (Área de Clientes)**: `xexdfyvrtrbctzcioogs`, creado el 28/11/2026 a petición explícita del usuario "para tener un modelo de datos propio y no desarrollar nunca directamente contra producción".
- Workflows: `desplegar-supabase-functions.yml` (`supabase link --project-ref ptuwaqfrphmsmaadedta`, secreto `SUPABASE_ACCESS_TOKEN`); `desplegar-supabase-functions-produccion.yml` (`xexdfyvrtrbctzcioogs`, secreto distinto `SUPABASE_ACCESS_TOKEN_PRODUCCION`, solo manual).
- Riesgo pendiente documentado (`supabase/PRODUCCION.md:110-149`): ambos proyectos usan el email integrado de Supabase Auth (límite bajo) — falta SMTP personalizado de Brevo en ambos.

### 11.6. Todos los workflows de GitHub Actions — 16 ficheros (15 activos + 1 `.disabled`)

| # | Archivo | Trigger | Qué hace |
|---|---|---|---|
| 1 | `actualizar_zaphiro.yml` | `repository_dispatch[actualizar_zaphiro]`, `workflow_dispatch`, cron mensual (`0 8 1 * *`) | Actualiza catálogo de Zaphiro (proveedor externo) |
| 2 | `backup-supabase.yml` | cron diario (`21 3 * * *`), `workflow_dispatch` | Backup cifrado (pg_dump + GPG) del Área de Clientes |
| 3 | `deploy-pages.yml` | push a `main`, `workflow_dispatch` | Despliega GitHub Pages (preproducción); `timeout-minutes: 10`; debounce de 8s para agrupar ráfagas de commits |
| 4 | `deploy-pages.yml.disabled` | (igual, pero desactivado) | Versión legacy sustituida |
| 5 | `desplegar-ionos-area-clientes.yml` | `workflow_dispatch` | Sube `release-area-clientes` a IONOS (subdominio Área de Clientes) |
| 6 | `desplegar-ionos.yml` | `workflow_dispatch` | Publica `release` (lftp) al espacio web principal de IONOS |
| 7 | `desplegar-supabase-functions-produccion.yml` | `workflow_dispatch` (solo manual) | Despliega Edge Functions al proyecto Supabase de PRODUCCIÓN |
| 8 | `desplegar-supabase-functions.yml` | push a `feature/area-clientes` (paths filtrados), `workflow_dispatch` | Despliega Edge Functions al proyecto Supabase demo |
| 9 | `enviar_catalogo_personalizado.yml` | `repository_dispatch[enviar_catalogo_personalizado]`, `workflow_dispatch` | Genera PDF personalizado filtrado y lo envía por email (Brevo) |
| 10 | `generar_catalogo_comercial.yml` | `workflow_dispatch`, `repository_dispatch[generar_catalogo_comercial]` | Genera el catálogo comercial "folleto" de talleres |
| 11 | `generar_catalogos.yml` | `repository_dispatch[generar_catalogos]`, `workflow_dispatch` | Genera los 4 catálogos PDF normales por área |
| 12 | `generar_catalogos_mayor.yml` | `repository_dispatch[generar_catalogos_mayor]`, `workflow_dispatch` | Igual, con precio al por mayor |
| 13 | `generar_productos_json.yml` | `workflow_dispatch`, `repository_dispatch[generar_productos_json]`, cron horario (`0 * * * *`) | Regenera `data/productos.json` desde el Sheet |
| 14 | `generar_sitemap.yml` | `workflow_dispatch`, cron semanal (lunes `0 5 * * 1`) | Regenera `sitemap.xml` |
| 15 | `preparar-release-ionos-area-clientes.yml` | `workflow_dispatch` | Prepara/etiqueta release de producción del Área de Clientes (sin desplegar) |
| 16 | `preparar-release-ionos.yml` | `workflow_dispatch` | Prepara/etiqueta release "pública parcial" del sitio principal (sin desplegar) |

Notas: las ramas `release`/`release-area-clientes` se **resetean por completo** en cada ejecución de `preparar-release-ionos*.yml` (no son históricos incrementales); el historial de versiones vive en tags (`ionos-vX.Y.Z` / `ionos-area-clientes-vX.Y.Z`). `desplegar-ionos.yml`/`desplegar-ionos-area-clientes.yml` son totalmente genéricos: solo publican por SFTP lo que ya esté en la rama de release, permitiendo re-publicar sin regenerar.

### 11.7. Secretos de GitHub Actions (solo nombres)

`SHEET_ID`, `DRIVE_API_KEY`, `BREVO_API_KEY`, `GITHUB_TOKEN` (automático, dispara otro workflow vía API tras commit, evita bucles), `IONOS_SFTP_USER`/`_HOST`/`_PORT`/`_PASSWORD` (compartidas entre sitio principal y Área de Clientes), `IONOS_SFTP_DIR` (sitio principal), `IONOS_SFTP_DIR_AREA_CLIENTES` (directorio hermano), `SUPABASE_ACCESS_TOKEN` (demo), `SUPABASE_ACCESS_TOKEN_PRODUCCION` (producción, deliberadamente distinto), `SUPABASE_DB_URL` (backup diario), `BACKUP_GPG_PASSPHRASE`.

### 11.8. Documentación de despliegue ya existente

- `supabase/PRODUCCION.md` — el documento más completo sobre el despliegue del Área de Clientes a producción: checklist de puesta en marcha, bitácora de rondas con fechas y resultados, explicación del directorio hermano en IONOS, pendiente de SMTP.
- `supabase/BACKUPS.md` — cómo obtener `SUPABASE_DB_URL`/`BACKUP_GPG_PASSPHRASE` y política de retención.
- `docs/area-clientes/PLAN.md` — plan de desarrollo por fases, confirma el repo externo de preview y su sync cada 15 min, estado de la puesta en producción.
- `docs/informe_desarrollo_web_fase_3/4/5.md` — bitácoras de features con menciones puntuales a despliegue, no documentación de arquitectura.
- `supabase/functions/notificar-pedido/CONFIGURACION.md` — variables de entorno de esa Edge Function.
- No existe un documento único que centralice todo el proceso de despliegue — la información vive repartida entre comentarios extensos en cada workflow/script y `supabase/PRODUCCION.md`.

---

## 12. Generación de catálogos comerciales PDF

- **`scripts/generar_catalogos.py` / `generar_catalogos_mayor.py`**: catálogos PDF "de producto" por área (droguería, perfumería, pinturas, talleres), leyendo Sheets + imágenes de Drive vía reportlab; la variante "mayor" muestra precio al por mayor con aviso en cada página, archivos con sufijo `_mayor`, generados y publicados por separado.
- **`scripts/generar_catalogo_comercial.py` + paquete `scripts/catalogo_comercial/`** (`modelo.py`, `validacion.py`, `reglas_comerciales.py`, `campanas.py`, `composicion.py`, `layout_engine.py`, `layout_flyer.py`, `render_pdf.py`, `imagenes.py`): motor distinto, "folleto comercial" editorial (talleres/carrocería), pipeline validación→precios/ofertas→tema de campaña→composición→render PDF. Fase 1 (actual) usa un set de prueba estático de 22 productos (`data/catalogo_comercial_prueba/productos_prueba.json`) y sube el PDF solo como artefacto (sin publicar). Fase 2 (preparada, no activa) recibiría productos reales vía `repository_dispatch` desde Apps Script.
- **Publicación**: catálogos normales/mayor se publican como assets de un **Release de GitHub** y se replican en **Google Drive** (vía `sincronizar_catalogos_drive.py`/`sincronizar_catalogos_mayor_drive.py`, acción `sincronizar_catalogos[_mayor]` en Apps Script) para que la web los enlace sin depender de ningún despliegue.
- **Pendiente acordado con el usuario** (ver documento de análisis de stock): cuando se implemente el stock, estos catálogos PDF deberán excluir los productos sin stock disponible — el grid online (Área de Clientes y web pública) no se filtra, solo estos PDFs.

### 12.1. Scripts de `scripts_ci/` — listado completo (6 ficheros)

- `generar_sitemap.py` — reconstruye `sitemap.xml` entero (páginas estáticas + fichas del Centro de Soluciones leídas en vivo del endpoint `obtener_soluciones`).
- `preparar_build_ionos.py` — build de producción del sitio principal (sección 11.2).
- `preparar_build_ionos_area_clientes.py` — build de producción del Área de Clientes (sección 11.3).
- `sincronizar_cache_drive.py` — envía `data/productos.json` al Web App de Apps Script (`accion: sincronizar_cache_completo`) para sobrescribir la caché en Drive que sirve el buscador directamente.
- `sincronizar_catalogos_drive.py` — tras publicar catálogos PDF como assets de Release, avisa al Web App con las URLs para que las descargue a Drive con ID fijo.
- `sincronizar_catalogos_mayor_drive.py` — variante para catálogos al por mayor.

---

## 13. Documentación ya existente en el repo (referencias)

- `docs/PRD.md` — documento fundacional, desfasado (habla de WordPress/Elementor; la implementación real es HTML/JS estático + Apps Script + Supabase). Útil solo para branding/paleta corporativa (`--primary-black #0f1115`, `--primary-red #e52323`, etc.) y objetivos de negocio originales.
- `docs/area-clientes/PLAN.md` — plan de fases completo del Área de Clientes.
- `docs/INSTRUCCIONES_CATALOGO_PERSONALIZADO.md` — envío de catálogos filtrados por email vía Brevo + GitHub Actions.
- `docs/INSTRUCCIONES_REPORTAR_IMAGEN.md` — flujo de reporte de imagen incorrecta.
- `docs/informe_desarrollo_web_fase_1..5.md/pdf` — histórico de entregas al cliente por fases.
- `docs/sistema-diseno.md`, `design/design-system.md` — paleta y principios visuales.
- `supabase/PRODUCCION.md`, `supabase/BACKUPS.md` — ver sección 11.8.
- `contexto_proyecto_om_02092026.md`, `contexto_centro_soluciones_22082026.md`/`_23082026.md`, `contexto_catalogo_comercial_talleres.md` — documentos de contexto de sesiones anteriores de Claude, en la raíz del repo.
- `email_sage/README.md`, `imagenes_tool/README.md` + `GUIA_BUSQUEDA_IMAGENES.md`, `relacionados_tool/README.md`, `sage_sync/README.md` — documentación de las herramientas respectivas.
- `supabase/functions/notificar-pedido/CONFIGURACION.md` — variables de entorno de esa función.

---

## 14. Huecos y observaciones conocidas (para no repetir investigación)

- **No hay ningún campo de stock** en ningún punto de la cadena de productos (Sheet, JSON, Supabase) — ver `docs/analisis_stock_productos_2026-12-19.md` para el análisis y la propuesta completa.
- **No existe ninguna tabla de productos en Supabase** — el catálogo vive solo como JSON generado desde el Sheet; cualquier tabla nueva que referencie productos debe hacerlo por `ref` (texto), sin FK, siguiendo la convención ya usada.
- **`area-clientes/data/productos.json` es una copia manual**, no sincronizada por ningún workflow — hay que refrescarla a mano copiando de nuevo `data/productos.json` de la raíz.
- **El icono "ver contraseña" (`activarVerContrasena_`) solo está cableado en 2 páginas** del Área de Clientes (`index.html` login y `establecer-contrasena.html`) — no existe en ninguna otra página, aunque la utilidad es compartida y reutilizable.
- **No hay generación de PDF de pedido desde el lado cliente** (`propuesta.html`/`mis-pedidos.html`) — solo desde gestión.
- **No existe carpeta `supabase/migrations/`** — el esquema se gestiona como SQL numerado por fase, pegado a mano en el SQL Editor de Supabase.
- **`scripts/productos.gs` y la acción `validar_imagen` de `apps_script_trigger.js` se solapan** — no está claro si ambos despliegues siguen coexistiendo o si uno es un prototipo ya absorbido.
- **`src/js/config-buscador.js`** tuvo históricamente un token de GitHub expuesto — no confirmado si el directorio `src/` (prototipo) sigue en uso real.
- **Pendiente de SMTP personalizado de Brevo en Supabase Auth** (ambos proyectos, demo y producción) — el servicio de email integrado de Supabase Auth tiene un límite bajo para invitaciones/recuperación de contraseña.
- **No hay ningún `CLAUDE.md`** en el repositorio.

---

## 15. Documentos relacionados

- `docs/analisis_stock_productos_2026-12-19.md` — análisis y propuesta de diseño para la gestión de stock de productos (pendiente de implementar, aclaraciones del usuario ya incorporadas).
