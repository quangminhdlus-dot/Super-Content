export type RecognitionTiming = {speechAt?:number; audioAt?:number};
export type LatencyKind = 'capture'|'buffer'|'firstBuffer'|'silence'|'queue'|'asr'|'firstText'|'updates'|'lexical'|'semantic'|'position'|'lineChange'|'paint'|'frame'|'motionFrame'|'velocityDelta'|'total'|'recent';

export class Latency {
  private values = new Map<LatencyKind,number[]>();
  record(kind:LatencyKind, ms:number) {
    if (!Number.isFinite(ms) || ms<0) return;
    const list=this.values.get(kind) ?? [];
    const limit=['frame','motionFrame','velocityDelta'].includes(kind)?600:12000;
    if(list.length>=limit) list.shift();
    list.push(ms);
    this.values.set(kind,list);
  }
  summary() {
    return [...this.values].map(([kind,values])=>{
      const ordered=[...values].sort((a,b)=>a-b);
      const n=ordered.length;
      const middle=(ordered[Math.floor((n-1)/2)]+ordered[Math.floor(n/2)])/2;
      return {kind,n,p50:Math.round(middle*10)/10,p95:Math.round(ordered[Math.ceil(n*.95)-1]*10)/10};
    });
  }
  clear(){this.values.clear();}
}
