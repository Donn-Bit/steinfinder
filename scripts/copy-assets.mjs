// Legt das Bildmodell und die WebAssembly-Laufzeit unter public/ ab, damit die App
// beides vom eigenen Server lädt und offline vorhalten kann.
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const MODEL = 'Xenova/mobileclip_s0';
const FILES = ['config.json', 'preprocessor_config.json', 'onnx/vision_model.onnx'];
const UA = 'rock-reference-builder/0.1';

for (const f of FILES) {
  const target = path.join(ROOT, 'public/models', MODEL, f);
  if (await fs.stat(target).then(() => true, () => false)) continue;
  await fs.mkdir(path.dirname(target), { recursive: true });
  const r = await fetch(`https://huggingface.co/${MODEL}/resolve/main/${f}`, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`Download fehlgeschlagen (${r.status}): ${f}`);
  await fs.writeFile(target, Buffer.from(await r.arrayBuffer()));
  console.log('geladen', f);
}

const ortDir = path.join(ROOT, 'public/ort');
await fs.mkdir(ortDir, { recursive: true });
for (const f of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  await fs.copyFile(path.join(ROOT, 'node_modules/onnxruntime-web/dist', f), path.join(ortDir, f));
}
console.log('Modell und Laufzeit liegen unter public/');
