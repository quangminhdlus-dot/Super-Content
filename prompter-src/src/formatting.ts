import {parseFragment} from 'parse5';
import {segmentScript} from './tracking/matcher';

export type Emphasis={start:number;end:number};
export type FormattedScript={plain:string;bold:Emphasis[]};
/** Persistent format stays a string, so old scripts and the existing sync API remain valid. */
export function parseScript(source:string):FormattedScript {
  if(/<(?:p|div|strong|b|br|li)\b[^>]*>/i.test(source))source=htmlToMarkdown(source);
  let plain='';const bold:Emphasis[]=[];
  for(let i=0;i<source.length;){
    const marker=source.slice(i,i+2);
    if((marker==='**'||marker==='__')&&source.indexOf(marker,i+2)>i+2){
      const end=source.indexOf(marker,i+2),start=plain.length;
      plain+=source.slice(i+2,end);bold.push({start,end:plain.length});i=end+2;
    }else{plain+=source[i++];}
  }
  return {plain,bold};
}
export function formattedSegments(source:string){
  const parsed=parseScript(source);
  const prefixes:Array<{start:number;end:number}>=[];
  const speechPlain=parsed.plain.replace(/^(\s*(?:[-*•]\s+|\d+[.)]\s+))/gm,(match,_prefix,offset)=>{prefixes.push({start:offset,end:offset+match.length});return ' '.repeat(match.length);});
  const segments=segmentScript(speechPlain).map(segment=>({...segment,displayStart:prefixes.find(prefix=>prefix.end<=segment.start&&speechPlain.slice(prefix.end,segment.start).trim()==='')?.start??segment.start}));
  return { ...parsed,speechPlain,segments};
}
export function spans(parsed:FormattedScript,start=0,end=parsed.plain.length){
  const cuts=new Set([start,end]);
  for(const range of parsed.bold){if(range.end>start&&range.start<end){cuts.add(Math.max(start,range.start));cuts.add(Math.min(end,range.end));}}
  const points=[...cuts].sort((a,b)=>a-b);
  return points.slice(0,-1).map((at,index)=>({text:parsed.plain.slice(at,points[index+1]),bold:parsed.bold.some(range=>range.start<=at&&range.end>at)}));
}
type HtmlNode={nodeName:string;value?:string;tagName?:string;attrs?:Array<{name:string;value:string}>;childNodes?:HtmlNode[]};
const blocked=new Set(['script','style','iframe','object','embed','template','noscript','svg','math','img','audio','video','source','link','meta']);
/** parse5 builds data, never live DOM: pasted resources/events cannot execute or fetch. */
export function htmlToMarkdown(html:string,paragraphs=true){
  const root=parseFragment(html) as HtmlNode;
  function walk(node:HtmlNode,bold=false,number?:number):string {
    if(node.nodeName==='#text')return node.value||'';
    const tag=node.tagName||'';
    if(blocked.has(tag))return '';
    if(tag==='br')return '\n';
    const style=node.attrs?.find(a=>a.name==='style')?.value||'';
    const weight=style.match(/font-weight\s*:\s*(bold|[6-9]00)\b/i);
    const strong=tag==='b'||tag==='strong'||!!weight;
    let item=0;
    const children=(node.childNodes||[]).map(child=>walk(child,bold||strong,tag==='ol'&&child.tagName==='li'?++item:undefined)).join('');
    const text=strong&&!bold&&children.trim()?`**${children}**`:children;
    if(tag==='li')return (number===undefined?'• ':number+'. ')+text.replace(/\n+$/,'')+'\n';
    if(['p','div','blockquote','h1','h2','h3','h4','h5','h6','ul','ol'].includes(tag))return text+(tag==='p'&&paragraphs?'\n\n':'\n');
    return text;
  }
  return walk(root).replace(/\n+$/,'');
}
export function clipboardScript(html:string,plain:string){return html?htmlToMarkdown(html):plain;}
export function safeEditorHTML(source:string){
  const escape=(text:string)=>text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  return spans(parseScript(source)).map(span=>{
    const text=escape(span.text).replace(/\n/g,'<br>');return span.bold?'<strong>'+text+'</strong>':text;
  }).join('');
}
