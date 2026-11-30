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

## Pendiente antes de pasar a producción (añadido 30/11/2026, tras los Bloques 1-8 de endurecimiento)

Desde el volcado del 28/11/2026, en demo (`ptuwaqfrphmsmaadedta`, ya
verificado y en uso real) se han aplicado 5 migraciones más que este
proyecto de producción todavía no tiene, más 4 Edge Functions
modificadas. Nada de esto se ha tocado aún aquí — lo hace Eloy cuando
decida pasar esta ronda de cambios a producción, tras su propia batida
de validaciones en demo.

- [ ] **SQL pendiente** — pegar en el SQL Editor de este proyecto,
      en este orden exacto (cada uno es idempotente, igual que los ya
      aplicados):
      1. `area_clientes_schema_fase14_notas_internas.sql`
      2. `area_clientes_schema_fase15_multiusuario_cliente.sql`
      3. `area_clientes_schema_fase16_personalizacion_comercial.sql`
      4. `area_clientes_schema_fase17_chat_ampliado.sql`
      5. `area_clientes_schema_fase18_seguridad_accesos.sql`
- [ ] **Re-desplegar las Edge Functions** — lanzar de nuevo (a mano,
      igual que la primera vez) el workflow "Desplegar Edge Functions
      de Supabase (Área de Clientes) — PRODUCCIÓN": despliega TODAS las
      funciones desde `feature/area-clientes`, así que basta con
      relanzarlo entero (no hace falta ir función por función). Hay 4
      con cambios desde el 28/11: `anadir-usuario-cliente`,
      `editar-cliente`, `notificar-cambio-estado`, `simular-acceso`.
- [ ] **Frontend a IONOS** — una vez lo anterior esté hecho y
      verificado, seguir el checklist de la sección siguiente
      ("Preparar release…" + "Desplegar release…").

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
