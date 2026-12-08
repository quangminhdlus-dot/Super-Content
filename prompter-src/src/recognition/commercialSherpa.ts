import {BrowserWhisper} from './whisper';
export class CommercialSherpa extends BrowserWhisper {
  readonly hop=6400;readonly window=48000;readonly silence=6400;
  override get name(){return 'Sherpa Việt INT8 · Apache-2.0';}
  protected override createWorker(){return new Worker(import.meta.env.BASE_URL+'sherpa-commercial-worker.js');}
}
