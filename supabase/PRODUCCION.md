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

## Lo que queda pendiente, fuera de esta nota

Cuándo y cómo el FRONTEND del Área de Clientes empieza a apuntar a este
proyecto en vez de al de demo (sustituir
`area-clientes/assets/supabase-client.js` en la build de
producción/IONOS, de forma análoga a `assets/js/entorno.js` para el
catálogo) es una decisión todavía no tomada — depende de cuándo se
decida llevar `feature/area-clientes` a producción de verdad. Esta nota
solo deja listo el backend (base de datos + Edge Functions) para
cuando llegue ese momento.
