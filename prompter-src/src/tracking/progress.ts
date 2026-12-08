import {normalize, type Segment} from './matcher';

export function indexWords(segments: Segment[]) {
  return segments.map(segment => normalize(segment.text).split(' ').filter(Boolean));
}

// A contiguous phrase gives a word position without waiting for the full sentence.
// Search near the reader, prefer the newest words and reject competing matches.
export function partialProgress(text: string, words: string[][], position: number) {
  const heard = normalize(text).split(' ').slice(-48);
  const candidates: {index:number; end:number; length:number; score:number}[] = [];
  for (let index=position; index<=position+2 && index<words.length; index++) {
    const script=words[index];
    let best: (typeof candidates)[number] | undefined;
    for (let i=0; i<heard.length; i++) {
      for (let j=0; j<script.length; j++) {
        let length=0;
        while (i+length<heard.length && j+length<script.length && heard[i+length]===script[j+length]) length++;
        const tail=heard.length-i-length;
        if (length<3 || tail>4) continue;
        const score=Math.min(length,7)-tail*.9-(index-position)*.2;
        if (!best || score>best.score) best={index,end:j+length,length,score};
      }
    }
    if (best) candidates.push(best);
  }
  candidates.sort((a,b)=>b.score-a.score);
  const first=candidates[0];
  if (!first || (candidates[1] && first.score-candidates[1].score<.85)) return;
  const count=words[first.index].length;
  // Short or mid-sentence matches can move within the current sentence.
  // Moving to another sentence needs a longer, distinctive phrase, near its start.
  const skipped=first.index-position;
  const start=first.end-first.length;
  const clearOpening=start===0&&first.length>=3&&count>=6;
  if (skipped===1 && !clearOpening && (first.length<Math.min(4,count) || (start>4&&first.length<6))) return;
  const strongMiddle=first.length>=8&&start<=8;
  if (skipped===2 && !strongMiddle && (first.length<Math.min(6,count) || start>3)) return;
  return {index:first.index, progress:first.end/count, confidence:Math.min(.96,.55+first.length*.055)};
}

export function predictedProgress(progress:number, rate:number, ageMs:number, speechAgeMs:number) {
  if (speechAgeMs>250 || ageMs<=0 || ageMs>=650) return progress+Math.min(.10,rate*.325*Math.min(1,Math.max(0,ageMs)/650));
  const elapsed=ageMs/1000;
  return progress+Math.min(.10,rate*elapsed*(1-elapsed/1.3));
}
