# Control Fiscal R35 — Eventos con preparación y precio, Pendientes e inventario con códigos

Edición `UI76-20261215-R35` (versión 1.35.0). Parte de la R34 —la fiscalidad, los presupuestos y el modo Windows siguen igual— y
responde a lo que pediste: apuntar en cada evento cuándo hay que empezar a prepararlo y cuánto vale, ver de un vistazo lo que falta por
cobrar o por facturar, y llevar el inventario con una foto y un código (QR, DataMatrix o de barras) por artículo que se escanea con el
móvil para restar o reponer stock. Funciona en iPhone, Android y Windows.

## Funciones nuevas

- **Fecha de preparación en cada evento.** El evento puede ser un día y la preparación empezar antes. Los días de preparación se marcan
  con un anillo violeta en el calendario (desde la fecha de preparación hasta la víspera del evento), la tarjeta del evento dice «Preparar
  desde el …», el panel **🛠 PARA PREPARAR** de la agenda lo recuerda y el formulario avisa, sin impedir guardar, si ese día ya hay otro
  evento o cae dentro de la preparación de otro.
- **Avisos en el iPhone o el Android 5 días antes.** Cada evento avisa por defecto 5 días antes del evento (elegible: 1, 2, 3, 5, 7, 10 o 14
  días, o ninguno), a la hora que ya tenías en Ajustes («Hora del recordatorio»). Si hay fecha de preparación, avisa también ese día. El
  recordatorio de siempre (minutos antes del evento) no cambia. **Los eventos que ya tenías también reciben el aviso de 5 días**: en cada
  uno se puede quitar con «Sin aviso previo». Se programan los avisos de los próximos 90 días, los 40 más cercanos. Si sincronizas con
  Google Calendar, el evento lleva también esos avisos (Calendar admite como mucho 5 y hasta 4 semanas antes).
- **Precio y facturación del evento.** Precio acordado, tipo de IVA (21, 10, 4 o 0 %) y si el precio ya lo incluye, con el cálculo a la
  vista (base + IVA = total). Un evento con precio sin facturar queda **pendiente de facturar**: sale en la agenda, en Pendientes y en el
  Inicio. Un evento ya celebrado sin precio se avisa aparte («⚠ SIN PRECIO»). **🧾 FACTURAR ESTE EVENTO** abre el formulario de factura
  con el cliente y el importe del evento (nada se guarda ni se emite hasta que lo emites tú) y, al emitir esa factura, el evento pasa a
  facturado con su número. También se puede marcar a mano.
- **Pendientes** (tarjeta nueva en el Inicio): todas las **facturas sin pagar** (pendientes y cobradas a medias, con lo que falta; las
  anteriores al control de cobros van aparte como «Cobro sin indicar»), los **ingresos por cobrar**, los **gastos independientes** y los
  **eventos por facturar**. «Gastos independientes» es mi interpretación (ver «Decisiones deliberadas»).
- **Código por artículo y etiquetas para las estanterías.** Cada artículo recibe un código propio `CF-XXXXXX` que no cambia al editarlo,
  se dibuja como **QR**, **DataMatrix** o **código de barras** (Code 128) y se imprime en un PDF: hojas A4 de 24, 40 u 8 etiquetas, o
  etiquetas sueltas de 50 × 30 y 100 × 50 mm para una impresora de etiquetas. Al crear un código, la app comprueba que se vuelve a leer
  en los tres formatos. **ASIGNAR CÓDIGOS** se lo da de una vez a los artículos que ya tenías.
- **Foto de cada artículo.** Con la cámara (solo en el móvil) o eligiendo una imagen. Se reduce a un máximo de 1024 px y se guarda como
  JPEG (unos 150–300 KB en vez de 3–8 MB) y se sube a tu Drive. Se corrige el giro de la cámara.
- **Escáner de stock.** Lee los códigos con la cámara del móvil o del PC, o con un lector USB que teclee. Por defecto **resta** 1 por
  lectura. Para reponer: el botón **SUMAR**, o —como pediste— leer primero un código especial **SUMAR** (`CF-SUMAR`) y después el producto;
  `CF-RESTAR` vuelve a restar. Hay una **hoja de control** en PDF con esos dos códigos. Unidades por lectura (1, 2, 3, 5 o 10), «solo la
  siguiente lectura», sonido y vibración, aviso de stock bajo o agotado, **DESHACER** por lectura y linterna cuando la cámara la tiene.
  La pantalla no se apaga mientras el escáner está abierto (si el dispositivo lo permite). Con la etiqueta delante de la cámara cuenta
  una sola vez. El stock no baja de 0.
- **Envío agrupado y a prueba de cortes.** Lo escaneado se ve al instante y se envía a Sheets en un solo paso (a los 2,5 segundos y al
  cerrar el escáner). Sin conexión queda guardado en el dispositivo, se reenvía solo y sobrevive al cierre de la app y de la sesión. Cada
  envío lleva un número de lote: si la respuesta de Google se pierde y se repite, no se resta dos veces. Los botones **− 1** y **＋ 1** de
  la lista usan el mismo envío.

## Correcciones

- Sin correcciones de errores anteriores en esta edición. Salvo lo declarado arriba, no cambia el comportamiento de iPhone, Android ni
  Windows (el cálculo fiscal, los formatos de la factura y las reglas de Firestore son los de la R34).
- Dos cosas que sí cambian en lo que ya existía: **todos** los eventos avisan 5 días antes (también los antiguos, apartado anterior) y la
  lista del inventario muestra el código de cada artículo y el aviso de los que no lo tienen.
- Un fallo de las pruebas, no de la app: la prueba de la R33 que busca módulos «huérfanos» en `www/` fallaba en cuanto se compilaba el
  paquete de códigos (`cf-codes.bundle.js`, que se carga bajo demanda y por eso no tiene etiqueta `<script>`), es decir, **después de
  abrir la app en Windows** o de ejecutar `npm run build:codes`. Se vio al probar la entrega descomprimida desde cero. Ahora la prueba
  acepta un paquete generado que otro módulo pide por su nombre, y sigue avisando de un módulo normal al que le falte su etiqueta.

## Seguridad

- **La cámara se usa solo mientras el escáner está abierto**, sin guardar ni enviar imágenes: los fotogramas se leen en el dispositivo y
  la cámara se apaga al cerrar. En iPhone se declara con `NSCameraUsageDescription` (en los nueve idiomas de la app) y en Android con
  `android.permission.CAMERA` y la cámara como función **opcional** (la app se sigue instalando en dispositivos sin cámara). **No se
  piden permisos de micrófono, ubicación ni fotos.**
- Dos dependencias nuevas, con versión exacta y fijadas en `package-lock.json`: `bwip-js` 4.11.4 (dibuja los códigos) y `@zxing/library`
  0.21.3 (los lee). Se empaquetan en `www/cf-codes.bundle.js` (unos 355 KB), que **no está en el repositorio** (se genera con
  `npm run build:codes`) y solo se carga al usar los códigos, no al abrir la app. No hacen peticiones de red.
- La foto de un artículo se sube con el mismo permiso de Drive y el mismo método que ya usaba la app; no se piden permisos nuevos de Google.
- La cola de stock sin enviar se guarda en `localStorage` junto a tu cuenta y **sobrevive a «Cerrar sesión» a propósito**: si no, un corte de
  conexión seguido de un cierre de sesión perdería lo escaneado. Solo contiene identificadores de artículo y unidades.
- Siguen pendientes tus pasos manuales de la R33 (UID de administrador, restringir la clave de Firebase), ahora en `INSTRUCCIONES_R35.md`.

## Mantenimiento

- Código nuevo en cuatro módulos: `cf-r35-core.js` (reglas puras: avisos, precio, pendientes, escaneo, cola, etiquetas),
  `cf-r35-features.js` (agenda, evento y Pendientes), `cf-r35-inventory.js` (códigos, foto, etiquetas y escáner) y `cf-r35.css`. El
  generador y lector de códigos está en `codes-entry.js`. Todo se describe en `ARCHITECTURE.md`.
- Los workflows de **iOS y Android** compilan el paquete de códigos (`npm run build:codes`) antes de añadir la plataforma y fallan si
  falta (`test -s www/cf-codes.bundle.js`); el de iOS comprueba además que la IPA lleva el texto de permiso de cámara en el `Info.plist` y
  en los nueve idiomas, y el de Android que el manifiesto lleva el permiso. `tools/patch-android.cjs` añade la cámara al manifiesto (una
  sola vez, aunque se ejecute dos veces). El paso de limpieza de iOS deduce los ficheros de `index.html` y ya conserva los módulos nuevos
  (40 ficheros). Los artefactos pasan a llamarse `ControlFiscal-R35-…`.
- El servidor de Windows (`tools/serve-windows.cjs`) también compila el paquete de códigos la primera vez.
- `tests/r33-workflows.test.cjs` tenía escrito el número de edición en una comprobación de `bump-version` y el propio `bump-version` lo
  reescribía; ahora se compone con una constante, y no se rompe en cada edición.
- Para la próxima edición: `node tools/bump-version.cjs R36`.

## Pruebas

- **469 pruebas de Node, todas correctas** (`npm test`): 345 heredadas de la R34 y 124 nuevas (reglas puras 27, acciones sobre
  Sheets 15, generación y lectura de códigos 13, la aplicación completa sobre jsdom 15 de agenda y Pendientes y 30 de inventario y
  escáner, compilación y permisos 7, PDF real de etiquetas leído por un decodificador independiente 6, textos en inglés 2 y
  documentación 9). Dan el mismo resultado con o sin el paquete de códigos generado en `www/`.
- **Los códigos se prueban de ida y vuelta**: la app genera QR, DataMatrix y Code 128, los dibuja en el PDF de etiquetas, el PDF se
  convierte a imagen con `pdftoppm` y lo lee **zxing-cpp**, una biblioteca distinta de la que usa la app, en hojas de 24 y de 40 etiquetas,
  etiquetas sueltas y la hoja SUMAR / RESTAR. Como prueba de la prueba: en una hoja de 40 etiquetas el código de barras solo se lee desde
  unos 200 ppp (QR y DataMatrix, desde 72), y por eso la guía recomienda QR o DataMatrix para etiquetas pequeñas.
- **Recorrido en un Chrome real con una cámara simulada** (Linux, sin pantalla): la app imprime sus propias etiquetas, se convierten en
  un vídeo que hace de cámara y el escáner lee ese vídeo. 14 comprobaciones de lectura (QR con una unidad por pasada y sin lecturas
  dobles, SUMAR por DataMatrix y por código de barras, RESTAR y dos productos seguidos, el stock enviado a Sheets, la cámara apagada al
  cerrar), 50 de maquetación en cinco tamaños de pantalla (PC, tableta, móvil, móvil pequeño y móvil apaisado: sin solapes, vídeo visible,
  botones alcanzables), 11 de la foto (una foto de 4032 × 3024 con giro EXIF de 2,6 MB pasa a 768 × 1024; HEIC falso y un texto que se
  hace pasar por JPG se rechazan con su mensaje) y 20 de las páginas (agenda, evento, Pendientes e Inicio en PC y en móvil). Esas
  comprobaciones son de una sola vez: no van en el ZIP. Con el Chrome real se encontraron y corrigieron tres fallos de maquetación que
  jsdom no puede ver: el vídeo del escáner aplastado en pantallas bajas, las casillas descuadradas respecto a su texto, y un hueco de 58 px en
  Pendientes porque la app da a cada etiqueta `<section>` un relleno de página. Ahora hay una prueba que lo vigila.
- **Se rompió a propósito el código en 36 puntos** (signo del stock, antirrebote, tope en 0, aviso de 5 días, IVA incluido, borradores
  como facturas, cobros parciales, lote repetido, códigos duplicados, orden de guardado de la ficha, foto sin reducir ni comprimir, cámara
  que no se apaga, envío al cerrar, reglas de maquetación…). **Los detecta alguna prueba en los 36.** Al principio 3 pasaban sin que
  ninguna prueba lo notara (que `CF-RESTAR` se tomara por un producto, el aviso «sin precio» de la agenda y el envío del stock al cerrar
  el escáner): se añadieron pruebas para cada uno. Con la misma idea se rompieron otras 15 cosas de las pruebas de documentación y de
  textos en inglés (una cifra de un ejemplo, la versión de una dependencia, un botón que la guía cita y la app no tiene, una frase en
  inglés con una errata, un texto fijo nuevo sin traducir…): también las detecta alguna prueba.

## Lo que NO se ha podido comprobar

- **No se ha probado en un iPhone ni en un Android.** Ni la lectura con la cámara real, ni la ventana de permiso de cámara, ni los avisos
  del móvil a 5 días, ni el escáner con una etiqueta impresa de verdad (el brillo, el enfoque y la luz de una estantería no se pueden
  simular). El recorrido de Chrome usa una cámara simulada con etiquetas perfectas. **Prueba primero con 2 o 3 etiquetas impresas
  antes de pegarlas todas** (apartado 5.1 de `INSTRUCCIONES_R35.md`).
- **No se ha probado en Windows.** Lo del apartado anterior y, además, la cámara de un PC con Edge, un lector USB real y la
  descarga del PDF de etiquetas en `localhost` solo se probaron en Chrome en Linux.
- **No se ha compilado con Xcode ni con Gradle, no se ha ejecutado GitHub Actions** y no se ha podido ver cómo queda el permiso de
  cámara en la IPA o el APK: las comprobaciones del workflow existen, pero no han corrido.
- **No se ha probado un inicio de sesión real de Google**: Google y Firebase estuvieron simulados.
- **Qué archivos de Drive se pueden leer de una aplicación a otra.** La foto de un artículo se sube con el permiso `drive.file`; si la
  subió otro dispositivo, puede no verse en este (el visor da un 404 de Drive y hay que abrirla fuera). Igual que con los justificantes
  desde la R34.
- **Escanear desde dos dispositivos a la vez.** Cada envío suma o resta sobre el stock que hay en Sheets, así que dos envíos sucesivos no se
  pisan, pero no se ha probado que dos envíos simultáneos sobre el mismo artículo se apliquen los dos.
- **Lectores USB láser:** solo leen códigos de barras. Las etiquetas QR y DataMatrix necesitan la cámara o un lector de imagen 2D.
- **Textos en otros idiomas:** las frases fijas de las pantallas nuevas (179) están en español e inglés. El catalán, el neerlandés y el
  polaco heredan el inglés; el francés, el alemán, el italiano y el portugués muestran el español (lo hace el módulo de idiomas). Lo
  que lleva números o nombres («2 facturas», «hace 75 días», el aviso «SIN PRECIO · 1», los avisos del móvil y los mensajes del escáner
  con cantidades) y los PDF de etiquetas están solo en español. Una prueba vigila que ninguna frase fija nueva se quede sin traducir.
- No se ha probado en un móvil con **muchos eventos y muchos artículos** a la vez (hasta 40 avisos programados y 400 códigos por tanda).
- El resumen trimestral es una ayuda: **no sustituye a tu gestor** ni a la declaración.

## Decisiones deliberadas

- **«Gastos independientes».** No existía ese término en la app. Lo he interpretado como lo que gastas **fuera de «Compras»**: el material de
  cada ingreso independiente más las facturas de material de cada proyecto, con el total por proyecto y un selector de período. Si te
  referías a otra cosa, dímelo.
- **El aviso de 5 días cuenta desde el día del evento**, no desde la preparación: la preparación tiene su propio aviso el día que empieza.
  El motivo es que «5 días antes» es el margen para reservar la fecha; la preparación ya es el compromiso.
- **Código propio `CF-XXXXXX`, no el de fábrica.** El escáner solo reconoce los códigos que genera la app. Asociar el código de barras
  (EAN) que trae cada producto es lo siguiente que haría, y requiere un campo nuevo por artículo (`codigoExterno`) y decidir qué hacer
  cuando dos productos comparten código. Los caracteres del código evitan la I, la L, la O y la U para no confundirlos al leerlos.
- **El escáner empieza siempre en RESTAR** cada vez que lo abres (así no se suma por error con lo que quedó de la vez anterior). El modo se
  queda hasta que lo cambies o lo cierres; con «Después de sumar una lectura, volver a RESTAR» solo cuenta la siguiente. Un código de control entre dos lecturas del mismo producto reinicia el antirrebote, así que «SUMAR» y el mismo producto
  funcionan seguidos.
- **El stock nunca baja de 0**, ni en el móvil ni al enviarlo a Sheets. Una lectura que no puede restar más avisa y no cambia nada.
- **Sin avisos en segundo plano en Windows.** Un navegador no puede lanzar una notificación si no está abierto; en el PC los eventos por
  preparar y por facturar están a la vista en la agenda y en Pendientes.
- **Una sola foto por artículo** y de tamaño reducido: las celdas de Sheets admiten como mucho 50.000 caracteres y la foto va a Drive, no a
  la hoja. En un iPhone la foto se abre aunque sea HEIC porque WebKit sabe leerlo (no se ha podido probar en un iPhone real);
  en Windows un HEIC normalmente no se puede leer y la app pide una imagen JPG o PNG.
- **Un código no se reutiliza ni se cambia.** Un artículo conserva el suyo toda su vida; si se elimina, su etiqueta deja de valer
  («Código no registrado»).
- **Los datos de trabajo no se cifran en el navegador**, igual que en el móvil (ver `ARCHITECTURE.md`).

## Compatibilidad de datos

- **Eventos** (hoja Agenda): campos opcionales nuevos `preparacion` (fecha), `avisoPrevioDias` (1 a 28 o `none`), `precio`, `precioIva` (21, 10, 4
  o 0), `precioIvaIncluido`, `facturado`, `facturaNumero` y `facturadoEn`. Un evento sin ellos sigue siendo válido (avisa 5 días antes por
  defecto, sin precio ni preparación).
- **Inventario**: campo `codigo` (`CF-XXXXXX`, único) y un campo interno `lotes` (los 8 últimos envíos de stock, para no repetirlos). Las
  acciones nuevas son `ajustarInventario` y `guardarCodigosInventario`. El diario `CF_Registros_v2` sigue siendo de solo añadir.
- **Mezclar versiones es peligroso.** Un guardado hecho desde la R34 o anterior **reemplaza el registro completo** con lo que esa versión
  conoce: si editas desde ella un evento con precio y preparación, o un artículo con código, esos campos se pierden. **Actualiza el móvil
  y el PC a la R35 a la vez** antes de seguir editando eventos y artículos.
- En el dispositivo se guardan ajustes del escáner (unidades por lectura, «volver a RESTAR» y sonido), las preferencias de las etiquetas y
  la cola de stock sin enviar (claves `cf_r35_…`, que «Cerrar sesión» borra salvo la cola).
