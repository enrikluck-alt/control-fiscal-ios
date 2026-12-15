/* Control Fiscal R35 · códigos QR, DataMatrix y de barras (Code 128).
 *
 * - bwip-js (MIT) genera los símbolos; aquí solo se recoge su dibujo en una matriz de módulos que la app
 *   pinta como rectángulos (pantalla y PDF), así la etiqueta es vectorial y nítida a cualquier tamaño.
 * - @zxing/library (Apache-2.0) lee los códigos de la cámara. Se usan los lectores sueltos y no
 *   MultiFormatReader: esa clase escribe un aviso en la consola por cada fotograma sin código.
 *
 * Se compila con esbuild a www/cf-codes.bundle.js (npm run build:codes) y se carga solo cuando hace falta.
 * Funciona igual en iPhone, Android y Windows: no usa módulos nativos ni WebAssembly.
 */
import { qrcode, datamatrix, code128 } from 'bwip-js/generic';
import QRCodeReader from '@zxing/library/esm/core/qrcode/QRCodeReader';
import DataMatrixReader from '@zxing/library/esm/core/datamatrix/DataMatrixReader';
import Code128Reader from '@zxing/library/esm/core/oned/Code128Reader';
import EAN13Reader from '@zxing/library/esm/core/oned/EAN13Reader';
import EAN8Reader from '@zxing/library/esm/core/oned/EAN8Reader';
import UPCAReader from '@zxing/library/esm/core/oned/UPCAReader';
import Code39Reader from '@zxing/library/esm/core/oned/Code39Reader';
import BinaryBitmap from '@zxing/library/esm/core/BinaryBitmap';
import HybridBinarizer from '@zxing/library/esm/core/common/HybridBinarizer';
import GlobalHistogramBinarizer from '@zxing/library/esm/core/common/GlobalHistogramBinarizer';
import RGBLuminanceSource from '@zxing/library/esm/core/RGBLuminanceSource';
import DecodeHintType from '@zxing/library/esm/core/DecodeHintType';

const KINDS = Object.freeze({ qr: 'QR', dm: 'DataMatrix', c128: 'Código de barras' });
// Margen blanco obligatorio alrededor del símbolo, en módulos.
const QUIET = Object.freeze({ qr: 4, dm: 2, c128: 10 });

/* bwip-js dibuja con un «contexto de dibujo»: aquí solo se guardan los polígonos y las líneas. */
function recorder() {
  const shapes = [];
  let width = 0, height = 0, current = [];
  return {
    scale: (sx, sy) => [sx, sy],
    measure: (str, font, fw, fh) => ({ width: str.length * fw * 0.6, ascent: fh, descent: 0 }),
    init: (w, h) => { width = w; height = h; },
    line: (x0, y0, x1, y1, lw) => { shapes.push({ t: 'line', x0, lw }); },
    polygon: pts => { current.push(pts.map(p => [p[0], p[1]])); },
    hexagon: pts => { current.push(pts.map(p => [p[0], p[1]])); },
    ellipse: () => {},
    fill: () => { shapes.push({ t: 'fill', polys: current }); current = []; },
    text: () => {},
    end: () => ({ width, height, shapes })
  };
}

function inside(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/* QR y DataMatrix: cada módulo mide 2×2 unidades de bwip con scale 1; se muestrea el centro de cada módulo
   con la regla par-impar que usa el propio dibujo de bwip-js. El eje Y de bwip va hacia abajo. */
function matrix2D(encoder, text, options) {
  const out = encoder({ text, scale: 1, ...options }, recorder());
  if (!out.width || out.width % 2 || out.height % 2) throw Error('Tamaño de código inesperado.');
  const cols = out.width / 2, rows = out.height / 2, polys = [];
  for (const s of out.shapes) if (s.t === 'fill') for (const p of s.polys) polys.push(p);
  const modules = [];
  for (let y = 0; y < rows; y++) {
    const row = new Array(cols).fill(0);
    for (let x = 0; x < cols; x++) {
      let on = false;
      for (const p of polys) if (inside(x * 2 + 1, y * 2 + 1, p)) on = !on;
      row[x] = on ? 1 : 0;
    }
    modules.push(row);
  }
  return { cols, rows, modules };
}

/* Code 128: cada barra llega como una línea con su centro redondeado; el borde izquierdo es x0 − ceil(ancho/2). */
function bars1D(text, options) {
  const out = code128({ text, scale: 1, height: 10, includetext: false, ...options }, recorder());
  const lines = out.shapes.filter(s => s.t === 'line');
  if (!lines.length || !out.width) throw Error('Código de barras vacío.');
  const modules = new Array(out.width).fill(0);
  for (const l of lines) {
    const left = l.x0 - Math.ceil(l.lw / 2);
    for (let x = left; x < left + l.lw; x++) if (x >= 0 && x < out.width) modules[x] = 1;
  }
  if (!modules[0] || !modules[out.width - 1]) throw Error('Código de barras con forma inesperada.');
  return { cols: out.width, rows: 1, modules };
}

/* kind: 'qr' | 'dm' | 'c128'. Devuelve {kind, text, cols, rows, quiet, grid} con grid = filas de 0/1
   (para el código de barras, una sola fila). QR con corrección alta (H): se lee aunque la etiqueta esté rozada. */
function encode(kind, text) {
  const value = String(text ?? '');
  if (!value) throw Error('No hay texto que codificar.');
  if (!KINDS[kind]) throw Error('Tipo de código desconocido: ' + kind);
  if (kind === 'c128') {
    if (/[^\x20-\x7e]/.test(value)) throw Error('El código de barras solo admite caracteres ASCII.');
    const b = bars1D(value);
    return { kind, text: value, cols: b.cols, rows: 1, quiet: QUIET.c128, grid: [b.modules] };
  }
  const m = kind === 'qr' ? matrix2D(qrcode, value, { eclevel: 'H' }) : matrix2D(datamatrix, value, {});
  return { kind, text: value, cols: m.cols, rows: m.rows, quiet: QUIET[kind], grid: m.modules };
}

/* Imagen en escala de grises del símbolo (para probar la lectura sin cámara y para la autocomprobación). */
function toLuma(code, modulePx = 4, barHeightModules = 30) {
  const q = code.quiet, mod = modulePx, oneD = code.kind === 'c128';
  const w = (code.cols + 2 * q) * mod, h = oneD ? (barHeightModules + 2 * 4) * mod : (code.rows + 2 * q) * mod;
  const luma = new Uint8ClampedArray(w * h).fill(255);
  for (let y = 0; y < (oneD ? barHeightModules : code.rows); y++) {
    const row = oneD ? code.grid[0] : code.grid[y];
    for (let x = 0; x < code.cols; x++) {
      if (!row[x]) continue;
      for (let dy = 0; dy < mod; dy++) {
        const py = ((oneD ? y + 4 : y + q) * mod + dy) * w;
        for (let dx = 0; dx < mod; dx++) luma[py + (x + q) * mod + dx] = 0;
      }
    }
  }
  return { luma, width: w, height: h };
}

/* ---------- Lectura ---------- */
const hints = new Map([[DecodeHintType.TRY_HARDER, true]]);
const make = {
  qr: () => new QRCodeReader(),
  dm: () => new DataMatrixReader(),
  c128: () => new Code128Reader(),
  ean13: () => new EAN13Reader(),
  ean8: () => new EAN8Reader(),
  upca: () => new UPCAReader(),
  code39: () => new Code39Reader()
};
const READERS = Object.keys(make).map(name => ({ name, reader: make[name]() }));
const ALL = READERS.map(r => r.name);

function rotate90(luma, width, height) {
  const out = new Uint8ClampedArray(luma.length);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) out[x * height + (height - 1 - y)] = luma[y * width + x];
  return { luma: out, width: height, height: width };
}

function cropLuma(luma, width, left, top, cw, ch) {
  const out = new Uint8ClampedArray(cw * ch);
  for (let y = 0; y < ch; y++) out.set(luma.subarray((top + y) * width + left, (top + y) * width + left + cw), y * cw);
  return out;
}

function tryReader(reader, luma, w, h, Binarizer) {
  try {
    const bitmap = new BinaryBitmap(new Binarizer(new RGBLuminanceSource(luma, w, h)));
    const result = reader.decode(bitmap, hints);
    const text = result && result.getText ? result.getText() : '';
    return text || null;
  } catch (_) {
    return null; // este lector no encuentra nada en este fotograma
  } finally {
    try { reader.reset && reader.reset(); } catch (_) { /* nada */ }
  }
}

/* El detector de DataMatrix solo busca alrededor del centro de la imagen. Para encontrar un símbolo que esté
   en cualquier sitio del fotograma se localizan las zonas con muchos bordes (un DataMatrix los tiene por
   todas partes), se centra una ventana sobre cada una y se lee la ventana. */
function edgeProposals(luma, W, H, count = 4) {
  const xs = [], ys = [];
  for (let y = 1; y < H - 1; y += 2) {
    for (let x = 1; x < W - 1; x += 2) {
      const i = y * W + x;
      if (Math.abs(luma[i + 1] - luma[i - 1]) + Math.abs(luma[i + W] - luma[i - W]) > 60) { xs.push(x); ys.push(y); }
    }
  }
  if (xs.length < 20) return [];
  const cell = Math.max(16, Math.round(Math.min(W, H) / 15)), cw = Math.ceil(W / cell), ch = Math.ceil(H / cell);
  const score = new Float64Array(cw * ch);
  for (let i = 0; i < xs.length; i++) score[Math.floor(ys[i] / cell) * cw + Math.floor(xs[i] / cell)]++;
  const smooth = new Float64Array(cw * ch);
  for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {
    let s = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx, y = cy + dy;
      if (x >= 0 && y >= 0 && x < cw && y < ch) s += score[y * cw + x];
    }
    smooth[cy * cw + cx] = s;
  }
  const order = [...smooth.keys()].sort((a, b) => smooth[b] - smooth[a]);
  const picked = [];
  for (const i of order) {
    if (smooth[i] < 20) break;
    const px = (i % cw) * cell + cell / 2, py = Math.floor(i / cw) * cell + cell / 2;
    if (picked.every(p => Math.hypot(p[0] - px, p[1] - py) > cell * 3)) picked.push([px, py]);
    if (picked.length >= count) break;
  }
  const radius = cell * 3.5;
  return picked.map(([px, py]) => {
    let cx = px, cy = py;
    for (let step = 0; step < 4; step++) {
      let sx = 0, sy = 0, n = 0;
      for (let i = 0; i < xs.length; i++) {
        if (Math.abs(xs[i] - cx) <= radius && Math.abs(ys[i] - cy) <= radius) { sx += xs[i]; sy += ys[i]; n++; }
      }
      if (!n) break;
      cx = sx / n; cy = sy / n;
    }
    return [cx, cy];
  });
}

function windowAround(cx, cy, W, H, size) {
  const s = Math.min(Math.round(size), W, H);
  const left = Math.max(0, Math.min(W - s, Math.round(cx - s / 2)));
  const top = Math.max(0, Math.min(H - s, Math.round(cy - s / 2)));
  return [left, top, s];
}

function readDataMatrix(frame, Binarizer) {
  const { luma, width: W, height: H } = frame, reader = READERS.find(r => r.name === 'dm').reader;
  const whole = tryReader(reader, luma, W, H, Binarizer);
  if (whole) return whole;
  const m = Math.min(W, H);
  const windows = [];
  for (const f of [0.6, 0.4]) windows.push(windowAround(W / 2, H / 2, W, H, m * f)); // código centrado
  // La zona con más bordes suele ser el propio símbolo: para ella también se prueban ventanas grandes (código muy cerca de la cámara).
  edgeProposals(luma, W, H).forEach(([cx, cy], i) => {
    for (const f of i === 0 ? [0.3, 0.45, 0.65, 0.85, 1] : [0.3, 0.45]) windows.push(windowAround(cx, cy, W, H, Math.max(120, m * f)));
  });
  for (const [left, top, s] of windows) {
    const text = tryReader(reader, cropLuma(luma, W, left, top, s, s), s, s, Binarizer);
    if (text) return text;
  }
  return null;
}

/* Intenta leer un fotograma en escala de grises. options: only (lista de lectores), global (otro binarizador:
   se alterna entre fotogramas), rotated (probar también el fotograma girado 90°). Nunca escribe en la consola. */
function decode(luma, width, height, options = {}) {
  const Binarizer = options.global ? GlobalHistogramBinarizer : HybridBinarizer;
  const only = new Set(options.only || ALL);
  for (const turn of options.rotated ? [false, true] : [false]) {
    const frame = turn ? rotate90(luma, width, height) : { luma, width, height };
    for (const { name, reader } of READERS) {
      if (!only.has(name)) continue;
      const text = name === 'dm' ? readDataMatrix(frame, Binarizer) : tryReader(reader, frame.luma, frame.width, frame.height, Binarizer);
      if (text) return { text, format: name, rotated: turn };
    }
  }
  return null;
}

/* Imagen del símbolo como la vería una cámara mediocre: fondo gris, ruido y, si se pide, algo de desenfoque.
   Determinista (misma semilla = misma imagen) para que las pruebas sean repetibles. */
function noisyLuma(code, modulePx = 4, noise = 30, seed = 1, blur = false) {
  const base = toLuma(code, modulePx), pad = 20, w = base.width + 2 * pad, h = base.height + 2 * pad;
  let state = (seed * 2654435761) % 2147483647 || 1;
  const rnd = () => { state = (state * 16807) % 2147483647; return state / 2147483647 - 0.5; };
  const f = new Float32Array(w * h);
  for (let i = 0; i < f.length; i++) f[i] = 180 + rnd() * noise;
  for (let y = 0; y < base.height; y++) for (let x = 0; x < base.width; x++) {
    f[(y + pad) * w + x + pad] = (base.luma[y * base.width + x] === 0 ? 35 : 230) + rnd() * noise;
  }
  let g = f;
  if (blur) {
    g = new Float32Array(f.length);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) sum += f[(y + dy) * w + x + dx];
      g[y * w + x] = sum / 9;
    }
  }
  const luma = new Uint8ClampedArray(w * h);
  for (let i = 0; i < luma.length; i++) luma[i] = Math.max(0, Math.min(255, Math.round(g[i])));
  return { luma, width: w, height: h };
}

/* Escenas de la autocomprobación de cada formato: [píxeles por módulo, ruido, desenfoque]. zxing-js tiene algún QR
   concreto que no detecta con una cámara mediocre aunque el símbolo sea válido (otros decodificadores lo leen); un
   código así no debe llegar a una estantería. DataMatrix y Code 128 no muestran ese problema. */
const SCENES = {
  qr: [[4, 0, false], [5, 30, false], [4, 30, true]],
  dm: [[4, 0, false], [6, 30, true]],
  c128: [[4, 0, false], [4, 30, true]]
};

/* Prueba de ida y vuelta: ¿lo que generamos lo lee nuestro propio lector en esas escenas? → {qr, dm, c128}. */
function selfTest(text, kinds = ['qr', 'dm', 'c128']) {
  const result = {};
  for (const kind of kinds) {
    try {
      const code = encode(kind, text);
      result[kind] = (SCENES[kind] || []).every(([px, noise, blur], i) => {
        const img = noise || blur ? noisyLuma(code, px, noise, i + 1, blur) : toLuma(code, px);
        const read = decode(img.luma, img.width, img.height, { only: [kind] }) ||
          decode(img.luma, img.width, img.height, { only: [kind], global: true });
        return !!read && read.text === text;
      });
    } catch (_) { result[kind] = false; }
  }
  return result;
}

const lib = Object.freeze({ KINDS, QUIET, encode, toLuma, noisyLuma, decode, selfTest, version: 'R35' });
if (typeof globalThis !== 'undefined') globalThis.CFCodesLib = lib;
export default lib;
export { KINDS, QUIET, encode, toLuma, noisyLuma, decode, selfTest };
