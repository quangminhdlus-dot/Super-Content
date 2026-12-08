import type {RecognitionTiming} from './latency';
export interface SpeechEngine {start():Promise<void>;stop():void}
export type SpeechPhase='initializing'|'connecting'|'downloading'|'loading-model'|'listening'|'recognizing'|'processing'|'recognized'|'retrying'|'paused'|'error';
export const speechPhaseLabels:Record<SpeechPhase,string>={initializing:'Đang khởi tạo',connecting:'Đang kết nối bộ nhận diện',downloading:'Đang tải mô hình','loading-model':'Đang khởi tạo mô hình',listening:'Đang nghe',recognizing:'Đang nhận diện',processing:'Đang xử lý lời nói',recognized:'Đã nhận diện được văn bản',retrying:'Đang thử lại',paused:'Tạm dừng',error:'Lỗi'};
export type SpeechDiagnostic={time:string;event:string;code?:string;detail?:string;metrics?:Record<string,string|number|boolean|null>};
export type SpeechCallbacks={result:(text:string,final:boolean,timing?:RecognitionTiming)=>void;status:(message:string)=>void;fatal:(code?:string)=>void;phase?:(phase:SpeechPhase)=>void;diagnostic?:(entry:SpeechDiagnostic)=>void;voiceActivity?:(voiced:boolean)=>void};
export type RecognitionEvent={resultIndex:number;results:ArrayLike<{isFinal:boolean;[index:number]:{transcript:string}}>};
export type Recognition={lang:string;continuous:boolean;interimResults:boolean;start:(track?:MediaStreamTrack)=>void;abort:()=>void;onresult:((event:RecognitionEvent)=>void)|null;onerror:((event:{error:string;message?:string})=>void)|null;onend:(()=>void)|null;onstart:(()=>void)|null;onaudiostart:(()=>void)|null;onspeechstart:(()=>void)|null;onspeechend:(()=>void)|null;onaudioend:(()=>void)|null};
type Availability='unavailable'|'downloadable'|'downloading'|'available';
type RecognitionConstructor={new():Recognition & {processLocally?:boolean};
  available?:(options:{langs:string[];processLocally:boolean})=>Promise<Availability>;
  install?:(options:{langs:string[];processLocally:boolean})=>Promise<boolean>};
type SpeechWindow=Window & {SpeechRecognition?:RecognitionConstructor;webkitSpeechRecognition?:RecognitionConstructor};
export function speechSupported(){const w=window as SpeechWindow;return !!(w.SpeechRecognition||w.webkitSpeechRecognition)}
export function selectedMicSupported(){return /(?:Chrome|Chromium)\/(\d+)/.test(navigator.userAgent)&&Number(navigator.userAgent.match(/(?:Chrome|Chromium)\/(\d+)/)?.[1])>=135&&!/Android/.test(navigator.userAgent)}
export function microphoneError(e:unknown){const code=e instanceof Error?e.name:'microphone-error';const messages:Record<string,string>={NotAllowedError:'Quyền micro bị từ chối. Cho phép micro trong Chrome và cài đặt quyền riêng tư Windows.',NotFoundError:'Không tìm thấy micro. Kiểm tra kết nối thiết bị.',NotReadableError:'Không mở được micro. Kiểm tra ứng dụng khác đang chiếm thiết bị.',OverconstrainedError:'Micro đã chọn không còn khả dụng. Chọn lại thiết bị.',SecurityError:'Micro bị chặn bởi chính sách bảo mật.'};return `${messages[code]||String(e)} [${code}]`}
const errors:Record<string,string>={network:'Dịch vụ nhận diện của Chrome không kết nối được; lỗi này không chứng minh micro bị hỏng.','not-allowed':'Quyền nhận diện / micro bị từ chối. Cho phép trong Chrome và Windows.','audio-capture':'Chrome không mở được micro. Kiểm tra thiết bị và quyền sử dụng.','language-not-supported':'Dịch vụ hiện tại không hỗ trợ vi-VN.','service-not-allowed':'Dịch vụ nhận diện Chrome không được phép hoặc không khả dụng.','no-start':'Chrome không phản hồi khi khởi động nhận diện.',aborted:'Phiên nhận diện bị trình duyệt ngắt.'};
const permanent=new Set(['not-allowed','audio-capture','language-not-supported','service-not-allowed']);
export class BrowserSpeech implements SpeechEngine {
  private rec:Recognition|null=null;private wanted=false;private stream:MediaStream|null=null;
  private timer:ReturnType<typeof setTimeout>|undefined;private watchdog:ReturnType<typeof setTimeout>|undefined;
  private retries=0;private session=0;
  constructor(private cb:SpeechCallbacks,private deviceId='',private onDevice=false){}
  private log(event:string,code?:string,detail?:string){this.cb.diagnostic?.({time:new Date().toISOString(),event,code,detail})}
  private status(phase:SpeechPhase,message:string){this.cb.phase?.(phase);this.cb.status(message)}
  async start(){
    if(this.wanted)return;
    this.wanted=true;this.retries=0;const session=++this.session;
    this.status('initializing','Đang khởi tạo nhận diện · vi-VN');this.log('start-request');
    const w=window as SpeechWindow;
    const ctor=w.SpeechRecognition||w.webkitSpeechRecognition;
    if(!ctor){this.fail('unsupported');return}
    if(this.deviceId&&!selectedMicSupported()){this.fail('selected-mic-unsupported');return}
    try{
      if(this.onDevice){
        const options={langs:['vi-VN'],processLocally:true};
        const availability=await ctor.available?.(options);
        if(!this.wanted||session!==this.session)return;
        this.log('local-language-pack',availability??'api-unavailable');
        if(availability==='downloadable'||availability==='downloading'){
          this.status('downloading','Đang tải gói tiếng Việt của Chrome…');
          if(!await ctor.install?.(options)){if(this.wanted&&session===this.session)this.fail('local-language-unavailable');return;}
        }else if(availability!=='available'){this.fail('local-language-unavailable');return;}
        if(!this.wanted||session!==this.session)return;
      }
      const stream=await navigator.mediaDevices.getUserMedia({audio:this.deviceId?{deviceId:{exact:this.deviceId}}:true});
      if(!this.wanted||session!==this.session){stream.getTracks().forEach(t=>t.stop());return}
      this.log('microphone-ready',undefined,stream.getAudioTracks()[0]?.label||'Micro mặc định');
      if(this.deviceId){this.stream=stream;stream.getAudioTracks()[0].onended=()=>{if(this.wanted)this.fail('audio-capture')}}
      else stream.getTracks().forEach(t=>t.stop());
      this.begin(session);
    }catch(e){if(session!==this.session||!this.wanted)return;this.status('error',microphoneError(e));this.log('microphone-error',e instanceof Error?e.name:'unknown');this.finish();this.cb.fatal(e instanceof Error?e.name:'microphone-error')}
  }
  private begin(session:number){
    if(!this.wanted||session!==this.session)return;
    const w=window as SpeechWindow,Ctor=w.SpeechRecognition||w.webkitSpeechRecognition;
    if(!Ctor){this.fail('unsupported');return}
    const rec=new Ctor();this.rec=rec;let error:string|undefined,started=Date.now(),hadResult=false,ended=false;
    const valid=()=>this.wanted&&this.session===session&&this.rec===rec&&!ended;
    rec.lang='vi-VN';rec.continuous=true;rec.interimResults=true;
    if(this.onDevice)rec.processLocally=true;
    let speechAt:number|undefined;
    const end=()=>{
      if(!valid())return;ended=true;this.log('onend',error);clearTimeout(this.watchdog);this.detach(rec);this.rec=null;
      if(!this.wanted)return;
      if(hadResult&&Date.now()-started>=15000)this.retries=0;
      const silent=error==='no-speech'&&Date.now()-started>=1000;
      const normal=!error&&(hadResult||Date.now()-started>=5000);
      if(!silent&&!normal&&this.retries>=4){this.fail(error||'unexpected-end');return}
      const delay=silent||normal?600:Math.min(800*2**this.retries++,6400);
      const explanation=error?`${errors[error]||'Nhận diện bị ngắt.'} [${error}]`:'Chrome đã kết thúc lượt nghe. Vị trí đọc được giữ nguyên.';
      this.status('retrying',`${explanation} Thử lại sau ${(delay/1000).toFixed(1)} giây${silent||normal?'':` (${this.retries}/4)`}.`);
      this.log('retry-scheduled',error,String(delay));this.timer=setTimeout(()=>this.begin(session),delay);
    };
    rec.onstart=()=>{if(!valid())return;clearTimeout(this.watchdog);started=Date.now();this.log('onstart');this.status('listening','Đang nghe · Tiếng Việt (vi-VN)')};
    rec.onaudiostart=()=>{if(valid()){this.log('onaudiostart');this.status('listening','Micro đang thu · chờ bạn nói')}};
    rec.onspeechstart=()=>{if(valid()){speechAt=performance.now();this.cb.voiceActivity?.(true);this.log('onspeechstart');this.status('recognizing','Đang nhận diện lời nói · vi-VN')}};
    rec.onspeechend=()=>{if(valid()){this.cb.voiceActivity?.(false);this.log('onspeechend');this.status('listening','Bạn đang ngừng nói · chờ kết quả / lời nói tiếp theo')}};
    rec.onaudioend=()=>{if(valid())this.log('onaudioend')};
    rec.onresult=e=>{if(!valid())return;hadResult=true;this.log('onresult');this.status('recognizing','Đang nhận diện · vi-VN');for(let i=e.resultIndex;i<e.results.length;i++){const result=e.results[i];if(!result.isFinal)this.cb.voiceActivity?.(true);if(speechAt===undefined)this.cb.result(result[0].transcript,result.isFinal);else this.cb.result(result[0].transcript,result.isFinal,{speechAt});if(result.isFinal)speechAt=undefined;}};
    rec.onerror=e=>{
      if(!valid())return;error=e.error;this.log('onerror',e.error,e.message);
      if(permanent.has(e.error)){this.fail(e.error);return}
      if(e.error==='no-speech'){this.status('listening','Chưa có tiếng nói [no-speech] · giữ nguyên vị trí');return}
      this.status('retrying',`${errors[e.error]||'Nhận diện bị ngắt.'} [${e.error}] · chờ kết thúc phiên để thử lại.`);
      clearTimeout(this.watchdog);this.watchdog=setTimeout(()=>{if(valid()){try{rec.abort()}finally{end()}}},1500);
    };
    rec.onend=end;
    this.status('initializing',this.retries?`Đang khởi tạo lại Chrome (${this.retries}/4)…`:'Đang khởi tạo dịch vụ Chrome…');
    this.watchdog=setTimeout(()=>{if(valid()){error='no-start';this.log('start-timeout',error);try{rec.abort()}finally{end()}}},12000);
    try{if(this.stream)rec.start(this.stream.getAudioTracks()[0]);else rec.start()}catch(e){error=e instanceof Error?e.name:'start-failed';this.log('start-exception',error);end()}
  }
  private detach(rec:Recognition){rec.onstart=null;rec.onaudiostart=null;rec.onspeechstart=null;rec.onspeechend=null;rec.onaudioend=null;rec.onresult=null;rec.onerror=null;rec.onend=null}
  private finish(){this.wanted=false;this.session++;clearTimeout(this.timer);clearTimeout(this.watchdog);if(this.rec){this.detach(this.rec);try{this.rec.abort()}catch{}this.rec=null}this.stream?.getTracks().forEach(t=>{t.onended=null;t.stop()});this.stream=null}
  private fail(code:string){this.log('fatal',code);this.finish();const text=code==='local-language-unavailable'?'Chrome chưa có gói nhận diện tiếng Việt trên thiết bị. Chọn bộ nhận diện khác.':code==='unsupported'?'Chrome này không cung cấp SpeechRecognition. Chọn bộ nhận diện khác.':code==='selected-mic-unsupported'?'Chọn micro riêng cần Chrome desktop 135+. Chọn micro mặc định hoặc dùng bộ nhận diện khác.':`${errors[code]||'Chrome kết thúc phiên liên tục, không thể tiếp tục.'} Đã dừng tự thử lại. Chọn bộ nhận diện khác nếu cần.`;this.status('error',`${text} [${code}]`);this.cb.fatal(code)}
  stop(){this.finish();this.log('user-stop');this.status('paused','Đã tạm dừng · micro đã được giải phóng')}
}
