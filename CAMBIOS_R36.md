# Control Fiscal R36 — Código con el tipo de material, etiquetas por selección e Inicio simétrico

Edición `UI76-20261216-R36` (versión 1.36.0). Parte de la R35 —eventos con preparación y precio, Pendientes, fotos, escáner, la
fiscalidad, los presupuestos y el modo Windows siguen igual— y responde a lo que pediste: que el código de cada artículo empiece por las
3 primeras letras de su tipo de material, poder marcar los artículos que quieras (como en la galería de fotos del iPhone) y mandar a
imprimir sus etiquetas con el símbolo a un lado, el nombre a su derecha y el número de código abajo y centrado, y que los dos botones del
Inicio tengan el mismo tamaño. Funciona en iPhone, Android y Windows.

## Funciones nuevas

- **El código lleva las 3 primeras letras del tipo de material.** «Altavoces» → `ALT-XXXXXX`, «Truss» → `TRU-XXXXXX`, «Cables» →
  `CAB-XXXXXX`. El tipo es el de **Tipo de material** en la ficha del artículo, en mayúsculas y sin acentos, sin contar números ni signos.
  Un tipo de 2 letras («TV») da 2 (`TV-XXXXXX`); sin tipo o con menos de 2 letras, `OTR-XXXXXX`. En el formulario ya se ven las letras
  antes de guardar (`ALT-······`) y siguen al tipo mientras lo eliges o escribes uno nuevo. El código **no cambia al editar** el
  artículo ni al cambiarle el tipo. Los `CF-XXXXXX` de la R35 siguen valiendo; para estrenar las letras, **CÓDIGO NUEVO**.
- **Seleccionar artículos como en la galería de fotos.** **☑ SELECCIONAR**, en Inventario, pone un círculo en cada artículo y en cada
  tipo de material (tocar el tipo marca o desmarca todos los suyos, y queda a medias si solo hay algunos). **TODOS** y **NINGUNO** actúan
  sobre lo que se ve con el buscador y el filtro; el contador dice cuántos hay y cuántos están ocultos por el filtro. **CANCELAR**, la
  tecla Esc o salir de Inventario terminan la selección.
- **Imprimir lo seleccionado.** **IMPRIMIR (n)** crea un PDF con una etiqueta por artículo marcado y lo entrega: hoja de compartir en el
  móvil (imprimir con AirPrint o la impresora que haya, o guardar el PDF) y descarga en Windows. Los marcados sin código lo reciben al
  imprimir. **FORMATO** abre los ajustes de las etiquetas con la selección ya puesta y **CÓDIGO NUEVO** renueva el código de los
  marcados, con confirmación.
- **Etiqueta nueva.** Símbolo a la izquierda, nombre del artículo a su derecha y número de código abajo y centrado. El símbolo es el que
  cada artículo tiene elegido (QR, DataMatrix o código de barras) —«El de cada artículo» es ahora la opción que viene marcada— o el mismo
  para todos si se elige. La ubicación ya no se imprime por defecto. El nombre largo baja de tamaño y, si ni así cabe, se corta. Las
  etiquetas salen por tipo de material (de la A a la Z) y, dentro de cada tipo, por nombre. El símbolo elegido en la ficha se guarda con
  el artículo (`codigoTipo`).
- **Código de barras que se lee en etiquetas pequeñas.** Las barras no bajan de 0,25 mm y su caja lleva 6 módulos de margen. En las
  etiquetas de 48,5 × 25,4 mm y de 50 × 30 mm, donde de lado no caben, las barras van arriba a todo lo ancho, con el nombre centrado debajo y
  el número abajo del todo.
- **Inicio.** **PENDIENTES** y **TODOS LOS MOVIMIENTOS** miden lo mismo en todas las pantallas: uno encima del otro en el móvil y uno al
  lado del otro desde 700 px de ancho.

## Correcciones

- **Inicio**: los botones **PENDIENTES** y **TODOS LOS MOVIMIENTOS** tenían distinta altura porque eran de distinta clase de tarjeta y
  uno llevaba más texto. Ahora los dos están en una cuadrícula de filas iguales y se comprobó con medidas, en un Chrome real, en cinco
  tamaños de pantalla.
- Salvo lo declarado arriba, no cambia el comportamiento de iPhone, Android ni Windows: el cálculo fiscal, los formatos de la factura,
  los eventos, Pendientes, el escáner y las reglas de Firestore son los de la R35.
- Tres cosas cambian en lo que ya existía: las etiquetas salen con el diseño nuevo (el nombre ya no va bajo el símbolo), la ubicación
  deja de imprimirse si no la pides y los artículos nuevos reciben un código con letras en vez de `CF-`.

## Seguridad

- **Sin permisos nuevos ni dependencias nuevas.** Se siguen usando `bwip-js` 4.11.4 y `@zxing/library` 0.21.3, fijadas en
  `package-lock.json`. No se piden cámara, micrófono, ubicación ni fotos más allá de lo que ya hacía la R35.
- El PDF de etiquetas se crea en el dispositivo y solo sale por la hoja de compartir o la descarga que elijas. Lleva el nombre y el
  código de los artículos marcados, y nada más.
- **El formato del código se valida al guardar** (en `cf-google-data.js`): solo se acepta `AAA-XXXXXX` o `AA-XXXXXX` (2 o 3 letras
  mayúsculas, un guion y seis caracteres del alfabeto sin I, L, O ni U), se rechazan los códigos de control (`CF-SUMAR`, `CF-RESTAR`)
  como código de artículo, dos artículos no pueden compartir código y el símbolo guardado solo puede ser `qr`, `dm` o `c128`.
- Siguen pendientes tus pasos manuales de la R33 (UID de administrador, restringir la clave de Firebase), ahora en `INSTRUCCIONES_R36.md`.

## Mantenimiento

- No hay ficheros nuevos en `www/`: los cambios están en `cf-r35-core.js` (prefijo del tipo, símbolo de cada artículo, geometría de la
  etiqueta, orden de impresión y estado de los círculos), `cf-r35-inventory.js` (selección, impresión, renovar códigos, dibujo de la
  etiqueta y cuadro del código), `cf-google-data.js` (formato del código y `codigoTipo`), `index.html` (barra de selección, cuadrícula
  del Inicio) y `cf-r35.css`. El paso de limpieza de iOS conserva los mismos ficheros de `www/` que en la R35 (40 ficheros). Todo se describe en
  `ARCHITECTURE.md`.
- Los workflows de **iOS y Android** solo cambian el nombre de la edición: `UI76-20261216-R36` y los artefactos `ControlFiscal-R36-…`.
- Las etiquetas ahora se deducen de una sola función pura (`labelParts` en `cf-r35-core.js`), que usan el PDF, las pruebas y la medición
  de legibilidad: así una prueba puede decir «el símbolo está a la izquierda y el número centrado abajo» sin copiar la maquetación.
- La prueba de los documentos pasa a llamarse `tests/r36-docs.test.cjs` y comprueba también lo nuevo de esta edición (la tabla de
  letras, el orden de las etiquetas, las barras apiladas, los botones de la selección y el Inicio). Los documentos de la R35 ya no se
  entregan: siguen en tu proyecto.
- Para la próxima edición: `node tools/bump-version.cjs R37`.

## Pruebas

- **Batería completa (`npm test`): 505 pruebas, todas correctas** (469 en la R35). 52 son de esta edición: el prefijo del código y el
  símbolo de cada artículo (reglas, servidor y la aplicación completa), el modo selección, imprimir lo marcado (también sin conexión y
  cuando a un artículo no se le puede guardar el código), CÓDIGO NUEVO, la maquetación de las etiquetas y los documentos. También se
  pasó en una copia limpia extraída del ZIP (`npm ci`, las cuatro compilaciones y la batería).
- **El PDF de verdad, leído por otro lector (13 pruebas).** El PDF que genera la app se convierte a imagen con `pdftoppm` y lo lee un
  decodificador distinto del de la app (zxing-cpp); con `pdftotext` se comprueban las posiciones: el símbolo a la izquierda, el nombre
  a su derecha y el número centrado debajo, con QR, DataMatrix y código de barras, en las cinco hojas, con nombres largos, con y sin
  ubicación y con símbolos distintos en la misma hoja. Resolución mínima a la que se leyeron las seis etiquetas de prueba: el QR y el
  DataMatrix, **72 ppp** en las cuatro hojas medidas; el código de barras, **200 ppp** (a 150 ppp, de 2 a 6 de 6 según la hoja; a
  100 ppp o menos, pocas o ninguna). Una impresora normal imprime a 300 ppp o más, por encima de eso; aun así, la guía pide probar
  primero con 2 o 3 etiquetas.
- **Chrome real (Playwright, con Google y Firebase simulados).** Seis recorridos de 22 comprobaciones cada uno, en cinco tamaños de
  pantalla (1280 × 900, 820 × 1180, 390 × 844, 360 × 640 y 844 × 390, el móvil tumbado) y uno en inglés: crear un artículo en la ficha
  con un tipo nuevo («Altavoces» → `ALT-`), marcar como en Fotos (una tarjeta, un tipo entero y otra tarjeta), imprimir, descargar el
  PDF y leerlo con zxing-cpp (los 4 códigos, el símbolo de cada artículo, el orden por tipo y nombre y la posición de cada cosa en la
  etiqueta) y comprobar que la última tarjeta de la lista no queda tapada por la barra. Aparte se midió el **Inicio** en los cinco
  tamaños: PENDIENTES y TODOS LOS MOVIMIENTOS miden exactamente lo mismo (539 × 78, 389 × 78, 358 × 78, 328 × 78 y 371 × 78 px) y siguen
  igual si uno de los dos textos se alarga (en el móvil crecen juntos, de 78 a 84,4 px). Los recorridos de la R35 (etiquetas, hoja de
  control, escáner con vídeo, foto y páginas) se repitieron sin cambios.
- **Ese recorrido encontró un fallo mío antes de la entrega**: con la lista desplazada hasta el final, la barra de IMPRIMIR tapaba 64 de
  los 73 px de la última tarjeta y no se podía marcar. Está corregido (la tarjeta acaba ahora 22 px por encima de la barra) y una
  prueba vigila el margen que lo evita.
- **51 roturas deliberadas** (estropeo el código o la guía a propósito y compruebo que alguna prueba lo detecta): las tres letras del
  prefijo, los acentos, el centrado del número, el orden de impresión, las barras apiladas y su grosor mínimo, la selección, el aviso de
  CÓDIGO NUEVO, la cuadrícula del Inicio, la barra, el inglés y las cifras de las guías. **Todas se detectan.** Una se escapaba en la
  primera pasada (imprimir cuando a un artículo no se le puede guardar el código) y ahora tiene su prueba.
- **Lo que no hacen estas pruebas**: leer códigos al azar con el lector de la app (ver abajo) ni imprimir en papel. Para las etiquetas
  comparan el dibujo del PDF con los módulos del código, que es exacto, y solo leen códigos fijos conocidos.

## Lo que NO se ha podido comprobar

- **No se ha probado en un iPhone ni en un Android.** Ni la hoja de compartir con una impresora de verdad (AirPrint u otra), ni la
  lectura con la cámara de una etiqueta impresa, ni la ventana de permiso de cámara, ni los avisos del móvil. Las etiquetas **no se han
  impreso en papel**: el PDF se convirtió a imagen y lo leyó otro lector distinto del de la app. **Prueba primero con 2 o 3 etiquetas
  impresas antes de pegarlas todas** (apartado 5.1 de `INSTRUCCIONES_R36.md`): la tinta, el papel y la escala de la impresora no se
  pueden simular.
- **No se ha probado en Windows.** Lo anterior y, además, la descarga del PDF de etiquetas y su impresión desde el navegador solo se
  probaron en un Chrome de Linux sin pantalla.
- **No se ha compilado con Xcode ni con Gradle, no se ha ejecutado GitHub Actions** y no se ha podido ver la IPA ni el APK: las
  comprobaciones de los workflows existen, pero no han corrido.
- **No se ha probado un inicio de sesión real de Google**: Google y Firebase estuvieron simulados.
- **No se ha visto en Safari, el motor del iPhone.** La barra de acciones, que se queda pegada abajo, y la cuadrícula del Inicio se
  midieron solo en Chrome. Si en el iPhone la barra tapa la última tarjeta o queda mal colocada, dímelo con una captura.
- **El lector de la app y algunos QR.** El lector que lleva la app (`@zxing/library`, en JavaScript) no consigue leer algunos QR válidos
  cuando la imagen tiene ciertos tamaños. Medido con QR al azar dibujados como en la etiqueta de 70 × 37 mm: no leyó entre el 3 y el 6 %
  a 8 y a 12 píxeles por milímetro (en 12 píxeles por milímetro, los `ALT-` fallaron bastante más que el resto: cerca del 14 % frente a
  menos del 3 %); con los `CF-` de la R35 pasa igual. El DataMatrix falló menos de 2 de cada 1.000 y el código de barras ninguno. Al
  crear un código, la app ya comprueba que se vuelve a leer en varias escenas de cámara y descarta los que no (`selfTest`), pero eso
  no cubre estos tamaños limpios y ampliados. Es una limitación de las imágenes sintéticas perfectas: una cámara cambia de tamaño y de
  enfoque de un fotograma a otro, y en la prueba con la cámara simulada de la R35 se leyeron todos. Aun así, **no lo he podido
  probar con una cámara real**: si una etiqueta QR cuesta de leer, acércala o aléjala un poco, o elige **DataMatrix** para ese artículo
  (ficha → «Código de estantería») e imprímela otra vez. Por eso las pruebas **no leen códigos al azar**: comparan el dibujo del PDF con
  los módulos del código (exacto) y solo leen códigos fijos conocidos.
- **Escanear o guardar desde dos dispositivos a la vez.** Cada envío suma o resta sobre el stock que hay en Sheets, pero no se ha probado
  que dos envíos simultáneos sobre el mismo artículo se apliquen los dos, ni dos renovaciones de código a la vez.
- **Lectores USB láser:** solo leen códigos de barras. Las etiquetas QR y DataMatrix necesitan la cámara o un lector de imagen 2D.
- **Textos en otros idiomas:** las frases fijas de las pantallas nuevas (202) están en español e inglés. El catalán, el neerlandés y el
  polaco heredan el inglés; el francés, el alemán, el italiano y el portugués muestran el español (lo hace el módulo de idiomas). Lo que
  lleva números o nombres («3 seleccionados», «2 artículos», «hace 75 días», los avisos del móvil, los mensajes del escáner con
  cantidades) y los PDF de etiquetas están solo en español. Una prueba vigila que ninguna frase fija nueva se quede sin traducir.
- No se ha probado con **cientos de artículos marcados a la vez** (la lista se pinta entera; el PDF se crea de golpe).
- El resumen trimestral es una ayuda: **no sustituye a tu gestor** ni a la declaración.

## Decisiones deliberadas

- **«Las 3 primeras letras del tipo de material».** En la app, lo único que dice de qué material es un artículo es su **Tipo de
  material** (el campo `categoria`), así que de ahí sale el prefijo. Un tipo de 2 letras da 2; sin tipo o con menos de 2 letras, `OTR`
  (como «Otros» en la lista). Dos tipos con las mismas 3 letras dan códigos que empiezan igual y siguen siendo únicos por sus seis
  caracteres.
- **Los códigos `CF-` de la R35 no se cambian solos.** Cambiarlos sin que lo decidas dejaría sin valor las etiquetas que ya hayas
  pegado. Se estrenan las letras con **CÓDIGO NUEVO**, que pregunta antes. **Cambiar el tipo de un artículo tampoco cambia su código**,
  por la misma razón.
- **«El que tenga» (QR, DM o barras) lo he entendido como el símbolo de cada artículo.** Cada ficha guarda el suyo y, por defecto,
  «El de cada artículo» respeta uno a uno. A los que no han elegido ninguno les toca el último símbolo que elegiste en una ficha, o QR.
  Si lo que querías era otra cosa (un símbolo fijo por tipo de material, por ejemplo), dímelo.
- **Orden de las etiquetas: por tipo de material y nombre**, no por el orden en que se marcan: así las etiquetas de un mismo material
  quedan juntas en la hoja y la hoja siempre sale igual.
- **Marcar es tocar** (un clic en Windows). No hay arrastrar para marcar varios ni mantener pulsado, como en Fotos: no se ha probado en
  un iPhone cómo se comportaría con el desplazamiento de la lista y no valía la pena arriesgar el toque normal. Se puede añadir.
- **Imprimir desde la lista da código a quien no lo tiene.** Es lo que se espera al pulsar IMPRIMIR sobre un artículo nuevo, y solo se
  tocan los marcados.
- **La ubicación no se imprime por defecto**, porque tu formato era símbolo, nombre y número. Se activa con **Ubicación**.
- **Inicio**: una columna en el móvil y dos desde 700 px, con la misma altura mínima. Juntos crecen si uno de los dos textos se alarga.
- **Lo decidido en la R35 sigue igual.** «Gastos independientes» es mi interpretación (lo que gastas fuera de «Compras»); el aviso de 5
  días cuenta desde el día del evento; el escáner empieza siempre en RESTAR y el stock nunca baja de 0; no hay avisos en segundo plano
  en Windows; una sola foto por artículo; el código es propio, no el EAN de fábrica (asociarlo pediría un campo nuevo, `codigoExterno`).
- **Los datos de trabajo no se cifran en el navegador**, igual que en el móvil (ver `ARCHITECTURE.md`).

## Compatibilidad de datos

- **Inventario**: el campo `codigo` puede ser `AAA-XXXXXX`, `AA-XXXXXX` (letras del tipo) o el `CF-XXXXXX` de la R35, y es único en
  todo el inventario. Campo opcional nuevo `codigoTipo` (`qr`, `dm` o `c128`); un artículo sin él se imprime con el símbolo de
  respaldo. El diario `CF_Registros_v2` sigue siendo de solo añadir.
- **Acciones de Sheets**: no hay ninguna nueva. **CÓDIGO NUEVO** y los códigos que se crean al imprimir usan `guardarCodigosInventario`,
  que ya existía (escribe el código y comprueba que no lo tenga otro artículo); `guardarInventario` valida ahora el formato de 2 o 3
  letras y el campo `codigoTipo`.
- **Mezclar versiones es peligroso.** Una R35 solo reconoce códigos `CF-`: un artículo con código de letras le parece «sin código» y, si
  lo guarda desde la R35, le pone un `CF-` nuevo y la etiqueta pegada deja de valer. Y un guardado hecho desde la R34 o anterior
  **reemplaza el registro completo** con lo que esa versión conoce: pierde el código, el símbolo, el precio y la preparación.
  **Actualiza el móvil y el PC a la R36 a la vez** antes de seguir editando artículos.
- En el dispositivo se guardan ajustes del escáner (unidades por lectura, «volver a RESTAR» y sonido), las preferencias de las etiquetas
  (ahora en `cf_r36_label_prefs`, que recoge lo que había en `cf_r35_label_prefs`) y la cola de stock sin enviar (claves `cf_r35_…`,
  que «Cerrar sesión» borra salvo la cola).
