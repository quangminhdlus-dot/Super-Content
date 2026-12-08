import {openDB} from 'idb';
import type {Draft} from './drafts';

type Assignment = {take: number; title?: string};
type Counter = {last: number; recovered: Record<string, Assignment>};
type Titles = Record<string, string>;

const ledger = () => openDB('super-content-video-takes', 1, {
  upgrade(db) { db.createObjectStore('counters'); },
});

// All tabs serialize on the same transaction. Counters survive video deletion.
export async function assignTakes(owner: string, clips: Draft[], titles: Titles, next?: string) {
  const groups = new Map<string, Draft[]>();
  for (const clip of clips) {
    const id = clip.contentId;
    if (!id || clip.owner !== owner) continue;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(clip);
  }
  if (next && !groups.has(next)) groups.set(next, []);
  if (!groups.size) return;
  const db = await ledger();
  try {
    const tx = db.transaction('counters', 'readwrite');
    let allocated: number | undefined;
    for (const [id, items] of groups) {
      const key = [owner, id];
      const counter: Counter = await tx.store.get(key) ?? {last: 0, recovered: {}};
      for (const clip of items) if (clip.take) counter.last = Math.max(counter.last, clip.take);
      for (const clip of items.sort((a, b) => a.created.localeCompare(b.created) || a.id.localeCompare(b.id))) {
        if (clip.take) continue;
        const assignment = Object.hasOwn(counter.recovered, clip.id) ? counter.recovered[clip.id] :
          (counter.recovered[clip.id] = {take: ++counter.last, title: clip.title || (Object.hasOwn(titles,id) ? titles[id] : undefined)});
        clip.take = assignment.take;
        clip.title ||= assignment.title;
      }
      if (next === id) allocated = ++counter.last;
      await tx.store.put(counter, key);
    }
    await tx.done;
    return allocated;
  } finally {
    db.close();
  }
}

export async function forgetRecoveredTake(owner:string, contentId:string, videoId:string) {
  const db = await ledger();
  try {
    const tx = db.transaction('counters','readwrite');
    const key = [owner,contentId];
    const counter:Counter|undefined = await tx.store.get(key);
    if (counter && Object.hasOwn(counter.recovered,videoId)) {
      delete counter.recovered[videoId];
      await tx.store.put(counter,key);
    }
    await tx.done;
  } finally {
    db.close();
  }
}
