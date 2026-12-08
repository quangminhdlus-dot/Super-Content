import {BrowserWhisper} from './whisper';
export class StreamingSherpa extends BrowserWhisper {
  readonly streaming=true;
  override get name(){return 'Sherpa streaming Việt · Apache-2.0';}
  protected override createWorker(){return new Worker(import.meta.env.BASE_URL+'sherpa-streaming-worker.js');}
}
