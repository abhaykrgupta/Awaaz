const CHUNK_SIZE = 2048;

class PCMRecorderProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer = new Int16Array(CHUNK_SIZE);
    this.offset = 0;
    this.sumSquares = 0;
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (channel) {
      for (let i = 0; i < channel.length; i++) {
        const sample = Math.max(-1, Math.min(1, channel[i]));
        this.sumSquares += sample * sample;
        this.buffer[this.offset++] = sample < 0 ? sample * 32768 : sample * 32767;
        if (this.offset === CHUNK_SIZE) {
          const rms = Math.sqrt(this.sumSquares / CHUNK_SIZE);
          const pcm = this.buffer.buffer.slice(0);
          this.port.postMessage({ pcm, rms }, [pcm]);
          this.offset = 0;
          this.sumSquares = 0;
        }
      }
    }
    return true;
  }
}

registerProcessor('pcm-recorder', PCMRecorderProcessor);
