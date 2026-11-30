#!/usr/bin/env python3
"""
Prepara una copia de PRODUCCIÓN del Área de Clientes para subir a IONOS,
en su propio subdominio — completamente aparte del sitio principal (ver
scripts_ci/preparar_build_ionos.py, que explícitamente EXCLUYE
area-clientes/ de su propia copia de salida, por seguridad).

No toca los archivos originales del repositorio — todo se hace sobre una
copia en un directorio de salida aparte.

    python3 scripts_ci/preparar_build_ionos_area_clientes.py --origen . --salida ionos_build_area_clientes

Lo único que cambia entre la copia de demo/preproducción (GitHub Pages,
rama feature/area-clientes tal cual) y esta copia de producción es
assets/entorno.js — ahí vive el ÚNICO punto de verdad de a qué proyecto
de Supabase habla el Área de Clientes (ver ese archivo y
supabase/PRODUCCION.md). Nada más debería necesitar cambiar nunca entre
ambos entornos.
"""
import argparse
import re
import shutil
from pathlib import Path

# Mismos valores que supabase/PRODUCCION.md — ÚNICA fuente de verdad de
# cuál es el proyecto de producción. Si el proyecto cambiara alguna vez,
# actualizar aquí Y en ese documento.
PRODUCCION_SUPABASE_URL = 'https://xexdfyvrtrbctzcioogs.supabase.co'
PRODUCCION_SUPABASE_ANON_KEY = 'sb_publishable_RC_TURQu-JTW1mTSKkl5iQ_4aZ-DlGM'


def apuntar_a_produccion(salida: Path) -> None:
    """Cambia los dos valores de assets/entorno.js (SUPABASE_URL/
    SUPABASE_ANON_KEY) al proyecto de Supabase de PRODUCCIÓN, en la
    COPIA de salida — nunca en el archivo original del repositorio, que
    se queda siempre con los valores de demo (rama feature/area-clientes).

    Falla de forma ruidosa (no en silencio) si el archivo no existe o si
    el patrón esperado no aparece exactamente como se espera — mejor que
    el workflow falle a que una release termine en IONOS hablando con
    la base de datos de DEMO.
    """
    entorno_js = salida / 'assets' / 'entorno.js'
    if not entorno_js.exists():
        raise SystemExit(
            f'✗ ERROR: no se encuentra {entorno_js} en la copia de salida — '
            'no se puede apuntar el Área de Clientes a producción. Aborta el build.'
        )

    contenido = entorno_js.read_text(encoding='utf-8')

    patron_url = re.compile(r"^window\.SUPABASE_URL = '.*';$", re.MULTILINE)
    patron_key = re.compile(r"^window\.SUPABASE_ANON_KEY = '.*';$", re.MULTILINE)
    if not patron_url.search(contenido) or not patron_key.search(contenido):
        raise SystemExit(
            f'✗ ERROR: {entorno_js} no contiene las líneas esperadas de '
            'SUPABASE_URL/SUPABASE_ANON_KEY — puede que se haya reescrito con otra '
            'redacción. Ajusta este script antes de publicar, o producción podría '
            'quedar hablando con la base de datos de DEMO. Aborta el build.'
        )

    contenido = patron_url.sub(f"window.SUPABASE_URL = '{PRODUCCION_SUPABASE_URL}';", contenido)
    contenido = patron_key.sub(f"window.SUPABASE_ANON_KEY = '{PRODUCCION_SUPABASE_ANON_KEY}';", contenido)
    entorno_js.write_text(contenido, encoding='utf-8')
    print(f'✓ assets/entorno.js: apuntado al proyecto de Supabase de PRODUCCIÓN ({PRODUCCION_SUPABASE_URL}).')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--origen', default='area-clientes', help='Carpeta area-clientes/ del repositorio')
    ap.add_argument('--salida', required=True, help='Directorio de salida (se crea si no existe)')
    args = ap.parse_args()

    origen = Path(args.origen).resolve()
    salida = Path(args.salida).resolve()

    if not origen.is_dir():
        raise SystemExit(f'✗ ERROR: {origen} no existe o no es una carpeta. Aborta el build.')

    if salida.exists():
        shutil.rmtree(salida)
    shutil.copytree(origen, salida)
    print(f'✓ Copiado el contenido de {origen} a {salida}.')

    apuntar_a_produccion(salida)

    # Red de seguridad: confirma que la copia de salida YA NO contiene
    # los valores de demo, para que el workflow falle en seco si algo
    # salió mal en vez de publicar en silencio contra la base de datos
    # equivocada.
    entorno_final = (salida / 'assets' / 'entorno.js').read_text(encoding='utf-8')
    if 'ptuwaqfrphmsmaadedta' in entorno_final:
        raise SystemExit(
            '✗ ERROR: la copia de salida TODAVÍA contiene el proyecto de Supabase de '
            'DEMO tras intentar apuntarla a producción — no se publica nada. Aborta el build.'
        )
    print('✓ Confirmado: la copia de salida ya no referencia el proyecto de Supabase de demo.')


if __name__ == '__main__':
    main()
