// Copies the AI engine from node_modules into public/, so the site serves everything itself.
import { cpSync, mkdirSync, rmSync } from "node:fs";
const to = new URL("../public/engine/", import.meta.url);
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
for (const f of ["ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) cpSync(new URL(`../node_modules/onnxruntime-web/dist/${f}`, import.meta.url), new URL(f, to));
