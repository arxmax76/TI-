# A la recerca del Tió · v1.2.2

**© 2026 Jordi Arjona Hidalgo.** «A la recerca del Tió» es una aplicación creada por Jordi Arjona Hidalgo.

PWA (aplicación web instalable) para buscar el Tió en el bosque siguiendo pieles de mandarina con GPS, mapa real y radar de cascabeles. Interfaz íntegramente en catalán. Sin cuentas, sin servidor propio, sin claves de API.

---

## 1. Estado: qué está verificado y qué no

| Estado | Qué incluye |
|---|---|
| **Verificado automáticamente** (Chrome sin pantalla, 400×820, GPS simulado por el navegador) | 27 pruebas de lógica (`node tests/logic.test.mjs`) y 30 comprobaciones de extremo a extremo: PA-01 a PA-17 salvo PA-18, sin errores de JavaScript. |
| **Verificado en local** | El Service Worker arranca la app sin conexión (Chrome, localhost). |
| **Programado, sin verificar en dispositivo real** | GPS real en el bosque, brújula, vibración, bloqueo de pantalla encendida, sonido real por el altavoz, instalación PWA, Service Worker en GitHub Pages, descarga de mapas offline, carga de teselas ICGC (el entorno de pruebas no tenía acceso a geoserveis.icgc.cat). |
| **Pendiente (PA-18)** | Prueba completa en tu Android: ver §6. |

El sonido sí se ha programado y ejecutado sin errores, pero nadie lo ha escuchado todavía: comprobadlo con «So i mapa → Prova d'àudio».

## 1b. Cambios v1.2 (tras la primera prueba real en el bosque)

- El GPS ya no tiene límite de 20 s. Antes, si el móvil tardaba en encontrar señal, algunos navegadores dejaban de enviar posiciones y la app se quedaba en «Esperant el GPS…». Ahora se reintenta solo y hay un vigilante que vuelve a pedir el GPS si pasan 25 s sin lecturas.
- Registro de pistas: se puede guardar desde la primera lectura («Desar igualment») y hay un botón para colocarla tocando el mapa.
- Se detecta cuando el móvil solo da ubicación aproximada y se explica cómo activar la ubicación precisa.
- El botón «L'hem trobat!» amplía el margen según la precisión del GPS de ese momento (hasta 12 m más). Se puede desactivar en «Ajustos».
- **Modo sin GPS** (con PIN, desde «El botó no s'activa?»): el botón queda siempre activo durante toda la aventura. Nunca avanza solo.
- **Prueba del GPS** en el menú de adultos → «So i mapa»: muestra las lecturas, la precisión y un diagnóstico.
- El filtro GPS ya no se queda «enganchado» tras un salto grande.
- v1.2.2: campo **«Lletra de la cançó final»** en «So i mapa». La letra la escribe el adulto (la app no incluye letras con derechos de autor), se guarda solo en el móvil y avanza de forma aproximada mientras suena la canción propia. Hay una opción para los segundos de introducción.
- v1.2.1: botón **«⇅ Invertir l'ordre de les pells»** en «Preparar». Si se esconde primero el Tió y se ponen las pieles volviendo hacia atrás, la app lo detecta y propone invertir el orden con un toque.

### Ajustes de Android necesarios (cada móvil)
1. Ubicación del móvil **activada**.
2. Configuración → Aplicaciones → **Chrome** (o Firefox) → Permisos → Ubicación → «Permitir solo mientras se usa la app» y **«Usar ubicación precisa» activado**.
3. Configuración → Ubicación → Servicios de ubicación → **Precisión de la ubicación de Google** activada.
4. Antes de esconder nada: menú de adultos → «So i mapa» → **Prova del GPS**, 30 s en un lugar abierto.

**Importante:** las aventuras se guardan en el móvil donde se preparan. Hay que jugar con el mismo móvil o pasar la aventura con Exportar → Importar.

## 2. Análisis técnico y decisiones

- **Por qué PWA y no app nativa:** se instala desde Chrome sin Google Play, se actualiza sola al publicar cambios y todo cabe en archivos estáticos gratuitos. A cambio, Android puede pausar el GPS si se apaga la pantalla o la app pasa a segundo plano (mitigado con Wake Lock: pantalla encendida durante el juego).
- **Mapas (licencias comprobadas):**
  - ICGC (Mapa, Satèl·lit, Topogràfic): servicio WMTS «Mapa base», zooms 1–20, licencia CC BY 4.0 en Catalunya. Fuera de Catalunya, el mapa se completa con OpenMapTiles/OpenStreetMap y, en la ortofoto, con Esri, que tiene licencia propia: para usar el satélite fuera de Catalunya, mejor elegir OpenStreetMap.
  - OpenStreetMap: se usa solo como alternativa. Su política **prohíbe descargar zonas para usarlas sin conexión**, así que la app no ofrece esa opción con OSM; solo guarda en caché las teselas ya vistas.
  - Descarga sin conexión: solo con capas ICGC, limitada a la zona de la aventura (+250 m, zooms 14–19, máx. 3.000 teselas). La página del servicio ICGC no menciona límites de caché; es un uso pequeño y con atribución, pero no hay una autorización expresa. Como en el bosque tenéis buena cobertura, es opcional.
- **Librerías:** Leaflet 1.9.4 (BSD-2-Clause), incluido en `vendor/` para que funcione sin conexión. Fuentes Baloo 2 y Nunito (Google Fonts, OFL), con alternativa del sistema.
- **Sonido:** los efectos (cascabeles, campanillas, redoble) se generan con Web Audio API. «Jingle Bells» (1857) es de dominio público y el arreglo es propio.
- **Canción del Tió:** la canción «Tió, tió, tió de Nadal…» es «Tió de Nadal» de El Pot Petit (disco *A l'aventura!*, 2018). Tiene derechos de autor, así que **no se incluye en la app ni en el repositorio**. Desde el menú d'adults → So i mapa → «Les vostres cançons» se puede subir un archivo de audio del móvil (una copia legal o una grabación vuestra). Se guarda solo en el móvil (IndexedDB) y suena 25 s cuando aparece el Tió y entera en la celebración final. También se puede poner otro audio al inicio, en lugar de Jingle Bells. Si no se sube nada, suena la tonada generada de reserva.
- **Precisión:** el radio de 6 m **no está garantizado**: bajo árboles, el GPS de un móvil suele tener errores de 5 a 15 m o más. Por eso hay filtro de Kalman, rechazo de saltos imposibles, histéresis en radar y botón, aviso de precisión baja y desbloqueo con PIN.

## 3. Arquitectura

```
index.html            pantallas (bienvenida, exploradoras, mapa, adultos, celebraciones)
css/app.css           diseño
js/app.js             controlador de interfaz, mapa, GPS, menú de adultos, modo de prueba
js/game.js            reglas puras del juego (probadas): pista activa, Tió oculto, radar, botón
js/geo.js             Haversine, círculo desplazado estable, filtro GPS, promedio de lecturas
js/audio.js           cascabeles, campanillas, redoble, Jingle Bells, tonada Caga Tió, radar
js/art.js             ilustraciones e iconos SVG propios (avatares, Tió, mandarinas, diploma…)
js/store.js           persistencia (localStorage; audios propios en IndexedDB), exportar/importar JSON
sw.js                 Service Worker (app offline, caché de teselas)
manifest.webmanifest  instalación en Android
icons/                iconos de la app
vendor/leaflet/       Leaflet 1.9.4
tests/                pruebas de lógica
```

Reglas clave (en `game.js`):
- **Tió oculto:** `visibleItems()` no devuelve el Tió hasta que `found.length === clues.length`. El radar y el botón solo usan el «objetivo activo», así que antes de esa confirmación no hay icono, círculo, distancia, línea guía ni sonido relacionados con el Tió.
- **Círculo desplazado:** el centro visual se desplaza de forma determinista (semilla = aventura + pista) un máximo del 65 % del radio, configurable. El objeto siempre queda dentro del círculo y el desplazamiento no cambia al refrescar.
- **Radar:** distancia a las coordenadas **reales**, con histéresis de 1 m. Si la precisión es peor que la aceptable, nunca dice «Aquí mateix!».
- **Botón:** se activa a radio + margen (1 m) del centro visual y se desactiva 2 m más allá. El desbloqueo con PIN solo lo habilita; nunca completa una pista.
- **Modo de prueba:** guarda en otra clave (`tio.demo.v1`) y nunca toca las aventuras reales.

Novedades respecto al encargo original (pedidas en esta conversación): de 1 a 4 avatares, nombres puestos por las niñas antes de empezar (sin PIN) y aspecto personalizable (mayor/pequeño, niña/niño, pelo, piel, gorro, bufanda). Cada familia prepara su propia aventura en su móvil.

Mejoras propuestas e incluidas: pantalla siempre encendida durante el juego, cono de orientación con la brújula, línea guía cuando la zona está a más de 25 m (desactivable), diploma descargable y audios propios.

## 4. Despliegue en GitHub Pages (HTTPS gratuito)

1. Entra en github.com → **New repository** → nombre, p. ej. `tio` → Public → Create.
2. En el repositorio: **Add file → Upload files** → arrastra **el contenido** de la carpeta (no la carpeta): `index.html`, `sw.js`, `manifest.webmanifest`, `README.md` y las carpetas `css`, `js`, `icons`, `vendor`, `tests`. → **Commit changes**.
3. **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `(root)` → Save.**
4. Al cabo de uno o dos minutos la app estará en `https://TU-USUARIO.github.io/tio/`.

Para actualizar: sube los archivos modificados. El Service Worker usa «primero la red», así que con conexión siempre carga la última versión.

Nota: un repositorio público expone el código, no vuestros datos. Las aventuras y coordenadas solo existen en el móvil.

## 5. Instalación en Android

1. Abre la dirección de GitHub Pages en **Chrome**.
2. Menú ⋮ → **Instalar aplicación** (o «Añadir a pantalla de inicio»).
3. Ábrela desde el icono del Tió. Cuando pida la ubicación, elige **«Mientras se usa la app»** y, si aparece, activa la **ubicación precisa**.
4. Ajustes de Android recomendados: ubicación activada con «Precisión de ubicación de Google» encendida, ahorro de batería desactivado durante la salida y volumen multimedia alto.

## 6. Plan de pruebas en tu móvil (PA-18), antes del día D

1. **En casa:** «Provar el joc» → «Ruta de prova». Toca el mapa para acercarte y comprueba cascabeles, vibración, el botón, la aparición del Tió y la celebración. Prueba también con precisión de 25 m (aviso) y el desbloqueo con PIN.
2. **En casa:** menú d'adults → So i mapa → prueba cada sonido con el volumen real.
3. **En un parque, 15 minutos:** crea una aventura «Prova parc», registra 2 pieles y un Tió con el GPS, reinicia el progreso y juega de verdad. Fíjate en la precisión que indica y en si el botón se activa al llegar. Si cuesta, sube el radio a 8 m o el margen a 2–3 m en «Ajustos».
4. **Cierra la app a mitad de partida** y vuelve a abrirla: debe aparecer «Continuar l'aventura» (PA-11).
5. **Modo avión** en mitad de una partida: el juego tiene que continuar (PA-17).
6. Exporta una copia JSON (Aventures → Exportar-ho tot).

## 7. Manual breve: preparar una aventura

1. Menú d'adults (⚙ arriba a la derecha; PIN inicial **1234**, cámbialo en «Ajustos»).
2. **Aventures → + Nova aventura**.
3. En el bosque, con la pestaña **Preparar** abierta:
   - Deja una piel en el suelo, quédate a su lado y pulsa **«🍊 Afegir pell de mandarina»**. Espera 10–20 s mientras se promedian las lecturas (verás la precisión estimada) y pulsa **Desar**. Puedes añadir un nombre u observaciones («sota la pedra gran»).
   - Repite en orden. Puedes reordenar con ↑ ↓ o invertir todo el orden con «⇅ Invertir l'ordre», arrastrar marcadores o editar coordenadas con ✎. La piel 1 es la primera que buscarán.
   - Esconde el Tió y pulsa **«🪵 Guardar la ubicació del Tió»**.
   - Consejos: deja 25–60 m entre pistas, pon las pieles en lugares algo despejados (mejor GPS) y evita colocar dos pistas a menos de 15 m (los cascabeles podrían confundir).
4. Comprueba que pone **«Aventura llesta per jugar ✓»**.
5. Con las niñas: **Començar l'aventura** → ponen sus nombres y su aspecto → **Som-hi!**
6. El año que viene: **Duplicar** o **Reiniciar progrés**, o crea una nueva.

## 8. Privacidad

Todo (aventuras, coordenadas, nombres, progreso, audios) se guarda solo en el navegador del móvil. La app no envía la posición a ningún servidor. Para dibujar el mapa, el móvil pide imágenes al ICGC u OpenStreetMap: esos servidores reciben la IP del móvil y qué zona se está mirando, como en cualquier web de mapas. Las fuentes se piden a Google Fonts la primera vez. Si borras los datos de Chrome, se pierden las aventuras: exporta copias.

## 9. Limitaciones conocidas

- Precisión GPS variable en el bosque (ver §2); los cascabeles son orientativos.
- El mapa no gira con la brújula (Leaflet no lo permite de serie): el norte siempre está arriba y el cono azul indica hacia dónde mira el móvil.
- Si se apaga la pantalla, Android puede detener el GPS. Al volver a encender, se reanuda.
- Al borrar los datos del navegador se borran las aventuras.
- Sin un audio subido, la canción final es una tonada generada de reserva.
