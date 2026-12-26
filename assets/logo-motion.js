/* Moves the Eudaimonia Labs logo and icon under the pointer, on keyboard focus and on a tap.
   Works on every <svg data-logo> in the page; without it they stand at rest.

   Each part is a weight on a damped spring, so it keeps its speed when the direction changes midway.
   Letters only move sideways; the two arcs of the epsilon also turn, each around its own middle, or slide. */
(() => {
  "use strict";

  /* What a movement says of each part, on the way out and on the way back:
     wait: seconds before it starts; pull: how strongly it is drawn; calm: 1 comes to rest without passing the mark.
     behind: it does not start by itself. "outer": the next letter outward draws it along once the thread between them
     is taut; "inner": the next letter inward gathers it in.
     An arc goes as far as `to` for `hold` seconds, then home: degrees if ARCS is "turn", units of the drawing if it is
     "slide"; above 0 the upper arc goes left and the lower one right.
     It may ask for rank, a letter's place from the middle of the word (0) to its end (4), or 0 and 1 for the upper and
     the lower arc; for color, 0 (teal) or 1 (red); for outer and inner, the neighbors; for alone, true in the icon, which has no letters to wait for. */
  // The word breathes open from its middle, and the farther out a letter is, the later and heavier it goes. As the
  // epsilon arrives, its arcs part like lips and close again. The word closes in one long, calm breath, with a small
  // nod of the arcs the other way.
  const ARCS = "turn";
  const OUT = {
    letter: ({ rank }) => ({ wait: 0.045 * rank, pull: 10 - 0.95 * rank, calm: 0.9 }),
    labs: ({ rank }) => ({ wait: 0.26 + 0.08 * rank, pull: 5.5, calm: 1 }),
    arc: ({ rank, alone }) => ({ wait: (alone ? 0 : 0.3) + 0.07 * rank, hold: 0.34, to: alone ? 44 : 36, pull: 6, calm: 0.95 }),
  };
  const BACK = {
    letter: ({ rank }) => ({ pull: 4.8 + 0.12 * rank, calm: 1 }),
    labs: () => ({ pull: 4.8, calm: 1 }),
    arc: ({ rank, alone }) => ({ wait: 0.09 * rank, hold: 0.3, to: alone ? -16 : -12, pull: 5, calm: 1 }),
  };
  const TAP_HOLD = 1500; // milliseconds a tap keeps it open
  const STEP = 1 / 500; // seconds per step of the springs
  const api = { speed: 1, start };
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let copies = 0;

  /** Give every copy its own ids, so that the clips of one do not move with another. */
  function ownIds(svg) {
    const mark = `-${++copies}`;
    for (const el of svg.querySelectorAll("[id]")) el.id += mark;
    for (const el of svg.querySelectorAll("[href]")) el.setAttribute("href", el.getAttribute("href") + mark);
    for (const el of svg.querySelectorAll("[clip-path]")) el.setAttribute("clip-path", el.getAttribute("clip-path").replace(")", `${mark})`));
  }

  function start(svg) {
    if (svg.dataset.started) return;
    svg.dataset.started = "yes";
    ownIds(svg);

    // Springs: `at` runs from 0 (at rest) to 1 (open); for an arc it is how far it turned or slid.
    const alone = !svg.querySelector("[data-part='2']");
    const springs = new Map();
    const spring = (key, kind, rank, far = 0, color = 0) => {
      if (!springs.has(key)) springs.set(key, { kind, rank, far, color, alone, at: 0, speed: 0, aim: 0, goal: 0, plan: [] });
      return springs.get(key);
    };
    const parts = [...svg.querySelectorAll("[data-part]")].map((el) => {
      const { part, x = 0, center } = el.dataset;
      const low = part === "1";
      const place = part[0] === "l" ? null : Math.max(0, part - 1); // 0 to 9 along the word
      // the epsilon keeps pace with the letter after it: both are teal and must not run together
      const rank = place < 5 ? Math.min(3, 4 - place) : place - 5;
      const slide = place === null
        ? spring(part, "labs", part === "l1" || part === "l2" ? 0 : 1)
        : spring(`w${place}`, "letter", rank, +x, place > 0 && place % 2 === 0 ? 1 : 0);
      return { el, x: +x, slide, center, turn: center && spring(low ? "low" : "top", "arc", +low), way: low ? 1 : -1 };
    });
    for (const [key, s] of springs) {
      if (!s.far) continue; // only a letter that slides has neighbors
      const side = Math.sign(s.far);
      const next = (step) => springs.get(`w${+key.slice(1) + step * side}`);
      s.outer = next(1);
      s.inner = Math.sign(next(-1)?.far) === side ? next(-1) : undefined;
    }
    let open = false, clock = 0, last = 0, frame = 0;

    function draw() {
      for (const { el, x, slide, center, turn, way } of parts) {
        const own = turn && ARCS === "slide" ? way * turn.at : 0;
        const move = `translate(${(x * slide.at + own).toFixed(3)} 0)`;
        el.setAttribute("transform", turn && ARCS === "turn" ? `${move} rotate(${(way * turn.at).toFixed(3)} ${center})` : move);
      }
    }

    /** Where a neighbor draws a letter. It never pushes: with the thread slack the letter stays where it is. */
    function drawn(s, lead, side) {
      if (side === "inner") return Math.min(lead.at, s.at);
      const way = Math.abs(lead.far), slack = Math.max(0, way - Math.abs(s.far));
      return Math.min(1, Math.max((lead.at * way - slack) / (way - slack), s.at));
    }

    function step() {
      clock += STEP;
      let busy = false;
      for (const s of springs.values()) {
        const { rule } = s;
        while (s.plan.length && clock >= s.plan[0].when) s.goal = s.plan.shift().goal;
        if (rule.behind) s.goal = drawn(s, s[rule.behind], rule.behind);
        s.aim += (s.goal - s.aim) * (1 - Math.exp(-40 * STEP)); // takes the edge off the start
        s.speed += (rule.pull ** 2 * (s.aim - s.at) - 2 * rule.calm * rule.pull * s.speed) * STEP;
        s.at += s.speed * STEP;
        const near = s.kind === "arc" ? 0.02 : 2e-4;
        busy ||= s.plan.length > 0 || Math.abs(s.at - (s.kind === "arc" ? s.goal : +open)) > near || Math.abs(s.speed) > 10 * near;
      }
      return busy;
    }

    function settle() {
      for (const s of springs.values()) {
        const goal = s.kind === "arc" ? 0 : +open;
        Object.assign(s, { at: goal, aim: goal, goal, speed: 0, plan: [] });
      }
      draw();
      frame = 0;
    }

    function tick(now) {
      let busy = true;
      const until = clock + Math.min(now - last, 50) / 1000 * api.speed;
      last = now;
      while (busy && clock < until) busy = step();
      if (!busy) return settle();
      draw();
      frame = requestAnimationFrame(tick);
    }

    function go(next) {
      if (next === open) return;
      open = next;
      // the area that feels the pointer grows with the word
      hit.setAttribute("x", open ? hit.dataset.openX : hit.dataset.x);
      hit.setAttribute("width", open ? hit.dataset.openWidth : hit.dataset.width);
      if (still.matches) {
        cancelAnimationFrame(frame);
        return settle();
      }
      for (const s of springs.values()) {
        s.rule = (open ? OUT : BACK)[s.kind](s);
        const { wait = 0, hold, to, behind } = s.rule;
        s.plan = s.kind === "arc"
          ? [{ when: clock + wait, goal: to }, { when: clock + wait + hold, goal: 0 }]
          : behind ? [] : [{ when: clock + wait * Math.abs(open - s.at), goal: +open }];
      }
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }

    // Reasons to be open
    const hit = svg.querySelector("[data-open-width]");
    const link = svg.closest("a, button");
    if (link) svg.removeAttribute("tabindex");
    const holder = link || svg;
    let over = false, focused = false, tapped = 0;
    const update = () => go(over || focused || tapped !== 0);
    svg.addEventListener("pointerover", (e) => { if (e.pointerType !== "touch") { over = true; update(); } });
    svg.addEventListener("pointerout", (e) => { if (e.pointerType !== "touch" && !svg.contains(e.relatedTarget)) { over = false; update(); } });
    svg.addEventListener("pointerup", (e) => {
      if (e.pointerType !== "touch") return;
      clearTimeout(tapped);
      tapped = setTimeout(() => { tapped = 0; update(); }, TAP_HOLD / api.speed);
      update();
    });
    holder.addEventListener("focus", () => { focused = holder.matches(":focus-visible"); update(); });
    holder.addEventListener("blur", () => { focused = false; update(); });
  }

  const startAll = () => document.querySelectorAll("svg[data-logo]").forEach(start);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", startAll);
  else startAll();
  window.EudaimoniaLogo = api;
})();
