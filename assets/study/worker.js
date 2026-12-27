// The recognizer, on this device: sherpa-onnx compiled to WebAssembly, with a streaming zipformer model,
// which is the engine Verbatim uses. It runs in a worker so that the page stays quick.
/* global importScripts, createOnlineRecognizer */

// The sizes are those of the files, for the progress shown while they load.
const FILES = {
  'sherpa/sherpa-onnx-wasm-main-asr.wasm': 11554204,
  'model/encoder.onnx': 71083163,
  'model/decoder.onnx': 2092621,
  'model/joiner.onnx': 259335,
  'model/tokens.txt': 5048,
};
const TOTAL = Object.values(FILES).reduce((a, b) => a + b, 0);
// As long as this with nothing new heard ends a stretch of speech, as in the app.
const SILENCE_SECONDS = 10;

let recognizer;
let take;

async function download() {
  let loaded = 0;
  let told = 0;
  const files = {};
  for (const path of Object.keys(FILES)) {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    const chunks = [];
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.length;
      if (loaded - told > 500000) {
        told = loaded;
        postMessage({ type: 'progress', loaded: Math.min(loaded, TOTAL), total: TOTAL });
      }
    }
    files[path] = new Uint8Array(await new Blob(chunks).arrayBuffer());
  }
  return files;
}

async function load() {
  const files = await download();
  const ready = new Promise((resolve, reject) => {
    self.Module = {
      wasmBinary: files['sherpa/sherpa-onnx-wasm-main-asr.wasm'],
      locateFile: (path) => `sherpa/${path}`,
      // The build expects its own model in a data file. It gets an empty one, and ours is written below.
      getPreloadedPackage: () => new ArrayBuffer(0),
      onRuntimeInitialized: resolve,
      onAbort: (reason) => reject(new Error(reason)),
      print: () => {},
      printErr: (line) => console.debug(line),
    };
  });
  importScripts('sherpa/sherpa-onnx-asr.js', 'sherpa/sherpa-onnx-wasm-main-asr.js');
  await ready;
  const { Module } = self;
  const write = (name, bytes) => Module.FS_createDataFile('/', name, bytes, true, false, true);
  for (const name of ['encoder.onnx', 'decoder.onnx', 'joiner.onnx', 'tokens.txt']) Module.FS_unlink(`/${name}`);
  for (const [path, bytes] of Object.entries(files)) if (path.startsWith('model/')) write(path.slice(6), bytes);
  recognizer = createOnlineRecognizer(Module, {
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: {
      transducer: { encoder: './encoder.onnx', decoder: './decoder.onnx', joiner: './joiner.onnx' },
      tokens: './tokens.txt',
      numThreads: 1,
      provider: 'cpu',
    },
    // The app searches a beam with the verse's words favored. This build aborts on the word pieces that
    // takes, and on a browser's sound its beam search heard worse than the plain one.
    decodingMethod: 'greedy_search',
    enableEndpoint: 0,
  });
  if (!recognizer.handle) throw new Error('the recognizer was not created');
  // The recognizer holds the model now.
  for (const name of ['encoder.onnx', 'decoder.onnx', 'joiner.onnx', 'tokens.txt']) Module.FS_unlink(`/${name}`);
}

// The text's tokens keep the space a new word begins with.
function decode() {
  const { stream } = take;
  while (recognizer.isReady(stream)) recognizer.decode(stream);
  const text = recognizer.getResult(stream).tokens.join('').trim();
  if (text === take.text) return false;
  take.text = text;
  take.lastWord = take.samples;
  return true;
}

const handlers = {
  async load() {
    await load();
    postMessage({ type: 'ready' });
  },
  start({ id, rate }) {
    take?.stream.free();
    take = { id, rate, stream: recognizer.createStream(), text: '', samples: 0, lastWord: 0, silent: false };
  },
  audio({ id, samples }) {
    if (take?.id !== id) return;
    take.stream.acceptWaveform(take.rate, samples);
    take.samples += samples.length;
    if (decode()) postMessage({ type: 'heard', id, text: take.text });
    if (!take.silent && take.samples - take.lastWord >= SILENCE_SECONDS * take.rate) {
      take.silent = true;
      postMessage({ type: 'silent', id });
    }
  },
  // Every end is answered, so that nothing waits for one that never comes.
  end({ id }) {
    if (take?.id !== id) return postMessage({ type: 'ended', id, text: '' });
    // The model hears a word once some sound has followed it.
    take.stream.acceptWaveform(take.rate, new Float32Array(Math.round(take.rate / 2)));
    take.stream.inputFinished();
    decode();
    take.stream.free();
    postMessage({ type: 'ended', id, text: take.text });
    take = undefined;
  },
};

onmessage = async ({ data }) => {
  try {
    await handlers[data.type](data);
  } catch (error) {
    console.error(error);
    postMessage({ type: 'failed', message: String(error) });
  }
};
