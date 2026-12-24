// Runs the AI away from the page, so the page never freezes.
import * as ort from "onnxruntime-web/wasm";
import { even } from "./even.ts";
import { read, type Run } from "./read.ts";
type Ask = { base: string; id?: number; px?: Uint8ClampedArray; w: number; h: number };
declare const self: { onmessage: (e: MessageEvent<Ask>) => void; postMessage(m: unknown, give?: Transferable[]): void };

let session: Promise<ort.InferenceSession> | undefined;
async function load(base: string) {
  ort.env.wasm.wasmPaths = `${base}engine/`;
  ort.env.wasm.numThreads = crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  ort.env.logLevel = "error";
  const r = await fetch(`${base}models/read.onnx`);
  if (!r.ok) throw new Error("The AI model could not be loaded");
  return ort.InferenceSession.create(new Uint8Array(await r.arrayBuffer()), { executionProviders: ["wasm"] });
}
self.onmessage = async ({ data }) => {
  try {
    const s = await (session ??= load(data.base));
    if (!data.px) return self.postMessage({ ready: true });
    const run: Run = async (input, w, h) => {
      const o = await s.run({ x: new ort.Tensor("float32", input, [1, 1, h, w]) });
      return { seg: o.seg!.data as Float32Array, heat: o.heat!.data as Float32Array, box: o.box!.data as Float32Array };
    };
    const e = even(data.px, data.w, data.h),
      page = await read(e, run);
    self.postMessage({ id: data.id, page, ink: e.rgba, w: e.w, h: e.h }, [e.rgba.buffer]);
  } catch (err) {
    session = undefined;
    self.postMessage({ id: data.id, problem: String((err as Error)?.message ?? err) });
  }
};
