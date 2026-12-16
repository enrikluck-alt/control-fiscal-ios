# Control Fiscal · Arquitectura (edición R36)

Mapa corto para saber **dónde está cada cosa** antes de tocarla. Si añades un módulo a `www/` o una prueba a `tests/`,
añádelo aquí: `tests/r33-architecture.test.cjs` falla si falta alguno.

## 1. Visión general

- App híbrida **Capacitor 8** (iOS y Android). La interfaz es web pura en `www/`, sin framework y sin servidor propio (en Windows,
  `tools/serve-windows.cjs` solo sirve esos ficheros desde tu PC).
- **Modo web para Windows (R34)**: la misma interfaz se abre en el navegador de un PC con `ABRIR_EN_WINDOWS.bat`, que arranca un
  servidor local (`tools/serve-windows.cjs`, `http://localhost:8765`). `cf-web-platform.js` marca `<html class="cf-web">` y sustituye
  lo que solo existe en el móvil: acceso con Google por ventana emergente, descarga de ficheros en lugar de la hoja de compartir y
  bloqueo por tiempo en lugar de Face ID. Todo ese código se activa **solo** cuando `Capacitor.getPlatform()` es `'web'`.
- **Eventos con preparación y precio, Pendientes e inventario con códigos (R35)**: la agenda guarda por evento la fecha de preparación,
  el aviso previo, el precio y si está facturado; la página **Pendientes** reúne facturas sin pagar, ingresos por cobrar, gastos
  independientes y eventos por facturar; y cada artículo del inventario tiene un código `CF-XXXXXX` que se dibuja como QR, DataMatrix
  o código de barras, se imprime en etiquetas y se lee con la cámara (o un lector USB) para restar o sumar stock. La lógica sin
  pantalla está en `cf-r35-core.js` (se prueba sin navegador); las pantallas, en `cf-r35-features.js` y `cf-r35-inventory.js`.
- **Código con el tipo de material y etiquetas por selección (R36)**: el código de un artículo es `AAA-XXXXXX` con las 3 primeras letras
  de su tipo de material (`typePrefix`; 2 letras si el tipo solo tiene 2 y `OTR` si no tiene), y cada artículo guarda su símbolo
  (`codigoTipo`: QR, DataMatrix o código de barras). **☑ SELECCIONAR** (Inventario) convierte la lista en una galería con círculos;
  la barra de abajo imprime las etiquetas de lo marcado, abre sus ajustes o renueva sus códigos. La etiqueta (símbolo a la izquierda,
  nombre a su derecha, número centrado abajo) se calcula en una sola función pura, `labelParts`, que usan el PDF y las pruebas. Los
  dos botones del Inicio van en una cuadrícula de filas iguales (`cf-r35.css`). Ningún módulo nuevo: todo está en los de la R35.
- **Los datos fiscales son del usuario**: viven en su Google Sheets (diario `CF_Registros_v2`, solo se añaden filas) y su
  Google Drive (PDF y adjuntos). El acceso OAuth se hace desde el dispositivo.
- **Firebase solo guarda sugerencias** (`control_fiscal_sugerencias`, Auth + Firestore). Nunca facturas ni compras.
- `admin/` se publica en Firebase Hosting: bandeja de sugerencias e importador de compras para PC.
- `cloud-feedback/` y `cloud-automation/` son backends **opcionales y no desplegados**.

```
dispositivo ── cf-google-auth.js ── OAuth ──► Google Sheets / Drive del usuario
     │                                          ▲
     └─ cf-google-data.js  (acciones, validación, diario append-only)
     └─ cf-fiscal-calc.js  (cálculo único de IVA, retención y márgenes)
     └─ cf-web-platform.js (solo en el navegador: ventana de Google, descargas, plazos de bloqueo)
     └─ cf-r35-core.js     (reglas puras: avisos, precio del evento, pendientes, escaneo, cola de stock, prefijo del código, etiquetas)
     └─ cf-codes.bundle.js (generar y leer QR / DataMatrix / Code 128; se carga solo al usarlo)
     └─ cf-firebase-auth.js / cf-feedback.js ──► Firebase (solo sugerencias)
```

## 2. Cómo arranca

`www/index.html` carga los `cf-*.js` con etiquetas `<script>` **en un orden fijo** (lo comprueba `ui-v76.test.cjs`) y contiene
un script grande en línea con la interfaz: formularios de compra, factura e ingreso, listados, ajustes y navegación.
Sus `let`/`const` de nivel superior (`records`, `invoiceFormDraft`, …) no cuelgan de `window`; las funciones sí
(`openInvoiceForm`, `recalcInvoice`, `saveInvoice`, `emitInvoice`…). Los módulos exponen sus API como `window.CF…`.

`cf-web-platform.js` se carga **justo antes** de `cf-google-auth.js`, que lo consulta al arrancar. En cambio `cf-firebase-config.js`
se carga mucho después del script grande: por eso al arrancar `CFWeb.preload()` solo descarga el SDK de Firebase y la aplicación de
Firebase se crea en el primer inicio de sesión (si no, la precarga fallaba en silencio).

Extraer ese script a módulos propios sigue siendo el siguiente paso de mantenimiento: no se ha hecho sin poder probarlo en un
dispositivo real. Los módulos de la R35 (`cf-r35-features.js`, `cf-r35-inventory.js`) se enganchan a él por funciones de `window`
(`saveAgendaEvent`, `saveInventoryItem`, `loadInventory`…). Mientras tanto, las pruebas `r33-page-jsdom.test.cjs`,
`r34-page-web-jsdom.test.cjs`, `r35-page-jsdom.test.cjs` y `r35-inventory-jsdom.test.cjs` cargan la página completa y la manejan
como una persona.

El módulo de códigos pesa unos 355 KB, así que **no se carga al abrir la app**: `cf-r35-inventory.js` añade la etiqueta `<script>` de
`cf-codes.bundle.js` la primera vez que hace falta (código nuevo, etiquetas o escáner).

Los tres paquetes `google-login.bundle.js`, `contacts.bundle.js` y `cf-codes.bundle.js` y la carpeta `vendor/` (PDF.js) **no están en el
repositorio**: los generan `npm run build:google`, `build:contacts`, `build:codes` y `build:pdf` durante la compilación.

## 3. Reglas fiscales (único sitio: `cf-fiscal-calc.js`)

- **Total** = base + IVA − retención de IRPF. La retención solo reduce el total (se calcula sobre la base, nunca sobre el IVA).
- **IVA por línea**: cada concepto puede llevar su tipo (21/10/4/0 %); si no, usa el general. La mano de obra de un ingreso o
  presupuesto tiene su propio IVA (por defecto, el general). El descuento se aplica **por grupo de IVA**.
- **Redondeo comercial a céntimos**: cantidades, precios y costes se redondean a céntimos al leerlos; cada línea es
  `cantidad × precio` redondeado, de modo que las líneas del PDF suman exactamente la base.
- **Validación en Google Sheets** (`invoiceMath` en `cf-google-data.js`): el servidor vuelve a calcular y acepta como máximo 0,02 € de
  diferencia. Una factura con un total manipulado se rechaza **antes** de reservar número.
- **Beneficio de un ingreso** = cobrado − IVA + retención − coste, en proporción a lo cobrado. El IVA no es ingreso tuyo y la retención sí lo es
  (el cliente la ingresa a Hacienda a tu nombre), de modo que un ingreso cobrado por completo da base − coste.
- **Resumen trimestral** (303 y 130): orientativo, no sustituye a la declaración. Los ingresos independientes quedan fuera por defecto.

## 4. Módulos de `www/`

| Fichero | Responsabilidad | Pruebas principales |
|---|---|---|
| `index.html` | Interfaz completa y orden de carga | `ui-v76`, `r33-page-jsdom`, `r34-page-web-jsdom`, `r5-ux`, `r6-account-design` |
| `cf-fiscal-calc.js` | Cálculo fiscal único (IVA mixto, retención, márgenes, resumen trimestral) | `r33-fiscal-calc`, `r33-backend-pdf` |
| `cf-google-auth.js` | Única puerta de acceso a Google; cuentas y libros | `google-navigation`, `integration`, `r6-account-design` |
| `cf-google-data.js` | Acciones sobre Sheets, validación, diario append-only | `integration`, `r8-integrity`, `r33-backend-pdf`, `r3-features` |
| `cf-google-upload.js` | Subida de adjuntos a Drive (multipart) | `integration` |
| `cf-google-extras.js` | Calendar y Gmail opcionales | `r13-correo-agenda-avisos`, `r9-agenda-documents` |
| `cf-invoice-numbering.js` | Numeración configurable e inmutable de facturas | `r4-improvements`, `r11-correcciones` |
| `cf-invoice-share.js` | PDF A4 de facturas y presupuestos | `r3-pdf`, `r33-backend-pdf` |
| `cf-postal.js` | Códigos postales y municipios (datos abiertos del INE) | `r3-features` |
| `cf-documents.js` | Carpetas y documentos personales | `r10-documents-archive`, `r18-agenda-inventory-documents` |
| `cf-pdf-viewer.js` | Visor PDF con PDF.js local | `r16-pdf-l10n-safe-area`, `r26-workflows` |
| `cf-i18n.js` | Traducciones sin conexión (el texto desconocido queda en español) | `r14-idioma-avisos-documentos` |
| `cf-i18n-extended.js` | Diccionario ampliado | `r16-pdf-l10n-safe-area` |
| `cf-r18-languages.js` | Català, Nederlands y Polski | `r18-agenda-inventory-documents` |
| `cf-firebase-config.js` | Configuración **pública** del proyecto Firebase | `r19-real-firebase-config` |
| `cf-firebase-auth.js` | Puente Google → Firebase Auth (solo identidad) | `r17-firebase-navigation-events` |
| `cf-feedback-config.js` | URL pública del buzón opcional | `r15-feedback-cloud` |
| `cf-feedback.js` | Envío de sugerencias con consentimiento | `r15-feedback-cloud`, `r20-cobros-consentimiento` |
| `cf-navigation.js` | Gesto nativo de retroceso | `r17-firebase-navigation-events` |
| `cf-android-config.js` | ID OAuth web de Android (identificador público) | `r30-android` |
| `cf-web-platform.js` | Modo navegador (Windows): acceso con Google por ventana emergente, token solo en memoria, descargas y plazos de bloqueo | `r34-web-platform`, `r34-google-auth-web`, `r34-page-web-jsdom` |
| `cf-web.css` | En el navegador oculta lo exclusivo del móvil (Face ID, avisos, orientación). Va con el icono `cf-web-icon.svg` | `r34-page-web-jsdom` |
| `cf-r35-core.js` | Reglas puras de la R35 y la R36: avisos de 5 días y de preparación, precio e IVA del evento, facturas sin pagar, gastos independientes, lectura y reglas del escáner (SUMAR / RESTAR), cola de stock, prefijo del código por tipo de material, símbolo de cada artículo, distribución y geometría de las etiquetas (`labelParts`), orden de impresión y estado de los círculos de la selección | `r35-core`, `r35-backend`, `r35-pdf-roundtrip`, `r36-docs` |
| `cf-r35-features.js` | Agenda y evento (preparación, aviso previo, precio, facturar), paneles de la agenda y página Pendientes; sus textos fijos en inglés (bloque `i18n-en`) | `r35-page-jsdom`, `r35-i18n` |
| `cf-r35-inventory.js` | Código y foto de cada artículo, modo selección con IMPRIMIR / FORMATO / CÓDIGO NUEVO, etiquetas en PDF, hoja de control y escáner con cola de envío; sus textos fijos en inglés (bloque `i18n-en`) | `r35-inventory-jsdom`, `r35-codes`, `r35-pdf-roundtrip`, `r35-i18n` |
| `cf-r35.css` | Estilos de la R35 y la R36 (selección y barra de acciones, cuadrícula del Inicio; maquetación comprobada en Chrome real con cinco tamaños de pantalla) | `r35-build`, `r35-inventory-jsdom`, `r36-docs` |
| `cf-r14-native.js` | Temporizadores y diagnóstico de plugins nativos | `r14-idioma-avisos-documentos` |
| `cf-r18-features.js` | Agenda: inventario, planos y partes PDF | `r18-agenda-inventory-documents` |
| `cf-r20-payments.js` | Cobros y recordatorios (solo abre borradores) | `r20-cobros-consentimiento` |
| `cf-r21-features.js` | Administración, proyectos y documentación | `r21-administracion-documentos`, `r23-admin-calendar-dates` |
| `cf-r22-features.js` | Contactos, pagos parciales y calendario | `r22-contacts-cobros-agenda`, `r24-agenda-cobros-tutorial` |
| `cf-r25-features.js` | Navegación de listados y adjuntos | `r25-listados-adjuntos-pdf` |
| `cf-r26-features.js` | Centro de movimientos y avisos | `r26-workflows` |
| `cf-r27-contacts-bridge.js` | Selector nativo de teléfono | `r27-contactos-movimientos-directorios` |
| `cf-r31-budget.js` | Presupuestos privados, desglose de ingresos, conversión a factura | `r31-budget-income`, `r32-income-breakdown-budget`, `r33-ui-jsdom` |
| `cf-r31-budget.css` | Estilos de presupuestos | `r31-budget-income` |
| `cf-r33-features.js` | Resumen trimestral (303/130) y copia de seguridad | `r33-ui-jsdom`, `r33-page-jsdom` |
| `cf-r33.css` | Estilos de IVA por línea, estados de presupuesto e informe trimestral | `r33-page-jsdom` |

## 5. Otras carpetas

| Ruta | Qué es |
|---|---|
| `admin/` | Panel de Firebase Hosting (sugerencias e importador de compras). Cabeceras y CSP en `firebase.json` |
| `firestore.rules` | Reglas de Firestore. El administrador se fija con `npm run set:admin-uid -- <UID>` |
| `tools/` | Utilidades de compilación (`copy-pdfjs`, `configure-android-google`, `patch-android`) y de edición (`set-admin-uid`, `bump-version`) |
| `tools/serve-windows.cjs` | Servidor local del modo web: solo escucha en `localhost`, solo lectura, genera lo que falta (`npm ci` y compilaciones) y abre la ventana |
| `ABRIR_EN_WINDOWS.bat` | Doble clic en Windows: comprueba Node y ejecuta `tools/serve-windows.cjs --open` (`npm run start:windows` hace lo mismo) |
| `.github/workflows/` | Compilación de la IPA de iOS y del APK de pruebas de Android |
| `cloud-feedback/`, `cloud-automation/` | Backends opcionales no desplegados |
| `resources/` | Iconos y textos nativos de iOS |
| `google-login-entry.js`, `contacts-entry.js`, `codes-entry.js` | Puntos de entrada que esbuild empaqueta como `www/*.bundle.js` (`codes-entry.js`: `bwip-js` para dibujar los códigos y `@zxing/library` para leerlos) |

## 6. Pruebas

`npm test` ejecuta `node --test tests/*.test.cjs`. Son pruebas de Node sin dispositivo: los módulos se cargan en `vm` o en jsdom
con un libro de Google Sheets simulado en memoria. **No sustituyen** a probar la app en un iPhone o un Android.

| Archivo | Cubre |
|---|---|
| `integration.test.cjs` | Aislamiento entre cuentas y acciones de datos |
| `google-navigation.test.cjs` | Cambio de cuenta y menú Inicio |
| `new-features.test.cjs` | Rutas de facturación y compilación |
| `ui-v76.test.cjs` | Interfaz original V76 y orden de los scripts |
| `r3-features.test.cjs`, `r3-pdf.test.cjs` | Emisión, numeración y PDF definitivo |
| `r4-improvements.test.cjs`, `r11-correcciones.test.cjs` | Series de numeración y correcciones |
| `r5-ux.test.cjs`, `r6-account-design.test.cjs`, `r29-summary-theme-contrast.test.cjs` | Temas, diseño y cuentas |
| `r7-contacts.test.cjs`, `r8-integrity.test.cjs` | Clientes y no duplicar filas al reintentar |
| `r9-agenda-documents.test.cjs`, `r10-documents-archive.test.cjs` | Calendar, documentos y archivo |
| `r12-avisos-ui.test.cjs`, `r13-correo-agenda-avisos.test.cjs`, `r14-idioma-avisos-documentos.test.cjs` | Avisos, correo e idioma |
| `r15-feedback-cloud.test.cjs`, `r17-firebase-navigation-events.test.cjs`, `r19-real-firebase-config.test.cjs` | Sugerencias y Firebase |
| `r16-pdf-l10n-safe-area.test.cjs`, `r25-listados-adjuntos-pdf.test.cjs` | Visor PDF, idiomas y adjuntos |
| `r18-agenda-inventory-documents.test.cjs`, `r24-agenda-cobros-tutorial.test.cjs` | Agenda e inventario |
| `r20-cobros-consentimiento.test.cjs`, `r22-contacts-cobros-agenda.test.cjs`, `r22-picker-adapter.test.cjs` | Cobros y contactos |
| `r21-administracion-documentos.test.cjs`, `r23-admin-calendar-dates.test.cjs` | Administración |
| `r26-workflows.test.cjs`, `r27-contactos-movimientos-directorios.test.cjs` | Movimientos, directorios y workflow |
| `r28-importacion-pc.test.cjs` | Importador de compras del panel |
| `r30-android.test.cjs` | Versión Android |
| `r31-budget-income.test.cjs`, `r32-income-breakdown-budget.test.cjs` | Presupuestos y desglose de ingresos |
| `r33-fiscal-calc.test.cjs` | Cálculo fiscal, trimestral y márgenes |
| `r33-backend-pdf.test.cjs` | Facturas, presupuestos e ingresos contra Sheets simulado, y PDF |
| `r33-ui-jsdom.test.cjs` | Pantallas de presupuesto, trimestral y copia de seguridad |
| `r33-page-jsdom.test.cjs` | La aplicación completa en jsdom: formulario de factura, emisión, presupuesto → factura, ingreso |
| `r33-security.test.cjs` | `set-admin-uid`, CSP del panel y dependencias fijadas |
| `r33-workflows.test.cjs` | Paso de limpieza de `www` de los workflows y `bump-version` |
| `r33-architecture.test.cjs` | Que este documento no se quede atrás |
| `r34-serve-windows.test.cjs` | Servidor local: rutas, cabecera Host, solo lectura, puertos, compilaciones y el `.bat` |
| `r34-web-platform.test.cjs` | `CFWeb`: ventana de Google, token en memoria, descargas y mensajes de error |
| `r34-google-auth-web.test.cjs` | `cf-google-auth.js` en el navegador: reconexión, renovación, cierre de sesión, y que iOS y Android no cambian |
| `r34-page-web-jsdom.test.cjs` | La aplicación completa en modo web: acceso, código de 4 cifras, bloqueo, factura con descarga y copia de seguridad |
| `r35-core.test.cjs` | Reglas puras: fechas y avisos (también con cambio de hora), precio e IVA, facturas sin pagar, gastos, escaneo y antirrebote, cola de stock, prefijo del código, geometría de las etiquetas en todas las hojas y símbolos, orden de impresión y círculos de la selección |
| `r35-backend.test.cjs` | Acciones de Sheets: campos del evento, ajustes de stock por lotes (repetir un envío no resta dos veces), códigos únicos, formato `AAA-XXXXXX` y `codigoTipo` |
| `r35-codes.test.cjs` | Generar y leer QR, DataMatrix y Code 128 con ruido, giros y tamaños distintos, y con la geometría real de cada etiqueta |
| `r35-page-jsdom.test.cjs` | La aplicación completa: evento con preparación y precio, avisos, panel de la agenda, facturar un evento y Pendientes |
| `r35-inventory-jsdom.test.cjs` | La aplicación completa: códigos con el prefijo del tipo, foto, etiquetas, modo selección (marcar, filtrar, imprimir, formato, código nuevo), hoja de control y escáner (cámara simulada, lector USB, sin conexión, reintentos) |
| `r35-pdf-roundtrip.test.cjs` | El PDF de etiquetas convertido a imagen y leído por un decodificador independiente (zxing-cpp; se omite si falta), y dónde queda cada cosa (símbolo, nombre y número) con las posiciones del PDF (pdftotext) |
| `r35-build.test.cjs` | Permisos de cámara en iOS y Android, paso de compilación de los códigos, dependencias fijadas y reglas de maquetación |
| `r35-i18n.test.cjs` | Textos en inglés de las pantallas nuevas: cada frase del diccionario existe tal cual en la página, y la página real, con datos, no deja ningún texto fijo sin traducir |
| `r36-docs.test.cjs` | Que las cifras y los pasos de `CAMBIOS_R36.md` e `INSTRUCCIONES_R36.md` sigan siendo ciertos (la tabla de letras, las barras apiladas, el orden, los botones de la selección y el Inicio) |

`tests/r34-web-fakes.cjs` y `tests/r35-page-harness.cjs` no son pruebas: son los auxiliares con los que las pruebas simulan Google, el SDK de
Firebase, el móvil y el reparto de archivos.

## 7. Cómo sacar una edición nueva

1. Haz los cambios y sus pruebas.
2. `node tools/bump-version.cjs R37` enseña los cambios del número de edición; añade `--write` para aplicarlos
   (identificador de compilación, nombres de artefacto y versión de `package.json` y del lock).
3. `npm test`.
4. Sube a GitHub: los workflows usan `npm ci`, así que `package-lock.json` debe subirse siempre con `package.json`.
5. La lista de ficheros de `www/` que entra en la IPA **se deduce de `index.html`**: no hay que tocar el workflow al añadir un módulo.

## 8. Seguridad: lo que está y lo que falta por hacer a mano

- `firestore.rules` se entrega **cerrado**: mientras ponga `REEMPLAZAR_UID_ADMIN`, nadie puede leer la bandeja de sugerencias.
  `npm run set:admin-uid -- <UID>` lo configura y `-- --check` lo comprueba.
- `firebase.json` añade una política de seguridad de contenido (CSP) al panel de administración. Se escribió sin poder abrir el
  panel en un navegador real: si el inicio de sesión falla tras desplegar, mira el apartado 4.3 de `INSTRUCCIONES_R36.md`.
- La clave web de Firebase es pública por diseño, pero conviene restringirla en Google Cloud (pasos en el apartado 4.2 de `INSTRUCCIONES_R36.md`).
- **Modo web (Windows)**: el token de acceso de Google dura una hora y vive **solo en memoria** (no se guarda en `localStorage`,
  `sessionStorage`, `IndexedDB` ni cookies); Firebase se usa con persistencia en memoria y se cierra en cuanto termina el acceso.
  El servidor local responde solo a `localhost`, `127.0.0.1` y `[::1]`, solo lee (GET y HEAD) y no sirve `node_modules` ni ficheros
  ocultos. `localStorage` es **por origen**: los ajustes y el código de 4 cifras de `http://localhost:8765` no los ve otro puerto.
  El navegador no aísla los datos como lo hace una app móvil: otros programas que se ejecutan con tu usuario de Windows pueden leer
  el perfil del navegador.
- **Cámara (R35)**: solo se abre mientras el escáner está abierto y se apaga al cerrarlo; los fotogramas se leen en el dispositivo y no se
  guardan ni se envían. Se declara con `NSCameraUsageDescription` (iOS, en los nueve idiomas de `resources/ios-locales`) y con
  `android.permission.CAMERA` más la cámara como función opcional (`tools/patch-android.cjs`); el workflow de cada plataforma lo
  comprueba. No se piden micrófono, ubicación ni fotos.
- `localStorage` guarda ajustes, el correo de la cuenta, el identificador del libro y cachés de registros, clientes e inventario, y
  **no se cifra**: en iOS y Android cada app tiene su propio espacio aislado y al cerrar sesión se borran las cachés del usuario
  (también las claves `cf_r35_…`, salvo la cola de stock sin enviar, que se conserva a propósito para no perder lo escaneado).
  El token de acceso de Google se mantiene en memoria, no en `localStorage`.
- Dependencias: versiones exactas y `package-lock.json`. `npm audit --omit=dev` no encuentra problemas; el `npm audit` completo
  avisa de 4 vulnerabilidades en herramientas de compilación (`@capacitor/cli` → `tar`, `xcode` → `uuid`) que no se incluyen en la app.
