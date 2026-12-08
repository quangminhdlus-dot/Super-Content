import {expect,it} from 'vitest';
import {freeFallback,resolveEngine} from './policy';
it.each(['whisper-base','deepgram','sherpa-web','browser','browser-device'])('normal mode never restores technical choice %s',choice=>{
  expect(resolveEngine({web:true,developer:false,choice,preview:true,paidTrial:true})).toBe('vi68');
});
it('does not enable paid recognition even in diagnostics without its explicit trial gate',()=>{expect(resolveEngine({web:true,developer:true,choice:'deepgram',preview:false,paidTrial:false})).toBe('vi68');});
it('falls back once to a free recognizer; no loop or automatic slow Base',()=>{expect(freeFallback('vi68','browser-model')).toBe('vosk');expect(freeFallback('vosk','browser-model')).toBeUndefined();expect(freeFallback('vi68','NotAllowedError')).toBeUndefined();});
