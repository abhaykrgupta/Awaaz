const MIC_SAMPLE_RATE = 16000;
const PLAYBACK_SAMPLE_RATE = 24000;

export async function startMicCapture(onChunk) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  const context = new AudioContext({ sampleRate: MIC_SAMPLE_RATE });
  await context.audioWorklet.addModule(new URL('./pcm-recorder-worklet.js', import.meta.url));

  const source = context.createMediaStreamSource(stream);
  const worklet = new AudioWorkletNode(context, 'pcm-recorder');
  worklet.port.onmessage = (event) => {
    const { pcm, rms } = event.data;
    onChunk({ data: arrayBufferToBase64(pcm), rms });
  };
  source.connect(worklet);

  return function stopMicCapture() {
    worklet.port.onmessage = null;
    source.disconnect();
    worklet.disconnect();
    stream.getTracks().forEach((track) => track.stop());
    context.close();
  };
}

export function createPlaybackQueue({ onActivityChange } = {}) {
  const context = new AudioContext({ sampleRate: PLAYBACK_SAMPLE_RATE });
  let nextStartTime = 0;
  let activeSources = [];

  function enqueue(base64) {
    const float32 = int16ToFloat32(base64ToInt16Array(base64));
    const buffer = context.createBuffer(1, float32.length, PLAYBACK_SAMPLE_RATE);
    buffer.copyToChannel(float32, 0);

    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.onended = () => {
      activeSources = activeSources.filter((s) => s !== source);
      if (activeSources.length === 0) onActivityChange?.(false);
    };

    if (activeSources.length === 0) onActivityChange?.(true);

    const startTime = Math.max(context.currentTime, nextStartTime);
    source.start(startTime);
    nextStartTime = startTime + buffer.duration;
    activeSources.push(source);
  }

  function clear() {
    const wasActive = activeSources.length > 0;
    activeSources.forEach((source) => {
      try {
        source.stop();
      } catch {
        // already stopped
      }
    });
    activeSources = [];
    nextStartTime = context.currentTime;
    if (wasActive) onActivityChange?.(false);
  }

  function close() {
    clear();
    context.close();
  }

  return { enqueue, clear, close };
}

function arrayBufferToBase64(buffer) {
  let binary = '';
  for (const byte of new Uint8Array(buffer)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToInt16Array(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Int16Array(bytes.buffer);
}

function int16ToFloat32(int16) {
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) float32[i] = int16[i] / 32768;
  return float32;
}
