import type {SpeechPhase} from '../recognition/browser';
export type RecordingBridge={stream?:MediaStream;context?:AudioContext;start?:()=>Promise<boolean>;stop?:()=>void;running?:boolean;phase?:SpeechPhase;status?:string;library?:()=>void;read?:()=>void;newScript?:()=>void;settings?:()=>void;account?:()=>void;title?:string;anchor?:(n:number)=>void};
