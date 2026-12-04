const SPEECH_RMS_THRESHOLD = 0.02;
const SILENCE_HOLD_MS = 500;

export function createLatencyTracker({ onLatency }) {
  let speaking = false;
  let silenceStartedAt = null;
  let timerStartedAt = null;
  let awaitingAgentAudio = false;

  function handleMicLevel(rms) {
    const now = performance.now();

    if (rms >= SPEECH_RMS_THRESHOLD) {
      speaking = true;
      silenceStartedAt = null;
      return;
    }

    if (!speaking) return;

    if (silenceStartedAt === null) {
      silenceStartedAt = now;
      return;
    }

    if (now - silenceStartedAt >= SILENCE_HOLD_MS) {
      speaking = false;
      silenceStartedAt = null;
      timerStartedAt = now;
      awaitingAgentAudio = true;
    }
  }

  function handleAgentAudioChunk() {
    if (!awaitingAgentAudio) return;
    awaitingAgentAudio = false;
    onLatency(performance.now() - timerStartedAt);
  }

  function reset() {
    speaking = false;
    silenceStartedAt = null;
    timerStartedAt = null;
    awaitingAgentAudio = false;
  }

  return { handleMicLevel, handleAgentAudioChunk, reset };
}
