# Control Fiscal · Arquitectura (edición R33)

Mapa corto para saber **dónde está cada cosa** antes de tocarla. Si añades un módulo a `www/` o una prueba a `tests/`,
añádelo aquí: `tests/r33-architecture.test.cjs` falla si falta alguno.

## 1. Visión general

- App híbrida **Capacitor 8** (iOS y Android). La interfaz es web pura en `www/`, sin framework ni servidor propio.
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
     └─ cf-firebase-auth.js / cf-feedback.js ──► Firebase (solo sugerencias)
```

## 2. Cómo arranca

`www/index.html` carga los `cf-*.js` con etiquetas `<script>` **en un orden fijo** (lo comprueba `ui-v76.test.cjs`) y contiene
un script grande en línea con la interfaz: formularios de compra, factura e ingreso, listados, ajustes y navegación.
Sus `let`/`const` de nivel superior (`records`, `invoiceFormDraft`, …) no cuelgan de `window`; las funciones sí
(`openInvoiceForm`, `recalcInvoice`, `saveInvoice`, `emitInvoice`…). Los módulos exponen sus API como `window.CF…`.

Extraer ese script a módulos propios es el siguiente paso de mantenimiento (R34): no se ha hecho sin poder probarlo en un
dispositivo real. Mientras tanto, las pruebas `r33-page-jsdom.test.cjs` cargan la página completa y la manejan como una persona.

Los dos paquetes `google-login.bundle.js` y `contacts.bundle.js` y la carpeta `vendor/` (PDF.js) **no están en el repositorio**:
los generan `npm run build:google`, `build:contacts` y `build:pdf` durante la compilación.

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
| `index.html` | Interfaz completa y orden de carga | `ui-v76`, `r33-page-jsdom`, `r5-ux`, `r6-account-design` |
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
| `.github/workflows/` | Compilación de la IPA de iOS y del APK de pruebas de Android |
| `cloud-feedback/`, `cloud-automation/` | Backends opcionales no desplegados |
| `resources/` | Iconos y textos nativos de iOS |
| `google-login-entry.js`, `contacts-entry.js` | Puntos de entrada que esbuild empaqueta como `www/*.bundle.js` |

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
| `r33-docs.test.cjs` | Que las cifras y los pasos de `CAMBIOS_R33.md` e `INSTRUCCIONES_R33.md` sigan siendo ciertos |

## 7. Cómo sacar una edición nueva

1. Haz los cambios y sus pruebas.
2. `node tools/bump-version.cjs R34` enseña los cambios del número de edición; añade `--write` para aplicarlos
   (identificador de compilación, nombres de artefacto y versión de `package.json` y del lock).
3. `npm test`.
4. Sube a GitHub: los workflows usan `npm ci`, así que `package-lock.json` debe subirse siempre con `package.json`.
5. La lista de ficheros de `www/` que entra en la IPA **se deduce de `index.html`**: no hay que tocar el workflow al añadir un módulo.

## 8. Seguridad: lo que está y lo que falta por hacer a mano

- `firestore.rules` se entrega **cerrado**: mientras ponga `REEMPLAZAR_UID_ADMIN`, nadie puede leer la bandeja de sugerencias.
  `npm run set:admin-uid -- <UID>` lo configura y `-- --check` lo comprueba.
- `firebase.json` añade una política de seguridad de contenido (CSP) al panel de administración. Se escribió sin poder abrir el
  panel en un navegador real: si el inicio de sesión falla tras desplegar, mira `INSTRUCCIONES_R33.md`.
- La clave web de Firebase es pública por diseño, pero conviene restringirla en Google Cloud (pasos en `INSTRUCCIONES_R33.md`).
- `localStorage` guarda ajustes, el correo de la cuenta, el identificador del libro y cachés de registros, clientes e inventario, y
  **no se cifra**: en iOS y Android cada app tiene su propio espacio aislado y al cerrar sesión se borran las cachés del usuario.
  El token de acceso de Google se mantiene en memoria, no en `localStorage`.
- Dependencias: versiones exactas y `package-lock.json`. `npm audit --omit=dev` no encuentra problemas; el `npm audit` completo
  avisa de 4 vulnerabilidades en herramientas de compilación (`@capacitor/cli` → `tar`, `xcode` → `uuid`) que no se incluyen en la app.
