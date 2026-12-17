/* ROBINSPECT — scripts du site, sans dépendance. */
(function () {
  "use strict";
  var d = document, root = d.documentElement;
  root.classList.add("js");

  /* --- Animations on/off : préférence système, puis choix mémorisé (bouton du pied de page) --- */
  var mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  var stored = null; try { stored = localStorage.getItem("rx-anim"); } catch (e) {}
  var animOn = stored === null ? !mq.matches : stored === "on";
  if (/[?&]motion=off/.test(location.search)) animOn = false;
  function applyAnim() {
    root.classList.toggle("reduce", !animOn);
    d.querySelectorAll(".anim-switch").forEach(function (b) { b.setAttribute("aria-checked", String(animOn)); var st = b.querySelector(".st"); st.textContent = animOn ? (st.getAttribute("data-on") || "On") : (st.getAttribute("data-off") || "Off"); });
    d.querySelectorAll("video[data-auto]").forEach(function (v) { if (animOn && inView(v)) startVid(v); else v.pause(); });
  }
  d.addEventListener("click", function (e) {
    var b = e.target.closest(".anim-switch"); if (!b) return;
    animOn = !animOn; try { localStorage.setItem("rx-anim", animOn ? "on" : "off"); } catch (er) {}
    applyAnim();
  });

  /* --- Découpe des titres en lignes (masque + montée), comme un SplitText --- */
  function splitLines(el) {
    var txt = el.textContent.trim().replace(/\s+/g, " ");
    var words = txt.split(" ");
    el.textContent = "";
    var spans = words.map(function (w, i) { var s = d.createElement("span"); s.textContent = w + (i < words.length - 1 ? " " : ""); s.style.display = "inline"; el.appendChild(s); return s; });
    var lines = [], top = null, cur = null;
    spans.forEach(function (s) { var t = s.offsetTop; if (t !== top) { cur = []; lines.push(cur); top = t; } cur.push(s.textContent); });
    el.textContent = "";
    lines.forEach(function (l, i) {
      var ln = d.createElement("span"); ln.className = "ln";
      var inner = d.createElement("span"); inner.style.setProperty("--i", i); inner.textContent = l.join("");
      ln.appendChild(inner); el.appendChild(ln);
    });
    el.setAttribute("aria-label", txt);
  }
  d.querySelectorAll("[data-lines]").forEach(splitLines);

  /* --- Texte « brouillé » qui se décode (libellés mono) --- */
  var CH = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/·+";
  function scramble(el, dur) {
    var final = el.getAttribute("data-final") || el.textContent; el.setAttribute("data-final", final);
    if (!animOn) { el.textContent = final; return; }
    var t0 = performance.now(); dur = dur || 600;
    (function tick(t) {
      var p = Math.min(1, (t - t0) / dur), n = Math.floor(final.length * p), out = "";
      for (var i = 0; i < final.length; i++) out += i < n || final[i] === " " ? final[i] : CH[(Math.random() * CH.length) | 0];
      el.textContent = out; if (p < 1) requestAnimationFrame(tick);
    })(t0);
  }

  /* --- Apparitions au défilement --- */
  var io = new IntersectionObserver(function (ents) {
    ents.forEach(function (e) {
      if (!e.isIntersecting) return;
      var el = e.target; el.classList.add("in");
      if (el.hasAttribute("data-scramble")) scramble(el, +el.getAttribute("data-scramble") || 600);
      io.unobserve(el);
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
  d.querySelectorAll("[data-lines],[data-fade],[data-media],.rule,[data-scramble]").forEach(function (el) { io.observe(el); });

  /* --- Vidéos : lecture seulement à l'écran, jamais si animations coupées --- */
  var small = window.matchMedia("(max-width:767px)");
  var lite = false; try { lite = window.matchMedia("(prefers-reduced-data: reduce)").matches || !!(navigator.connection && navigator.connection.saveData); } catch (e) {}
  var seen = new WeakSet();
  function inView(v) { return seen.has(v); }
  function startVid(v) {
    if (lite) return; /* économie de données : l'affiche seule */
    if (!v.querySelector("source")) { /* la source n'est ajoutée qu'à l'écran : version mobile sous 768 px */
      var src = (small.matches && v.getAttribute("data-mobile")) || v.getAttribute("data-src"); if (!src) return;
      var so = d.createElement("source"); so.src = src; so.type = "video/mp4"; v.appendChild(so); v.load();
    }
    v.play().catch(function () {});
  }
  var vio = new IntersectionObserver(function (ents) {
    ents.forEach(function (e) { var v = e.target; if (e.isIntersecting) seen.add(v); else seen.delete(v); if (e.isIntersecting && animOn) startVid(v); else v.pause(); });
  }, { threshold: 0.05 });
  d.querySelectorAll("video[data-auto]").forEach(function (v) { v.muted = true; v.playsInline = true; vio.observe(v); });

  /* --- En-tête : voile givré après le haut de page, couleur selon le fond --- */
  var hdr = d.querySelector(".hdr");
  function onScroll() {
    if (!hdr) return;
    hdr.classList.toggle("solid", scrollY > 40);
    var paperTop = d.querySelector("[data-paper-top]");
    if (paperTop) hdr.classList.toggle("on-paper", paperTop.getBoundingClientRect().bottom > 60);
    subnavUpdate();
  }
  addEventListener("scroll", onScroll, { passive: true });

  /* --- Méga-menu (survol + clavier) --- */
  var veil = d.querySelector(".veil"), closeT;
  function openMenu(key) {
    clearTimeout(closeT);
    hdr.classList.add("open"); veil && veil.classList.add("on");
    d.querySelectorAll(".nav [data-menu]").forEach(function (b) { b.setAttribute("aria-expanded", String(b.getAttribute("data-menu") === key)); });
    d.querySelectorAll(".mega-p").forEach(function (p) { p.classList.toggle("on", p.getAttribute("data-p") === key); });
  }
  function closeMenu() {
    closeT = setTimeout(function () {
      hdr.classList.remove("open"); veil && veil.classList.remove("on");
      d.querySelectorAll(".nav [data-menu]").forEach(function (b) { b.setAttribute("aria-expanded", "false"); });
    }, 120);
  }
  d.querySelectorAll(".nav [data-menu]").forEach(function (b) {
    b.addEventListener("mouseenter", function () { openMenu(b.getAttribute("data-menu")); });
    b.addEventListener("click", function () { b.getAttribute("aria-expanded") === "true" ? closeMenu() : openMenu(b.getAttribute("data-menu")); });
  });
  d.querySelectorAll(".nav > a").forEach(function (a) { a.addEventListener("mouseenter", closeMenu); });
  if (hdr) { hdr.addEventListener("mouseleave", closeMenu); var mg = hdr.querySelector(".mega"); mg && mg.addEventListener("mouseenter", function () { clearTimeout(closeT); }); }
  d.addEventListener("keydown", function (e) { if (e.key === "Escape") { closeMenu(); toggleM(false); } });
  window.rxOpenMenu = openMenu; /* pour les captures */

  /* --- Menu mobile plein écran --- */
  var mnav = d.querySelector(".mnav"), burger = d.querySelector(".burger");
  function toggleM(on) {
    if (!mnav) return; on = on === undefined ? !mnav.classList.contains("on") : on;
    mnav.classList.toggle("on", on); hdr.classList.toggle("mopen", on); burger && burger.setAttribute("aria-expanded", String(on));
    d.body.style.overflow = on ? "hidden" : "";
  }
  burger && burger.addEventListener("click", function () { toggleM(); });
  window.rxToggleM = toggleM;
  d.querySelectorAll(".mnav .grp a").forEach(function (a, i) { a.style.setProperty("--i", i); });

  /* --- Sous-navigation collante (page domaine) --- */
  var subnav = d.querySelector(".subnav"), secs = [];
  if (subnav) secs = Array.prototype.filter.call(subnav.querySelectorAll("a"), function (a) { return /^#[\w-]+$/.test(a.getAttribute("href") || ""); }).map(function (a) { return [a, d.getElementById(a.getAttribute("href").slice(1))]; }).filter(function (s) { return s[1]; });
  if (subnav && !secs.length) { subnav.classList.add("on"); subnav = null; } /* sous-nav de pages (simUT) : toujours visible, sans suivi */
  function subnavUpdate() {
    if (!subnav) return;
    var first = secs[0][1], last = d.querySelector("[data-subnav-end]");
    var on = first.getBoundingClientRect().top < innerHeight * .6 && (!last || last.getBoundingClientRect().top > innerHeight * .7);
    subnav.classList.toggle("on", on);
    var cur = null; secs.forEach(function (s) { if (s[1].getBoundingClientRect().top < innerHeight * .45) cur = s[0]; });
    secs.forEach(function (s) { s[0].classList.toggle("on", s[0] === cur); });
  }

  /* --- Onglets (page produit) --- */
  d.querySelectorAll("[role=tablist]").forEach(function (tl) {
    var tabs = tl.querySelectorAll("[role=tab]");
    tabs.forEach(function (t) {
      t.addEventListener("click", function () {
        tabs.forEach(function (x) { x.setAttribute("aria-selected", String(x === t)); d.getElementById(x.getAttribute("aria-controls")).classList.toggle("on", x === t); });
      });
    });
  });

  /* --- Illustration « nuage de points + trajectoire » (canvas, pas une mesure) ---
     Formes : nozzle (piquage sur tôle), plate (tôle cintrée), seam (cordon bout à bout), panel (panneau cintré raidi),
     tee (piquage sur tube, trajectoire en selle), box (caisson soudé, cordon d'angle). data-cloud="scan" = le nuage apparaît. */
  function rnd(a, b) { return a + Math.random() * (b - a); }
  var SHAPES = {
    nozzle: function (P, Q) {
      var i, a, h, x, z, t;
      for (i = 0; i < 2600; i++) { a = rnd(0, 6.283); h = rnd(0, 1); P.push([Math.cos(a) * .55, h * 1.1 - .2, Math.sin(a) * .55]); }
      for (i = 0; i < 2800; i++) { x = rnd(-1.4, 1.4); z = rnd(-1, 1); if (x * x + z * z < .3) continue; P.push([x, -.2, z]); }
      for (i = 0; i <= 200; i++) { t = i / 200 * 6.283; Q.push([Math.cos(t) * .62, -.18 + .02 * Math.sin(6 * t), Math.sin(t) * .62]); }
    },
    plate: function (P, Q) {
      var i, u, v;
      for (i = 0; i < 5200; i++) { u = rnd(-1.4, 1.4); v = rnd(-.8, .8); P.push([u, -.25 + .35 * Math.cos(u * 1.1), v]); }
      for (i = 0; i <= 200; i++) { u = -1.3 + 2.6 * i / 200; Q.push([u, -.22 + .35 * Math.cos(u * 1.1), .02 * Math.sin(u * 9)]); }
    },
    seam: function (P, Q) {
      var i, x, z, y, w;
      for (i = 0; i < 4600; i++) { x = rnd(-1.6, 1.6); z = rnd(-1, 1); if (Math.abs(z) < .09) continue; y = Math.abs(z) < .16 ? -(.16 - Math.abs(z)) * .35 : 0; P.push([x, y, z]); }
      for (i = 0; i < 1500; i++) { x = rnd(-1.6, 1.6); z = rnd(-.1, .1); w = Math.sqrt(Math.max(0, 1 - (z / .1) * (z / .1))); y = .09 * w + .008 * Math.sin(x * 60); P.push([x, y, z]); }
      for (i = 0; i <= 220; i++) { x = -1.45 + 2.9 * i / 220; Q.push([x, .115, .05 * Math.sin(x * 16)]); }
    },
    panel: function (P, Q) {
      var i, x, z, k, s, zz, dir, n, R = function (x) { return .38 * Math.cos(x * .85) - .15; };
      for (i = 0; i < 4200; i++) { x = rnd(-1.6, 1.6); z = rnd(-1, 1); P.push([x, R(x), z]); }
      var ribs = [-.72, -.24, .24, .72];
      for (k = 0; k < ribs.length; k++) for (i = 0; i < 380; i++) { x = rnd(-1.6, 1.6); s = rnd(0, .13); P.push([x, R(x) + s, ribs[k] + rnd(-.018, .018)]); }
      dir = 1; n = 0;
      for (zz = -.18; zz <= .18001; zz += .06) {
        for (i = 0; i <= 40; i++) { x = dir > 0 ? -1.4 + 2.8 * i / 40 : 1.4 - 2.8 * i / 40; Q.push([x, R(x) + .015, zz]); }
        dir = -dir; n++;
      }
    },
    tee: function (P, Q) {
      var i, x, a, y, z, r = .5, rb = .3, t;
      for (i = 0; i < 3600; i++) { x = rnd(-1.15, 1.15); a = rnd(0, 6.283); y = Math.cos(a) * r; z = Math.sin(a) * r; if (x * x + z * z < rb * rb && y > 0) continue; P.push([x, y - .15, z]); }
      for (i = 0; i < 1900; i++) { a = rnd(0, 6.283); x = Math.cos(a) * rb; z = Math.sin(a) * rb; y = rnd(Math.sqrt(r * r - z * z), 1.25); P.push([x, y - .15, z]); }
      for (i = 0; i <= 220; i++) { t = i / 220 * 6.283; x = Math.cos(t) * (rb + .045); z = Math.sin(t) * (rb + .045); y = Math.sqrt(Math.max(0, r * r - z * z)) + .02; Q.push([x, y - .15, z]); }
    },
    box: function (P, Q) {
      var i, f, u, v, X = 1.25, Y = .6, Z = .75, t;
      for (i = 0; i < 5600; i++) {
        f = (Math.random() * 5) | 0; u = Math.random() * 2 - 1; v = Math.random() * 2 - 1;
        if (f === 0) P.push([u * X, Y, v * Z]); else if (f === 1) P.push([u * X, v * Y, Z]); else if (f === 2) P.push([X, v * Y, u * Z]);
        else if (f === 3) P.push([u * X, v * Y, -Z]); else P.push([-X, v * Y, u * Z]);
      }
      for (i = 0; i < 700; i++) { t = rnd(-1, 1); P.push([t * X, Y + rnd(0, .04), Z + rnd(0, .04)]); P.push([X + rnd(0, .04), t * Y, Z + rnd(0, .04)]); }
      for (i = 0; i <= 160; i++) { t = i / 160; Q.push([-X * .92 + t * X * 1.92, Y + .05, Z + .05]); }
      for (i = 1; i <= 80; i++) { t = i / 80; Q.push([X + .05, Y - t * Y * 1.8, Z + .05]); }
    }
  };
  function pointCloud(cv) {
    var ctx = cv.getContext("2d"), mode = cv.getAttribute("data-cloud") || "path";
    var shape = SHAPES[cv.getAttribute("data-shape")] ? cv.getAttribute("data-shape") : "nozzle";
    var W0 = cv.clientWidth || 400, H0 = cv.clientHeight || 230, k = Math.max(1, Math.min(3, Math.round(W0 * H0 / (520 * 300)))), r;
    var pts = [], path = [];
    for (r = 0; r < k; r++) SHAPES[shape](pts, r ? [] : path);
    var FIT = { box: 1.02, tee: 1.12, seam: 1.55, panel: 1.5, plate: 1.45, nozzle: 1.45 }[shape];
    var DEF = { seam: [2.6, .62], panel: [.9, .5], tee: [.3, .55], box: [.75, .46] }[shape] || [.6, .42];
    /* normalisation : centre + étendue max 1,45 */
    var mn = [9, 9, 9], mx = [-9, -9, -9];
    pts.forEach(function (p) { for (var k = 0; k < 3; k++) { if (p[k] < mn[k]) mn[k] = p[k]; if (p[k] > mx[k]) mx[k] = p[k]; } });
    var c = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2], ext = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) / 2, sc = FIT / ext;
    function norm(p) { return [(p[0] - c[0]) * sc, (p[1] - c[1]) * sc, (p[2] - c[2]) * sc]; }
    pts = pts.map(norm); path = path.map(norm);
    var ang = +(cv.getAttribute("data-angle") || DEF[0]), tilt = +(cv.getAttribute("data-tilt") || DEF[1]), drag = null, t0 = performance.now(), W, H, DPR, prog = 0;
    function size() { DPR = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * DPR; cv.height = H * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0); }
    function proj(p) {
      var ca = Math.cos(ang), sa = Math.sin(ang), x = p[0] * ca - p[2] * sa, z = p[0] * sa + p[2] * ca;
      var ct = Math.cos(tilt), st = Math.sin(tilt), y = p[1] * ct - z * st, z2 = p[1] * st + z * ct;
      var s = Math.min(W, H * 1.7) * .33, f = 3.4 / (3.4 + z2);
      return [W / 2 + x * s * f, H * .53 - y * s * f, z2];
    }
    cv.addEventListener("pointerdown", function (e) { drag = [e.clientX, e.clientY, ang, tilt]; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener("pointermove", function (e) { if (!drag) return; ang = drag[2] + (e.clientX - drag[0]) * .006; tilt = Math.max(.08, Math.min(1.1, drag[3] + (e.clientY - drag[1]) * .004)); });
    cv.addEventListener("pointerup", function () { drag = null; });
    function frame(now) {
      var dt = Math.min(.05, (now - t0) / 1000); t0 = now;
      if (animOn && !drag) ang += dt * .11;
      prog = animOn ? ((now / 1000) % 8) / 8 : 1;
      ctx.clearRect(0, 0, W, H);
      var ps = W > 900 ? 1.6 : 1.3;
      var showPts = mode === "scan" ? Math.floor(pts.length * Math.min(1, prog * 1.5)) : pts.length, i, q, b;
      for (i = 0; i < showPts; i++) {
        q = proj(pts[i]); b = Math.max(.14, Math.min(.95, .78 - q[2] * .32));
        ctx.fillStyle = "rgba(244,241,234," + b.toFixed(2) + ")"; ctx.fillRect(q[0], q[1], ps, ps);
      }
      if (mode === "scan") { /* ligne de balayage du scanner */
        var sy = H * (.12 + .76 * Math.min(1, prog * 1.5));
        ctx.fillStyle = "rgba(232,197,71,.5)"; ctx.fillRect(0, sy, W, 1);
      } else {
        var n = Math.max(2, Math.floor(path.length * Math.min(1, prog * 1.25)));
        ctx.setLineDash([2, 5]); ctx.strokeStyle = "rgba(232,197,71,.28)"; ctx.lineWidth = 1; ctx.beginPath();
        for (i = 0; i < path.length; i++) { q = proj(path[i]); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }
        ctx.stroke(); ctx.setLineDash([]);
        ctx.save(); ctx.shadowColor = "rgba(232,197,71,.8)"; ctx.shadowBlur = 10;
        ctx.strokeStyle = "#e8c547"; ctx.lineWidth = 1.8; ctx.lineJoin = "round"; ctx.beginPath();
        for (i = 0; i < n; i++) { q = proj(path[i]); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }
        ctx.stroke(); ctx.restore();
        var hp = path[n - 1], hq = proj(hp), up = proj([hp[0], hp[1] + .32, hp[2]]);
        ctx.strokeStyle = "rgba(244,241,234,.75)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(hq[0], hq[1]); ctx.lineTo(up[0], up[1]); ctx.stroke();
        ctx.fillStyle = "#e8c547"; ctx.beginPath(); ctx.arc(hq[0], hq[1], 3.6, 0, 7); ctx.fill();
        ctx.strokeStyle = "rgba(232,197,71,.35)"; ctx.beginPath(); ctx.arc(hq[0], hq[1], 9 + 3 * Math.sin(now / 300), 0, 7); ctx.stroke();
      }
      if (visible && animOn) requestAnimationFrame(frame); else running = false;
    }
    var visible = false, running = false;
    function drawOnce() { var keep = visible; visible = false; frame(performance.now()); visible = keep; }
    size(); addEventListener("resize", function () { size(); if (!running) drawOnce(); });
    cv.addEventListener("pointermove", function () { if (drag && !running) drawOnce(); });
    requestAnimationFrame(drawOnce); /* toujours une première image */
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible && !running && animOn) { running = true; t0 = performance.now(); requestAnimationFrame(frame); } }).observe(cv);
  }
  d.querySelectorAll("canvas[data-cloud]").forEach(pointCloud);

  applyAnim(); onScroll();
})();

/* Série « Why robotic NDT » (Chloé, 17/12) — à verser dans rx.js. Lecture au clic seulement, une vidéo à la fois.
   Sans JS : la vidéo garde ses contrôles natifs (amélioration progressive). Aucun lecteur tiers, aucun cookie. */
(function () {
  "use strict";
  var eps = document.querySelectorAll(".ep");
  if (!eps.length) return;
  function stop(ep) {
    var v = ep.querySelector("video");
    v.pause(); ep.classList.remove("on"); v.removeAttribute("controls");
  }
  eps.forEach(function (ep) {
    var v = ep.querySelector("video"), b = ep.querySelector(".ep-play");
    v.removeAttribute("controls");
    b.addEventListener("click", function () {
      eps.forEach(function (o) { if (o !== ep) stop(o); });
      ep.classList.add("on"); v.setAttribute("controls", "");
      var p = v.play(); if (p && p.catch) p.catch(function () {});
      v.focus({ preventScroll: true });
    });
    v.addEventListener("ended", function () { stop(ep); v.currentTime = 0; b.focus({ preventScroll: true }); });
    v.addEventListener("keydown", function (e) { if (e.key === "Escape") { stop(ep); b.focus(); } });
  });
  /* une vidéo qui sort de l'écran se met en pause */
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting) e.target.querySelector("video").pause(); }); }, { threshold: 0 });
    eps.forEach(function (ep) { io.observe(ep); });
  }
})();
