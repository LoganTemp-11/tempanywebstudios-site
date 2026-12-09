/* ============================================================================
   TWS demo layouts: Classic and Modern
   ----------------------------------------------------------------------------
   Classic: the trust-first first screen (trade and place, rating, call or
   book, a picture of the business), with the scroll scene further down.
   Modern: the scroll scene is the first screen; the trust block follows it.

   Load as a plain (not deferred) script straight after </main>, so the page
   is rearranged before it is drawn and before any scroll engine measures it:
     <script src="../_scroll/layout.js"></script>

   Markup:
     <html data-layout-default="classic">   the page's own default
     data-layout-only="classic|modern"       element exists in one layout only
     data-modern-before="#id"                in Modern, moved in front of #id
   Address: ?layout=modern or ?layout=classic. Works with ?film too.
   A thin strip above the page switches between the two; film mode hides it.
   Each page sets its colours with --tws-l-ink, --tws-l-bg, --tws-l-rad.
   ========================================================================== */
(function () {
  'use strict';
  var root = document.documentElement;
  var q = new URLSearchParams(location.search);
  var want = q.get('layout');
  var layout = want === 'modern' || want === 'classic' ? want : (root.getAttribute('data-layout-default') || 'classic');
  root.setAttribute('data-layout', layout);

  [].slice.call(document.querySelectorAll('[data-layout-only]')).forEach(function (el) {
    if (el.getAttribute('data-layout-only') !== layout) el.parentNode.removeChild(el);
  });
  if (layout === 'modern') {
    [].slice.call(document.querySelectorAll('[data-modern-before]')).forEach(function (el) {
      var t = document.querySelector(el.getAttribute('data-modern-before'));
      if (t && t !== el) t.parentNode.insertBefore(el, t);
    });
  }

  // The switch lives in a thin strip above the page, in the normal flow, so
  // it never sits on top of a scene or a button and scrolls away with the top.
  var css = '.tws-layout{position:relative;z-index:66;display:flex;align-items:center;flex-wrap:wrap;gap:.35rem .9rem;' +
    'padding:.4rem var(--tws-l-gut,1rem);background:var(--tws-l-ink,#111);color:var(--tws-l-bg,#fff);' +
    'font:500 13px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif}' +
    '.tws-layout__opts{display:inline-flex;gap:2px;padding:2px;border:1px solid currentColor;border-radius:var(--tws-l-rad,3px)}' +
    '.tws-layout a{display:inline-flex;align-items:center;min-height:30px;padding:0 .75rem;color:inherit;text-decoration:none;font-weight:600;' +
    'border-radius:max(0px,calc(var(--tws-l-rad,3px) - 2px))}' +
    '.tws-layout a[aria-current]{background:var(--tws-l-bg,#fff);color:var(--tws-l-ink,#111)}' +
    '.tws-layout a:focus-visible{outline:2px solid currentColor;outline-offset:2px}' +
    'html.is-film .tws-layout{display:none!important}';
  var st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);

  function href(v) {
    var p = new URLSearchParams(location.search);
    p.set('layout', v);
    return location.pathname + '?' + p.toString() + location.hash;
  }
  var nav = document.createElement('nav');
  nav.className = 'tws-layout';
  nav.setAttribute('aria-label', 'Example site layout');
  nav.setAttribute('data-film-hide', '');
  nav.innerHTML = '<span>Example site. Same business, two layouts:</span><span class="tws-layout__opts">' +
    '<a href="' + href('classic') + '"' + (layout === 'classic' ? ' aria-current="page"' : '') + '>Classic</a>' +
    '<a href="' + href('modern') + '"' + (layout === 'modern' ? ' aria-current="page"' : '') + '>Modern</a></span>';
  var skip = document.querySelector('.skip');
  document.body.insertBefore(nav, skip ? skip.nextSibling : document.body.firstChild);
})();
