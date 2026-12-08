import {BrowserWhisper} from './whisper';

export class BrowserSherpa extends BrowserWhisper {
  readonly hop=6400;
  readonly window=48000;
  readonly silence=6400;
  override get name(){return 'Sherpa Việt 30M · trình duyệt';}
  protected override createWorker(){
    return new Worker(import.meta.env.BASE_URL+'sherpa-browser-worker.js');
  }
}
