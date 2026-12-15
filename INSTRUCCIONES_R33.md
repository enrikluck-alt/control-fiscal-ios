# Control Fiscal R33 — Instalación, pasos manuales y comprobación

## 1. Subir la edición y compilar

1. Descomprime el ZIP y sube **todo** su contenido a la rama `v78-google-test` de tu repositorio de GitHub. Incluye `.github`,
   `package.json` **y `package-lock.json`** (los dos juntos: ahora las compilaciones instalan con `npm ci`), `tools`, `tests`,
   `firebase.json`, `firestore.rules` y `ARCHITECTURE.md`. Puedes borrar `CAMBIOS_R32.md` e `INSTRUCCIONES_R32.md`.
2. En **Actions → Build unsigned iOS IPA**, ejecuta el workflow con la rama `v78-google-test`. En el registro comprueba:
   - `INTERFAZ REQUERIDA: UI76-20261215-R33`.
   - En «Limpiar restos no usados…»: `Ficheros de www conservados (33)` y, en la lista, `cf-fiscal-calc.js`, `cf-r33-features.js`
     y `cf-r33.css`.
   - Casi al final: `Comprobado: los 33 ficheros locales que carga index.html están en la app iOS`.
   Descarga la IPA e instálala como en las revisiones anteriores.
3. Android: workflow **Build Android APK de prueba (Control Fiscal)** con la misma rama (sigue dependiendo de tu configuración OAuth
   Android/SHA-1; no es un AAB de publicación). El artefacto se llama ahora `ControlFiscal-R33-Android-APK-pruebas`.
4. En Ajustes verifica `UI76-20261215-R33`.

**Si «Install dependencies» falla** con un mensaje sobre que `package.json` y `package-lock.json` no están sincronizados, es que
falta subir alguno de los dos o que se subió una versión antigua. Sube los de este ZIP. Si persiste, envíame el registro de ese paso.
Para probar en tu PC: `npm ci` y `npm test` (Node 20.19, 22.13 o superior).

## 2. Pasos manuales de seguridad (no se pueden hacer desde aquí)

### 2.1 Tu UID de administrador (bandeja de sugerencias)

Mientras `firestore.rules` ponga `REEMPLAZAR_UID_ADMIN`, **nadie** puede leer la bandeja de sugerencias (es lo seguro por defecto).
**No despliegues las reglas hasta haber hecho los pasos 1 a 3**: si no, sustituirían las que tengas publicadas por el marcador y perderías el acceso a la bandeja.
Si ya habías puesto tu UID directamente en las reglas de la consola de Firebase, usa ese mismo UID.

1. Firebase Console → proyecto `control-fiscal-511118` → **Authentication → Usuarios** → copia el **UID de usuario** de tu cuenta
   (no el correo: las reglas no admiten correos).
2. En la carpeta del proyecto: `npm run set:admin-uid -- TU_UID` (los dos guiones son necesarios).
3. Comprueba: `npm run set:admin-uid -- --check` debe decir `OK`. Si te equivocas de UID: repite con `--force`.
4. Despliega: `firebase deploy --only firestore:rules,hosting` (reglas y panel con su nueva CSP).

### 2.2 Restringir la clave web de Firebase

La clave `AIza…` de `cf-firebase-config.js` es pública por diseño, pero conviene limitarla para que no sirva para otras APIs:

1. Google Cloud Console → proyecto `control-fiscal-511118` → **APIs y servicios → Credenciales** → abre la clave web de Firebase.
2. En **Restricciones de API** elige «Restringir clave» y marca solo **Identity Toolkit API**, **Token Service API** y
   **Cloud Firestore API**.
3. **No actives «Restricciones de aplicación»** (iOS, Android o referencias web) sin probarlo antes: la app llama por REST desde un
   WebView, que no envía el identificador del paquete, y podría dejar de iniciar la sesión de Firebase.
4. Guarda, espera unos minutos y prueba: en la app, **Ajustes → ✉️ ENVIAR SUGERENCIA O INFORMAR DE UN FALLO**, y entra en el panel de
   administración. Si algo falla, quita la restricción y avísame.

### 2.3 Si el panel de administración no deja entrar tras desplegar

Se añadió una política de seguridad de contenido (CSP) al panel y **no se pudo probar con un inicio de sesión real**. Si la ventana de
Google no aparece o el panel se queda sin datos:

1. Abre el panel, pulsa F12 (consola) y busca líneas `Refused to … because it violates the following Content Security Policy`.
2. Para volver a como estaba mientras lo arreglamos, en `firebase.json` cambia la clave `Content-Security-Policy` por
   `Content-Security-Policy-Report-Only` y vuelve a ejecutar `firebase deploy --only hosting`: el panel funciona como antes y el
   navegador solo anota lo que bloquearía.
3. Envíame esa línea de la consola y ajusto la política.

## 3. Cómo probar lo nuevo

Las cifras están comprobadas por las pruebas automáticas; si te salen otras, avísame con una captura.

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
5. **Copia de seguridad.** Ajustes → **💾 CREAR COPIA DE SEGURIDAD**. Se abre la hoja de compartir con
   `ControlFiscal_copia_AAAA-MM-DD.json`. Ábrelo y comprueba que no contiene tokens ni claves.
6. **Valor absurdo.** En una factura escribe una cantidad de 1.000.000.000: aparece «Revisa la cantidad.», no deja guardar ni emitir
   y desaparece al corregirla.

## 4. Lo que no se ha comprobado

No se ha compilado con Xcode ni con Gradle, no se ha ejecutado GitHub Actions y no se ha probado en iPhone ni en Android (detalle en
`CAMBIOS_R33.md`). Si algo falla al compilar, envía el registro del **primer paso en rojo**; si falla en el móvil, una captura y qué
pantalla era.

## 5. Para la próxima edición

`node tools/bump-version.cjs R34` enseña qué cambiaría; con `--write` lo aplica. Después `npm test`. Más en `ARCHITECTURE.md`.
