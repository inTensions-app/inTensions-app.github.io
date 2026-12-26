// Where there is no pointer to hover with, the card in the middle of the screen moves.
if (matchMedia('(hover: none)').matches) {
  const watch = new IntersectionObserver(
    (entries) => entries.forEach((entry) => entry.target.classList.toggle('active', entry.isIntersecting)),
    { rootMargin: '-50% 0px -50% 0px' },
  );
  document.querySelectorAll('.card').forEach((card) => watch.observe(card));
}
