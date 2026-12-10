/* ROBINSPECT — maquette « rework façon Anduril ». JS léger, sans dépendance. */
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

  /* --- Illustration « nuage de points + trajectoire » (canvas, pas une mesure) --- */
  function pointCloud(cv) {
    var ctx = cv.getContext("2d"), mode = cv.getAttribute("data-cloud") || "path";
    var shape = cv.getAttribute("data-shape") || "nozzle";
    var pts = [], path = [];
    function rnd(a, b) { return a + Math.random() * (b - a); }
    if (shape === "nozzle") {
      for (var i = 0; i < 2600; i++) { var a = rnd(0, Math.PI * 2), h = rnd(0, 1); pts.push([Math.cos(a) * .55, h * 1.1 - .2, Math.sin(a) * .55]); }
      for (i = 0; i < 2600; i++) { var x = rnd(-1.4, 1.4), z = rnd(-1.0, 1.0); if (x * x + z * z < .30) continue; pts.push([x, -.2, z]); }
      for (i = 0; i <= 160; i++) { var t = i / 160 * Math.PI * 2; path.push([Math.cos(t) * .62, -.18 + .02 * Math.sin(6 * t), Math.sin(t) * .62]); }
    } else { /* plaque cintrée (soudure) */
      for (i = 0; i < 5200; i++) { var u = rnd(-1.4, 1.4), v = rnd(-.8, .8); pts.push([u, -.25 + .35 * Math.cos(u * 1.1), v]); }
      for (i = 0; i <= 160; i++) { var uu = -1.3 + 2.6 * i / 160; path.push([uu, -.22 + .35 * Math.cos(uu * 1.1), .02 * Math.sin(uu * 9)]); }
    }
    var ang = .6, tilt = .42, drag = null, prog = mode === "scan" ? 0 : 0, t0 = performance.now(), W, H, DPR;
    function size() { DPR = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * DPR; cv.height = H * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0); }
    size(); addEventListener("resize", function () { size(); if (!running) drawOnce(); });
    function drawOnce() { var keep = visible; visible = false; frame(performance.now()); visible = keep; }
    function proj(p) {
      var ca = Math.cos(ang), sa = Math.sin(ang), x = p[0] * ca - p[2] * sa, z = p[0] * sa + p[2] * ca;
      var ct = Math.cos(tilt), st = Math.sin(tilt), y = p[1] * ct - z * st, z2 = p[1] * st + z * ct;
      var s = Math.min(W, H * 1.6) * .34, f = 3.2 / (3.2 + z2);
      return [W / 2 + x * s * f, H * .56 - y * s * f, z2];
    }
    cv.addEventListener("pointerdown", function (e) { drag = [e.clientX, e.clientY, ang, tilt]; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener("pointermove", function (e) { if (!drag) return; ang = drag[2] + (e.clientX - drag[0]) * .006; tilt = Math.max(.1, Math.min(1.1, drag[3] + (e.clientY - drag[1]) * .004)); });
    cv.addEventListener("pointerup", function () { drag = null; });
    function frame(now) {
      var dt = (now - t0) / 1000; t0 = now;
      if (animOn && !drag) ang += dt * .12;
      var cycle = 7; prog = animOn ? ((now / 1000) % cycle) / cycle : 1;
      ctx.clearRect(0, 0, W, H);
      var showPts = mode === "scan" ? Math.floor(pts.length * Math.min(1, prog * 1.6)) : pts.length;
      for (var i = 0; i < showPts; i++) {
        var q = proj(pts[i]), b = Math.max(.18, Math.min(1, .9 - q[2] * .35));
        ctx.fillStyle = "rgba(244,241,234," + b.toFixed(2) + ")"; ctx.fillRect(q[0], q[1], 1.3, 1.3);
      }
      if (mode !== "scan") {
        var n = Math.max(2, Math.floor(path.length * Math.min(1, prog * 1.3)));
        ctx.strokeStyle = "#e8c547"; ctx.lineWidth = 1.6; ctx.beginPath();
        for (i = 0; i < n; i++) { var p = proj(path[i]); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }
        ctx.stroke();
        var hp = proj(path[n - 1]); ctx.fillStyle = "#e8c547"; ctx.beginPath(); ctx.arc(hp[0], hp[1], 4, 0, 7); ctx.fill();
        ctx.strokeStyle = "rgba(232,197,71,.35)"; ctx.beginPath(); ctx.arc(hp[0], hp[1], 10, 0, 7); ctx.stroke();
      }
      if (visible) requestAnimationFrame(frame); else running = false;
    }
    var visible = false, running = false;
    requestAnimationFrame(drawOnce); /* toujours une première image */
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible && !running) { running = true; t0 = performance.now(); requestAnimationFrame(frame); } }).observe(cv);
  }
  d.querySelectorAll("canvas[data-cloud]").forEach(pointCloud);

  applyAnim(); onScroll();
})();
