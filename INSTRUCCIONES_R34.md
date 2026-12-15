# Control Fiscal R34 — Windows, instalación, pasos manuales y comprobación

## 1. Usar Control Fiscal en Windows

La app completa funciona en un PC para subir compras y facturas y revisarlas sin coger el móvil. Los datos son los mismos: viven en tu
Google Sheets y en tu Google Drive, así que lo que guardas en el PC aparece en el móvil y al revés.

### 1.1 Qué necesitas

- Windows 10 u 11 con **Microsoft Edge** (viene con Windows) o Google Chrome.
- **Node.js 22 o superior** (la versión «LTS» de https://nodejs.org). Para saber si lo tienes: abre «Símbolo del sistema» y escribe `node -v`.
- Internet: para instalar la primera vez, para entrar con Google y para guardar en tu Sheets y tu Drive.
- Unos 250 MB libres: es lo que ocupan las dependencias que se instalan la primera vez (en Linux se midieron 227 MB; en Windows pueden variar un poco).

### 1.2 La primera vez

1. **Descomprime el ZIP en una carpeta fija y corta**, por ejemplo `C:\ControlFiscal` (clic derecho en el ZIP → «Extraer todo…»; no
   lo abras desde dentro del ZIP). Mejor fuera de OneDrive: las dependencias son miles de ficheros pequeños y OneDrive tardaría en
   sincronizarlos.
2. Haz **doble clic en `ABRIR_EN_WINDOWS.bat`**. Si Windows muestra «Windows protegió su PC», pulsa «Más información» y «Ejecutar de
   todos modos» (es el archivo de este ZIP).
3. Se abre una **ventana de consola. No la cierres mientras uses la app.** La primera vez instala las dependencias («Instalando
   dependencias (solo la primera vez; puede tardar unos minutos)…», con `npm ci`) y prepara el acceso de Google, el selector de
   contactos y el visor de PDF. Necesita Internet. Si Windows pregunta por el cortafuegos, pulsa «Cancelar»: la app solo escucha en
   tu propio ordenador.
4. Cuando termina, la consola dice «Control Fiscal está en marcha en http://localhost:8765/» y se abre una **ventana de Edge sin
   pestañas** con la app.
5. Pulsa **INICIAR SESIÓN CON GOOGLE**. Se abre una ventana de Google (si el navegador la bloquea, mira la tabla de 1.5): elige **la
   misma cuenta que usas en el móvil** y acepta los permisos, que son los mismos que pide el móvil. Si Google muestra un aviso de
   «aplicación no verificada», pulsa «Avanzado» y continúa con tu cuenta.
6. La primera vez te pide **crear un código de 4 cifras** y confirmarlo. Es propio de este navegador y de esta dirección: no es el del
   móvil ni hace falta que coincida.
7. Comprueba en **Ajustes → CUENTA** que el correo es el del móvil, y mira que aparecen tus compras y facturas.

> **Si ves «Cuenta … verificada. No se encontró un libro…»**, has entrado con una cuenta distinta a la del móvil.
> **No pulses CREAR CONTROL FISCAL NUEVO**: crearías un libro vacío aparte. Cierra la sesión y entra con la cuenta del móvil
> (o pega el enlace del libro con «ABRIR MI CONTROL FISCAL EXISTENTE»).

### 1.3 Cada día

- Abre `ABRIR_EN_WINDOWS.bat` otra vez. Arranca en segundos: solo vuelve a preparar algo si ha cambiado el código. Si la app ya
  estaba en marcha, la consola lo dice y solo abre la ventana.
- **Usa siempre `http://localhost:8765/`.** El código de 4 cifras y los ajustes se guardan por dirección y puerto, y Firebase solo
  autoriza `localhost` de serie: con `127.0.0.1` u otro puerto tendrías que volver a crear el código y Google podría rechazar la entrada.
- Para cerrar: cierra la ventana de la app y después la consola (o pulsa Ctrl+C en ella).
- Si el puerto 8765 lo usa otro programa, la consola lo dice. Arranca en otro con
  `ABRIR_EN_WINDOWS.bat --port 9001` (o, desde una consola en la carpeta, `node tools\serve-windows.cjs --open --port 9001`); tendrás
  que crear el código de nuevo, porque es otra dirección.
- Para forzar que se vuelvan a generar los paquetes: `ABRIR_EN_WINDOWS.bat --rebuild`.

### 1.4 Qué cambia respecto al móvil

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

### 1.5 Si algo falla

| Lo que ves | Qué pasa | Qué hacer |
|---|---|---|
| «ERROR: instala Node.js 22 o superior desde https://nodejs.org y vuelve a abrir este archivo.» | No se encuentra Node.js | Instala la versión LTS, **cierra esa consola** (Windows solo reconoce lo recién instalado en consolas nuevas) y abre otra vez el `.bat` |
| «ERROR: el puerto 8765 lo está usando otro programa…» | Otro programa ocupa el puerto | Ciérralo, o usa otro puerto (1.3) |
| «Tu navegador ha bloqueado la ventana de Google. Permite las ventanas emergentes…» | El navegador bloqueó la ventana emergente | Permite las ventanas emergentes de `localhost` desde el icono de la barra de direcciones (si en la ventana de la app no lo ves, abre `http://localhost:8765/` en una pestaña normal de Edge, permítelas allí y vuelve) y pulsa otra vez |
| «Firebase no permite iniciar sesión desde «…»» | Esa dirección no está autorizada | Entra por `http://localhost:8765/`. Si aun así sale: Firebase Console → Authentication → Configuración → Dominios autorizados → añade `localhost` |
| «El acceso con Google no está activado en Firebase Authentication…» | Falta activar el proveedor | Firebase Console → Authentication → Método de acceso → Google → Habilitar |
| Al abrir un justificante: «No se pudo mostrar dentro de la app: Drive HTTP 404…» | Google no deja a esta ventana leer ese archivo. Pasa con los archivos que subió otra aplicación (por ejemplo, la del móvil): con este permiso, Google solo enseña a cada aplicación lo que ella misma ha subido o abierto | Pulsa **«↗ Abrir fuera»**: se abre en una pestaña de Google Drive con tu sesión de Google. Si te pasa con todos los justificantes del móvil, avísame: se puede pedir más permiso de lectura en el modo Windows, a cambio de que la app pueda leer todos tus archivos de Drive |
| «Has cerrado la ventana de Google antes de terminar.» | Se cerró la ventana de Google | Pulsa INICIAR SESIÓN otra vez |
| «No hay conexión con Google. Comprueba Internet…» | Sin Internet o bloqueado por la red | Comprueba la conexión (una red de empresa puede bloquear a Google) |
| «Faltan ficheros generados: …» | Faltan los paquetes que se crean al arrancar | `ABRIR_EN_WINDOWS.bat --rebuild`, o desde una consola en la carpeta `npm ci` y después `npm run build:google`, `npm run build:contacts` y `npm run build:pdf` |
| La consola se queda en «Instalando dependencias…» mucho tiempo | La primera instalación es lenta o falta Internet | Espera unos minutos; si falla, el mensaje de `npm` dice por qué. Envíame ese texto |

### 1.6 Importador masivo de compras

Con la app en marcha, el panel del importador está en `http://localhost:8765/admin/importar-compras.html` (código en
`admin/importar-compras.html`). **No se ha probado entrando con Google**: solo se comprobó que la página se sirve. Si lo usas y falla,
envíame lo que diga la consola del navegador (F12).

### 1.7 Otras formas de tenerla en el PC

- **Publicarla en Internet** (Firebase Hosting o GitHub Pages): no haría falta instalar Node.js, pero el código de la app quedaría
  alojado en Internet y habría que añadir ese dominio a los autorizados de Firebase.
- **Un cliente OAuth de escritorio con token de renovación**: evitaría la ventana de Google cada hora, a cambio de guardar en el PC un
  token de larga duración. No se ha hecho: es más superficie de ataque por más comodidad.
- **Electron**: no se recomienda. Google no permite iniciar sesión dentro de ventanas incrustadas y habría que hacerlo en el navegador
  del sistema, que es lo que ya hace este modo.

## 2. Subir la edición y compilar (iOS y Android)

Solo hace falta si quieres que **el móvil** tenga la R34 (por ejemplo, la corrección del botón de compartir la factura). Para usar la
app en Windows no necesitas subir nada a GitHub.

1. Descomprime el ZIP **en una carpeta distinta de la de Windows** (así no subes por error `node_modules` ni los paquetes que se
   generan al abrir la app) y sube **todo** su contenido a la rama `v78-google-test` de tu repositorio de GitHub. Incluye `.github`,
   `package.json` **y `package-lock.json`** (los dos juntos: las compilaciones instalan con `npm ci`), `tools`, `tests`, `www`,
   `firebase.json`, `firestore.rules`, `ABRIR_EN_WINDOWS.bat` y `ARCHITECTURE.md`. Puedes borrar `CAMBIOS_R33.md` e `INSTRUCCIONES_R33.md`.
2. En **Actions → Build unsigned iOS IPA**, ejecuta el workflow con la rama `v78-google-test`. En el registro comprueba:
   - `INTERFAZ REQUERIDA: UI76-20261215-R34`.
   - En «Limpiar restos no usados…»: `Ficheros de www conservados (36)` y, en la lista, `cf-fiscal-calc.js`,
     `cf-r33-features.js`, `cf-r33.css`, `cf-web-platform.js`, `cf-web.css` y `cf-web-icon.svg`.
   - Casi al final: `Comprobado: los 36 ficheros locales que carga index.html están en la app iOS`.
   Descarga la IPA e instálala como en las revisiones anteriores.
3. Android: workflow **Build Android APK de prueba (Control Fiscal)** con la misma rama (sigue dependiendo de tu configuración OAuth
   Android/SHA-1; no es un AAB de publicación). El artefacto se llama ahora `ControlFiscal-R34-Android-APK-pruebas`.
4. En Ajustes verifica `UI76-20261215-R34`.

**Si «Install dependencies» falla** con un mensaje sobre que `package.json` y `package-lock.json` no están sincronizados, es que
falta subir alguno de los dos o que se subió una versión antigua. Sube los de este ZIP. Si persiste, envíame el registro de ese paso.
Para probar en tu PC: `npm ci` y `npm test` (Node 20.19, 22.13 o superior).

## 3. Pasos manuales de seguridad pendientes de la R33 (no se pueden hacer desde aquí)

Si ya los hiciste, sáltatelos. Siguen siendo necesarios con el modo Windows.

### 3.1 Tu UID de administrador (bandeja de sugerencias)

Mientras `firestore.rules` ponga `REEMPLAZAR_UID_ADMIN`, **nadie** puede leer la bandeja de sugerencias (es lo seguro por defecto).
**No despliegues las reglas hasta haber hecho los pasos 1 a 3**: si no, sustituirían las que tengas publicadas por el marcador y perderías el acceso a la bandeja.
Si ya habías puesto tu UID directamente en las reglas de la consola de Firebase, usa ese mismo UID.

1. Firebase Console → proyecto `control-fiscal-511118` → **Authentication → Usuarios** → copia el **UID de usuario** de tu cuenta
   (no el correo: las reglas no admiten correos).
2. En la carpeta del proyecto: `npm run set:admin-uid -- TU_UID` (los dos guiones son necesarios).
3. Comprueba: `npm run set:admin-uid -- --check` debe decir `OK`. Si te equivocas de UID: repite con `--force`.
4. Despliega: `firebase deploy --only firestore:rules,hosting` (reglas y panel con su nueva CSP).

### 3.2 Restringir la clave web de Firebase

La clave `AIza…` de `cf-firebase-config.js` es pública por diseño, pero conviene limitarla para que no sirva para otras APIs:

1. Google Cloud Console → proyecto `control-fiscal-511118` → **APIs y servicios → Credenciales** → abre la clave web de Firebase.
2. En **Restricciones de API** elige «Restringir clave» y marca solo **Identity Toolkit API**, **Token Service API** y
   **Cloud Firestore API**.
3. **No actives «Restricciones de aplicación»** (iOS, Android o referencias web) sin probarlo antes: la app llama por REST desde un
   WebView, que no envía el identificador del paquete, y podría dejar de iniciar la sesión de Firebase. El modo Windows también
   entraría desde `localhost`, que una restricción de referencias web bloquearía si no lo incluyes.
4. Guarda, espera unos minutos y prueba: en la app, **Ajustes → ✉️ ENVIAR SUGERENCIA O INFORMAR DE UN FALLO**, y entra en el panel de
   administración. Si algo falla, quita la restricción y avísame.

### 3.3 Si el panel de administración no deja entrar tras desplegar

Se añadió una política de seguridad de contenido (CSP) al panel y **no se pudo probar con un inicio de sesión real**. Si la ventana de
Google no aparece o el panel se queda sin datos:

1. Abre el panel, pulsa F12 (consola) y busca líneas `Refused to … because it violates the following Content Security Policy`.
2. Para volver a como estaba mientras lo arreglamos, en `firebase.json` cambia la clave `Content-Security-Policy` por
   `Content-Security-Policy-Report-Only` y vuelve a ejecutar `firebase deploy --only hosting`: el panel funciona como antes y el
   navegador solo anota lo que bloquearía.
3. Envíame esa línea de la consola y ajusto la política.

## 4. Cómo probar lo nuevo

### 4.1 Lista de comprobación en Windows

1. **Abrir.** Doble clic en `ABRIR_EN_WINDOWS.bat`: aparece la consola y la ventana de la app.
2. **Entrar.** INICIAR SESIÓN CON GOOGLE con la cuenta del móvil, crear el código, y ver tus datos de siempre.
3. **Compra con justificante.** Compras → guarda una con foto o PDF. Abre la app del móvil: debe aparecer la compra y su justificante.
4. **Revisar, también lo que subió el móvil.** En la lista de movimientos abre un justificante subido desde el PC y otro subido desde el móvil: se ven en el
   visor; «Imprimir» abre una pestaña nueva. **Es lo más probable que falle** (no se ha podido probar con Google real): si el del móvil
   dice «Drive HTTP 404», mira la tabla de 1.5 y usa «↗ Abrir fuera». Comprueba también al revés: un justificante subido desde el PC, en el móvil.
5. **Factura.** Facturación → **🧾 CREAR FACTURA**: rellena un cliente y una línea y pulsa **GUARDAR SOLO BORRADOR** (un borrador no es una
   factura emitida y no gasta número de tu serie). Pulsa **⬇️ DESCARGAR PDF DE LA FACTURA**, acepta «Se va a descargar el PDF de un
   borrador sin emitir» y comprueba que el PDF se guarda en Descargas y se abre bien. Emitir de verdad (**🧾 EMITIR FACTURA Y GENERAR
   PDF**) sí gasta un número: hazlo solo con una factura real.
6. **Copia de seguridad.** Ajustes → **💾 CREAR COPIA DE SEGURIDAD**: se descarga `ControlFiscal_copia_AAAA-MM-DD.json`. Ábrelo
   con el Bloc de notas y comprueba que no contiene tokens ni claves.
7. **Bloqueo.** Deja la app 10 minutos sin tocarla (o 5 con otra ventana delante): pide el código.
8. **Cerrar sesión.** Ajustes → **🚪 CERRAR SESIÓN / CAMBIAR DE CUENTA**: vuelve a la pantalla de entrada.

### 4.2 Las cifras de la fiscalidad (R33)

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

## 5. Lo que no se ha comprobado

**No se ha probado en Windows** (ni el `.bat`, ni la ventana de Edge en modo aplicación, ni `npm ci` allí), no se ha probado un
inicio de sesión real de Google desde `localhost`, no se ha compilado con Xcode ni con Gradle, no se ha ejecutado GitHub Actions y no
se ha probado en iPhone ni en Android (detalle en `CAMBIOS_R34.md`). Si algo falla en Windows, envíame una captura de la **consola**
(la ventana negra) y de la app, y qué estabas haciendo. Si falla al compilar, el registro del **primer paso en rojo**; si falla en el
móvil, una captura y qué pantalla era.

## 6. Para la próxima edición

`node tools/bump-version.cjs R35` enseña qué cambiaría; con `--write` lo aplica. Después `npm test`. Más en `ARCHITECTURE.md`.
