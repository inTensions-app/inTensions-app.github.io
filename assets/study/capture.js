// Hands the microphone's sound on in pieces of a tenth of a second.
class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.piece = new Float32Array(Math.round(sampleRate / 10));
    this.at = 0;
  }

  process([input]) {
    for (const sample of input[0] ?? []) {
      this.piece[this.at++] = sample;
      if (this.at === this.piece.length) {
        this.port.postMessage(this.piece.slice());
        this.at = 0;
      }
    }
    return true;
  }
}

registerProcessor('capture', Capture);
