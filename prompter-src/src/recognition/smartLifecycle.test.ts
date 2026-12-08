import {afterEach,expect,it,vi} from 'vitest';
import {LocalSpeech} from './localEngine';
afterEach(()=>vi.unstubAllGlobals());
function setup(){const getUserMedia=vi.fn();vi.stubGlobal('navigator',{mediaDevices:{getUserMedia}});const callbacks={result:vi.fn(),status:vi.fn(),fatal:vi.fn()};const model={name:'test free recognizer',load:vi.fn().mockResolvedValue(undefined),transcribe:vi.fn(),close:vi.fn()};return {getUserMedia,callbacks,model};}
it('stopping during browser model load never opens a late microphone',async()=>{
  const {getUserMedia,callbacks,model}=setup();let done!:()=>void;model.load.mockImplementation(()=>new Promise<void>(resolve=>done=resolve));
  const engine=new LocalSpeech(callbacks,'',model);const starting=engine.start();engine.stop();done();await starting;
  expect(getUserMedia).not.toHaveBeenCalled();expect(model.close).toHaveBeenCalled();expect(callbacks.fatal).not.toHaveBeenCalled();
});
it('a missing browser model releases resources before any microphone is requested',async()=>{const {getUserMedia,callbacks,model}=setup();model.load.mockRejectedValue(Error('offline'));await new LocalSpeech(callbacks,'',model).start();expect(model.close).toHaveBeenCalled();expect(getUserMedia).not.toHaveBeenCalled();expect(callbacks.fatal).toHaveBeenCalledWith('browser-model');});
it('stopping while the permission prompt is open releases the returned track',async()=>{
  const {getUserMedia,callbacks,model}=setup();let resolve!:(value:unknown)=>void;getUserMedia.mockImplementation(()=>new Promise(done=>resolve=done));
  const engine=new LocalSpeech(callbacks,'',model),starting=engine.start();await vi.waitFor(()=>expect(getUserMedia).toHaveBeenCalled());engine.stop();const track={stop:vi.fn()};resolve({getTracks:()=>[track]});await starting;expect(track.stop).toHaveBeenCalledOnce();expect(callbacks.fatal).not.toHaveBeenCalled();
});
it('a denied microphone is not mislabeled as model/network failure',async()=>{const {getUserMedia,callbacks,model}=setup();getUserMedia.mockRejectedValue(Object.assign(Error('denied'),{name:'NotAllowedError'}));await new LocalSpeech(callbacks,'',model).start();expect(callbacks.fatal).toHaveBeenCalledWith('NotAllowedError');expect(model.close).toHaveBeenCalled();});

it('recording borrowed stream and context survive ASR failure and stop',async()=>{
 const {getUserMedia,callbacks,model}=setup();const track={label:'Shared camera mic',stop:vi.fn(),getSettings:()=>({sampleRate:48000})};
 const stream={getAudioTracks:()=>[track],getTracks:()=>[track]} as unknown as MediaStream;
 const context={sampleRate:48000,state:'running',audioWorklet:{addModule:vi.fn().mockRejectedValue(Error('worklet unavailable'))},close:vi.fn()} as unknown as AudioContext;
 const engine=new LocalSpeech(callbacks,'',model,'speech',.0003,{stream,context});await engine.start();engine.stop();
 expect(getUserMedia).not.toHaveBeenCalled();expect(track.stop).not.toHaveBeenCalled();expect(context.close).not.toHaveBeenCalled();expect(callbacks.fatal).toHaveBeenCalledWith('Error');
});
