import type {ChunkRecognizer} from './localEngine';

export const SHERPA_PREVIEW = import.meta.env.VITE_SHERPA_PREVIEW === '1'
  && typeof location !== 'undefined' && location.hostname === '127.0.0.1';

export class SherpaPreview implements ChunkRecognizer {
  readonly name='Sherpa tiếng Việt 30M · CPU';
  readonly hop=6400;
  readonly window=48000;
  readonly silence=6400;

  async load(signal:AbortSignal) {
    const response=await fetch('/fast-asr/health',{signal,cache:'no-store'});
    if (!response.ok || (await response.json()).engine!=='sherpa-vi-30m') throw new Error('Sherpa chưa chạy');
  }

  async transcribe(samples:Float32Array, signal:AbortSignal) {
    const response=await fetch('/fast-asr/transcribe',{
      method:'POST',headers:{'Content-Type':'application/octet-stream'},body:samples.buffer as ArrayBuffer,signal,
    });
    if (response.status===429) return {text:'',processing_ms:NaN,seconds:0,busy:true};
    if (!response.ok) throw new Error('Sherpa HTTP '+response.status);
    return response.json();
  }

  close() {}
}
