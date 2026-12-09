/* =============================================
   CCISched — Responsive helper
   Adds a hamburger button to the top bar and
   wires the sidebar up as an off-canvas drawer
   on tablet / phone widths (see responsive.css).
============================================= */
(function () {
  'use strict';

  var MOBILE_QUERY = '(max-width: 900px)';

  function init() {
    var sidebar = document.querySelector('.sidebar');
    var topbar = document.querySelector('.topbar');
    if (!sidebar || !topbar) return;

    // Hamburger button (hidden on desktop by CSS)
    var toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'nav-toggle';
    toggle.setAttribute('aria-label', 'Open navigation menu');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.innerHTML =
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
      '<path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
      '</svg>';
    topbar.insertBefore(toggle, topbar.firstChild);

    // Dimmed backdrop behind the drawer
    var backdrop = document.createElement('div');
    backdrop.className = 'nav-backdrop';
    backdrop.setAttribute('aria-hidden', 'true');
    document.body.appendChild(backdrop);

    var mq = window.matchMedia(MOBILE_QUERY);

    function setOpen(open) {
      document.body.classList.toggle('nav-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    }

    toggle.addEventListener('click', function () {
      setOpen(!document.body.classList.contains('nav-open'));
    });

    backdrop.addEventListener('click', function () { setOpen(false); });

    // Close after choosing a destination
    sidebar.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('a.sidebar__link')) setOpen(false);
    });

    // Escape closes the drawer
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') setOpen(false);
    });

    // Leaving mobile width resets the drawer state
    function onChange(e) { if (!e.matches) setOpen(false); }
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
