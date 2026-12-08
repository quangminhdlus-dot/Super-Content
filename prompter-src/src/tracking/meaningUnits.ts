/** Bounded clause views help long sentences without changing display sentence IDs. */
export function meaningUnits(text:string){
  const words=text.trim().split(/\s+/);if(words.length<=36)return [text];
  let clauses=text.split(/[,;:]\s+/).map(part=>part.trim()).filter(part=>part.split(/\s+/).length>=5);
  if(clauses.length<2||clauses.some(part=>part.split(/\s+/).length>48)){
    clauses=[];for(let offset=0;offset<words.length;offset+=28)clauses.push(words.slice(offset,offset+36).join(' '));
  }
  // Full-sentence vector plus at most six excerpts. Memory/CPU stay bounded on 8 GB.
  if(clauses.length>6)clauses=[...clauses.slice(0,5),clauses.at(-1)!];
  return [...new Set([text,...clauses])];
}
