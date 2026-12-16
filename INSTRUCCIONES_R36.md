# Control Fiscal R36 — Código con el tipo de material, etiquetas por selección e Inicio simétrico

## 1. Lo nuevo de la R36 y cómo usarlo

Todo vale en iPhone, Android y Windows, con los mismos datos: viven en tu Google Sheets y tu Google Drive. Lo único que cambia entre
dispositivos son los avisos en segundo plano, que solo existen en el móvil (apartado 1.9). La R36 parte de la R35 —eventos, Pendientes,
fotos, escáner y todo lo fiscal siguen como estaban— y hace lo que pediste: el código del artículo con las letras de su tipo de
material (1.1), elegir artículos «como en la galería de fotos» e imprimir sus etiquetas en la impresora que quieras (1.2 y 1.3) y los
dos botones del Inicio con el mismo tamaño (1.4). Del 1.5 al 1.10 está lo de la R35, con lo que ha cambiado.

> **Actualiza el móvil y el PC a la R36 a la vez.** Una R35 no entiende los códigos con letras (`ALT-…`): los toma por «sin código» y, si
> editas desde ella un artículo que ya tiene uno, le pone un `CF-` nuevo y la etiqueta pegada deja de valer.

### 1.1 El código lleva las 3 primeras letras del tipo de material

El tipo es el que eliges en **Tipo de material** al crear o editar un artículo (Inventario). El código nuevo empieza por sus 3 primeras
letras, en mayúsculas y sin acentos, y sigue con un guion y seis caracteres:

| Tipo de material | Código nuevo |
|---|---|
| Altavoces (o Altavoz) | `ALT-4F8K2Q` |
| Truss | `TRU-4F8K2Q` |
| Cables | `CAB-4F8K2Q` |
| Iluminación | `ILU-4F8K2Q` |
| TV (solo tiene 2 letras) | `TV-4F8K2Q` |
| Sin tipo, o con menos de 2 letras («12 V») | `OTR-4F8K2Q` |

- Los números, los espacios y los signos del nombre del tipo no cuentan como letras: «2 Altavoces» también da `ALT-`.
- Hasta que se guarda, el cuadro **Código de estantería** del artículo ya enseña las letras que tendrá (`ALT-······`, con la nota «Se
  asignará al guardar el artículo») y las cambia en cuanto cambias el tipo o escribes el nombre de un tipo nuevo. Al guardar se crea el
  código entero.
- **El código no cambia al editar el artículo**, tampoco si luego le cambias el tipo: una etiqueta ya pegada seguiría valiendo.
- **Los artículos que ya tenías** conservan su código `CF-XXXXXX` y su etiqueta sigue funcionando. Para que pasen a llevar las letras de
  su tipo: **☑ SELECCIONAR**, márcalos (o **TODOS**) y **CÓDIGO NUEVO** (apartado 1.2). Las etiquetas que tuvieran pegadas con el código
  antiguo dejarán de valer y habrá que imprimirlas otra vez; la app te lo dice antes y no cambia nada hasta que aceptas.
- Dos tipos con las mismas tres letras («Altavoces» y «Altavoz activo») dan códigos que empiezan igual: no pasa nada, porque lo que
  hace único a cada código son los seis caracteres, y la app no deja que dos artículos tengan el mismo.
- Los códigos de control **`CF-SUMAR`** y **`CF-RESTAR`** del escáner no cambian.

### 1.2 Seleccionar artículos como en la galería de fotos e imprimir sus etiquetas

Inventario → **☑ SELECCIONAR** (sobre la lista de material):

1. Cada artículo y cada tipo de material muestra un **círculo**. Toca un artículo (en cualquier sitio de su tarjeta) para marcarlo o
   desmarcarlo. Toca el título de un tipo para marcar o desmarcar **todos los de ese tipo**; su círculo queda a medias si solo están
   marcados algunos. **TODOS** marca lo que ves ahora en la lista (con el buscador y el filtro de tipo que tengas) y **NINGUNO** lo
   desmarca. Arriba se cuenta lo marcado («3 seleccionados»); si el filtro esconde alguno de los marcados lo dice («· 1 oculto por el
   filtro») y se imprime igualmente.
2. Abajo aparece una barra con tres botones: **IMPRIMIR (n)**, **FORMATO** y **CÓDIGO NUEVO**. Mientras no haya nada marcado están
   apagados.
3. **IMPRIMIR** crea un PDF con **una etiqueta por artículo marcado** (tantas copias como tengas puestas en **FORMATO**) y lo entrega: en
   el iPhone y el Android se abre la hoja de compartir (elige **Imprimir** para tu impresora —AirPrint u otra— o guarda el PDF); en
   Windows se descarga el PDF para abrirlo e imprimirlo. Imprímelo **al 100 %** (en «Tamaño real», no en «Ajustar a la página»), con la
   impresora que quieras: hojas A4 de etiquetas adhesivas o una impresora de etiquetas.
4. **FORMATO** abre los ajustes de las etiquetas (apartado 1.3) con tu selección ya marcada.
5. **CÓDIGO NUEVO** da un código nuevo, con las letras de su tipo, a los marcados. Antes pregunta, y avisa si algún marcado ya tenía uno
   (sus etiquetas pegadas dejarían de valer).
6. **CANCELAR**, la tecla Esc o salir de Inventario terminan la selección; no se acuerda de lo que habías marcado.

- **Los marcados que aún no tienen código lo reciben al imprimir**, con las letras de su tipo; el mensaje de después dice cuántos
  códigos nuevos se han creado. Si no hay conexión con Google y no se pueden guardar, avisa y no imprime esos.
- **Orden de impresión**: por tipo de material de la A a la Z (los artículos sin tipo, bajo «Otros») y, dentro de cada tipo, por nombre.
  No es el orden en que los marcaste ni exactamente el de la lista de la pantalla.
- Tocar es la única forma de marcar: no se arrastra el dedo ni se mantiene pulsado. En Windows es un clic.

### 1.3 Las etiquetas: qué lleva cada una y cómo se ajustan

Cada etiqueta lleva **el símbolo a la izquierda, el nombre del artículo a su derecha y, abajo y centrado, el número de código** (por
ejemplo `ALT-4F8K2Q`). La ubicación ya no se imprime, salvo que marques **Ubicación**: entonces va bajo el nombre.

Se ajustan en Inventario → **🏷️ ETIQUETAS** (o con **FORMATO** en el modo selección, o con **🏷️ ETIQUETA DE ESTE ARTÍCULO** dentro de un artículo):

1. **Tipo de código**: **El de cada artículo** (viene marcado), **QR**, **DataMatrix** o **Código de barras** (un Code 128). «El de cada
   artículo» imprime cada etiqueta con el símbolo que ese artículo tiene elegido en su ficha (cuadro «Código de estantería»): en una misma hoja puede haber
   uno en QR, otro en DataMatrix y otro en barras. A los que no han elegido ninguno les toca el último que elegiste en una ficha (QR si
   nunca has elegido). Si eliges QR, DataMatrix o Código de barras en lugar de «El de cada artículo», todas salen con ese. («El que
   tenga», de tu petición, lo he entendido así; si querías otra cosa, dímelo.)
2. **Hoja o etiqueta**: «Hoja A4 · 24 etiquetas (70 × 37 mm)» (viene marcada), «Hoja A4 · 40 etiquetas (48,5 × 25,4 mm)», «Hoja A4 · 8 etiquetas
   grandes (99 × 67 mm)», o una etiqueta suelta de 50 × 30 o 100 × 50 mm para una impresora de etiquetas (una por página).
3. Las **Copias de cada una** (1 a 5) y qué texto lleva: **Nombre**, **Código** y **Ubicación** (esta, sin marcar). Sin nombre ni número el
   símbolo ocupa la etiqueta; con solo el número, va centrado debajo.
4. Marca los artículos (**TODOS**, **NINGUNO** o uno a uno; hay buscador). La app recuerda tu elección.
5. **CREAR PDF DE ETIQUETAS**: en el móvil se abre la hoja de compartir (imprimir con AirPrint, guardar…); en Windows se descarga el PDF.
   Imprímelo **al 100 %** (en «Tamaño real», no en «Ajustar a la página»).

- **Nombres largos**: la letra baja de tamaño para que quepa el nombre entero y, si ni así cabe, se corta con tres puntos.
- **Orden**: igual que al imprimir desde la selección (por tipo de la A a la Z y por nombre).
- **Código de barras en etiquetas pequeñas.** Un Code 128 necesita barras de al menos 0,25 mm para leerse bien. De lado caben en la
  hoja de 70 × 37 mm, en la de 99 × 67 mm y en la de 100 × 50 mm. En la de 48,5 × 25,4 mm y en la de 50 × 30 mm no caben, y entonces
  **las barras ocupan todo el ancho, arriba, con el nombre centrado debajo y el número abajo del todo** (la única disposición en la que se leen).
- **Con etiquetas pequeñas, usa QR o DataMatrix**: el código de barras necesita una impresora buena (en las pruebas con el PDF convertido a imagen, el
  código de barras se leyó siempre a 200 ppp o más y a veces no por debajo; el QR y el DataMatrix, desde 72 ppp en todas las hojas).
- 30 etiquetas en una hoja de 24 son 2 hojas.

**🔀 HOJA DE CONTROL «SUMAR / RESTAR»** crea un PDF con los dos códigos especiales (`CF-SUMAR` y `CF-RESTAR`). Imprímelo y pégalo donde
escaneas, por ejemplo junto a la estantería. Si en **Tipo de código** está «El de cada artículo», la hoja usa el último símbolo que
elegiste en una ficha (QR si nunca has elegido).

### 1.4 Inicio: PENDIENTES y TODOS LOS MOVIMIENTOS, del mismo tamaño

Los dos botones grandes del Inicio, **PENDIENTES** y **TODOS LOS MOVIMIENTOS**, no tenían la misma altura. Ahora miden **lo mismo** en
cualquier pantalla: en el móvil van uno encima del otro, con el mismo ancho y la misma altura; en una tableta o en el PC (desde 700 px
de ancho de la ventana), uno al lado del otro.

### 1.5 Eventos: fecha de preparación, aviso 5 días antes y precio (R35)

Agenda → abre un evento (nuevo o ya existente). Hay dos cuadros nuevos:

**🛠 Preparación del evento**

- **Fecha de preparación**: el primer día que necesitas estar libre. Puede ser anterior al día del evento (nunca posterior). Desde esa
  fecha hasta la víspera del evento los días se marcan con un anillo **violeta** en el calendario de la agenda, y el evento sale en el
  panel **🛠 PARA PREPARAR** de la agenda desde 7 días antes de que empiece la preparación y hasta el día del evento.
- **Avisarme con antelación**: por defecto **5 días antes** (también 1, 2, 3, 7, 10 o 14 días, o «Sin aviso previo»). Cuenta desde el
  **día del evento** y el móvil avisa a la hora que tengas en **Ajustes → 🔔 NOTIFICACIONES → «Hora del recordatorio»** (las 09:00 si no la
  has cambiado).
- Si pones fecha de preparación, el móvil avisa **también ese día** («Hoy empieza la preparación…»). Y el recordatorio de siempre (por
  ejemplo, 1 hora antes de que empiece el evento) sigue como estaba. Cuando el aviso previo y la preparación caen el mismo día, llega un
  solo aviso.
- Ejemplo: evento el 22/12/2026 a las 10:00, preparación el 19/12/2026, aviso con 5 días y recordatorio de 1 hora antes. Avisos: el
  17/12/2026 a las 09:00 («En 5 días: …»), el 19/12/2026 a las 09:00 («Hoy empieza la preparación: …») y el 22/12/2026 a las 09:00.
- **Los eventos que ya tenías también avisan 5 días antes.** Si en alguno no lo quieres, ábrelo, elige «Sin aviso previo» y guarda.
- La app programa en el móvil los avisos de los **próximos 90 días**, como mucho los 40 más cercanos, y los vuelve a calcular cada vez
  que abres la agenda o guardas un evento. Hace falta tener permitidas las notificaciones de Control Fiscal en el móvil.

**💶 Precio y facturación**

- **Precio acordado (€)**: déjalo vacío si todavía no lo sabes. Elige el **IVA** (21, 10, 4 o 0 %) y, si el precio que has pactado ya lo
  lleva, marca **El precio ya incluye el IVA**. Debajo aparece el cálculo. Ejemplos: 1.000 € con IVA aparte al 21 % → «Base 1000,00 € +
  IVA 21 % 210,00 € = Total 1210,00 €»; 1.210 € con el IVA incluido al 21 % → la misma base de 1.000,00 €.
- Un evento con precio que no está facturado queda **pendiente de facturar**. Aparece en el panel **💶 PENDIENTE DE FACTURAR** de la
  agenda (con su total y los días desde que se celebró), en Pendientes (apartado 1.6) y en la tarjeta del Inicio.
- Si ya ha pasado la fecha del evento y no apuntaste precio, el panel **⚠ SIN PRECIO** te lo recuerda, con un botón para revisarlos.
  Un evento futuro sin precio no se avisa: es normal que todavía no lo tengas.
- **🧾 FACTURAR ESTE EVENTO** abre el formulario de factura con el cliente y una línea con el evento y su base, con el mismo IVA.
  **Nada se guarda ni se emite hasta que tú lo emitas.** Si el precio del formulario del evento tiene cambios sin guardar, la app te
  pide guardarlos antes: la factura y el evento deben coincidir.
- Al **emitir** esa factura, el evento pasa solo a **facturado** con su número. Si la factura que emites no viene del evento, no lo
  marca. Para marcarlo a mano: abre el evento y marca **Ya está facturado** (el número de factura es opcional).

### 1.6 Pendientes: facturas sin pagar, gastos independientes y eventos por facturar (R35)

En el Inicio hay una tarjeta nueva, **PENDIENTES**, que resume los números (por ejemplo «2 FACTURAS SIN PAGAR · 263,00 € · 1 INGRESO POR COBRAR
· 300,00 € · 1 EVENTO POR FACTURAR»). Al pulsarla se abre la página con cuatro totales; pulsa uno para ver solo esa sección.

| Sección | Qué muestra |
|---|---|
| **Facturas sin pagar** | Las facturas emitidas con cobro **pendiente** o **parcial**, con lo que falta por cobrar (una factura de 242,00 € cobrada a medias con 100,00 € figura por 142,00 €) y los días que lleva emitida. Los borradores no cuentan. Botón **COBRO** para marcar lo cobrado y **VER** para abrirla. Las emitidas antes de que existiera el control de cobros (no consta si se cobraron) van aparte, en **Cobro sin indicar**, que se despliega |
| **Ingresos por cobrar** | Los ingresos independientes con importe pendiente de cobro |
| **Gastos independientes** | Lo que gastas fuera de «Compras»: el **material de tus ingresos independientes** más las **facturas de material de cada proyecto**, con el total por proyecto. El selector **Período** elige «Este año» o «Todo» |
| **Eventos por facturar** | Los eventos con precio sin facturar y, debajo, **Celebrados sin precio** (con **AÑADIR PRECIO**) |

**«Gastos independientes» es mi interpretación de lo que pediste** («los gastos independientes también»): no existía esa palabra en la
app. Si querías otra cosa (por ejemplo, las compras que no llevan factura), dímelo y lo cambio. Al abrir la página se actualizan los datos desde Google.

### 1.7 Inventario: foto y código de cada artículo

Inventario → abre un artículo (nuevo o ya existente):

- **Código de estantería**: cada artículo recibe al guardarlo un código propio con el formato `ALT-XXXXXX`: las 3 primeras letras de su
  tipo de material (apartado 1.1), un guion y seis caracteres sin la I, la L, la O ni la U, para no confundirlos al leerlos. **No cambia
  al editar el artículo.** Dos artículos no pueden tener el mismo código. El selector elige cómo se dibuja: **QR**, **DataMatrix** o
  **Código de barras**, y **se guarda con el artículo**: es el símbolo con el que sale en «El de cada artículo» (apartado 1.3). La vista previa es la
  que se imprimirá.
- **📷 HACER FOTO** (solo móvil) y **🖼️ ELEGIR FOTO DEL DISPOSITIVO** (también en Windows): la foto se reduce a un máximo de 1024 píxeles y se
  guarda como JPEG (de 3–8 MB pasa a unos 150–300 KB), se corrige el giro de la cámara y se sube a tu Drive. Un PNG con fondo transparente
  queda sobre blanco.
- Los artículos que ya tenías **no tienen código** hasta que se lo des: en la lista aparece «🏷 sin código» y un aviso con el botón
  **ASIGNAR CÓDIGOS**, que se lo da a todos de una vez (con las letras de su tipo) sin tocar los que ya lo tienen. Los que ya tenían un
  `CF-XXXXXX` lo conservan (apartado 1.1).
- La lista tiene los botones **− 1** y **＋ 1**: usan el mismo envío agrupado que el escáner.

### 1.8 Escáner: restar, sumar y reponer

Inventario → **📷 ESCANEAR**. La primera vez el móvil pide permiso para usar la cámara: acepta (si lo rechazaste, actívalo en los ajustes
del móvil, en Control Fiscal → Cámara).

- Por defecto el escáner **resta**, y **empieza siempre en RESTAR** cada vez que lo abres: la franja de arriba dice «➖ RESTAR · cada lectura
  quita 1 unidad». Apunta a la etiqueta: pita y vibra (con **Sonido y vibración** marcado; el iPhone no vibra desde esta app), el stock baja
  una unidad al instante y verás «−1 · Cable XLR» y «Quedan 5 unidades». La pantalla no se apaga mientras el escáner está abierto.
- **Reponer**, de dos formas: pulsa **➕ SUMAR** y escanea; o, **como pensaste**, primero escanea el código especial **SUMAR** (el de
  la hoja de control) y después el del producto. Para volver, escanea el código **RESTAR** o pulsa **➖ RESTAR**. El modo se queda hasta
  que lo cambies; si marcas **Después de sumar una lectura, volver a RESTAR**, solo cuenta la siguiente lectura.
- Ejemplo: el cable tiene 6. Escaneas su etiqueta: quedan 5. Escaneas SUMAR y otra vez su etiqueta: vuelven a ser 6.
- **Unidades por lectura**: 1, 2, 3, 5 o 10. Cada lectura suma o resta ese número.
- Con la etiqueta delante de la cámara **cuenta una sola vez**. Para contar otra unidad, aparta la etiqueta (1,5 segundos) y vuelve a
  ponerla.
- El stock **no baja de 0** («no queda stock»). Si queda por debajo del mínimo avisa con «⚠ Stock bajo» y, si llega a 0, con «⚠ Sin
  stock». Un código que no es de ningún artículo da «Código no registrado» y no cambia nada. Los códigos con letras (`ALT-…`, `CAB-…`) y los
  antiguos `CF-…` se leen igual.
- Debajo salen las últimas lecturas, cada una con su botón **DESHACER**.
- Lo escaneado se ve al instante y se envía **en grupo** a tu Google Sheets (a los 2,5 segundos y al cerrar el escáner). Si no hay
  conexión, queda guardado en el dispositivo («Stock pendiente de enviar») y se reenvía solo; se conserva aunque cierres la app o la sesión.
  Si la respuesta de Google se pierde, repetir el envío no resta dos veces.
- **Lector USB (Windows u otro)**: con el escáner abierto basta con leer el código, sin hacer clic en nada. También puedes escribirlo a
  mano en **Código escrito o de un lector USB** (vale un código de artículo, `CF-SUMAR` o `CF-RESTAR`). Un lector láser de barras solo lee códigos de
  barras: para él imprime las etiquetas como «Código de barras». Un lector de imagen 2D lee también QR y DataMatrix.

### 1.9 iPhone, Android y Windows: qué cambia

| | iPhone y Android | Windows (navegador) |
|---|---|---|
| Avisos de eventos (5 días antes, preparación, recordatorio) | Notificación del móvil | **No hay avisos en segundo plano**: el evento aparece en la agenda (🛠 PARA PREPARAR, 💶 PENDIENTE DE FACTURAR) y en Pendientes |
| Escáner | La cámara del móvil | La cámara del PC (Edge o Chrome piden permiso para `localhost`) o un lector USB |
| Foto de un artículo | **HACER FOTO** o elegir una | Solo **ELEGIR FOTO DEL DISPOSITIVO** |
| Etiquetas en PDF (**IMPRIMIR** y **CREAR PDF DE ETIQUETAS**) | Hoja de compartir: Imprimir (AirPrint u otra impresora) o guardar | Se descarga el PDF; se imprime desde el visor de PDF |
| Marcar artículos con **☑ SELECCIONAR** | Un toque | Un clic (Esc para salir) |

### 1.10 Si algo falla

| Lo que ves | Qué pasa | Qué hacer |
|---|---|---|
| «La cámara está bloqueada. Permite el acceso a la cámara…» | No diste permiso de cámara | Permítelo en los ajustes del móvil (Control Fiscal → Cámara) o, en Windows, en el candado de la barra de direcciones. Mientras tanto puedes escribir el código |
| «No se ha encontrado ninguna cámara…» o «Este dispositivo no permite usar la cámara aquí…» | El dispositivo no tiene cámara o no la deja usar | Escribe el código o usa un lector USB |
| «Falta el generador de códigos» | No se generó el paquete de códigos al compilar | `npm run build:codes` (en Windows `ABRIR_EN_WINDOWS.bat --rebuild`) y vuelve a subir la edición |
| «No se puede leer esta imagen…» | Formato que el dispositivo no abre (por ejemplo, un HEIC en Windows) | Haz la foto con **HACER FOTO** o elige una imagen JPG o PNG |
| «Ese código ya pertenece a «…»» | Dos artículos con el mismo código | Deja que cada artículo conserve el suyo: no escribas el código a mano |
| «Stock pendiente de enviar» | No hubo conexión con Google al guardar el stock | No hace falta hacer nada: se reenvía solo cuando haya conexión |
| «Código no registrado» al leer una etiqueta | La etiqueta es de un artículo que se borró, o de otra cuenta | Comprueba que el artículo sigue en la lista y que su código es el de la etiqueta |
| El código de barras no se lee | Etiqueta pequeña o impresión con poca resolución | Usa QR o DataMatrix, o una etiqueta mayor, e imprime a 200 ppp o más |
| **IMPRIMIR**, **FORMATO** y **CÓDIGO NUEVO** están apagados | No hay ningún artículo marcado | Toca un artículo o un tipo, o pulsa **TODOS** |
| «No se han podido crear los códigos. Inténtalo de nuevo cuando haya conexión.» | Al imprimir, los marcados sin código no pudieron guardar el suyo en Google | Comprueba la conexión y pulsa **IMPRIMIR** otra vez. No se ha cambiado nada |
| «… sin código (no se pudieron guardar)» al terminar de imprimir | Alguno de los marcados no recibió código y su etiqueta no está en el PDF | Vuelve a imprimirlo con conexión (o **ASIGNAR CÓDIGOS**) |
| Tras **CÓDIGO NUEVO**, la etiqueta pegada da «Código no registrado» | El código antiguo ya no existe | Imprime y pega la etiqueta nueva: era lo que avisaba la pregunta |
| Un artículo se ve «🏷 sin código» en un dispositivo y con código en otro | Uno de los dos sigue en la R35 | Actualiza los dos a la R36 antes de seguir editando artículos |

## 2. Usar Control Fiscal en Windows

La app completa funciona en un PC para subir compras y facturas y revisarlas sin coger el móvil. Los datos son los mismos: viven en tu
Google Sheets y en tu Google Drive, así que lo que guardas en el PC aparece en el móvil y al revés.

### 2.1 Qué necesitas

- Windows 10 u 11 con **Microsoft Edge** (viene con Windows) o Google Chrome.
- **Node.js 22 o superior** (la versión «LTS» de https://nodejs.org). Para saber si lo tienes: abre «Símbolo del sistema» y escribe `node -v`.
- Internet: para instalar la primera vez, para entrar con Google y para guardar en tu Sheets y tu Drive.
- Unos 250 MB libres: es lo que ocupan las dependencias que se instalan la primera vez (en Linux se midieron 227 MB; en Windows pueden variar un poco).

### 2.2 La primera vez

1. **Descomprime el ZIP en una carpeta fija y corta**, por ejemplo `C:\ControlFiscal` (clic derecho en el ZIP → «Extraer todo…»; no
   lo abras desde dentro del ZIP). Mejor fuera de OneDrive: las dependencias son miles de ficheros pequeños y OneDrive tardaría en
   sincronizarlos.
2. Haz **doble clic en `ABRIR_EN_WINDOWS.bat`**. Si Windows muestra «Windows protegió su PC», pulsa «Más información» y «Ejecutar de
   todos modos» (es el archivo de este ZIP).
3. Se abre una **ventana de consola. No la cierres mientras uses la app.** La primera vez instala las dependencias («Instalando
   dependencias (solo la primera vez; puede tardar unos minutos)…», con `npm ci`) y prepara el acceso de Google, el selector de
   contactos, el generador de códigos y el visor de PDF. Necesita Internet. Si Windows pregunta por el cortafuegos, pulsa «Cancelar»: la app solo escucha en
   tu propio ordenador.
4. Cuando termina, la consola dice «Control Fiscal está en marcha en http://localhost:8765/» y se abre una **ventana de Edge sin
   pestañas** con la app.
5. Pulsa **INICIAR SESIÓN CON GOOGLE**. Se abre una ventana de Google (si el navegador la bloquea, mira la tabla de 2.5): elige **la
   misma cuenta que usas en el móvil** y acepta los permisos, que son los mismos que pide el móvil. Si Google muestra un aviso de
   «aplicación no verificada», pulsa «Avanzado» y continúa con tu cuenta.
6. La primera vez te pide **crear un código de 4 cifras** y confirmarlo. Es propio de este navegador y de esta dirección: no es el del
   móvil ni hace falta que coincida.
7. Comprueba en **Ajustes → CUENTA** que el correo es el del móvil, y mira que aparecen tus compras y facturas.

> **Si ves «Cuenta … verificada. No se encontró un libro…»**, has entrado con una cuenta distinta a la del móvil.
> **No pulses CREAR CONTROL FISCAL NUEVO**: crearías un libro vacío aparte. Cierra la sesión y entra con la cuenta del móvil
> (o pega el enlace del libro con «ABRIR MI CONTROL FISCAL EXISTENTE»).

### 2.3 Cada día

- Abre `ABRIR_EN_WINDOWS.bat` otra vez. Arranca en segundos: solo vuelve a preparar algo si ha cambiado el código. Si la app ya
  estaba en marcha, la consola lo dice y solo abre la ventana.
- **Usa siempre `http://localhost:8765/`.** El código de 4 cifras y los ajustes se guardan por dirección y puerto, y Firebase solo
  autoriza `localhost` de serie: con `127.0.0.1` u otro puerto tendrías que volver a crear el código y Google podría rechazar la entrada.
  Por el mismo motivo, el permiso de cámara del escáner se concede a `localhost`.
- Para cerrar: cierra la ventana de la app y después la consola (o pulsa Ctrl+C en ella).
- Si el puerto 8765 lo usa otro programa, la consola lo dice. Arranca en otro con
  `ABRIR_EN_WINDOWS.bat --port 9001` (o, desde una consola en la carpeta, `node tools\serve-windows.cjs --open --port 9001`); tendrás
  que crear el código de nuevo, porque es otra dirección.
- Para forzar que se vuelvan a generar los paquetes: `ABRIR_EN_WINDOWS.bat --rebuild`.

### 2.4 Qué cambia respecto al móvil

| | En el móvil | En Windows |
|---|---|---|
| Entrar | Face ID o código de 4 cifras | Solo el código de 4 cifras |
| Bloqueo | Al salir de la app | A los 5 minutos con la ventana en segundo plano o a los 10 sin tocar nada |
| Permiso de Google | Se renueva solo | Dura una hora y **no se guarda en el PC**. Pasada la hora, la siguiente vez que guardas se abre la ventana de Google (elige la misma cuenta) y la acción sigue |
| Al recargar (F5) o cerrar la ventana | Puede seguir la sesión | Hay que volver a pulsar INICIAR SESIÓN CON GOOGLE |
| Factura en PDF | Hoja de compartir (WhatsApp, correo…) | Botón «⬇️ DESCARGAR PDF DE LA FACTURA»: se guarda en Descargas |
| Copia de seguridad | Hoja de compartir | Se descarga `ControlFiscal_copia_AAAA-MM-DD.json` |
| Ver e imprimir justificantes | Visor de la app y AirPrint | Mismo visor; «Imprimir» abre una pestaña nueva (Ctrl+P) |
| Avisos, audio, giro de pantalla, «mantener sesión» | Existen | No aparecen |
| Selector de contactos | Existe | Solo en la app del móvil (lo explica un mensaje) |

Los datos de trabajo (compras, clientes, inventario, agenda) y los del emisor de las facturas se guardan sin cifrar en el almacenamiento
del navegador, como en el móvil. **CERRAR SESIÓN / CAMBIAR DE CUENTA** los borra del navegador y revoca el permiso de Google. En un PC
compartido, cierra la sesión al terminar.

### 2.5 Si algo falla

| Lo que ves | Qué pasa | Qué hacer |
|---|---|---|
| «ERROR: instala Node.js 22 o superior desde https://nodejs.org y vuelve a abrir este archivo.» | No se encuentra Node.js | Instala la versión LTS, **cierra esa consola** (Windows solo reconoce lo recién instalado en consolas nuevas) y abre otra vez el `.bat` |
| «ERROR: el puerto 8765 lo está usando otro programa…» | Otro programa ocupa el puerto | Ciérralo, o usa otro puerto (2.3) |
| «Tu navegador ha bloqueado la ventana de Google. Permite las ventanas emergentes…» | El navegador bloqueó la ventana emergente | Permite las ventanas emergentes de `localhost` desde el icono de la barra de direcciones (si en la ventana de la app no lo ves, abre `http://localhost:8765/` en una pestaña normal de Edge, permítelas allí y vuelve) y pulsa otra vez |
| «Firebase no permite iniciar sesión desde «…»» | Esa dirección no está autorizada | Entra por `http://localhost:8765/`. Si aun así sale: Firebase Console → Authentication → Configuración → Dominios autorizados → añade `localhost` |
| «El acceso con Google no está activado en Firebase Authentication…» | Falta activar el proveedor | Firebase Console → Authentication → Método de acceso → Google → Habilitar |
| Al abrir un justificante: «No se pudo mostrar dentro de la app: Drive HTTP 404…» | Google no deja a esta ventana leer ese archivo. Pasa con los archivos que subió otra aplicación (por ejemplo, la del móvil): con este permiso, Google solo enseña a cada aplicación lo que ella misma ha subido o abierto | Pulsa **«↗ Abrir fuera»**: se abre en una pestaña de Google Drive con tu sesión de Google. Lo mismo puede pasar con la foto de un artículo subida desde otro dispositivo |
| «Has cerrado la ventana de Google antes de terminar.» | Se cerró la ventana de Google | Pulsa INICIAR SESIÓN otra vez |
| «No hay conexión con Google. Comprueba Internet…» | Sin Internet o bloqueado por la red | Comprueba la conexión (una red de empresa puede bloquear a Google) |
| «Faltan ficheros generados: …» | Faltan los paquetes que se crean al arrancar | `ABRIR_EN_WINDOWS.bat --rebuild`, o desde una consola en la carpeta `npm ci` y después `npm run build:google`, `npm run build:contacts`, `npm run build:codes` y `npm run build:pdf` |
| La consola se queda en «Instalando dependencias…» mucho tiempo | La primera instalación es lenta o falta Internet | Espera unos minutos; si falla, el mensaje de `npm` dice por qué. Envíame ese texto |

### 2.6 Importador masivo de compras

Con la app en marcha, el panel del importador está en `http://localhost:8765/admin/importar-compras.html` (código en
`admin/importar-compras.html`). **No se ha probado entrando con Google**: solo se comprobó que la página se sirve. Si lo usas y falla,
envíame lo que diga la consola del navegador (F12).

### 2.7 Otras formas de tenerla en el PC

- **Publicarla en Internet** (Firebase Hosting o GitHub Pages): no haría falta instalar Node.js, pero el código de la app quedaría
  alojado en Internet y habría que añadir ese dominio a los autorizados de Firebase.
- **Un cliente OAuth de escritorio con token de renovación**: evitaría la ventana de Google cada hora, a cambio de guardar en el PC un
  token de larga duración. No se ha hecho: es más superficie de ataque por más comodidad.
- **Electron**: no se recomienda. Google no permite iniciar sesión dentro de ventanas incrustadas y habría que hacerlo en el navegador
  del sistema, que es lo que ya hace este modo.

## 3. Subir la edición y compilar (iOS y Android)

Hace falta para que **el móvil** tenga la R36 (código con el tipo de material, etiquetas por selección e Inicio con los dos botones iguales). Para usar la
app en Windows no necesitas subir nada a GitHub.

1. Descomprime el ZIP **en una carpeta distinta de la de Windows** (así no subes por error `node_modules` ni los paquetes que se
   generan al abrir la app) y sube **todo** su contenido a la rama `v78-google-test` de tu repositorio de GitHub. Incluye `.github`,
   `package.json` **y `package-lock.json`** (los dos juntos: las compilaciones instalan con `npm ci`), `tools`, `tests`, `www`,
   `firebase.json`, `firestore.rules`, `ABRIR_EN_WINDOWS.bat` y `ARCHITECTURE.md`. Puedes borrar `CAMBIOS_R35.md` e `INSTRUCCIONES_R35.md`.
2. En **Actions → Build unsigned iOS IPA**, ejecuta el workflow con la rama `v78-google-test`. En el registro comprueba:
   - `INTERFAZ REQUERIDA: UI76-20261216-R36`.
   - El paso **«Build QR / barcode generator and scanner bundle»** (genera el paquete de códigos, `npm run build:codes`) en verde.
   - En «Limpiar restos no usados…»: `Ficheros de www conservados (40)` y, en la lista, `cf-fiscal-calc.js`,
     `cf-r33-features.js`, `cf-r33.css`, `cf-web-platform.js`, `cf-web.css`, `cf-web-icon.svg`, `cf-r35-core.js`, `cf-r35-features.js`,
     `cf-r35-inventory.js` y `cf-r35.css`.
   - Casi al final: `Comprobado: los 40 ficheros locales que carga index.html están en la app iOS`, (el workflow falla por sí
     mismo si la IPA no lleva `NSCameraUsageDescription` en su `Info.plist` o falta en alguno de los nueve idiomas de `InfoPlist.strings`).
   Descarga la IPA e instálala como en las revisiones anteriores. **La primera vez que abras el escáner, iOS pedirá permiso de cámara.**
3. Android: workflow **Build Android APK de prueba (Control Fiscal)** con la misma rama (sigue dependiendo de tu configuración OAuth
   Android/SHA-1; no es un AAB de publicación). El artefacto se llama ahora `ControlFiscal-R36-Android-APK-pruebas`. El workflow
   comprueba que el manifiesto lleva el permiso `android.permission.CAMERA` (la cámara se declara como **opcional**: la app se instala
   en dispositivos sin cámara) y que el paquete de códigos está en la app.
4. En Ajustes verifica `UI76-20261216-R36`.

**Si «Install dependencies» falla** con un mensaje sobre que `package.json` y `package-lock.json` no están sincronizados, es que
falta subir alguno de los dos o que se subió una versión antigua. Sube los de este ZIP. Si persiste, envíame el registro de ese paso.
Para probar en tu PC: `npm ci` y `npm test` (Node 20.19, 22.13 o superior).

## 4. Pasos manuales de seguridad pendientes de la R33 (no se pueden hacer desde aquí)

Si ya los hiciste, sáltatelos. Siguen siendo necesarios con el modo Windows.

### 4.1 Tu UID de administrador (bandeja de sugerencias)

Mientras `firestore.rules` ponga `REEMPLAZAR_UID_ADMIN`, **nadie** puede leer la bandeja de sugerencias (es lo seguro por defecto).
**No despliegues las reglas hasta haber hecho los pasos 1 a 3**: si no, sustituirían las que tengas publicadas por el marcador y perderías el acceso a la bandeja.
Si ya habías puesto tu UID directamente en las reglas de la consola de Firebase, usa ese mismo UID.

1. Firebase Console → proyecto `control-fiscal-511118` → **Authentication → Usuarios** → copia el **UID de usuario** de tu cuenta
   (no el correo: las reglas no admiten correos).
2. En la carpeta del proyecto: `npm run set:admin-uid -- TU_UID` (los dos guiones son necesarios).
3. Comprueba: `npm run set:admin-uid -- --check` debe decir `OK`. Si te equivocas de UID: repite con `--force`.
4. Despliega: `firebase deploy --only firestore:rules,hosting` (reglas y panel con su nueva CSP).

### 4.2 Restringir la clave web de Firebase

La clave `AIza…` de `cf-firebase-config.js` es pública por diseño, pero conviene limitarla para que no sirva para otras APIs:

1. Google Cloud Console → proyecto `control-fiscal-511118` → **APIs y servicios → Credenciales** → abre la clave web de Firebase.
2. En **Restricciones de API** elige «Restringir clave» y marca solo **Identity Toolkit API**, **Token Service API** y
   **Cloud Firestore API**.
3. **No actives «Restricciones de aplicación»** (iOS, Android o referencias web) sin probarlo antes: la app llama por REST desde un
   WebView, que no envía el identificador del paquete, y podría dejar de iniciar la sesión de Firebase. El modo Windows también
   entraría desde `localhost`, que una restricción de referencias web bloquearía si no lo incluyes.
4. Guarda, espera unos minutos y prueba: en la app, **Ajustes → ✉️ ENVIAR SUGERENCIA O INFORMAR DE UN FALLO**, y entra en el panel de
   administración. Si algo falla, quita la restricción y avísame.

### 4.3 Si el panel de administración no deja entrar tras desplegar

Se añadió una política de seguridad de contenido (CSP) al panel y **no se pudo probar con un inicio de sesión real**. Si la ventana de
Google no aparece o el panel se queda sin datos:

1. Abre el panel, pulsa F12 (consola) y busca líneas `Refused to … because it violates the following Content Security Policy`.
2. Para volver a como estaba mientras lo arreglamos, en `firebase.json` cambia la clave `Content-Security-Policy` por
   `Content-Security-Policy-Report-Only` y vuelve a ejecutar `firebase deploy --only hosting`: el panel funciona como antes y el
   navegador solo anota lo que bloquearía.
3. Envíame esa línea de la consola y ajusto la política.

## 5. Cómo probar lo nuevo

### 5.1 Lista de comprobación de la R36 (hazla en el móvil y repite lo marcado con 💻 en Windows)

1. **Inicio.** Abre la app: **PENDIENTES** y **TODOS LOS MOVIMIENTOS** tienen la misma altura y el mismo ancho. Gira el móvil: siguen
   iguales. 💻 (haz la ventana más ancha y más estrecha: pasan de uno encima del otro a uno al lado del otro y siguen iguales)
2. **Letras del tipo.** Inventario → **＋** nuevo material, con el tipo «Altavoces»: bajo el cuadro de código aparece `ALT-······` y «Se
   asignará al guardar el artículo». Cambia el tipo a «Truss»: pasa a `TRU-······`; a «Cables»: `CAB-······`. Guarda: el código completo
   empieza por esas tres letras. Ábrelo y cámbiale el tipo: **el código no cambia**. 💻
3. **Código nuevo en un artículo antiguo.** Con un artículo que ya tenía `CF-…`: **☑ SELECCIONAR**, márcalo y **CÓDIGO NUEVO**: pregunta
   antes de hacer nada y, al aceptar, su código pasa a empezar por las tres letras de su tipo. 💻
4. **Seleccionar.** **☑ SELECCIONAR**: marca dos artículos sueltos y, de otro tipo, toca su título (se marcan todos los de ese tipo). El
   contador dice cuántos hay. **TODOS** marca lo que ves; con algo escrito en el buscador, solo lo que sale. **CANCELAR** lo deja todo
   como estaba. 💻
5. **Imprimir.** Con 3 o 4 marcados, **IMPRIMIR (3)**: se abre la hoja de compartir (en Windows se descarga el PDF). Elige **Imprimir**,
   tu impresora y mira la vista previa: cada etiqueta lleva el símbolo a la izquierda, el nombre a su derecha y el número centrado abajo.
   Imprímela **al 100 %**. 💻
6. **Formato.** **FORMATO** → «Hoja A4 · 24 etiquetas» y **Tipo de código** «El de cada artículo» (prueba también a forzar uno).
   Marca **Ubicación** y comprueba que sale bajo el nombre. 💻
7. **Lectura.** **Escanea con el móvil una etiqueta impresa de cada símbolo (QR, DataMatrix y barras) antes de pegarlas todas.** 💻
8. **Sin código.** Un artículo antiguo sin código, marcado y **IMPRIMIR**: recibe su código, con las letras de su tipo, y sale su
   etiqueta. Con el wifi apagado debe decir «No se han podido crear los códigos…» y no cambiar nada. 💻

### 5.2 Lo de la R35: eventos, Pendientes, códigos y escáner (💻 = también en Windows)

1. **Evento con preparación y precio.** Agenda → crea un evento dentro de 8 días. Pon la **Fecha de preparación** 3 días antes y un
   **Precio acordado (€)** de 1000 con IVA 21 %: debajo debe salir «Base 1000,00 € + IVA 21 % 210,00 € = Total 1210,00 €». Guarda. En el
   calendario los 3 días de preparación están en violeta y el panel **💶 PENDIENTE DE FACTURAR** muestra 1.210,00 €. 💻
2. **Aviso del móvil.** Con las notificaciones permitidas, cambia la **Hora del recordatorio** de Ajustes a dentro de unos minutos del
   día del aviso, o crea un evento para dentro de 5 días y espera a las 09:00 (el móvil avisa «En 5 días: …»). No hay avisos en Windows.
3. **Facturar el evento.** Abre el evento → **🧾 FACTURAR ESTE EVENTO**: el formulario trae el cliente y la línea con 1.000,00 € al 21 %.
   Si no emites la factura, el evento sigue pendiente. Si la emites, pasa a facturado con su número (usa una factura real: gasta número). 💻
4. **Pendientes.** Inicio → **PENDIENTES**: mira que aparecen tus facturas sin pagar, los ingresos por cobrar, los gastos independientes y
   los eventos por facturar, y que los totales de arriba coinciden con lo que esperas. 💻
5. **Código y foto.** Inventario → abre un artículo: tiene su **Código de estantería**; cambia entre QR, DataMatrix y Código de barras y
   mira que la vista previa cambia. **ELEGIR FOTO DEL DISPOSITIVO** (o **HACER FOTO**) y guarda: la foto aparece en la tarjeta. 💻
6. **Asignar códigos.** Con artículos antiguos, **ASIGNAR CÓDIGOS** les da su código sin cambiar los que ya tenían. 💻
7. **Etiquetas.** **🏷️ ETIQUETAS** → un QR y una hoja de 24 → **CREAR PDF DE ETIQUETAS**. Imprímelo al 100 %. **Prueba a leer una etiqueta
   impresa con el escáner del propio móvil antes de pegarlas todas.** 💻
8. **Escáner.** **📷 ESCANEAR**: concede la cámara y apunta a una etiqueta: el stock baja 1. Escanea **SUMAR** y la misma etiqueta: sube
   1. Vuelve a **RESTAR**. Cierra el escáner y, en Google Sheets, comprueba la cantidad del artículo. Desactiva el wifi, escanea una etiqueta,
   cierra: dice «Stock pendiente de enviar»; reactívalo y comprueba que se envía. 💻 (con la cámara del PC o con un lector USB)

### 5.3 Windows (lo de la R34)

1. **Abrir.** Doble clic en `ABRIR_EN_WINDOWS.bat`: aparece la consola y la ventana de la app.
2. **Entrar.** INICIAR SESIÓN CON GOOGLE con la cuenta del móvil, crear el código, y ver tus datos de siempre.
3. **Compra con justificante.** Compras → guarda una con foto o PDF. Abre la app del móvil: debe aparecer la compra y su justificante.
4. **Revisar, también lo que subió el móvil.** En la lista de movimientos abre un justificante subido desde el PC y otro subido desde el móvil: se ven en el
   visor; «Imprimir» abre una pestaña nueva. **Es lo más probable que falle** (no se ha podido probar con Google real): si el del móvil
   dice «Drive HTTP 404», mira la tabla de 2.5 y usa «↗ Abrir fuera». Comprueba también al revés: un justificante subido desde el PC, en el móvil.
5. **Factura.** Facturación → **🧾 CREAR FACTURA**: rellena un cliente y una línea y pulsa **GUARDAR SOLO BORRADOR** (un borrador no es una
   factura emitida y no gasta número de tu serie). Pulsa **⬇️ DESCARGAR PDF DE LA FACTURA**, acepta «Se va a descargar el PDF de un
   borrador sin emitir» y comprueba que el PDF se guarda en Descargas y se abre bien. Emitir de verdad (**🧾 EMITIR FACTURA Y GENERAR
   PDF**) sí gasta un número: hazlo solo con una factura real.
6. **Copia de seguridad.** Ajustes → **💾 CREAR COPIA DE SEGURIDAD**: se descarga `ControlFiscal_copia_AAAA-MM-DD.json`. Ábrelo
   con el Bloc de notas y comprueba que no contiene tokens ni claves.
7. **Bloqueo.** Deja la app 10 minutos sin tocarla (o 5 con otra ventana delante): pide el código.
8. **Cerrar sesión.** Ajustes → **🚪 CERRAR SESIÓN / CAMBIAR DE CUENTA**: vuelve a la pantalla de entrada.

### 5.4 Las cifras de la fiscalidad (R33)

Las cifras están comprobadas por las pruebas automáticas; si te salen otras, avísame con una captura. Los borradores no gastan número de
factura, así que los ejemplos 1 y 3 se pueden comprobar con ellos. El 2 (para ver el presupuesto pasar a «Facturado») y el 4 (el resumen
trimestral solo cuenta facturas emitidas) necesitan facturas emitidas, que sí gastan número de tu serie.

1. **Factura con IVA mixto y retención.** Facturación → **🧾 CREAR FACTURA**. Rellena el cliente. Activa **«IVA distinto en algunas líneas»**.
   Línea 1: Material, 2 × 50 €, IVA 21 %. Línea 2: Servicio, 1 × 80 €, IVA 10 %. **Retención IRPF 15 %**.
   Debe salir: base 180,00 € · IVA 29,00 € (21,00 + 8,00) · retención −27,00 € · **total 182,00 €**. Al generar el PDF aparecen
   las filas `IVA (21 %)`, `IVA (10 %)` y `Retención IRPF (15 %)`.
2. **Presupuesto → factura.** Facturación → **📋 CREAR O CONSULTAR PRESUPUESTOS**: material 2 × 10 € con IVA 10 %, mano de obra 50 € con «Igual que el general» (21 %),
   retención 15 %, «Válido hasta» a 30 días. Debe salir base 70,00 € · IVA 12,50 € · retención −10,50 € · **total 72,00 €**.
   Guárdalo y pulsa **🧾 Convertir en factura**: el formulario se abre con los mismos 72,00 €, sin costes, y avisa de que nada se ha
   guardado ni emitido. Emite la factura y comprueba que el presupuesto pasa a **Facturado**.
3. **Ingreso con margen.** Facturación → **🟢 REGISTRAR INGRESO INDEPENDIENTE**: material 2 × (coste 12 €, venta 30 €), mano de obra 50 € con IVA 10 %,
   IVA general 21 %, retención 15 %. Debe salir base 110,00 € · IVA 17,60 € · retención −16,50 € · **total 111,10 €** · margen
   **86,00 € · 78,2 %**. Elige «He recibido el importe completo»: el beneficio es 86,00 €.
4. **Resumen trimestral.** Con, en el primer trimestre, una factura de 1.000 € + 21 % y una compra de 300 € + 21 %: Resumen →
   «📅 RESUMEN TRIMESTRAL…», 1.er trimestre. Modelo 303: **147,00 € a ingresar** (210 − 63). Modelo 130: rendimiento 700 € y
   **140,00 €** (20 %). Escribe un pago anterior y comprueba que se resta y que se recuerda al volver.
5. **Valor absurdo.** En una factura escribe una cantidad de 1.000.000.000: aparece «Revisa la cantidad.», no deja guardar ni emitir
   y desaparece al corregirla.

## 6. Lo que no se ha comprobado

**No se ha probado en un iPhone ni en un Android: ni la cámara, ni los permisos de cámara, ni los avisos del móvil, ni la hoja de compartir
con la impresora (AirPrint u otra), ni el escáner con una etiqueta impresa de verdad.** Las etiquetas tampoco se han impreso en papel: el PDF se
convirtió a imagen y lo leyó otro lector distinto del de la app. Tampoco se ha probado en Windows, no se ha compilado con Xcode ni con
Gradle, no se ha ejecutado GitHub Actions y no se ha probado un inicio de sesión real de Google (detalle en `CAMBIOS_R36.md`). Lo que
sí se ha hecho es un recorrido en un Chrome real que marca artículos, imprime y lee el PDF resultante, y mide que los dos botones del
Inicio salgan iguales en cinco tamaños de pantalla. Si algo falla en el móvil, envíame una captura y qué pantalla era; en Windows,
una captura de la **consola** (la ventana negra) y de la app; al compilar, el registro del **primer paso en rojo**.

## 7. Para la próxima edición

`node tools/bump-version.cjs R37` enseña qué cambiaría; con `--write` lo aplica. Después `npm test`. Más en `ARCHITECTURE.md`.
Una mejora natural es **leer los códigos de barras de fábrica** de los productos (EAN) y asociarlos a cada artículo, para escanear lo que
ya traen sin pegar etiquetas: hoy el escáner solo reconoce los códigos que genera la app (`ALT-XXXXXX`, `CF-XXXXXX`…).
