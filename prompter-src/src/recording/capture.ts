export type Framing = 'landscape' | 'portrait';
export type Facing = 'user' | 'environment';
export type AudioCapture = {stream: MediaStream; context: AudioContext; microphoneReset: boolean};
export type Capture = AudioCapture & {settings: MediaTrackSettings; notice: string};

type MediaConstraintError = {name?: string; constraint?: string};
function recoverable(error: unknown) {
  const {name} = (error ?? {}) as MediaConstraintError;
  return name === 'OverconstrainedError' || name === 'NotFoundError';
}
function videoConstraint(error: unknown) {
  const {name, constraint} = (error ?? {}) as MediaConstraintError;
  return name === 'OverconstrainedError' && ['width', 'height', 'aspectRatio', 'frameRate', 'resizeMode'].includes(constraint ?? '');
}
function stop(stream: MediaStream) {
  stream.getTracks().forEach(track => track.stop());
}
function wrongCamera(facing: Facing) {
  return new Error('Không mở được ' + (facing === 'user' ? 'camera trước' : 'camera sau') + ' đã chọn.');
}
function videoOptions(framing: Framing, facing: Facing): MediaTrackConstraints {
  // iOS selects a sensor preset in its primary orientation, then rotates frames with the device.
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent ?? '') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const landscape = ios || framing === 'landscape';
  return {
    facingMode: {ideal: facing},
    width: {ideal: landscape ? 3840 : 2160},
    height: {ideal: landscape ? 2160 : 3840},
    aspectRatio: {ideal: landscape ? 16 / 9 : 9 / 16},
    frameRate: {ideal: 30},
  };
}

async function getInput(video: MediaTrackConstraints | false, mic: string, facing?: Facing) {
  const devices = navigator.mediaDevices;
  const audio = video ? {echoCancellation: false, noiseSuppression: false, autoGainControl: false} : {};
  let chosen = mic;
  let currentVideo = video;
  let lowerQuality = false;
  let requireFacing = false;
  for (;;) {
    let stream: MediaStream;
    try {
      stream = await devices.getUserMedia({video: currentVideo, audio: {...audio, ...(chosen ? {deviceId: {ideal: chosen}} : {})}});
    } catch (error) {
      if (!recoverable(error)) throw error;
      if (chosen && !videoConstraint(error)) {
        chosen = '';
        continue;
      }
      if (currentVideo && !lowerQuality && facing) {
        lowerQuality = true;
        currentVideo = {facingMode: requireFacing ? {exact: facing} : {ideal: facing}};
        continue;
      }
      if (chosen) {
        chosen = '';
        continue;
      }
      throw error;
    }
    const microphone = stream.getAudioTracks()[0];
    const camera = stream.getVideoTracks()[0];
    if (!microphone || (currentVideo && !camera)) {
      stop(stream);
      throw new Error(currentVideo ? 'Cần cả camera và micro để ghi video.' : 'Không tìm thấy micro.');
    }
    const reportedFacing = camera?.getSettings().facingMode;
    if (facing && reportedFacing && reportedFacing !== facing) {
      stop(stream);
      if (requireFacing) throw wrongCamera(facing);
      requireFacing = true;
      currentVideo = {...currentVideo, facingMode: {exact: facing}};
      continue;
    }
    const actualMic = microphone.getSettings().deviceId;
    const microphoneReset = !!mic && (!chosen || (!!actualMic && actualMic !== mic));
    return {stream, microphoneReset};
  }
}

async function openInput(video: MediaTrackConstraints | false, mic: string, facing?: Facing, audioContext?: AudioContext) {
  if (!isSecureContext || !navigator.mediaDevices?.getUserMedia) throw Error('Camera và micro cần địa chỉ HTTPS.');
  const context = audioContext ?? new AudioContext({latencyHint: 'interactive'});
  void context.resume().catch(() => {});
  try {
    return {...await getInput(video, mic, facing), context};
  } catch (error) {
    await context.close().catch(() => {});
    throw error;
  }
}

function describe(capture: AudioCapture, framing: Framing) {
  const settings = capture.stream.getVideoTracks()[0].getSettings();
  const notice = [
    !settings.facingMode && 'Trình duyệt không báo hướng camera. Mở xem trước để xác nhận.',
    !!settings.width && !!settings.height && (settings.width > settings.height) !== (framing === 'landscape') &&
      'Hướng hình thực tế khác hướng đã chọn. Xoay máy để kiểm tra.',
  ].filter(Boolean).join(' ');
  return {settings, notice};
}

export function openMicrophone(mic = '', context?: AudioContext): Promise<AudioCapture> {
  return openInput(false, mic, undefined, context);
}

export async function openCapture(framing: Framing, mic = '', facing: Facing = 'user', context?: AudioContext): Promise<Capture> {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) throw Error('Trình duyệt chưa hỗ trợ ghi video.');
  const input = await openInput(videoOptions(framing, facing), mic, facing, context);
  return {...input, ...describe(input, framing)};
}

export async function switchCaptureCamera(capture: Capture, framing: Framing, facing: Facing, signal: AbortSignal) {
  for (const track of capture.stream.getVideoTracks()) {
    track.stop();
    capture.stream.removeTrack(track);
  }
  const preferred = videoOptions(framing, facing);
  const devices = navigator.mediaDevices;
  let current = await devices.getUserMedia({video: preferred, audio: false}).catch(error => {
    if (!recoverable(error)) throw error;
    return devices.getUserMedia({video: {facingMode:{ideal:facing}}, audio: false});
  });
  let track = current.getVideoTracks()[0];
  if (track?.getSettings().facingMode && track.getSettings().facingMode !== facing && !signal.aborted) {
    stop(current);
    current = await devices.getUserMedia({video: {facingMode:{exact:facing}}, audio: false});
    track = current.getVideoTracks()[0];
  }
  if (!track || signal.aborted || (track.getSettings().facingMode && track.getSettings().facingMode !== facing)) {
    stop(current);
    if (signal.aborted) return;
    throw wrongCamera(facing);
  }
  capture.stream.addTrack(track);
  Object.assign(capture, describe(capture, framing));
}

export function closeCapture(capture?: AudioCapture) {
  if (!capture) return;
  stop(capture.stream);
  if (capture.context.state !== 'closed') void capture.context.close().catch(() => {});
}

export function recordingMime() {
  return ['video/mp4;codecs=avc1.640033,mp4a.40.2','video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(type=>MediaRecorder.isTypeSupported(type));
}
