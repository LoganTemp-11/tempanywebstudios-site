/* ============================================================================
   Ruighbeag demo: the last two miles
   ----------------------------------------------------------------------------
   A pseudo-3D drive up a single-track glen road, drawn on a canvas from a list
   of road segments: no images, no 3D library. Scroll sets how far along the
   road the camera is (p from 0 to 1). Everything on the road is a landmark
   from the directions: the phone box at the turn-off, passing places with
   their white diamond signs, the cattle grid, sheep, the stone bridge over the
   burn, the green gate and the cottage at the end.
   Distance haze (fog towards the horizon colour) is what gives it depth.
   ========================================================================== */
(function () {
  'use strict';

  var SEG = 200;          // segment length, world units
  var ROADW = 900;        // half the road width
  var CAMH = 1050;        // eye height
  var DRAW = 170;         // segments drawn ahead
  var FOGD = 3.2;         // fog density
  var STOP = 5400;        // how far short of the cottage the drive stops

  // ---------------------------------------------------------------- colours
  function hex(h) { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  var C = {
    skyTop: hex('#6F92AE'), skyMid: hex('#A9BCC6'), skyLow: hex('#E7D2AE'), sun: hex('#FFE9BF'),
    haze: hex('#C9C3B2'),
    far: hex('#8D97A3'), mid: hex('#6F6A6C'), near: hex('#6A4B3A'),
    grassA: hex('#7A7746'), grassB: hex('#76733F'), bracken: hex('#8E5B34'), heather: hex('#5E4A50'),
    roadA: hex('#4B4D4F'), roadB: hex('#505254'), edge: hex('#8E8B6B'), strip: hex('#6C7A3C'),
    water: hex('#6F8590'), stone: hex('#8C8A84'), stoneD: hex('#6B6964'),
    white: hex('#ECECE6'), post: hex('#3B3330'), pine: hex('#2F3B2C'), pineL: hex('#3E4B36'), birch: hex('#C9A548'),
    red: hex('#B2241B'), slate: hex('#3C4244'), harl: hex('#E9E7DF'), harlS: hex('#C9C7BF'), lamp: hex('#F7C766'), door: hex('#8F261F'), gate: hex('#3F5B3A'),
    sheep: hex('#E4E1D8'), sheepD: hex('#2A2624')
  };
  var fogC = C.haze;
  function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function rgb(c, f, a) {
    var m = f ? mixc(c, fogC, f) : c;
    return a === undefined ? 'rgb(' + (m[0] | 0) + ',' + (m[1] | 0) + ',' + (m[2] | 0) + ')' : 'rgba(' + (m[0] | 0) + ',' + (m[1] | 0) + ',' + (m[2] | 0) + ',' + a + ')';
  }

  // ---------------------------------------------------------------- noise
  var seed = 11;
  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  function vnoise(arr, x) { var i = Math.floor(x), f = x - i; f = f * f * (3 - 2 * f); var n = arr.length; return arr[((i % n) + n) % n] * (1 - f) + arr[(((i + 1) % n) + n) % n] * f; }
  function table(n) { var a = []; for (var i = 0; i < n; i++) a.push(rnd()); return a; }
  var RIDGE = [table(64), table(64), table(64), table(64)];

  // ---------------------------------------------------------------- the road
  var segs = [];
  function lastY() { return segs.length ? segs[segs.length - 1].y2 : 0; }
  function ease(a, b, t) { return a + (b - a) * ((-Math.cos(t * Math.PI) / 2) + 0.5); }
  function add(n, curve, hill) {
    var y0 = lastY(), y1 = y0 + hill * SEG;
    for (var i = 0; i < n; i++) {
      var t0 = i / n, t1 = (i + 1) / n;
      // curves ease in and out over the stretch
      var c = curve * Math.sin(t0 * Math.PI);
      segs.push({ i: segs.length, curve: c, y1: ease(y0, y1, t0), y2: ease(y0, y1, t1), sprites: [], pp: 0, grid: false, bridge: false, end: false });
    }
  }
  add(40, 0, 0);
  add(60, 2.2, 2.5);
  add(50, 0, -1.5);
  add(70, -3.2, 3);
  add(40, 0, -2);
  add(50, 1.6, 2);
  add(30, -1.2, -3);    // down to the burn
  add(30, 0, 0);
  add(60, 3.4, 3);
  add(50, -1.4, -1);
  add(40, 0, 0);
  add(60, 0, 0);        // the gate and beyond, grass only
  var N = segs.length;

  function at(i) { return segs[Math.max(0, Math.min(N - 1, i))]; }
  function put(i, type, off, extra) { var s = at(i); var o = { type: type, off: off }; if (extra) for (var k in extra) o[k] = extra[k]; s.sprites.push(o); }

  var GRID = 226, BRIDGE = 338, GATE = 492, HOUSE = 505, ROADEND = 494;
  for (var i = ROADEND; i < N; i++) segs[i].end = true;

  // phone box at the turn-off, a fingerpost
  put(12, 'phone', -1.85);
  put(20, 'finger', 1.6);
  // passing places: the road bulges on one side, with a diamond sign
  [[64, -1], [128, 1], [190, -1], [262, 1], [318, -1], [400, 1], [452, -1]].forEach(function (pp) {
    for (var k = -4; k <= 4; k++) at(pp[0] + k).pp = pp[1] * Math.cos(k / 4 * Math.PI / 2);
    put(pp[0], 'diamond', pp[1] * 2.05);
  });
  // cattle grid
  at(GRID).grid = true; at(GRID + 1).grid = true;
  put(GRID, 'gridpost', -1.25); put(GRID, 'gridpost', 1.25);
  // sheep, some on the road
  [[240, -0.35], [246, 0.42], [252, -2.6], [258, 0.05], [266, 2.4], [272, -0.6], [284, 3.1], [296, -3.4]].forEach(function (s) { put(s[0], 'sheep', s[1], { face: rnd() > 0.5 ? 1 : -1 }); });
  // bridge parapets over the burn
  for (i = BRIDGE - 4; i <= BRIDGE + 4; i++) { segs[i].bridge = true; put(i, 'parapet', -1.22); put(i, 'parapet', 1.22); }
  // deer-fence posts
  for (i = 50; i < ROADEND - 6; i += 3) { if (Math.abs(i - BRIDGE) > 6 && Math.abs(i - GRID) > 2) { put(i, 'post', -1.55); put(i, 'post', 1.55); } }
  // trees: birch in the lower glen, pine near the burn and the house
  for (i = 30; i < N - 4; i++) {
    var dense = (Math.abs(i - BRIDGE) < 30 || Math.abs(i - HOUSE) < 40) ? 0.7 : (i < 120 ? 0.1 : 0.18);
    if (rnd() < 0.8) put(i, 'tuft', (rnd() > 0.5 ? 1 : -1) * (1.35 + rnd() * 5), { k: rnd() });
    if (rnd() < dense) {
      var side = rnd() > 0.5 ? 1 : -1;
      var off = side * (2.3 + rnd() * 7);
      var kind = (Math.abs(i - BRIDGE) < 30 || i > HOUSE - 45) ? (rnd() > 0.35 ? 'pine' : 'birch') : (rnd() > 0.6 ? 'pine' : 'birch');
      if (Math.abs(i - HOUSE) < 6 && Math.abs(off) < 6) continue;
      put(i, kind, off, { h: 0.75 + rnd() * 0.6 });
    }
  }
  put(ROADEND - 20, 'finger', -1.6, { label: true });
  put(GATE, 'gate', -1.45);
  put(HOUSE, 'house', 0);

  var END = at(HOUSE).i * SEG - STOP;

  // ---------------------------------------------------------------- sprites
  // Each draws with its base at (x, y), s = pixels per world unit, f = fog.
  var DRAWS = {
    tuft: function (c, x, y, s, f, o) {
      c.fillStyle = rgb(o.k > 0.55 ? C.bracken : (o.k > 0.25 ? C.heather : [104, 100, 58]), f, 0.85);
      c.beginPath(); c.ellipse(x, y - 60 * s, (300 + o.k * 500) * s, (90 + o.k * 70) * s, 0, Math.PI, Math.PI * 2); c.fill();
    },
    post: function (c, x, y, s, f) {
      c.fillStyle = rgb(C.post, f);
      c.fillRect(x - 14 * s, y - 520 * s, 28 * s, 520 * s);
    },
    diamond: function (c, x, y, s, f) {
      c.fillStyle = rgb(C.post, f); c.fillRect(x - 12 * s, y - 900 * s, 24 * s, 900 * s);
      var cy = y - 1020 * s, r = 230 * s;
      c.fillStyle = rgb(C.white, f);
      c.beginPath(); c.moveTo(x, cy - r); c.lineTo(x + r, cy); c.lineTo(x, cy + r); c.lineTo(x - r, cy); c.closePath(); c.fill();
      if (r > 18) {
        c.fillStyle = rgb(C.post, f); c.font = '700 ' + Math.round(r * 0.2) + 'px "Alegreya Sans", sans-serif'; c.textAlign = 'center';
        c.fillText('Passing', x, cy - r * 0.06); c.fillText('Place', x, cy + r * 0.2);
      }
    },
    phone: function (c, x, y, s, f) {
      var w = 520 * s, h = 1250 * s;
      c.fillStyle = rgb(C.red, f); c.fillRect(x - w / 2, y - h, w, h);
      c.fillStyle = rgb(mixc(C.red, [60, 10, 8], 0.45), f); c.fillRect(x + w * 0.18, y - h, w * 0.32, h);
      c.fillStyle = rgb(C.red, f);
      c.beginPath(); c.moveTo(x - w * 0.56, y - h); c.quadraticCurveTo(x, y - h - 160 * s, x + w * 0.56, y - h); c.fill();
      c.fillStyle = rgb([228, 214, 170], f);
      for (var r = 0; r < 3; r++) for (var q = 0; q < 2; q++) c.fillRect(x - w * 0.36 + q * w * 0.27, y - h * 0.82 + r * h * 0.16, w * 0.22, h * 0.12);
      c.fillStyle = rgb([240, 236, 226], f); c.fillRect(x - w * 0.4, y - h * 0.97, w * 0.8, h * 0.05);
    },
    finger: function (c, x, y, s, f, o) {
      c.fillStyle = rgb(C.white, f); c.fillRect(x - 16 * s, y - 900 * s, 32 * s, 900 * s);
      var dir = o.off < 0 ? 1 : -1;
      c.beginPath(); c.moveTo(x, y - 900 * s); c.lineTo(x + dir * 520 * s, y - 900 * s); c.lineTo(x + dir * 600 * s, y - 830 * s); c.lineTo(x + dir * 520 * s, y - 760 * s); c.lineTo(x, y - 760 * s); c.fill();
      if (o.label && s * 520 > 40) {
        c.fillStyle = rgb(C.post, f); c.font = '700 ' + Math.round(95 * s) + 'px "Alegreya Sans", sans-serif'; c.textAlign = dir > 0 ? 'left' : 'right';
        c.fillText('Ruighbeag ½', x + dir * 40 * s, y - 800 * s);
      }
    },
    gridpost: function (c, x, y, s, f) {
      c.fillStyle = rgb(C.white, f); c.fillRect(x - 60 * s, y - 700 * s, 120 * s, 700 * s);
      c.fillStyle = rgb(C.post, f); c.fillRect(x - 60 * s, y - 380 * s, 120 * s, 90 * s);
    },
    sheep: function (c, x, y, s, f, o) {
      var w = 420 * s, h = 230 * s, d = o.face;
      c.fillStyle = rgb(C.sheepD, f);
      c.fillRect(x - w * 0.3, y - h * 0.55, w * 0.07, h * 0.55); c.fillRect(x + w * 0.22, y - h * 0.55, w * 0.07, h * 0.55);
      c.fillStyle = rgb(C.sheep, f);
      c.beginPath(); c.ellipse(x, y - h * 0.95, w / 2, h / 2, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = rgb(C.sheepD, f);
      c.beginPath(); c.ellipse(x + d * w * 0.5, y - h * 1.12, w * 0.13, h * 0.24, d * 0.5, 0, Math.PI * 2); c.fill();
    },
    parapet: function (c, x, y, s, f) {
      c.fillStyle = rgb(C.stone, f); c.fillRect(x - 130 * s, y - 520 * s, 260 * s, 520 * s);
      c.fillStyle = rgb(C.stoneD, f); c.fillRect(x - 150 * s, y - 560 * s, 300 * s, 70 * s);
    },
    pine: function (c, x, y, s, f, o) {
      var h = 3800 * s * o.h, w = 1100 * s * o.h;
      c.fillStyle = rgb([70, 52, 40], f); c.fillRect(x - w * 0.05, y - h * 0.35, w * 0.1, h * 0.35);
      c.fillStyle = rgb(C.pine, f);
      c.beginPath(); c.moveTo(x, y - h);
      c.quadraticCurveTo(x + w * 0.62, y - h * 0.55, x + w * 0.5, y - h * 0.28);
      c.lineTo(x - w * 0.5, y - h * 0.28);
      c.quadraticCurveTo(x - w * 0.62, y - h * 0.55, x, y - h); c.fill();
      c.fillStyle = rgb(C.pineL, f);
      c.beginPath(); c.moveTo(x, y - h); c.quadraticCurveTo(x - w * 0.6, y - h * 0.55, x - w * 0.5, y - h * 0.28); c.lineTo(x - w * 0.1, y - h * 0.3); c.closePath(); c.fill();
    },
    birch: function (c, x, y, s, f, o) {
      var h = 3000 * s * o.h, w = 1300 * s * o.h;
      c.fillStyle = rgb([226, 222, 210], f); c.fillRect(x - w * 0.035, y - h * 0.6, w * 0.07, h * 0.6);
      c.fillStyle = rgb(C.birch, f);
      c.beginPath(); c.ellipse(x, y - h * 0.68, w * 0.42, h * 0.32, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = rgb(mixc(C.birch, [120, 80, 30], 0.35), f);
      c.beginPath(); c.ellipse(x + w * 0.12, y - h * 0.6, w * 0.26, h * 0.22, 0, 0, Math.PI * 2); c.fill();
    },
    gate: function (c, x, y, s, f) {
      c.fillStyle = rgb(C.gate, f);
      c.fillRect(x - 60 * s, y - 1000 * s, 120 * s, 1000 * s);
      // open gate leaf, swung back towards the verge
      c.strokeStyle = rgb(C.gate, f); c.lineWidth = Math.max(1, 50 * s);
      c.beginPath();
      for (var r = 0; r < 4; r++) { c.moveTo(x, y - (250 + r * 200) * s); c.lineTo(x - 1200 * s, y - (220 + r * 190) * s); }
      c.moveTo(x - 1200 * s, y - 180 * s); c.lineTo(x - 1200 * s, y - 900 * s);
      c.stroke();
    },
    house: function (c, x, y, s, f, o, t) {
      var W = 4200 * s, H = 1500 * s, R = 1300 * s;
      var L = x - W / 2;
      // garden wall
      c.fillStyle = rgb(C.stone, f); c.fillRect(x - W * 0.95, y - 420 * s, W * 1.9, 420 * s);
      c.fillStyle = rgb(C.stoneD, f); c.fillRect(x - W * 0.95, y - 470 * s, W * 1.9, 60 * s);
      // walls
      c.fillStyle = rgb(C.harl, f); c.fillRect(L, y - H - 300 * s, W, H);
      c.fillStyle = rgb(C.harlS, f); c.fillRect(L + W * 0.82, y - H - 300 * s, W * 0.18, H);
      // roof
      c.fillStyle = rgb(C.slate, f);
      c.beginPath(); c.moveTo(L - 90 * s, y - H - 300 * s); c.lineTo(L + W * 0.16, y - H - 300 * s - R); c.lineTo(L + W * 0.84, y - H - 300 * s - R); c.lineTo(L + W + 90 * s, y - H - 300 * s); c.closePath(); c.fill();
      // chimneys
      c.fillStyle = rgb(C.harlS, f);
      c.fillRect(L + W * 0.1, y - H - 300 * s - R - 380 * s, 320 * s, 520 * s);
      c.fillRect(L + W * 0.82, y - H - 300 * s - R - 380 * s, 320 * s, 520 * s);
      c.fillStyle = rgb([120, 70, 50], f);
      c.fillRect(L + W * 0.1 + 60 * s, y - H - 300 * s - R - 450 * s, 70 * s, 80 * s);
      c.fillRect(L + W * 0.1 + 190 * s, y - H - 300 * s - R - 450 * s, 70 * s, 80 * s);
      // smoke from the wood burner
      var sx = L + W * 0.1 + 160 * s, sy = y - H - 300 * s - R - 470 * s;
      for (var k = 0; k < 7; k++) {
        var ph = ((t / 2400) + k / 7) % 1;
        c.fillStyle = 'rgba(214,210,204,' + (0.38 * (1 - ph)).toFixed(3) + ')';
        c.beginPath(); c.arc(sx + ph * 900 * s + Math.sin(ph * 6 + k) * 60 * s, sy - ph * 1500 * s, (90 + ph * 330) * s, 0, Math.PI * 2); c.fill();
      }
      // windows, lit
      var wy = y - H - 300 * s + H * 0.28, wh = H * 0.42, ww = W * 0.12;
      [0.16, 0.34, 0.66].forEach(function (fx) {
        var wx = L + W * fx;
        c.fillStyle = 'rgba(247,199,102,0.25)'; c.fillRect(wx - 40 * s, wy - 40 * s, ww + 80 * s, wh + 80 * s);
        c.fillStyle = rgb(C.lamp, f * 0.4); c.fillRect(wx, wy, ww, wh);
        c.fillStyle = rgb(C.harl, f); c.fillRect(wx + ww * 0.47, wy, ww * 0.06, wh); c.fillRect(wx, wy + wh * 0.47, ww, wh * 0.06);
      });
      // door
      c.fillStyle = rgb(C.door, f); c.fillRect(L + W * 0.47, y - 300 * s - H * 0.74, W * 0.09, H * 0.74);
      c.fillStyle = rgb([220, 190, 120], f); c.fillRect(L + W * 0.47 + W * 0.065, y - 300 * s - H * 0.38, 40 * s, 40 * s);
      // the porch light
      c.fillStyle = 'rgba(255,214,140,0.35)'; c.beginPath(); c.arc(L + W * 0.515, y - 300 * s - H * 0.84, 160 * s, 0, Math.PI * 2); c.fill();
      c.fillStyle = rgb([255, 226, 160], 0); c.beginPath(); c.arc(L + W * 0.515, y - 300 * s - H * 0.84, 40 * s, 0, Math.PI * 2); c.fill();
      // step and gravel
      c.fillStyle = rgb([170, 160, 140], f); c.fillRect(x - W * 0.6, y - 300 * s, W * 1.2, 300 * s);
    }
  };

  // ---------------------------------------------------------------- renderer
  function Road(canvas, opts) {
    opts = opts || {};
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.p = opts.p || 0;
    this.onRead = opts.onRead || null;
    this.t0 = performance.now();
    this.resize();
  }
  Road.prototype.resize = function () {
    var r = this.c.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.W = Math.max(2, Math.round(r.width * dpr)); this.H = Math.max(2, Math.round(r.height * dpr));
    this.c.width = this.W; this.c.height = this.H; this.dpr = dpr;
    var port = this.H > this.W * 1.1;
    this.F = port ? this.H * 0.5 : Math.max(this.W * 0.55, this.H * 0.8);
    this.hz = this.H * (port ? 0.45 : 0.44);   // horizon line
  };
  Road.prototype.pos = function (p) { return Math.max(0, Math.min(1, p)) * END; };

  Road.prototype.draw = function (p, now) {
    if (p !== undefined) this.p = p;
    now = now || performance.now();
    var ctx = this.ctx, W = this.W, H = this.H, F = this.F, hz = this.hz;
    var position = this.pos(this.p);
    var baseI = Math.floor(position / SEG), base = at(baseI), pct = (position % SEG) / SEG;
    var camY = base.y1 + (base.y2 - base.y1) * pct + CAMH;

    // accumulated bend steers the backdrop
    var bend = 0;
    for (var b = 0; b < baseI; b++) bend += segs[b].curve;
    bend += base.curve * pct;
    var climb = (camY - CAMH) / 40;

    // sky
    var g = ctx.createLinearGradient(0, 0, 0, hz + H * 0.05);
    g.addColorStop(0, rgb(C.skyTop)); g.addColorStop(0.55, rgb(C.skyMid)); g.addColorStop(1, rgb(C.skyLow));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // low sun, behind the hills on the left, drifting as the road turns
    var sunX = W * 0.22 - bend * W * 0.0045, sunY = hz - H * 0.08;
    var sg = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, H * 0.6);
    sg.addColorStop(0, 'rgba(255,236,196,0.85)'); sg.addColorStop(0.18, 'rgba(255,224,170,0.35)'); sg.addColorStop(1, 'rgba(255,220,170,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
    // thin cloud streaks
    ctx.fillStyle = 'rgba(255,248,236,0.22)';
    for (var k = 0; k < 5; k++) {
      var cx = ((k * 0.27 + 0.1) * W - bend * W * 0.003 * (0.6 + k * 0.1)) % (W * 1.3);
      if (cx < -W * 0.2) cx += W * 1.3;
      ctx.beginPath(); ctx.ellipse(cx, H * (0.08 + k * 0.045), W * (0.16 + k * 0.03), H * 0.008 + k, 0, 0, Math.PI * 2); ctx.fill();
    }

    // hills: three ridgelines, further ones hazier and slower
    var layers = [
      { n: RIDGE[0], col: C.far, base: hz + H * 0.01, amp: H * 0.44, freq: 2.4, par: 0.0016, fog: 0.4 },
      { n: RIDGE[1], col: C.mid, base: hz + H * 0.02, amp: H * 0.3, freq: 3.8, par: 0.0034, fog: 0.2 },
      { n: RIDGE[2], col: C.near, base: hz + H * 0.03, amp: H * 0.19, freq: 6.0, par: 0.0062, fog: 0.06 }
    ];
    for (var L = 0; L < layers.length; L++) {
      var ly = layers[L], off = bend * ly.par, yo = climb * (L + 1) * 0.6 * this.dpr;
      ctx.fillStyle = rgb(ly.col, ly.fog);
      ctx.beginPath(); ctx.moveTo(0, H);
      for (var x = 0; x <= W + 8; x += 8) {
        var u = x / W * ly.freq + off;
        var h = vnoise(ly.n, u) * 0.65 + vnoise(ly.n, u * 2.3 + 17) * 0.25 + vnoise(ly.n, u * 5.1 + 40) * 0.1;
        // a glen: the hillsides rise towards both edges of the view
        var e = Math.abs(x / W - 0.5) * 2;
        h = h * (0.45 + 0.75 * Math.pow(e, 1.3)) + 0.12 * e;
        ctx.lineTo(x, ly.base + yo - h * ly.amp);
      }
      ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
      if (L === 2) {
        // bracken and heather patches on the near hill
        ctx.save(); ctx.clip();
        for (var q = 0; q < 14; q++) {
          var px = ((vnoise(RIDGE[3], q * 3.1) * 1.6 - 0.3 + off * 0.18) % 1.6) * W;
          ctx.fillStyle = rgb(q % 3 ? C.bracken : C.heather, 0.12, 0.55);
          ctx.beginPath(); ctx.ellipse(px, ly.base + yo - ly.amp * 0.25 * vnoise(RIDGE[3], q), W * 0.09, H * 0.035, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    }

    // ground and road, front to back with a running clip line
    var maxY = H, xAcc = 0, dx = -(base.curve * pct);
    var proj = [];
    for (var n = 0; n < DRAW; n++) {
      var si = baseI + n; if (si >= N) break;
      var s = segs[si];
      var z1 = si * SEG - position, z2 = z1 + SEG;
      if (z1 < 1) z1 = 1;
      var sc1 = F / z1, sc2 = F / z2;
      var X1 = W / 2 + sc1 * (-xAcc), X2 = W / 2 + sc2 * (-xAcc - dx);
      var Y1 = Math.round(hz - sc1 * (s.y1 - camY)), Y2 = Math.round(hz - sc2 * (s.y2 - camY));
      var w1 = sc1 * ROADW, w2 = sc2 * ROADW;
      xAcc += dx; dx += s.curve;
      var fog = 1 - Math.exp(-Math.pow(n / DRAW * FOGD, 2) * 0.5);
      proj.push({ s: s, X: X1, Y: Y1, sc: sc1, w: w1, fog: fog, clip: maxY });
      if (Y2 >= Y1 || Y2 >= maxY) continue;
      var stripe = Math.floor(si / 3) % 2;
      // ground
      ctx.fillStyle = rgb(s.bridge ? mixc(C.grassA, C.water, 0.0) : (stripe ? C.grassA : C.grassB), fog);
      ctx.fillRect(0, Y2, W, Math.min(Y1, maxY) - Y2);
      if (s.bridge) {
        // the burn, running under the road
        ctx.fillStyle = rgb(C.water, fog);
        ctx.fillRect(0, Y2, W, Math.max(1, (Math.min(Y1, maxY) - Y2) * 0.9));
      }
      if (!s.end) {
        var pp1 = s.pp, pp2 = at(si + 1).pp;
        // verge edge
        quad(ctx, X1, Y1, w1 * 1.18, X2, Y2, w2 * 1.18, rgb(C.edge, fog), pp1, pp2);
        // tarmac
        quad(ctx, X1, Y1, w1, X2, Y2, w2, rgb(stripe ? C.roadA : C.roadB, fog), pp1, pp2);
        // grass down the middle of the single track
        quad(ctx, X1, Y1, w1 * 0.07, X2, Y2, w2 * 0.07, rgb(C.strip, fog, 0.8), 0, 0);
        if (s.grid) {
          ctx.fillStyle = rgb([28, 28, 30], fog);
          var bars = 7;
          for (var gb = 0; gb < bars; gb++) {
            var tt = gb / bars, ty = Y1 + (Y2 - Y1) * tt, tw = w1 + (w2 - w1) * tt, tx = X1 + (X2 - X1) * tt;
            ctx.fillRect(tx - tw, ty - Math.max(1, (Y1 - Y2) / bars * 0.5), tw * 2, Math.max(1, (Y1 - Y2) / bars * 0.5));
          }
        }
      }
      maxY = Y2;
    }

    // sprites, back to front, each clipped by the ground in front of it
    var t = now - this.t0;
    for (n = proj.length - 1; n >= 0; n--) {
      var P = proj[n];
      for (var sp = 0; sp < P.s.sprites.length; sp++) {
        var o = P.s.sprites[sp];
        var sx = P.X + P.sc * o.off * ROADW, sy = P.Y;
        if (P.sc * 6000 < 0.6) continue;
        if (sx < -P.sc * 8000 || sx > W + P.sc * 8000) continue;
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, W, P.clip); ctx.clip();
        DRAWS[o.type](ctx, sx, sy, P.sc, P.fog, o, t);
        ctx.restore();
      }
    }

    // a touch of warm grade and a soft vignette
    var vg = ctx.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.4, W / 2, H * 0.55, Math.hypot(W, H) * 0.65);
    vg.addColorStop(0, 'rgba(40,24,10,0)'); vg.addColorStop(1, 'rgba(40,24,10,0.32)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

    if (this.onRead) this.onRead({ p: this.p, miles: 2.4 * (1 - this.p), seg: baseI });
  };

  function quad(ctx, x1, y1, w1, x2, y2, w2, col, pp1, pp2) {
    // pp: a passing-place bulge on one side, as a fraction of the half-width
    var l1 = x1 - w1 * (1 + Math.max(0, -pp1) * 0.9), r1 = x1 + w1 * (1 + Math.max(0, pp1) * 0.9);
    var l2 = x2 - w2 * (1 + Math.max(0, -pp2) * 0.9), r2 = x2 + w2 * (1 + Math.max(0, pp2) * 0.9);
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(l1, y1 + 1); ctx.lineTo(l2, y2); ctx.lineTo(r2, y2); ctx.lineTo(r1, y1 + 1); ctx.closePath(); ctx.fill();
  }

  Road.landmarks = { grid: GRID * SEG / END, bridge: BRIDGE * SEG / END, end: END };
  window.TwsRoad = Road;
})();
