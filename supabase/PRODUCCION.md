# Área de Clientes — proyecto de Supabase de PRODUCCIÓN

Separado del proyecto de demo/preproducción (`ptuwaqfrphmsmaadedta`, el
que se usa en `feature/area-clientes` + el preview) a petición de Eloy
(28/11/2026): un modelo de datos propio para no desarrollar nunca
directamente contra producción.

## Datos del proyecto

- **Project ref:** `xexdfyvrtrbctzcioogs`
- **URL:** `https://xexdfyvrtrbctzcioogs.supabase.co`
- **anon / publishable key** (pública, segura de usar en el frontend):
  `sb_publishable_RC_TURQu-JTW1mTSKkl5iQ_4aZ-DlGM`

Ninguno de estos dos valores es secreto — son los que el navegador del
cliente final necesitaría para hablar con este proyecto, igual que ya
pasa con los de demo en `area-clientes/assets/supabase-client.js`.

## Checklist de puesta en marcha (ver conversación del 28/11/2026)

- [x] **SQL aplicado** (los 3 paquetes, en orden) — verificado el
      28/11/2026 comparando `GET /rest/v1/clientes` con la anon key
      contra demo y contra este proyecto: al principio este devolvía
      `42501 permission denied` (faltaba el GRANT base de
      anon/authenticated sobre `public`, ver
      `area_clientes_produccion_grants.sql`, también ya aplicado);
      tras corregirlo, ambos devuelven `200 []` igual.
      ⚠️ **Este volcado es de fecha 28/11/2026 — desde entonces se han
      añadido 5 migraciones más en demo (ver la sección siguiente) que
      este proyecto todavía NO tiene.**
- [x] **Secretos de las Edge Functions** puestos (28/11/2026):
      `BREVO_API_KEY`, `PEDIDOS_EMAIL_REMITENTE`, `PEDIDOS_EMAIL_DESTINO`,
      `PEDIDOS_ACTIVAR_CLIENTES_REALES=true`. `AREA_CLIENTES_URL`
      queda sin definir a propósito (ver más abajo) — nunca pongas ahí
      el texto "none" ni nada parecido: el código comprueba si la
      variable está vacía/sin definir, no si vale la palabra "none";
      con ese valor el botón del correo saldría con un enlace roto en
      vez de omitirse.
- [x] **Token de acceso**: generado en
      https://supabase.com/dashboard/account/tokens, limitado a este
      proyecto (Edge Functions: Read-write; Project Settings/API
      Keys/API Key Secrets: Read), añadido como secreto de GitHub
      `SUPABASE_ACCESS_TOKEN_PRODUCCION`.
- [x] **Edge Functions desplegadas** — workflow "Desplegar Edge
      Functions de Supabase (Área de Clientes) — PRODUCCIÓN" lanzado a
      mano el 28/11/2026, `conclusion: success` (run #2; el #1 había
      fallado por faltarle el permiso de lectura de Edge Functions al
      primer token, ya corregido).

## Ronda del 30/11–1/12/2026 (Bloques 1-8 de endurecimiento + ayuda + diagrama de estados) — ✅ en producción

Desde el volcado del 28/11/2026 se habían acumulado en demo
(`ptuwaqfrphmsmaadedta`) 5 migraciones más, 4 Edge Functions
modificadas y toda la ronda de cambios de esta conversación (ayuda
guiada, protección de cambios sin guardar en el flujo de estados,
multi-select de estados, calendario con modal e iconos por estado,
diagrama de estados del pedido, vista previa de etiquetas…). Tras la
validación de Eloy en demo, pasado a producción el 1/12/2026:

- [x] **SQL** — las 5 migraciones pendientes, aplicadas por Eloy a
      mano en el SQL Editor de este proyecto (fase14 a fase18).
- [x] **Edge Functions re-desplegadas** — workflow "Desplegar Edge
      Functions de Supabase (Área de Clientes) — PRODUCCIÓN" relanzado
      el 1/12/2026 desde `feature/area-clientes`, `conclusion: success`.
- [x] **Frontend a IONOS** — "Preparar release del Área de Clientes
      para IONOS" + "Desplegar release del Área de Clientes en IONOS
      (SFTP)", ambos `conclusion: success` el 1/12/2026. Verificado
      `https://clientes.orenciomatas.es/` (login visible, sin errores
      de consola, `assets/entorno.js` apuntando al proyecto de
      producción).

No hace falta ningún secreto ni token nuevo para esto — los de este
proyecto (SQL, Edge Functions, SFTP) ya están puestos desde el primer
despliegue.

## Frontend — subdominio propio en IONOS (✅ montado el 28/11/2026)

`clientes.orenciomatas.es`, como carpeta "area_clientes" HERMANA de la
del dominio principal en el mismo espacio web (nunca anidada dentro de
ella — el despliegue del sitio principal hace `mirror -R` con borrado
de SU carpeta; si el área de clientes estuviera dentro, un despliegue
normal de la web la borraría entera sin querer).

- `area-clientes/assets/entorno.js` — ÚNICO punto de verdad de a qué
  proyecto de Supabase habla el frontend. El repositorio
  (`feature/area-clientes`) se queda siempre con los valores de DEMO.
- `scripts_ci/preparar_build_ionos_area_clientes.py` — genera la copia
  de PRODUCCIÓN, cambiando esas dos líneas al proyecto de arriba.
  Falla en seco si algo no cuadra (nunca publica en silencio apuntando
  a demo).
- `scripts_ci/preparar_build_ionos.py` (el del sitio PRINCIPAL) excluye
  `area-clientes/` explícitamente, con una comprobación que aborta el
  build si alguna vez se colara — así nunca puede publicarse por
  accidente bajo el dominio principal.
- Workflows (en `main`, disparo solo manual):
  **"Preparar release del Área de Clientes para IONOS"** (genera la
  rama `release-area-clientes` desde `feature/area-clientes`) y
  **"Desplegar release del Área de Clientes en IONOS (SFTP)"** (la sube).

### Checklist pendiente para el primer despliegue real

- [ ] Añadir el secreto de GitHub `IONOS_SFTP_DIR_AREA_CLIENTES` con la
      ruta exacta de la carpeta "area_clientes" que te haya dado IONOS
      (las demás credenciales SFTP —usuario/host/puerto/contraseña—
      son las mismas que ya usa el sitio principal, mismo espacio web).
- [ ] Lanzar "Preparar release del Área de Clientes para IONOS".
- [ ] Lanzar "Desplegar release del Área de Clientes en IONOS (SFTP)".
- [ ] Comprobar `https://clientes.orenciomatas.es/` en el navegador.

## ⚠️ Pendiente urgente (3/12/2026): SMTP personalizado en Auth

Error visto en producción al dar de alta un usuario interno: **"No se
ha podido crear el usuario: email rate limit exceeded"**.

Causa: `alta-cliente`, `alta-usuario-interno`, `anadir-usuario-cliente`
e `importar-clientes` usan `admin.auth.admin.inviteUserByEmail(...)` —
y `clientes.html`/`usuarios.html` usan `auth.resetPasswordForEmail(...)`
para "olvidé mi contraseña". Los dos pasan por el envío de correo
**integrado de Supabase Auth (GoTrue)**, que es un servicio compartido
entre todos los proyectos de Supabase pensado solo para pruebas — límite
de pocas unidades por hora, muy por debajo de lo que necesita un alta
real de usuarios. Esto es independiente de Brevo/`PEDIDOS_EMAIL_*`: esos
secretos solo los usa el aviso interno (`avisarAltaUsuario_`/
`avisarAltaCliente_`), nunca el correo de invitación/recuperación en sí,
que siempre sale por el servicio integrado de Supabase mientras no se
configure lo de abajo.

**Solución: dar de alta un SMTP personalizado en Auth** (quita el límite
por completo), en AMBOS proyectos — demo/preprod (`ptuwaqfrphmsmaadedta`)
y producción (`xexdfyvrtrbctzcioogs`):

1. Panel de Supabase del proyecto → **Authentication → Settings → SMTP
   Settings** (a veces aparece como "Enable Custom SMTP").
2. Activar y rellenar con las credenciales **SMTP** de Brevo (OJO: no es
   la misma `BREVO_API_KEY` de las Edge Functions — es la clave SMTP, en
   Brevo: **Configuración de la cuenta → SMTP y API → pestaña SMTP**):
   - **Host:** `smtp-relay.brevo.com`
   - **Port:** `587`
   - **Username:** el login SMTP que muestra Brevo (normalmente el email
     de la cuenta de Brevo).
   - **Password:** la clave SMTP de Brevo (se genera/ve en esa misma
     pantalla, distinta de la API key).
   - **Sender email:** `pedidos@clientes.orenciomatas.es` (ya verificado
     en Brevo el 3/12/2026) — en demo puede ser esa misma u otra que
     también esté verificada.
   - **Sender name:** `Orencio Matas y Hnos — Área de Clientes`.
3. Guardar. No hace falta redesplegar nada — Auth lo usa de inmediato
   para cualquier `inviteUserByEmail`/`resetPasswordForEmail` posterior.
4. Repetir los pasos 1-3 en el otro proyecto.
