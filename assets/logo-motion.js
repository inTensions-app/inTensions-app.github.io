/* Moves the Eudaimonia Labs logo and icon under the pointer, under a finger, on keyboard focus and on a tap.
   The letters of the large word also lean away from a cursor or finger near them, and the epsilon turns when the cursor
   comes onto its strokes or a finger onto the letter.
   Works on every <svg data-logo> in the page; without it they stand at rest.

   Each part is a weight on a damped spring, so it keeps its speed when the direction changes midway.
   The word opens sideways; the two arcs of the epsilon also turn, each around its own middle. */
(() => {
  "use strict";

  /* What a movement says of each part, on the way out and on the way back:
     wait: seconds before it starts; pull: how strongly it is drawn; calm: 1 comes to rest without passing the mark.
     behind: it does not start by itself. "outer": the next letter outward draws it along once the thread between them
     is taut; "inner": the next letter inward gathers it in.
     An arc goes as far as `to` degrees for `hold` seconds, then home; above 0 the upper arc goes left and the lower one right.
     It may ask for rank, a letter's place from the middle of the word (0) to its end (4), or 0 and 1 for the upper and
     the lower arc; for color, 0 (teal) or 1 (red); for outer and inner, the neighbors; for alone, true in the icon, which has no letters to wait for. */
  // The word breathes open from its middle, and the farther out a letter is, the later and heavier it goes. As the
  // epsilon arrives, its arcs part like lips and close again. The word closes in one long, calm breath, with a small
  // nod of the arcs the other way.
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
  // A letter leans away from the cursor by up to `far` units of the drawing, the nearer the more, and not at all from
  // `reach` on. LABS stays where it is. Closer to its middle than `soft` it leans less again, and so passes from one side to the other smoothly.
  const LEAN = { far: { letter: 12, labs: 0 }, reach: 360, soft: 30, pull: 7, calm: 0.85 };
  // The epsilon's arcs go once around, one against the other, at the pace of the icon in the bar (.turn in site.css).
  // Only a movement of the cursor onto its strokes starts them. A round once begun is finished, also when the opening word
  // takes the epsilon away from the cursor. Where the cursor stayed on it, the arcs turn back as it leaves.
  const TURN = { pull: 5.5, calm: 0.9 };
  const NEAR_STROKE = 3; // units beside a stroke that still count as on it
  const TAP_HOLD = 1500; // milliseconds a tap keeps it open
  const TAP_SLOP = 10; // pixels a finger may wander and still have tapped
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

    // Springs: `at` runs from 0 (at rest) to 1 (open); for an arc it is how many degrees it turned.
    const weight = () => ({ at: 0, speed: 0, aim: 0, goal: 0 });
    const alone = !svg.querySelector("[data-part='2']");
    const springs = new Map();
    const spring = (key, kind, rank, far = 0, color = 0) => {
      if (!springs.has(key)) springs.set(key, { ...weight(), kind, rank, far, color, alone, plan: [] });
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
    for (const s of springs.values()) s.rule = BACK[s.kind](s);

    // What the cursor moves: each letter around its middle, and the epsilon by its shape
    const letters = [...new Set(parts.map(({ slide }) => slide))].map((slide) => {
      const own = parts.filter((part) => part.slide === slide && !part.el.closest("defs"));
      const boxes = own.map(({ el }) => el.getBBox());
      const middle = (from, size) => boxes.reduce((sum, box) => sum + box[from] + box[size] / 2, 0) / boxes.length;
      return Object.assign(slide, { x: own[0].x, midX: middle("x", "width"), midY: middle("y", "height"), leanX: weight(), leanY: weight() });
    });
    const leans = letters.flatMap(({ leanX, leanY }) => [leanX, leanY]);
    const arcs = parts.filter(({ turn }) => turn);
    const epsilon = arcs[0].slide;
    const strokes = [...new Set(arcs.map(({ el }) => el.getAttribute("href")))].map((id) => new Path2D(svg.querySelector(id).getAttribute("d")));
    const boxes = arcs.filter(({ el }) => !el.closest("defs")).map(({ el }) => el.getBBox());
    const letter = {
      left: Math.min(...boxes.map((box) => box.x)), right: Math.max(...boxes.map((box) => box.x + box.width)),
      top: Math.min(...boxes.map((box) => box.y)), bottom: Math.max(...boxes.map((box) => box.y + box.height)),
    };
    const pen = document.createElement("canvas").getContext("2d");
    pen.lineWidth = 2 * NEAR_STROKE;
    const turning = weight(); // 0 at rest, 1 once around
    let moved = false; // the cursor or the page, since the last look
    let stayed = false; // the cursor, on the epsilon until the round was done
    let cursor, seen = false; // the mouse or finger on the screen, and whether the logo is there too
    let finger; // where the finger came down and whether it was dragged, while it is on the screen
    let open = false, clock = 0, last = 0, frame = 0;

    function draw() {
      for (const { el, x, slide, center, turn, way } of parts) {
        const move = `translate(${(x * slide.at + slide.leanX.at).toFixed(3)} ${slide.leanY.at.toFixed(3)})`;
        el.setAttribute("transform", turn ? `${move} rotate(${(way * (turn.at + 360 * turning.at)).toFixed(3)} ${center})` : move);
      }
    }

    /** Where a neighbor draws a letter. It never pushes: with the thread slack the letter stays where it is. */
    function drawn(s, lead, side) {
      if (side === "inner") return Math.min(lead.at, s.at);
      const way = Math.abs(lead.far), slack = Math.max(0, way - Math.abs(s.far));
      return Math.min(1, Math.max((lead.at * way - slack) / (way - slack), s.at));
    }

    /** Tell the letters and the epsilon where the cursor is. */
    function feel() {
      const at = seen && cursor && !still.matches && new DOMPoint(...cursor).matrixTransform(svg.getScreenCTM().inverse());
      for (const s of letters) {
        const x = at ? s.midX + s.x * s.at - at.x : 0, y = at ? s.midY - at.y : 0;
        const away = Math.hypot(x, y);
        const push = LEAN.far[s.kind] * Math.max(0, 1 - (away / LEAN.reach) ** 2) ** 2 / Math.hypot(away, LEAN.soft);
        s.leanX.goal = x * push;
        s.leanY.goal = y * push;
      }
      turn(at && touches(at));
      moved = false;
    }

    /** Whether a point is on the epsilon where it is now, its arcs seen as at rest: for the cursor on its strokes, for a
        finger, which is blunter, anywhere on the letter. */
    function touches({ x, y }) {
      const place = [x - epsilon.x * epsilon.at - epsilon.leanX.at, y - epsilon.leanY.at];
      if (finger) return place[0] >= letter.left && place[0] <= letter.right && place[1] >= letter.top && place[1] <= letter.bottom;
      return strokes.some((arc) => pen.isPointInPath(arc, ...place) || pen.isPointInStroke(arc, ...place));
    }

    function turn(on) {
      if (on && moved && turning.goal === 0) {
        turning.goal = 1;
        stayed = false;
      }
      if (turning.goal === 0 || turning.at < 0.99) return;
      if (on) stayed = true;
      else if (!stayed) {
        // once around looks as at rest: from here on it is
        turning.at--;
        turning.aim--;
        turning.goal = 0;
      } else if (moved) turning.goal = 0;
    }

    /** Move a weight on for one step. */
    function advance(s, { pull, calm }) {
      s.aim += (s.goal - s.aim) * (1 - Math.exp(-40 * STEP)); // takes the edge off the start
      s.speed += (pull ** 2 * (s.aim - s.at) - 2 * calm * pull * s.speed) * STEP;
      s.at += s.speed * STEP;
    }
    const moves = (s, goal, near) => Math.abs(s.at - goal) > near || Math.abs(s.speed) > 10 * near;

    function step() {
      clock += STEP;
      let busy = false;
      for (const s of springs.values()) {
        const { rule } = s;
        while (s.plan.length && clock >= s.plan[0].when) s.goal = s.plan.shift().goal;
        if (rule.behind) s.goal = drawn(s, s[rule.behind], rule.behind);
        advance(s, rule);
        busy ||= s.plan.length > 0 || (s.kind === "arc" ? moves(s, s.goal, 0.02) : moves(s, +open, 2e-4));
      }
      for (const lean of leans) {
        advance(lean, LEAN);
        busy ||= moves(lean, lean.goal, 0.02);
      }
      advance(turning, TURN);
      busy ||= moves(turning, turning.goal, 2e-4);
      return busy;
    }

    function settle() {
      for (const s of springs.values()) {
        const goal = s.kind === "arc" ? 0 : +open;
        Object.assign(s, { at: goal, aim: goal, goal, speed: 0, plan: [] });
      }
      for (const s of [...leans, turning]) Object.assign(s, { at: s.goal, aim: s.goal, speed: 0 });
      draw();
      frame = 0;
    }

    function tick(now) {
      let busy = true;
      const until = clock + Math.min(now - last, 50) / 1000 * api.speed;
      last = now;
      feel();
      while (busy && clock < until) busy = step();
      if (!busy) return settle();
      draw();
      frame = requestAnimationFrame(tick);
    }

    function run() {
      if (still.matches) {
        cancelAnimationFrame(frame);
        feel();
        turning.goal = 0;
        return settle();
      }
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }

    function go(next) {
      if (next === open) return;
      open = next;
      // the area that feels the pointer grows with the word
      hit.setAttribute("x", open ? hit.dataset.openX : hit.dataset.x);
      hit.setAttribute("width", open ? hit.dataset.openWidth : hit.dataset.width);
      for (const s of springs.values()) {
        s.rule = (open ? OUT : BACK)[s.kind](s);
        const { wait = 0, hold, to, behind } = s.rule;
        s.plan = s.kind === "arc"
          ? [{ when: clock + wait, goal: to }, { when: clock + wait + hold, goal: 0 }]
          : behind ? [] : [{ when: clock + wait * Math.abs(open - s.at), goal: +open }];
      }
      run();
    }

    // The letters feel the cursor wherever it is on the screen, but only while they are there themselves.
    function wake() {
      moved = true;
      if (!frame) sense(); // each frame asks by itself
    }

    function sense() {
      moved = true;
      feel();
      if (!frame && [...leans, turning].some((s) => s.at !== s.goal)) run();
    }
    new IntersectionObserver((entries) => { seen = entries.at(-1).isIntersecting; wake(); }).observe(svg);
    addEventListener("pointermove", (e) => {
      if (e.pointerType !== "touch") { cursor = [e.clientX, e.clientY]; wake(); }
      else if (finger && e.isPrimary) follow(e);
    });
    addEventListener("scroll", wake, { passive: true });
    document.documentElement.addEventListener("pointerleave", () => { cursor = undefined; wake(); });

    // Reasons to be open
    const hit = svg.querySelector("[data-open-width]");
    const link = svg.closest("a, button");
    if (link) svg.removeAttribute("tabindex");
    const holder = link || svg;
    let over = false, focused = false, tapped = 0;
    const update = () => go(over || focused || tapped !== 0);
    svg.addEventListener("pointerover", (e) => { if (e.pointerType !== "touch") { over = true; update(); } });
    svg.addEventListener("pointerout", (e) => { if (e.pointerType !== "touch" && !svg.contains(e.relatedTarget)) { over = false; update(); } });

    // A finger on the screen is a cursor: the word opens while it is on the logo, and the letters feel it. The browser
    // cancels it when it starts to scroll, and all goes back as when a cursor leaves.
    const on = (e) => svg.contains(document.elementFromPoint(e.clientX, e.clientY));
    function follow(e) {
      finger.dragged ||= Math.hypot(e.clientX - finger.x, e.clientY - finger.y) > TAP_SLOP;
      cursor = [e.clientX, e.clientY];
      over = seen && on(e);
      update();
      sense(); // at once: a tap can be over before the next frame
    }
    function lift(e) {
      if (!finger || !e.isPrimary || e.pointerType !== "touch") return;
      if (e.type === "pointerup" && !finger.dragged && on(e)) {
        clearTimeout(tapped);
        tapped = setTimeout(() => { tapped = 0; update(); }, TAP_HOLD / api.speed);
      }
      finger = cursor = undefined;
      over = false;
      update();
      wake();
    }
    addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "touch" || !e.isPrimary) return;
      finger = { x: e.clientX, y: e.clientY, dragged: false };
      follow(e);
    });
    addEventListener("pointerup", lift);
    addEventListener("pointercancel", lift);
    holder.addEventListener("focus", () => { focused = holder.matches(":focus-visible"); update(); });
    holder.addEventListener("blur", () => { focused = false; update(); });
  }

  const startAll = () => document.querySelectorAll("svg[data-logo]").forEach(start);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", startAll);
  else startAll();
  window.EudaimoniaLogo = api;
})();
