import type {RecordingBridge} from './recording/bridge';
import {useEffect,useMemo,useRef,useState,lazy,Suspense, type CSSProperties, type ReactNode} from 'react';
import {AudioLines,BookOpen,Check,ChevronDown,ChevronLeft,ChevronRight,Clipboard,Download,FileText,FlipHorizontal2,FolderOpen,HelpCircle,Keyboard,Maximize2,Mic,Minus,Monitor,MoreHorizontal,Pause,Play,Plus,RotateCcw,Search,Settings2,SlidersHorizontal,Sparkles,Trash2,Upload,Volume2,X,EyeOff} from 'lucide-react';
import {storage,type Script} from './storage';
import {type Decision} from './tracking/matcher';
import {BrowserSpeech,microphoneError,speechPhaseLabels,type SpeechEngine,type SpeechPhase,type SpeechDiagnostic} from './speech';
import {LocalSpeech,localHealth,LOCAL_ASR} from './recognition/local';
import LocalSetup from './recognition/LocalSetup';
import {APP_VERSION} from './recognition/api';
import {collectDiagnosticReport} from './recognition/report';
import {useCloudLibrary} from './useCloudLibrary';
import {CloudAccount} from './CloudAccount';
import {cloud} from './cloud';
import {WEB_BUILD} from './web';
import {BrowserWhisper} from './recognition/whisper';
import {BrowserSherpa} from './recognition/browserSherpa';
import {SherpaPreview,SHERPA_PREVIEW} from './recognition/sherpa';
import {DeepgramTrial,DEEPGRAM_TRIAL} from './recognition/deepgramTrial';
import {Latency,type RecognitionTiming,type LatencyKind} from './recognition/latency';
import {predictedProgress} from './tracking/progress';
import {nearbyKeyterms,prepareScript,ScriptGuide,type GuideDecision} from './tracking/guide';
import {ScrollMotion} from './tracking/motion';
import {formattedSegments,spans,clipboardScript} from './formatting';
const ScriptEditor=lazy(()=>import('./ScriptEditor').then(module=>({default:module.ScriptEditor})));
import {resolveEngine,freeFallback,type EngineKind} from './recognition/policy';
import {migratePreferences,PREFERENCES_VERSION} from './preferences';
import {BrowserVosk} from './recognition/vosk';
import {StreamingSherpa} from './recognition/streamingSherpa';
import {CommercialSherpa} from './recognition/commercialSherpa';
import {MicrophoneCheck,microphoneConstraints,type AudioProfile} from './recognition/audioQuality';

type Mode='voice'|'auto'|'manual';
const latencyLabels:Record<LatencyKind,string>={capture:'Khối thu đầu',buffer:'Độ dài PCM',firstBuffer:'Gom đoạn đầu',silence:'Chờ im lặng',queue:'Chờ nhận diện',asr:'Suy luận nhận diện',firstText:'Đầu cụm nói → văn bản đầu',updates:'Khoảng giữa kết quả mới',lexical:'Đối sánh từ',semantic:'Xác nhận ngữ nghĩa',position:'Đặt vị trí',lineChange:'Đầu cụm → xác nhận câu mới',paint:'Khung cuộn đầu',frame:'Khoảng giữa hai khung',motionFrame:'Khung khi chữ đang cuộn',velocityDelta:'Đổi vận tốc mỗi khung (px/s)',total:'Đầu cụm nói → cuộn',recent:'Mẫu tiếng cuối → cuộn'};
type Spoken={text:string;final:boolean;timing?:RecognitionTiming;sequence:number};
const actionNames={toggle:'Bắt đầu / tạm dừng',up:'Cuộn lên',down:'Cuộn xuống',faster:'Tăng tốc độ',slower:'Giảm tốc độ',next:'Câu tiếp theo',previous:'Câu trước'};
type Action=keyof typeof actionNames;
const defaults={preferencesVersion:PREFERENCES_VERSION,audioProfile:'speech' as AudioProfile,font:52,line:1.7,width:78,anchor:35,brightness:100,speed:35,threshold:.72,smoothing:450,mirror:false,background:'#000000',color:'#ffffff',mic:'',speechEngine:'smart',aiEnabled:true,keys:{toggle:'Space',up:'ArrowUp',down:'ArrowDown',faster:'Equal',slower:'Minus',next:'ArrowRight',previous:'ArrowLeft'}};
type Preferences=typeof defaults;
const sample=`Chào bạn, rất vui được gặp bạn ở đây.\n\nBạn không cần phải hoàn hảo để bắt đầu. Điều quan trọng là bạn dám bước đi bước đầu tiên.\n\nMỗi ngày, chúng ta đều có cơ hội để học một điều mới. Một thay đổi nhỏ hôm nay có thể tạo nên sự khác biệt lớn vào ngày mai.\n\nBạn là những gì bạn ăn. Hãy chăm sóc cơ thể bằng những lựa chọn tốt hơn mỗi ngày.\n\nTôi không biết ngày mai như thế nào nhưng tôi sẽ nỗ lực hết mình.\n\nĐừng so sánh hành trình của bạn với bất kỳ ai. Hãy tập trung vào những điều bạn có thể làm ngay hôm nay.\n\nCảm ơn bạn đã lắng nghe. Hẹn gặp lại trong video tiếp theo!`;
const createScript=(content='',title='Kịch bản mới'):Script=>({id:crypto.randomUUID(),title,content,updated:Date.now()});
function IconButton({label,children,onClick,active=false}:{label:string;children:ReactNode;onClick:()=>void;active?:boolean}){return <button className={`icon-btn ${active?'active':''}`} aria-label={label} title={label} onClick={onClick}>{children}</button>}
function Range({label,value,min,max,step=1,suffix='',onChange}:{label:string;value:number;min:number;max:number;step?:number;suffix?:string;onChange:(v:number)=>void}){return <label className="range-setting"><span>{label}<b>{value}{suffix}</b></span><input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={e=>onChange(+e.target.value)}/></label>}
export default function App({recording}:{recording?:RecordingBridge}={}){
  const developerTools=new URLSearchParams(location.search).has('developer');
  const [fallbackActive,setFallbackActive]=useState(false);
  const [overrideEngine,setOverrideEngine]=useState('smart');
  const [micQuality,setMicQuality]=useState('Chưa kiểm tra chất lượng phòng');
  const micCheck=useRef<ReturnType<MicrophoneCheck['result']>|undefined>(undefined);
  const lastStrongResult=useRef(0),lastResult=useRef<{at:number;utterance?:number}|undefined>(undefined);
  const diagnosticRows=useRef<SpeechDiagnostic[]>([]),lastDiagnosticRender=useRef(0);
  const [localScripts,setScripts]=useState<Script[]>([]),[selected,setSelected]=useState(''),[loaded,setLoaded]=useState(false);
  const [prefs,setPrefs]=useState<Preferences>(defaults),[view,setView]=useState<'prompter'|'library'>('prompter'),[settings,setSettings]=useState(false),[help,setHelp]=useState(false);
  const [mode,setMode]=useState<Mode>('voice'),[running,setRunning]=useState(false),[position,setPosition]=useState(0),[hidden,setHidden]=useState(false),[query,setQuery]=useState('');
  const [status,setStatus]=useState(WEB_BUILD?'NHẮC CHỮ THÔNG MINH · Chuẩn bị trên thiết bị, không dùng API trả phí.':'Sẵn sàng khi bạn bắt đầu'),[transcript,setTranscript]=useState(''),[decision,setDecision]=useState<Decision|null>(null),[notice,setNotice]=useState('');
  const [aiStatus,setAiStatus]=useState('Chưa tải mô hình'),[aiReady,setAiReady]=useState(false),[aiLoading,setAiLoading]=useState(false),[progress,setProgress]=useState<number|null>(null);
  const [mics,setMics]=useState<MediaDeviceInfo[]>([]),[testing,setTesting]=useState(false),[level,setLevel]=useState(0),[binding,setBinding]=useState<Action|null>(null),[storageStatus,setStorageStatus]=useState('Đã lưu trên thiết bị');
  const [elapsed,setElapsed]=useState(0),[online,setOnline]=useState(navigator.onLine);
  const [speechPhase,setSpeechPhase]=useState<SpeechPhase>('paused'),[diagnostics,setDiagnostics]=useState<SpeechDiagnostic[]>([]),[activeEngine,setActiveEngine]=useState('Chưa khởi động');
  const [micPermission,setMicPermission]=useState('Chưa kiểm tra'),[micName,setMicName]=useState('Chưa mở thiết bị'),[micPending,setMicPending]=useState(false),[localStatus,setLocalStatus]=useState('Chưa kiểm tra dịch vụ cục bộ');
  const speechSession=useRef(0),meterSession=useRef(0),meterOpening=useRef(false);
  const scroller=useRef<HTMLDivElement>(null),reader=useRef<HTMLDivElement>(null),importRef=useRef<HTMLInputElement>(null);
  const tracker=useRef(new ScriptGuide()),engine=useRef<SpeechEngine|null>(null),worker=useRef<Worker|null>(null),generation=useRef(0),revision=useRef(0),pending=useRef(new Map<number,Spoken&{revision:number;at:number;position:number}>()),nextId=useRef(0),inFlight=useRef(false),latest=useRef<Spoken|null>(null);
  const micStream=useRef<MediaStream|null>(null),audio=useRef<AudioContext|null>(null),meterFrame=useRef(0),target=useRef<number|null>(0),manualTimer=useRef(0),scrollTimer=useRef(0);
  const library=useCloudLibrary();
  const [linked,setLinked]=useState(() => new URLSearchParams(location.search).get('script'));
  const [account,setAccount]=useState(false);
  const cloudRow=library.rows.find(row=>row.id===selected);
  const draft=cloudRow && library.drafts[cloudRow.id];
  const scripts=useMemo(()=>[...localScripts,...library.rows.map(row=>({
    id:row.id,title:library.drafts[row.id]?.title ?? row.title,
    content:library.drafts[row.id]?.script ?? row.script,updated:Date.parse(row.updated_at),
  }))].sort((a,b)=>b.updated-a.updated),[localScripts,library.rows,library.drafts]);
  const current=(linked ? [] : scripts).find(s=>s.id===selected);
  const formatted=useMemo(()=>formattedSegments(current?.content||''),[current?.content]),segments=formatted.segments;
  const scriptIndex=useMemo(()=>prepareScript(segments),[formatted.plain]);
  const state=useRef({running,mode,prefs,segments,scriptIndex});state.current={running,mode,prefs,segments,scriptIndex};
  const latency=useRef(new Latency());
  const seenResult=useRef(0),lastVoice=useRef(-Infinity),measuredUtterance=useRef<number|undefined>(undefined),queuedAudio=useRef(0),firstTextAt=useRef<number|undefined>(undefined);
  const speechPath=useRef<{index:number;progress:number;rate:number;at:number;top:number;distance:number;goal:number;limit:number;confidence:number;backward:boolean}|null>(null);
  const motion=useRef(new ScrollMotion());
  const firstPaint=useRef<{at:number;timing?:RecognitionTiming}|null>(null);
  const [showLatency,setShowLatency]=useState(()=>import.meta.env.DEV||new URLSearchParams(location.search).has('latency'));
  const pref=<K extends keyof Preferences>(key:K,value:Preferences[K])=>setPrefs(p=>({...p,[key]:value}));
  const notify=(message:string)=>setNotice(message);
  function releaseMotion(){
    if(reader.current)reader.current.style.translate='';
    motion.current.reset(scroller.current?.scrollTop??0);
    speechPath.current=null;
    firstPaint.current=null;
  }
  function stop(){clearTimeout(scrollTimer.current);engine.current?.stop();speechSession.current++;engine.current=null;state.current.running=false;revision.current++;latest.current=null;target.current=null;releaseMotion();setRunning(false);setSpeechPhase('paused')}
  function align(index:number){
    const node=reader.current?.querySelector<HTMLElement>('[data-segment="'+index+'"]');
    const box=scroller.current;
    if(node&&box)target.current=node.offsetTop-box.clientHeight*state.current.prefs.anchor/100;
  }
  function manual(index:number){
    releaseMotion();
    const n=Math.max(0,Math.min(state.current.segments.length-1,index));
    revision.current++;
    tracker.current.reset(n);
    setPosition(n);
    setDecision(null);
    align(n);
  }
  function follow(d:GuideDecision,before:number,timing?:RecognitionTiming){
    const started=performance.now();
    const box=scroller.current;
    const node=reader.current?.querySelector<HTMLElement>('[data-segment="'+d.index+'"]');
    const previous=speechPath.current;
    if(!box||!node)return;
    if(previous?.index===d.index&&d.progress<=previous.progress)return;
    if(!previous)motion.current.reset(box.scrollTop);
    const top=node.offsetTop-box.clientHeight*state.current.prefs.anchor/100;
    const distance=node.offsetHeight*.82;
    const elapsed=Math.max(.18,(started-(previous?.at??started))/1000);
    const rate=d.source==='hold'?0:previous?.index===d.index
      ? .55*previous.rate+.45*Math.min(.95,(d.progress-previous.progress)/elapsed)
      : 0;
    const limit=Math.max(0,box.scrollHeight-box.clientHeight);
    const backward=d.index<before;
    const raw=top+d.progress*distance;
    const goal=Math.max(0,Math.min(limit,backward
      ? Math.max(box.scrollTop-Math.min(44,node.offsetHeight*.24),Math.min(raw,box.scrollTop))
      : Math.max(previous?.index===d.index&&!previous.backward?previous.goal:box.scrollTop,raw)));
    setPosition(d.index);
    speechPath.current={index:d.index,progress:d.progress,rate,at:started,top,distance,goal,limit,confidence:d.confidence,backward};
    target.current=null;
    if(Math.abs(goal-box.scrollTop)>.75&&!firstPaint.current)firstPaint.current={at:performance.now(),timing};
    latency.current.record('position',performance.now()-started);
  }
  function apply(text:string,final:boolean,timing?:RecognitionTiming,scores?:Record<number,number>){
    if(!state.current.running||state.current.mode!=='voice')return;
    const before=tracker.current.position;
    const d=tracker.current.evaluate(text,final,state.current.scriptIndex,{
      now:performance.now(),utterance:timing?.speechAt,semantic:scores,threshold:state.current.prefs.threshold,
    });
    if(d.accepted||d.prefixHint)follow(d,before,timing);
    if(d.accepted&&d.index!==before&&timing?.speechAt!==undefined)latency.current.record('lineChange',performance.now()-timing.speechAt);
    if(d.accepted||d.prefixHint||!speechPath.current)setDecision(d);
    return d;
  }
  function queueSemantic(item:Spoken){
    if(!worker.current||!aiReadyRef.current){latest.current=item;return;}
    if(inFlight.current){latest.current=item;return;}
    inFlight.current=true;
    const id=++nextId.current;
    pending.current.set(id,{...item,revision:revision.current,at:performance.now(),position:tracker.current.position});
    worker.current.postMessage({type:'match',id,generation:generation.current,text:item.text,position:tracker.current.position});
  }
  function submit(text:string,final:boolean,timing?:RecognitionTiming){
    const sequence=++seenResult.current;
    const started=performance.now();
    const match=apply(text,final,timing);
    if(match?.accepted)lastStrongResult.current=sequence;
    latency.current.record('lexical',performance.now()-started);
    if(!match?.accepted||final||match.confidence<.82)queueSemantic({text,final,timing,sequence});
  }
  const aiReadyRef=useRef(false);
  const saveVersion=useRef(0);
  async function toggle(){
    if(recording&&!recording.stream){notify('Chuẩn bị camera và micro trước khi nhắc chữ.');return}
    if(state.current.running){stop();setStatus(recording?'Đã tạm dừng nhắc chữ · camera và âm thanh vẫn ghi':'Đã tạm dừng · micro đã được giải phóng');return}
    if(!state.current.segments.length){notify('Hãy thêm nội dung kịch bản trước khi bắt đầu.');return}
    if(state.current.mode==='voice'&&overrideEngine==='sherpa-web'
      &&sessionStorage.getItem('sherpa-web-evaluation')!=='yes'){
      if(!confirm('Mô hình Sherpa Việt dùng giấy phép CC BY-NC-ND 4.0. Bản này dành cho đánh giá phi thương mại. Nếu quay nội dung thương mại, cần quyền phù hợp hoặc chọn Chrome / Whisper. Tiếp tục đánh giá và tải khoảng 50 MB trên thiết bị?'))return;
      sessionStorage.setItem('sherpa-web-evaluation','yes');
    }
    state.current.running=true;setRunning(true);setFallbackActive(false);latency.current.clear();diagnosticRows.current=[];lastStrongResult.current=0;lastResult.current=undefined;lastVoice.current=-Infinity;measuredUtterance.current=undefined;firstTextAt.current=undefined;queuedAudio.current=0;setDiagnostics([]);const session=++speechSession.current;
    if(state.current.mode!=='voice'){setStatus(state.current.mode==='auto'?'Đang chạy theo tốc độ':'Điều khiển bằng bàn phím, chuột hoặc remote');return}
    await stopMeter();if(session!==speechSession.current||!state.current.running)return;
    setSpeechPhase('initializing');setStatus('Đang khởi tạo nhận diện…');
    const valid=()=>session===speechSession.current&&state.current.running;
    const launch=async(kind:EngineKind)=>{
      const whisper=kind==='whisper'||kind==='whisper-base'?new BrowserWhisper(kind==='whisper-base'?'base':'tiny'):undefined;
      const processor=kind==='vi68'?new CommercialSherpa():kind==='stream'?new StreamingSherpa():kind==='vosk'?new BrowserVosk(segments.map(segment=>segment.text).join('\n')):kind==='sherpa-web'?new BrowserSherpa():kind==='sherpa'?new SherpaPreview():whisper;
      if(!valid())return;setActiveEngine(kind==='deepgram'?'Deepgram Nova-3 · thử trực tuyến':kind==='sherpa'||kind==='sherpa-web'||kind==='vosk'||kind==='stream'||kind==='vi68'?processor!.name:kind==='browser-device'?'Chrome trên thiết bị':whisper?whisper.name+' · trình duyệt':kind==='browser'?'Chrome Web Speech':'Windows cục bộ · faster-whisper');
      const cb={result:(text:string,final:boolean,timing?:RecognitionTiming)=>{if(!valid())return;
        if(timing?.speechAt!==undefined&&firstTextAt.current!==timing.speechAt){
          firstTextAt.current=timing.speechAt;
          latency.current.record('firstText',performance.now()-timing.speechAt);
        }
        const now=performance.now();if(lastResult.current&&lastResult.current.utterance===timing?.speechAt&&now-lastResult.current.at<3000)latency.current.record('updates',now-lastResult.current.at);lastResult.current={at:now,utterance:timing?.speechAt};
        setTranscript(text);submit(text,final,timing)},voiceActivity:(voiced:boolean)=>{if(valid())lastVoice.current=voiced?performance.now():-Infinity},status:(message:string)=>{if(valid())setStatus(message)},phase:(phase:SpeechPhase)=>{if(valid())setSpeechPhase(phase)},diagnostic:(entry:SpeechDiagnostic)=>{
        if(!valid())return;
        if(entry.event==='microphone-active'&&entry.detail){setMicName(entry.detail);setMicPermission('Đã cấp quyền · đang thu tín hiệu');}
        if(entry.event==='microphone-released')setMicPermission('Đã cấp quyền · micro đã dừng');
        const mapping:Record<string,LatencyKind>={capture_ms:'capture',buffer_ms:'buffer',first_buffer_ms:'firstBuffer',silence_ms:'silence',queue_ms:'queue',processing_ms:'asr'};
        for(const [key,kind] of Object.entries(mapping)){const value=entry.metrics?.[key];if(typeof value==='number')latency.current.record(kind,value)}
        if(typeof entry.metrics?.pending_requests==='number')queuedAudio.current=entry.metrics.pending_requests;
        const rows=diagnosticRows.current;diagnosticRows.current=rows.length<120?[...rows,entry]:[...rows.slice(0,16),...rows.slice(-103),entry];if(performance.now()-lastDiagnosticRender.current>1000||entry.code){lastDiagnosticRender.current=performance.now();setDiagnostics(diagnosticRows.current);}
      },fatal:(code?:string)=>{
        if(!valid())return;
        const fallback=WEB_BUILD?freeFallback(kind,code):undefined;if(fallback){setFallbackActive(true);setStatus('Bộ chính không khả dụng. Đang chuyển sang nhận diện miễn phí dự phòng; có thể chậm hơn.');void launch(fallback);return;}
        if(!WEB_BUILD&&kind==='browser'&&state.current.prefs.speechEngine==='auto'&&['network','unsupported','language-not-supported','service-not-allowed','no-start','unexpected-end'].includes(code||'')){
          setStatus(`Chrome không khả dụng [${code}]. Đang chuyển sang Windows cục bộ…`);void launch('local');return
        }
        state.current.running=false;revision.current++;latest.current=null;target.current=null;releaseMotion();setRunning(false);setSpeechPhase('error');
      }};
      const next=kind==='deepgram'
        ? new DeepgramTrial(cb,state.current.prefs.mic,nearbyKeyterms(state.current.scriptIndex,tracker.current.position))
        : kind==='browser'||kind==='browser-device'
        ? new BrowserSpeech(cb,state.current.prefs.mic,kind==='browser-device')
        : new LocalSpeech(cb,state.current.prefs.mic,processor,state.current.prefs.audioProfile,micCheck.current?.noiseRms,recording?.stream?{stream:recording.stream,context:recording.context}:undefined);
      engine.current=next;
      try{await next.start()}catch(e){if(valid()){setStatus(microphoneError(e));cb.fatal('start-exception')}}
    };
    await launch(recording?'vi68':resolveEngine({web:WEB_BUILD,developer:developerTools,choice:overrideEngine,preview:SHERPA_PREVIEW,paidTrial:DEEPGRAM_TRIAL}));
  }
  if(recording)Object.assign(recording,{start:async()=>{if(!recording.stream||!state.current.segments.length)return false;setView('prompter');setSettings(false);setHelp(false);setHidden(false);if(!state.current.running)await toggle();const until=Date.now()+180000;while(state.current.running&&Date.now()<until){if(['listening','recognizing','processing','recognized'].includes(recording.phase||''))return true;await new Promise(resolve=>setTimeout(resolve,50));}stop();return false;},stop,running,phase:speechPhase,status,library:()=>{stop();setView('library')},read:()=>{setView('prompter');setSettings(false);setHelp(false);setHidden(false)},newScript:()=>void add(),settings:()=>setSettings(true),account:()=>{setView('library');setAccount(true)},title:current?.title||'Chưa chọn kịch bản',anchor:(n:number)=>pref('anchor',n)});
  function changeMode(value:Mode){stop();setMode(value);setStatus('Đã chuyển chế độ · Nhấn Bắt đầu khi sẵn sàng')}
  function choose(id:string){if(id===selected){stop();return;}saveVersion.current++;stop();setSelected(id);setPosition(0);tracker.current.reset();setElapsed(0);setTranscript('');setDecision(null);target.current=0}
  function edit(patch:Partial<Script>){
    if(cloudRow){
      library.edit(cloudRow, patch.title !== undefined ? {title:patch.title} : {script:patch.content});
      return;
    }
saveVersion.current++;setScripts(items=>items.map(s=>s.id===selected?{...s,...patch,updated:Date.now()}:s));setStorageStatus('Đang lưu…')}
  async function add(content='',title='Kịch bản mới'){stop();const s=createScript(content,title);setScripts(items=>[s,...items]);choose(s.id);setLinked(null);setView('library');try{await storage.save(s)}catch{notify('Không thể lưu. Kiểm tra dung lượng hoặc quyền lưu trữ của Chrome.')}}
  async function remove(){if(!current)return;const id=current.id;if(!confirm(`Xóa kịch bản “${current.title}”?`))return;stop();if(cloudRow){
      if(await library.write('delete',cloudRow))choose(localScripts[0]?.id||'');
      return;
    }
    try{await storage.remove(id);const rest=localScripts.filter(s=>s.id!==id);setScripts(rest);choose(rest[0]?.id||'')}catch{notify('Không thể xóa kịch bản.')}}
  async function paste(){try{let content='';if(navigator.clipboard.read){const items=await navigator.clipboard.read();for(const item of items){if(item.types.includes('text/html')){content=clipboardScript(await(await item.getType('text/html')).text(),'');break;}if(item.types.includes('text/plain'))content=await(await item.getType('text/plain')).text();}}else content=await navigator.clipboard.readText();await add(content,'Kịch bản từ bộ nhớ tạm')}catch{notify('Chrome chưa cho đọc bộ nhớ tạm. Hãy tạo kịch bản rồi nhấn Ctrl+V trong ô nội dung.')}}
  function download(){if(!current)return;const url=URL.createObjectURL(new Blob([current.content],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`${current.title}.txt`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  async function fullScreen(){try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{notify('Trình duyệt chưa cho phép toàn màn hình. Bạn có thể dùng F11.')}}
  function perform(action:Action){switch(action){case 'toggle':void toggle();break;case 'up':case 'down':{target.current=null;releaseMotion();revision.current++;scroller.current?.scrollBy({top:action==='up'?-150:150,behavior:'smooth'});break}case 'next':manual(tracker.current.position+1);break;case 'previous':manual(tracker.current.position-1);break;case 'faster':pref('speed',Math.min(150,state.current.prefs.speed+5));break;case 'slower':pref('speed',Math.max(5,state.current.prefs.speed-5));}}
  const actions=useRef(perform);actions.current=perform;
  useEffect(()=>{let live=true;Promise.all([storage.list(),recording?storage.deviceValue('recording-preferences'):storage.settings()]).then(async([items,saved])=>{if(!live)return;if(!items.length){const initial=createScript(sample,'Bắt đầu hành trình của bạn');await storage.save(initial);items=[initial]}if(!live)return;setScripts(items);setSelected(items[0].id);setPrefs(migratePreferences(recording?{...defaults,font:36,width:94,anchor:15,mirror:false}:defaults,saved));setLoaded(true)}).catch(()=>{setLoaded(true);setStorageStatus('Lỗi lưu trữ');notify('Không mở được IndexedDB. Dữ liệu chưa được lưu; hãy xuất tệp trước khi đóng.')});return()=>{live=false}},[]);
  useEffect(()=>{if(!loaded||!current||cloudRow)return;const version=++saveVersion.current;setStorageStatus('Đang lưu…');storage.save(current).then(()=>{if(version===saveVersion.current)setStorageStatus('Đã lưu trên thiết bị')}).catch(()=>{if(version===saveVersion.current)setStorageStatus('Chưa lưu được');notify('Lưu thất bại. Hãy xuất TXT để giữ nội dung.')})},[current,loaded,cloudRow]);
  useEffect(()=>{
    if(!loaded||!linked||!library.user||!library.rows.some(row=>row.id===linked))return;
    choose(linked);
    setView('prompter');
    setLinked(null);
    setAccount(false);
  },[loaded,linked,library.user,library.rows]);
  useEffect(()=>{
    if(!loaded||!current?.id)return;
    let active=true;
    void storage.deviceValue<number>('position:'+current.id).then(saved=>{
      if(active && saved && !state.current.running)manual(saved);
    }).catch(()=>{});
    return()=>{active=false};
  },[loaded,current?.id]);
  useEffect(()=>{
    if(!loaded||!current?.id)return;
    const key='position:'+current.id;
    const timer=window.setTimeout(()=>void storage.setDeviceValue(key,position).catch(()=>{}),250);
    return()=>clearTimeout(timer);
  },[loaded,current?.id,position]);
  useEffect(()=>{if(!loaded)return;(recording?storage.setDeviceValue('recording-preferences',prefs):storage.saveSettings(prefs)).catch(()=>notify('Không lưu được cài đặt.'))},[prefs,loaded]);
  useEffect(()=>{stop();tracker.current.reset();setPosition(0);target.current=0;setAiReady(false);aiReadyRef.current=false;generation.current++;revision.current++;pending.current.clear();inFlight.current=false;latest.current=null;let prepare:number|undefined;if(loaded&&state.current.prefs.aiEnabled&&segments.length)prepare=window.setTimeout(()=>void loadAI(false),350);else{setAiLoading(false);setAiStatus('Chưa bật AI · mô hình được tích hợp, cần bạn cho phép tải lần đầu')}return()=>clearTimeout(prepare);},[current?.id,formatted.plain,loaded]);
  useEffect(()=>{const stage=scroller.current?.parentElement;if(!stage)return;const resize=new ResizeObserver(()=>stage.style.setProperty('--stage-height',stage.clientHeight+'px'));resize.observe(stage);return()=>resize.disconnect();},[view]);
  useEffect(()=>{releaseMotion();align(position)},[prefs.font,prefs.line,prefs.width,prefs.anchor,view]);
  useEffect(()=>{
    let frame=0,last=performance.now();
    function tick(now:number){
      const box=scroller.current, frameMs=now-last, elapsed=Math.min(frameMs,50);
      last=now;
      if(state.current.running&&state.current.mode==='voice')latency.current.record('frame',frameMs);
      if(box&&state.current.running&&state.current.mode==='auto'){
        target.current=null;
        box.scrollTop+=state.current.prefs.speed*elapsed/1000;
        if(box.scrollTop>=box.scrollHeight-box.clientHeight-1){stop();setStatus('Đã đến cuối kịch bản')}
      }else if(box){
        const tracking=speechPath.current;
        if(tracking){
          const before=box.scrollTop;
          if(state.current.running&&state.current.mode==='voice'&&!tracking.backward&&now-lastVoice.current<=250&&now-tracking.at<650){
            const progress=Math.min(.96,predictedProgress(tracking.progress,tracking.rate,now-tracking.at,now-lastVoice.current));
            tracking.goal=Math.min(tracking.limit,Math.max(tracking.goal,tracking.top+tracking.distance*progress));
          }
          const velocity=motion.current.velocity;
          const next=motion.current.advance(tracking.goal,elapsed,state.current.prefs.smoothing,tracking.confidence);
          const native=Math.round(next);
          if(native!==before)box.scrollTop=native;
          if(reader.current){
            const residual=box.scrollTop-next;
            reader.current.style.translate=Math.abs(residual)>.03?'0 '+residual.toFixed(2)+'px':'';
          }
          if(elapsed>0&&Math.abs(velocity)+Math.abs(motion.current.velocity)>.01){
            latency.current.record('velocityDelta',Math.abs(motion.current.velocity-velocity));
            latency.current.record('motionFrame',frameMs);
          }
          const sample=firstPaint.current;
          if(sample&&box.scrollTop!==before){
            firstPaint.current=null;
            latency.current.record('paint',Math.max(0,now-sample.at));
            if(sample.timing?.speechAt!==undefined&&sample.timing.speechAt!==measuredUtterance.current){
              measuredUtterance.current=sample.timing.speechAt;
              latency.current.record('total',now-sample.timing.speechAt);
            }
            if(sample.timing?.audioAt!==undefined)latency.current.record('recent',now-sample.timing.audioAt);
          }
        }else if(target.current!==null){
          const delta=target.current-box.scrollTop;
          if(Math.abs(delta)>.75){
            const step=delta*(1-Math.exp(-elapsed/state.current.prefs.smoothing));
            box.scrollTop+=Math.abs(step)<1?Math.sign(step):step;
          }else target.current=null;
        }
      }
      frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
    return()=>cancelAnimationFrame(frame);
  },[]);
  useEffect(()=>{if(!running)return;const timer=setInterval(()=>setElapsed(t=>t+1),1000);return()=>clearInterval(timer)},[running]);
  useEffect(()=>{const handler=(e:KeyboardEvent)=>{if(binding){e.preventDefault();if(e.code==='Escape'){setBinding(null);return}const conflict=Object.entries(state.current.prefs.keys).find(([a,k])=>k===e.code&&a!==binding);if(conflict){notify(`Phím này đã gán cho ${actionNames[conflict[0] as Action]}.`);return}setPrefs(p=>({...p,keys:{...p.keys,[binding]:e.code}}));setBinding(null);return}if(e.code==='Escape'){if(state.current.running)stop();setHidden(false);setSettings(false);setHelp(false);void stopMeter();return}if((e.target as HTMLElement).closest('input,textarea,select,[contenteditable]')||settings||help||e.ctrlKey||e.metaKey||e.altKey)return;if(e.code==='KeyH'){setHidden(h=>!h);return}if(e.repeat&&e.code===state.current.prefs.keys.toggle)return;const action=Object.entries(state.current.prefs.keys).find(([,key])=>key===e.code)?.[0] as Action|undefined;if(action){e.preventDefault();actions.current(action)}};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler)},[binding,settings,help]);
  useEffect(()=>{const listener=()=>setOnline(navigator.onLine);window.addEventListener('online',listener);window.addEventListener('offline',listener);return()=>{window.removeEventListener('online',listener);window.removeEventListener('offline',listener);engine.current?.stop();worker.current?.terminate();stopMeter();clearTimeout(manualTimer.current);clearTimeout(scrollTimer.current)}},[]);
  async function loadAI(consent=true){
    if(consent)pref('aiEnabled',true);
    setAiReady(false);aiReadyRef.current=false;setAiLoading(true);setProgress(null);setAiStatus('Đang tải / mở bộ nhớ đệm mô hình đa ngôn ngữ…');pending.current.clear();latest.current=null;const gen=++generation.current;
    let modelHost:string|undefined;try{if(!WEB_BUILD&&(await localHealth()).semantic_ready)modelHost=LOCAL_ASR+'/'}catch{}
    if(gen!==generation.current)return;
    const w=worker.current||new Worker(new URL('./tracking/semantic.worker.ts',import.meta.url),{type:'module'});worker.current=w;
    w.onerror=()=>{setAiLoading(false);setAiStatus('Không khởi tạo được AI. Vẫn dùng được đối sánh từ, tốc độ và thủ công.');aiReadyRef.current=false;setAiReady(false);inFlight.current=false};
    w.onmessage=({data})=>{if(w!==worker.current||data.generation!==generation.current)return;if(data.type==='progress'){if(data.progress.progress!==undefined)setProgress(Math.round(data.progress.progress));setAiStatus(`Đang tải ${data.progress.file||'mô hình'}…`)}if(data.type==='indexing'){setAiStatus(`Đang lập chỉ mục câu ${data.done}/${data.total}`)}if(data.type==='ready'){inFlight.current=false;setAiReady(true);aiReadyRef.current=true;setAiLoading(false);setAiStatus('AI ngữ nghĩa sẵn sàng · Xử lý trên thiết bị');setProgress(100);const waiting=latest.current;latest.current=null;if(waiting&&state.current.running&&performance.now()-lastVoice.current<700)queueSemantic(waiting)}if(data.type==='error'){setAiLoading(false);setAiReady(false);aiReadyRef.current=false;inFlight.current=false;pending.current.clear();setAiStatus('Tải AI thất bại. Kiểm tra mạng / bộ nhớ rồi thử lại.')}if(data.type==='match'){const item=pending.current.get(data.id);pending.current.delete(data.id);inFlight.current=false;if(item){latency.current.record('semantic',performance.now()-item.at);if(item.revision===revision.current&&item.position===tracker.current.position&&item.sequence>=lastStrongResult.current&&performance.now()-item.at<1800)apply(item.text,item.final,item.timing,data.scores);}const next=latest.current;latest.current=null;if(next&&state.current.running)queueSemantic(next)}};
    w.postMessage({type:'init',generation:gen,texts:segments.map(s=>s.text),modelHost});
  }
  async function stopMeter(){meterSession.current++;meterOpening.current=false;cancelAnimationFrame(meterFrame.current);micStream.current?.getTracks().forEach(t=>{t.onended=null;t.stop()});micStream.current=null;const context=audio.current;audio.current=null;setTesting(false);setMicPending(false);setLevel(0);setMicPermission(previous=>previous.includes('đang thu')?'Đã cấp quyền · micro đã dừng':previous);if(context&&context.state!=='closed')await context.close().catch(()=>{})}
  async function testMic(){
    if(recording){notify('Micro dùng chung camera. Kiểm tra mức âm trong phần chuẩn bị quay.');return;}
    if(testing||meterOpening.current){await stopMeter();return}
    if(state.current.running&&state.current.mode==='voice'){stop();setStatus('Đã tạm dừng nhận diện để kiểm tra micro')}
    const token=++meterSession.current;meterOpening.current=true;setMicPending(true);setMicPermission('Đang yêu cầu quyền micro…');
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:microphoneConstraints(prefs.mic,prefs.audioProfile)});
      if(token!==meterSession.current){stream.getTracks().forEach(t=>t.stop());return}
      micStream.current=stream;const track=stream.getAudioTracks()[0];setMicName(track.label||'Micro mặc định');setMicPermission('Đã cấp quyền · đang thu tín hiệu');setMics((await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput'));
      if(token!==meterSession.current)return;
      const context=new AudioContext();audio.current=context;const analyser=context.createAnalyser();analyser.fftSize=2048;context.createMediaStreamSource(stream).connect(analyser);await context.resume();if(token!==meterSession.current)return;
      const data=new Float32Array(analyser.fftSize),check=new MicrophoneCheck(),started=performance.now();let sampled=0;setTesting(true);setMicPending(false);meterOpening.current=false;
      track.onended=()=>{void stopMeter();setMicPermission('Thiết bị đã ngắt [audio-capture]')};
      const read=()=>{if(token!==meterSession.current)return;const elapsed=performance.now()-started;
      if(elapsed-sampled>=50){sampled=elapsed;analyser.getFloatTimeDomainData(data);const sample=check.add(data,elapsed);setLevel(Math.min(100,sample.rms*1500));
        setMicQuality(elapsed<2000?'Giữ yên lặng 2 giây để đo nền phòng…':'Nói bình thường ở vị trí quay trong 4 giây…');
      }
      if(elapsed>=6000){const result=check.result();micCheck.current=result;setMicQuality(result.message+' SNR ước lượng '+result.snrDb+' dB.');void stopMeter();return;}
      meterFrame.current=requestAnimationFrame(read)};read();
    }catch(e){if(token!==meterSession.current)return;await stopMeter();setMicPermission(microphoneError(e));notify(microphoneError(e))}
  }
  async function checkLocal(){try{const h=await localHealth();setLocalStatus(`${h.status==='ready'?'Sẵn sàng':'Đang khởi tạo / lỗi'} · ${h.model} · CPU · vi-VN${h.error?' · '+h.error:''}`)}catch{setLocalStatus('Chưa kết nối dịch vụ. Mở lối tắt Super Prompter để tự khởi động backend trên máy này.')}}
  async function discoverMics(){if(!WEB_BUILD)void checkLocal();try{const permission=await navigator.permissions.query({name:'microphone' as PermissionName});setMicPermission({granted:'Đã cấp quyền micro',denied:'Quyền micro bị từ chối',prompt:'Chưa cấp quyền · nhấn Kiểm tra micro'}[permission.state])}catch{}try{setMics((await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput'))}catch{notify('Không lấy được danh sách micro.')}}
  async function downloadDiagnostics(){try{const report=await collectDiagnosticReport({events:diagnosticRows.current,phase:speechPhase,engine:activeEngine,explicitMicrophone:!!prefs.mic,microphoneTestActive:testing});const url=URL.createObjectURL(new Blob([JSON.stringify({...report,latency:latency.current.summary(),microphone_quality:micCheck.current},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='Super-Prompter-chan-doan-'+APP_VERSION+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch{notify('Không tạo được báo cáo. Thử lại khi backend đã mở.')}}
  function onScroll(){clearTimeout(scrollTimer.current);scrollTimer.current=window.setTimeout(()=>{if(target.current!==null||speechPath.current)return;const box=scroller.current;if(!box)return;const nodes=reader.current?.querySelectorAll<HTMLElement>('[data-segment]');let nearest=0,distance=Infinity;nodes?.forEach((node,i)=>{const d=Math.abs(node.offsetTop-box.scrollTop-box.clientHeight*state.current.prefs.anchor/100);if(d<distance){nearest=i;distance=d}});if(nearest!==tracker.current.position){revision.current++;tracker.current.reset(nearest);setPosition(nearest)}},100)}
  function openLocalLibrary(){
    setLinked(null);
    setView('library');
    choose(localScripts[0]?.id||'');
  }
  async function copyToAccount(){
    if(!current)return;
    const id=await library.write('create',undefined,{title:current.title,script:current.content});
    if(id)choose(id);
  }
  const words=formatted.plain.trim().split(/\s+/).filter(Boolean).length;
  return <div className={`app ${hidden?'focus-mode':''} ${view==='prompter'&&!developerTools?'reading-mode':''}`}>
    <aside className="sidebar">
      <a href="#" className="brand" onClick={e=>{e.preventDefault();setView('prompter')}}><span className="brand-icon"><AudioLines size={23}/></span><span>Super<span className="brand-light">Prompter</span><small>KHÔNG BỎ LỠ NHỊP NÓI</small></span></a>
      <button className="new-script" onClick={()=>void add()}><Plus size={19}/> Kịch bản mới</button>
      <nav><button className={view==='prompter'?'selected':''} onClick={()=>setView('prompter')}><Monitor size={19}/>Trình nhắc chữ<span className="nav-tag">LIVE</span></button><button className={view==='library'?'selected':''} onClick={()=>{stop();setView('library')}}><FolderOpen size={19}/>Thư viện kịch bản<span className="count">{scripts.length}</span></button></nav>
      <div className="sidebar-label">KỊCH BẢN CỦA BẠN <button aria-label="Nhập tệp" onClick={()=>importRef.current?.click()}><Upload size={15}/></button></div>
      <div className="script-list">{scripts.map(s=><button key={s.id} className={`script-item ${s.id===selected?'selected':''}`} onClick={()=>choose(s.id)}><FileText size={17}/><span>{s.title}<small>{s.content.trim().split(/\s+/).filter(Boolean).length} từ · {new Date(s.updated).toLocaleDateString('vi-VN')}</small></span></button>)}</div>
      <div className="device-card"><div><Monitor size={18}/><strong>Surface Pro 7 · thiết bị đích</strong></div><p>Lật chữ để đọc trên<br/>Desview TP150.</p><button onClick={()=>{pref('mirror',true);setView('prompter')}}>Thiết lập nhắc chữ <SlidersHorizontal size={15}/></button></div>
      <div className="sidebar-bottom"><button onClick={()=>{setSettings(true);void discoverMics()}}><Settings2 size={18}/>Cài đặt</button><button onClick={()=>setHelp(true)}><HelpCircle size={18}/>Hướng dẫn sử dụng</button><p><span className="local-dot"/> Dữ liệu lưu trên thiết bị <span>v{APP_VERSION}</span></p></div>
    </aside>
    <main>
      <header className="topbar"><div><span className="breadcrumb">Không gian làm việc</span><ChevronRight size={15}/><strong>{view==='prompter'?'Trình nhắc chữ':'Thư viện kịch bản'}</strong></div><div>{WEB_BUILD&&<button className="secondary" onClick={()=>setAccount(value=>!value)}>Tài khoản</button>}<span className="connection"><span className={online?'local-dot':'offline-dot'}/>{online?'Có kết nối mạng':'Đang ngoại tuyến'}</span><IconButton label="Hướng dẫn" onClick={()=>setHelp(true)}><HelpCircle size={19}/></IconButton></div></header>
      {WEB_BUILD&&(account||linked)&&<section className="cloud-box">
        {linked&&<p role="status">{library.user
          ? 'Kịch bản chưa có trong thư viện tài khoản này. Hãy đồng bộ lại nếu vừa gửi.'
          : 'Đăng nhập cùng tài khoản Super Content để mở kịch bản.'}</p>}
        <CloudAccount user={library.user} status={library.status} refresh={()=>library.user&&void library.refresh(library.user.id)}/>
        {linked&&<button className="secondary" onClick={openLocalLibrary}>Mở thư viện trên thiết bị</button>}
      </section>}
      <div className="workspace-heading"><div><div className="eyebrow">{view==='prompter'?'KHÔNG GIAN SÁNG TẠO CỦA BẠN':'MỌI Ý TƯỞNG, MỘT NƠI LƯU GIỮ'}</div><h1>{view==='prompter'?'Tự tin trong từng lời nói.':'Thư viện kịch bản'}</h1><p>{view==='prompter'?'Tập trung vào câu chuyện. Để Super Prompter theo nhịp của bạn.':'Viết, sắp xếp và sẵn sàng cho lần ghi hình tiếp theo.'}</p></div><button className="secondary" onClick={()=>{if(view==='prompter'){stop();setView('library')}else importRef.current?.click()}}>{view==='prompter'?<FileText size={17}/>:<Upload size={17}/>} {view==='prompter'?'Chỉnh sửa kịch bản':'Nhập kịch bản'}</button></div>
      {view==='prompter'?<>
      <section className="prompter-card">
        <div className="reader-heading"><div><span className="file-badge"><FileText size={19}/></span><span><strong>{current?.title||'Chưa có kịch bản'}</strong><small>{words} từ <span>·</span> Khoảng {Math.max(1,Math.ceil(words/150))} phút đọc</small></span></div><div><span className={`mode-badge ${running?'listening':''}`}><span/>{running?'ĐANG CHẠY':'SẴN SÀNG'}</span><IconButton label="Về đầu kịch bản" onClick={()=>{manual(0);setElapsed(0)}}><RotateCcw size={17}/></IconButton><IconButton label="Ẩn thanh công cụ" onClick={()=>setHidden(true)}><EyeOff size={18}/></IconButton></div></div>
        <div className="stage" style={{background:prefs.background}}>
          <div className="reading-guide" style={{top:`${prefs.anchor}%`}}><span/><i/></div>
          <div className="stage-caption"><span>{prefs.mirror?'ĐÃ LẬT CHỮ · DESVIEW TP150':'VÙNG NHẮC CHỮ'}</span><button onClick={()=>manual(0)}>Về đầu</button></div>
          <div className="reader-scroll" ref={scroller} onScroll={onScroll} onWheel={()=>{target.current=null;releaseMotion();revision.current++}} onTouchStart={()=>{target.current=null;releaseMotion();revision.current++}}>
            <div ref={reader} data-testid="reader" className="reader-text" style={{fontSize:`${prefs.font}px`,lineHeight:prefs.line,width:`${prefs.width}%`,color:prefs.color,filter:`brightness(${prefs.brightness}%)`,transform:prefs.mirror?'scaleX(-1)':'none',paddingTop:`calc(var(--stage-height) * ${prefs.anchor/100})`} as CSSProperties}>
              {segments.map((s,i)=><p key={s.id} data-segment={i} className={i===position?'current':i<position?'past':''} onClick={()=>manual(i)} title="Nhấn để đồng bộ vị trí đọc">{spans(formatted,s.displayStart,s.end).map((part,j)=>part.bold?<strong key={j}>{part.text}</strong>:<span key={j}>{part.text}</span>)}</p>)}
              {!segments.length&&<p className="empty-reader">Thêm kịch bản để bắt đầu câu chuyện của bạn.</p>}
            </div>
          </div>
          <div className="stage-footer"><span><Keyboard size={14}/> Space: bắt đầu / dừng <span>·</span> H: ẩn công cụ</span><span>{String(Math.floor(elapsed/60)).padStart(2,'0')}:{String(elapsed%60).padStart(2,'0')}</span></div>
        </div>
        <div className="reader-controls">
          <button className={`play-button ${running?'is-running':''}`} onClick={()=>void toggle()}>{running?<Pause size={19} fill="currentColor"/>:<Play size={19} fill="currentColor"/>}{running?'Tạm dừng':'Bắt đầu'}<kbd>{prefs.keys.toggle}</kbd></button>
          <div className="control-group"><label>Chế độ đọc</label><div className="select-wrap"><AudioLines size={17}/><select aria-label="Chế độ đọc" value={mode} onChange={e=>changeMode(e.target.value as Mode)}><option value="voice">NHẮC CHỮ THÔNG MINH</option><option value="auto">Theo tốc độ</option><option value="manual">Thủ công</option></select><ChevronDown size={14}/></div></div>
          <div className="control-group speed"><label>Tốc độ <b>{prefs.speed} px/s</b></label><div><button aria-label="Giảm tốc độ" onClick={()=>perform('slower')}><Minus size={14}/></button><input type="range" aria-label="Tốc độ" min="5" max="150" value={prefs.speed} onChange={e=>pref('speed',+e.target.value)}/><button aria-label="Tăng tốc độ" onClick={()=>perform('faster')}><Plus size={14}/></button></div></div>
          <div className="control-group font-control"><label>Cỡ chữ</label><div><button aria-label="Giảm cỡ chữ" onClick={()=>pref('font',Math.max(24,prefs.font-2))}><Minus size={14}/></button><span>{prefs.font}</span><button aria-label="Tăng cỡ chữ" onClick={()=>pref('font',Math.min(100,prefs.font+2))}><Plus size={14}/></button></div></div>
          <div className="control-tools"><button className="secondary" onClick={()=>{stop();setView('library')}}><FolderOpen size={17}/>Thư viện</button><IconButton label="Lật chữ" active={prefs.mirror} onClick={()=>pref('mirror',!prefs.mirror)}><FlipHorizontal2 size={20}/></IconButton><IconButton label="Toàn màn hình" onClick={()=>void fullScreen()}><Maximize2 size={20}/></IconButton><IconButton label="Cài đặt trình nhắc chữ" onClick={()=>{setSettings(true);void discoverMics()}}><SlidersHorizontal size={20}/></IconButton></div>
        </div>
        <div className="reader-status" role="status">{mode==='voice'?speechPhaseLabels[speechPhase]:mode==='auto'?'Theo tốc độ':'Thủ công'} · {running&&fallbackActive?'Dự phòng miễn phí · có thể chậm hơn · ':''}{running||speechPhase==='error'?status:aiLoading?aiStatus:aiReady?'Sẵn sàng · hiểu cách diễn đạt lại':'NHẮC CHỮ THÔNG MINH'}</div><div className="reading-progress"><div style={{width:`${segments.length?Math.round((position+1)/segments.length*100):0}%`}}/></div>
      </section>
      {showLatency&&<details className="cloud-box latency-panel" open>
        <summary>Độ trễ khi đọc · {activeEngine}</summary>
        <p>Câu {position+1} · Tin cậy {decision?Math.round(decision.confidence*100)+'%':'—'} · Đang chờ {queuedAudio.current} ASR · {Number(!!latest.current)} ngữ nghĩa</p>
        <table><thead><tr><th>Chặng</th><th>Mẫu</th><th>p50</th><th>p95</th></tr></thead>
          <tbody>{latency.current.summary().map(row=><tr key={row.kind}><td>{latencyLabels[row.kind]}{row.kind==='velocityDelta'?'':' (ms)'}</td><td>{row.n}</td><td>{row.p50}</td><td>{row.p95}</td></tr>)}</tbody>
        </table>
        <p>CPU và RAM của tiến trình không đo được đáng tin cậy từ trang web.</p>
      </details>}
      <div className="insights-grid"><section className="voice-panel"><div className="panel-title"><span className="blue-icon"><Mic size={18}/></span><strong>Theo nhịp giọng nói</strong><span className="language">VIETNAMESE · vi-VN</span></div><div className="recognition-phase" data-phase={speechPhase}><strong>{speechPhaseLabels[speechPhase]}</strong><span>{activeEngine}</span></div><p className="speech-status" role="status">{status}</p><button className="secondary" onClick={()=>void downloadDiagnostics()}>Xuất báo cáo chẩn đoán</button><div className="transcript">{transcript?`“${transcript}”`:'Lời nói được nhận diện sẽ xuất hiện ở đây.'}</div><div className="voice-panel-bottom"><span className="wave-bars">{[9,17,12,23,15,21,9].map((n,i)=><i key={i} style={{height:n,opacity:running&&mode==='voice'?1:.3}}/>)}</span><span>{decision?`${decision.reason} · ${Math.round(decision.confidence*100)}%`:'Micro chỉ bật khi bạn bắt đầu chế độ giọng nói.'}</span></div></section>
      <section className="ai-panel"><div className="panel-title"><span className="blue-icon"><Sparkles size={18}/></span><strong>Hiểu ý, theo đúng đoạn</strong><span className="beta">AI</span></div><p>{aiReady?'Mô hình đa ngôn ngữ đã sẵn sàng để hỗ trợ câu diễn đạt lại.':'Mô hình đã tích hợp. Bật AI để cho phép tải lần đầu khoảng 135 MB; các lần sau dùng bộ nhớ đệm hoặc mô hình có sẵn trên máy.'}</p><div className="ai-bottom"><span>{aiStatus}</span><button disabled={aiLoading||!segments.length} onClick={()=>void loadAI()}>{aiLoading?(progress===null?'Đang chuẩn bị…':`${progress}%`):aiReady?'Lập chỉ mục lại':'Bật AI ngữ nghĩa'}</button></div></section></div>
      <div className="privacy-foot"><Check size={14}/><span>Kịch bản lưu cục bộ. Web Speech có thể xử lý âm thanh trực tuyến.</span><span>Câu {segments.length?position+1:0} / {segments.length}</span></div>
      </>:<section className="library-layout"><div className="library-list">{WEB_BUILD&&cloud&&<button className="secondary" onClick={()=>setAccount(true)}>{library.user?'Tài khoản và đồng bộ':'Đăng nhập đồng bộ'}</button>}<label className="search"><Search size={17}/><input placeholder="Tìm kịch bản…" value={query} onChange={e=>setQuery(e.target.value)}/></label><div className="library-actions"><button onClick={()=>void add()}><Plus size={16}/>Tạo mới</button><button onClick={()=>void paste()}><Clipboard size={16}/>Dán nội dung</button></div>{scripts.filter(s=>s.title.toLowerCase().includes(query.toLowerCase())).map(s=><button className={`library-item ${s.id===selected?'selected':''}`} key={s.id} onClick={()=>{setLinked(null);choose(s.id)}}><FileText size={20}/><span><strong>{s.title}</strong><small>{library.rows.some(row=>row.id===s.id)?'Tài khoản · ':''}{s.content.slice(0,85)||'Chưa có nội dung'}</small></span></button>)}</div><div className="editor">{current?<><div className="editor-top"><input disabled={!!cloudRow&&library.busy} aria-label="Tên kịch bản" value={current.title} onChange={e=>edit({title:e.target.value})}/><IconButton label="Xuất TXT" onClick={download}><Download size={18}/></IconButton><IconButton label="Xóa kịch bản" onClick={()=>void remove()}><Trash2 size={18}/></IconButton></div><Suspense fallback={<p>Đang mở trình chỉnh sửa…</p>}><ScriptEditor key={current.id} disabled={!!cloudRow&&library.busy} value={current.content} onChange={content=>edit({content})}/></Suspense>{cloudRow&&<div className="cloud-box">
        <p role="status">{library.status}{draft?' Bản sửa đang lưu trên thiết bị.':''}</p>
        {draft&&<div className="cloud-actions">
          <button className="secondary" disabled={library.busy} onClick={()=>void library.write('save',cloudRow)}>Lưu lên tài khoản</button>
          <button className="secondary" disabled={library.busy} onClick={()=>{if(confirm('Bỏ bản sửa trên thiết bị này?'))library.discard(cloudRow)}}>Bỏ bản sửa</button>
          <button className="secondary" disabled={library.busy} onClick={()=>void add(current.content,current.title+' (bản sao)')}>Lưu bản sao trên thiết bị</button>
        </div>}
        {cloudRow.pending_script!==null&&<div>
          <details><summary>Bản gửi mới từ Super Content · phiên bản {cloudRow.source_revision}</summary>
            <strong>{cloudRow.pending_title}</strong><pre>{cloudRow.pending_script}</pre>
          </details>
          <div className="cloud-actions">
            <button className="secondary" disabled={library.busy||!!draft} onClick={()=>{if(confirm('Thay tiêu đề và nội dung đang dùng bằng bản Super Content?'))void library.write('apply',cloudRow)}}>Áp dụng bản mới</button>
            <button className="secondary" disabled={library.busy||!!draft} onClick={()=>void library.write('keep',cloudRow)}>Giữ bản đang dùng</button>
          </div>
        </div>}
      </div>}
      {!cloudRow&&library.user&&<div className="cloud-box"><button className="secondary" disabled={library.busy} onClick={()=>void copyToAccount()}>Tạo bản đồng bộ</button><p role="status">{library.status}</p></div>}
      <div className="editor-bottom"><span>{cloudRow?'Thư viện tài khoản':storageStatus} · {words} từ</span><button className="primary" onClick={()=>setView('prompter')}><Play size={16}/>Mở trình nhắc chữ</button></div></>:<div className="empty-state"><BookOpen size={36}/><h2>Câu chuyện mới bắt đầu từ đây.</h2><button className="primary" onClick={()=>void add()}>Tạo kịch bản</button></div>}</div></section>}
    </main>
    <input hidden ref={importRef} type="file" accept=".txt,.md,.markdown,text/plain,text/markdown" onChange={async e=>{const file=e.target.files?.[0];if(file){if(file.size>2_000_000){notify('Vui lòng nhập tệp nhỏ hơn 2 MB.');return}try{await add(await file.text(),file.name.replace(/\.(txt|md|markdown)$/i,''))}catch{notify('Không đọc được tệp.')}}e.target.value=''}}/>
    {running&&(hidden||settings||help)&&<button className="emergency-pause" onClick={()=>{stop();setStatus('Đã tạm dừng')}}><Pause size={18}/>Tạm dừng <kbd>{prefs.keys.toggle}</kbd></button>}{hidden&&<button className="exit-focus secondary" onClick={()=>setHidden(false)}><EyeOff size={18}/>Hiện công cụ <kbd>H</kbd></button>}
    {notice&&<div className="toast" role="alert"><span>{notice}</span><IconButton label="Đóng thông báo" onClick={()=>setNotice('')}><X size={17}/></IconButton></div>}
    {settings&&<div className="overlay" onClick={()=>{setSettings(false);stopMeter();setBinding(null)}}><section className="settings-drawer" role="dialog" aria-modal="true" aria-label="Cài đặt" onClick={e=>e.stopPropagation()}><div className="drawer-heading"><div><span className="eyebrow">CÁ NHÂN HÓA TRẢI NGHIỆM</span><h2>Cài đặt trình nhắc chữ</h2></div><IconButton label="Đóng cài đặt" onClick={()=>{setSettings(false);stopMeter();setBinding(null)}}><X size={21}/></IconButton></div>
      {recording?<p className="hint">Nhắc chữ thông minh dùng chung micro ghi hình. Đổi micro trong phần chuẩn bị quay.</p>:<>      <h3><Mic size={18}/>Micro & nhận diện</h3><label className="field-label">Cách đọc<select aria-label="Cách đọc" value={mode} onChange={event=>changeMode(event.target.value as Mode)}><option value="voice">NHẮC CHỮ THÔNG MINH</option><option value="auto">Theo tốc độ · không cần AI</option><option value="manual">Thủ công</option></select></label><label className="field-label">Micro nhận diện & kiểm tra<select aria-label="Micro nhận diện & kiểm tra" value={prefs.mic} onChange={e=>{void stopMeter();if(state.current.running&&state.current.mode==='voice'){stop();setStatus('Đã đổi micro · nhấn Bắt đầu để dùng thiết bị mới')}micCheck.current=undefined;setMicQuality('Đã đổi micro · kiểm tra lại tín hiệu trước khi quay');pref('mic',e.target.value)}}><option value="">Micro mặc định của Windows</option>{mics.map((d,i)=><option key={d.deviceId||i} value={d.deviceId}>{d.label||`Micro ${i+1}`}</option>)}</select></label><div className="meter-row"><button className="secondary" onClick={()=>void testMic()}><Volume2 size={16}/>{testing||micPending?'Dừng kiểm tra':'Kiểm tra micro'}</button><div className="meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level)} aria-label="Mức tín hiệu micro"><i style={{width:`${level}%`}}/></div></div><p className="hint" role="status" aria-label="Trạng thái quyền micro">{micPermission}<br/>Thiết bị: {micName}{testing?` · Tín hiệu ${Math.round(level)}%`:''}</p><p className="hint">{micQuality}</p><p className="hint">Kiểm tra gồm 2 giây yên lặng và 4 giây nói bình thường. Chọn DJI Mic hoặc micro ngoài trong danh sách nếu có. Không đổi thiết bị khi đang quay. Thiết bị được giữ trong suốt lượt đọc. Kiểm tra micro sẽ tạm dừng nhận diện để tránh hai phiên cùng thu.</p><div className="info-box">Giọng nói và đối sánh được xử lý trên thiết bị sau khi tải mô hình. Không tự gửi audio sang dịch vụ trả phí. Nếu tín hiệu ở 1,5 mét quá yếu hoặc nhiễu, cần đặt micro gần người nói hơn.</div>
</>}
      <div className="info-box"><strong>NHẮC CHỮ THÔNG MINH</strong><p>Tự chuẩn bị nhận diện và đối sánh trên thiết bị. Không dùng API trả phí. Tải đầu khoảng 77 MB cho giọng nói và 135 MB cho hiểu ý; lần sau dùng cache. Hiệu suất Surface cần kiểm tra thực tế.</p><a href={import.meta.env.BASE_URL+'AI-NOTICES.txt'} target="_blank" rel="noreferrer">Giấy phép và nguồn AI</a></div>{!recording&&<details className="advanced-settings"><summary>Chẩn đoán nâng cao</summary>{developerTools&&<><label className="field-label">Bộ nhận diện<select aria-label="Bộ nhận diện" value={overrideEngine} onChange={e=>{stop();setOverrideEngine(e.target.value);setStatus('Đã đổi bộ nhận diện · nhấn Bắt đầu khi sẵn sàng')}}>{!WEB_BUILD&&<option value="auto">Tự động: Chrome → Windows cục bộ</option>}<option value="smart">NHẮC CHỮ THÔNG MINH</option><option value="vi68">Sherpa Việt INT8 · Apache-2.0</option><option value="stream">Sherpa streaming Việt · Apache-2.0</option><option value="vosk">Vosk Việt · streaming dự phòng</option><option value="browser">Chrome Web Speech · vi-VN</option><option value="browser-device">Chrome trên thiết bị · vi-VN</option>{SHERPA_PREVIEW&&<option value="sherpa">Sherpa tiếng Việt 30M · bản thử máy bàn</option>}{DEEPGRAM_TRIAL&&<option value="deepgram">Deepgram Nova-3 · phép thử có giới hạn</option>}{WEB_BUILD&&<><option value="sherpa-web">Sherpa Việt 30M trên thiết bị · đánh giá</option><option value="whisper-base">Whisper Base trên thiết bị · thử nghiệm</option><option value="whisper">Whisper Tiny trên thiết bị · thử nghiệm</option></>}{!WEB_BUILD&&<option value="local">Windows cục bộ · faster-whisper · CPU</option>}</select></label><p className="hint">Lựa chọn thử nghiệm chỉ có hiệu lực trong phiên này. Sherpa Việt chỉ đánh giá phi thương mại, không phải mặc định.</p></>}<label className="field-label">Xử lý micro<select value={prefs.audioProfile} onChange={event=>{stop();pref('audioProfile',event.target.value as AudioProfile)}}><option value="speech">Giọng nói · AGC và giảm nhiễu nếu hỗ trợ</option><option value="raw">Tín hiệu gốc · so sánh khi kiểm tra micro</option></select></label></details>}<details className="diagnostic-log"><summary>Nhật ký chẩn đoán nhận diện ({diagnostics.length} sự kiện)</summary><button className="secondary" onClick={downloadDiagnostics}><Download size={15}/>Xuất báo cáo chẩn đoán</button><pre>{diagnostics.map(d=>`${d.time.slice(11,23)} ${d.event}${d.code?' ['+d.code+']':''}${d.detail?' · '+d.detail:''}`).join('\n')||'Chưa có sự kiện. Nhấn Bắt đầu để kiểm tra.'}</pre></details>
      {!WEB_BUILD&&<LocalSetup beforeChange={()=>{stop();setStatus('Đã tạm dừng để thiết lập / đo tốc độ cục bộ')}} onChanged={()=>void checkLocal()}/>}
      <label><input type="checkbox" checked={showLatency} onChange={e=>setShowLatency(e.target.checked)}/> Hiện bảng đo độ trễ</label>
      <details className="advanced-settings"><summary>Hiểu ý và độ trễ · nâng cao</summary><h3><Sparkles size={18}/>Theo dõi thông minh</h3><Range label="Ngưỡng tin cậy" value={prefs.threshold} min={.55} max={.95} step={.01} onChange={v=>pref('threshold',v)}/><p className="hint">Ngưỡng cao giúp hạn chế nhảy sai. Chỉ tìm trong 1 câu trước và 3 câu tiếp theo. Nhấn vào câu để đồng bộ lại bất cứ lúc nào.</p><button className="secondary" disabled={aiLoading} onClick={()=>void loadAI()}><Download size={16}/>{aiLoading?'Đang tải AI…':'Tải / khởi tạo AI ngữ nghĩa'}</button><p className="hint">{aiStatus}. Tải lần đầu từ Hugging Face: dự trù khoảng 120–150 MB và bộ nhớ vài trăm MB. Tiến trình hiển thị theo từng tệp. Xử lý ngữ nghĩa trên thiết bị sau khi tải; chỉnh kịch bản chỉ lập chỉ mục lại, giữ mô hình đang nạp.</p>
      </details><h3><SlidersHorizontal size={18}/>Hiển thị & chuyển động</h3><Range label="Cỡ chữ mặc định" value={prefs.font} min={24} max={100} suffix=" px" onChange={v=>pref('font',v)}/><Range label="Khoảng cách dòng" value={prefs.line} min={1.2} max={2.4} step={.1} onChange={v=>pref('line',v)}/><Range label="Độ rộng văn bản" value={prefs.width} min={40} max={94} suffix="%" onChange={v=>pref('width',v)}/><Range label="Vị trí dòng đang đọc" value={prefs.anchor} min={recording?8:20} max={recording?55:65} suffix="%" onChange={v=>pref('anchor',v)}/><Range label="Độ êm chuyển động" value={prefs.smoothing} min={100} max={1200} step={50} suffix=" ms" onChange={v=>pref('smoothing',v)}/><Range label="Độ sáng văn bản" value={prefs.brightness} min={30} max={100} suffix="%" onChange={v=>pref('brightness',v)}/><div className="color-row"><label>Màu nền<input type="color" value={prefs.background} onChange={e=>pref('background',e.target.value)}/></label><label>Màu chữ<input type="color" value={prefs.color} onChange={e=>pref('color',e.target.value)}/></label></div>{!recording&&<label className="switch-row"><span>Lật ngang cho Desview TP150</span><input type="checkbox" checked={prefs.mirror} onChange={e=>pref('mirror',e.target.checked)}/></label>}
      <h3><Keyboard size={18}/>Bàn phím & điều khiển Bluetooth</h3><p className="hint">Kết nối remote trong Windows, chọn một chức năng rồi nhấn nút trên remote. Chỉ hỗ trợ các nút tạo KeyboardEvent. Esc để hủy gán.</p><div className="key-mapping">{(Object.keys(actionNames) as Action[]).map(a=><div key={a}><span>{actionNames[a]}</span><button className={binding===a?'recording':''} onClick={()=>setBinding(a)}>{binding===a?'Nhấn phím…':prefs.keys[a]}</button></div>)}</div><p className="hint">{'hid' in navigator?'Chrome có WebHID, nhưng chưa có bộ ánh xạ báo cáo riêng cho TP150.':'Trình duyệt này không cung cấp WebHID.'} Nếu không ghi nhận được phím, dùng bàn phím Surface. Không cam kết mọi remote Bluetooth tương thích.</p><button className="secondary" onClick={()=>setPrefs(defaults)}><RotateCcw size={16}/>Khôi phục cài đặt mặc định</button>
    </section></div>}
    {help&&<div className="overlay" onClick={()=>setHelp(false)}><section className="help-dialog" role="dialog" aria-modal="true" aria-label="Hướng dẫn sử dụng" onClick={e=>e.stopPropagation()}><div className="drawer-heading"><h2>Sẵn sàng cho lần ghi hình tiếp theo.</h2><IconButton label="Đóng hướng dẫn" onClick={()=>setHelp(false)}><X size={21}/></IconButton></div><ol><li><strong>Thêm câu chuyện của bạn.</strong> Tạo kịch bản, dán nội dung hoặc nhập TXT / Markdown. Nội dung tự lưu trên thiết bị.</li><li><strong>Chọn cách đọc.</strong> Nhắc chữ thông minh tự chuẩn bị nhận diện và hiểu ý. Có thể dùng tốc độ cố định / thủ công trong Cài đặt khi chưa tải xong.</li><li><strong>Thiết lập khung nhìn.</strong> Lật chữ khi dùng TP150. Chỉnh cỡ chữ, dòng đọc và toàn màn hình cho Surface.</li><li><strong>Bắt đầu và đồng bộ.</strong> Nhấn Bắt đầu, cho phép micro và chờ trạng thái Đang nghe. Space hoặc phím đã gán để dừng; Esc dừng và hiện công cụ. Nhấn vào câu để đồng bộ lại.</li></ol><div className="info-box">AI có thể hiểu sai hoặc chờ từ phân biệt. Cần mạng tải mô hình lần đầu; xử lý chính trên thiết bị. Chưa xác minh micro Surface ở 1,5 mét và remote TP150 trên phần cứng thật. Không tự kích hoạt API trả phí.</div><p className="hint">Cài lên Windows: mở bằng Chrome → menu ⋮ → Truyền, lưu và chia sẻ → Cài đặt trang dưới dạng ứng dụng (nếu có). Sao lưu kịch bản bằng nút Xuất TXT trong thư viện.</p></section></div>}
  </div>;
}
