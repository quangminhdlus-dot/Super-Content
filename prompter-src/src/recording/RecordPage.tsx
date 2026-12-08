import {useEffect,useRef,useState} from 'react';
import App from '../App';
import type {RecordingBridge} from './bridge';
import {openCapture,closeCapture,type Capture,type Framing,type Facing} from './capture';
import {DraftStore,type Draft} from './drafts';
import {VideoSession} from './recorder';
import {downloadVideo,inspectVideo,shareVideo,type Inspection} from './export';
import './record.css';
const mb=(bytes:number)=>(bytes/1024**2).toFixed(1)+' MB';
type Review={file:File;url:string;meta:Draft;inspection?:Inspection};
export default function RecordPage(){
 const bridge=useRef<RecordingBridge>({}),capture=useRef<Capture|undefined>(undefined),session=useRef<VideoSession|undefined>(undefined);
 const recordBar=useRef<HTMLElement>(null),preview=useRef<HTMLVideoElement>(null),reviewVideo=useRef<HTMLVideoElement>(null),reviewPanel=useRef<HTMLElement>(null);
 const busyRef=useRef(false),mounted=useRef(true),reviewSequence=useRef(0),exportCleanup=useRef<(()=>void)|undefined>(undefined);
 const [barHeight,setBarHeight]=useState(64);
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[recording,setRecording]=useState(false);
 const [framing,setFraming]=useState<Framing>('portrait'),[facing,setFacing]=useState<Facing>('user'),[mic,setMic]=useState('');
 const [area,setArea]=useState<'capture'|'scripts'|'drafts'>('capture'),[devices,setDevices]=useState<MediaDeviceInfo[]>([]);
 const [quality,setQuality]=useState('Camera trước · ưu tiên 4K/30 nếu thiết bị cấp được'),[ratio,setRatio]=useState<number>();
 const [message,setMessage]=useState('Chọn kịch bản, kiểm tra camera rồi bắt đầu. Giữ Safari ở màn hình trước khi quay.');
 const [drafts,setDrafts]=useState<Draft[]>([]),[current,setCurrent]=useState<Draft>(),[level,setLevel]=useState(0),[tracking,setTracking]=useState('Nhắc chữ thông minh'),[scriptTitle,setScriptTitle]=useState('Đang tải…');
 const [output,setOutput]=useState<Review>(),[playing,setPlaying]=useState(false),[saveQuestion,setSaveQuestion]=useState<string>(),[saving,setSaving]=useState(false),[persist,setPersist]=useState('');
 const loadDrafts=()=>DraftStore.list().then(items=>{if(mounted.current)setDrafts(items)}).catch(e=>{if(mounted.current)setMessage(String(e.message||e))});
 async function refreshStorage(){try{const e=await navigator.storage.estimate();if(mounted.current)setPersist(e.quota?'Bộ nhớ trang còn '+mb(e.quota-(e.usage||0)): 'Không xác định được dung lượng còn lại.');}catch{}}
 useEffect(()=>{const bar=recordBar.current;if(!bar)return;const observer=new ResizeObserver(()=>setBarHeight(bar.getBoundingClientRect().height));observer.observe(bar);return()=>observer.disconnect();},[]);
 useEffect(()=>{mounted.current=true;void loadDrafts();void refreshStorage();return()=>{mounted.current=false;bridge.current.stop?.();void session.current?.stop();closeCapture(capture.current);exportCleanup.current?.();};},[]);
 useEffect(()=>{const timer=setInterval(()=>{setTracking(bridge.current.status||'Nhắc chữ thông minh');setScriptTitle(bridge.current.title||'Đang tải…');},500);return()=>clearInterval(timer);},[]);
 useEffect(()=>{const guard=(e:BeforeUnloadEvent)=>{if(recording||busy||drafts.length){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',guard);return()=>window.removeEventListener('beforeunload',guard);},[recording,busy,drafts.length]);
 useEffect(()=>()=>{if(output)URL.revokeObjectURL(output.url);},[output?.url]);
 useEffect(()=>{if(!output)return;const overflow=document.body.style.overflow;document.body.style.overflow='hidden';reviewPanel.current?.focus();return()=>{document.body.style.overflow=overflow;};},[output?.url]);
 useEffect(()=>{if(!ready||recording||!capture.current)return;let frame=0;const context=capture.current.context,source=context.createMediaStreamSource(capture.current.stream),analyser=context.createAnalyser();analyser.fftSize=1024;source.connect(analyser);const data=new Float32Array(analyser.fftSize);let last=0;
  function tick(now:number){if(now-last>150){analyser.getFloatTimeDomainData(data);setLevel(Math.min(100,Math.round(Math.sqrt(data.reduce((n,v)=>n+v*v,0)/data.length)*500)));last=now;}frame=requestAnimationFrame(tick);}frame=requestAnimationFrame(tick);return()=>{cancelAnimationFrame(frame);source.disconnect();analyser.disconnect();};
 },[ready,recording]);
 function release(){if(preview.current){preview.current.pause();preview.current.srcObject=null;}bridge.current.stop?.();bridge.current.stream=undefined;bridge.current.context=undefined;closeCapture(capture.current);capture.current=undefined;setReady(false);setLevel(0);}
 async function prepare(nextFraming=framing,nextFacing=facing){
  if(busyRef.current||session.current)return;busyRef.current=true;setBusy(true);setMessage('Đang mở '+(nextFacing==='user'?'camera trước':'camera sau')+' và micro…');release();
  try{const value=await openCapture(nextFraming,mic,nextFacing);if(!mounted.current){closeCapture(value);return;}capture.current=value;bridge.current.stream=value.stream;bridge.current.context=value.context;setReady(true);
   setDevices((await navigator.mediaDevices.enumerateDevices()).filter(item=>item.kind==='audioinput'));const settings=value.settings;
   setRatio(settings.width&&settings.height?settings.width/settings.height:undefined);
   setQuality(`${nextFacing==='user'?'Camera trước':'Camera sau'} · ${settings.width||'?'} × ${settings.height||'?'} · ${settings.frameRate?.toFixed(1)||'?'} fps (camera cấp) · ${value.stream.getAudioTracks()[0].label||'Micro'}`);
   setMessage(value.notice||'Kiểm tra góc quay và âm lượng. Lưới căn chỉnh chỉ có trong phần xem trước.');if(preview.current){preview.current.srcObject=value.stream;await preview.current.play();}await refreshStorage();
  }catch(e){release();setMessage(String((e as Error).message||e));}finally{busyRef.current=false;setBusy(false);}
 }
 function switchCamera(){if(busy||recording)return;const next=facing==='user'?'environment':'user';setFacing(next);if(ready)void prepare(framing,next);else{setRatio(undefined);setQuality(next==='user'?'Camera trước':'Camera sau');}}
 function changeFraming(next:Framing){if(busy||recording)return;setFraming(next);setRatio(undefined);if(ready)void prepare(next,facing);}
 async function start(){
  if(busyRef.current||!capture.current)return;busyRef.current=true;setBusy(true);setArea('capture');
  try{setMessage('Đang chuẩn bị nhắc chữ; chưa bắt đầu quay.');await capture.current.context.resume();const ok=await bridge.current.start?.();if(!ok)throw Error('Chưa khởi động được nhắc chữ. Chọn kịch bản, kiểm tra thông báo rồi thử lại.');
   const active=capture.current;if(!active||active.stream.getTracks().some(track=>track.readyState!=='live'||track.muted))throw Error('Camera/micro đã gián đoạn. Chuẩn bị lại trước khi quay.');
   const value=await VideoSession.create(active.stream,meta=>{if(mounted.current)setCurrent(meta);},reason=>{setMessage(reason);void stopRecording(reason);});session.current=value;value.start();setRecording(true);setCurrent({...value.meta});setMessage('Đang quay · Không khóa máy hoặc chuyển ứng dụng. Hình quay không có chữ.');void navigator.storage.persist?.();void loadDrafts();window.scrollTo(0,0);
  }catch(e){bridge.current.stop?.();setMessage(String((e as Error).message||e));}finally{busyRef.current=false;setBusy(false);}
 }
 async function stopRecording(reason?:string){const value=session.current;if(!value||busyRef.current)return;busyRef.current=true;setBusy(true);
  try{await value.stop();session.current=undefined;setRecording(false);release();await loadDrafts();setCurrent({...value.meta});setMessage(reason||value.meta.reason||'Đã dừng. Xem lại video rồi lưu vào iPhone.');if(value.meta.bytes>0)await show({...value.meta});else setArea('drafts');
  }catch(e){setMessage('Chưa hoàn tất bản ghi: '+String(e));}finally{busyRef.current=false;setBusy(false);}
 }
 async function show(meta:Draft){const sequence=++reviewSequence.current;setBusy(true);setSaveQuestion(undefined);setPlaying(false);
  try{const file=await DraftStore.file(meta);if(!file.size)throw Error('Chưa có dữ liệu video. Giữ bản nháp nếu phiên quay bị gián đoạn.');const value={file,url:URL.createObjectURL(file),meta};if(sequence!==reviewSequence.current||!mounted.current){URL.revokeObjectURL(value.url);return;}setOutput(value);
   try{const inspection=await inspectVideo(file);if(sequence===reviewSequence.current&&mounted.current)setOutput({...value,inspection});}catch(e){if(sequence===reviewSequence.current)setMessage(String((e as Error).message));}
  }catch(e){setMessage(String((e as Error).message||e));}finally{if(sequence===reviewSequence.current)setBusy(false);}
 }
 function closeReview(){reviewSequence.current++;reviewVideo.current?.pause();reviewVideo.current?.removeAttribute('src');reviewVideo.current?.load();setOutput(undefined);setSaveQuestion(undefined);setPlaying(false);exportCleanup.current?.();exportCleanup.current=undefined;}
 async function removeDraft(id:string){setBusy(true);try{await DraftStore.remove(id);if(output?.meta.id===id)closeReview();if(current?.id===id)setCurrent(undefined);await loadDrafts();await refreshStorage();setArea('drafts');setMessage('Đã xóa đúng bản nháp trên thiết bị.');}catch(e){setMessage('Chưa xóa được bản nháp: '+String((e as Error).message||e));}finally{setBusy(false);}}
 async function discard(meta:Draft){if(!confirm('Xóa bản nháp này khỏi thiết bị? Chỉ xóa khi bạn không cần hoặc đã lưu video.'))return;await removeDraft(meta.id);}
 async function savePhone(downloadOnly=false){const value=output;if(!value||saving||busy)return;setSaving(true);setSaveQuestion(undefined);
  try{if(!downloadOnly&&navigator.canShare?.({files:[value.file]})&&typeof navigator.share==='function')await shareVideo(value.file);else{exportCleanup.current?.();exportCleanup.current=downloadVideo(value.file);}
   setSaveQuestion(value.meta.id);setMessage('Ứng dụng không tự xác nhận video đã vào Ảnh hoặc Tệp.');
  }catch(e){setMessage((e as Error).name==='AbortError'?'Đã hủy lưu/chia sẻ. Bản nháp vẫn còn.':'Chưa lưu được video. Bản nháp vẫn còn. '+String((e as Error).message||e));}finally{setSaving(false);}
 }
 function openScripts(){setArea('scripts');bridge.current.library?.();}
 function newVideo(){closeReview();setArea('capture');bridge.current.read?.();window.scrollTo(0,0);}
 return <div style={{'--record-bar-height':barHeight+'px'} as React.CSSProperties} className={`record-page record-area-${area} ${recording?'is-recording':''}`}>
  <header ref={recordBar} className="record-bar"><a href="/" onClick={e=>{if((recording||busy||drafts.length)&&!confirm('Rời chế độ quay? Video chưa xuất vẫn là bản nháp trên thiết bị.'))e.preventDefault();}}>Super Prompter</a><strong>{recording?'● ĐANG QUAY':'QUAY IPHONE'}</strong>{recording&&<span className="record-tracking-state">{bridge.current.running?'Nhắc chữ thông minh':'Nhắc chữ đã tạm dừng'}</span>}<span aria-live="polite">{recording&&current?`${Math.floor(current.seconds/60)}:${String(Math.floor(current.seconds%60)).padStart(2,'0')} · ${mb(current.bytes)}`:''}</span>{recording?<><button className="record-settings" onClick={()=>bridge.current.settings?.()}>Cỡ chữ / cài đặt</button><button className="record-stop" disabled={busy} onClick={()=>void stopRecording()}>Dừng quay</button></>:<button disabled={!ready||busy||!!output} onClick={()=>void start()}>{busy?'Đang chuẩn bị…':'Bắt đầu quay'}</button>}</header>
  {!recording&&<nav className="record-navigation" aria-label="Khu vực quay"><button disabled={busy} aria-pressed={area==='capture'} onClick={()=>{setArea('capture');bridge.current.read?.();}}>Quay video</button><button disabled={busy} aria-pressed={area==='scripts'} onClick={openScripts}>Kịch bản</button><button disabled={busy} aria-pressed={area==='drafts'} onClick={()=>{setArea('drafts');void loadDrafts();}}>Video chưa lưu ({drafts.length})</button><button disabled={busy} onClick={()=>{setArea('capture');bridge.current.settings?.();}}>Cài đặt nhắc chữ</button></nav>}
  {!recording&&<div className="record-script-tools"><strong>Kịch bản: {scriptTitle}</strong><button disabled={busy} onClick={openScripts}>Chọn / chỉnh sửa</button><button disabled={busy} onClick={()=>{setArea('scripts');bridge.current.newScript?.();}}>Tạo kịch bản mới</button><button disabled={busy} onClick={()=>{setArea('scripts');bridge.current.account?.();}}>Tài khoản và đồng bộ</button></div>}
  {!recording&&area==='capture'&&<section className="capture-setup" aria-label="Chuẩn bị quay"><div>
   <div className="camera-frame" style={{'--camera-ratio':ratio??(framing==='portrait'?9/16:16/9)} as React.CSSProperties}><video ref={element=>{preview.current=element;if(element&&capture.current&&element.srcObject!==capture.current.stream){element.srcObject=capture.current.stream;void element.play().catch(()=>{});}}} className="camera-preview" onLoadedMetadata={event=>{const video=event.currentTarget;if(video.videoWidth&&video.videoHeight)setRatio(video.videoWidth/video.videoHeight);}} autoPlay playsInline muted/><div className="camera-grid" aria-label="Lưới căn chỉnh 3×3"><i className="grid-v1"/><i className="grid-v2"/><i className="grid-h1"/><i className="grid-h2"/></div></div>
   <div className="camera-controls"><button disabled={busy} onClick={switchCamera}>Đổi sang {facing==='user'?'camera sau':'camera trước'}</button><label>Hướng quay<select aria-label="Hướng quay" disabled={busy} value={framing} onChange={e=>changeFraming(e.target.value as Framing)}><option value="portrait">Dọc 9:16</option><option value="landscape">Ngang 16:9</option></select></label></div>
   <label>Micro ghi hình<select aria-label="Micro ghi hình" disabled={busy||ready} value={mic} onChange={e=>setMic(e.target.value)}><option value="">Micro mặc định</option>{devices.map(device=><option key={device.deviceId} value={device.deviceId}>{device.label}</option>)}</select></label><button disabled={busy} onClick={()=>{if(ready){release();setMessage('Đã đóng camera; có thể đổi micro.');}else void prepare();}}>{ready?'Đóng camera để đổi thiết lập':'Chuẩn bị camera và micro'}</button>
   <p className="camera-quality">{quality}</p><meter aria-label="Tín hiệu micro quay" min="0" max="100" value={level}/><span> Micro {level}%</span>
  </div><div className="capture-notes"><p>Xoay iPhone theo hướng đã chọn trước khi chuẩn bị camera. Hình xem trước không lật gương; lưới và chữ không có trong tệp video.</p><p>{persist}</p><p>Video lưu trên thiết bị. Lưu vào Ảnh hoặc Tệp sau mỗi lượt; bản nháp có thể bị iOS thu hồi. Không khóa máy hoặc chuyển ứng dụng khi đang quay.</p></div></section>}
  {(recording||(ready&&area!=='capture'))&&<video className="camera-keepalive" autoPlay playsInline muted ref={element=>{if(element&&capture.current)element.srcObject=capture.current.stream;}}/>}
  <p className="record-message" role="status">{message}</p>
  <div className="record-reader"><App recording={bridge.current}/></div>
  {!recording&&area==='capture'&&<p className="record-tracking-status">{tracking}</p>}
  {!recording&&area==='drafts'&&<section className="record-drafts"><h2>Video chưa lưu</h2><p>{drafts.length} bản nháp · {mb(drafts.reduce((sum,item)=>sum+item.bytes,0))} · {persist}</p>{!drafts.length&&<p>Chưa có bản nháp.</p>}{drafts.map(meta=><article key={meta.id}><span>{new Date(meta.created).toLocaleString('vi-VN')} · {mb(meta.bytes)} · {meta.complete?'Đã kết thúc':'Chưa hoàn tất / cần kiểm tra'}{meta.reason?' · '+meta.reason:''}</span><button disabled={busy} onClick={()=>void show(meta)}>Xem và xuất</button><button disabled={busy} onClick={()=>void discard(meta)}>Xóa bản nháp</button></article>)}</section>}
  {output&&!recording&&<section ref={reviewPanel} tabIndex={-1} className="record-output" role="dialog" aria-modal="true" aria-label="Xem lại video"><h2>Video vừa quay</h2>
   <video ref={reviewVideo} src={output.url} controls playsInline onPlay={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onLoadedMetadata={event=>{const video=event.currentTarget;if(Number.isFinite(video.duration)&&output.inspection?.duration!==video.duration)setOutput({...output,inspection:{width:video.videoWidth,height:video.videoHeight,duration:video.duration,playable:true}});}}/>
   <p>{output.inspection?`${output.inspection.width} × ${output.inspection.height} (tệp thực) · ${output.inspection.duration?output.inspection.duration.toFixed(1)+' giây':'thời lượng chưa xác định'} · `:'Đang đọc thông số tệp · '}{output.file.type} · {mb(output.file.size)}</p>
   <p className="review-message" role="status">{message}</p>
   <div className="review-actions"><button onClick={()=>{if(playing)reviewVideo.current?.pause();else void reviewVideo.current?.play().catch(()=>setMessage('Chạm nút phát trên video để xem lại.'));}}>{playing?'Tạm dừng video':'Phát video'}</button><button disabled={busy||saving} onClick={()=>void savePhone()}>Lưu vào iPhone</button><button disabled={busy||saving} onClick={()=>void discard(output.meta)}>Xóa</button><button disabled={busy||saving} onClick={newVideo}>Quay video mới</button><button disabled={busy||saving} onClick={()=>{closeReview();setArea('drafts');}}>Giữ nháp và đóng</button></div>
   {saveQuestion===output.meta.id&&<div className="save-confirmation" role="group" aria-label="Xác nhận đã lưu"><p>Video đã được lưu thành công trên iPhone?</p><button disabled={busy||saving} onClick={()=>void removeDraft(saveQuestion)}>Đã lưu – Xóa bản nháp</button><button disabled={busy||saving} onClick={()=>{setSaveQuestion(undefined);setMessage('Bản nháp được giữ trên thiết bị.');}}>Giữ bản nháp</button></div>}
   <details><summary>Cách lưu và thông số</summary><button disabled={busy||saving} onClick={()=>void savePhone(true)}>Lưu vào Tệp / tải xuống</button><p>Safari không xác nhận ứng dụng đích đã lưu vào Ảnh hay Tệp. Chỉ xác nhận xóa nháp sau khi bạn đã kiểm tra bản lưu. Hủy hoặc lỗi chia sẻ luôn giữ bản nháp.</p><p>Camera báo {output.meta.settings.frameRate?.toFixed(1)||'?'} fps; bitrate encoder báo {(output.meta.videoBitrate/1e6).toFixed(1)} Mbps / audio {Math.round(output.meta.audioBitrate/1000)} kbps. Phát lại để kiểm tra âm thanh và hướng quay.</p></details>
  </section>}
 </div>;
}
