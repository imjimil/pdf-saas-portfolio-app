import { env, InferenceSession } from 'onnxruntime-web/webgpu';
import { loadEngineBytes } from '../../convert/assets';
import { ConvertError } from '../../convert/errors';

type Model = 'ai-cutout' | 'ai-upscale';

const bytesOf = async (id: string, file: string, onBytes: (n: number) => void) => new Uint8Array(await loadEngineBytes(id, file, onBytes));

let runtime: Promise<void> | undefined;
const sessions = new Map<Model, Promise<InferenceSession>>();

/** Points onnxruntime at the wasm file we serve ourselves, once; nothing is ever fetched from another origin. */
function ready(onBytes: (n: number) => void) {
  return (runtime ??= bytesOf('ai-runtime', 'ort.wasm', onBytes).then((wasm) => {
    env.wasm.wasmBinary = wasm;
    env.wasm.numThreads = Math.min(4, navigator.hardwareConcurrency || 1); // ORT drops to 1 where threads aren't allowed
  })).catch((e) => {
    runtime = undefined;
    throw e;
  });
}

/** The model's session, built once per worker: WebGPU where the browser has it, otherwise WebAssembly. */
export function session(model: Model, onBytes: (n: number) => void): Promise<InferenceSession> {
  let s = sessions.get(model);
  if (!s) {
    s = (async () => {
      try {
        await ready(onBytes);
        return await InferenceSession.create(await bytesOf(model, 'model.onnx', onBytes), {
          executionProviders: 'gpu' in navigator ? ['webgpu', 'wasm'] : ['wasm'],
          graphOptimizationLevel: 'all',
        });
      } catch (e) {
        if (e instanceof ConvertError) throw e;
        if (e instanceof RangeError || /memory/i.test(String(e))) throw new ConvertError('out-of-memory');
        throw new ConvertError('engine-load-failed');
      }
    })();
    sessions.set(model, s);
    s.catch(() => sessions.delete(model));
  }
  return s;
}
