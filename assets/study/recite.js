// How Verbatim compares a recitation with its verse and grades it: the alignment of one verse, with the words
// that carry on into the next, ported from the app's PassageAlignment, DiffUtils and recitation grade.
import { doubleMetaphone } from './double-metaphone.js';

const normalize = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();

// The words of a text: whitespace and dashes separate them, and punctuation alone is not a word.
export const words = (text) => (text.match(/[^\s\u2013\u2014]+/g) ?? []).filter((w) => normalize(w));

const soundsLike = (a, b) => {
  const [x, y] = [normalize(a), normalize(b)];
  return Boolean(x && y) && doubleMetaphone(x)[0] === doubleMetaphone(y)[0];
};

export const heardWord = (word) =>
  word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').toLowerCase().replace(/^i(?=$|['\u2019](?:m|ve|ll|d)$)/, 'I');

// Each cost outweighs any number of the next: a mistake, a word said in place of the right one, a gap.
const MISTAKE = 2 ** 30;
const WRONG = MISTAKE + 2 ** 12;
const GAP = 1;

// The least costly way to turn the words of the text into the words said.
function align(text, heard) {
  const n = text.length;
  const m = heard.length;
  // Two layers: whether the word of the text before was left out.
  const cost = [0, 1].map(() => Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(Infinity)));
  const from = [0, 1].map(() => Array.from({ length: n + 1 }, () => new Array(m + 1)));
  const offer = (layer, i, j, value, step) => {
    if (value < cost[layer][i][j]) {
      cost[layer][i][j] = value;
      from[layer][i][j] = step;
    }
  };
  cost[0][0][0] = 0;
  const join = (list, end, k) => list.slice(end - k, end).join('');
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      // Left out first, so that of equal ways an unsaid word goes as late in the text as it can.
      if (i) {
        offer(1, i, j, cost[1][i - 1][j] + MISTAKE, [1, i - 1, j]);
        offer(1, i, j, cost[0][i - 1][j] + MISTAKE + GAP, [0, i - 1, j]);
      }
      for (const layer of [0, 1]) {
        if (j) offer(layer, i, j, cost[layer][i][j - 1] + MISTAKE, [layer, i, j - 1, 'added']);
        if (!i || !j) continue;
        offer(0, i, j, cost[layer][i - 1][j - 1] + (text[i - 1] === heard[j - 1] ? 0 : WRONG), [layer, i - 1, j - 1]);
        // Recognition splits words ("to morrow") and joins them.
        for (const k of [2, 3]) {
          if (j >= k && join(heard, j, k) === text[i - 1]) offer(0, i, j, cost[layer][i - 1][j - k], [layer, i - 1, j - k, 'right']);
          if (i >= k && join(text, i, k) === heard[j - 1]) offer(0, i, j, cost[layer][i - k][j - 1], [layer, i - k, j - 1, 'right']);
        }
      }
    }
  }
  const least = (i) => Math.min(cost[0][i][m], cost[1][i][m]);
  // The pairs of the best way through the first `end` words.
  const path = (end) => {
    let layer = cost[1][end][m] <= cost[0][end][m] ? 1 : 0;
    let [i, j] = [end, m];
    const steps = [];
    while (i || j) {
      const [l, pi, pj, kind] = from[layer][i][j];
      steps.push({ i: pi, j: pj, toI: i, toJ: j, kind });
      [layer, i, j] = [l, pi, pj];
    }
    return steps.reverse();
  };
  return { least, path };
}

// Marks the words said again that are not mistakes: a run of two or more already said, or one beside itself.
function forgiveRepeats(segments) {
  const rights = segments.filter((s) => s.type === 'match').map((s) => s.key);
  const longest = (run, at) => {
    let best = 0;
    for (let s = 0; s < rights.length; s++) {
      let k = 0;
      while (at + k < run.length && rights[s + k] === run[at + k]) k++;
      best = Math.max(best, k);
    }
    return best;
  };
  for (let k = 0; k < segments.length;) {
    if (segments[k].type !== 'extra') {
      k++;
      continue;
    }
    let end = k;
    while (end < segments.length && segments[end].type === 'extra') end++;
    const run = segments.slice(k, end).map((s) => s.key);
    for (let p = 0; p < run.length;) {
      let length = longest(run, p);
      if (length < 2) {
        const before = segments[k + p - 1];
        const after = p === run.length - 1 ? segments[end] : null;
        length = (before && before.type !== 'extra' && before.key === run[p]) || (after?.type === 'match' && after.key === run[p]) ? 1 : 0;
      }
      for (let q = 0; q < length; q++) segments[k + p + q].type = 'repetition';
      p += Math.max(length, 1);
    }
    k = end;
  }
}

// A run of words left out and words added that sounds the same is the text's words.
function heal(segments) {
  const out = [];
  for (let i = 0; i < segments.length;) {
    let end = i;
    while (end < segments.length && segments[end].type !== 'match') end++;
    if (end === i) {
      out.push(segments[i++]);
      continue;
    }
    const run = segments.slice(i, end);
    const missing = run.filter((s) => s.type === 'missing');
    const extra = run.filter((s) => s.type === 'extra');
    const healed = missing.length && extra.length && soundsLike(missing.map((s) => s.text).join(''), extra.map((s) => s.text).join(''));
    out.push(...(healed ? missing.map((s) => ({ ...s, type: 'match' })) : run));
    i = end;
  }
  return out;
}

// What was said of `verse`, compared with it. Segments are match, missing, extra, substitution, repetition
// and carried (words of `next` the recitation went on into), each with the word of the verse it stands for.
export function compare(verse, next, spoken) {
  const own = words(verse);
  const all = [...own, ...words(next)];
  const said = words(spoken);
  const text = all.map(normalize);
  const heard = said.map(normalize);
  const { least, path } = align(text, heard);
  let end = own.length;
  for (let i = own.length + 1; i <= all.length; i++) if (least(i) <= least(end)) end = i;

  let segments = [];
  for (const step of path(end)) {
    const unsaid = step.toI - step.i;
    const added = step.toJ - step.j;
    if (step.kind === 'added') segments.push({ type: 'extra', text: said[step.j], key: heard[step.j], word: -1 });
    else if (!added) segments.push({ type: 'missing', text: all[step.i], key: text[step.i], word: step.i });
    else {
      for (let w = step.i; w < step.i + unsaid; w++) {
        const right = step.kind === 'right' || text[w] === heard[step.j];
        segments.push(right
          ? { type: 'match', text: all[w], key: text[w], word: w }
          : { type: 'substitution', text: all[w], wrong: said[step.j], key: heard[step.j], word: w });
      }
    }
  }

  // Past the verse's last word, only the stretch of the next verse from its first word said right to its
  // last is carried on. Every other word said there is a word added.
  let tail = segments.length;
  while (tail && (segments[tail - 1].word < 0 || segments[tail - 1].word >= own.length)) tail--;
  const carried = segments.slice(tail).filter((s) => s.type === 'match');
  const first = carried.length ? segments.indexOf(carried[0]) : -1;
  const last = carried.length ? segments.indexOf(carried.at(-1)) : -1;
  segments = segments.filter((s, q) => {
    if (q < tail) return true;
    if (q >= first && q <= last) return s.type === 'match';
    if (s.type === 'substitution') Object.assign(s, { type: 'extra', text: s.wrong, word: -1 });
    return s.type !== 'missing';
  });
  segments = heal(segments);
  forgiveRepeats(segments);
  for (const s of segments) if (s.word >= own.length) s.type = 'carried';
  return segments;
}

export const isError = (s) => ['missing', 'extra', 'substitution'].includes(s.type);

// The words said, as they are shown while the recitation goes on: a word said right as the verse spells it,
// any other as it was heard. Words not said yet are not shown.
export const transcript = (segments) => segments
  .filter((s) => s.type === 'match' || s.type === 'extra' || s.type === 'substitution')
  .map((s) => (s.type === 'match' ? s.text : heardWord(s.wrong ?? s.text)))
  .join(' ');

// Good with no mistake, Hard with one or two, Again with more.
export const gradeForErrors = (errors) => (errors > 2 ? 1 : errors ? 2 : 3);

// More of the words said are not the verse's than are, and more of the verse is unsaid than said.
export function isWrongText(segments) {
  const count = (...types) => segments.filter((s) => types.includes(s.type)).length;
  const right = count('match');
  return count('extra', 'substitution') > right && count('missing', 'substitution') > right;
}

// Whether the recitation stopped too soon but went mostly right: the app then asks the user to finish.
export function stoppedTooSoon(segments) {
  const types = segments.filter((s) => s.type !== 'repetition').map((s) => s.type);
  const unsaid = (i) => types[i] === 'missing';
  const runStart = (end) => {
    let start = end;
    while (start > 0 && unsaid(start - 1) === unsaid(end - 1)) start--;
    return start;
  };
  const right = (from, to) => types.slice(from, to).filter((t) => t === 'match').length;
  let end = types.length;
  while (end > 0) {
    if (unsaid(end - 1)) {
      end = runStart(end);
      continue;
    }
    const start = runStart(end);
    const gap = start === 0 ? 0 : start - runStart(start);
    if ((end === types.length && right(start, end) > 2) || gap <= 2 || gap <= end - start) break;
    end = start;
  }
  return types.length - end > 2 && right(0, end) * 2 > end;
}
