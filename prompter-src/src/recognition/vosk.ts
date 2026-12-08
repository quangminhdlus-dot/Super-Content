import type {ChunkRecognizer} from './localEngine';

type Result={text:string;seconds:number;processing_ms:number;final?:boolean};
type Message={result:{text?:string;partial?:string}};
type Recognizer={on:(event:string,listener:(message:Message)=>void)=>void;acceptWaveformFloat:(pcm:Float32Array,rate:number)=>void;remove:()=>void};
type Model={on:(event:string,listener:(message:{result?:boolean})=>void)=>void;terminate:()=>void;KaldiRecognizer:new(rate:number,grammar:string)=>Recognizer};
type Library={Model:new(url:string,level:number)=>Model};
let library:Promise<Library>|undefined;
export function scriptVocabulary(script:string){
  const common='tôi bạn mình chúng ta họ người nó việc của là những gì ăn vào mặc kệ ngày mai như thế nào nhưng sẽ nỗ lực hết sức hỗ trợ giúp đỡ tạo làm ra nội dung thiết kế lập trình không phải có thể đang đã được muốn cần và hoặc khi thì ở với cho một các này đó hôm nay bắt đầu thành công trở thành cơ thể chăm sóc thay đổi bước đi quan trọng cơ hội tốt hơn học mới cảm ơn lắng nghe hẹn gặp lại nói ngoài kịch bản xin chào dừng nghỉ';
  return [...new Set((script+' '+common).toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu))].slice(0,2000).concat('[unk]');
}
function getLibrary(){
  return library??=new Promise<Library>((resolve,reject)=>{
    const tag=document.createElement('script');tag.src=import.meta.env.BASE_URL+'vendor/vosk-0.0.8/vosk.js';
    tag.onload=()=>resolve((window as unknown as {Vosk:Library}).Vosk);
    tag.onerror=()=>{library=undefined;tag.remove();reject(Error('Vosk runtime unavailable'));};document.head.append(tag);
  });
}
/** Stateful streaming; each PCM frame is consumed exactly once, including silence. */
export class BrowserVosk implements ChunkRecognizer {
  readonly name='Vosk Việt · từ vựng kịch bản';readonly streaming=true;
  private model?:Model;private recognizer?:Recognizer;private settle?:{resolve:(result:Result)=>void;reject:(error:Error)=>void;at:number;seconds:number};
  private lastText='';
  constructor(private script:string){}
  async load(signal:AbortSignal,progress:(value:number)=>void){
    const config=await (await fetch(import.meta.env.BASE_URL+'vosk-model.json',{signal})).json();
    const api=await getLibrary();if(signal.aborted)throw Error('Stopped');
    // The service worker serves this verified cache to Vosk's worker as well.
    if(navigator.serviceWorker?.controller){
      const cache=await caches.open(config.cache).catch(()=>undefined);
      if(!await cache?.match(config.url)){
        const response=await fetch(config.url,{signal});if(!response.ok)throw Error('Model HTTP '+response.status);
        const bytes=new Uint8Array(config.bytes),reader=response.body!.getReader();let offset=0,last=-1;
        for(;;){const {done,value}=await reader.read();if(done)break;if(offset+value.length>bytes.length){await reader.cancel();throw Error('Model size');}bytes.set(value,offset);offset+=value.length;const percent=Math.floor(offset/bytes.length*100);if(percent!==last){last=percent;progress(percent);}}
        if(offset!==bytes.length)throw Error('Incomplete model');
        const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
        if(digest!==config.sha256)throw Error('Model checksum');
        if(cache)await cache.put(config.url,new Response(bytes)).catch(()=>{});
      }else progress(100);
    }
    if(signal.aborted)throw Error('Stopped');
    const model=new api.Model(config.url,-2);this.model=model;
    await new Promise<void>((resolve,reject)=>{
      const abort=()=>{model.terminate();reject(Error('Stopped'));};signal.addEventListener('abort',abort,{once:true});
      model.on('load',message=>{signal.removeEventListener('abort',abort);message.result?resolve():reject(Error('Model initialization'));});
      model.on('error',()=>{signal.removeEventListener('abort',abort);reject(Error('Vosk worker'));});
    });
    if(signal.aborted)throw Error('Stopped');
    this.recognizer=new model.KaldiRecognizer(16000,JSON.stringify(scriptVocabulary(this.script)));
    const receive=(message:Message,final:boolean)=>{
      const pending=this.settle;this.settle=undefined;if(!pending)return;
      const text=(message.result.text??message.result.partial??'').replace(/\[unk\]/g,' ').trim();
      const changed=text!==this.lastText;this.lastText=final?'':text;
      pending.resolve({text:changed||final?text:'',seconds:pending.seconds,processing_ms:performance.now()-pending.at,final});
    };
    this.recognizer.on('result',message=>receive(message,true));this.recognizer.on('partialresult',message=>receive(message,false));
  }
  transcribe(samples:Float32Array,signal:AbortSignal){
    return new Promise<Result>((resolve,reject)=>{
      if(signal.aborted||!this.recognizer){reject(Error('Stopped'));return;}
      const abort=()=>{this.settle=undefined;reject(Error('Stopped'));};signal.addEventListener('abort',abort,{once:true});
      this.settle={resolve:result=>{signal.removeEventListener('abort',abort);resolve(result);},reject,at:performance.now(),seconds:samples.length/16000};
      this.recognizer.acceptWaveformFloat(samples,16000);
    });
  }
  close(){this.settle?.reject(Error('Stopped'));this.settle=undefined;this.model?.terminate();this.model=undefined;this.recognizer=undefined;}
}
