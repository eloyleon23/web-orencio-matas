// ── Configuración de entorno — Área de Clientes ──
//
// ÚNICO punto de verdad sobre A QUÉ PROYECTO DE SUPABASE habla el Área
// de Clientes: demo/preproducción (este archivo, tal cual vive en el
// repositorio) o producción (la copia que se sube a IONOS, en su
// propio subdominio — ver supabase/PRODUCCION.md). Nunca se hardcodea
// la URL/clave en supabase-client.js ni en ninguna otra página — todas
// leen window.SUPABASE_URL/SUPABASE_ANON_KEY, que define ÚNICAMENTE
// este archivo.
//
// El script que prepara la copia de producción para IONOS
// (scripts_ci/preparar_build_ionos_area_clientes.py) cambia estas DOS
// líneas en su copia de salida al proyecto de producción — nada más
// en toda el área de clientes necesita tocarse para que apunte a
// producción. El repositorio (rama feature/area-clientes) se queda
// SIEMPRE con los valores de DEMO — así cualquier cosa que se pruebe
// en preproducción (GitHub Pages) jamás puede llegar a tocar la base
// de datos de producción, pase lo que pase.
//
// Cargar este script SIEMPRE antes que assets/supabase-client.js, en
// TODAS las páginas del área de clientes.
window.SUPABASE_URL = 'https://ptuwaqfrphmsmaadedta.supabase.co';
window.SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB0dXdhcWZycGhtc21hYWRlZHRhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA4NzYwOTEsImV4cCI6MjEwNjQ1MjA5MX0.-NgRcVCBe0JGIt7FqGGAXhtgQicsoM2rGsePGdATA1k';
