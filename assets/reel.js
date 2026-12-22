/* ROBINSPECT — moteur « scan sur images réelles » (V2). Sans dépendance.
   Une scène fixe derrière la page ; chaque <section data-shots> y a une couche avec ses vidéos.
   - Avant le passage du rayon : la même image, en points dorés (tirés de sa luminosité). Après : le vrai plan.
   - Entre deux sections : le point doré du titre s'ouvre sur la suivante.
   - Dans une section : coupes nettes (dans la vidéo, ou entre deux médias au défilement).
   Repli : animations coupées, économie de données ou pas de JS -> images fixes, aucun lecteur. */
(function () {
  "use strict";
  var d = document, root = d.documentElement, BASE = root.getAttribute("data-media") || "media/", /* sur le site : <html data-media="/media/ambition/"> */ Q = new URLSearchParams(location.search);
  function clamp(x, a, b) { a = a === undefined ? 0 : a; b = b === undefined ? 1 : b; return Math.min(b, Math.max(a, x)); }
  function P(t, a, b) { return clamp((t - a) / (b - a)); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function smooth(k) { return k * k * (3 - 2 * k); }
  function inOut(k) { return k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }
  function inExpo(k) { return k <= 0 ? 0 : Math.pow(2, 10 * k - 10); }

  /* --- titres : lettres et point doré --- */
  d.querySelectorAll("[data-type]").forEach(function (el) {
    var txt = el.textContent.replace(/\s+/g, " ").trim(), i = 0, lines = el.innerHTML.split(/<br\s*\/?>/i); el.setAttribute("aria-label", txt); el.innerHTML = "";
    lines.forEach(function (html, li) {
      var dv = d.createElement("span"); dv.className = "tl"; dv.setAttribute("aria-hidden", "true");
      html.replace(/&amp;/g, "&").replace(/&nbsp;/g, "\u00a0").replace(/[ \t\r\n]+/g, " ").trim().split(" ").forEach(function (w, n, A) {
        var o = d.createElement("span"); o.className = "tw";
        Array.prototype.forEach.call(w, function (ch, ci) { var l = d.createElement("i"); l.style.setProperty("--i", i++); if (ch === "." && n === A.length - 1 && li === lines.length - 1 && ci === w.length - 1) l.className = "dot"; else l.textContent = ch; o.append(l); });
        dv.append(o); if (n < A.length - 1) dv.append(" ");
      }); el.append(dv);
    });
  });

  var small = matchMedia("(max-width:900px)").matches, irises = Array.prototype.slice.call(d.querySelectorAll("[data-iris]")), idx = d.querySelector(".idx"), secs = [];
  d.querySelectorAll("section[data-shots]").forEach(function (el) {
    var dots = el.querySelectorAll(".dot");
    secs.push({ el: el, pin: el.querySelector(".pin"), shots: JSON.parse(el.getAttribute("data-shots")), dir: el.getAttribute("data-dir") || "x", first: el.hasAttribute("data-first"), ghost: el.hasAttribute("data-ghost"), dot: dots[dots.length - 1],
      tag: el.querySelector("[data-tag]"), bar: el.querySelector(".cuts"), beats: Array.prototype.map.call(el.querySelectorAll(".beat"), function (b) { return { b: b, i: +(b.getAttribute("data-in") || 0), o: +(b.getAttribute("data-out") || 1.2) }; }) });
  });

  var running = false, stage, disc, cv, cx, cv2, cx2, W, H, y = null, last = 0, born = 0, frozen = null, slow = 0, level = 0, ready = false;
  function fallback(why) {
    var at = root.classList.contains("gl") && scrollY > 80 ? Array.prototype.filter.call(d.querySelectorAll("main > section"), function (s) { return s.getBoundingClientRect().top <= innerHeight * .5; }).pop() : null;
    root.classList.remove("gl"); root.classList.add("still-mode"); root.setAttribute("data-why", why); running = false; if (stage) stage.remove();
    d.querySelectorAll("img[data-src]").forEach(function (im) { var pic = im.closest("picture"); if (pic) pic.querySelectorAll("source[data-srcset]").forEach(function (s) { s.srcset = s.getAttribute("data-srcset"); }); im.src = im.getAttribute("data-src"); });
    d.querySelectorAll(".beat").forEach(function (b) { b.classList.add("on"); }); irises.forEach(function (e) { e.style.setProperty("--open", 1); }); secs.forEach(function (s) { s.pin.style.opacity = ""; });
    if (at) scrollTo({ top: at.getBoundingClientRect().top + scrollY, behavior: "instant" });
  }

  /* --- scène --- */
  function mk(t, c) { var e = d.createElement(t); if (c) e.className = c; return e; }
  function build() {
    stage = mk("div"); stage.id = "stage"; stage.setAttribute("aria-hidden", "true");
    secs.forEach(function (s) {
      s.layer = mk("div", "layer"); s.shots.forEach(function (h) {
        var still = BASE + "still-" + (h.still || h.src) + (small ? "-m" : "") + ".webp"; h.box = mk("div", "shot"); h.img = new Image(); h.img.alt = ""; h.img.decoding = "async"; h.stillSrc = still; h.box.append(h.img);
        if (h.v) { var v = h.vid = mk("video"); v.muted = true; v.defaultMuted = true; v.playsInline = true; v.setAttribute("playsinline", ""); v.loop = true; v.preload = "none"; v.disablePictureInPicture = true; h.box.append(v); v.addEventListener("loadeddata", function () { h.ok = true; h.box.classList.add("ok"); }); } else h.box.classList.add("pic");
        s.layer.append(h.box);
      }); s.layer.append(mk("div", "shade")); stage.append(s.layer);
    });
    disc = mk("div", "disc"); stage.append(disc); cv2 = mk("canvas", "under"); stage.append(cv2); cx2 = cv2.getContext("2d"); cv = mk("canvas"); stage.append(cv); cx = cv.getContext("2d"); d.body.prepend(stage);
  }
  function load(s) { if (s.loaded) return; s.loaded = true; s.shots.forEach(function (h) { h.img.src = h.stillSrc; if (h.vid) { h.vid.src = BASE + h.src + (small ? "-m" : "") + ".mp4"; h.vid.preload = "auto"; h.vid.load(); } }); }
  function play(h) { if (!h.vid || h.on) return; h.on = true; if (frozen === null) { try { h.vid.currentTime = 0; } catch (e) {} var p = h.vid.play(); p && p.catch(function () {}); } }
  function stop(h) { if (!h.on) return; h.on = false; if (h.vid) h.vid.pause(); }

  /* --- nuage de points : l'image réduite, chaque pixel devient un point doré --- */
  var tiny = mk("canvas"), tx = tiny.getContext("2d"), dots, cell, S;
  function size() {
    W = d.documentElement.clientWidth; H = stage.clientHeight || innerHeight; S = Math.min(devicePixelRatio || 1, 1600 / W, small ? 2 : 1.5); if (level) S = Math.min(S, .8); cv.width = Math.round(W * S); cv.height = Math.round(H * S); cv2.width = cv.width; cv2.height = cv.height;
    cell = Math.max(3, Math.round((small ? 4.2 : 5.6) * S)); tiny.width = Math.ceil(cv.width / cell); tiny.height = Math.ceil(cv.height / cell);
    var t = mk("canvas"), n = 16, g = t.getContext("2d"), sd = 7; function r() { return (sd = sd * 16807 % 2147483647) / 2147483647; } t.width = t.height = n * cell; g.fillStyle = "#000"; g.fillRect(0, 0, n * cell, n * cell); g.fillStyle = "#fff";
    for (var i = 0; i < n * n; i++) { var rad = cell * (.17 + .19 * r() * r()); g.beginPath(); g.arc((i % n + .5) * cell + (r() - .5) * cell * .45, (Math.floor(i / n) + .5) * cell + (r() - .5) * cell * .45, rad, 0, 7); g.fill(); } dots = cx.createPattern(t, "repeat");
  }
  function cover(c, w, h, m, mw, mh, z) { var k = Math.max(w / mw, h / mh) * (z || 1), a = mw * k, b = mh * k; c.drawImage(m, (w - a) / 2, (h - b) / 2, a, b); }
  function drawCloud(cv, cx, h, s, k) { /* k : avancée du rayon 0..1 */
    var w = cv.width, hh = cv.height, X = s.dir.indexOf("x") >= 0, rev = s.dir.charAt(0) === "-", len = X ? w : hh, pos = Math.round(rev ? len * (1 - k) : len * k), m = h.ok ? h.vid : h.img, mw = m.videoWidth || m.naturalWidth, mh = m.videoHeight || m.naturalHeight;
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.globalCompositeOperation = "source-over"; cx.clearRect(0, 0, w, hh);
    if (mw && (k < 1 || s.ghost)) {
      tx.globalCompositeOperation = "source-over"; tx.fillStyle = "#000"; tx.fillRect(0, 0, tiny.width, tiny.height); cover(tx, tiny.width, tiny.height, m, mw, mh); tx.globalCompositeOperation = "multiply"; tx.globalAlpha = .7; tx.drawImage(tiny, 0, 0); tx.globalCompositeOperation = "lighter"; tx.globalAlpha = 1; tx.drawImage(tiny, 0, 0); tx.drawImage(tiny, 0, 0); tx.fillStyle = "#0d0d0d"; tx.fillRect(0, 0, tiny.width, tiny.height);
      cx.save(); cx.beginPath(); if (s.ghost) cx.rect(0, 0, w, hh); else if (X) rev ? cx.rect(0, 0, pos, hh) : cx.rect(pos, 0, w - pos, hh); else rev ? cx.rect(0, 0, w, pos) : cx.rect(0, pos, w, hh - pos); cx.clip();
      cx.imageSmoothingEnabled = false; cx.drawImage(tiny, 0, 0, tiny.width * cell, tiny.height * cell); cx.globalCompositeOperation = "multiply"; cx.fillStyle = dots; cx.fillRect(0, 0, w, hh); cx.fillStyle = "#ffcf4a"; cx.fillRect(0, 0, w, hh);
      cx.globalCompositeOperation = "source-over"; var sh = cx.createLinearGradient(0, 0, 0, hh); sh.addColorStop(0, "rgba(7,7,7,.80)"); sh.addColorStop(.10, "rgba(7,7,7,.45)"); sh.addColorStop(.22, "rgba(7,7,7,0)"); sh.addColorStop(.45, "rgba(7,7,7,0)"); sh.addColorStop(.72, "rgba(7,7,7,.55)"); sh.addColorStop(1, "rgba(7,7,7,.88)"); cx.fillStyle = sh; cx.fillRect(0, 0, w, hh); cx.restore();
    }
    if (k > 0 && k < 1) { /* rayon et traîne */
      var back = Math.min(len * .16, 240 * S), a = rev ? pos + back : pos - back, g = X ? cx.createLinearGradient(pos, 0, a, 0) : cx.createLinearGradient(0, pos, 0, a); g.addColorStop(0, "rgba(232,197,71,.62)"); g.addColorStop(.12, "rgba(232,197,71,.26)"); g.addColorStop(1, "rgba(232,197,71,0)");
      cx.fillStyle = g; X ? cx.fillRect(Math.min(pos, a), 0, back, hh) : cx.fillRect(0, Math.min(pos, a), w, back); cx.fillStyle = "#ffe9a6"; var e = Math.max(2, 2.5 * S); X ? cx.fillRect(pos - e / 2, 0, e, hh) : cx.fillRect(0, pos - e / 2, w, e);
    }
  }

  /* --- défilement -> état --- */
  function vh() { return H || innerHeight; } function LEAD() { return vh() * .42; }
  function geo() {
    root.classList.add("measure");
    secs.forEach(function (s) { s.top = s.el.offsetTop + (s.el.offsetParent && s.el.offsetParent !== d.body ? s.el.offsetParent.offsetTop : 0); s.h = s.el.offsetHeight; s.span = Math.max(1, s.h - s.pin.offsetHeight); s.end = s.top + s.h; if (s.dot) { var a = s.dot.getBoundingClientRect(), b = s.pin.getBoundingClientRect(); s.c = [a.left - b.left + a.width / 2, a.top - b.top + a.height / 2, a.width / 2]; } });
    root.classList.remove("measure"); for (var i = 1; i < secs.length; i++) if (secs[i].top < secs[i - 1].end) secs[i - 1].end = secs[i].top;
  }
  function active(s, p) { var r = s.shots[0]; s.shots.forEach(function (h) { if (p >= (h.from || 0)) r = h; }); return r; }
  function scanK(s, now) { if (s.ghost) return frozen !== null ? .62 : ((now - born) / 5200) % 1.25; if (s.first) { var a = frozen !== null ? AMB.intro : smooth(P((now - born) / 1000, .35, 2.6)); return a; } return smooth(P(y, s.top - LEAD() * .30, s.top + s.span * .36)); }
  function show(s, on, z) { var l = s.layer; if (l._on !== on) { l._on = on; l.style.visibility = on ? "visible" : "hidden"; if (!on) s.shots.forEach(stop); } if (on) l.style.zIndex = z; }
  function ui(s, h) {
    var t = h.vid && h.ok ? h.vid.currentTime : 0, c = [0].concat(h.cuts || []), n = 0; c.forEach(function (x, i) { if (t >= x) n = i; }); var tg = h.tags ? h.tags[n] : h.tag;
    if (s.tag && s.tag._t !== tg) { s.tag._t = tg; s.tag.textContent = tg; }
    if (s.bar) { if (s.bar._h !== h) { s.bar._h = h; s.bar.innerHTML = ""; if (h.vid) c.forEach(function (x, i) { var e = mk("i"); e.style.flexGrow = ((c[i + 1] || h.dur) - x).toFixed(2); e.append(mk("b")); s.bar.append(e); }); } Array.prototype.forEach.call(s.bar.children, function (e, i) { e.firstChild.style.transform = "scaleX(" + P(t, c[i], c[i + 1] || h.dur).toFixed(3) + ")"; }); }
  }
  function frame(now, once) {
    if (!running && !once) return; if (!once) requestAnimationFrame(frame);
    var dt = Math.min(.1, (now - last) / 1000), sy = scrollY, h = vh(), A = null, B = null, k = 0; last = now; y = y === null || once ? sy : lerp(y, sy, 1 - Math.exp(-dt * 13)); if (Math.abs(y - sy) < .3) y = sy;
    irises.forEach(function (e) { var r = e.getBoundingClientRect(), q = P(-r.top, 0, Math.max(1, r.height - h) * .72); e.style.setProperty("--open", q.toFixed(4)); });
    secs.forEach(function (s, i) {
      if (y >= s.top - (s.first ? h : LEAD()) && y < s.end) { if (!A) A = s; else if (!B) B = s; } var p = s.p = (y - s.top) / s.span, live = s.first || p >= -.001; s.pin.classList.toggle("live", live);
      s.beats.forEach(function (b) { b.b.classList.toggle("on", live && p >= b.i - (b.i ? 0 : 9) && p < b.o); }); s.pin.style.opacity = y >= s.end && s.end < s.top + s.h ? 0 : 1;
      if (y > s.top - h * 2.2 && y < s.top + s.h) load(s);
    });
    AMB.state = [A && A.el.id, B && B.el.id];
    if (B) { k = P(y, B.top - LEAD(), B.top); A.pin.style.opacity = clamp(1 - k * 2.6); }
    var past = A && !B && y > A.top + A.span + h; stage.style.visibility = A && !past ? "visible" : "hidden";
    var cur = B && k > .5 ? B : A; root.classList.toggle("over-gl", !!cur && !past && cur.p < 1.02);
    if (idx) { var sh = cur && cur.el.id && cur.p > -.4 && cur.p < 1.02; idx.classList.toggle("on", !!sh); if (sh) idx.querySelectorAll("a").forEach(function (a) { a.classList.toggle("cur", a.hash === "#" + cur.el.id); }); }
    secs.forEach(function (s) { show(s, (s === A || s === B) && !past, s === B ? 4 : 1); });
    disc.style.display = "none"; cv2.style.display = "none"; if (!A || past) { cv.style.display = "none"; return; }
    [A, B].forEach(function (s) { if (!s) return; var a = active(s, s.p); s.act = a; s.shots.forEach(function (x) { var on = x === a; if (x.box._on !== on) { x.box._on = on; x.box.classList.toggle("on", on); } on ? play(x) : stop(x); }); ui(s, a); });
    var clip = "none", T = B || A;
    if (B) { var c = A.c || [W / 2, h / 2, 6], far = Math.hypot(Math.max(c[0], W - c[0]), Math.max(c[1], h - c[1])) + 30, r = far * inOut(P(k, .14, 1)), rg = lerp(c[2], far * 1.02, inExpo(k) * .3 + Math.pow(k, 2.3) * .7), at = "px at " + c[0].toFixed(1) + "px " + c[1].toFixed(1) + "px)"; clip = "circle(" + r.toFixed(1) + at; disc.style.display = k > 0 ? "block" : "none"; disc.style.clipPath = "circle(" + Math.max(rg, r + Math.min(16, 100 * k)).toFixed(1) + at; }
    A.layer.style.clipPath = "none"; if (B) B.layer.style.clipPath = clip;
    var q = T.ghost ? 1 : scanK(T, now); if (q < 1 && level < 2) { cv.style.display = "block"; cv.style.clipPath = clip; drawCloud(cv, cx, T.act, T, q); } else cv.style.display = "none";
    if (A.ghost) { cv2.style.display = "block"; drawCloud(cv2, cx2, A.act, A, scanK(A, now)); }
    if (!once && now - born > 3000) { slow = dt > .06 ? slow + 1 : Math.max(0, slow - .5); if (slow > 24 && Q.get("q") !== "full") { slow = 0; level++; if (level === 1) size(); else if (level > 2) fallback("slow"); } }
  }

  function start() {
    root.classList.add("gl"); build(); if (!cx || !CSS.supports("clip-path", "circle(1px at 1px 1px)")) return fallback("old"); size(); geo(); load(secs[0]);
    addEventListener("resize", function () { if (!stage.isConnected || (small && d.documentElement.clientWidth === W)) return; size(); geo(); }); d.fonts.ready.then(geo); addEventListener("load", geo);
    running = true; born = last = performance.now(); var h0 = secs[0].shots[0], go = function () { if (ready) return; ready = true; born = performance.now(); }; if (h0.vid) h0.vid.addEventListener("loadeddata", go); setTimeout(go, 2500); requestAnimationFrame(frame);
  }
  d.addEventListener("click", function (e) { var a = e.target.closest("a[data-goto]"); if (!a || !root.classList.contains("gl")) return; var s = secs.filter(function (s) { return "#" + s.el.id === a.hash; })[0]; if (!s) return; e.preventDefault(); scrollTo({ top: s.top + s.span * .40, behavior: "instant" }); history.replaceState(null, "", a.hash); });
  d.addEventListener("click", function (e) { if (e.target.closest(".anim-switch")) setTimeout(function () { location.reload(); }, 60); });
  d.addEventListener("visibilitychange", function () { if (!d.hidden && running) secs.forEach(function (s) { s.shots.forEach(function (h) { if (h.on && h.vid) { var p = h.vid.play(); p && p.catch(function () {}); } }); }); });

  /* captures : image exacte à la position courante, vidéo calée sur t */
  window.AMB = { secs: secs, geo: geo, intro: 1, state: [], at: function (id, p) { var s = secs.filter(function (s) { return s.el.id === id; })[0]; scrollTo({ top: s.top + s.span * p, behavior: "instant" }); return s.top + s.span * p; },
    shot: async function (t, i) {
      if (root.classList.contains("still-mode")) return; frozen = t; AMB.intro = i === undefined ? 1 : i; running = false; geo(); frame(performance.now(), true);
      await Promise.all(secs.map(function (s) { return s.layer._on ? s.shots : []; }).flat().filter(function (h) { return h.on && h.vid; }).map(function (h) { var v = h.vid; v.pause(); return new Promise(function (ok) { var fin = setTimeout(ok, 6000), go = function () { v.onseeked = function () { clearTimeout(fin); ok(); }; v.currentTime = Math.min(h.dur - .04, (h.at !== undefined && AMB.useAt ? h.at : t % h.dur)) + .001; }; v.readyState >= 1 ? go() : v.addEventListener("loadedmetadata", go, { once: true }); }); }));
      frame(performance.now(), true); return true;
    } };
  var lite = false; try { lite = matchMedia("(prefers-reduced-data: reduce)").matches || !!(navigator.connection && navigator.connection.saveData); } catch (e) {}
  if (root.classList.contains("reduce") || Q.get("still") === "1") fallback("reduced"); else if (lite) fallback("data"); else start();
})();
