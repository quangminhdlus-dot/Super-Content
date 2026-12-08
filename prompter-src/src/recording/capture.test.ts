import {afterEach, expect, it, vi} from 'vitest';
import {openCapture, openMicrophone, switchCaptureCamera} from './capture';

afterEach(() => vi.unstubAllGlobals());

function track(settings: MediaTrackSettings) {
  return {getSettings: () => settings, stop: vi.fn()};
}
function makeStream(audio: ReturnType<typeof track>[], video: ReturnType<typeof track>[]) {
  return {
    getAudioTracks: () => audio.slice(),
    getVideoTracks: () => video.slice(),
    getTracks: () => [...audio, ...video],
    removeTrack: (value: ReturnType<typeof track>) => video.splice(video.indexOf(value), 1),
    addTrack: (value: ReturnType<typeof track>) => video.push(value),
  };
}
function browser(gum: ReturnType<typeof vi.fn>) {
  const close = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('MediaRecorder', {isTypeSupported: () => true});
  vi.stubGlobal('AudioContext', class {resume = async () => {}; close = close;});
  vi.stubGlobal('navigator', {mediaDevices: {getUserMedia: gum}});
  return close;
}
function overconstrained(constraint: string) {
  return Object.assign(new DOMException('Unavailable', 'OverconstrainedError'), {constraint});
}

it('retries a stale microphone with the system input and preserves the desired camera', async () => {
  const voice = track({deviceId:'system'});
  const camera = track({facingMode:'user'});
  const gum = vi.fn().mockRejectedValueOnce(overconstrained('deviceId')).mockResolvedValue(makeStream([voice], [camera]));
  browser(gum);
  const capture = await openCapture('portrait', 'expired-microphone');
  expect(capture.microphoneReset).toBe(true);
  expect(gum.mock.calls.map(([call]) => call.audio.deviceId)).toEqual([{ideal:'expired-microphone'}, undefined]);
  expect(gum.mock.calls[1][0].video).toMatchObject({facingMode:{ideal:'user'}, aspectRatio:{ideal:9/16}});
});

it('relaxes video dimensions without treating them as a microphone failure', async () => {
  const gum = vi.fn().mockRejectedValueOnce(overconstrained('width'))
    .mockResolvedValue(makeStream([track({deviceId:'external'})], [track({facingMode:'environment'})]));
  browser(gum);
  const capture = await openCapture('landscape', 'external', 'environment');
  expect(capture.microphoneReset).toBe(false);
  expect(gum.mock.calls[1][0]).toMatchObject({video:{facingMode:{ideal:'environment'}}, audio:{deviceId:{ideal:'external'}}});
  expect(gum.mock.calls[1][0].video.width).toBeUndefined();
});

it('keeps the same microphone and AudioContext while replacing the camera', async () => {
  const voice = track({deviceId:'system'}), front = track({facingMode:'user'}), rear = track({facingMode:'environment'});
  const gum = vi.fn().mockResolvedValueOnce(makeStream([voice], [front])).mockResolvedValue(makeStream([], [rear]));
  const close = browser(gum);
  const capture = await openCapture('portrait');
  const context = capture.context;
  await switchCaptureCamera(capture, 'portrait', 'environment', new AbortController().signal);
  expect(gum.mock.calls[0][0].audio.deviceId).toBeUndefined();
  expect(gum.mock.calls[1][0].audio).toBe(false);
  expect(front.stop).toHaveBeenCalledOnce();
  expect(voice.stop).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  expect(capture.context).toBe(context);
  expect(capture.stream.getVideoTracks()[0]).toBe(rear);
  expect(capture.stream.getAudioTracks()[0]).toBe(voice);
});

it('never accepts a camera that reports the opposite facing', async () => {
  const actual = track({facingMode:'environment'});
  const gum = vi.fn().mockResolvedValue(makeStream([track({})], [actual]));
  const close = browser(gum);
  await expect(openCapture('portrait')).rejects.toThrow('camera trước');
  expect(gum.mock.calls[1][0].video.facingMode).toEqual({exact:'user'});
  expect(actual.stop).toHaveBeenCalledTimes(2);
  expect(close).toHaveBeenCalledOnce();
});

it('never retries denied permission or asks for camera in microphone-only mode', async () => {
  const gum = vi.fn().mockRejectedValue(new DOMException('Denied','NotAllowedError'));
  const close = browser(gum);
  await expect(openMicrophone('old')).rejects.toHaveProperty('name','NotAllowedError');
  expect(gum).toHaveBeenCalledOnce();
  expect(gum.mock.calls[0][0].video).toBe(false);
  expect(close).toHaveBeenCalledOnce();
});

it('uses a landscape sensor preset on iPhone without rewriting a portrait frame', async () => {
  const gum = vi.fn().mockResolvedValue(makeStream([track({})], [track({facingMode:'user',width:1080,height:1920})]));
  browser(gum);
  Object.defineProperty(navigator,'userAgent',{value:'Mozilla iPhone Safari'});
  const capture = await openCapture('portrait');
  expect(gum.mock.calls[0][0].video).toMatchObject({width:{ideal:3840},height:{ideal:2160},aspectRatio:{ideal:16/9}});
  expect(capture.settings).toMatchObject({width:1080,height:1920});
});
