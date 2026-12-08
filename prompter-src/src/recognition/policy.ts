export type EngineKind='browser'|'browser-device'|'local'|'whisper'|'whisper-base'|'sherpa'|'sherpa-web'|'deepgram'|'vosk'|'stream'|'vi68';
export const SURFACE_TARGET={model:'Surface Pro 7',cpu:'Intel Core i5-1035G4',ramGB:8,os:'Windows 11 Pro x64',browser:'Chrome',distanceMetres:1.5,qualification:'desktop-only; physical Surface pending'};
export function resolveEngine(options:{web:boolean;developer:boolean;choice:string;preview:boolean;paidTrial:boolean}):EngineKind {
  const standard=options.web?'vi68':'local';
  if(!options.developer||options.choice==='smart')return standard;
  if(options.choice==='deepgram')return options.paidTrial?'deepgram':standard;
  if(options.choice==='sherpa')return options.preview?'sherpa':standard;
  const allowed=options.web?['vi68','stream','vosk','browser','browser-device','whisper','whisper-base','sherpa-web']:['local','browser','browser-device'];
  return allowed.includes(options.choice)?options.choice as EngineKind:standard;
}
export function freeFallback(kind:EngineKind,code?:string):EngineKind|undefined {
  return ['vi68','stream'].includes(kind)&&['browser-model','asr-overrun','browser-whisper','transcribe-timeout'].includes(code||'')?'vosk':undefined;
}
