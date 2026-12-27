// The microphone and the recognizer. Sound goes from the one to the other on this device and nowhere else.
// The microphone is held only while a take records: ending a take gives it up.
const here = (path) => new URL(path, import.meta.url).href;

const give = () => navigator.mediaDevices.getUserMedia({ audio: true });
const drop = (stream) => stream.getTracks().forEach((track) => track.stop());

export function createEar({ onProgress, onHeard, onSilent, onFailed }) {
  let worker;
  let loading;
  let giveUpLoading;
  let context;
  let module;
  let stream;
  let source;
  let node;
  // The take under way, and the one whose sound has begun to reach the worker. Cancelling raises `take`, which
  // every step of a start looks at after it has waited.
  let take = 0;
  let started = 0;
  // The takes whose end the worker has yet to answer.
  const ending = new Map();

  const settle = (id, text) => {
    ending.get(id)?.(text);
    ending.delete(id);
  };
  const settleAll = () => [...ending.keys()].forEach((id) => settle(id, ''));

  function unload() {
    worker?.terminate();
    worker = loading = undefined;
    settleAll();
    giveUpLoading?.(new Error('given up'));
  }

  const load = () => loading ??= new Promise((resolve, reject) => {
    giveUpLoading = reject;
    worker = new Worker(here('worker.js'));
    const fail = (message) => {
      const error = new Error(message);
      giveUpLoading = undefined;
      unload();
      reject(error);
      onFailed(error);
    };
    worker.onerror = (event) => fail(event.message);
    worker.onmessage = ({ data }) => {
      if (data.type === 'ready') resolve();
      else if (data.type === 'failed') fail(data.message);
      else if (data.type === 'progress') onProgress(data.loaded, data.total);
      else if (data.type === 'ended') settle(data.id, data.text);
      else if (data.id !== take) return;
      else if (data.type === 'heard') onHeard(data.text);
      else if (data.type === 'silent') onSilent();
    };
    worker.postMessage({ type: 'load' });
  });

  // Asks the visitor for the microphone and lets it go at once.
  async function ask() {
    drop(await give());
  }

  // Lets go of the microphone.
  function release() {
    if (node) {
      node.port.onmessage = null;
      source.disconnect(node);
      node = undefined;
    }
    if (stream) drop(stream);
    stream = source = undefined;
  }

  async function start() {
    release();
    const id = ++take;
    let mine;
    // Whether this take was cancelled while it waited; if so, what it got is let go.
    const cancelled = () => {
      if (id === take) return false;
      if (mine) drop(mine);
      return true;
    };
    try {
      mine = await give();
      if (cancelled()) return;
      stream = mine;
      if (!context) {
        context = new AudioContext();
        module = context.audioWorklet.addModule(here('capture.js'));
      }
      await module;
      if (cancelled()) return;
      await context.resume();
      if (cancelled()) return;
      source = context.createMediaStreamSource(mine);
      worker.postMessage({ type: 'start', id, rate: context.sampleRate });
      node = new AudioWorkletNode(context, 'capture', { numberOfOutputs: 0 });
      node.port.onmessage = ({ data }) => worker.postMessage({ type: 'audio', id, samples: data }, [data.buffer]);
      source.connect(node);
      started = id;
    } catch (error) {
      if (cancelled()) return;
      release();
      throw error;
    }
  }

  // Ends the take and gives all that was heard of it: nothing, at once, if its sound had not begun.
  function stop() {
    const id = take;
    release();
    if (started !== id || !worker) {
      take++;
      return Promise.resolve('');
    }
    started = 0;
    return new Promise((resolve) => {
      ending.set(id, resolve);
      worker.postMessage({ type: 'end', id });
    });
  }

  function discard() {
    take++;
    release();
    settleAll();
  }

  function close() {
    discard();
    unload();
    context?.close();
    context = module = undefined;
  }

  return { load, ask, start, stop, discard, close };
}
