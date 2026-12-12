/* Runs before the first paint (a file, not inline, for the CSP).
 *
 * 0. js — scripts are running, so content may start hidden and animate in.
 *
 * 1. hero-3d — set when the device is expected to run the live 3D hero (motion allowed, WebGL
 *    present, not a low-end or data-saving device). The hero then starts dark instead of showing
 *    the photograph and swapping it out; the photograph returns only if the 3D cannot run
 *    (Home.tsx removes the class).
 *
 * 2. The opening curtain, on the first page of a visit only. Two classes, removed at different times:
 *      has-intro  — the curtain is on screen (removed when it has lifted);
 *      intro-seen — the hero animations wait for the curtain (removed only after they have all
 *                   finished, so changing their delays never cuts one short, and later pages
 *                   animate at normal speed).
 *    data-intro-at records when the curtain started, so the 3D fly-in can begin as it lifts.
 */
(function () {
  var root = document.documentElement;

  // 0. Content that animates in starts hidden only while this class is present (see the end of fx.css).
  //    Without scripts it is never set; and if the page's own script has not started after a few
  //    seconds (blocked, or failed to load), it is taken away again so nothing stays invisible.
  root.classList.add('js');
  setTimeout(function () {
    if (!root.hasAttribute('data-app')) root.classList.remove('js');
  }, 8000);
  var still = false;
  try {
    still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {
    /* assume motion is fine */
  }

  try {
    var nav = navigator;
    var lowEnd =
      (nav.connection && nav.connection.saveData) || (nav.hardwareConcurrency || 8) <= 2 || (nav.deviceMemory || 8) < 4;
    if (!still && !lowEnd && 'WebGLRenderingContext' in window) root.classList.add('hero-3d');
  } catch (e) {
    /* the photograph stays */
  }

  if (still) return;
  try {
    if (sessionStorage.getItem('tm-intro')) return;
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
