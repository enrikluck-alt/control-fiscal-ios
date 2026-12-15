/* Control Fiscal R34 · modo web (Windows y cualquier navegador de escritorio).
   En iPhone, iPad y Android este fichero no hace nada: isWeb() es falso, no carga Firebase y no toca el DOM.
   Acceso con Google en el navegador: ventana emergente de Firebase Authentication, la misma que ya usa el importador de compras
   del PC (admin/importar-compras.js). Así no hace falta crear credenciales nuevas de Google Cloud: localhost ya es un dominio
   autorizado por defecto. El token de Google se guarda SOLO en memoria (dura una hora) y la sesión de Firebase se cierra al
   terminar; la app solo necesita el token de Google y, para enviar sugerencias, su identidad. */
(function (root) {
'use strict';
const SDK_BASE = 'https://www.gstatic.com/firebasejs/10.14.1/';
const TOKEN_LIFE_MS = 55 * 60 * 1000;      // Google concede 60 minutos; se renueva un poco antes.
const LOCK_GRACE_MS = 5 * 60 * 1000;       // En el PC la app se bloquea tras 5 minutos fuera de la ventana (en el móvil, al instante).
const IDLE_LOCK_MS = 10 * 60 * 1000;       // ... y tras 10 minutos sin tocar el teclado ni el ratón.
const BASIC_SCOPES = new Set(['openid', 'email', 'profile']); // Firebase ya los pide siempre.
let sdkLoading = null, authLoading = null, last = null;

const isWeb = () => !!(root.Capacitor && typeof root.Capacitor.getPlatform === 'function' && root.Capacitor.getPlatform() === 'web');
const text = v => String(v && v.message || v || '');

function loadSdk() {
  // Las pruebas inyectan un SDK falso; en el navegador real se carga desde Google (gstatic), igual que el importador del PC.
  if (root.CFWebSdk) return Promise.resolve(root.CFWebSdk);
  if (!sdkLoading) {
    sdkLoading = Promise.all([import(SDK_BASE + 'firebase-app.js'), import(SDK_BASE + 'firebase-auth.js')])
      .then(([app, authModule]) => Object.assign({}, app, authModule))
      .catch(error => {
        sdkLoading = null;
        throw Error('No se ha podido cargar el acceso de Google. Comprueba la conexión a Internet. (' + text(error).slice(0, 120) + ')');
      });
  }
  return sdkLoading;
}

function authInstance() {
  if (!authLoading) {
    authLoading = (async () => {
      const sdk = await loadSdk(), cfg = root.CFFirebaseConfig || {};
      if (!cfg.apiKey || !cfg.projectId) throw Error('Falta la configuración pública de Firebase (cf-firebase-config.js).');
      const app = sdk.initializeApp({ apiKey: cfg.apiKey, authDomain: cfg.authDomain, projectId: cfg.projectId, appId: cfg.appId }, 'cf-web');
      const auth = sdk.getAuth(app);
      // Sin persistencia: la sesión de Firebase no se guarda en el navegador.
      try { if (sdk.setPersistence && sdk.inMemoryPersistence) await sdk.setPersistence(auth, sdk.inMemoryPersistence); } catch (_) { /* se sigue sin persistencia explícita */ }
      return { sdk, auth };
    })().catch(error => { authLoading = null; throw error; });
  }
  return authLoading;
}

/* Se llama al arrancar para que el SDK ya esté cargado cuando la persona pulse INICIAR SESIÓN: el navegador solo permite
   abrir la ventana de Google justo después de un clic. Al arrancar la configuración de Firebase puede no estar cargada todavía
   (index.html la carga más abajo): entonces se descarga el SDK y la aplicación de Firebase se crea en cuanto termina de cargar
   la página, mucho antes del primer clic. */
function preload() {
  return loadSdk().then(() => {
    if (root.CFFirebaseConfig) return authInstance();
    if (root.addEventListener && root.document && root.document.readyState !== 'complete') {
      root.addEventListener('load', () => { authInstance().catch(() => { /* el error se mostrará al iniciar sesión */ }); }, { once: true });
    }
    return null;
  }).then(() => true);
}

function friendly(error) {
  const code = String(error && error.code || '');
  const host = root.location && root.location.hostname || 'esta dirección';
  if (code === 'auth/popup-blocked') return 'Tu navegador ha bloqueado la ventana de Google. Permite las ventanas emergentes para esta página y pulsa INICIAR SESIÓN otra vez.';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request' || code === 'auth/user-cancelled') return 'Has cerrado la ventana de Google antes de terminar. Pulsa INICIAR SESIÓN para intentarlo de nuevo.';
  if (code === 'auth/unauthorized-domain') return 'Firebase no permite iniciar sesión desde «' + host + '». En Firebase Console → Authentication → Configuración → Dominios autorizados, añade «' + host + '».';
  if (code === 'auth/operation-not-allowed') return 'El acceso con Google no está activado en Firebase Authentication (Authentication → Método de acceso → Google).';
  if (code === 'auth/network-request-failed') return 'No hay conexión con Google. Comprueba Internet y vuelve a intentarlo.';
  if (/^auth\/(invalid-api-key|api-key-not-valid)/.test(code)) return 'La clave pública de Firebase de cf-firebase-config.js no es válida.';
  return 'No se ha podido iniciar sesión con Google: ' + (code || text(error)).slice(0, 180);
}

function pack(entry) {
  return { provider: 'google', result: { accessToken: { token: entry.token }, idToken: entry.idToken, profile: { email: entry.email }, responseType: 'online' } };
}

/* Abre la ventana de Google y devuelve la respuesta con la misma forma que el complemento nativo del móvil
   ({result:{accessToken:{token}, idToken, profile:{email}}}), de modo que cf-google-auth.js no distingue de dónde viene. */
async function signIn(options) {
  const opts = options || {};
  const { sdk, auth } = await authInstance();
  const provider = new sdk.GoogleAuthProvider();
  for (const scope of opts.scopes || []) if (!BASIC_SCOPES.has(scope)) provider.addScope(scope);
  const params = {};
  const hint = String(opts.loginHint || '').trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(hint)) params.login_hint = hint;
  provider.setCustomParameters(params);
  let result;
  try { result = await sdk.signInWithPopup(auth, provider); }
  catch (error) { throw Error(friendly(error)); }
  const credential = sdk.GoogleAuthProvider.credentialFromResult(result) || {};
  const token = credential.accessToken, email = String(result && result.user && result.user.email || '').toLowerCase();
  // La sesión de Firebase no hace falta: se cierra enseguida para no dejar nada guardado en el navegador.
  try { if (sdk.signOut) await sdk.signOut(auth); } catch (_) { /* ya cerrada */ }
  if (typeof token !== 'string' || token.length < 20 || !email) throw Error('Google no ha devuelto el permiso o el correo de la cuenta. Vuelve a iniciar sesión y acepta todos los permisos.');
  last = { token, idToken: String(credential.idToken || ''), email, expiresAt: Date.now() + TOKEN_LIFE_MS };
  return pack(last);
}

/* Último inicio de sesión si el token sigue vigente; después de recargar la página no hay nada (solo vive en memoria). */
function cached() { return last && last.expiresAt > Date.now() ? pack(last) : null; }

async function signOut() {
  const entry = last;
  last = null;
  if (entry && entry.token && typeof root.fetch === 'function') {
    // Revoca el token en Google (mejor esfuerzo; la respuesta de este servicio no es legible desde el navegador).
    try { await root.fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'token=' + encodeURIComponent(entry.token) }); }
    catch (_) { /* sin conexión: el token caduca solo en menos de una hora */ }
  }
}

function toBlob(data, mime) {
  if (data instanceof root.Blob) return data;
  if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) return new root.Blob([data], { type: mime || 'application/octet-stream' });
  return new root.Blob([String(data)], { type: mime || 'text/plain' });
}

/* Descarga un archivo en la carpeta de descargas del navegador (en el móvil se usa la hoja de compartir). */
function saveFile(data, filename, mime) {
  const blob = toBlob(data, mime), url = root.URL.createObjectURL(blob), doc = root.document;
  const link = doc.createElement('a');
  link.href = url; link.download = String(filename || 'archivo'); link.rel = 'noopener'; link.style.display = 'none';
  doc.body.appendChild(link); link.click(); link.remove();
  root.setTimeout(() => root.URL.revokeObjectURL(url), 30000);
  return { filename: link.download, bytes: blob.size };
}

function saveBase64(base64, filename, mime) {
  const binary = root.atob(String(base64 || '')), bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return saveFile(bytes, filename, mime);
}

if (isWeb() && root.document && root.document.documentElement) root.document.documentElement.classList.add('cf-web');

root.CFWeb = Object.freeze({ isWeb, preload, signIn, signOut, cached, saveFile, saveBase64, friendly, lockGraceMs: LOCK_GRACE_MS, idleLockMs: IDLE_LOCK_MS });
})(window);
