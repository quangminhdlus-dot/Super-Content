import {env, pipeline, type AutomaticSpeechRecognitionPipeline} from '@huggingface/transformers';
import runtimeModule from '@ort-runtime/ort-wasm-simd-threaded.jsep.mjs?url';
import runtimeWasm from '@ort-runtime/ort-wasm-simd-threaded.jsep.wasm?url';

env.allowLocalModels = false;
env.useBrowserCache = true;
env.backends.onnx.wasm!.numThreads = 1;
env.backends.onnx.wasm!.wasmPaths = {mjs:runtimeModule, wasm:runtimeWasm};

let recognizer: AutomaticSpeechRecognitionPipeline | undefined;
const load = pipeline as unknown as (task: 'automatic-speech-recognition', model: string, options: object) => Promise<AutomaticSpeechRecognitionPipeline>;

self.onmessage = async ({data}) => {
  try {
    if (data.type === 'load') {
      const model = data.model === 'base' ? 'onnx-community/whisper-base' : 'onnx-community/whisper-tiny';
      recognizer = await load('automatic-speech-recognition', model, {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: (event: {status:string;progress?:number}) => {
          if (event.status === 'progress') self.postMessage({type:'progress', progress:event.progress});
        },
      });
      self.postMessage({type:'ready'});
    } else if (data.type === 'transcribe' && recognizer) {
      const start = performance.now();
      const output = await recognizer(data.samples, {language:'vi',task:'transcribe',return_timestamps:false,max_new_tokens:96});
      const text = Array.isArray(output) ? output[0]?.text : output.text;
      self.postMessage({type:'result',text:text?.trim()||'',processing_ms:Math.round(performance.now()-start),seconds:data.samples.length/16000});
    }
  } catch {
    self.postMessage({type:'error'});
  }
};
