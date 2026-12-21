/* ==========================================================
   Melody – Login page logic
   1. fits the 1440×1024 design stage to the window
   2. plays the background video (seamless loop)
   3. loads data/config.json (text, theme, video settings)
   4. form behaviour (show/hide password, validation, remember me)

   NOTE: browsers block fetch() on file:// pages. The HTML already
   contains all default text, so the page still works when you
   double-click index.html; run a local server to use the JSON:
       python3 -m http.server 8000
   ========================================================== */
(function () {
  "use strict";

  var CONFIG_URL = "data/config.json";
  var STORAGE_KEY = "melody.username";
  var DESIGN_W = 1440, DESIGN_H = 1024;
  var root = document.documentElement;
  var config = { content: {}, theme: {}, background: {} };
  var videoOK = true;

  function get(obj, path) {
    return path.split(".").reduce(function (o, k) { return o == null ? o : o[k]; }, obj);
  }
  function $(sel) { return document.querySelector(sel); }

  /* ---------- config ---------- */
  function loadConfig() {
    return fetch(CONFIG_URL, { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (json) { config = json; })
      .catch(function () { /* keep defaults baked into HTML/CSS/JS */ });
  }

  function applyContent() {
    var nodes = document.querySelectorAll("[data-content]");
    Array.prototype.forEach.call(nodes, function (el) {
      var v = get(config.content, el.getAttribute("data-content"));
      if (typeof v === "string") el.textContent = v;
    });
    nodes = document.querySelectorAll("[data-content-placeholder]");
    Array.prototype.forEach.call(nodes, function (el) {
      var v = get(config.content, el.getAttribute("data-content-placeholder"));
      if (typeof v === "string") el.setAttribute("placeholder", v);
    });
    if (config.meta && config.meta.title) document.title = config.meta.title;
  }

  function applyTheme() {
    var vars = (config.theme && config.theme.cssVars) || {};
    Object.keys(vars).forEach(function (k) { root.style.setProperty(k, vars[k]); });
  }

  function msg(key, fallback) {
    return get(config.content, "messages." + key) || fallback;
  }

  /* ---------- layout: scale the design stage to the window ---------- */
  var fill = $("#bg-fill");
  var main = $("#bg-main");

  function layout() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var s = Math.min(vw / DESIGN_W, vh / DESIGN_H);
    var compact = vw < 760 || s < 0.5;
    var feather = (config.background && config.background.edgeFeather) || 110;

    root.classList.toggle("compact", compact);
    root.classList.toggle("glass", compact || !videoOK);
    root.style.setProperty("--s", s.toFixed(4));

    // letterbox bars? feather the video edge into the blurred fill layer
    var barsX = vw / DESIGN_W > vh / DESIGN_H + 0.01;
    var barsY = vh / DESIGN_H > vw / DESIGN_W + 0.01;
    root.style.setProperty("--fx", barsX ? feather + "px" : "0px");
    root.style.setProperty("--fy", barsY ? feather + "px" : "0px");

    var needFill = compact || barsX || barsY;
    fill.style.display = needFill ? "" : "none";
    setPlaying(fill, needFill);
    setPlaying(main, !compact);
  }

  /* ---------- video ---------- */
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var wantPlay = new WeakMap();

  function setPlaying(v, on) {
    wantPlay.set(v, on);
    if (!on || reduceMotion || document.hidden) { v.pause(); return; }
    var p = v.play();
    if (p && p.catch) p.catch(function () { /* autoplay blocked: poster stays visible */ });
  }

  function initVideo() {
    var rate = (config.background && config.background.playbackRate) || 1;
    [fill, main].forEach(function (v) {
      v.muted = true;
      v.defaultMuted = true;
      v.playbackRate = rate;
    });
    // <source> children report errors on themselves: fail only if the LAST source fails
    var sources = main.querySelectorAll("source");
    sources[sources.length - 1].addEventListener("error", function () { videoOK = false; layout(); });
    document.addEventListener("visibilitychange", function () {
      [fill, main].forEach(function (v) { setPlaying(v, !!wantPlay.get(v)); });
    });
    // a little offset so the two copies don't show the identical frame
    fill.addEventListener("loadedmetadata", function () {
      try { fill.currentTime = fill.duration / 2; } catch (e) {}
    });
    layout();
  }

  window.addEventListener("resize", layout);

  /* ---------- form ---------- */
  function initForm() {
    var form = $("#login-form");
    var user = $("#username");
    var pass = $("#password");
    var remember = $("#remember");
    var toggle = $("#toggle-password");
    var status = $("#form-status");
    var submit = form.querySelector(".btn-login");

    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (saved) { user.value = saved; remember.checked = true; }
    } catch (e) { /* storage unavailable */ }

    toggle.addEventListener("click", function () {
      var show = pass.type === "password";
      pass.type = show ? "text" : "password";
      toggle.setAttribute("aria-pressed", String(show));
      toggle.setAttribute("aria-label", show ? "Hide password" : "Show password");
      pass.focus();
    });

    function setStatus(text, ok) {
      status.textContent = text || "";
      status.classList.toggle("is-ok", !!ok);
    }
    function mark(input, bad) {
      input.closest(".field").classList.toggle("is-invalid", bad);
      input.setAttribute("aria-invalid", String(bad));
    }
    [user, pass].forEach(function (el) {
      el.addEventListener("input", function () { mark(el, false); setStatus(""); });
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var u = user.value.trim();
      var p = pass.value;

      mark(user, !u);
      mark(pass, !p);
      if (!u) { setStatus(msg("usernameRequired", "Please enter your user name.")); user.focus(); return; }
      if (!p) { setStatus(msg("passwordRequired", "Please enter your password.")); pass.focus(); return; }

      try {
        if (remember.checked) localStorage.setItem(STORAGE_KEY, u);
        else localStorage.removeItem(STORAGE_KEY);
      } catch (err) { /* ignore */ }

      submit.disabled = true;
      setStatus(msg("signingIn", "Signing in…"), true);

      /* ----- replace this block with your real login request -----
         fetch("/api/login", {
           method: "POST",
           headers: { "Content-Type": "application/json" },
           body: JSON.stringify({ username: u, password: p, remember: remember.checked })
         }).then(...)
      ------------------------------------------------------------- */
      setTimeout(function () {
        submit.disabled = false;
        setStatus(msg("success", "Welcome back!"), true);
      }, 900);
    });
  }

  /* ---------- boot ---------- */
  initForm();
  layout();          // immediate, so the stage is sized before the JSON arrives
  initVideo();
  loadConfig().then(function () {
    applyTheme();
    applyContent();
    var rate = (config.background && config.background.playbackRate) || 1;
    fill.playbackRate = main.playbackRate = rate;
    layout();
  });
})();
