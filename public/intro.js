/* Shows the opening curtain on the first page of a visit only. Runs before paint (no inline scripts: CSP).
 *
 * Two classes, removed at different times:
 *   has-intro  — the curtain is on screen (removed when it has lifted);
 *   intro-seen — the hero animations wait for the curtain (removed only after they have all finished,
 *                so changing their delays never cuts one short, and later pages animate at normal speed).
 * data-intro-at records when the curtain started, so the 3D hero can wait until the entrance is over.
 */
(function () {
  var root = document.documentElement;
  try {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || sessionStorage.getItem('tm-intro')) return;
    sessionStorage.setItem('tm-intro', '1');
    root.classList.add('has-intro', 'intro-seen');
    root.setAttribute('data-intro-at', String(Math.round(performance.now())));
    setTimeout(function () {
      root.classList.remove('has-intro');
      var el = document.getElementById('intro');
      if (el) el.remove();
    }, 2600);
    setTimeout(function () {
      root.classList.remove('intro-seen');
    }, 5000);
  } catch (e) {
    /* storage blocked: no intro */
  }
})();
