import type {SpeechCallbacks,SpeechEngine} from './browser';

export const DEEPGRAM_TRIAL=import.meta.env.VITE_DEEPGRAM_TRIAL==='1'&&typeof location!=='undefined'&&location.hostname==='127.0.0.1';

export class DeepgramTrial implements SpeechEngine {
  private active=false;
  private attempt=0;
  private capture?:AudioWorkletNode;
  private context?:AudioContext;
  private stream?:MediaStream;
  private socket?:WebSocket;
  private retry?:ReturnType<typeof setTimeout>;
  private speechAt?:number;
  private lastVoice=0;

  constructor(private callbacks:SpeechCallbacks,private deviceId:string,private keyterms:string[]) {}

  async start() {
    if(this.active)return;
    if(!DEEPGRAM_TRIAL){this.fail('trial-disabled','Bản web chưa bật chế độ thử trực tuyến.');return;}
    this.active=true;
    this.callbacks.phase?.('connecting');
    this.callbacks.status('Đang kiểm tra phép thử Deepgram…');
    try {
      const state=await (await fetch('/trial/status',{cache:'no-store',signal:AbortSignal.timeout(5000)})).json();
      if(!this.active)return;
      if(!state.enabled){this.fail('trial-disabled','Phép thử Deepgram chưa được phê duyệt và kích hoạt.');return;}
      if(!confirm('Gửi âm thanh của lượt thử tới Deepgram? Phiên giới hạn 3 phút và được tính trong ngân sách thử.')){
        this.fail('trial-cancelled','Đã hủy lượt thử Deepgram.');
        return;
      }
      if(!state.authenticated){
        const code=prompt('Nhập mã truy cập bản thử cục bộ. Không nhập khóa API.');
        if(!code){this.fail('trial-cancelled','Đã hủy đăng nhập bản thử.');return;}
        const result=await fetch('/trial/session',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({code}),signal:AbortSignal.timeout(5000)});
        if(!result.ok){this.fail('trial-auth','Mã truy cập bản thử không hợp lệ.');return;}
      }
      if(!this.active)return;
      const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,
        ...(this.deviceId?{deviceId:{exact:this.deviceId}}:{})}});
      if(!this.active){stream.getTracks().forEach(track=>track.stop());return;}
      this.stream=stream;
      const context=new AudioContext({latencyHint:'interactive'});
      this.context=context;
      await context.audioWorklet.addModule(import.meta.env.BASE_URL+'pcm-capture.js?trial=1');
      if(!this.active)return;
      const capture=new AudioWorkletNode(context,'super-prompter-pcm');
      const source=context.createMediaStreamSource(stream), mute=context.createGain();
      mute.gain.value=0;
      source.connect(capture);capture.connect(mute);mute.connect(context.destination);
      this.capture=capture;
      capture.port.onmessage=({data})=>{
        const socket=this.socket;
        if(this.active&&this.ready&&data.type==='pcm'&&socket?.readyState===WebSocket.OPEN&&socket.bufferedAmount<6400){
          const samples=data.samples as Float32Array, pcm=new Int16Array(samples.length);
          let sum=0;
          for(let index=0;index<samples.length;index++){
            const sample=Math.max(-1,Math.min(1,samples[index]));
            pcm[index]=sample*32767;
            sum+=sample*sample;
          }
          const voiced=Math.sqrt(sum/samples.length)>.002;
          const now=performance.now();
          if(voiced){
            if(now-this.lastVoice>400||this.speechAt===undefined)this.speechAt=now-samples.length/16;
            this.lastVoice=now;
          }
          this.callbacks.voiceActivity?.(voiced);
          socket.send(pcm.buffer);
        }
      };
      await context.resume();
      if(this.active)this.connect();
    } catch {
      if(this.active)this.fail('trial-start','Chưa mở được micro hoặc bộ xử lý thử.');
    }
  }

  private ready=false;
  private connect() {
    if(!this.active)return;
    const address=new URL('/trial/stream',location.href);
    address.protocol='ws:';
    const socket=new WebSocket(address);
    this.socket=socket;
    this.ready=false;
    socket.onopen=()=>{if(this.active)socket.send(JSON.stringify({keyterms:this.keyterms}));};
    socket.onmessage=({data})=>{
      if(!this.active)return;
      const message=JSON.parse(data);
      if(message.type==='ready'){
        this.ready=true;
        this.callbacks.phase?.('listening');
        this.callbacks.status('Đang nghe · Deepgram Nova-3 · lượt thử tối đa 3 phút');
      }else if(message.type==='result'&&typeof message.text==='string'){
        this.callbacks.result(message.text,!!message.final,{speechAt:this.speechAt});
        if(message.endpoint)this.speechAt=undefined;
      }
    };
    socket.onclose=event=>{
      this.ready=false;
      if(!this.active)return;
      if((event.code===4502||event.code===1006)&&this.attempt++===0){
        this.callbacks.phase?.('retrying');
        this.callbacks.status('Mất kết nối Deepgram · thử nối lại một lần.');
        this.retry=setTimeout(()=>this.connect(),650);
        return;
      }
      const text=event.code===4402?'Đã hết hạn mức thử Deepgram.':
        event.code===1000?'Đã kết thúc lượt thử Deepgram.':
        'Không tiếp tục được lượt thử Deepgram. Vị trí đọc được giữ.';
      this.fail('trial-'+event.code,text);
    };
  }

  stop(){
    this.active=false;
    this.ready=false;
    clearTimeout(this.retry);
    this.capture?.disconnect();
    this.stream?.getTracks().forEach(track=>track.stop());
    if(this.context&&this.context.state!=='closed')void this.context.close().catch(()=>{});
    if(this.socket&&this.socket.readyState<=WebSocket.OPEN)this.socket.close();
  }

  private fail(code:string,message:string){
    this.stop();
    this.callbacks.status(message+' ['+code+']');
    this.callbacks.fatal(code);
  }
}
