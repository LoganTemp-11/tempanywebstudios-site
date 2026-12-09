/* ============================================================================
   Tullyhaugh demo: the thermal camera
   ----------------------------------------------------------------------------
   A living-room wall seen through a thermal camera, drawn from a temperature
   grid rather than a picture. Scroll moves one value, p, from 0 to 1:
     0.00 to 0.30  the radiator is hot along the top and cold along the bottom
                   (sludge), the room sits at 15.8 C
     0.30 to 0.62  the power flush: clean heat runs across the radiator from
                   the flow end to the return end
     0.62 to 1.00  the radiator is hot to the bottom corners, warm air rises up
                   the wall and the room climbs to 20.8 C
   The grid is blurred, mapped through an "iron" palette and scaled up, then
   the room's edges are drawn over it in thin white lines, the way a real
   thermal camera blends its visible-light outline into the picture.
   ========================================================================== */
(function () {
  'use strict';

  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; };
  var sm = function (a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  var mix = function (a, b, t) { return a + (b - a) * t; };

  // Iron palette, cold to hot.
  var STOPS = [
    [0.00, 4, 2, 18], [0.16, 34, 8, 96], [0.32, 96, 12, 128], [0.47, 170, 26, 108],
    [0.60, 222, 62, 50], [0.73, 246, 122, 18], [0.85, 252, 186, 40], [0.95, 255, 236, 132], [1.00, 255, 252, 226]
  ];
  var LUT = new Uint8ClampedArray(256 * 3);
  (function () {
    for (var i = 0; i < 256; i++) {
      var v = i / 255, k = 0;
      while (k < STOPS.length - 2 && v > STOPS[k + 1][0]) k++;
      var a = STOPS[k], b = STOPS[k + 1], t = (v - a[0]) / (b[0] - a[0]);
      LUT[i * 3] = mix(a[1], b[1], t); LUT[i * 3 + 1] = mix(a[2], b[2], t); LUT[i * 3 + 2] = mix(a[3], b[3], t);
    }
  })();
  var TMIN = 6, TMAX = 66;
  function vOf(T) { var v = (T - TMIN) / (TMAX - TMIN); v = v < 0 ? 0 : v > 1 ? 1 : v; return Math.pow(v, 0.8); }

  // Room layouts in fractions of the frame. Round things (the cat) are sized in
  // fractions of the frame HEIGHT so they stay round at any aspect ratio.
  var LAND = {
    floor: 0.885, skirt: 0.855,
    win: [0.40, 0.05, 0.70, 0.45], transom: 0.19,
    rad: [0.37, 0.545, 0.73, 0.79], cols: 26,
    pipeL: 0.388, pipeR: 0.712, pipeW: 0.0075,
    sofa: [0.755, 0.555, 1.04, 0.90], seat: 0.705, arm: 0.80,
    cat: { x: 0.86, y: 0.668, rx: 0.085, ry: 0.044, hx: 0.074, hy: -0.026, hr: 0.034 },
    socket: [0.29, 0.79, 0.322, 0.825],
    switchp: [0.30, 0.42, 0.318, 0.465],
    spot: [0.55, 0.755]
  };
  var PORT = {
    floor: 0.665, skirt: 0.645,
    win: [0.15, 0.115, 0.85, 0.30], transom: 0.17,
    rad: [0.07, 0.375, 0.93, 0.525], cols: 18,
    pipeL: 0.10, pipeR: 0.90, pipeW: 0.016,
    sofa: [2, 2, 3, 3], seat: 2.5, arm: 2.5,
    cat: { x: 0.55, y: 0.632, rx: 0.075, ry: 0.03, hx: 0.064, hy: -0.016, hr: 0.026 },
    socket: [0.13, 0.565, 0.21, 0.59],
    switchp: [0.05, 0.33, 0.09, 0.36],
    spot: [0.5, 0.50]
  };

  function Thermal(canvas, opts) {
    opts = opts || {};
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.off = document.createElement('canvas');
    this.octx = this.off.getContext('2d');
    this.live = !!opts.live && !reduce;
    this.p = opts.p || 0;
    this.onRead = opts.onRead || null;
    this.resize();
  }

  Thermal.prototype.resize = function () {
    var r = this.c.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W = Math.max(2, Math.round(r.width * dpr)), H = Math.max(2, Math.round(r.height * dpr));
    if (W === this.W && H === this.H) return;
    this.W = W; this.H = H; this.dpr = dpr;
    this.c.width = W; this.c.height = H;
    var port = H > W * 1.1;
    this.L = port ? PORT : LAND;
    var LONG = 220;
    if (port) { this.gh = LONG; this.gw = Math.max(40, Math.round(LONG * W / H)); }
    else { this.gw = LONG; this.gh = Math.max(40, Math.round(LONG * H / W)); }
    this.off.width = this.gw; this.off.height = this.gh;
    this.img = this.octx.createImageData(this.gw, this.gh);
    this.build();
  };

  // Static masks, built once per size.
  Thermal.prototype.build = function () {
    var gw = this.gw, gh = this.gh, n = gw * gh, L = this.L;
    var A = this.A = {
      wall: new Float32Array(n), glass: new Float32Array(n), frame: new Float32Array(n),
      rad: new Float32Array(n), rx: new Float32Array(n), ry: new Float32Array(n), fin: new Float32Array(n),
      pipeL: new Float32Array(n), pipeR: new Float32Array(n), plume: new Float32Array(n),
      sofa: new Float32Array(n), cat: new Float32Array(n), floor: new Float32Array(n), misc: new Float32Array(n)
    };
    this.T = new Float32Array(n); this.B = new Float32Array(n);
    var seed = 7;
    var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    var asp = gw / gh;
    var c = L.cat;
    for (var j = 0; j < gh; j++) {
      var y = (j + 0.5) / gh;
      for (var i = 0; i < gw; i++) {
        var x = (i + 0.5) / gw, k = j * gw + i;
        // wall: warmer near the ceiling, colder into the corners and round the window
        var ccx = Math.min(x, 1 - x), ccy = Math.min(y, 1 - y);
        var wcx = (L.win[0] + L.win[2]) / 2, wcy = (L.win[1] + L.win[3]) / 2;
        var wd = Math.hypot((x - wcx) * asp, y - wcy);
        A.wall[k] = (0.5 - y) * 1.9 - Math.exp(-ccx * 9) * 1.2 - Math.exp(-ccy * 12) * 0.8 - Math.exp(-wd * 4) * 1.1 + (rnd() - 0.5) * 0.35;
        // window
        var w = L.win, ft = 0.014;
        if (x > w[0] && x < w[2] && y > w[1] && y < w[3]) {
          var inner = x > w[0] + ft / asp && x < w[2] - ft / asp && y > w[1] + ft && y < w[3] - ft;
          var bar = Math.abs(x - (w[0] + w[2]) / 2) < ft * 0.6 / asp || Math.abs(y - L.transom) < ft * 0.6;
          if (inner && !bar) A.glass[k] = 1; else A.frame[k] = 1;
          A.glass[k] *= 1; A.wall[k] = 0;
        }
        // radiator
        var R = L.rad;
        if (x > R[0] && x < R[2] && y > R[1] && y < R[3]) {
          A.rad[k] = 1;
          A.rx[k] = (x - R[0]) / (R[2] - R[0]);
          A.ry[k] = (y - R[1]) / (R[3] - R[1]);
          A.fin[k] = 0.9 + 0.1 * Math.cos(A.rx[k] * L.cols * Math.PI * 2);
        }
        // pipes, floor to radiator
        if (y >= R[3] && y < L.floor + 0.02) {
          if (Math.abs(x - L.pipeL) < L.pipeW) A.pipeL[k] = 1;
          if (Math.abs(x - L.pipeR) < L.pipeW) A.pipeR[k] = 1;
        }
        // warm air rising off the radiator, up the wall and under the sill
        if (y < R[1] + 0.02) {
          var cx = (R[0] + R[2]) / 2, hw = (R[2] - R[0]) * 0.55;
          var dx = (x - cx) / hw, dy = (R[1] - y);
          A.plume[k] = Math.exp(-dx * dx * 1.6) * Math.exp(-dy * 3.2) * (A.glass[k] ? 0.25 : 1);
        }
        // sofa and the cat on it
        var S = L.sofa;
        if (x > S[0] && x < S[2] && y > S[1] && y < S[3]) A.sofa[k] = (x < L.arm && y > S[1] + 0.06) ? 0.6 : (y > L.seat ? 1 : 0.8);
        var ex = (x - c.x) * asp / c.rx, ey = (y - c.y) / c.ry;
        var d = ex * ex + ey * ey;
        if (d < 1) A.cat[k] = 1 - d * 0.25;
        var hx = (x - (c.x + c.hx / asp)) * asp, hy = y - (c.y + c.hy);
        if (hx * hx + hy * hy < c.hr * c.hr) A.cat[k] = 1.08;
        // floor, skirting, socket, switch
        if (y > L.floor) A.floor[k] = 1;
        else if (y > L.skirt) A.misc[k] = -0.7;
        var so = L.socket, sw = L.switchp;
        if (x > so[0] && x < so[2] && y > so[1] && y < so[3]) A.misc[k] = 0.6;
        if (x > sw[0] && x < sw[2] && y > sw[1] && y < sw[3]) A.misc[k] = -0.3;
      }
    }
    // spot meter cell
    this.spot = [Math.round(L.spot[0] * gw), Math.round(L.spot[1] * gh)];
    // sensor noise frames
    this.noise = [];
    for (var f = 0; f < 6; f++) {
      var nz = new Float32Array(n);
      for (var q = 0; q < n; q++) nz[q] = (rnd() - 0.5) * 0.22;
      this.noise.push(nz);
    }
    this.nf = 0;
  };

  Thermal.prototype.state = function (p) {
    return {
      room: mix(15.8, 20.8, sm(0.5, 0.95, p)),
      flush: sm(0.30, 0.62, p),
      flowT: mix(61, 64, sm(0.3, 0.6, p)),
      pulse: p > 0.3 && p < 0.64 ? 1 : 0,
      p: p
    };
  };

  Thermal.prototype.compose = function (p) {
    var A = this.A, T = this.T, n = T.length, s = this.state(p);
    var room = s.room, front = s.flush * 1.25, flowT = s.flowT;
    var radSum = 0, radN = 0;
    var nz = this.live ? this.noise[this.nf = (this.nf + 1) % this.noise.length] : null;
    for (var k = 0; k < n; k++) {
      var t = room + A.wall[k];
      if (A.rad[k]) {
        var rx = A.rx[k], ry = A.ry[k];
        // sludge: hot band along the top and the flow end, cold bottom middle
        var top = Math.exp(-ry * 2.6);
        var ends = Math.exp(-rx * 9) * 0.95 + Math.exp(-(1 - rx) * 12) * 0.45;
        var sludge = Math.max(top, ends * (1 - ry * 0.35));
        sludge = sludge * 0.92 + 0.04;
        var clean = 0.97 - 0.1 * ry;
        var w = sm(front - 0.22, front, rx);
        var f = mix(clean, sludge, w);
        if (s.pulse) f += 0.05 * Math.sin((rx * 9 - p * 120)) * (1 - w) * (1 - Math.abs(rx - front));
        t = room + (flowT - room) * f * A.fin[k];
        radSum += f; radN++;
      } else if (A.glass[k]) {
        t = 6.4 + (room - 15) * 0.12 + A.wall[k] * 0.2;
      } else if (A.frame[k]) {
        t = 10.5 + (room - 15) * 0.35;
      } else if (A.cat[k]) {
        t = 33 + A.cat[k] * 4.5;
      } else if (A.sofa[k]) {
        t = room - 1.2 + A.sofa[k] * 0.8;
      } else if (A.pipeL[k]) {
        t = flowT - 1.5;
      } else if (A.pipeR[k]) {
        t = mix(29, 50, s.flush);
      } else if (A.floor[k]) {
        t = room - 2.4;
      } else {
        t += A.misc[k];
      }
      T[k] = t;
    }
    var heat = radN ? radSum / radN : 0;
    var plumeT = (heat - 0.35) * 14 + 1.5;
    for (k = 0; k < n; k++) {
      if (A.plume[k] && !A.rad[k]) T[k] += A.plume[k] * plumeT;
      if (nz) T[k] += nz[k];
    }
    this.blur();
    return s;
  };

  // Two passes of a separable 3-tap box blur: soft edges, like a real sensor.
  Thermal.prototype.blur = function () {
    var gw = this.gw, gh = this.gh, T = this.T, B = this.B, i, j, k;
    for (var pass = 0; pass < 2; pass++) {
      for (j = 0; j < gh; j++) {
        var row = j * gw;
        B[row] = (T[row] * 2 + T[row + 1]) / 3;
        for (i = 1; i < gw - 1; i++) B[row + i] = (T[row + i - 1] + T[row + i] + T[row + i + 1]) / 3;
        B[row + gw - 1] = (T[row + gw - 2] + T[row + gw - 1] * 2) / 3;
      }
      for (i = 0; i < gw; i++) {
        T[i] = (B[i] * 2 + B[gw + i]) / 3;
        for (j = 1; j < gh - 1; j++) { k = j * gw + i; T[k] = (B[k - gw] + B[k] + B[k + gw]) / 3; }
        k = (gh - 1) * gw + i; T[k] = (B[k - gw] + B[k] * 2) / 3;
      }
    }
  };

  Thermal.prototype.draw = function (p) {
    if (p !== undefined) this.p = p;
    var s = this.compose(this.p);
    var T = this.T, d = this.img.data, n = T.length, mn = 99, mx = -99;
    for (var k = 0, o = 0; k < n; k++, o += 4) {
      var t = T[k];
      if (t < mn) mn = t; if (t > mx) mx = t;
      var li = (vOf(t) * 255) | 0;
      d[o] = LUT[li * 3]; d[o + 1] = LUT[li * 3 + 1]; d[o + 2] = LUT[li * 3 + 2]; d[o + 3] = 255;
    }
    this.octx.putImageData(this.img, 0, 0);
    var ctx = this.ctx;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.off, 0, 0, this.W, this.H);
    // lens falloff
    if (!this.vg || this.vg.w !== this.W || this.vg.h !== this.H) {
      var g = ctx.createRadialGradient(this.W / 2, this.H / 2, Math.min(this.W, this.H) * 0.35, this.W / 2, this.H / 2, Math.hypot(this.W, this.H) * 0.62);
      g.addColorStop(0, 'rgba(4,2,18,0)'); g.addColorStop(1, 'rgba(4,2,18,0.55)');
      this.vg = { w: this.W, h: this.H, g: g };
    }
    ctx.fillStyle = this.vg.g; ctx.fillRect(0, 0, this.W, this.H);
    this.edges();
    if (this.onRead) {
      var sp = this.spot, spotT = T[sp[1] * this.gw + sp[0]];
      this.onRead({ spot: spotT, min: mn, max: mx, room: s.room, p: this.p, sx: sp[0] / this.gw, sy: sp[1] / this.gh });
    }
  };

  // The visible-light outline blended over the heat picture.
  Thermal.prototype.edges = function () {
    var ctx = this.ctx, W = this.W, H = this.H, L = this.L, dpr = this.dpr;
    var X = function (v) { return v * W; }, Y = function (v) { return v * H; };
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.26)';
    ctx.lineWidth = 1.1 * dpr;
    ctx.lineJoin = 'round';
    var w = L.win;
    ctx.strokeRect(X(w[0]), Y(w[1]), X(w[2] - w[0]), Y(w[3] - w[1]));
    ctx.beginPath();
    ctx.moveTo(X((w[0] + w[2]) / 2), Y(w[1])); ctx.lineTo(X((w[0] + w[2]) / 2), Y(w[3]));
    ctx.moveTo(X(w[0]), Y(L.transom)); ctx.lineTo(X(w[2]), Y(L.transom));
    // sill
    ctx.moveTo(X(w[0] - 0.015), Y(w[3] + 0.012)); ctx.lineTo(X(w[2] + 0.015), Y(w[3] + 0.012));
    ctx.stroke();
    // radiator and its columns
    var R = L.rad;
    ctx.strokeRect(X(R[0]), Y(R[1]), X(R[2] - R[0]), Y(R[3] - R[1]));
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    for (var cI = 1; cI < L.cols; cI++) {
      var cx = X(R[0] + (R[2] - R[0]) * cI / L.cols);
      ctx.moveTo(cx, Y(R[1] + 0.012)); ctx.lineTo(cx, Y(R[3] - 0.012));
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    // valves
    ctx.beginPath();
    ctx.arc(X(L.pipeL), Y(R[3] + 0.03), 5 * dpr, 0, Math.PI * 2);
    ctx.moveTo(X(L.pipeR) + 4 * dpr, Y(R[3] + 0.03)); ctx.arc(X(L.pipeR), Y(R[3] + 0.03), 4 * dpr, 0, Math.PI * 2);
    ctx.stroke();
    // skirting and floor
    ctx.beginPath();
    ctx.moveTo(0, Y(L.skirt)); ctx.lineTo(W, Y(L.skirt));
    ctx.moveTo(0, Y(L.floor)); ctx.lineTo(W, Y(L.floor));
    ctx.stroke();
    // socket, switch
    var so = L.socket, sw = L.switchp;
    ctx.strokeRect(X(so[0]), Y(so[1]), X(so[2] - so[0]), Y(so[3] - so[1]));
    ctx.strokeRect(X(sw[0]), Y(sw[1]), X(sw[2] - sw[0]), Y(sw[3] - sw[1]));
    // sofa
    var S = L.sofa, r = 10 * dpr;
    ctx.beginPath();
    ctx.moveTo(X(S[0]) + r, Y(S[1]));
    ctx.lineTo(X(S[2]), Y(S[1]));
    ctx.moveTo(X(S[0]), Y(S[3]));
    ctx.lineTo(X(S[0]), Y(S[1]) + r);
    ctx.quadraticCurveTo(X(S[0]), Y(S[1]), X(S[0]) + r, Y(S[1]));
    ctx.moveTo(X(L.arm), Y(S[1] + 0.06)); ctx.lineTo(X(L.arm), Y(S[3]));
    ctx.moveTo(X(S[0]), Y(S[1] + 0.06)); ctx.lineTo(X(L.arm), Y(S[1] + 0.06));
    ctx.moveTo(X(L.arm), Y(L.seat)); ctx.lineTo(X(S[2]), Y(L.seat));
    ctx.stroke();
    // the cat
    var c = L.cat, asp = W / H;
    var bx = X(c.x), by = Y(c.y), brx = c.rx * H, bry = c.ry * H;
    ctx.beginPath();
    ctx.ellipse(bx, by, brx, bry, 0, Math.PI * 0.95, Math.PI * 2.05);
    var hx = bx + c.hx * H, hy = by + c.hy * H, hr = c.hr * H;
    ctx.moveTo(hx + hr, hy); ctx.arc(hx, hy, hr, 0, Math.PI * 2);
    // ears
    ctx.moveTo(hx - hr * 0.75, hy - hr * 0.6); ctx.lineTo(hx - hr * 0.55, hy - hr * 1.45); ctx.lineTo(hx - hr * 0.1, hy - hr * 0.95);
    ctx.moveTo(hx + hr * 0.2, hy - hr * 0.95); ctx.lineTo(hx + hr * 0.65, hy - hr * 1.4); ctx.lineTo(hx + hr * 0.85, hy - hr * 0.5);
    // tail curling round the front
    ctx.moveTo(bx - brx * 0.98, by + bry * 0.1);
    ctx.quadraticCurveTo(bx - brx * 1.25, by + bry * 1.1, bx - brx * 0.2, by + bry * 1.05);
    ctx.stroke();
    ctx.restore();
  };

  window.TwsThermal = Thermal;
})();
