// The microphone and the recognizer. Sound goes from the one to the other on this device and nowhere else.
const here = (path) => new URL(path, import.meta.url).href;

export function createEar({ onProgress, onHeard, onSilent, onFailed }) {
  let worker;
  let stream;
  let context;
  let source;
  let node;
  let take = 0;
  let loading;
  let ended;

  const load = () => loading ??= new Promise((resolve, reject) => {
    worker = new Worker(here('worker.js'));
    const fail = (message) => {
      loading = undefined;
      worker.terminate();
      ended?.('');
      reject(new Error(message));
      onFailed(new Error(message));
    };
    worker.onerror = (event) => fail(event.message);
    worker.onmessage = ({ data }) => {
      if (data.type === 'ready') resolve();
      else if (data.type === 'failed') fail(data.message);
      else if (data.type === 'progress') onProgress(data.loaded, data.total);
      else if (data.id !== take) return;
      else if (data.type === 'heard') onHeard(data.text);
      else if (data.type === 'silent') onSilent();
      else if (data.type === 'ended') ended?.(data.text);
    };
    worker.postMessage({ type: 'load' });
  });

  // Asks for the microphone, if it is not held already.
  async function open() {
    if (!stream?.getAudioTracks().some((track) => track.readyState === 'live')) {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      source = undefined;
    }
    for (const track of stream.getAudioTracks()) track.enabled = false;
  }

  async function start() {
    const id = ++take;
    await open();
    if (!context) {
      context = new AudioContext();
      await context.audioWorklet.addModule(here('capture.js'));
    }
    await context.resume();
    if (id !== take) return;
    source ??= context.createMediaStreamSource(stream);
    for (const track of stream.getAudioTracks()) track.enabled = true;
    worker.postMessage({ type: 'start', id, rate: context.sampleRate });
    node = new AudioWorkletNode(context, 'capture', { numberOfOutputs: 0 });
    node.port.onmessage = ({ data }) => worker.postMessage({ type: 'audio', id, samples: data }, [data.buffer]);
    source.connect(node);
  }

  function mute() {
    if (node) {
      node.port.onmessage = null;
      source.disconnect(node);
      node = undefined;
    }
    for (const track of stream?.getAudioTracks() ?? []) track.enabled = false;
  }

  // Ends the take and gives all that was heard of it.
  function stop() {
    mute();
    const id = take;
    return new Promise((resolve) => {
      ended = (text) => {
        ended = undefined;
        resolve(text);
      };
      worker.postMessage({ type: 'end', id });
    });
  }

  function discard() {
    mute();
    take++;
  }

  function close() {
    discard();
    for (const track of stream?.getTracks() ?? []) track.stop();
    stream = source = undefined;
    context?.close();
    context = undefined;
    worker?.terminate();
    loading = undefined;
  }

  return { load, open, start, stop, discard, close };
}
