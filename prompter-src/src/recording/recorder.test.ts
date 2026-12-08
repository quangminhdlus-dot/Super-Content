import {afterEach,expect,it,vi} from 'vitest';
import {VideoSession} from './recorder';
import {recordingMime} from './capture';
afterEach(()=>vi.unstubAllGlobals());
it('prefers compatible MP4 only when runtime really supports it',()=>{vi.stubGlobal('MediaRecorder',{isTypeSupported:(type:string)=>type==='video/webm;codecs=vp8,opus'});expect(recordingMime()).toBe('video/webm;codecs=vp8,opus');});
it('refuses recording before allocating any draft when local quota is low',async()=>{vi.stubGlobal('MediaRecorder',{isTypeSupported:()=>true});vi.stubGlobal('navigator',{storage:{estimate:async()=>({quota:200000000,usage:199000000})}});await expect(VideoSession.create({} as MediaStream,()=>{},()=>{})).rejects.toThrow('128 MB');});
