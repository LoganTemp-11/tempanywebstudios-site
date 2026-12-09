/* ============================================================================
   TWS demo scroll: smooth wheel scrolling plus a film mode for screen recording
   ----------------------------------------------------------------------------
   Load after lenis.min.js, both with defer:
     <script src="../_scroll/lenis.min.js" defer></script>
     <script src="../_scroll/scroll.js" defer></script>

   Smooth scroll: a notched mouse wheel glides instead of jumping in 100px
   steps. Trackpads and touch are left native (they already glide), and
   visitors who ask their device for reduced motion get the normal scroll.
   Anything that scrolls inside the page (a panel, a menu) keeps its own wheel.

   Film mode, for filming a monitor with a phone: add ?film to the address.
     ?film               waits on the first screen, then glides the page in 16s
     ?film=20            glides in 20 seconds
     &to=visit           stops with the element id="visit" at the top
     &from=story         starts from id="story" instead of the top
     &wait=3             seconds held on the first screen (default 2)
   The cookie bar, the cursor and the scrollbar are hidden in film mode.
   Keys: Space pauses or resumes, R goes back to the start and runs again,
   Escape hands the scroll back to you.
   ========================================================================== */
(function () {
  'use strict';
  var root = document.documentElement;
  var q = new URLSearchParams(location.search);
  var film = q.has('film');
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  var css = 'html.lenis,html.lenis body{height:auto}' +
    'html.lenis{scroll-behavior:auto!important}' +
    '.lenis.lenis-stopped{overflow:clip}' +
    '.lenis [data-lenis-prevent]{overscroll-behavior:contain}' +
    'html.is-film,html.is-film *{cursor:none!important}' +
    'html.is-film{scrollbar-width:none;--gl-consent-h:0px!important;--wh-consent-h:0px!important;--td-consent-h:0px!important}' +
    'html.is-film::-webkit-scrollbar{display:none}' +
    'html.is-film #consent,html.is-film .wh-consent,html.is-film [data-film-hide]{display:none!important}';
  var st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);
  if (film) root.classList.add('is-film');

  // A Mac trackpad or Magic Mouse already scrolls with its own momentum.
  // Smoothing it a second time is what makes a page feel floaty and late, so
  // those gestures are left to the browser and only a notched mouse wheel is
  // smoothed. Trackpads send small pixel deltas; in Chrome and Safari their
  // legacy wheelDelta is exactly -3 times deltaY. Once a gesture reads as a
  // trackpad, the rest of it stays native.
  var padUntil = 0;
  function isPad(e) {
    if (!e || e.type !== 'wheel') return false;
    var now = performance.now();
    var pad = e.deltaMode === 0 && (
      (e.wheelDeltaY !== undefined && e.wheelDeltaY !== 0 && e.wheelDeltaY === -3 * e.deltaY) ||
      (Math.abs(e.deltaY) < 40 && e.deltaY % 1 !== 0) || e.deltaX !== 0);
    if (pad) padUntil = now + 220;
    return pad || now < padUntil;
  }

  var lenis = null;
  if (window.Lenis && (!reduce || film)) {
    lenis = new window.Lenis({
      lerp: 0.12,
      wheelMultiplier: 1,
      smoothWheel: true,
      syncTouch: false,
      allowNestedScroll: true,
      anchors: true,
      autoRaf: true,
      virtualScroll: function (d) { return !isPad(d.event); }
    });
    window.tdLenis = lenis;
  }

  if (!film) return;

  var secs = parseFloat(q.get('film')) || 16;
  var wait = q.has('wait') ? parseFloat(q.get('wait')) || 0 : 2;
  var running = false, paused = false, t0 = 0, pausedAt = 0, from = 0, to = 0, raf = 0;

  function topOf(id) {
    var el = id && document.getElementById(id);
    if (!el) return null;
    return el.getBoundingClientRect().top + scrollY;
  }
  function maxY() { return root.scrollHeight - innerHeight; }

  // Trapezoid speed: ramps up over the first 12% of the time, holds a steady
  // pace, ramps down over the last 12%. A steady middle reads better on film
  // than an ease that is always speeding up or slowing down.
  var A = 0.12, V = 1 / (1 - A);
  function ease(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    if (t < A) return V * t * t / (2 * A);
    if (t > 1 - A) return 1 - V * (1 - t) * (1 - t) / (2 * A);
    return V * (t - A / 2);
  }

  function jump(y) {
    if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
    else scrollTo(0, y);
  }

  function frame(now) {
    if (!running) return;
    if (paused) { raf = requestAnimationFrame(frame); return; }
    var t = (now - t0) / (secs * 1000);
    jump(from + (to - from) * ease(t));
    if (t < 1) raf = requestAnimationFrame(frame);
    else running = false;
  }

  function start() {
    cancelAnimationFrame(raf);
    from = topOf(q.get('from'));
    if (from === null) from = 0;
    to = topOf(q.get('to'));
    if (to === null) to = maxY();
    to = Math.min(to, maxY());
    jump(from);
    running = false; paused = false;
    setTimeout(function () {
      running = true;
      t0 = performance.now();
      raf = requestAnimationFrame(frame);
    }, wait * 1000);
  }

  addEventListener('keydown', function (e) {
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      if (!running) return;
      if (paused) { t0 += performance.now() - pausedAt; paused = false; }
      else { paused = true; pausedAt = performance.now(); }
    } else if (e.key === 'r' || e.key === 'R') {
      start();
    } else if (e.key === 'Escape') {
      running = false; cancelAnimationFrame(raf);
      root.classList.remove('is-film');
    }
  });

  // Wait for the page (and any scroll-scrubbed video) to be ready so the first
  // take is not filmed on placeholder frames. Gives up waiting after 10s.
  function ready(cb) {
    var limit = performance.now() + 10000;
    (function check() {
      var vids = document.querySelectorAll('video');
      var ok = document.readyState === 'complete';
      for (var i = 0; ok && i < vids.length; i++) {
        if (vids[i].currentSrc && vids[i].readyState < 3) ok = false;
      }
      if (ok || performance.now() > limit) cb();
      else setTimeout(check, 200);
    })();
  }
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  ready(function () { if (document.fonts && document.fonts.ready) document.fonts.ready.then(start); else start(); });
})();
