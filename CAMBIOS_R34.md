# Control Fiscal R34 — La app en Windows

Edición `UI76-20261215-R34` (versión 1.34.0). Parte de la R33 —su fiscalidad completa, los presupuestos y la copia de seguridad siguen
igual— y añade el **modo web**: usar Control Fiscal desde un PC con Windows para subir compras y facturas y revisarlas en el
ordenador en lugar de en el móvil.

## Funciones nuevas

- **Se abre con doble clic.** `ABRIR_EN_WINDOWS.bat` arranca un servidor local (`tools/serve-windows.cjs`) y abre Edge (o Chrome) en una
  ventana de aplicación en `http://localhost:8765/`. La primera vez instala las dependencias (`npm ci`) y genera los paquetes de la app
  (acceso de Google, contactos y visor PDF). `npm run start:windows` hace lo mismo desde una consola, y el `.bat` reenvía sus
  argumentos (`ABRIR_EN_WINDOWS.bat --port 9001`, `--rebuild`).
- **El mismo libro que en el móvil.** Los datos están en tu Google Sheets y tu Google Drive, así que el PC y el móvil ven lo mismo. El
  acceso con Google se hace en una ventana emergente del navegador (el mecanismo que ya usa el importador de compras del panel) y pide
  los mismos permisos que el móvil. La app prepara Firebase en cuanto carga la página, antes de cualquier clic, para que la ventana de
  Google se abra al instante y el navegador no la bloquee.
- **Todo lo que se hacía en el móvil**: compras con foto o PDF del justificante, facturas (IVA mixto y retención), presupuestos,
  ingresos, agenda, inventario, documentos, resumen y resumen trimestral. Los justificantes y las facturas se abren en el visor de la
  app (PDF.js local).
- **Descargas en lugar de la hoja de compartir.** El PDF de la factura (botón «⬇️ DESCARGAR PDF DE LA FACTURA»), los PDF de partes y
  adjuntos y la copia de seguridad (`ControlFiscal_copia_AAAA-MM-DD.json`) se guardan en la carpeta de Descargas del navegador.
  «Imprimir» abre el documento en una pestaña nueva (Ctrl+P).
- **Bloqueo adaptado al ordenador.** Sin Face ID: código de 4 cifras propio de este navegador. La app se bloquea al volver tras 5 minutos
  con la ventana en segundo plano y tras 10 minutos sin tocar nada.
- **Justificantes que Google no deja leer.** Con el permiso `drive.file` que usa la app, Google solo deja a cada aplicación leer los archivos
  que ella misma ha subido o abierto. Si un justificante lo subió otra (por ejemplo, la app del móvil), el visor ya no se queda en un
  «Drive HTTP 404» a secas: lo explica y remite a **«↗ Abrir fuera»**, que en el PC abre el archivo en una pestaña nueva de Google Drive,
  con tu sesión de Google y sin preguntar antes (en el móvil sigue como siempre, con su pregunta).
- **Ajustes sin lo exclusivo del móvil.** Face ID, avisos y audio del teléfono, giro de pantalla y «mantener sesión» no aparecen (y el
  menú de Ajustes ya no lista «Notificaciones» ni «Audio», que habrían quedado vacíos).
- **Pantallas anchas.** La columna de la app (1120 px como máximo) se centra en la ventana; antes quedaba pegada a la izquierda.

## Correcciones

- **Tras emitir una factura, el botón de compartir el PDF respondía «Guarda primero el borrador…».** Al dejar listo el formulario para otra
  factura se borraba la referencia a la recién emitida. Ahora se conserva hasta pulsar «Crear otra factura». Es código compartido: por lo
  que se ve en el programa, **en iPhone y Android ocurría lo mismo y esta corrección también les afecta** (no se ha podido ver en un móvil).
- Sin cambios en el cálculo fiscal, en los formatos de datos ni en las reglas de Firestore. Salvo las correcciones de este apartado, el
  comportamiento en iPhone y Android es el mismo (todo lo del modo web solo se activa cuando la app corre en un navegador).

## Seguridad

- **El permiso de Google vive solo en memoria** (una hora). El módulo `cf-web-platform.js` no usa `localStorage`, `sessionStorage`, `IndexedDB`
  ni cookies (una prueba lee su código para comprobarlo), otras dos comprueban que ningún token queda en el almacenamiento del navegador, y
  el permiso se revoca en Google al cerrar sesión. Firebase se usa con persistencia en memoria y se cierra nada más terminar el acceso; la
  identidad de Google solo se usa para el buzón de sugerencias, como en el móvil.
- **El servidor local solo atiende a tu ordenador**: escucha en `127.0.0.1` y `::1`, rechaza cabeceras `Host` ajenas, solo lee (GET y HEAD),
  no sirve ficheros ocultos ni `node_modules`, no sigue enlaces simbólicos hacia fuera de las carpetas de la app y no guarda nada en
  caché. No añade `Cross-Origin-Opener-Policy`, que rompería la ventana de Google.
- `.gitignore` ignora ya los paquetes que se generan (`www/google-login.bundle.js`, `www/contacts.bundle.js`, `www/vendor/`), para no
  subirlos a GitHub por error al usar la app en Windows desde la misma carpeta.
- Siguen pendientes tus pasos manuales de la R33 (UID de administrador, restringir la clave de Firebase), ahora en `INSTRUCCIONES_R34.md`.

## Mantenimiento

- `ARCHITECTURE.md` describe el modo web y las pruebas nuevas; una prueba falla si añades un módulo sin documentarlo.
- Los workflows de iOS y Android **no cambian**: el paso de limpieza de iOS deduce de `index.html` los ficheros que conserva y ya incluye
  `cf-web-platform.js`, `cf-web.css` y `cf-web-icon.svg` (36 ficheros). El artefacto de Android pasa a llamarse
  `ControlFiscal-R34-Android-APK-pruebas`.
- `package-lock.json` incluye los binarios de Windows de `esbuild` (los necesita `npm ci` en Windows).
- Para la próxima edición: `node tools/bump-version.cjs R35`. La extracción del script grande de `index.html` a módulos queda para la R35.

## Pruebas

- **353 pruebas de Node, todas correctas** (`npm test`): 287 heredadas de la R33 y 66 nuevas (servidor local 24, acceso de Google en el
  navegador 21, la aplicación completa en modo web sobre jsdom 13 y la documentación 8). La prueba de documentación comprueba que las
  cifras de los ejemplos, los mensajes de error, las etiquetas de botones, los recuentos de los workflows de iOS y las órdenes que citan
  las instrucciones existen de verdad en el código. Dan el mismo resultado con o sin los paquetes generados en `www/` (tras abrir la app en
  Windows esos ficheros existen, y `npm test` sigue en verde).
- **Arranque desde una copia limpia** (en Linux): con el ZIP extraído en una carpeta vacía, `node tools/serve-windows.cjs` instaló las
  dependencias, generó los tres paquetes y dejó el servidor atendiendo en unos segundos (con la caché de npm ya caliente: en tu PC la
  primera vez tardará más). Sirvió la app y el panel y rechazó rutas ajenas y cabeceras `Host` falsas. Desde esa misma copia, `npm test`
  dio las 353 correctas y los recorridos de Chrome dieron 48/48 y 10/10.
- **Recorrido completo en un Chrome real** (Linux, sin pantalla) contra el servidor local de esta edición, con Google y el SDK de Firebase
  simulados: 48 comprobaciones más 10 del visor de justificantes. Cubren el acceso con la ventana de Google pedida durante el clic, una
  compra con justificante subido a Drive, una factura con PDF real descargado, el visor de PDF.js dibujando esa factura, la copia de
  seguridad sin tokens, el bloqueo a los 10 minutos y a los 5 minutos fuera, el permiso caducado a la hora que se renueva con un clic,
  el cierre de sesión que revoca el permiso, que ningún token queda en el almacenamiento del navegador, y un justificante que Google no
  deja leer, con su explicación y «↗ Abrir fuera» abriendo una pestaña nueva de Drive. Esas comprobaciones son de una sola vez: no van
  en el ZIP.
- **Se rompió a propósito el código en 23 puntos** (sin comprobar `Host` ni el método, escuchando en todas las interfaces, sin las
  defensas de rutas, sirviendo ficheros ocultos o `node_modules`, siguiendo enlaces simbólicos, sin límite de dirección, sin persistencia
  en memoria, permiso de 10 horas, sin revocarlo ni cerrar la sesión de Firebase, sin `login_hint`, token en `localStorage`, bloqueos de
  50 y 100 minutos, precarga de Firebase, menú de Ajustes, y las dos ramas nuevas del visor con su versión para el móvil). **22 los
  detecta alguna prueba**; la restante (quitar solo la comprobación `..`) es redundante: otra condición de esa misma línea ya rechaza
  todo segmento que empiece por punto. Esta revisión descubrió además que la prueba de rutas no habría notado un `node_modules` real
  dentro de `www/`: se reforzó.

## Lo que NO se ha podido comprobar

- **No se ha probado en Windows.** El servidor y la app se probaron en Linux con Chrome. `ABRIR_EN_WINDOWS.bat`, la apertura de la
  ventana de Edge en modo aplicación y `npm ci` en Windows no se han ejecutado nunca.
- **No se ha probado un inicio de sesión real de Google desde `localhost`.** Google y Firebase estuvieron simulados. Hay que comprobar con
  tu cuenta que la ventana de Google aparece, que no pone reparos a los permisos, que Firebase acepta `localhost` y que el PC encuentra el
  libro que creaste desde el móvil (ver `INSTRUCCIONES_R34.md`).
- **Qué archivos de Drive se pueden leer de una aplicación a otra.** No sé si Google trata la app del móvil y esta ventana del navegador como
  la misma aplicación a efectos del permiso `drive.file`. Si no, el PC no podrá abrir en el visor los justificantes subidos desde el
  móvil (se abren con «↗ Abrir fuera») y, al revés, el móvil quizá no abra los subidos desde el PC. Los libros de Sheets no dependen de esto.
  El caso del 404 está probado con un Chrome real y Google simulado; el comportamiento real de Google, no.
- No se ha probado usar el móvil y el PC a la vez sobre el mismo libro (por ejemplo, emitir facturas en los dos al mismo tiempo).
- El **importador masivo de compras** del panel, servido ahora también en `http://localhost:8765/admin/importar-compras.html`, no se ha
  probado: solo se comprobó que la página se sirve.
- **No se ha compilado con Xcode ni con Gradle, no se ha ejecutado GitHub Actions y no se ha probado en iPhone ni en Android.** Esta edición
  toca código compartido con el móvil (la corrección del botón de compartir, la ventana de Ajustes y el orden de los scripts) y solo se
  comprobó con pruebas que simulan iOS y Android.
- La **CSP del panel no se ha probado** con un inicio de sesión real, y el UID de administrador y la restricción de la clave de Firebase no
  se pueden hacer desde aquí (pendientes de la R33).
- El resumen trimestral es una ayuda: **no sustituye a tu gestor** ni a la declaración.

## Decisiones deliberadas

- **Puerto fijo (8765).** `localStorage` es por dirección y puerto: el código de 4 cifras y los ajustes de `http://localhost:8765` no los ve
  otro puerto. Cámbialo solo si está ocupado (el código y los ajustes de la otra dirección empiezan de cero).
- **El permiso de Google dura una hora y no se renueva solo.** Renovarlo sin ventana exigiría un cliente OAuth de escritorio y guardar en el
  PC un token de renovación: más comodidad a cambio de más superficie de ataque. Hoy basta repetir la acción y se abre la ventana de Google.
- **Sin Electron ni app instalable.** Google no permite iniciar sesión dentro de ventanas incrustadas; el modo actual ya inicia sesión en el
  navegador del sistema.
- **No se publica en ningún servidor.** Todo corre en tu ordenador. Publicarla (Firebase Hosting o GitHub Pages) evitaría instalar Node, pero
  exige alojar el código de la app en Internet y añadir ese dominio a los permitidos de Firebase.
- **Los datos de trabajo no se cifran en el navegador**, igual que en el móvil: compras, clientes, inventario, agenda y datos del emisor
  quedan en el almacenamiento local. A diferencia de una app de iPhone, el perfil del navegador no está aislado de otros programas que se
  ejecutan con tu usuario de Windows. «CERRAR SESIÓN / CAMBIAR DE CUENTA» borra esos datos del navegador; en un PC compartido, ciérrala al
  terminar.
- Los textos nuevos de esta edición **solo existen en español**: el módulo de idiomas deja sin traducir lo que no conoce y en otros
  idiomas se ven en español.

## Compatibilidad de datos

No cambia nada del libro de Google Sheets, de Drive ni de Firestore, y no se añaden campos. Lo que guardas en el PC está en tu libro de
Google, no en el PC, y el móvil lo lee de ahí.
