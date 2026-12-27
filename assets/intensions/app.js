// The home screen of inTensions on its page. It does what the app does (lib/features/home and lib/core of the app),
// with its words. The list is kept in memory only: nothing is stored or sent, and a reload starts afresh.
// What a visitor types is only ever set as text.

const DAY = 86400000, HOUR = 3600000, MINUTE = 60000;
const END_HOUR = 3; // A day ends at 3:00, the app's default.
const PRESET_DURATIONS = [60, 240], PRESET_TIMES = [15 * 60, 18 * 60, 21 * 60];

const $ = (selector) => document.querySelector(selector);
const app = $('.intapp'), screen = app.querySelector('.screen'), fabs = app.querySelector('.fabs > div'), said = $('#said');

/* Elements. */

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key in el && typeof value !== 'string') el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return el;
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

const button = (label, onclick, { cls = 'pill', glyph, ...props } = {}) =>
  h('button', { type: 'button', class: cls, onclick, ...props }, glyph && icon(glyph), h('span', {}, label));
const iconButton = (glyph, label, onclick, props = {}) =>
  h('button', { type: 'button', class: 'iconbutton', onclick, 'aria-label': label, title: label, ...props }, icon(glyph));

/* Time. */

const date = (t) => new Date(t);
const at = (t, hour, minute = 0) => { const d = date(t); d.setHours(hour, minute, 0, 0); return d.getTime(); };
const addDays = (t, days) => { const d = date(t); d.setDate(d.getDate() + days); return d.getTime(); };
const utcDay = (t) => { const d = date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
const daysBetween = (from, to) => Math.round((utcDay(to) - utcDay(from)) / DAY);
const isSameDate = (a, b) => utcDay(a) === utcDay(b);
const isAtEndOfDay = (t) => t === at(t, END_HOUR);
const nextEndOfDay = (from) => (from < at(from, END_HOUR) ? at(from, END_HOUR) : addDays(at(from, END_HOUR), 1));
const startOfDay = (t) => addDays(nextEndOfDay(t), -1);

const formatTime = (t) => date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const formatDate = (t) => date(t).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
const formatDateTime = (t) => `${formatDate(t)} at ${formatTime(t)}`;

function naturalDay(t, hasTime, snooze = false, now = Date.now()) {
  const time = hasTime ? ` at ${formatTime(t)}` : '';
  const days = daysBetween(now, t);
  const weekday = date(t).toLocaleDateString('en-US', { weekday: 'long' });
  if (days === 0) return `today${time}`;
  if (days === 1) return `tomorrow${time}`;
  if (days > 1 && days < 7) return `this coming ${weekday}${time}`;
  if (days >= 7 && days < 14) return `next ${weekday}${time}`;
  if (days >= 14 && days < 35) {
    const word = ['two', 'three', 'four'][Math.floor(days / 7) - 2];
    return `${snooze ? '' : 'in '}${word} ${weekday}s${time}`;
  }
  const sameYear = date(t).getFullYear() === date(now).getFullYear();
  const day = date(t).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: sameYear ? undefined : 'numeric' });
  return `${snooze ? '' : 'on '}${day}${time}`;
}

function naturalDue(t, hasTime, snooze = false, now = Date.now()) {
  const prefix = (text) => (snooze ? text : `in ${text}`);
  const difference = t - now;
  const hours = Math.trunc(difference / HOUR), minutes = Math.trunc(difference / MINUTE);
  if (hasTime && difference >= 0 && hours < 23) {
    if (minutes < 2) return prefix('a minute');
    if (minutes < 60) return prefix(`${minutes} minutes`);
    if (hours < 2) return prefix('about an hour');
    if (hours < 6) return snooze ? `${hours} hours` : `at ${formatTime(t)}`;
    return prefix(`${hours} hours`);
  }
  return naturalDay(t, hasTime, snooze, now);
}

/* Repeat settings, Org style: ".+2d/4d". */

const UNITS = { h: 'hour', d: 'day', w: 'week', m: 'month', y: 'year' };
const UNIT_HOURS = { h: 1, d: 24, w: 168, m: 720, y: 8760 };
const amount = (n, unit) => `${n} ${UNITS[unit]}${n === 1 ? '' : 's'}`;

function parseRepeater(text) {
  const m = /^(\.\+|\+\+|\+)(\d+)([hdwmy])(?:\/(\d+)([hdwmy]))?$/.exec(text ?? '');
  return m && { type: m[1], interval: +m[2], unit: m[3], max: m[4] ? +m[4] : null, maxUnit: m[5] ?? null };
}
const formatRepeater = (r) => `${r.type}${r.interval}${r.unit}${r.max ? `/${r.max}${r.maxUnit}` : ''}`;

function shift(base, n, unit) {
  if (unit === 'h') return base + n * HOUR;
  if (unit === 'd') return addDays(base, n);
  if (unit === 'w') return addDays(base, 7 * n);
  const d = date(base), day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + (unit === 'y' ? 12 * n : n));
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return d.getTime();
}

// When a repeating habit that is done comes back, and when it is then due.
function schedule(habit, completion, now) {
  const r = parseRepeater(habit.repeater);
  const hourly = r.unit === 'h';
  const scheduled = habit.snoozeUntil ?? (hourly ? completion : startOfDay(now));
  let next;
  if (r.type === '+') next = shift(scheduled, r.interval, r.unit);
  else if (r.type === '.+') next = shift(hourly ? completion : startOfDay(completion), r.interval, r.unit);
  else {
    let k = 1;
    for (next = shift(scheduled, r.interval, r.unit); next <= now; next = shift(scheduled, r.interval * k, r.unit)) k++;
  }
  const dayAfter = nextEndOfDay(completion);
  const later = next > dayAfter;
  const due = r.max ? shift(shift(next, -r.interval, r.unit), r.max, r.maxUnit) : later ? dayAfter : next;
  return { snoozeUntil: next > now ? next : null, dueDate: due, hasDueTime: hourly && (!later || Boolean(r.max)) };
}

/* The list. */

let nextId = 0;
const newItem = (name, props = {}) => ({
  id: Date.now() + nextId++, name, priority: null, isHabit: false, isDone: false, dueDate: null, hasDueTime: false,
  snoozeUntil: null, forDuration: false, toEndOfDay: false, doneDates: [], doneAt: null, hasDoneAtTime: false,
  repeater: null, redAfter: null, context: null, after: [], ...props,
});

const effectiveDue = (item) => item.dueDate ?? at(addDays(item.id, 1), 23, 59);

// Sorts by the place the user gave and by the due date together, as the app does.
function sort(items) {
  const unique = (values) => [...new Set(values)].sort((a, b) => a - b);
  const priorities = unique(items.filter((i) => i.priority !== null).map((i) => i.priority));
  for (const item of items) if (item.priority !== null) item.priority = priorities.indexOf(item.priority);
  const active = items.filter((i) => !i.isDone);
  const places = unique(active.filter((i) => i.priority !== null).map((i) => i.priority));
  const dates = unique(active.map(effectiveDue));
  const rank = new Map(items.map((item) => {
    if (item.priority === null || item.isDone) return [item, -1];
    const k = places.indexOf(item.priority), n = dates.indexOf(effectiveDue(item));
    return [item, Math.trunc(0.5 * (k * k + k * (2 * n + 3) + n * (n + 1)))];
  }));
  return items.sort((a, b) => rank.get(a) - rank.get(b) || a.id - b.id);
}

function freeName(items, name, ignoring, taken = []) {
  const normal = (text) => text.trim().toLowerCase();
  const existing = new Set([...items.filter((i) => !i.isDone && i.id !== ignoring).map((i) => normal(i.name)), ...taken.map(normal)]);
  let free = name.trim();
  for (let n = 1; existing.has(normal(free)); n++) free = `${name.trim()} (${n})`;
  return free;
}

const contextsOf = (list) =>
  [...new Set(list.items.filter((i) => !i.isDone && i.context).map((i) => i.context))].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));

/* What is out of the way, and why. */

const hasOwnSnooze = (item) => item.snoozeUntil !== null && item.snoozeUntil > Date.now();
const contextSnooze = (name) => {
  const snooze = name ? list.snoozes[name] : undefined;
  return snooze && (snooze.until === null || snooze.until > Date.now()) ? snooze : null;
};
const isSnoozed = (item) => hasOwnSnooze(item) || contextSnooze(item.context) !== null;
const byId = (id) => list.items.find((i) => i.id === id);
const firstsOf = (item) => (item.isDone ? [] : item.after.map(byId).filter((i) => i && !i.isDone && !i.isHabit));
const waitingFor = (item) => list.items.filter((other) => firstsOf(other).includes(item));
const isWaiting = (item) => firstsOf(item).length > 0;
const isAway = (item) => isWaiting(item) || isSnoozed(item);
const waitsFor = (item, other) => firstsOf(item).some((first) => first === other || waitsFor(first, other));

function sections() {
  const result = { waiting: [], snoozed: [], unprioritized: [], main: [] };
  for (const item of list.items) {
    if (item.isDone) continue;
    result[isWaiting(item) ? 'waiting' : isSnoozed(item) ? 'snoozed' : item.priority === null ? 'unprioritized' : 'main'].push(item);
  }
  return result;
}

/* The lines under a name. */

const isScheduled = (item) => item.doneAt !== null && item.doneAt > Date.now();
function overdueFrom(item) {
  if (item.dueDate === null || item.hasDueTime) return item.dueDate;
  return at(addDays(item.dueDate, 1), END_HOUR);
}
function stateOf(item) {
  if (isScheduled(item)) return 'scheduled';
  if (isSnoozed(item)) return 'snoozed';
  if (!item.isHabit && item.dueDate !== null && overdueFrom(item) < Date.now()) return 'overdue';
  if (item.priority === null) return 'unprioritized';
  return item.isHabit ? 'habit' : 'normal';
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function frequency(days) {
  const month = 30.44, year = 365.25;
  if (days <= 0) return '';
  if (days < 1.5) return 'Averaging about once a day';
  if (days < 2.5) return 'Averaging every other day';
  if (days < 6.5) return `Averaging once every ${plural(Math.round(days), 'day')}`;
  if (days < 10.5) return 'Averaging about once a week';
  if (days < month - 3.5) return `Averaging once every ${plural(Math.round(days / 7), 'week')}`;
  if (days < month * 1.5) return 'Averaging about once a month';
  if (days < year - month / 2) return `Averaging once every ${plural(Math.round(days / month), 'month')}`;
  if (days < year * 1.5) return 'Averaging about once a year';
  return `Averaging once every ${plural(Math.round(days / year), 'year')}`;
}

function habitLines(item) {
  if (!item.doneDates.length) return 'Never done before';
  const now = Date.now(), done = [...item.doneDates].sort((a, b) => a - b), last = done.at(-1);
  const since = now - last, days = daysBetween(last, now), whole = Math.floor(since / DAY);
  let text;
  if (isSameDate(last, now)) {
    if (isAtEndOfDay(last)) text = 'Today';
    else if (since < MINUTE) text = 'Just now';
    else if (since < HOUR) text = `${plural(Math.floor(since / MINUTE), 'minute')} ago`;
    else text = `${plural(Math.floor(since / HOUR), 'hour')} ago`;
  } else if (days === 1) text = 'Yesterday';
  else if (days < 7) text = `${days} days ago`;
  else if (whole < 30) text = `About ${plural(Math.round(whole / 7), 'week')} ago`;
  else if (whole < 365) text = `About ${plural(Math.round(whole / 30), 'month')} ago`;
  else text = `About ${plural(Math.round(whole / 365), 'year')} ago`;

  const toNow = Math.trunc(since / HOUR) / 24;
  let average = toNow;
  if (done.length > 1) {
    const gaps = done.slice(1).map((t, i) => Math.trunc((t - done[i]) / HOUR) / 24);
    gaps.push(toNow);
    average = Math.exp(gaps.reduce((sum, gap) => sum + Math.log(Math.max(gap, 0.001)), 0) / gaps.length);
  }
  const often = frequency(average);
  return `Last done: ${text}${often ? `\n(${often})` : ''}`;
}

function overdueLine(item) {
  const since = Date.now() - overdueFrom(item), days = Math.floor(since / DAY), hours = Math.floor(since / HOUR);
  if (days === 0) return hours < 1 ? 'A few minutes overdue' : `${plural(hours, 'hour')} overdue`;
  if (days < 7) return `${plural(days, 'day')} overdue`;
  if (days < 30) return `${plural(Math.round(days / 7), 'week')} overdue`;
  if (days < 365) return `${plural(Math.round(days / 30), 'month')} overdue`;
  return `${plural(Math.round(days / 365), 'year')} overdue`;
}

function normalLine(item) {
  const now = Date.now();
  if (item.dueDate !== null) {
    return `Due ${naturalDue(item.dueDate, item.hasDueTime, false, now > item.dueDate ? item.dueDate : now)}`;
  }
  const since = now - item.id, days = Math.floor(since / DAY), hours = Math.floor(since / HOUR);
  if (days < 1) return hours < 1 ? 'just added' : `On list for ${plural(hours, 'hour')}`;
  if (daysBetween(item.id, now) === 1) return 'On list for a day';
  if (days < 7) return `On list for ${plural(days, 'day')}`;
  const about = (n, unit) => (n <= 1 ? `On list for about a ${unit}` : `On list for about ${n} ${unit}s`);
  if (days < 30) return about(Math.round(days / 7), 'week');
  if (days < 365) return about(Math.round(days / 30), 'month');
  return about(Math.round(days / 365), 'year');
}

function snoozeTime(until, forDuration, toEndOfDay, hasTime) {
  if (toEndOfDay) return 'until tomorrow';
  if (forDuration && Math.trunc((until - Date.now()) / HOUR) < 23) return `for ${naturalDue(until, true, true)}`;
  if (hasTime && isSameDate(until, Date.now())) return `until ${formatTime(until)}`;
  return `until ${naturalDay(until, hasTime, true)}`;
}

function snoozeLines(item) {
  const lines = [];
  if (hasOwnSnooze(item)) {
    const toMoment = item.forDuration || (!item.toEndOfDay && parseRepeater(item.repeater)?.unit === 'h');
    lines.push(`Snoozed ${snoozeTime(item.snoozeUntil, item.forDuration, item.toEndOfDay, toMoment || !isAtEndOfDay(item.snoozeUntil))}`);
  }
  const snooze = contextSnooze(item.context);
  if (snooze) {
    lines.push(snooze.until === null ? `'${item.context}' snoozed`
      : `'${item.context}' snoozed ${snoozeTime(snooze.until, snooze.forDuration, snooze.toEndOfDay, !isAtEndOfDay(snooze.until))}`);
  }
  return lines.join('\n');
}

function stateLine(item) {
  switch (stateOf(item)) {
    case 'scheduled': return `Completes automatically ${naturalDue(item.doneAt, item.hasDoneAtTime)}`;
    case 'snoozed':
      if (item.priority === null) return `unprioritized${item.isHabit ? ' habit' : ''}\n${snoozeLines(item)}`;
      return item.isHabit ? `${snoozeLines(item)}\n${habitLines(item)}` : snoozeLines(item);
    case 'overdue': return overdueLine(item);
    case 'habit': return habitLines(item);
    default: return normalLine(item);
  }
}

function names(items) {
  const name = [...items[0].name];
  const short = name.length > 40 ? `${name.slice(0, 39).join('')}\u2026` : items[0].name;
  return `'${short}'${items.length > 1 ? ` and ${items.length - 1} more` : ''}`;
}

// An item of the start keeps the line its page gave it until something happens to it.
const signature = (item) => JSON.stringify([item.isHabit, item.dueDate, item.snoozeUntil, item.doneDates, item.doneAt, item.after, contextSnooze(item.context), waitingFor(item).length]);

function linesOf(item) {
  if (item.note && item.signature === signature(item)) return item.note;
  const before = waitingFor(item);
  return [
    isWaiting(item) ? `Waiting for ${names(firstsOf(item))}` : null,
    stateLine(item),
    before.length ? `Before ${names(before)}` : null,
  ].filter(Boolean).join('\n');
}

function redness(item) {
  const time = parseRepeater(item.redAfter);
  if (!item.isHabit || !time || isWaiting(item) || ['snoozed', 'scheduled'].includes(stateOf(item))) return 0;
  const since = item.doneDates.length ? Math.max(...item.doneDates) : item.id;
  const whole = shift(since, time.interval, time.unit) - since;
  return Math.min(Math.max((Date.now() - since) / whole, 0), 1);
}

/* The score of a habit. */

const FAMILIARITY = [[0, 0], [7, 0.1], [30, 0.3], [122, 0.5], [183, 0.8], [365, 0.9], [548, 1]];

function habitScore(habit) {
  const goal = habit.repeater ? parseRepeater(habit.repeater) : { interval: 1, unit: 'd' };
  const length = goal.max ?? goal.interval, unit = goal.maxUnit ?? goal.unit, now = Date.now();
  const done = habit.doneDates.filter((t) => t <= now);
  const start = Math.min(habit.id, ...done), firstDay = startOfDay(start);
  const months = (from, to) => {
    const n = (date(to).getFullYear() - date(from).getFullYear()) * 12 + date(to).getMonth() - date(from).getMonth();
    return shift(from, n, 'm') <= to ? n : n - 1;
  };
  const periodOf = (t) => Math.trunc({
    h: () => Math.trunc((t - start) / HOUR),
    d: () => daysBetween(firstDay, startOfDay(t)),
    w: () => Math.trunc(daysBetween(firstDay, startOfDay(t)) / 7),
    m: () => months(firstDay, startOfDay(t)),
    y: () => Math.trunc(months(firstDay, startOfDay(t)) / 12),
  }[unit]() / length);
  const periodsDone = new Set(done.map(periodOf));
  const current = periodOf(now);
  const periods = current + (periodsDone.has(current) ? 1 : 0);
  const age = (now - start) / DAY;
  const next = FAMILIARITY.findIndex(([days]) => age < days);
  let familiarity = age <= 0 ? 0 : 1;
  if (next > 0 && age > 0) {
    const [d0, s0] = FAMILIARITY[next - 1], [d1, s1] = FAMILIARITY[next];
    familiarity = s0 + ((s1 - s0) * (age - d0)) / (d1 - d0);
  }
  const consistency = periods <= 0 ? 0 : periodsDone.size / periods;
  const habituation = Math.min(done.length / (length * UNIT_HOURS[unit] >= UNIT_HOURS.w ? 24 : 56), 1);
  return { total: (consistency + habituation + familiarity) / 3, consistency, habituation, familiarity };
}

/* The list as it starts, from the page. */

let list = { items: [], snoozes: {} };
const selected = new Set();

{
  const now = Date.now();
  list.items = [...app.querySelectorAll('.item')].map((row, i) => {
    const { habit, priority, done, due, snoozed } = row.dataset;
    const isHabit = habit !== undefined;
    const last = done === undefined ? null : now - Math.max(+done * HOUR, 1000);
    return newItem(row.querySelector('span').textContent, {
      id: now - (isHabit ? 40 * DAY : due ? 800 * DAY : 0) - 10000 + i,
      note: row.querySelector('small').textContent,
      priority: priority === undefined ? null : +priority,
      isHabit,
      doneDates: last === null ? [] : Array.from({ length: 30 }, (_, n) => addDays(last, n - 29)),
      dueDate: due ? at(addDays(now, +due), END_HOUR) : isHabit ? nextEndOfDay(now) : null,
      snoozeUntil: snoozed === undefined ? null : nextEndOfDay(now),
      toEndOfDay: snoozed !== undefined,
    });
  });
  sort(list.items);
  for (const item of list.items) item.signature = signature(item);
}

/* Undo and redo. */

let history = [JSON.stringify(list)], position = 0;

// Makes a change one undo step. What was undone stays reachable, as in the app.
function commit(change) {
  change();
  sort(list.items);
  const state = JSON.stringify(list);
  if (state !== history[position]) {
    history.push(...history.slice(position, -1).reverse(), state);
    // Undoing far and then doing something repeats the way back each time: the oldest go.
    history = history.slice(-200);
    position = history.length - 1;
  }
  render();
}

function go(by) {
  if (position + by < 0 || position + by >= history.length) return;
  position += by;
  list = JSON.parse(history[position]);
  for (const id of selected) if (!byId(id)) selected.delete(id);
  render();
  announce(by < 0 ? 'Undo' : 'Redo');
}
$('#undo').addEventListener('click', () => go(-1));
$('#redo').addEventListener('click', () => go(1));

const announce = (text) => { said.textContent = ''; setTimeout(() => { said.textContent = text; }, 50); };
const sayItem = (item) => announce(`${item.name}. ${linesOf(item)}`);

/* Toasts, one after another. */

const toasts = [];
let showing = null;

const topDialog = () => [...app.querySelectorAll('dialog[open]')].at(-1);

function toast(message, seconds = 6) {
  toasts.push({ message, seconds });
  if (!showing) nextToast();
}

function nextToast() {
  const next = toasts.shift();
  if (!next) return;
  let start = null;
  const el = h('div', { class: 'toast', popover: 'manual' }, icon('check_circle_outline'), h('p', {}, next.message));
  const close = () => {
    if (showing?.el !== el) return;
    clearTimeout(showing.timer);
    el.remove();
    showing = null;
    nextToast();
  };
  // A tap dismisses it, and so does a swipe to a side.
  el.addEventListener('pointerdown', (e) => { start = e.clientX; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => { if (start !== null) el.style.translate = `${e.clientX - start}px`; });
  el.addEventListener('pointerup', () => close());
  el.addEventListener('pointercancel', () => { start = null; el.style.translate = ''; });
  showing = { el, timer: setTimeout(close, next.seconds * 1000) };
  raiseToast();
  announce(next.message);
}

// Above the dialog on top, which alone takes input while it is open.
function raiseToast() {
  if (!showing) return;
  (topDialog() ?? app).append(showing.el);
  if (showing.el.matches(':popover-open')) showing.el.hidePopover();
  showing.el.showPopover();
}

/* Dialogs. */

function moveSaid() { (topDialog() ?? app).append(said); }

// Opens a dialog. Resolves with what it was closed with, or undefined if it was dismissed.
function dialog({ title, content = [], actions = [], closable = true, label, cls = '' }) {
  const opener = document.activeElement?.dataset.key;
  let finish;
  const el = h('dialog', { class: `ask ${cls}`, 'aria-label': label });
  const closed = new Promise((resolve) => { finish = resolve; });
  let isClosed = false;
  const close = (result) => {
    if (isClosed) return;
    isClosed = true;
    if (showing && el.contains(showing.el)) app.append(showing.el);
    app.append(said);
    el.close();
    el.remove();
    raiseToast();
    moveSaid();
    finish(result);
    if (!topDialog()) refocus(opener);
  };
  const heading = h('h2', {}, title);
  el.append(h('div', { class: 'box' },
    h('header', {}, heading, closable && iconButton('close', 'Close dialog', () => close())),
    h('div', { class: 'content' }, content),
    actions.length > 0 && h('footer', {}, actions)));
  if (!label) { heading.id = `title-${nextId++}`; el.setAttribute('aria-labelledby', heading.id); }
  el.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  // A browser may close it itself, on a second Escape.
  el.addEventListener('close', () => close());
  // A press beside it dismisses it.
  let beside = false;
  el.addEventListener('pointerdown', (e) => { beside = e.target === el; });
  el.addEventListener('click', (e) => { if (beside && e.target === el) close(); });
  app.append(el);
  el.showModal();
  raiseToast();
  moveSaid();
  return { el, close, closed, heading };
}

/* Focus. */

let lastKey = null;
document.addEventListener('focusin', (e) => { if (e.target.dataset?.key) lastKey = e.target.dataset.key; });

const find = (key) => (key ? app.querySelector(`[data-key="${CSS.escape(key)}"]`) : null);
// Puts the focus back where it was, or if that is gone, on the add button.
function refocus(key = lastKey) {
  const active = document.activeElement;
  if (active && active !== document.body && active.isConnected) return;
  (find(key) ?? find('fab:Add item'))?.focus({ preventScroll: true });
}

/* The home screen. */

const open = { snoozed: true, waiting: false };

function toggle(item) {
  if (!selected.delete(item.id)) selected.add(item.id);
  render();
}
const clearSelection = () => { selected.clear(); render(); };
const selection = () => list.items.filter((i) => selected.has(i.id));

function row(item) {
  const state = stateOf(item);
  const red = redness(item);
  const isSelected = selected.has(item.id);
  const classes = ['item', item.isHabit && 'habit',
    (item.priority === null || isAway(item) || isScheduled(item)) && 'faded',
    (state === 'overdue' || state === 'scheduled') && 'overdue', red > 0 && 'red'];
  return h('li', {}, h('button', {
    type: 'button', class: classes.filter(Boolean).join(' '), 'aria-pressed': String(isSelected), 'data-key': `item:${item.id}`,
    style: red > 0 ? `--redness: ${Math.round(red * 100)}%` : null, onclick: () => toggle(item),
  },
  h('span', {}, red >= 1 && h('span', { role: 'img', 'aria-label': 'Left undone too long' }, icon('hourglass_bottom')), item.name),
  ' ', h('small', {}, linesOf(item))));
}

const rows = (items) => h('ul', {}, items.map(row));

// A section at the bottom that opens and closes. Its button, if any, lies on the line that does that.
function collapsed(name, title, items, action) {
  const details = h('details', { open: open[name] },
    h('summary', { 'data-key': `section:${name}` }, h('h2', { class: action ? 'visually-hidden' : '' }, title), icon('expand_more')),
    rows(items));
  details.addEventListener('toggle', () => { open[name] = details.open; });
  return h('div', { class: name }, details, action);
}

function contextBar() {
  return h('div', { class: 'contexts' }, contextsOf(list).map((name) => {
    const snoozed = contextSnooze(name) !== null;
    const count = list.items.filter((i) => !i.isDone && i.context === name).length;
    return button(snoozed ? `${name} (${count})` : name, () => (snoozed ? unsnoozeContext(name) : snoozeContext(name)), {
      cls: `pill context${snoozed ? ' hollow' : ''}`, glyph: snoozed ? 'snooze' : undefined,
      title: snoozed ? `Unsnooze '${name}'` : `Snooze '${name}'`, 'data-key': `context:${name}`,
    });
  }));
}

function renderScreen() {
  const s = sections();
  if (!list.items.some((i) => !i.isDone)) {
    screen.replaceChildren(h('p', { class: 'empty' }, "You don't have any items yet!\nClick the '+' button to get started."));
    return;
  }
  const unsnoozeButton = button(`Unsnooze ${plural(s.snoozed.length, 'item')}`, unsnoozeAll,
    { glyph: 'alarm_off', title: 'Unsnooze all snoozed items', 'data-key': 'unsnooze-all' });
  screen.replaceChildren(...[
    contextsOf(list).length > 0 && contextBar(),
    s.unprioritized.length > 0 && h('section', { class: 'unprioritized' },
      h('h2', { class: 'visually-hidden' }, 'Unprioritized'),
      button('Prioritize all unprioritized', prioritizeUnprioritized, { glyph: 'compare_arrows', title: 'Prioritize all unprioritized items', 'data-key': 'prioritize' }),
      h('hr'), rows(s.unprioritized), s.main.length > 0 && h('div', { class: 'gap' }, h('hr'))),
    h('ul', { class: 'main' }, s.main.map(row)),
    s.waiting.length > 0 && collapsed('waiting', `Waiting (${s.waiting.length})`, s.waiting),
    s.snoozed.length > 0 && collapsed('snoozed', `Snoozed (${s.snoozed.length})`, s.snoozed, unsnoozeButton),
  ].filter(Boolean));
}

/* The floating buttons. */

function fab(label, glyph, onclick, kind = '') {
  return h('button', { type: 'button', class: `fab ${kind}`, 'aria-label': label, 'data-key': `fab:${label}`, onclick },
    h('span', { 'aria-hidden': 'true' }, label), icon(glyph));
}

function selectionButtons() {
  const items = selection();
  return [
    [fab('Delete', 'delete_forever', remove, 'danger')],
    [fab('Deselect all', 'deselect', clearSelection)],
    [fab('Edit', 'edit', editSelected), items.length === 1 && fab('Split', 'call_split', splitSelected),
      fab('Prioritize selected', 'compare_arrows', prioritize, 'primary')],
    [fab('Snooze', 'snooze', snoozeSelected), items.some(isSnoozed) && fab('Unsnooze', 'alarm_off', unsnoozeSelected)],
    [items.some(isScheduled) && fab('Cancel scheduled completion', 'cancel_schedule_send', cancelScheduled),
      fab('Custom done date', 'history', doneOn, 'primary'), fab('Done yesterday', 'call_missed', doneYesterday, 'primary'),
      fab('Done today', 'check', doneToday, 'done')],
  ];
}

const group = (buttons) => h('div', { class: 'group' }, buttons.filter(Boolean));
const canSort = () => { const s = sections(); return s.main.length + s.unprioritized.length >= 2; };

function renderFabs() {
  fabs.replaceChildren(...(selected.size
    ? selectionButtons().map(group)
    : [canSort() && group([fab('Prioritize all', 'swap_vert', sortPage)]), group([fab('Add item', 'add', addItem)])].filter(Boolean)));
  fit(fabs);
}

// Buttons that do not fit on the screen shrink together.
function fit(column) {
  column.style.scale = '';
  const scale = (innerHeight - 80) / column.offsetHeight;
  if (scale < 1) column.style.scale = String(scale);
}

let sorting = null;

function render() {
  const had = app.contains(document.activeElement);
  const active = document.activeElement?.dataset?.key;
  renderScreen();
  renderFabs();
  sorting?.render();
  $('#undo').disabled = position === 0;
  $('#redo').disabled = position === history.length - 1;
  if (had && !topDialog()) refocus(active ?? lastKey);
}

// Holding a floating button shows its name; sliding goes on to another, and letting go presses it.
{
  let timer = null, held = null, pressed = false, swallow = false;
  const under = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('.intapp .fab') ?? null;
  const show = (target) => { held?.classList.remove('held'); held = target; held?.classList.add('held'); };
  const drop = () => { clearTimeout(timer); show(null); pressed = false; };
  app.addEventListener('pointerdown', (e) => {
    const target = e.target.closest('.fab');
    swallow = false;
    if (!target || e.button !== 0) return;
    pressed = true;
    if (target.hasPointerCapture(e.pointerId)) target.releasePointerCapture(e.pointerId);
    timer = setTimeout(() => { swallow = true; show(target); navigator.vibrate?.(10); }, 500);
  });
  document.addEventListener('pointermove', (e) => { if (pressed && swallow) show(under(e)); });
  document.addEventListener('pointerup', (e) => {
    const target = pressed && swallow ? under(e) : null;
    drop();
    // The click that follows a held press is not one of its own.
    if (target) setTimeout(() => { swallow = false; target.click(); }, 0);
  });
  document.addEventListener('pointercancel', drop);
  app.addEventListener('click', (e) => { if (swallow && e.isTrusted && e.target.closest('.fab')) { e.stopPropagation(); swallow = false; } }, true);
  app.addEventListener('contextmenu', (e) => { if (e.target.closest('.fab')) e.preventDefault(); });
}

document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !topDialog() && selected.size) clearSelection(); });

/* What the buttons do. */

function completeItems(items, when) {
  const due = nextEndOfDay(when);
  for (const item of items) {
    item.doneDates = [...item.doneDates, when];
    if (!item.isHabit) { item.isDone = true; continue; }
    const before = { ...item };
    Object.assign(item, { dueDate: due, hasDueTime: false, snoozeUntil: due, forDuration: false, toEndOfDay: true });
    if (item.repeater) Object.assign(item, schedule(before, when, Date.now()), { forDuration: false, toEndOfDay: false });
  }
}

const things = (n, word = 'item') => plural(n, word);

function doneToday() {
  const items = selection();
  selected.clear();
  toast(`Whoo hoo! 🥳 You just crushed ${things(items.length, 'thing')}!\nKeep up the great work!`);
  commit(() => completeItems(items, Date.now()));
}

function doneYesterday() {
  const items = selection();
  selected.clear();
  commit(() => completeItems(items, addDays(Date.now(), -1)));
  toast(`A little slow to check them off, but thanks for letting me know you did at least ${things(items.length, 'thing')} yesterday.`);
}

async function doneOn() {
  let day = null, time = null;
  const warning = h('p', { class: 'warning', hidden: true });
  const confirm = button('Confirm', () => box.close(moment()), { cls: 'raised', disabled: true });
  const moment = () => combine(day, time);
  const picker = datePicker((d, t) => {
    day = d; time = t;
    confirm.disabled = !day;
    warning.hidden = !(day && moment() > Date.now());
    warning.textContent = `Warning: You have selected a time in the future. The ${selected.size === 1 ? 'item' : 'items'} will be scheduled to complete automatically at that time.`;
  });
  const box = dialog({ title: 'When was it done?', content: [warning, picker], actions: [confirm] });
  const when = await box.closed;
  if (when === undefined) return;
  const items = selection();
  selected.clear();
  if (when > Date.now()) {
    commit(() => { for (const item of items) Object.assign(item, { doneAt: when, hasDoneAtTime: time !== null }); });
    toast(`${things(items.length)} scheduled for completion!`);
  } else {
    commit(() => completeItems(items, when));
    toast(`Great! Marking ${things(items.length)} as done on ${time !== null ? formatDateTime(when) : formatDate(when)}!`);
  }
}

function cancelScheduled() {
  const items = selection();
  selected.clear();
  commit(() => { for (const item of items) item.doneAt = null; });
  announce('Cancel scheduled completion');
}

function remove() {
  const items = selection();
  selected.clear();
  commit(() => { list.items = list.items.filter((i) => !items.includes(i)); });
  toast(`${things(items.length)} just stopped existing!`);
}

async function snoozeSelected() {
  const result = await snoozeDialog();
  if (!result) return;
  const items = selection();
  selected.clear();
  commit(() => { for (const item of items) Object.assign(item, { snoozeUntil: result.until, forDuration: result.forDuration, toEndOfDay: result.toEndOfDay }); });
  toast(`Enjoy your nap! ${things(items.length)} snoozed!`);
}

// Ends the items' own snoozes and those of their contexts. Returns how many came back.
function unsnooze(items) {
  const away = () => new Set(list.items.filter((i) => !i.isDone && isAway(i)).map((i) => i.id));
  const before = away();
  let count = 0;
  commit(() => {
    for (const item of items.filter(hasOwnSnooze)) Object.assign(item, { snoozeUntil: Date.now() - DAY, forDuration: false, toEndOfDay: false });
    for (const item of items) if (contextSnooze(item.context)) delete list.snoozes[item.context];
    const after = away();
    count = [...before].filter((id) => !after.has(id)).length;
  });
  return count;
}

function unsnoozeSelected() {
  const items = selection();
  selected.clear();
  const count = unsnooze(items);
  render();
  if (count) toast(`Your nap ended early! I guess ${things(count)} just couldn't wait!`);
}

function unsnoozeAll() {
  const items = sections().snoozed;
  if (!items.length) return;
  unsnooze(items);
  toast(`Everybody up! Nap time is over for ${things(items.length)}!`);
}

async function snoozeContext(name) {
  const result = await snoozeDialog(name);
  if (!result) return;
  commit(() => { list.snoozes[name] = result; });
  announce(`'${name}' snoozed`);
}
const unsnoozeContext = (name) => commit(() => { delete list.snoozes[name]; });

/* Prioritizing: each selected item is placed by comparing it with others, halving the range each time. */

async function compare(first, second) {
  let box;
  const choice = (item, value) => button(item.name, () => box.close(value), { cls: 'pill choice' });
  box = dialog({
    title: 'Which of these is more important to your life and who you want to be?',
    content: [choice(first, true), choice(second, false)], closable: false, cls: 'compare',
  });
  return box.closed;
}

function prioritizeUnprioritized() {
  selected.clear();
  for (const item of list.items) if (item.priority === null && !item.isDone && !isWaiting(item)) selected.add(item.id);
  render();
  return prioritize();
}

async function prioritize() {
  const chosen = selection();
  const placed = list.items
    .filter((i) => !selected.has(i.id) && !i.isDone && i.priority !== null && !isWaiting(i))
    .sort((a, b) => a.priority - b.priority)
    .map((item) => ({ item, priority: item.priority }));
  const done = new Set();
  const save = () => commit(() => { for (const { item, priority } of placed) item.priority = priority; });
  for (const item of chosen) {
    if (!placed.length) {
      placed.push({ item, priority: 0 });
      done.add(item.id);
      toast(`'${item.name}' is now the highest priority!`, 2);
      continue;
    }
    let low = 0, high = placed.length - 1;
    while (low <= high) {
      const mid = low + Math.floor((high - low) / 2);
      const answer = await compare(item, placed[mid].item);
      if (answer === undefined) {
        selected.clear();
        const remaining = chosen.filter((i) => !done.has(i.id));
        for (const i of remaining) selected.add(i.id);
        save();
        toast(`Prioritization cancelled: ${remaining.length === 1 ? 'One item is' : `${remaining.length} items are`} still selected.`);
        return;
      }
      if (answer) high = mid - 1;
      else low = mid + 1;
    }
    const above = placed[low - 1]?.priority, below = placed[low]?.priority;
    const priority = above === undefined ? (below === undefined ? 0 : below - 1)
      : below === undefined ? above + 1 : (above + below) / 2;
    placed.splice(low, 0, { item, priority });
    done.add(item.id);
    toast(`'${item.name}' prioritized!`, 2);
  }
  selected.clear();
  save();
}

/* Fields. */

// A field with its name in its outline.
function field(label, control, extra) {
  return h('div', { class: 'field' }, h('label', {}, control, h('span', {}, label)), extra);
}

function textField(label, { value = '', habit = false, onInput, maxLength = 500 }) {
  const input = h('input', { type: 'text', value, maxLength, placeholder: ' ', autocomplete: 'off', class: habit ? 'habit' : '' });
  const help = h('p', { class: 'help', 'aria-live': 'polite' });
  const clear = iconButton('close', 'Clear', () => { input.value = ''; input.focus(); changed(); });
  const changed = () => { clear.hidden = !input.value; onInput?.(); };
  input.addEventListener('input', changed);
  clear.hidden = !value;
  const el = field(label, input, clear);
  el.append(help);
  return { el, input, help, changed };
}

function checkbox(label, checked, onChange, role) {
  const input = h('input', { type: 'checkbox', checked, role });
  input.addEventListener('change', () => onChange(input.checked));
  const el = h('label', { class: role === 'switch' ? 'switch' : 'check' },
    ...(role === 'switch' ? [h('span', {}, label), input] : [input, h('span', {}, label)]));
  return Object.assign(el, { input });
}

// choices: pairs of a value and its text.
function dropdown(label, choices, value, onChange) {
  const select = h('select', {}, choices.map(([v, text]) => h('option', { selected: v === value }, text)));
  select.addEventListener('change', () => onChange(choices[select.selectedIndex][0]));
  const el = field(label, select);
  return Object.assign(el, { set: (v) => { select.selectedIndex = choices.findIndex(([c]) => c === v); } });
}

function stepper(label, value, onChange, { min = 1, max = 999, step } = {}) {
  const input = h('input', { type: 'text', inputMode: 'numeric', value: String(value), 'aria-label': label });
  const set = (n) => {
    const next = Math.min(Math.max(n, min), max);
    input.value = String(next);
    onChange(next);
  };
  input.addEventListener('change', () => set(parseInt(input.value, 10) || min));
  const press = (by) => () => (step ? step(by) : set((parseInt(input.value, 10) || min) + by));
  return { el: h('div', { class: 'stepper' }, iconButton('remove', 'Decrease', press(-1)), input, iconButton('add', 'Increase', press(1))), input };
}

function amountUnit(label, value, unit, onChange) {
  const state = { value, unit };
  const count = stepper(label, value, (n) => { state.value = n; onChange(state.value, state.unit); });
  const units = dropdown('Unit', Object.entries(UNITS).map(([u, noun]) => [u, `${noun}s`]), unit, (u) => { state.unit = u; onChange(state.value, u); });
  return h('div', { class: 'amount' }, count.el, units);
}

const dateValue = (t) => { const d = date(t); const two = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
const combine = (day, time) => {
  const [y, m, d] = day.split('-').map(Number);
  const [hour, minute] = time ? time.split(':').map(Number) : [END_HOUR, 0];
  return new Date(y, m - 1, d, hour, minute).getTime();
};

// A button that turns into the browser's own date or time field, with a button to clear it.
function picker(label, type, glyph, value, onChange) {
  const el = h('span', { class: 'picker' });
  const set = (v, focus) => {
    if (v === null) {
      const start = button(label, () => { set('', true); }, { cls: 'raised', glyph });
      el.replaceChildren(start);
      if (focus) start.focus();
      return;
    }
    const input = h('input', { type, value: v, 'aria-label': label });
    input.addEventListener('input', () => onChange(input.value || null));
    el.replaceChildren(h('span', { class: 'chip' }, input, iconButton('close', `Clear: ${label}`, () => { onChange(null); set(null, true); })));
    if (focus) {
      input.focus();
      input.showPicker?.();
    }
  };
  set(value);
  return el;
}

// A date, then a time on it.
function datePicker(onChange) {
  let day = null, time = null;
  const times = h('span');
  const update = () => onChange(day, time);
  const dates = picker('Pick a date', 'date', 'calendar_today', null, (value) => {
    const had = day;
    day = value;
    if (!day) { time = null; times.replaceChildren(); }
    else if (!had) times.replaceChildren(picker('Pick time', 'time', 'access_time', null, (t) => { time = t; update(); }));
    update();
  });
  return h('div', { class: 'wrap' }, dates, times);
}

/* Snoozing. Resolves with { until, forDuration, toEndOfDay }. */

function amountOfTime(minutes) {
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  if (!hours) return `${rest} min${rest === 1 ? '' : 's'}`;
  return rest ? `${hours}h ${rest}m` : `${hours} hour${hours === 1 ? '' : 's'}`;
}

async function snoozeDialog(contextName) {
  const now = Date.now();
  let box;
  const give = (until, forDuration = false, toEndOfDay = false) => () => box.close({ until, forDuration, toEndOfDay });
  const preset = (label, action, glyph) => button(label, action, { cls: 'raised', glyph });
  const custom = h('div', { class: 'custom' });
  const pickDateAndTime = () => {
    let day = null, time = null;
    const confirm = button('Confirm', async () => {
      const until = combine(day, time);
      if (until >= now) return give(until)();
      const warning = dialog({
        title: 'Warning: Past date selected',
        content: [h('p', {}, 'You have selected a time in the past. This will cause the item(s) to reappear on your list immediately.\n\nFor this action, it is recommended to use the "Unsnooze" button instead.\n\nDo you want to continue?')],
        actions: [button('Cancel', () => warning.close(false), { cls: 'text' }), button('Continue', () => warning.close(true), { cls: 'text' })],
      });
      if (await warning.closed) give(until)();
    }, { cls: 'raised', disabled: true });
    const pickers = datePicker((d, t) => { day = d; time = t; confirm.disabled = !day; });
    custom.replaceChildren(h('hr'), pickers, confirm);
    pickers.querySelector('button').click();
  };
  box = dialog({
    title: contextName ? `Snooze '${contextName}'` : 'Snooze',
    content: [
      h('div', { class: 'wrap' },
        contextName && preset('Until I unsnooze it', give(null)),
        PRESET_DURATIONS.map((m) => preset(`For ${amountOfTime(m)}`, give(now + m * MINUTE, true))),
        PRESET_TIMES.map((m) => at(now, Math.floor(m / 60), m % 60)).filter((t) => now < t).map((t) => preset(`Until ${formatTime(t)}`, give(t))),
        preset('Until tomorrow', give(nextEndOfDay(now), false, true))),
      h('hr'),
      h('div', { class: 'wrap' },
        preset('Custom duration', async () => {
          const minutes = await durationDialog();
          if (minutes) give(Date.now() + minutes * MINUTE, true)();
        }, 'hourglass_bottom'),
        preset('Custom date & time', pickDateAndTime, 'calendar_today')),
      custom,
    ],
  });
  return box.closed;
}

async function durationDialog() {
  let total = 0, box;
  const parts = [['Days', 1440, 999], ['Hours', 60, 23], ['Minutes', 1, 59]];
  const confirm = button('Confirm', () => box.close(total), { cls: 'raised', disabled: true });
  const set = (minutes) => {
    total = Math.min(Math.max(minutes, 0), 999 * 1440);
    steppers[0].input.value = String(Math.floor(total / 1440));
    steppers[1].input.value = String(Math.floor((total % 1440) / 60));
    steppers[2].input.value = String(total % 60);
    confirm.disabled = total === 0;
  };
  const steppers = parts.map(([label, size, max], i) => stepper(label, 0, () => {
    set(parts.reduce((sum, [, s], j) => sum + (parseInt(steppers[j].input.value, 10) || 0) * s, 0));
  }, { min: 0, max, step: (by) => set(total + by * size) }));
  box = dialog({
    title: 'Snooze for how long?',
    content: parts.map(([label], i) => h('div', { class: 'duration' }, h('span', {}, label), steppers[i].el)),
    actions: [button('Cancel', () => box.close(), { cls: 'text' }), confirm],
  });
  return box.closed;
}

/* Adding. */

const kept = { keepOpen: false, clearText: true };

function addItem() {
  let isHabit = false, context = null, day = null, time = null, keepHistory = true, box;
  const name = textField('Let\'s give it a name...', { onInput: () => check() });
  const match = () => list.items.find((i) => i.isDone && i.name.trim().toLowerCase() === name.input.value.trim().toLowerCase());
  const error = h('p', { class: 'warning', role: 'alert' });
  const history = h('div', { class: 'history' },
    h('p', {}, 'An item with this name has been completed before. You can carry over its history for more accurate habit tracking.'),
    checkbox('Keep completion history?', true, (v) => { keepHistory = v; }, 'switch'));
  const check = () => {
    const text = name.input.value.trim();
    const free = text ? freeName(list.items, text) : '';
    name.help.textContent = text && free.toLowerCase() !== text.toLowerCase() ? `An item with this name already exists.\nWill save as "${free}"` : '';
    history.hidden = !(match() && isHabit);
    if (text) error.textContent = '';
  };
  const clearText = checkbox('Clear text after adding', kept.clearText, (v) => { kept.clearText = v; });
  clearText.hidden = !kept.keepOpen;
  const dueDate = h('span'), dueTime = h('span');
  const times = () => {
    const can = isHabit || day !== null;
    if (!can) { time = null; dueTime.replaceChildren(); }
    else if (!dueTime.firstChild) dueTime.replaceChildren(picker('Pick due time', 'time', 'access_time', null, (t) => { time = t; }));
  };
  const dates = () => {
    day = null;
    dueDate.replaceChildren(...(isHabit ? [] : [picker('Pick due date', 'date', 'calendar_today', null, (d) => { day = d; times(); })]));
    times();
  };
  const save = () => {
    const text = name.input.value.trim();
    if (!text) {
      error.textContent = '[NOTHING] wasn\'t the right answer! You have to do *something*!';
      name.input.focus();
      return;
    }
    const old = match();
    const dueDate = isHabit ? combine(dateValue(Date.now()), time) : day ? combine(day, time) : null;
    const item = newItem(freeName(list.items, text), { isHabit, context, dueDate, hasDueTime: (isHabit || day !== null) && time !== null });
    let added = item;
    commit(() => {
      if (!old) list.items.push(item);
      else if (isHabit && !keepHistory) list.items.splice(list.items.indexOf(old), 1, item);
      else {
        added = old;
        Object.assign(old, {
          name: item.name, isHabit, dueDate, hasDueTime: item.hasDueTime, context: context ?? old.context, isDone: false, priority: null,
          snoozeUntil: null, forDuration: false, toEndOfDay: false, doneAt: null, hasDoneAtTime: false, after: [],
        });
      }
    });
    sayItem(added);
    if (!kept.keepOpen) return box.close();
    if (kept.clearText) { name.input.value = ''; name.changed(); }
    name.help.textContent = '';
    history.hidden = true;
    keepHistory = true;
    name.input.focus();
  };
  const contexts = contextsOf(list);
  history.hidden = true;
  const form = h('form', { novalidate: true },
    name.el, error, clearText,
    checkbox('Make it a habit?', false, (v) => { isHabit = v; name.input.classList.toggle('habit', v); dates(); check(); }, 'switch'),
    history,
    contexts.length > 0 && dropdown('Context', [[null, 'None'], ...contexts.map((c) => [c, c])], null, (v) => { context = v; }),
    h('hr'),
    h('div', { class: 'wrap' }, dueDate, dueTime),
    h('footer', {},
      checkbox('Keep adding', kept.keepOpen, (v) => { kept.keepOpen = v; clearText.hidden = !v; }),
      h('button', { type: 'submit', class: 'raised accent' }, 'Save item!')));
  form.addEventListener('submit', (e) => { e.preventDefault(); save(); });
  dates();
  box = dialog({ title: 'What do you plan to do?', content: [form] });
  name.input.focus();
}

/* Splitting, and the names of subtasks: fields for new items, with always one empty one more. */

function nameFields(label, habit, first, onChange) {
  const el = h('div', { class: 'names' });
  const fields = [];
  const given = () => {
    const result = [];
    for (const { input } of fields) {
      const text = input.value, taken = result.filter(Boolean);
      result.push(!text.trim() ? null : first && text === first.name && !taken.length ? text : freeName(list.items, text, first?.id, taken));
    }
    return result;
  };
  const add = (value = '') => {
    const one = textField(label, {
      value, habit, onInput: () => {
        if (fields.at(-1).input.value.trim()) add();
        given().forEach((name, i) => { fields[i].help.textContent = name && name.trim() !== fields[i].input.value.trim() ? `Will save as "${name}"` : ''; });
        onChange(given().filter(Boolean));
      },
    });
    one.input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      fields[fields.indexOf(one) + 1]?.input.focus();
    });
    fields.push(one);
    el.append(one.el);
  };
  if (first) add(first.name);
  add();
  return { el, focus: () => fields.at(-1).input.focus() };
}

// The ids of new items come right after the one they are made from, so that they count as added with it.
const newIds = (parent, count) => {
  const ids = [];
  for (let id = parent.id + 1; ids.length < count; id++) if (!byId(id)) ids.push(id);
  return ids;
};

async function splitSelected() {
  const [item] = selection();
  let names = [item.name], box;
  const save = button('Save changes', () => box.close(true), { cls: 'raised', disabled: true });
  const fields = nameFields('Description', item.isHabit, item, (value) => { names = value; save.disabled = names.length < 2; });
  box = dialog({ title: `Splitting '${item.name}'`, content: [fields.el], actions: [button('Cancel', () => box.close(), { cls: 'text' }), save], cls: 'ellipsis' });
  fields.focus();
  if (!await box.closed) return;
  selected.clear();
  commit(() => {
    const ids = newIds(item, names.length - 1);
    for (const other of list.items) if (other.after.includes(item.id)) other.after = [...other.after, ...ids];
    item.name = names[0];
    list.items.push(...names.slice(1).map((name, i) => ({
      ...item, id: ids[i], name, note: undefined, isDone: false, doneDates: [], after: [...item.after],
      priority: item.priority === null ? null : item.priority + (i + 1) / names.length,
    })));
  });
  announce(names.join('. '));
}

function addSubtasks(parent, names, inOrder) {
  if (!names.length) return;
  const ids = newIds(parent, names.length);
  parent.after = [...parent.after, ...ids];
  list.items.push(...names.map((name, i) => newItem(name, {
    id: ids[i], after: inOrder && i > 0 ? [ids[i - 1]] : [],
    priority: parent.priority === null ? null : parent.priority - (names.length - i) / (names.length + 1),
    dueDate: parent.isHabit ? null : parent.dueDate, hasDueTime: !parent.isHabit && parent.hasDueTime,
    snoozeUntil: parent.snoozeUntil, forDuration: parent.forDuration, toEndOfDay: parent.toEndOfDay, context: parent.context,
  })));
}

/* Editing. */

const EVERY = [['d', 'Every day'], ['w', 'Every week'], ['m', 'Every month'], ['y', 'Every year'], ['custom', 'Custom']];
const COUNTED = [['.+', 'After I mark it done'], ['++', 'Scheduled date, skipping missed ones'], ['+', 'From its scheduled date']];
const PHRASES = { '.+': 'marking it done', '+': "its originally scheduled due date, even if it's in the past", '++': 'its scheduled date, skipping any dates already missed' };
const SHORT_PHRASES = { '.+': 'marking it done', '+': 'that scheduled due date', '++': 'that date' };
const REPEAT_HELP = 'Comes back: how long a habit stays out of your way after you finish it. Counted, below, decides where that time starts.\n\nAllow extra time: a habit can come back before it is urgent. Calling Dad about every 2 days, but no more than 5: it comes back after 2 days and becomes most urgent after 5. In between it is on your list for when you feel like it.\n\nAfter I mark it done: counts from the moment you finish it. Shaving every 3 days: finish on Friday and it comes back on Monday. Finishing late pushes the next one later.\n\nScheduled date, skipping missed ones: keeps to its schedule, but skips any dates already missed. Changing a filter every 3 months, due on January 1: change it on April 20 and it comes back on July 1, the next date on that schedule that is still ahead.\n\nFrom its scheduled date: counts from the date it was supposed to come back, even if that date is already past. Paying rent every month, due on the 1st: pay it on the 5th and it still comes back on the 1st of next month. If you are months behind, it comes back right away until you catch up.';
const sameDay = (items) => items.every((i) => (i.dueDate === null) === (items[0].dueDate === null) && (i.dueDate === null || isSameDate(i.dueDate, items[0].dueDate)));

async function editSelected() {
  const items = selection();
  const single = items.length === 1, first = items[0];
  const hasHabit = items.some((i) => i.isHabit);
  let habitAction = null, keepHistory = true, contextChoice, firsts = { removed: new Set(), added: new Set(), subtasks: [], inOrder: false }, box;

  // Repeat options and turning red, for a single habit.
  const saved = parseRepeater(single ? first.repeater : null);
  const repeat = { type: '.+', interval: 1, unit: 'd', every: 'd', extra: false, max: 2, maxUnit: 'd' };
  if (saved) {
    Object.assign(repeat, { type: saved.type, interval: saved.interval, unit: saved.unit, every: saved.interval === 1 && saved.unit !== 'h' ? saved.unit : 'custom' });
    if (saved.max) Object.assign(repeat, { extra: true, max: saved.max, maxUnit: saved.maxUnit });
  }
  let repeatTouched = false, redAfter = first.redAfter;
  const interval = () => (repeat.every === 'custom' ? repeat.interval : 1);
  const unit = () => (repeat.every === 'custom' ? repeat.unit : repeat.every);
  const extraError = () => (!repeat.extra || repeat.max * UNIT_HOURS[repeat.maxUnit] > interval() * UNIT_HOURS[unit()]
    ? '' : '"Most urgent after" must be longer than "Comes back". Make it longer to save.');
  const willBeHabit = () => habitAction ?? first.isHabit;

  const name = textField('Description', {
    value: single ? first.name : '', habit: single && first.isHabit,
    onInput: () => {
      const text = name.input.value.trim();
      const free = text ? freeName(list.items, text, first.id) : '';
      name.help.textContent = free.toLowerCase() !== text.toLowerCase() ? `Will save as "${free}"` : '';
      update();
    },
  });

  // Due date, for what is not a habit.
  const dates = sameDay(items) ? (first.dueDate === null ? 'none' : 'same') : 'mixed';
  const times = new Set(items.map((i) => (i.hasDueTime ? dateValue(i.dueDate) + formatTime(i.dueDate) : '')));
  const sameTime = dates === 'same' && times.size === 1 && first.hasDueTime;
  let day, time, dueChanged, mixed;
  const resetDue = () => {
    day = dates === 'same' ? dateValue(first.dueDate) : null;
    time = sameTime ? `${String(date(first.dueDate).getHours()).padStart(2, '0')}:${String(date(first.dueDate).getMinutes()).padStart(2, '0')}` : null;
    dueChanged = false;
    mixed = dates === 'mixed' ? 'Selected items have different due dates.' : dates === 'same' && times.size > 1 ? 'Selected items have different due times.' : '';
  };
  const due = h('div', { class: 'wrap' });
  const dueNote = h('p', { class: 'note' });
  const changeDue = () => { dueChanged = true; update(); };
  const renderDue = () => {
    const pickDate = (label) => picker(label, 'date', 'calendar_today', null, (d) => {
      if (!d) return;
      const had = day !== null;
      day = d;
      changeDue();
      if (!had) due.replaceChildren(due.firstChild, timeControl());
    });
    const timeControl = () => picker('Set new due time', 'time', 'access_time', time, (t) => { time = t; dueChanged = true; update(); });
    if (!dueChanged && day === null) {
      due.replaceChildren(pickDate('Set new due date'), button('Remove due dates', () => { day = time = null; changeDue(); renderDue(); }, { cls: 'raised', glyph: 'event_busy' }));
    } else if (day === null) {
      due.replaceChildren(h('span', { class: 'chip' },
        button(`Due ${single ? 'date' : 'dates'} will be removed`, () => { dueChanged = false; day = dateValue(Date.now()); changeDue(); renderDue(); }, { cls: 'text' }),
        iconButton('close', 'Cancel due date change', () => { resetDue(); renderDue(); update(); })));
    } else {
      const input = h('input', { type: 'date', value: day, 'aria-label': 'Due' });
      input.addEventListener('input', () => { if (input.value) { day = input.value; changeDue(); } });
      due.replaceChildren(h('span', { class: 'chip' }, h('span', {}, 'Due:'), input,
        iconButton('close', 'Cancel due date change', () => {
          if (dueChanged) resetDue();
          else { day = time = null; dueChanged = true; }
          renderDue();
          update();
        })), timeControl());
    }
  };
  resetDue();

  const save = button('Save changes', () => box.close(true), { cls: 'raised' });
  const habitWarning = h('p', { class: 'warning' });
  const repeatError = h('p', { class: 'warning' });
  const summary = h('p', { class: 'note' });
  const custom = h('div'), extra = h('div'), red = h('div'), historyBox = h('div', { class: 'history' });

  const setRed = (n, u) => { redAfter = formatRepeater({ type: '.+', interval: n, unit: u }); };
  const renderRed = () => {
    const parsed = parseRepeater(redAfter);
    red.replaceChildren(...[
      checkbox('Turn red when left undone', parsed !== null, (on) => {
        if (!on) redAfter = null;
        else if (repeat.extra) setRed(repeat.max, repeat.maxUnit);
        else setRed(interval() * 2, unit());
        renderRed();
        red.querySelector('input').focus();
      }),
      parsed && h('p', {}, 'Fully red after'),
      parsed && amountUnit('Fully red after', parsed.interval, parsed.unit, setRed),
    ].filter(Boolean));
  };
  const edited = () => { repeatTouched = true; update(); };
  const renderCustom = () => custom.replaceChildren(...(repeat.every !== 'custom' ? [] : [h('p', {}, 'Every'),
    amountUnit('Every', repeat.interval, repeat.unit, (n, u) => { repeat.interval = n; repeat.unit = u; edited(); })]));
  const renderExtra = () => extra.replaceChildren(...(!repeat.extra ? [] : [h('p', {}, 'Most urgent after'),
    amountUnit('Most urgent after', repeat.max, repeat.maxUnit, (n, u) => { repeat.max = n; repeat.maxUnit = u; edited(); }), repeatError]));

  const repeatSection = h('details', { class: 'repeat' });
  const renderRepeat = () => {
    repeatSection.replaceChildren(
      h('summary', {}, h('span', {}, 'Repeat options'), icon('expand_more')),
      dropdown('Comes back', EVERY, repeat.every, (v) => { repeat.every = v; if (v !== 'custom') repeat.unit = v; renderCustom(); edited(); }),
      custom,
      checkbox('Allow extra time', repeat.extra, (on) => {
        repeat.extra = on;
        if (on && extraError()) { repeat.max = interval() * 2; repeat.maxUnit = unit(); }
        renderExtra();
        edited();
      }),
      extra,
      dropdown('Counted', COUNTED, repeat.type, (v) => { repeat.type = v; edited(); }),
      h('div', { class: 'summary' }, summary, iconButton('help_outline', 'What do these options do?', () => {
        dialog({ title: 'Repeat options', content: [h('p', {}, REPEAT_HELP)] });
      })),
      button('Restore defaults', () => {
        Object.assign(repeat, { type: '.+', interval: 1, unit: 'd', every: 'd', extra: false, max: 2, maxUnit: 'd' });
        renderCustom();
        renderExtra();
        renderRepeat();
        edited();
        repeatSection.querySelector('button.text').focus();
      }, { cls: 'text', glyph: 'restore' }));
  };
  renderCustom();
  renderExtra();
  renderRepeat();
  renderRed();

  const score = single && first.isHabit ? habitScore(first) : null;
  const percent = (share) => `${Math.round(share * 100)}%`;
  const scoreText = score && h('div', {}, h('p', {}, `Habit score: ${percent(score.total)}`),
    h('p', { class: 'note' }, `Consistency ${percent(score.consistency)}, habituation ${percent(score.habituation)}, familiarity ${percent(score.familiarity)}`));

  if (single && !first.isHabit && first.doneDates.length) {
    historyBox.append(h('p', {}, 'This item has a previous completion history. You can keep it for more accurate habit tracking.'),
      checkbox('Keep completion history?', true, (v) => { keepHistory = v; }, 'switch'));
  }

  const status = dropdown('Habit status', [
    [null, single ? 'Leave it as is' : 'Leave them as is'],
    [true, single ? 'Make it a habit' : 'Make them all habits'],
    [false, single ? 'Make it a regular item' : 'Make them all regular items'],
  ], null, (value) => {
    habitAction = value;
    if (value === false && hasHabit) { day = time = null; dueChanged = true; }
    renderDue();
    update();
  });

  // Context.
  const same = items.every((i) => i.context === first.context);
  const initialContext = same ? first.context : undefined;
  contextChoice = initialContext;
  const newContext = textField('Name of the context', { maxLength: 40, onInput: () => {
    const typed = newContext.input.value.trim();
    contextChoice = contextsOf(list).find((c) => c.toLowerCase() === typed.toLowerCase()) ?? typed;
    update();
  } });
  newContext.el.hidden = true;
  const ADD = Symbol('new');
  const context = dropdown('Context', [
    ...(same ? [] : [[undefined, 'Leave them as is']]), [null, 'None'], ...contextsOf(list).map((c) => [c, c]), [ADD, 'New context'],
  ], initialContext, (value) => {
    newContext.el.hidden = value !== ADD;
    contextChoice = value === ADD ? newContext.input.value.trim() : value;
    if (value === ADD) newContext.input.focus();
    update();
  });

  const firstsBox = single ? firstsPicker(first, firsts) : null;

  const dueSection = h('div', {}, h('hr'), h('p', { class: 'strong' }, 'Due date (affects non-habits only):'), dueNote, due);
  const repeatBox = h('div', {}, repeatSection, red, scoreText);

  function update() {
    const habits = items.filter((i) => i.isHabit).length, others = items.length - habits;
    habitWarning.textContent = habitAction === true && others ? `This will convert ${others === 1 ? 'one item' : `${others} items`} into habits.`
      : habitAction === false && habits ? `This will convert ${habits === 1 ? 'one habit' : `${habits} habits`} into regular items.` : '';
    name.input.classList.toggle('habit', single && willBeHabit());
    repeatBox.hidden = !(single && willBeHabit());
    if (scoreText) scoreText.hidden = !willBeHabit();
    historyBox.hidden = !(habitAction === true);
    repeatError.textContent = extraError();
    const more = repeat.extra ? `, and becomes most urgent ${amount(repeat.max, repeat.maxUnit)} after ${SHORT_PHRASES[repeat.type]}` : '';
    summary.textContent = `Comes back ${amount(interval(), unit())} after ${PHRASES[repeat.type]}${more}.`;
    dueNote.textContent = !dueChanged ? mixed : habitAction !== true ? 'This will overwrite existing due dates for selected non-habit items.' : '';
    dueNote.classList.toggle('warning', dueChanged);
    save.disabled = (willBeHabit() && single && extraError() !== '') || contextChoice === '' || (single && !name.input.value.trim());
  }

  dueSection.hidden = items.every((i) => i.isHabit);
  renderDue();
  update();
  box = dialog({
    title: single ? `Editing '${first.name}'` : `Editing ${items.length} items`, cls: 'ellipsis',
    content: [single && name.el, status, habitWarning, repeatBox, historyBox, context, newContext.el, firstsBox, dueSection].filter(Boolean),
    actions: [button('Cancel', () => box.close(), { cls: 'text' }), save],
  });
  if (!await box.closed) return;

  selected.clear();
  commit(() => {
    for (const item of items) {
      const wasHabit = item.isHabit;
      const isHabit = habitAction ?? wasHabit;
      const typed = name.input.value.trim();
      if (single && typed !== first.name) item.name = freeName(list.items, typed, item.id);
      const changesDue = dueChanged && !(wasHabit && isHabit);
      if (changesDue) {
        item.dueDate = day ? combine(day, time) : null;
        item.hasDueTime = day !== null && time !== null;
      }
      if (wasHabit && !isHabit && !changesDue) item.dueDate = null;
      if (habitAction === true && !wasHabit && item.doneDates.length && !keepHistory) item.doneDates = [];
      item.isHabit = isHabit;
      if (single) {
        if (!isHabit) item.repeater = item.redAfter = null;
        else {
          const chosen = formatRepeater({ type: repeat.type, interval: interval(), unit: unit(), max: repeat.extra ? repeat.max : null, maxUnit: repeat.maxUnit });
          if (repeatTouched) item.repeater = chosen === '.+1d' ? null : chosen;
          item.redAfter = redAfter;
        }
      }
      if (contextChoice !== initialContext) item.context = contextChoice;
      item.after = [...item.after.filter((id) => !firsts.removed.has(id)), ...[...firsts.added].filter((id) => !item.after.includes(id))];
    }
    addSubtasks(first, firsts.subtasks, firsts.inOrder);
  });
  announce(items.map((i) => `${i.name}. ${linesOf(i)}`).join(' '));
}

// What has to be done before an item. What is chosen goes into change.
function firstsPicker(item, change) {
  const el = h('div', { class: 'firsts' });
  let adding = null, searching = null;
  const current = () => [...firstsOf(item).filter((f) => !change.removed.has(f.id)), ...list.items.filter((i) => change.added.has(i.id))];
  const candidates = () => {
    const ids = new Set(current().map((f) => f.id));
    return list.items.filter((o) => !o.isDone && !o.isHabit && !ids.has(o.id) && o !== item && !waitsFor(o, item));
  };
  const draw = () => {
    const firsts = current();
    const found = h('div', { class: 'found' });
    const search = () => {
      const query = searching.input.value.trim().toLowerCase();
      found.replaceChildren(...candidates().filter((o) => o.name.toLowerCase().includes(query)).slice(0, 5).map((o) => button(o.name, () => {
        change.added.add(o.id);
        change.removed.delete(o.id);
        searching = null;
        draw();
      }, { cls: 'text' })));
    };
    if (searching) { searching.input.oninput = () => search(); search(); }
    el.replaceChildren(...[
      firsts.length > 0 && h('p', { class: 'strong' }, 'Waiting for:'),
      firsts.length > 0 && h('div', { class: 'wrap' }, firsts.map((f) => h('span', { class: 'chip' }, h('span', {}, f.name),
        iconButton('close', `Do not wait for '${f.name}'`, () => { change.removed.add(f.id); change.added.delete(f.id); draw(); })))),
      adding && adding.el,
      adding && change.subtasks.length > 1 && checkbox('In this order', change.inOrder, (v) => { change.inOrder = v; }),
      searching && searching.el,
      searching && found,
      h('div', { class: 'wrap' },
        !adding && button('Add subtasks', () => {
          adding = nameFields('Subtask', false, null, (names) => {
            const count = change.subtasks.length;
            change.subtasks = names;
            if ((count > 1) !== (names.length > 1)) { const active = document.activeElement; draw(); active.focus(); }
          });
          draw();
          adding.focus();
        }, { cls: 'raised', glyph: 'playlist_add' }),
        !searching && candidates().length > 0 && button('Wait for another item', () => {
          searching = textField('Wait for', {});
          draw();
          searching.input.focus();
        }, { cls: 'raised', glyph: 'link' })),
    ].filter(Boolean));
  };
  draw();
  return el;
}

/* The page "Prioritize all": the order is set by dragging, then saved. */

function sortPage() {
  const order = () => {
    const live = list.items.filter((i) => !i.isDone);
    return {
      top: live.filter((i) => i.priority !== null).sort((a, b) => a.priority - b.priority || a.id - b.id).map((i) => i.id),
      bottom: live.filter((i) => i.priority === null).map((i) => i.id).sort((a, b) => a - b),
    };
  };
  let live = order(), top = [...live.top], bottom = [...live.bottom], drag = null;
  const same = (a, b) => a.join() === b.join();
  const isDirty = () => !same(top, live.top) || !same(bottom, live.bottom);

  const el = h('dialog', { class: 'page', 'aria-labelledby': 'sort-title' });
  const reset = iconButton('restart_alt', 'Reset order', () => { top = [...live.top]; bottom = [...live.bottom]; draw(); });
  const back = iconButton('arrow_back', 'Back', () => leave(), { 'data-key': 'back' });
  const undo = iconButton('undo', 'Undo', () => go(-1), { 'data-key': 'sort-undo' });
  const redo = iconButton('redo', 'Redo', () => go(1), { 'data-key': 'sort-redo' });
  const body = h('div', { class: 'rows' });
  const column = h('div');
  el.append(h('div', { class: 'sheet' },
    h('header', {}, back, h('span', { class: 'spacer' }), reset, undo, redo, $('.bar-feedback').cloneNode(true)),
    h('h2', { id: 'sort-title' }, 'Prioritize all'),
    body, h('div', { class: 'fabs' }, column)));

  const close = () => {
    app.append(said);
    if (showing) app.append(showing.el);
    el.close();
    el.remove();
    sorting = null;
    raiseToast();
    render();
    refocus('fab:Prioritize all');
  };
  const leave = async () => {
    if (!isDirty()) return close();
    const box = dialog({
      title: 'Discard changes?', closable: false,
      content: [h('p', {}, 'Your new order has not been saved. If you leave now, it is lost.')],
      actions: [button('Keep editing', () => box.close(false), { cls: 'text' }), button('Discard', () => box.close(true), { cls: 'text error' })],
    });
    if (await box.closed) close();
  };
  const save = () => {
    commit(() => {
      for (const item of list.items) {
        if (bottom.includes(item.id)) item.priority = null;
        else if (top.includes(item.id)) item.priority = top.indexOf(item.id);
      }
    });
    close();
    announce('Save');
  };

  // Keeps the order being made in line with what the buttons here do to the list.
  const reconcile = () => {
    const now = order();
    if (same(now.top, live.top) && same(now.bottom, live.bottom)) return;
    const previous = live;
    live = now;
    const before = new Set([...previous.top, ...previous.bottom]), present = new Set([...now.top, ...now.bottom]);
    const unchanged = same(previous.top.filter((i) => present.has(i)), now.top.filter((i) => before.has(i)))
      && same(previous.bottom.filter((i) => present.has(i)), now.bottom.filter((i) => before.has(i)));
    if (!unchanged) { top = [...now.top]; bottom = [...now.bottom]; return; }
    top = top.filter((i) => present.has(i));
    now.top.forEach((id, i) => {
      if (before.has(id)) return;
      const above = now.top.slice(0, i).reverse().find((other) => top.includes(other));
      top.splice(above === undefined ? 0 : top.indexOf(above) + 1, 0, id);
    });
    bottom = [...bottom.filter((i) => present.has(i)), ...now.bottom.filter((i) => !before.has(i))].sort((a, b) => a - b);
  };

  // The order the rows are in on the screen.
  const read = () => {
    const ids = [...body.children].map((r) => r.dataset.row);
    const split = ids.indexOf('gap');
    bottom = ids.slice(0, split).filter((id) => Number(id)).map(Number).sort((a, b) => a - b);
    top = ids.slice(split + 1).map(Number);
  };

  function start(rowEl, e) {
    let offset = e.clientY - rowEl.getBoundingClientRect().top, y = e.clientY, frame = 0;
    drag = rowEl;
    rowEl.classList.add('dragged');
    navigator.vibrate?.(10);
    const place = () => {
      const before = [...body.children].slice(1).find((other) => {
        if (other === rowEl) return false;
        const box = other.getBoundingClientRect();
        return y < box.top + box.height / 2;
      });
      if (before !== rowEl.nextElementSibling) body.insertBefore(rowEl, before ?? null);
      rowEl.style.translate = '';
      rowEl.style.translate = `0 ${y - offset - rowEl.getBoundingClientRect().top}px`;
    };
    // Near the top or bottom edge the page scrolls.
    const scroll = () => {
      const by = y < 112 ? -8 : y > innerHeight - 56 ? 8 : 0;
      if (by) { el.scrollBy(0, by); place(); }
      frame = requestAnimationFrame(scroll);
    };
    const move = (event) => { y = event.clientY; place(); };
    const still = (event) => event.preventDefault();
    const end = () => {
      cancelAnimationFrame(frame);
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      el.removeEventListener('touchmove', still);
      // The click that ends a drag is not a tap on the row.
      addEventListener('click', stop, true);
      setTimeout(() => removeEventListener('click', stop, true), 0);
      drag = null;
      read();
      draw();
    };
    const stop = (event) => { event.stopPropagation(); event.preventDefault(); };
    addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
    el.addEventListener('touchmove', still, { passive: false });
    frame = requestAnimationFrame(scroll);
  }
  // A touch that will drag must not scroll: the browser is told so before it starts.
  el.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });

  function sortRow(id, rank) {
    const item = byId(id);
    const itemRow = row(item);
    const tile = itemRow.firstChild;
    const handle = h('button', { type: 'button', class: 'handle', 'aria-label': `Drag to reorder: ${item.name}`, 'data-key': `handle:${id}` }, icon('drag_handle'));
    itemRow.dataset.row = String(id);
    if (rank !== null) itemRow.append(h('span', { class: 'rank' }, String(rank + 1)));
    itemRow.append(handle);
    handle.addEventListener('pointerdown', (e) => { if (e.button === 0) { e.preventDefault(); start(itemRow, e); } });
    handle.addEventListener('keydown', (e) => {
      const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
      if (!by) return;
      e.preventDefault();
      let other = by < 0 ? itemRow.previousElementSibling : itemRow.nextElementSibling;
      if (other?.dataset.row === 'hint') other = by < 0 ? other.previousElementSibling : other.nextElementSibling;
      if (!other || other.dataset.row === 'header') return;
      if (by < 0) other.before(itemRow);
      else other.after(itemRow);
      read();
      draw();
      find(`handle:${id}`).focus();
      announce(`${item.name}: ${top.includes(id) ? top.indexOf(id) + 1 : 'Unprioritized'}`);
    });
    // Holding anywhere on the row drags it too.
    tile.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const { clientX, clientY } = e;
      const cancel = () => {
        clearTimeout(timer);
        for (const type of ['pointermove', 'pointerup', 'pointercancel']) removeEventListener(type, watch);
      };
      const watch = (event) => { if (event.type !== 'pointermove' || Math.hypot(event.clientX - clientX, event.clientY - clientY) > 10) cancel(); };
      const timer = setTimeout(() => { cancel(); start(itemRow, e); }, 500);
      for (const type of ['pointermove', 'pointerup', 'pointercancel']) addEventListener(type, watch);
    });
    tile.addEventListener('contextmenu', (e) => e.preventDefault());
    return itemRow;
  }

  function draw() {
    const active = document.activeElement?.dataset?.key;
    const own = (key) => (key ? el.querySelector(`[data-key="${CSS.escape(key)}"]`) : null);
    body.replaceChildren(...(top.length + bottom.length < 2
      ? [h('li', { class: 'hint' }, 'Add at least two items to prioritize them here.')]
      : [
        h('li', { 'data-row': 'header' }, h('h3', {}, 'Unprioritized'), h('hr')),
        ...bottom.map((id) => sortRow(id, null)),
        !bottom.length && h('li', { class: 'hint', 'data-row': 'hint' }, 'Drag items here to unprioritize them'),
        h('li', { class: 'gap', 'data-row': 'gap' }, h('hr')),
        ...top.map((id, i) => sortRow(id, i)),
      ].filter(Boolean)));
    reset.disabled = !isDirty();
    undo.disabled = position === 0;
    redo.disabled = position === history.length - 1;
    column.replaceChildren(...(selected.size ? selectionButtons().map(group) : []), ...(isDirty() ? [group([fab('Save', 'save', save)])] : []));
    fit(column);
    if (topDialog() === el) (own(active) ?? (el.contains(document.activeElement) ? null : back))?.focus({ preventScroll: true });
  }

  el.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (selected.size && !isDirty()) return clearSelection();
    leave();
  });
  el.addEventListener('close', () => { if (el.isConnected) close(); });
  app.append(el);
  sorting = { render: () => { reconcile(); draw(); } };
  el.showModal();
  draw();
  back.focus();
  raiseToast();
  moveSaid();
}

/* What comes due, and the passing of time. */

function tick() {
  const due = list.items.filter((i) => !i.isDone && i.doneAt !== null && i.doneAt < Date.now());
  if (due.length) {
    commit(() => {
      for (const item of due) {
        const when = item.doneAt;
        item.doneAt = null;
        completeItems([item], when);
      }
    });
  } else if (!topDialog() && !app.querySelector('.held')) render();
}

render();
setInterval(tick, 30000);
addEventListener('resize', () => fit(fabs));
