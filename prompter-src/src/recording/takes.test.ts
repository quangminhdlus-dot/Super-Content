import 'fake-indexeddb/auto';
import {expect,it} from 'vitest';
import type {Draft} from './drafts';
import {assignTakes} from './takes';

const clip = (owner:string,contentId:string,id:string,created:string):Draft =>
  ({owner,contentId,id,created,mime:'video/mp4',chunks:1,bytes:1024,seconds:5,complete:true,settings:{},audio:{},videoBitrate:0,audioBitrate:0});

it('recovers older numbers by timestamp and holds the recovered title on rename', async () => {
  const old = clip('user','story','first','2026-11-23');
  const recent = clip('user','story','second','2026-11-24');
  expect(await assignTakes('user',[recent,old],{story:'Tên khôi phục'},'story')).toBe(3);
  expect([old.take,recent.take]).toEqual([1,2]);
  const reloaded = clip('user','story','first','2026-11-23');
  expect(await assignTakes('user',[reloaded],{story:'Đổi tên'},'story')).toBe(4);
  expect(reloaded.title).toBe('Tên khôi phục');
  expect(reloaded.take).toBe(1);
});

it('keeps numbers unique across concurrent allocations and isolates accounts and scripts', async () => {
  const assigned = await Promise.all(Array.from({length:6},()=>assignTakes('parallel',[],{},'script')));
  expect(assigned.sort()).toEqual([1,2,3,4,5,6]);
  expect(await assignTakes('another',[],{},'script')).toBe(1);
  expect(await assignTakes('parallel',[],{},'another')).toBe(1);
});
