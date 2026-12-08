type Transcript = {text:string;processing_ms:number;seconds:number;final?:boolean};
type WorkerMessage = {type:'ready'|'progress'|'result'|'error';progress?:number} & Partial<Transcript>;

export class BrowserWhisper {
  private worker?: Worker;
  constructor(readonly model: 'tiny'|'base' = 'tiny') {}

  get name():string {return this.model==='base' ? 'Whisper Base' : 'Whisper Tiny';}

  protected createWorker() {
    return new Worker(new URL('./whisper.worker.ts', import.meta.url),{type:'module'});
  }

  load(signal: AbortSignal, progress: (percentage: number) => void) {
    this.worker = this.createWorker();
    return this.run({type:'load',model:this.model}, 'ready', signal, progress);
  }

  async transcribe(samples: Float32Array, signal: AbortSignal): Promise<Transcript> {
    const data = await this.run({type:'transcribe',samples}, 'result', signal);
    return {text:data.text ?? '', processing_ms:data.processing_ms ?? 0, seconds:data.seconds ?? 0,...(typeof data.final==='boolean'?{final:data.final}:{})};
  }

  close() {
    this.worker?.terminate();
    this.worker = undefined;
  }

  private run(
    message: {type:string;samples?:Float32Array;model?:'tiny'|'base'},
    expected: WorkerMessage['type'],
    signal: AbortSignal,
    progress?: (value:number) => void,
  ): Promise<WorkerMessage> {
    const worker = this.worker;
    if (!worker || signal.aborted) return Promise.reject(new Error('Worker stopped'));
    return new Promise((resolve,reject) => {
      function cleanup() {
        worker!.removeEventListener('message', receive);
        worker!.removeEventListener('error', failed);
        signal.removeEventListener('abort', failed);
      }
      function failed() {
        cleanup();
        reject(new Error('Browser Whisper worker failed or stopped'));
      }
      function receive(event: MessageEvent<WorkerMessage>) {
        const data = event.data;
        if (data.type === 'error') failed();
        else if (data.type === expected) {
          cleanup();
          resolve(data);
        } else if (data.type === 'progress' && typeof data.progress === 'number') progress?.(data.progress);
      }
      worker.addEventListener('message', receive);
      worker.addEventListener('error', failed);
      signal.addEventListener('abort', failed, {once:true});
      worker.postMessage(message, message.samples ? [message.samples.buffer as ArrayBuffer] : []);
    });
  }
}
