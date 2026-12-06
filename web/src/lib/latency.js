const SPEECH_RMS_THRESHOLD = 0.02;
// While agent audio is playing, speaker bleed picked up by the mic can otherwise look like
// speech — require a much louder signal before treating it as a deliberate barge-in. Exported
// so Store.jsx can gate what it even sends to the server using the same bar.
export const BARGE_IN_RMS_THRESHOLD = 0.08;
const SILENCE_HOLD_MS = 500;
// A single loud spike (a click, a cough) shouldn't count as the user starting to talk — only
// RMS that stays above the threshold continuously for this long confirms real speech.
const SPEECH_CONFIRM_MS = 300;
// Readings this short are almost always a false trigger (e.g. a stray noise blip), not a
// real end-of-speech-to-first-audio gap.
const MIN_LATENCY_MS = 250;

export function createLatencyTracker({ onLatency, onSpeakingChange, onThinkingChange }) {
  let speaking = false;
  let speechCandidateStartedAt = null;
  let silenceStartedAt = null;
  let timerStartedAt = null;
  let awaitingAgentAudio = false;
  let skipNext = false;

  function handleMicLevel(rms, { agentSpeaking = false } = {}) {
    const threshold = agentSpeaking ? BARGE_IN_RMS_THRESHOLD : SPEECH_RMS_THRESHOLD;
    const now = performance.now();

    if (rms >= threshold) {
      silenceStartedAt = null;

      if (speaking) return;

      if (speechCandidateStartedAt === null) {
        speechCandidateStartedAt = now;
        return;
      }
      if (now - speechCandidateStartedAt >= SPEECH_CONFIRM_MS) {
        speaking = true;
        speechCandidateStartedAt = null;
        onSpeakingChange?.(true);
      }
      return;
    }

    // Dropped back below threshold before being confirmed — it was a spike, not real speech.
    speechCandidateStartedAt = null;

    if (!speaking) return;

    if (silenceStartedAt === null) {
      silenceStartedAt = now;
      return;
    }

    if (now - silenceStartedAt >= SILENCE_HOLD_MS) {
      speaking = false;
      onSpeakingChange?.(false);
      silenceStartedAt = null;
      timerStartedAt = now;
      awaitingAgentAudio = true;
      onThinkingChange?.(true);
    }
  }

  function handleAgentAudioChunk() {
    if (!awaitingAgentAudio) return;
    awaitingAgentAudio = false;
    onThinkingChange?.(false);

    if (skipNext) {
      skipNext = false;
      return;
    }

    const latency = performance.now() - timerStartedAt;
    if (latency < MIN_LATENCY_MS) return;
    onLatency(latency);
  }

  // Call once right when a session becomes ready: the greeting is spoken before the user has
  // said anything, so any latency reading for it would be meaningless (or a noise-blip artifact).
  function skipNextLatency() {
    skipNext = true;
  }

  function reset() {
    speaking = false;
    speechCandidateStartedAt = null;
    silenceStartedAt = null;
    timerStartedAt = null;
    if (awaitingAgentAudio) onThinkingChange?.(false);
    awaitingAgentAudio = false;
    skipNext = false;
  }

  return { handleMicLevel, handleAgentAudioChunk, skipNextLatency, reset };
}
