export type Segment = { id: number; text: string; start: number; end: number };
export function segmentScript(text: string): Segment[] {
  const parts: Segment[] = [];
  const re = /[^\n.!?。]+(?:[.!?。]+|$)/gm;
  for (const m of text.matchAll(re)) {
    const trimmed = m[0].trim();
    if (trimmed) {
      const start=m.index!+m[0].indexOf(trimmed);
      parts.push({id:parts.length,text:trimmed,start,end:start+trimmed.length});
    }
  }
  return parts;
}
export function normalize(text: string): string {
  return text.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim();
}
export function lexical(a: string,b: string): number {
  const x = normalize(a).split(' ').filter(Boolean), y = normalize(b).split(' ').filter(Boolean);
  if (!x.length || !y.length) return 0;
  // Ordered token overlap tolerates ASR substitutions without losing sentence order.
  const rows = Array.from({length:x.length+1},()=>new Array<number>(y.length+1).fill(0));
  for(let i=1;i<=x.length;i++)for(let j=1;j<=y.length;j++)rows[i][j]=x[i-1]===y[j-1]?rows[i-1][j-1]+1:Math.max(rows[i-1][j],rows[i][j-1]);
  const ordered = 2*rows[x.length][y.length]/(x.length+y.length);
  const xs=new Set(x),ys=new Set(y); const overlap=[...xs].filter(t=>ys.has(t)).length;
  return .75*ordered+.25*(2*overlap/(xs.size+ys.size));
}
export function cosine(a:number[],b:number[]):number {
  let dot=0,aa=0,bb=0;for(let i=0;i<a.length;i++){dot+=a[i]*b[i];aa+=a[i]*a[i];bb+=b[i]*b[i]}
  return dot/(Math.sqrt(aa*bb)||1);
}
export type Decision = {index:number; confidence:number; accepted:boolean; reason:string};
export class Tracker {
  position=0;
  private candidate=-1;
  private confirmations=0;
  private lastEvidence='';
  private lastFinal='';
  reset(position=0){this.position=position;this.candidate=-1;this.confirmations=0;this.lastEvidence='';this.lastFinal=''}
  evaluate(text:string,final:boolean,segments:Segment[],semantic:Record<number,number>={},threshold=.72):Decision {
    const normal=normalize(text);
    const hold=(reason:string,confidence=0)=>({index:this.position,confidence,accepted:false,reason});
    if(normal.split(' ').length<3)return hold('Chờ thêm lời nói');
    if(normal===this.lastFinal)return hold('Câu đọc lặp lại');
    const scores=[];
    for(let i=Math.max(0,this.position-1);i<=Math.min(segments.length-1,this.position+3);i++){
      // Chrome can keep one hypothesis across sentence boundaries. Match its tail,
      // never an arbitrary old substring, so a completed prior sentence cannot drag us back.
      const tokens=normal.split(' '),targetLength=normalize(segments[i].text).split(' ').length;
      const tail=tokens.length>targetLength+3?tokens.slice(-targetLength).join(' '):text;
      const l=Math.max(lexical(text,segments[i].text),lexical(tail,segments[i].text)),s=semantic[i];
      // Cosine spans [-1,1], unlike lexical [0,1]. Align their scales, but gate
      // raw cosine >= .60 before it can contribute to a movement decision.
      const semanticEvidence=s===undefined||s<.60?0:(s+1)/2;
      const combined=Math.max(l,.78*semanticEvidence+.22*l);
      scores.push({index:i,score:combined-Math.max(0,i-this.position-1)*.035-(i<this.position?.025:0)});
    }
    scores.sort((a,b)=>b.score-a.score||Math.abs(a.index-this.position)-Math.abs(b.index-this.position));
    const best=scores[0];if(!best)return hold('Kịch bản trống');
    const margin=best.score-(scores[1]?.score||0);
    if(best.score<threshold||margin<.055){this.confirmations=0;return hold('Chưa đủ chắc chắn',best.score)}
    // Distinct hypotheses only: duplicate interim events cannot confirm themselves.
    if(this.candidate!==best.index){this.candidate=best.index;this.confirmations=1;this.lastEvidence=normal}
    else if(normal!==this.lastEvidence){this.confirmations++;this.lastEvidence=normal}
    if(!final&&this.confirmations<2)return hold('Đang xác nhận',best.score);
    if(final)this.lastFinal=normal;
    this.position=best.index;
    return {index:best.index,confidence:best.score,accepted:true,reason:best.index===0?'Đã đồng bộ':'Theo đúng ngữ cảnh'};
  }
}
