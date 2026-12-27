// Bildvergleich auf dem Gerät: MobileCLIP-Bildencoder (ONNX, WebAssembly) und
// vorberechnete Vektoren der Referenzbilder. Nach dem ersten Laden ohne Netz nutzbar.
import type { Rock } from './geo.ts';
import { fotoLikelihood } from './score.ts';

const MODEL = 'Xenova/mobileclip_s0';
const base = () => new URL(import.meta.env.BASE_URL, location.href).href;

export interface RefImage { f: string; t: string; a: string; l: string; u: string }
export interface RefIndex {
  dim: number;
  wImg: number;
  wTxt: number;
  beta: number;
  topK: number;
  rocks: { id: string; refs: RefImage[] }[];
}

interface Loaded { index: RefIndex; img: Int8Array; txt: Int8Array; start: number[] }
let indexPromise: Promise<Loaded> | null = null;

export function loadIndex(): Promise<Loaded> {
  indexPromise ??= (async () => {
    const [index, bin] = await Promise.all([
      fetch(base() + 'data/refs.json').then((r) => r.json() as Promise<RefIndex>),
      fetch(base() + 'data/refs.bin').then((r) => r.arrayBuffer()),
    ]);
    const nImg = index.rocks.reduce((a, r) => a + r.refs.length, 0);
    const all = new Int8Array(bin);
    const start: number[] = [];
    let o = 0;
    for (const r of index.rocks) { start.push(o); o += r.refs.length; }
    return { index, img: all.subarray(0, nImg * index.dim), txt: all.subarray(nImg * index.dim), start };
  })();
  indexPromise.catch(() => { indexPromise = null; });
  return indexPromise;
}

type Vision = { processor: (img: unknown) => Promise<unknown>; model: (inputs: unknown) => Promise<{ image_embeds: { data: Float32Array } }>; RawImage: { fromBlob(b: Blob): Promise<unknown> } };
let modelPromise: Promise<Vision> | null = null;

export function loadModel(onProgress?: (fraction: number) => void): Promise<Vision> {
  modelPromise ??= (async () => {
    const T = await import('@huggingface/transformers');
    T.env.allowRemoteModels = false;
    T.env.allowLocalModels = true;
    T.env.localModelPath = base() + 'models/';
    // Den Offline-Cache übernimmt der Service Worker; kein zweiter Cache daneben.
    T.env.useBrowserCache = false;
    (T.env as { useWasmCache?: boolean }).useWasmCache = false;
    const wasm = T.env.backends.onnx.wasm!;
    wasm.wasmPaths = { mjs: base() + 'ort/ort-wasm-simd-threaded.mjs', wasm: base() + 'ort/ort-wasm-simd-threaded.wasm' };
    wasm.numThreads = 1;
    const processor = await T.AutoProcessor.from_pretrained(MODEL);
    const model = await T.CLIPVisionModelWithProjection.from_pretrained(MODEL, {
      dtype: 'fp32', device: 'wasm',
      progress_callback: (p: { status: string; progress?: number; file?: string }) => {
        if (p.status === 'progress' && p.file?.endsWith('.onnx') && p.progress != null) onProgress?.(p.progress / 100);
      },
    });
    return { processor, model, RawImage: T.RawImage } as unknown as Vision;
  })();
  modelPromise.catch(() => { modelPromise = null; });
  return modelPromise;
}

export const modelRequested = () => modelPromise !== null;

/** Verkleinert ein Foto (Kamerabilder sind riesig) und richtet es nach EXIF aus. */
export async function shrink(blob: Blob, max = 1024): Promise<Blob> {
  const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Bild konnte nicht gelesen werden'))), 'image/jpeg', 0.85));
}

export async function embed(blob: Blob): Promise<Float32Array> {
  const v = await loadModel();
  const image = await v.RawImage.fromBlob(blob);
  const { image_embeds } = await v.model(await v.processor(image));
  const e = Float32Array.from(image_embeds.data);
  let n = 0;
  for (const x of e) n += x * x;
  n = Math.sqrt(n) || 1;
  for (let i = 0; i < e.length; i++) e[i] /= n;
  return e;
}

function dot(q: Float32Array, m: Int8Array, off: number) {
  let s = 0;
  for (let i = 0; i < q.length; i++) s += q[i] * m[off + i];
  return s / 127;
}

export interface FotoResult {
  likelihood: number[]; // in der Reihenfolge von `rocks`
  best: Record<string, RefImage[]>; // je Gestein die ähnlichsten Referenzbilder
}

/** Ähnlichkeit des Fotos zu jedem Gestein: Referenzbilder plus Textbeschreibung. */
export async function scoreFoto(q: Float32Array, rocks: Rock[]): Promise<FotoResult> {
  const { index, img, txt, start } = await loadIndex();
  const pos = new Map(index.rocks.map((r, i) => [r.id, i]));
  const sImg: number[] = [], sTxt: number[] = [];
  const best: Record<string, RefImage[]> = {};
  for (const rock of rocks) {
    const i = pos.get(rock.id);
    if (i == null) { sImg.push(NaN); sTxt.push(NaN); continue; }
    const refs = index.rocks[i].refs;
    const sims = refs.map((ref, j) => ({ ref, s: dot(q, img, (start[i] + j) * index.dim) })).sort((a, b) => b.s - a.s);
    const top = sims.slice(0, index.topK);
    sImg.push(top.length ? top.reduce((a, x) => a + x.s, 0) / top.length : NaN);
    sTxt.push(dot(q, txt, i * index.dim));
    best[rock.id] = sims.slice(0, 3).map((x) => x.ref);
  }
  return { likelihood: combine(sImg, sTxt, index), best };
}

const z = (xs: number[]) => {
  const ok = xs.filter((x) => !Number.isNaN(x));
  const mean = ok.reduce((a, b) => a + b, 0) / (ok.length || 1);
  const sd = Math.sqrt(ok.reduce((a, b) => a + (b - mean) ** 2, 0) / (ok.length || 1)) || 1;
  return xs.map((x) => (Number.isNaN(x) ? 0 : (x - mean) / sd));
};

export function combine(sImg: number[], sTxt: number[], p: { wImg: number; wTxt: number; beta: number }): number[] {
  const a = z(sImg), b = z(sTxt);
  return fotoLikelihood(a.map((x, i) => p.wImg * x + p.wTxt * b[i]), p.beta);
}
