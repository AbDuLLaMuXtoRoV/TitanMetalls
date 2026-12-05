/* Shows the opening curtain on the first page of a visit only. Runs before paint (no inline scripts: CSP). */
(function () {
  var root = document.documentElement;
  try {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || sessionStorage.getItem('tm-intro')) return;
    sessionStorage.setItem('tm-intro', '1');
    root.classList.add('has-intro');
    setTimeout(function () {
      root.classList.remove('has-intro');
      var el = document.getElementById('intro');
      if (el) el.remove();
    }, 2600);
  } catch (e) {
    /* storage blocked: no intro */
  }
})();
