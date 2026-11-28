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

- [ ] **SQL aplicado**, en este orden (son la concatenación de las 21
      migraciones ya aplicadas en demo a fecha de esta nota, partidas
      en 3 porque el tipo `rol_area_clientes` no existe todavía en un
      proyecto nuevo y el valor 'oficina' no se puede añadir y usar en
      la misma transacción):
      1. `produccion_paquete_1_base.sql` — esquema base, hasta justo
         antes de que exista el rol "oficina".
      2. `produccion_paquete_2_enum.sql` — SOLO añade el valor
         'oficina' al enum. Él solo.
      3. `produccion_paquete_3_resto.sql` — todo lo que falta.
- [ ] **Secretos de las Edge Functions** (Edge Functions → Secrets, en
      ESTE proyecto — completamente independientes de los de demo):
      `BREVO_API_KEY`, `PEDIDOS_EMAIL_REMITENTE`,
      `PEDIDOS_EMAIL_DESTINO` (el correo real de gestión, no uno de
      pruebas), `PEDIDOS_ACTIVAR_CLIENTES_REALES=true` (al revés que en
      demo), `AREA_CLIENTES_URL` (pendiente hasta tener el dominio
      definitivo).
- [ ] **Token de acceso**: generado en
      https://supabase.com/dashboard/account/tokens, limitado a este
      proyecto, añadido como secreto de GitHub
      `SUPABASE_ACCESS_TOKEN_PRODUCCION` (nunca el mismo token que el
      de demo).
- [ ] Una vez los tres anteriores estén hechos: lanzar a mano el
      workflow **"Desplegar Edge Functions de Supabase (Área de
      Clientes) — PRODUCCIÓN"** desde la pestaña Actions (nunca se
      dispara solo).

## Lo que queda pendiente, fuera de esta nota

Cuándo y cómo el FRONTEND del Área de Clientes empieza a apuntar a este
proyecto en vez de al de demo (sustituir
`area-clientes/assets/supabase-client.js` en la build de
producción/IONOS, de forma análoga a `assets/js/entorno.js` para el
catálogo) es una decisión todavía no tomada — depende de cuándo se
decida llevar `feature/area-clientes` a producción de verdad. Esta nota
solo deja listo el backend (base de datos + Edge Functions) para
cuando llegue ese momento.
