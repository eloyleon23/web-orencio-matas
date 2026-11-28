#!/usr/bin/env python3
"""
Prepara una copia "pública parcial" del sitio para subir a IONOS, sin el
buscador ni el acceso a los catálogos (aún no listos para publicarse).

No toca los archivos originales del repositorio — todo se hace sobre una
copia en un directorio de salida aparte. Pensado para ejecutarse desde el
workflow de despliegue a IONOS, pero también se puede lanzar en local para
comprobar el resultado antes de subir nada:

    python3 scripts/preparar_build_ionos.py --origen . --salida ionos_build

Cuando llegue el momento de publicar el buscador y los catálogos, este
script deja de usarse (o se ajusta la lista de EXCLUSIONES) — la fuente de
verdad del sitio completo sigue siendo el propio repositorio, esto es solo
una transformación de salida para esta fase concreta.
"""
import argparse
import re
import shutil
from pathlib import Path

# Archivos/carpetas que no se publican en absoluto en esta fase — ni el
# panel de administración interno, ni nada de uso interno/desarrollo. El
# buscador (y los catálogos, la exposición, el Centro de Soluciones y
# profesionales) ya se publican — todas priorizan la fuente en vivo y
# tienen su administración correctamente oculta tras OM_PREPRODUCCION.
EXCLUSIONES = {
    '.git', '.github', '.nojekyll',
    'imagenes_tool', 'email_sage', 'sage_sync', 'scripts', 'scripts_ci',
    'docs',            # documentación interna (PRD, informes...)
    'prompts',         # prompts de agentes usados en el diseño, no contenido del sitio
    'components',      # borradores .md de secciones, no las páginas reales servidas
    'design',          # design-system.md, documentación interna
    'panel_admin.html', # panel de administración por PIN — solo accesible desde preproducción, a petición explícita de Eloy
    'homepage-tailwind.html',  # borrador sin enlazar desde la navegación real
    'zaphiro_config.json', 'marcas_dominios.json',
    'requirements.txt', 'CLAUDE.md',
    'generar_informe_pdf.py', 'generate_informe_pdf_v3.ps1',  # herramientas internas de informes de horas
    # Área de Clientes (28/11/2026): tiene su PROPIO pipeline de
    # publicación, en su propio subdominio y apuntando a su propio
    # proyecto de Supabase de producción (ver
    # scripts_ci/preparar_build_ionos_area_clientes.py y
    # supabase/PRODUCCION.md) — nunca debe colarse bajo el dominio
    # principal a través de ESTE script, ni aunque feature/area-clientes
    # se fusione algún día en main. Red de seguridad explícita, no un
    # descuido: si area-clientes/ apareciera aquí publicado, estaría
    # sirviendo de nuevo los datos de DEMO bajo un dominio que se
    # supone de producción.
    'area-clientes',
}

# Dentro de data/ (que SÍ se publica ahora, para el respaldo estático de
# catalogo_*.html/catalogo-preview.js) se excluye solo la subcarpeta de
# PDFs — pesan varios MB por área y ya no hace falta servirlos desde
# aquí, el visor/descarga van directos a Drive. El resto de data/ (los
# JSON de productos, incluidos los 4 catálogos de proveedor de Talleres)
# sí se necesita.
EXCLUSIONES_DATA = {'catalogos'}


#: Prefijo de preview del Área de Clientes usado en todos los enlaces
#: desde la web pública (navbar, profesionales.html, los dos puentes
#: desde "Acceso profesional") — ver la propuesta validada por Eloy el
#: 28/11/2026. Debe coincidir EXACTO con lo que hay hoy en el
#: repositorio para que la sustitución de abajo lo encuentre.
PREFIJO_AREA_CLIENTES_DEMO = 'https://eloyleon23.github.io/web-orencio-matas-preview/area-clientes/'
PREFIJO_AREA_CLIENTES_PRODUCCION = 'https://clientes.orenciomatas.es/'


def apuntar_enlaces_area_clientes_a_produccion(salida: Path) -> None:
    """Sustituye, en TODOS los .html de la copia de salida, el prefijo
    de preview del Área de Clientes por el de su subdominio de
    producción — mismo patrón que desactivar_entorno_preproduccion:
    un único cambio aquí, nunca a mano en cada página. El repositorio
    (rama main) se queda siempre con los enlaces de preview.

    Falla en seco si no encuentra ninguna ocurrencia — mejor que el
    build se detenga a que una release en IONOS enlace calladamente al
    preview de demo en vez de a producción.
    """
    total = 0
    for html_file in salida.rglob('*.html'):
        contenido = html_file.read_text(encoding='utf-8')
        if PREFIJO_AREA_CLIENTES_DEMO not in contenido:
            continue
        nuevo = contenido.replace(PREFIJO_AREA_CLIENTES_DEMO, PREFIJO_AREA_CLIENTES_PRODUCCION)
        total += contenido.count(PREFIJO_AREA_CLIENTES_DEMO)
        html_file.write_text(nuevo, encoding='utf-8')

    if total == 0:
        raise SystemExit(
            '✗ ERROR: ningún .html de la copia de salida enlaza al preview del Área de '
            'Clientes (prefijo esperado: "' + PREFIJO_AREA_CLIENTES_DEMO + '") — puede que '
            'el enlace se haya reescrito con otra redacción. Ajusta este script antes de '
            'publicar, o la release de IONOS podría quedarse sin ningún enlace al Área de '
            'Clientes, o seguir apuntando al preview de demo. Aborta el build.'
        )
    print(f'✓ {total} enlace(s) al Área de Clientes apuntados a producción ({PREFIJO_AREA_CLIENTES_PRODUCCION}).')


def desactivar_entorno_preproduccion(salida: Path) -> None:
    """Cambia a false el ÚNICO flag central (assets/js/entorno.js) del
    que derivan todos los window.MOSTRAR_X de administración (gestión de
    imágenes, asistente de imágenes, precio mayor, actualizar/validar/
    buscar imagen, gestionar relacionados, dar de baja, gestión de
    campañas/escaparates, gestión de soluciones) — un único cambio de
    texto en un único archivo desactiva toda la administración a la vez
    en la copia que se sube a IONOS, sin tener que tocar cada página por
    separado. El repositorio (rama main) se queda siempre con `true`;
    esta función solo modifica la COPIA de salida, nunca el original.

    Falla de forma ruidosa (no en silencio) si el archivo no existe o si
    el patrón esperado no aparece exactamente como se espera — mejor que
    el workflow falle a que una release termine en IONOS con la
    administración accesible por un cambio de redacción no contemplado
    aquí.
    """
    entorno_js = salida / 'assets' / 'js' / 'entorno.js'
    if not entorno_js.exists():
        raise SystemExit(
            f'✗ ERROR: no se encuentra {entorno_js} en la copia de salida — '
            'no se puede desactivar la administración para IONOS. Aborta el build.'
        )

    contenido = entorno_js.read_text(encoding='utf-8')
    patron = re.compile(r'^window\.OM_PREPRODUCCION = true;$', re.MULTILINE)
    if not patron.search(contenido):
        raise SystemExit(
            f'✗ ERROR: {entorno_js} no contiene la línea esperada '
            '"window.OM_PREPRODUCCION = true;" — puede que se haya reescrito '
            'con otra redacción. Ajusta este script antes de publicar, o la '
            'administración podría quedar accesible en IONOS. Aborta el build.'
        )

    nuevo_contenido = patron.sub('window.OM_PREPRODUCCION = false;', contenido)
    entorno_js.write_text(nuevo_contenido, encoding='utf-8')
    print('✓ assets/js/entorno.js: administración desactivada para esta copia (OM_PREPRODUCCION = false).')


def publicar_marcas_dominios(origen: Path, salida: Path) -> None:
    """Copia SOLO imagenes_tool/marcas_dominios.json a la misma ruta
    relativa en la copia de salida, aunque el resto de imagenes_tool/
    (herramientas internas en Python, no contenido del sitio) se quede
    excluido.

    Por qué: ese archivo es la lista de marcas conocidas (nombre del
    producto -> marca) que ya mantiene el asistente de imágenes interno
    — a petición de Eloy, el módulo público "Marcas más buscadas" del
    buscador la reutiliza para detectar la marca de cada producto SIN
    tener que añadir ningún campo nuevo al catálogo (ni al Sheet ni a la
    exportación de Apps Script). Para que ese módulo funcione igual en
    IONOS que en preproducción, este único archivo tiene que llegar
    también a la copia de salida, con la MISMA ruta relativa
    (imagenes_tool/marcas_dominios.json) que ya usa buscador.html —
    así no hace falta ningún cambio en el HTML/JS según el entorno.

    No falla el build si el archivo no existe todavía: el módulo de
    marcas, en ese caso, simplemente no muestra nada (ver
    cargarMapaMarcasAsistente en buscador.html), igual que si Supabase
    no estuviera configurado — no es una pieza crítica del sitio.
    """
    origen_json = origen / 'imagenes_tool' / 'marcas_dominios.json'
    if not origen_json.exists():
        print('⚠ imagenes_tool/marcas_dominios.json no existe — se omite (el módulo de marcas no mostrará nada).')
        return
    destino_dir = salida / 'imagenes_tool'
    destino_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(origen_json, destino_dir / 'marcas_dominios.json')
    print('✓ imagenes_tool/marcas_dominios.json: publicado (el resto de imagenes_tool/ sigue excluido).')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--origen', default='.', help='Raíz del repositorio')
    ap.add_argument('--salida', required=True, help='Directorio de salida (se crea si no existe)')
    args = ap.parse_args()

    origen = Path(args.origen).resolve()
    salida = Path(args.salida).resolve()

    if salida.exists():
        shutil.rmtree(salida)
    salida.mkdir(parents=True)

    copiados, excluidos = 0, 0
    for item in origen.iterdir():
        if item.name in EXCLUSIONES or item.name == salida.name:
            excluidos += 1
            continue
        destino = salida / item.name
        if item.is_dir():
            shutil.copytree(item, destino)
        else:
            shutil.copy2(item, destino)
        copiados += 1

    print(f'Copiados {copiados} elementos, excluidos {excluidos} (panel admin/uso interno).')

    publicar_marcas_dominios(origen, salida)

    # Dentro de data/ (si se copió), quitar las subcarpetas de
    # EXCLUSIONES_DATA (los PDFs de catálogo — ver el comentario junto a
    # su definición) — más preciso que excluir toda la carpeta data/,
    # que ahora hace falta para el respaldo estático de los catálogos.
    carpeta_data = salida / 'data'
    if carpeta_data.is_dir():
        for nombre in EXCLUSIONES_DATA:
            subcarpeta = carpeta_data / nombre
            if subcarpeta.exists():
                shutil.rmtree(subcarpeta)
                print(f'✓ data/{nombre}: quitado de la copia de salida (se sirve directo desde Drive).')

    # Red de seguridad EXPLÍCITA (no solo confiar en EXCLUSIONES de
    # arriba): area-clientes/ tiene su propio proyecto de Supabase de
    # producción y su propio pipeline — si algún día alguien quita la
    # exclusión por error (o la fusión con main trae una carpeta con
    # otro nombre que contenga lo mismo), esto para el build en seco en
    # vez de publicar silenciosamente el Área de Clientes (con las
    # credenciales de DEMO) bajo el dominio principal.
    if (salida / 'area-clientes').exists():
        raise SystemExit(
            '✗ ERROR: area-clientes/ ha llegado a la copia de salida de IONOS (dominio '
            'principal) — el Área de Clientes tiene su PROPIO pipeline de publicación, '
            'en su propio subdominio (ver scripts_ci/preparar_build_ionos_area_clientes.py '
            'y supabase/PRODUCCION.md). Revisa EXCLUSIONES antes de continuar: publicarlo '
            'aquí serviría los datos de DEMO bajo un dominio de producción. Aborta el build.'
        )

    # Desactivar TODA la administración (gestión de imágenes, asistente de
    # imágenes, precio mayor, actualizar/validar/buscar imagen, gestionar
    # relacionados, dar de baja, gestión de campañas/escaparates, gestión
    # de soluciones) con un único cambio de texto — ver la función para
    # el detalle. Debe ir DESPUÉS de la copia de archivos (para que
    # assets/js/entorno.js ya exista en la salida) y ANTES de dar la
    # release por lista.
    desactivar_entorno_preproduccion(salida)
    apuntar_enlaces_area_clientes_a_produccion(salida)

    # Añadir .htaccess para IONOS: redirigir /defaultsite a raíz,
    # forzar index.html como documento por defecto y evitar listado
    # de directorios.
    htaccess = salida / '.htaccess'
    htaccess.write_text(
        'Options -Indexes\n'
        'DirectoryIndex index.html\n\n'
        '# Forzar HTTPS — bug real reportado: el sitio servía http:// y\n'
        '# https:// como variantes independientes sin redirección entre\n'
        '# ellas, y alguien accediendo por http:// desde datos móviles (una\n'
        '# red donde la operadora puede interceptar/alterar tráfico sin\n'
        '# cifrar) se encontraba el buscador sin productos, incluso en\n'
        '# incógnito — mientras que https:// siempre cargaba bien. No toca\n'
        '# DNS ni el panel de IONOS (a diferencia del redirect de variante\n'
        '# de dominio www/sin-www, aparcado por el riesgo de su asistente\n'
        '# automático sobre el registro MX del correo) — es solo una regla\n'
        '# de Apache en este mismo .htaccess, sin ningún riesgo para el\n'
        '# correo de la empresa.\n'
        '<IfModule mod_rewrite.c>\n'
        '    RewriteEngine On\n'
        '    RewriteCond %{HTTPS} off\n'
        '    RewriteRule ^(.*)$ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]\n'
        '</IfModule>\n\n'
        '# Reestructuración (feature/web-reestructuracion): el buscador pasa a\n'
        '# ser la página de inicio (antes index.html, ahora el contenido de lo\n'
        '# que era buscador.html) — se redirige la URL antigua a la raíz en vez\n'
        '# de dejarla como página duplicada, para consolidar en "/" el\n'
        '# posicionamiento que ya tenía /buscador.html. Sin "?" en el destino,\n'
        '# mod_rewrite añade automáticamente el query string original (p.ej.\n'
        '# ?ref=... de los enlaces para compartir producto, ya generados en\n'
        '# producción) — no hace falta la bandera QSA. Los fragmentos "#..."\n'
        '# nunca llegan al servidor, los conserva el propio navegador al\n'
        '# seguir la redirección.\n'
        '<IfModule mod_rewrite.c>\n'
        '    RewriteEngine On\n'
        '    RewriteRule ^buscador\\.html$ / [R=301,L]\n'
        '</IfModule>\n\n'
        '# Redirigir /defaultsite (y subpáginas antiguas indexadas) a la raíz\n'
        'RedirectMatch 301 ^/defaultsite(/?.*)$ /$1\n\n'
        '# Evitar que el navegador sirva una copia cacheada antigua de una\n'
        '# página o de un catálogo tras un despliegue — bug real reportado:\n'
        '# tras subir cambios a IONOS, Chrome (normal, no incógnito) seguía\n'
        '# sirviendo una copia precargada de ANTES del despliegue a quien\n'
        '# llegaba desde un enlace de resultados/ficha de Google (que activa\n'
        '# la precarga predictiva de Chrome), mientras que incógnito y Safari\n'
        '# cargaban bien la versión nueva — exactamente la diferencia que\n'
        '# delata una caché local obsoleta, no un fallo de servidor. Como\n'
        '# Apache no enviaba ninguna cabecera Cache-Control, el navegador\n'
        '# decidía por heurística cuánto confiar en lo ya guardado. Con\n'
        '# "no-cache" el navegador SIGUE pudiendo guardar la copia, pero\n'
        '# está obligado a revalidarla con el servidor (ETag/Last-Modified)\n'
        '# antes de usarla — así nunca se queda pegado a una versión\n'
        '# anterior, y si no ha cambiado nada la revalidación es barata\n'
        '# (304, sin volver a descargar el archivo entero).\n'
        '<IfModule mod_headers.c>\n'
        '    <FilesMatch "\\.(html|json)$">\n'
        '        Header set Cache-Control "no-cache, must-revalidate"\n'
        '    </FilesMatch>\n'
        '</IfModule>\n\n'
        '# Comprimir las respuestas de texto (HTML/CSS/JS/JSON/SVG/fuentes de\n'
        '# texto) con gzip — bug real detectado con pruebas de carga del\n'
        '# buscador: IONOS no comprimía NADA (ni siquiera el CSS), a\n'
        '# diferencia de GitHub Pages (preproducción), que sí lo hace por\n'
        '# defecto. El caso más grave es data/productos.json: 4.4 MB tal\n'
        '# cual, frente a ~540 KB comprimido (el mismo archivo, mismo\n'
        '# contenido, en GitHub Pages) — un 88% menos. En una conexión\n'
        '# móvil normal (~1.6 Mbps simulados) eso se traduce en muchos\n'
        '# segundos de diferencia solo en esa descarga, antes de que el\n'
        '# buscador pueda pintar ni un producto. Se aplica también al\n'
        '# propio buscador.html (935 KB sin comprimir) y al resto de\n'
        '# catálogos JSON (productos_talleres.json, etc.). Las imágenes de\n'
        '# producto (ya comprimidas como JPEG/WEBP) no se ven afectadas ni\n'
        '# falta que lo estén — mod_deflate no las toca.\n'
        '<IfModule mod_deflate.c>\n'
        '    AddOutputFilterByType DEFLATE text/html text/css text/plain\n'
        '    AddOutputFilterByType DEFLATE text/javascript application/javascript application/x-javascript\n'
        '    AddOutputFilterByType DEFLATE application/json\n'
        '    AddOutputFilterByType DEFLATE image/svg+xml\n'
        '    AddOutputFilterByType DEFLATE application/xml text/xml application/rss+xml\n'
        '    AddOutputFilterByType DEFLATE font/ttf font/otf application/vnd.ms-fontobject\n'
        '</IfModule>\n\n'
        '# Evita que un proxy/caché intermedio sirva la variante sin\n'
        '# comprimir a un cliente que sí la admite (o viceversa) — depende\n'
        '# de la cabecera Accept-Encoding de cada petición, así que cada\n'
        '# variante debe cachearse por separado.\n'
        '<IfModule mod_headers.c>\n'
        '    <IfModule mod_deflate.c>\n'
        '        Header append Vary Accept-Encoding\n'
        '    </IfModule>\n'
        '</IfModule>\n',
        encoding='utf-8'
    )
    print('✓ .htaccess: redirección de /defaultsite a raíz, Cache-Control (no-cache en HTML/JSON) y compresión gzip (mod_deflate) añadidos.')

    # Fallback por si .htaccess no se lee o /defaultsite pide
    # explícitamente una página de índice: redirigir con meta-refresh
    # al raíz. Sobrescribe cualquier index.html del directorio
    # "defaultsite" que IONOS mantenga por defecto.
    defaultsite_dir = salida / 'defaultsite'
    defaultsite_dir.mkdir(exist_ok=True)
    (defaultsite_dir / 'index.html').write_text(
        '<!DOCTYPE html>\n'
        '<html lang="es">\n'
        '<head>\n'
        '  <meta charset="utf-8">\n'
        '  <meta http-equiv="refresh" content="0; url=/">\n'
        '  <title>Redirigiendo...</title>\n'
        '</head>\n'
        '<body>\n'
        '  <p>Redirigiendo a <a href="/">www.orenciomatas.es</a>...</p>\n'
        '</body>\n'
        '</html>\n',
        encoding='utf-8'
    )
    print('✓ defaultsite/index.html: redirección por meta-refresh añadida.')

    # Comprobación de seguridad general: que no quede ningún desplegable
    # de navegación vacío — históricamente pasó con "Productos" al
    # quitar su único elemento del submenú (cuando buscador.html seguía
    # excluido); ya no debería darse ahora que buscador.html se publica,
    # pero se deja como red de seguridad genérica ante cualquier cambio
    # futuro que deje un <ul> de submenú sin contenido.
    referencias_sueltas = []
    for html_file in salida.rglob('*.html'):
        contenido = html_file.read_text(encoding='utf-8')
        if re.search(r'<ul class="navbar__submenu">\s*</ul>', contenido):
            referencias_sueltas.append(f'{html_file.name} (desplegable de navegación vacío)')

    if referencias_sueltas:
        print(f'⚠ AVISO: {referencias_sueltas}')
        print('  Revisa manualmente antes de publicar.')
    else:
        print('✓ Sin desplegables de navegación vacíos en el contenido a publicar.')


if __name__ == '__main__':
    main()
