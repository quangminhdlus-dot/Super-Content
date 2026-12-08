import {microphoneError,type SpeechCallbacks,type SpeechEngine,type SpeechPhase} from './browser';
import type {RecognitionTiming} from './latency';
import {microphoneConstraints,type AudioProfile} from './audioQuality';
export interface ChunkRecognizer {
 readonly name:string;
 readonly streaming?:boolean;
 readonly hop?:number;
 readonly window?:number;
 readonly silence?:number;
 load(signal:AbortSignal,progress:(value:number)=>void):Promise<unknown>;
 transcribe(samples:Float32Array,signal:AbortSignal):Promise<{text:string;seconds:number;processing_ms:number;busy?:boolean;final?:boolean}>;
 close():void;
}
import {API_ORIGIN,API_VERSION,APP_VERSION,fetchHealth} from './api';
class SpeechFailure extends Error {constructor(readonly code:string,message:string){super(message)}}
function wait(ms:number,signal:AbortSignal){return new Promise<void>((resolve,reject)=>{if(signal.aborted){reject(new DOMException('Stopped','AbortError'));return}const end=()=>{clearTimeout(timer);reject(new DOMException('Stopped','AbortError'))};const timer=setTimeout(()=>{signal.removeEventListener('abort',end);resolve()},ms);signal.addEventListener('abort',end,{once:true})})}
export class LocalSpeech implements SpeechEngine {
 private wanted=false;private session=0;private startup:AbortController|null=null;private request:AbortController|null=null;
 private stream:MediaStream|null=null;private context:AudioContext|null=null;private capture:AudioWorkletNode|null=null;private nodes:AudioNode[]=[];
 private busy=false;private pending:Payload|null=null;private chunks:Float32Array[]=[];private length=0;private silence=0;private active=false;private lastSent=0;private utterance=0;private preRoll:Float32Array[]=[];
 private speechAt=0;private audioAt=0;
 private frames=0;private sent=0;private results=0;private lastFrame=0;private lastSignalLog=0;private peakRms=0;private noiseFloor=.0003;private timer:ReturnType<typeof setInterval>|undefined;private stage='backend-connect';
 constructor(private cb:SpeechCallbacks,private deviceId='',private browserWhisper?:ChunkRecognizer,private audioProfile:AudioProfile='speech',private initialNoise=.0003,private shared?:{stream:MediaStream;context?:AudioContext}){}
 private status(phase:SpeechPhase,message:string){this.cb.phase?.(phase);this.cb.status(message)}
 private log(event:string,code?:string,metrics?:Record<string,string|number|boolean|null>){this.cb.diagnostic?.({time:new Date().toISOString(),event,code,metrics})}
 async start(){
  if(this.wanted)return;this.frames=0;this.sent=0;this.results=0;this.peakRms=0;this.noiseFloor=Math.max(.00005,this.initialNoise);this.wanted=true;const session=++this.session;const abort=new AbortController();this.startup=abort;
  this.log('session-start',undefined,{app_version:APP_VERSION,...(this.browserWhisper?{}:{api_origin:API_ORIGIN})});
  try{
   let model=this.browserWhisper?.name ?? 'faster-whisper';
   if(this.browserWhisper){
    this.stage='browser-model';
    this.status('loading-model','Đang chuẩn bị '+model+'…');
    try{
     await this.browserWhisper.load(AbortSignal.any([abort.signal,AbortSignal.timeout(180000)]),value=>{
      if(this.wanted&&session===this.session)this.status('downloading','Đang tải tệp mô hình · '+Math.round(value)+'%');
     });
    }catch{throw new SpeechFailure('browser-model','Không tải hoặc nạp được '+model+'. Kiểm tra mạng, bộ nhớ và quyền lưu trữ.')}
    this.log('browser-model-ready');
   }else{
    this.status('connecting','Đang kết nối bộ nhận diện tại '+API_ORIGIN+'…');
   const started=Date.now();let health;
   while(this.wanted&&session===this.session){
    this.stage='backend-connect';health=await fetchHealth(abort.signal);if(!this.wanted||session!==this.session)return;
    this.log('backend-health',undefined,{backend_status:health.status,backend_version:health.backend_version||'legacy',api_version:health.api_version||1});
    if(health.api_version!==API_VERSION)throw new SpeechFailure('backend-version',`Backend đang chạy không tương thích. Thoát Super Prompter ở khay Windows rồi mở bản ${APP_VERSION}.`);
    if(health.status==='ready')break;
    if(health.download?.status==='downloading')this.status('downloading',`Đang tải mô hình ${health.download.kind} · ${health.download.progress}% · có thể Tạm dừng chờ.`);
    else if(health.status==='loading')this.status('loading-model','Đang khởi tạo mô hình CPU · giữ nguyên vị trí, vui lòng chờ…');
    else if(health.status==='missing')throw new SpeechFailure('model-missing','Chưa có đủ tệp mô hình. Vào Cài đặt → Tải Base INT8, đợi hoàn tất rồi Bắt đầu.');
    else throw new SpeechFailure(health.error_code||'model-error','Backend không nạp được mô hình. Xem trạng thái mô hình trong Cài đặt và xuất báo cáo chẩn đoán.');
    if(Date.now()-started>120000)throw new SpeechFailure('model-wait-timeout','Mô hình chưa sẵn sàng sau 2 phút. Kiểm tra tiến trình tải/khởi tạo trong Cài đặt.');
    await wait(600,abort.signal);
   }
   model=health?.model||'faster-whisper';
   }
   if(!this.wanted||session!==this.session)return;
   this.stage='microphone-open';this.status('initializing','Đang mở micro được chọn…');
   if(!navigator.mediaDevices?.getUserMedia)throw new SpeechFailure('microphone-api','Trình duyệt không cung cấp quyền micro. Mở bằng Chrome tại địa chỉ localhost của ứng dụng.');
   const stream=this.shared?.stream??await navigator.mediaDevices.getUserMedia({audio:microphoneConstraints(this.deviceId,this.audioProfile)});
   if(!this.wanted||session!==this.session){if(!this.shared)stream.getTracks().forEach(t=>t.stop());return}this.stream=stream;
   const track=stream.getAudioTracks()[0];if(!track)throw new SpeechFailure('microphone-no-track','Không nhận được track âm thanh từ thiết bị. Chọn lại micro.');
   this.cb.diagnostic?.({time:new Date().toISOString(),event:'microphone-active',detail:track.label||'Micro mặc định'});
   if(!this.shared)track.onended=()=>{if(this.wanted)this.fail('audio-capture','Micro đã ngắt kết nối. Chọn lại thiết bị rồi Bắt đầu.')};
   const settings=track.getSettings();this.log('microphone-open',undefined,{track_rate:settings.sampleRate||0,channels:settings.channelCount||0,auto_gain_control:settings.autoGainControl??null,noise_suppression:settings.noiseSuppression??null,echo_cancellation:settings.echoCancellation??null,track_enabled:track.enabled,track_muted:track.muted,track_state:track.readyState});
   this.stage='audio-context';const context=this.shared?.context??new AudioContext({latencyHint:'interactive'});this.context=context;
   this.log('audio-context',undefined,{input_rate:context.sampleRate,output_rate:16000,context_state:context.state});
   this.stage='worklet-load';await context.audioWorklet.addModule(import.meta.env.BASE_URL+'pcm-capture.js?v='+APP_VERSION);if(!this.wanted||session!==this.session)return;
   const capture=new AudioWorkletNode(context,'super-prompter-pcm');this.capture=capture;
   const source=context.createMediaStreamSource(stream),mute=context.createGain();mute.gain.value=0;source.connect(capture);capture.connect(mute);mute.connect(context.destination);this.nodes=[source,mute];
   capture.port.onmessageerror=()=>this.fail('worklet-message','Không đọc được PCM từ AudioWorklet. Đóng ứng dụng và mở lại.');
   capture.port.onmessage=({data})=>{
    if(!this.wanted||session!==this.session)return;
    if(data.type==='input-missing'){this.log('worklet-input-missing',undefined,{input_rate:data.inputRate});return}
    if(data.type!=='pcm'||data.outputRate!==16000||!(data.samples instanceof Float32Array)){this.fail('worklet-protocol','AudioWorklet không đúng phiên bản. Tải lại cửa sổ Chrome rồi Bắt đầu.');return}
    this.frames++;this.lastFrame=Date.now();if(this.frames===1)this.log('pcm-first-frame',undefined,{input_rate:data.inputRate,output_rate:16000,samples:data.samples.length});this.process(data.samples,performance.now()-Math.max(0,context.currentTime-(data.audioTime??context.currentTime))*1000);
   };
   this.stage='audio-resume';await Promise.race([context.resume(),wait(8000,abort.signal).then(()=>{throw new SpeechFailure('audio-resume-timeout','Chrome chưa kích hoạt âm thanh. Bấm Bắt đầu trực tiếp trong cửa sổ ứng dụng và kiểm tra quyền âm thanh.')} )]);
   if(!this.wanted||session!==this.session)return;
   this.stage='listening';this.lastFrame=Date.now();this.timer=setInterval(()=>{if(!this.wanted)return;if(Date.now()-this.lastFrame>6000){this.fail('worklet-no-frames','Micro đã mở nhưng AudioWorklet không gửi PCM. Kiểm tra quyền âm thanh và xuất báo cáo chẩn đoán.');return}this.log('audio-pipeline',undefined,{frames:this.frames,requests:this.sent,results:this.results,rms:this.peakRms,threshold:this.threshold(),context_state:context.state});if(!this.active&&!this.busy&&this.results===0)this.status('listening',`Đang nghe · PCM đã nhận ${this.frames} khối${this.peakRms<.0015?' · tín hiệu nhỏ, hãy nói gần micro hơn':''}`);this.peakRms=0},2000);
   this.status('listening',`Đang nghe cục bộ · ${model} · CPU · PCM 16 kHz`);this.log('worklet-ready',undefined,{input_rate:context.sampleRate,output_rate:16000,context_state:context.state});
  }catch(e){if(!this.wanted||session!==this.session)return;const code=e instanceof SpeechFailure?e.code:this.stage==='backend-connect'?'backend-unreachable':e instanceof Error?e.name:'local-start-failed';const text=e instanceof SpeechFailure?e.message:this.stage==='backend-connect'?`Không kết nối được backend tại ${API_ORIGIN}. Mở lại lối tắt Super Prompter; kiểm tra đang chạy đúng phiên bản.`:this.stage==='worklet-load'?'Không nạp được AudioWorklet. Tải lại cửa sổ ứng dụng; xem báo cáo để kiểm tra tài nguyên đóng gói.':microphoneError(e);this.fail(code,text)}
 }
 private threshold(){return Math.max(this.browserWhisper ? .0006 : .0015,Math.min(.012,this.noiseFloor*(this.browserWhisper?2.8:2.5)))}
 private process(block:Float32Array,audioAt:number){
  const rms=Math.sqrt(block.reduce((s,v)=>s+v*v,0)/block.length);this.peakRms=Math.max(this.peakRms,rms);const voiced=rms>this.threshold();
  if(voiced)this.audioAt=audioAt;
  this.cb.voiceActivity?.(voiced);
  if(this.browserWhisper?.streaming){
   const first=voiced&&!this.active;
   if(first){this.active=true;this.status('recognizing','Đang theo dõi lời nói trực tiếp');this.speechAt=Math.max(0,audioAt-block.length/16);this.utterance++;this.log('speech-detected',undefined,{rms,threshold:this.threshold(),capture_ms:performance.now()-this.speechAt});}
   this.silence=voiced?0:this.silence+block.length;
   if(!voiced&&!this.active)this.noiseFloor=.98*this.noiseFloor+.02*rms;
   if(this.silence>=12800&&this.active){this.active=false;this.status('listening','Chờ lời nói tiếp theo · giữ nguyên vị trí');}
   this.enqueue({samples:block,final:false,utterance:this.utterance,speechAt:this.speechAt,audioAt:this.audioAt,queuedAt:performance.now(),first});
   return;
  }
  if(!this.active){if(!voiced)this.noiseFloor=.98*this.noiseFloor+.02*rms;this.preRoll.push(block);if(this.preRoll.length>3)this.preRoll.shift();if(!voiced)return;this.active=true;this.speechAt=Math.max(0,audioAt-block.length/16);this.utterance++;this.chunks=[...this.preRoll];this.length=this.chunks.reduce((n,b)=>n+b.length,0);this.preRoll=[];this.lastSent=0;this.log('speech-detected',undefined,{rms,threshold:this.threshold(),capture_ms:performance.now()-this.speechAt});this.status('recognizing','Đã nhận tín hiệu lời nói · đang gom PCM để nhận diện')}
  else{this.chunks.push(block);this.length+=block.length}
  this.silence=voiced?0:this.silence+block.length;
  const rolling=this.browserWhisper?.window;
  const hop=this.browserWhisper?.hop??32000;
  const final=this.silence>=(this.browserWhisper?.silence??12800)||(!rolling&&this.length>=160000);
  if(final||this.length-this.lastSent>=hop){
   const size=Math.min(this.length,rolling??this.length);
   const samples=new Float32Array(size);
   let skip=this.length-size,offset=0;
   for(const chunk of this.chunks){
    if(skip>=chunk.length){skip-=chunk.length;continue}
    const tail=chunk.subarray(skip);
    skip=0;
    samples.set(tail,offset);
    offset+=tail.length;
   }
   this.enqueue({samples,final,utterance:this.utterance,speechAt:this.speechAt,audioAt:this.audioAt,queuedAt:performance.now(),first:this.lastSent===0});
   this.lastSent=this.length;
  }
  if(rolling&&this.chunks.length>1&&this.length-this.chunks[0].length>=rolling){
   const removed=this.chunks.shift()!.length;
   this.length-=removed;
   this.lastSent-=removed;
  }
  if(final){
   this.log('speech-end',undefined,{...(this.silence?{silence_ms:performance.now()-this.audioAt}:{})});
   this.chunks=[];this.length=0;this.silence=0;this.active=false;
   if(!this.busy)this.status('listening','Chờ lời nói tiếp theo · giữ nguyên vị trí');
  }
 }
 private enqueue(payload:Payload){
  if(this.busy){
   // A streaming decoder must not consume discontinuous PCM silently.
   if(this.browserWhisper?.streaming&&this.pending){
    const previous=this.pending;
    if(previous.samples.length+payload.samples.length>6400){this.fail('asr-overrun','Thiết bị không xử lý kịp âm thanh trực tiếp. Vị trí được giữ nguyên. Đóng tab khác hoặc dùng tốc độ cố định.');return;}
    const samples=new Float32Array(previous.samples.length+payload.samples.length);samples.set(previous.samples);samples.set(payload.samples,previous.samples.length);
    this.pending={...payload,samples,queuedAt:previous.queuedAt,first:previous.first||payload.first,speechAt:previous.first?previous.speechAt:payload.speechAt};
    this.log('transcribe-queued',undefined,{pending_requests:1,pcm_bytes:samples.byteLength});return;
   }
   if(!this.pending?.final||payload.final||payload.utterance===this.pending.utterance)this.pending=payload;
   this.log('transcribe-queued',undefined,{pending_requests:Number(!!this.pending)});
   return;
  }
  void this.send(payload);
 }
 private async send(payload:Payload){
  if(!this.wanted)return;this.busy=true;const session=this.session,controller=new AbortController();this.request=controller;
  const timer=setTimeout(()=>controller.abort(),45000),started=performance.now();this.sent++;if(!this.browserWhisper?.streaming)this.status('processing','Đang xử lý lời nói bằng CPU…');this.log('transcribe-request',undefined,{request_id:this.sent,seconds:payload.samples.length/16000,pcm_bytes:payload.samples.byteLength,final:payload.final,buffer_ms:payload.samples.length/16,...(payload.first?{first_buffer_ms:payload.queuedAt-payload.speechAt}:{}),queue_ms:started-payload.queuedAt,pending_requests:Number(!!this.pending)});
  try{
   if(this.browserWhisper){
    const result=await this.browserWhisper.transcribe(payload.samples,controller.signal);
    if(this.wanted&&session===this.session){
     if(result.busy)this.log('transcribe-busy','HTTP-429',{pending_requests:Number(!!this.pending)});
     else this.accept(result,payload,started);
    }
    return;
   }
   let response:Response|undefined;
   for(let retry=0;retry<6;retry++){
    response=await fetch(API_ORIGIN+'/transcribe',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:payload.samples.buffer as ArrayBuffer,signal:controller.signal});
    if(response.status!==429&&response.status!==503)break;
    if(retry===5)break;await response.arrayBuffer();this.log('transcribe-retry',`HTTP-${response.status}`,{retry:retry+1});this.status('retrying','Bộ xử lý đang bận/khởi tạo · giữ nguyên vị trí và chờ thử lại…');await wait(Math.min(700*2**retry,4000),controller.signal);
   }
   if(!response!.ok){const code=`transcribe-http-${response!.status}`;this.log('transcribe-error',code,{http_status:response!.status});throw new SpeechFailure(code,`Backend trả HTTP ${response!.status}. Kiểm tra trạng thái mô hình và xuất báo cáo chẩn đoán.`)}
   const result=await response!.json();if(!this.wanted||session!==this.session)return;
   this.accept(result,payload,started,response!.status);
  }catch(e){if(this.wanted&&session===this.session)this.fail(e instanceof SpeechFailure?e.code:controller.signal.aborted?'transcribe-timeout':this.browserWhisper?'browser-whisper':'transcribe-network',e instanceof SpeechFailure?e.message:'Không xử lý được lời nói. Hãy kiểm tra bộ nhận diện rồi Bắt đầu lại; vị trí được giữ nguyên.')}
  finally{clearTimeout(timer);if(session===this.session){this.busy=false;this.request=null;const next=this.pending;this.pending=null;if(next&&this.wanted)void this.send(next)}}
 }
 private accept(result:{text:string;processing_ms:number;seconds:number;final?:boolean},payload:Payload,started:number,httpStatus?:number){
  this.results++;
  this.log('transcribe-response',undefined,{
   processing_ms:Number(result.processing_ms)||0,round_trip_ms:Math.round(performance.now()-started),
   seconds:Number(result.seconds)||0,result_chars:typeof result.text==='string'?result.text.length:0,
   ...(httpStatus===undefined?{}:{http_status:httpStatus}),
  });
  if(typeof result.text==='string'&&result.text.trim()){
   this.cb.result(result.text,result.final??payload.final,{speechAt:payload.speechAt,audioAt:payload.audioAt});
   this.status('recognized','Đã nhận diện được văn bản · '+result.processing_ms+' ms CPU'+(result.processing_ms>result.seconds*1000?' · xử lý chậm hơn âm thanh':''));
  }else if(!this.browserWhisper?.streaming)this.status('listening','Chưa nhận ra lời nói · giữ nguyên vị trí');
 }
 private release(){this.wanted=false;this.session++;this.startup?.abort();this.browserWhisper?.close();this.startup=null;this.request?.abort();this.request=null;clearInterval(this.timer);this.capture?.disconnect();this.capture=null;this.nodes.forEach(node=>node.disconnect());this.nodes=[];if(!this.shared)this.stream?.getTracks().forEach(t=>{t.onended=null;t.stop();this.log('microphone-released',undefined,{track_state:t.readyState})});this.stream=null;const context=this.context;this.context=null;if(context&&context!==this.shared?.context&&context.state!=='closed')void context.close().catch(()=>{});this.chunks=[];this.preRoll=[];this.length=0;this.silence=0;this.active=false;this.pending=null;this.busy=false;this.lastSent=0}
 private fail(code:string,message:string){this.log('session-error',code,{stage:this.stage,frames:this.frames,requests:this.sent,results:this.results});this.release();this.status('error',`${message} [${code}]`);this.cb.fatal(code)}
 stop(){this.log('session-stop',undefined,{frames:this.frames,requests:this.sent,results:this.results});this.release();this.status('paused',this.shared?'Đã tạm dừng nhắc chữ · nguồn âm thanh ghi hình vẫn hoạt động':'Đã tạm dừng · micro đã được giải phóng, vị trí được giữ nguyên')}
}
type Payload=Required<RecognitionTiming>&{samples:Float32Array;final:boolean;utterance:number;queuedAt:number;first:boolean};
