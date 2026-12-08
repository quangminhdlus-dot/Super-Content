const amplitude = (db: number) => 10 ** (db / 20);
const quietChannel = amplitude(-68);
const activeSignal = amplitude(-54);
const targetLevel = amplitude(-24);
const maxGain = amplitude(18);

function measure(analyser: AnalyserNode, samples: Float32Array<ArrayBuffer>) {
  analyser.getFloatTimeDomainData(samples);
  let energy = 0, peak = 0;
  for (const sample of samples) {
    energy += sample * sample;
    peak = Math.max(peak, Math.abs(sample));
  }
  return {rms: Math.sqrt(energy / samples.length), peak};
}

export function recordingAudio(context: AudioContext, microphone: MediaStreamTrack, video: MediaStreamTrack) {
  if (context.state !== 'running') throw new Error('Micro chưa sẵn sàng. Nhấn quay lại để mở âm thanh.');
  const source = context.createMediaStreamSource(new MediaStream([microphone]));
  const splitter = context.createChannelSplitter(2);
  const merger = context.createChannelMerger(2);
  const analysers = [context.createAnalyser(), context.createAnalyser()];
  const routes = Array.from({length:4}, () => context.createGain());
  const level = context.createGain();
  const limiter = context.createDynamicsCompressor();
  const headroom = context.createGain();
  const destination = context.createMediaStreamDestination();

  limiter.threshold.value = -4;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = .001;
  limiter.release.value = .12;
  // AAC can introduce overshoot between samples after the compressor.
  headroom.gain.value = amplitude(-1);

  source.connect(splitter);
  for (const [channel, analyser] of analysers.entries()) {
    analyser.fftSize = 4096;
    splitter.connect(analyser, channel);
  }
  for (const [index, route] of routes.entries()) {
    splitter.connect(route, Math.floor(index / 2));
    route.connect(merger, 0, index % 2);
  }
  merger.connect(level).connect(limiter).connect(headroom).connect(destination);

  let layout = microphone.getSettings().channelCount === 1 ? 'left' : 'stereo';
  function routeChannels(smooth: boolean) {
    const matrix = layout === 'left' ? [1, 1, 0, 0] : layout === 'right' ? [0, 0, 1, 1] : [1, 0, 0, 1];
    routes.forEach(({gain}, index) => {
      if (smooth) gain.setTargetAtTime(matrix[index], context.currentTime, .008);
      else gain.value = matrix[index];
    });
  }
  routeChannels(false);

  const samples = new Float32Array(4096);
  let previousLayout = layout, consecutive = 0;
  let recentLevel = 0, gain = 1;
  const update = setInterval(() => {
    const [left, right] = analysers.map(analyser => measure(analyser, samples));
    const louder = Math.max(left.rms, right.rms);
    if (louder < activeSignal) return;
    // A quiet but valid stereo channel keeps its original signal and phase.
    const detected = right.rms < Math.min(quietChannel, left.rms / 32) ? 'left'
      : left.rms < Math.min(quietChannel, right.rms / 32) ? 'right' : 'stereo';
    consecutive = detected === previousLayout ? consecutive + 1 : 1;
    previousLayout = detected;
    if (detected !== layout && consecutive >= 3) {
      layout = detected;
      routeChannels(true);
    }
    // Use common gain, with slow recovery, so stereo balance and pauses stay stable.
    recentLevel = Math.max(louder, recentLevel * .96);
    const peak = Math.max(left.peak, right.peak);
    const nextGain = Math.max(1, Math.min(maxGain, targetLevel / recentLevel, .7 / peak));
    if (Math.abs(nextGain - gain) > .05) {
      const settlingTime = nextGain < gain ? .08 : .45;
      gain = nextGain;
      level.gain.setTargetAtTime(gain, context.currentTime, settlingTime);
    }
  }, 50);

  const track = destination.stream.getAudioTracks()[0];
  return {
    track,
    stream: new MediaStream([video, track]),
    close() {
      clearInterval(update);
      track.stop();
      for (const node of [source, splitter, merger, ...analysers, ...routes, level, limiter, headroom]) node.disconnect();
    },
  };
}
