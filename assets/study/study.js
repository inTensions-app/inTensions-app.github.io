// A study session of one new verse, as Verbatim's study screen runs it: three Goods with the text in view,
// then its learning steps from memory. Nothing is stored.
import { compare, gradeForErrors, isError, isWrongText, stoppedTooSoon, transcript, words } from './recite.js';
import { createEar } from './hear.js';

const REFERENCE = 'Colossians 3:16';
const NUMBER = '16';
// King James Version, as the app has it. The verse after is for words recited past the end.
const VERSE = 'Let the word of Christ dwell in you richly in all wisdom; teaching and admonishing one another in psalms and hymns and spiritual songs, singing with grace in your hearts to the Lord.';
const NEXT = { number: '17', text: 'And what soever ye do in word or deed, do all in the name of the Lord Jesus, giving thanks to God and the Father by him.' };
// The download's size, as worker.js counts it.
const MODEL_MB = 85;
// The app's learning steps are one minute and ten: a second Good graduates.
const STEPS = 2;
const GRADES = ['Again', 'Hard', 'Good', 'Easy'];
const PERSISTS = ' If the problem persists, please use the feedback button to alert the developers of the issue.';

// Material Icons.
const ICONS = {
  mic: 'M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5-3c0 3-2.54 5.1-5 5.1S7 14 7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.49 6-3.31 6-6.72h-2z',
  micOff: 'M19 11h-1.7c0 .74-.16 1.43-.43 2.05l1.23 1.23c.56-.98.9-2.09.9-3.28zm-4.02.17c0-.06.02-.11.02-.17V5c0-1.66-1.34-3-3-3S9 3.34 9 5v.18l5.98 5.99zM4.27 3 3 4.27l6.01 6.01V11c0 1.66 1.33 3 2.99 3 .22 0 .44-.03.65-.08l1.66 1.66c-.71.33-1.5.52-2.31.52-2.76 0-5.3-2.1-5.3-5.1H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c.91-.13 1.77-.45 2.54-.9L19.73 21 21 19.73 4.27 3z',
  stop: 'M6 6h12v12H6z',
  pause: 'M6 19h4V5H6v14zm8-14v14h4V5h-4z',
  play: 'M8 5v14l11-7z',
  close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  done: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z',
  todo: 'M12 2C6.47 2 2 6.47 2 12s4.47 10 10 10 10-4.47 10-10S17.53 2 12 2zm0 18c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8z',
};

function h(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
    else if (value !== false && value != null) element.setAttribute(name, value === true ? '' : value);
  }
  element.append(...children.filter((child) => child !== false && child != null));
  return element;
}

function icon(name, className = '') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', `icon ${className}`);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

const line = (number, content, className = '') =>
  h('p', { class: `study-verse ${className}` }, h('span', { class: 'verse-number' }, number), ' ', ...[content].flat());

export function open(button) {
  if (button.closest('.studying')) return;
  const card = button.closest('section');
  const session = createSession(() => {
    session.end();
    card.classList.remove('studying');
    button.focus();
  });
  card.classList.add('studying');
  card.append(session.element);
  session.begin();
}

function createSession(close) {
  const s = {
    phase: 'showing', // showing, recording, result, summary
    type: 'new', // new, relearn, step
    count: 0,
    step: 0,
    first: null,
    useMic: true,
    model: 'ask', // ask (for the microphone), loading, ready
    progress: 0,
    notice: null,
    paused: false,
    keepGoing: false,
    askedToKeepGoing: false,
    startedOver: false,
    before: '', // heard in the takes before this one
    heard: '',
    segments: [],
    forgiven: new Set(),
    over: false,
  };
  let errorTimer;

  const ear = createEar({
    onProgress(loaded, total) {
      s.progress = loaded / total;
      drawNotice();
    },
    onHeard(text) {
      s.heard = `${s.before} ${text}`.trim();
      drawVerse();
      drawControls();
    },
    // A silence after speech pauses the recitation; with nothing heard it stops.
    onSilent() {
      if (s.phase !== 'recording' || s.paused) return;
      if (s.heard) pause();
      else stop();
    },
    onFailed(error) {
      const wasReady = s.model === 'ready';
      fail(error, wasReady ? `Speech recognition stopped.${PERSISTS}` : null);
      s.model = 'ask';
      draw();
    },
  });

  const title = h('h3', { class: 'study-title' }, REFERENCE);
  const pill = h('button', { type: 'button', class: 'study-mic', onclick: toggleMic });
  const top = h('div', { class: 'study-top' },
    h('button', { type: 'button', class: 'study-close', 'aria-label': 'Close', title: 'Close', onclick: () => close() }, icon('close')),
    title, pill);
  const sheet = h('div', { class: 'study-sheet' });
  const notice = h('div');
  const controls = h('div', { class: 'study-controls' });
  const status = h('p', { class: 'visually-hidden', role: 'status' });
  const element = h('div', { class: 'study' }, top, sheet, notice, controls, status);
  element.addEventListener('keydown', (event) => event.key === 'Escape' && close());

  const say = (text) => {
    if (status.textContent !== text) status.textContent = text;
  };
  const listening = () => s.useMic && s.model === 'ready';
  const forgetTake = () => Object.assign(s, { paused: false, keepGoing: false, before: '', heard: '' });

  // Anything wrong with the microphone: the session goes on without it, and says so once.
  function fail(error, message) {
    console.error(error);
    ear.discard();
    s.useMic = false;
    s.paused = s.keepGoing = false;
    const refused = ['NotAllowedError', 'NotFoundError', 'SecurityError'].includes(error.name);
    s.notice = message ?? (refused ? 'off' : `The microphone could not start.${PERSISTS}`);
  }

  async function allow() {
    s.model = 'loading';
    s.useMic = true;
    s.notice = null;
    s.progress = 0;
    draw();
    try {
      // The browser's question first: nothing is downloaded for a microphone that will not be given.
      await ear.ask();
      if (s.over || s.model !== 'loading') return;
      await ear.load();
      if (s.over) return;
      s.model = 'ready';
      // A recitation begun without the microphone is heard from here on.
      if (s.phase === 'recording') listen();
    } catch (error) {
      // A load that failed has been told by onFailed, and one given up has nothing to tell.
      if (s.over || s.model !== 'loading') return;
      fail(error);
      s.model = 'ask';
    }
    draw(true);
  }

  function withoutMic() {
    if (s.model === 'loading') ear.close();
    s.model = s.model === 'ready' ? 'ready' : 'ask';
    s.useMic = false;
    s.notice = null;
    draw(true);
  }

  function toggleMic() {
    if (s.useMic) {
      if (s.model !== 'ready') return withoutMic();
      // Off at once; a recitation under way carries on without it.
      s.before = s.heard;
      ear.discard();
      s.useMic = false;
      s.paused = s.keepGoing = false;
      return draw();
    }
    if (s.model !== 'ready') return allow();
    s.useMic = true;
    s.notice = null;
    if (s.phase === 'recording') listen();
    draw();
  }

  async function listen() {
    try {
      await ear.start();
    } catch (error) {
      if (s.over) return;
      fail(error);
      s.phase = 'showing';
      draw(true);
    }
  }

  function record() {
    clearTimeout(errorTimer);
    forgetTake();
    Object.assign(s, { phase: 'recording', askedToKeepGoing: false });
    if (s.notice !== 'off') s.notice = null;
    if (listening()) listen();
    draw(true);
  }

  // The take ends and what it heard is kept.
  async function settle() {
    const text = await ear.stop();
    s.before = s.heard = `${s.before} ${text}`.trim();
  }

  async function pause() {
    s.paused = true;
    draw(true);
    await settle();
    drawVerse();
  }

  function resume() {
    s.paused = s.keepGoing = false;
    listen();
    draw(true);
  }

  let stopping = false;
  async function stop() {
    if (stopping) return;
    stopping = true;
    try {
      if (!listening()) {
        s.segments = [];
        s.phase = 'result';
        return draw(true);
      }
      if (!s.paused) await settle();
      if (s.over || s.phase !== 'recording') return;
      if (!s.heard) {
        s.phase = 'showing';
        s.paused = false;
        s.notice = "Microphone didn't catch that. Try again!";
        errorTimer = setTimeout(() => {
          s.notice = null;
          drawNotice();
        }, 6000);
        return draw(true);
      }
      s.segments = compare(VERSE, NEXT.text, s.heard);
      // Asked once: a second stop is scored as it stands.
      if (!s.askedToKeepGoing && stoppedTooSoon(s.segments)) {
        s.askedToKeepGoing = s.keepGoing = s.paused = true;
        return draw(true);
      }
      s.phase = 'result';
      s.paused = s.keepGoing = false;
      draw(true);
    } finally {
      stopping = false;
    }
  }

  function startOver() {
    ear.discard();
    forgetTake();
    Object.assign(s, { startedOver: true, askedToKeepGoing: false });
    listen();
    draw(true);
  }

  function suggested() {
    if (!s.useMic || !s.segments.length) return 0;
    const errors = s.segments.filter((segment, i) => isError(segment) && !s.forgiven.has(i)).length;
    const grade = gradeForErrors(errors);
    return s.startedOver ? Math.min(grade, 2) : grade;
  }

  // A learning step, the verse from memory: Again relearns it, Hard repeats the step.
  function gradeStep(rating) {
    if (rating === 1) Object.assign(s, { type: 'relearn', step: 0, count: 0 });
    else if (rating === 3) s.step++;
    s.phase = rating === 4 || s.step === STEPS ? 'summary' : 'showing';
  }

  // A new or missed verse, its text in view: three Goods, or Easy. Again and Hard neither count nor reset.
  function gradeGate(rating) {
    if (rating >= 3) s.count++;
    const first = s.type === 'new' && s.first === null;
    if (first) s.first = rating;
    s.phase = 'showing';
    if (first && rating === 4) s.phase = 'summary';
    else if (rating === 4 || s.count === 3) {
      const relearned = s.type === 'relearn' && s.count === 3;
      // The first answer sets the step: Good stands one step on.
      s.step = s.type === 'new' && s.first === 3 ? 1 : 0;
      s.type = 'step';
      // A relearned verse's third recitation is its learning step too.
      if (relearned) gradeStep(rating);
    }
  }

  function grade(rating) {
    if (s.type === 'step') gradeStep(rating);
    else gradeGate(rating);
    forgetTake();
    Object.assign(s, { segments: [], forgiven: new Set(), startedOver: false });
    draw(true);
  }

  // The verse as it was recited, each mistake boxed with what was heard above it. A tap forgives it.
  function result() {
    const toggle = (indices) => {
      const all = indices.every((i) => s.forgiven.has(i));
      for (const i of indices) all ? s.forgiven.delete(i) : s.forgiven.add(i);
      drawVerse();
      drawControls();
      sheet.querySelector(`[data-mark="${indices[0]}"]`)?.focus();
    };
    const mark = (indices, label, heard, content, className = '') => h('button', {
      type: 'button',
      class: `study-mark ${className}`,
      'data-mark': String(indices[0]),
      'aria-label': label,
      'aria-pressed': String(indices.every((i) => s.forgiven.has(i))),
      onclick: () => toggle(indices),
    }, heard && h('span', { class: 'study-note' }, heard), h('span', {}, content));

    const segments = s.segments.map((segment, i) => ({ ...segment, i }));
    const own = segments.filter((segment) => !['carried', 'repetition'].includes(segment.type));
    const carried = segments.filter((segment) => segment.type === 'carried');
    const parts = [];
    if (isWrongText(s.segments)) {
      const said = segments.filter((segment) => ['match', 'extra', 'substitution'].includes(segment.type));
      parts.push(
        h('p', { class: 'study-cue' }, `That was not verse ${NUMBER}.`),
        h('p', { class: 'study-verse study-other' }, transcript(said)),
        line(NUMBER, VERSE));
    } else {
      const content = [];
      const add = (node) => content.push(node, ' ');
      if (own.every((segment) => segment.type === 'missing')) {
        content.push(mark(own.map((segment) => segment.i), `Not heard: verse ${NUMBER}`, '', VERSE, 'study-whole'));
      } else {
        for (let k = 0; k < own.length;) {
          const { type, text } = own[k];
          if (type === 'match') {
            add(text);
            k++;
          } else if (type === 'substitution') {
            const heard = transcript([own[k]]);
            add(mark([own[k].i], `Heard ${heard} for ${text}`, heard, text));
            k++;
          } else {
            // Words added, then the words of the verse not said: together, words said in place of others.
            const added = [];
            const unsaid = [];
            while (own[k]?.type === 'extra') added.push(own[k++]);
            while (own[k]?.type === 'missing') unsaid.push(own[k++]);
            const indices = [...added, ...unsaid].map((segment) => segment.i);
            const heard = transcript(added);
            if (!unsaid.length) add(mark(indices, `Added ${heard}`, heard, '^', 'study-caret'));
            unsaid.forEach((segment, n) => add(mark(
              indices,
              heard && !n ? `Heard ${heard} for ${segment.text}` : `Not heard: ${segment.text}`,
              n ? '' : heard,
              segment.text,
            )));
          }
        }
      }
      parts.push(line(NUMBER, content));
    }
    if (carried.length) parts.push(line(NEXT.number, carried.map((segment) => segment.text).join(' '), 'study-muted'));
    return parts;
  }

  // The verse as it is being heard. Words not said yet are not mistakes, and are not shown.
  function hearing() {
    const segments = s.heard ? compare(VERSE, NEXT.text, s.heard) : [];
    const past = segments.filter((segment) => segment.type === 'carried');
    const parts = [line(NUMBER, transcript(segments) || '...', 'study-heard')];
    if (past.length) parts.push(line(NEXT.number, past.map((segment) => segment.text).join(' '), 'study-muted'));
    // Too far: halfway through the verse after the one asked.
    const reached = past.length ? words(NEXT.text).lastIndexOf(past.at(-1).text) + 1 : 0;
    const cue = s.keepGoing ? 'Keep going: finish the verse.'
      : reached * 2 >= words(NEXT.text).length ? `Stop here: verse ${NUMBER} was the last one!` : null;
    if (cue) {
      parts.push(h('p', { class: 'study-cue' }, cue));
      say(cue);
    }
    return parts;
  }

  function summary() {
    const stat = (value, label, className) => h('p', { class: `study-stat ${className}` }, h('b', {}, String(value)), ' ', h('span', {}, label));
    return [
      h('h4', { class: 'study-done' }, 'Session complete'),
      stat(1, 'verse', 'study-hero'),
      h('div', { class: 'study-stats' }, stat(1, 'learned', 'study-new'), stat(0, 'reviewed', 'study-due')),
      h('p', { class: 'study-cleared' }, 'Nothing left due today'),
    ];
  }

  function drawVerse() {
    let centered = false;
    let parts;
    if (s.phase === 'summary') [centered, parts] = [true, summary()];
    else if (s.phase === 'result') parts = s.segments.length ? result() : [line(NUMBER, VERSE)];
    else if (s.phase === 'recording' && listening()) parts = hearing();
    else if (s.phase === 'recording') {
      centered = true;
      parts = [h('p', { class: 'study-heading' }, `Reciting ${REFERENCE}...`), h('p', { class: 'study-muted' }, 'Tap the stop button when finished')];
    } else if (s.type === 'step') [centered, parts] = [true, [h('p', { class: 'study-heading' }, `Recite ${REFERENCE}`)]];
    else parts = [line(NUMBER, VERSE)];
    sheet.classList.toggle('study-centered', centered);
    sheet.replaceChildren(...parts);
  }

  function drawNotice() {
    const button = (label, action) => h('button', { type: 'button', class: 'study-text', onclick: action }, label);
    const dismiss = () => {
      s.notice = null;
      drawNotice();
    };
    const strip = (message, actions, extra, closable) => h('div', { class: 'study-notice' },
      h('div', {}, h('p', {}, message), extra, actions.length > 0 && h('div', { class: 'study-actions' }, ...actions)),
      closable && h('button', { type: 'button', class: 'study-close', 'aria-label': 'Dismiss', title: 'Dismiss', onclick: dismiss }, icon('close')));
    let shown = null;
    if (s.phase === 'summary') shown = null;
    else if (s.useMic && s.model === 'ask') {
      shown = strip('Verbatim needs microphone access to hear you recite.',
        [button('Allow', allow), button('Continue without mic', withoutMic)],
        h('p', {}, `Speech model: ${MODEL_MB} MB`));
    } else if (s.useMic && s.model === 'loading') {
      const loaded = `Speech model: ${Math.round(s.progress * MODEL_MB)} of ${MODEL_MB} MB`;
      const bar = notice.querySelector('progress');
      // Only the numbers change while it loads, so that the button keeps the focus.
      if (bar) {
        bar.value = s.progress;
        bar.previousElementSibling.textContent = loaded;
        return;
      }
      shown = strip(loaded, [button('Continue without mic', withoutMic)],
        h('progress', { max: '1', value: String(s.progress), 'aria-label': 'Speech model' }));
    } else if (s.notice === 'off') shown = strip('Microphone is off.', [button('Turn on', toggleMic)], null, true);
    else if (s.notice) shown = strip(s.notice, [], null, true);
    notice.replaceChildren(...(shown ? [shown] : []));
  }

  function drawControls() {
    const summed = s.phase === 'summary';
    const mode = s.useMic ? 'Microphone enabled (experimental)' : 'Manual mode (tap to enable mic)';
    pill.replaceChildren(icon(s.useMic ? 'mic' : 'micOff'));
    pill.setAttribute('aria-label', mode);
    pill.title = mode;
    pill.classList.toggle('on', s.useMic);
    pill.hidden = title.hidden = summed;

    if (summed) {
      return controls.replaceChildren(h('button', { type: 'button', class: 'study-pill study-primary', onclick: () => close() }, 'Done'));
    }
    if (s.phase === 'result') {
      const best = suggested();
      return controls.replaceChildren(h('div', { class: 'study-grades' }, ...GRADES.map((label, i) => h('button', {
        type: 'button',
        class: `study-grade study-${label.toLowerCase()}`,
        'data-suggested': best === i + 1,
        onclick: () => grade(i + 1),
      }, h('span', {}, label), h('small', {}, best === i + 1 ? 'Suggested' : '')))));
    }

    const recording = s.phase === 'recording';
    const paused = recording && listening() && s.paused;
    const stops = recording && !paused;
    const label = !recording ? 'Tap to recite' : stops ? 'Stop' : 'Resume';
    const act = !recording ? record : stops ? stop : resume;
    const help = recording && listening();
    // Until the microphone is answered for, there is nothing to recite to.
    const waiting = s.useMic && s.model !== 'ready';
    const state = !s.useMic ? 'Reciting...' : s.paused ? 'Paused' : 'Listening...';
    // The queue of this one verse: new, learning and due.
    const isNew = s.type === 'new';
    const counts = h('p', { class: 'study-queue' }, ...[[Number(isNew), 'new'], [Number(!isNew), 'learning'], [0, 'due']]
      .map(([count, name]) => h('span', { class: `study-${name}${count ? ' current' : ''}` }, String(count), h('span', { class: 'visually-hidden' }, ` ${name}`))));
    const gate = s.type !== 'step' && h('div', { class: 'study-gate', role: 'img', 'aria-label': `Learning: ${s.count} of 3` },
      h('span', {}, 'Learning'),
      h('span', {}, ...[0, 1, 2].map((i) => (i < s.count ? icon('done', 'study-passed') : icon('todo')))));
    const second = paused
      ? h('button', { type: 'button', class: 'study-round study-stop', 'aria-label': 'Stop', title: 'Stop', onclick: stop }, icon('stop'))
      : help && h('button', { type: 'button', class: 'study-round', 'aria-label': 'Pause', title: 'Pause', onclick: pause }, icon('pause'));

    controls.replaceChildren(...[
      help && h('button', { type: 'button', class: `study-outline${s.heard ? '' : ' study-held'}`, onclick: startOver }, 'Start over'),
      h('div', { class: 'study-row' },
        counts,
        h('div', { class: 'study-recite' },
          h('button', { type: 'button', class: `study-pill study-primary${stops ? ' study-stop' : ''}`, disabled: waiting, onclick: act },
            icon(stops ? 'stop' : s.useMic ? 'mic' : 'play'), label),
          recording && h('p', {}, state)),
        h('div', { class: 'study-side' }, second || gate)),
    ].filter(Boolean));
    if (recording) say(state);
  }

  // With `moved`, the focus goes to what comes next, since the control pressed is gone.
  function draw(moved) {
    say('');
    drawVerse();
    drawNotice();
    drawControls();
    if (moved) {
      const next = controls.querySelector('[data-suggested]') ?? controls.querySelector('.study-grade, .study-primary:not(:disabled)');
      next?.focus({ preventScroll: true });
      controls.scrollIntoView({ block: 'nearest' });
    }
  }

  // A page out of sight does not listen: the recitation pauses, and waits to be resumed.
  const away = () => {
    if (s.phase === 'recording' && listening() && !s.paused) pause();
  };
  const hidden = () => document.hidden && away();

  return {
    element,
    begin() {
      document.addEventListener('visibilitychange', hidden);
      addEventListener('pagehide', away);
      draw();
      notice.querySelector('button')?.focus({ preventScroll: true });
      element.scrollIntoView({ block: 'nearest' });
    },
    end() {
      s.over = true;
      document.removeEventListener('visibilitychange', hidden);
      removeEventListener('pagehide', away);
      clearTimeout(errorTimer);
      ear.close();
      element.remove();
    },
  };
}
