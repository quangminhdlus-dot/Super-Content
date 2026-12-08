import {recordingMime} from './capture';
import {DraftStore,type Draft} from './drafts';
import {recordingAudio} from './recordingAudio';
export class VideoSession{
 private recorder:MediaRecorder;private queue=Promise.resolve();private queued=0;private started=0;private reason='';private timer?:ReturnType<typeof setInterval>;private resolve?:()=>void;private stopped:Promise<void>;private stopping=false;private lastChunk=0;
 readonly meta:Draft;
 private audio?: ReturnType<typeof recordingAudio>;
 private constructor(private stream:MediaStream,private store:DraftStore,private changed:(meta:Draft)=>void,private interrupted:(reason:string)=>void,private audioContext?:AudioContext){
  this.meta=store.meta;
  this.audio=audioContext && recordingAudio(audioContext, stream.getAudioTracks()[0], stream.getVideoTracks()[0]);
  try {
    this.recorder=new MediaRecorder(this.audio?.stream ?? stream,{mimeType:this.meta.mime,videoBitsPerSecond:this.meta.videoBitrate,audioBitsPerSecond:this.meta.audioBitrate});
  } catch (error) {
    this.audio?.close();
    throw error;
  }
  this.meta.mime=this.recorder.mimeType;this.meta.videoBitrate=this.recorder.videoBitsPerSecond;this.meta.audioBitrate=this.recorder.audioBitsPerSecond;
  this.stopped=new Promise(resolve=>this.resolve=resolve);
  this.recorder.ondataavailable=({data})=>{if(!data.size)return;this.lastChunk=performance.now();this.queued+=data.size;if(this.queued>32*1024*1024)this.interrupt('Thiết bị lưu không theo kịp. Đã dừng để bảo vệ các phần video đã ghi.');this.queue=this.queue.then(async()=>{await store.append(data);this.queued-=data.size;this.changed({...this.meta});}).catch(()=>{this.reason='Không ghi được phần video xuống thiết bị (có thể hết bộ nhớ). Bản khôi phục có thể thiếu phần cuối.';this.interrupt(this.reason);});};
  this.recorder.onerror=()=>this.interrupt('Safari báo lỗi mã hóa. Giữ bản nháp và kiểm tra tệp trước khi xóa.');
  this.recorder.onstop=()=>{if(!this.stopping){this.stopping=true;this.reason='Trình duyệt tự kết thúc encoder. Kiểm tra bản ghi trước khi quay lại.';this.interrupted(this.reason);}void this.finalize();};
 }
 static async create(stream:MediaStream,changed:(meta:Draft)=>void,interrupted:(reason:string)=>void,source?:Pick<Draft,"owner"|"contentId"|"title"|"framing">,audioContext?:AudioContext){const mime=recordingMime();if(!mime)throw Error('Không có codec ghi hình phù hợp trong trình duyệt này.');const estimate=await navigator.storage.estimate();if(estimate.quota!==undefined&&estimate.quota-(estimate.usage||0)<128*1024*1024)throw Error('Bộ nhớ trang còn dưới 128 MB. Lưu bản nháp ra Tệp rồi giải phóng dung lượng trước khi quay.');
  const settings=stream.getVideoTracks()[0].getSettings(),audio=stream.getAudioTracks()[0].getSettings();const take=source?.owner&&source.contentId?await DraftStore.nextTake(source.owner,source.contentId,source.title||''):undefined;const meta:Draft={...source,take,id:crypto.randomUUID(),created:new Date().toISOString(),mime,chunks:0,bytes:0,seconds:0,complete:false,settings,audio,videoBitrate:Math.max(settings.width||0,settings.height||0)>=3840?24000000:12000000,audioBitrate:256000};const store=await DraftStore.create(meta);try{return new VideoSession(stream,store,changed,interrupted,audioContext);}catch(error){await store.finish(0,'Chưa khởi động được bộ ghi.').catch(()=>{});throw error;}}
 get recording(){return this.recorder.state==='recording';}
 start(onStarted?:()=>void){if(onStarted)this.recorder.addEventListener('start',onStarted,{once:true});this.started=performance.now();this.lastChunk=this.started;for(const track of this.stream.getTracks()){track.addEventListener('ended',this.onEnded);track.addEventListener('mute',this.onMuted);}this.audioContext?.addEventListener('statechange',this.onAudioState);document.addEventListener('visibilitychange',this.onVisibility);window.addEventListener('pagehide',this.onPageHide);window.addEventListener('orientationchange',this.onOrientation);this.recorder.start(1000);this.timer=setInterval(()=>{if(performance.now()-this.lastChunk>12000)this.interrupt('Không nhận được dữ liệu video trong 12 giây. Đã dừng để kiểm tra bản ghi.');this.meta.seconds=(performance.now()-this.started)/1000;this.changed({...this.meta});void navigator.storage.estimate().then(e=>{if(e.quota!==undefined&&e.quota-(e.usage||0)<64*1024*1024)this.interrupt('Bộ nhớ gần đầy. Đã dừng; lưu video ra Tệp.');}).catch(()=>{});if(this.meta.bytes>2*1024**3)this.interrupt('Đã đạt giới hạn an toàn 2 GB mỗi lượt; lưu video trước khi quay tiếp.');},2000);}
 private onOrientation=()=>this.interrupt('Đã đổi hướng điện thoại. Phiên quay dừng để tránh trộn hướng video; chuẩn bị lại camera.');
 private onAudioState=()=>{if(this.audioContext?.state!=='running')this.interrupt('Âm thanh bị ngắt. Đã dừng quay để giữ bản ghi.');};
 private onEnded=()=>this.interrupt('Camera hoặc micro đã ngắt. Phiên quay đã dừng.');private onMuted=()=>this.interrupt('Safari tạm ngừng camera/micro (khóa màn hình, cuộc gọi hoặc chuyển ứng dụng). Phiên quay đã dừng.');private onVisibility=()=>{if(document.hidden)this.interrupt('Đã rời ứng dụng. Phiên quay dừng; phần cuối có thể bị Safari gián đoạn.');};private onPageHide=()=>this.interrupt('Trang đã rời màn hình; kiểm tra bản nháp khôi phục.');
 private interrupt(reason:string){if(this.stopping)return;this.reason=reason;this.interrupted(reason);void this.stop();}
 async stop(){if(!this.stopping){this.stopping=true;clearInterval(this.timer);if(this.recorder.state!=='inactive')this.recorder.stop();else void this.finalize();}await this.stopped;}
 private async finalize(){clearInterval(this.timer);this.audioContext?.removeEventListener('statechange',this.onAudioState);this.audio?.close();for(const track of this.stream.getTracks()){track.removeEventListener('ended',this.onEnded);track.removeEventListener('mute',this.onMuted);}document.removeEventListener('visibilitychange',this.onVisibility);window.removeEventListener('pagehide',this.onPageHide);window.removeEventListener('orientationchange',this.onOrientation);await this.queue;try{await this.store.finish((performance.now()-this.started)/1000,this.reason||undefined);}catch{this.meta.complete=false;this.meta.reason='Không hoàn tất được metadata. Giữ bản nháp để khôi phục.';}this.changed({...this.meta});this.resolve?.();}
}
