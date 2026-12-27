// Stands in where the browser cannot tie a movement to the scrolling. Nothing moves with reduced motion.
if (matchMedia('(prefers-reduced-motion: no-preference)').matches) {
  // Without a pointer to hover with, the room of the home page in the middle of the screen moves.
  if (matchMedia('(hover: none)').matches && !CSS.supports('animation-timeline: view()')) {
    const middle = new IntersectionObserver(
      (entries) => entries.forEach((entry) => entry.target.classList.toggle('active', entry.isIntersecting)),
      { rootMargin: '-50% 0px -50% 0px' },
    );
    document.querySelectorAll('.room-app').forEach((room) => middle.observe(room));
  }

  // inTensions: the bar takes the title once the big one has gone under it.
  const bar = document.querySelector('.bar-scrolled')?.closest('.bar');
  if (bar && !CSS.supports('animation-timeline: scroll()')) {
    new IntersectionObserver(
      ([title]) => bar.classList.toggle('scrolled', !title.isIntersecting),
      { rootMargin: `-${bar.offsetHeight}px 0px 0px 0px` },
    ).observe(document.querySelector('.app-title'));
  }
}
