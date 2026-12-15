# Control Fiscal R33 — Fiscalidad completa, presupuestos y mantenimiento

Edición `UI76-20261215-R33` (versión 1.33.0). Parte de la R32 y recoge todo el informe de propuestas en una sola entrega.

## Funciones nuevas

- **Retención de IRPF** (0, 1, 2, 7, 15 y 19 %; por defecto 0 %) en facturas, presupuestos e ingresos independientes. Se calcula sobre la
  base (después del descuento), nunca sobre el IVA, y **reduce el total a cobrar**. Aparece en pantalla, en el PDF y en los recordatorios.
- **IVA distinto por línea**.
  - Facturas: interruptor «IVA distinto en algunas líneas»; cada concepto elige 21, 10, 4 o 0 % (o «IVA general»).
  - Presupuestos e ingresos: cada material lleva su IVA («Igual que el general») y la mano de obra tiene el suyo.
  - El descuento se aplica por grupo de IVA. El PDF muestra una fila por cada tipo (`IVA (21 %)`, `IVA (10 %)`) y la fila de retención.
- **Presupuestos con vida propia**: «Válido hasta» (30 días por defecto, también en el PDF), estado (Borrador, Enviado, Aceptado,
  Rechazado, Facturado; «Caducado» se muestra solo cuando pasa la fecha), cambio de estado desde la lista y botón
  **🧾 Convertir en factura**: abre el formulario de factura con los datos del presupuesto **sin ningún coste interno** y sin guardar
  ni emitir nada. Al emitir esa factura, el presupuesto pasa a «Facturado» si el cliente y el total coinciden.
- **Margen por ingreso**: «Margen sin IVA» en euros y en porcentaje, en el formulario y en la lista de ingresos.
- **Resumen trimestral** (Resumen → «📅 RESUMEN TRIMESTRAL · IVA (303) E IRPF (130)»), **orientativo**: IVA repercutido por tipo,
  IVA soportado y resultado del modelo 303; en el 130, el 20 % del rendimiento neto acumulado del año menos las retenciones y los pagos
  de trimestres anteriores (la app recuerda ese campo por año y trimestre). Los ingresos independientes quedan fuera salvo que los
  incluyas. La pantalla enumera lo que no calcula (compensaciones, prorrata, regularizaciones, recargo de equivalencia, criterio de
  caja, deducciones y reducciones del 130…).
- **Copia de seguridad** (Ajustes → «💾 CREAR COPIA DE SEGURIDAD»): un único archivo JSON `ControlFiscal_copia_AAAA-MM-DD.json` con tus
  compras, facturas, ingresos, presupuestos, clientes, inventario, agenda, documentos y configuración. No incluye tokens, claves ni
  imágenes grandes. Solo exporta: no hay función de restaurar. Contiene tus datos fiscales: guárdalo en un sitio privado.

## Correcciones y robustez

- **Un solo cálculo fiscal** (`cf-fiscal-calc.js`) para formularios, PDF, recordatorios y validación en Google Sheets. Antes había
  copias que podían diferir en un céntimo.
- **Redondeo por línea**: cantidad × precio se redondea a céntimos línea a línea, como se ve en el PDF, y las líneas suman exactamente la
  base. Con cantidades decimales puede variar un céntimo respecto a la R32.
- **Validación en Google Sheets**: al guardar o emitir una factura se vuelve a calcular y se rechaza si no cuadra (tolerancia 0,02 €),
  **antes** de reservar el número de factura. Un total manipulado ya no consume numeración.
- **El formulario de factura no se rompe con valores absurdos** (una cantidad enorme o un tipo fuera de rango): muestra el motivo, no
  deja guardar ni emitir y se recupera al corregirlo.
- **Beneficio de un ingreso**: ahora es cobrado − IVA + retención − coste, en proporción a lo cobrado. Antes se contaba el IVA como
  beneficio. Los ingresos guardados antes conservan el beneficio con el que se guardaron y se recalcula al editarlos o cambiar su cobro.
- Los textos de recordatorio y de desglose no fallan con datos antiguos raros.
- Retirado código duplicado o muerto (bloques `case` repetidos e idénticos en `cf-google-data.js`; `NATIVE_WRITE_ACTIONS`).

## Seguridad

- `firestore.rules` se entrega **cerrado** (nadie es administrador) y `npm run set:admin-uid -- <UID>` fija tu UID sin editar a mano.
  Hay que hacerlo tú: ver `INSTRUCCIONES_R33.md`.
- **CSP en el panel de administración** (`firebase.json`): sin scripts en línea ni `eval`, solo los orígenes que el panel usa de verdad,
  y no se puede enmarcar. Hay una prueba que lee el código del panel y comprueba que la política cubre todo lo que carga.
- **Dependencias fijadas**: versiones exactas (`esbuild` ya no es `^0.25.0`) y `package-lock.json` con hashes; los dos workflows
  instalan con `npm ci`. `npm audit --omit=dev` (lo que va dentro de la app): 0 problemas.
- Pasos manuales documentados: restringir la clave web de Firebase por API en Google Cloud.

## Mantenimiento

- **Lista de ficheros de la IPA calculada, no escrita a mano.** El workflow de iOS tenía una lista fija de ficheros de `www/` y habría
  **borrado** `cf-fiscal-calc.js`, `cf-r33-features.js` y `cf-r33.css` al compilar. Ahora deduce la lista de lo que carga `index.html`,
  se detiene con un mensaje claro si falta algo y comprueba al final que todo está dentro de la app.
- `ARCHITECTURE.md`: mapa de módulos, de pruebas y de la rutina de edición. Una prueba falla si añades un módulo o una prueba sin
  documentarlos.
- `tools/bump-version.cjs`: cambia de una vez el identificador de compilación, los nombres de artefacto y la versión
  (`node tools/bump-version.cjs R34`, y `--write` para aplicar).
- El workflow de Android instala con `npm ci` y su artefacto pasa a llamarse `ControlFiscal-R33-Android-APK-pruebas`.

## Pruebas

- **291 pruebas de Node correctas** (205 de la R32 + 86 nuevas). Entre ellas, pruebas que cargan **la aplicación completa**
  (`index.html` con todos sus scripts) en jsdom y la manejan como una persona: formulario de factura con IVA mixto y retención, emisión
  con PDF, borrador, presupuesto → factura → «Facturado», ingreso con margen, importes fuera de rango, resumen trimestral y copia.
- El paso de limpieza del workflow de iOS se ha ejecutado con Python sobre copias reales de `www/` (módulo nuevo, fichero que falta,
  sobrantes) y los dos workflows se han validado como YAML.
- Las pruebas de seguridad se han comprobado rompiendo a propósito la CSP, el HTML del panel y una dependencia.
- Comprobación sintáctica de todos los `.js` y de los cinco scripts en línea de `index.html`.

## Lo que NO se ha podido comprobar

- **No se ha compilado con Xcode ni con Gradle, no se ha probado en iPhone ni en Android y no se ha ejecutado GitHub Actions.** Las
  pruebas simulan Google Sheets, Drive y el PDF; no sustituyen a probar el flujo real con tu cuenta.
- **La CSP del panel no se ha probado en un navegador** con inicio de sesión de Firebase real. Si falla, hay una salida de un solo
  cambio (ver `INSTRUCCIONES_R33.md`).
- El **UID de administrador** y la **restricción de la clave de Firebase** no se pueden hacer desde aquí.
- El resumen trimestral es una ayuda: **no sustituye a tu gestor** ni a la declaración.

## Decisiones deliberadas

- `localStorage` **no se cifra**: en iOS y Android cada app tiene su espacio aislado, el token de Google no se guarda ahí y al cerrar
  sesión se borran las cachés; cifrarlo con una clave que tendría que vivir en la misma app daría poca protección real.
- **La app no lleva CSP propia**: no se puede probar en dispositivo y un error dejaría la app en blanco.
- **El script grande de `index.html` no se ha extraído a módulos.** Es el cambio de mayor riesgo y requiere probar en dispositivo:
  queda para la R34. Las pruebas de página completa son la red de seguridad para hacerlo.
- Las pantallas nuevas están **solo en español**; en otros idiomas se ve el texto original (la app ya hace eso con los textos sin traducir).
- `npm audit` completo avisa de 4 problemas (1 alto, 3 moderados) en herramientas de compilación: `tar` y `uuid`, que llegan por
  `@capacitor/cli` y `xcode`. No forman parte de la app ni se ejecutan en el móvil. El arreglo que propone npm es subir `@capacitor/cli` a 8.7.1 o
  superior (con el resto de Capacitor); no se hace en esta edición porque cambiar de versión de Capacitor sin poder compilar ni
  probar en un dispositivo es más arriesgado que el aviso.

## Compatibilidad de datos

Todos los campos nuevos son opcionales (`retencionPorcentaje`, `retencion`, `ivaDesglose`, `manoObraIva`, `validoHasta`, `estado`,
`facturaNumero`). Los registros anteriores se leen igual y sin retención ni IVA mixto dan los mismos importes que en la R32. No se ha
cambiado la estructura del libro, de Drive ni las reglas de Firestore (salvo que debes poner tu UID).
