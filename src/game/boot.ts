/**
 * The page's own cover (#boot in index.html): the game's name on the title's dark, drawn by
 * the page's HTML and CSS alone while the scripts come. It gives way once the game has drawn.
 */

const cover = (): HTMLElement | null => document.getElementById('boot');

/** Takes the cover off. It fades, unless `now` or the system asks for less motion. */
export function leaveBoot(now = false): void {
  const boot = cover();
  if (!boot) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (now || still) {
    boot.remove();
    return;
  }
  boot.classList.add('gone');
  // A page in a hidden tab runs no transitions, so do not wait for one.
  const gone = (): void => boot.remove();
  boot.addEventListener('transitionend', gone, { once: true });
  window.setTimeout(gone, 600);
}
