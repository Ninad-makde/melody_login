/* ==========================================================
   Melody – animated liquid-gradient background (WebGL)
   A domain-warped swirl field lit like silk: black voids,
   indigo/violet ribbons and thin peach highlights.
   Exposes:  MelodyBackground.start(canvas, options)
   ========================================================== */
(function (global) {
  "use strict";

  var DEFAULTS = {
    speed: 0.55,
    renderScale: 0.75,
    colors: {
      black: "#04010d",
      indigo: "#1a0e5e",
      blue: "#4234d6",
      violet: "#8b62f0",
      peach: "#e9a98f"
    }
  };

  var VERT = [
    "attribute vec2 aPos;",
    "void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }"
  ].join("\n");

  var FRAG = [
    "precision highp float;",
    "uniform vec2  uRes;",
    "uniform float uTime;",
    "uniform vec3  uBlack, uIndigo, uBlue, uViolet, uPeach;",

    "mat2 rot(float a){ float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }",

    // scalar 'ribbon' field – a twisted, folded coordinate
    "float field(vec2 p, float t){",
    "  float r = length(p);",
    "  p *= rot(1.6 * sin(t * 0.17) + (2.4 + 1.2 * sin(t * 0.11)) / (0.55 + r));",
    "  for (int i = 0; i < 6; i++) {",
    "    float fi = float(i) + 1.0;",
    "    p += (0.62 / fi) * vec2(",
    "      sin(p.y * 1.25 * fi * 0.62 + t * 0.33 + fi * 1.7),",
    "      cos(p.x * 1.15 * fi * 0.62 - t * 0.29 + fi * 2.1));",
    "    p = rot(0.55) * p;",
    "  }",
    "  return p.x * 0.8 + 0.55 * sin(p.y * 1.2 + t * 0.2);",
    "}",

    "void main(){",
    "  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;",
    "  float t = uTime;",
    "  vec2 p = uv * 2.7 + vec2(0.35 * sin(t * 0.09), 0.25 * cos(t * 0.07));",

    "  float e  = 0.012;",
    "  float f  = field(p, t);",
    "  float fx = field(p + vec2(e, 0.0), t);",
    "  float fy = field(p + vec2(0.0, e), t);",
    "  vec2  g  = vec2(fx - f, fy - f) / e;",

    // banding -> 0..1
    "  float b = 0.5 + 0.5 * sin(f * 3.6);",
    "  float h = b;",

    // colour ramp
    "  vec3 col = mix(uBlack, uIndigo, smoothstep(0.22, 0.58, h));",
    "  col = mix(col, uBlue,   smoothstep(0.52, 0.82, h));",
    "  col = mix(col, uViolet, smoothstep(0.80, 0.99, h));",

    // silk lighting from the slope of the field
    "  vec3 n = normalize(vec3(-g * 0.22, 1.0));",
    "  vec3 L = normalize(vec3(-0.45, 0.65, 0.62));",
    "  float diff = clamp(dot(n, L), 0.0, 1.0);",
    "  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));",
    "  float spec = pow(max(dot(n, H), 0.0), 140.0);",

    "  col *= 0.26 + 0.80 * diff;",

    // warm highlight riding the crest of the ribbons
    "  float crest = smoothstep(0.978, 0.998, h) * smoothstep(0.45, 0.95, diff);",
    "  col = mix(col, uPeach, crest * 0.30);",
    "  float rim = smoothstep(0.90, 0.985, h) * (1.0 - smoothstep(0.985, 1.0, h));",
    "  col += (uViolet * 0.55 + vec3(0.12)) * rim * smoothstep(0.4, 0.9, diff) * 0.55;",
    "  col += uViolet * spec * 0.28;",

    // deep voids + soft vignette
    "  float void_ = smoothstep(0.10, 0.34, h);",
    "  col = mix(uBlack, col, mix(0.35, 1.0, void_));",
    "  float vig = smoothstep(1.25, 0.25, length(uv * vec2(0.9, 1.0)));",
    "  col *= 0.5 + 0.5 * vig;",

    "  gl_FragColor = vec4(pow(col, vec3(0.98)), 1.0);",
    "}"
  ].join("\n");

  function hexToRgb(hex) {
    var h = String(hex).replace("#", "");
    if (h.length === 3) h = h.replace(/(.)/g, "$1$1");
    var n = parseInt(h, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  function compile(gl, type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(s) || "Shader compile failed");
    }
    return s;
  }

  function start(canvas, options) {
    var opts = Object.assign({}, DEFAULTS, options || {});
    opts.colors = Object.assign({}, DEFAULTS.colors, (options && options.colors) || {});

    var gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" }) ||
             canvas.getContext("experimental-webgl");
    if (!gl) return null;

    var prog;
    try {
      prog = gl.createProgram();
      gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    } catch (err) {
      console.warn("[Melody] WebGL background disabled:", err.message);
      return null;
    }
    gl.useProgram(prog);

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    var uRes = gl.getUniformLocation(prog, "uRes");
    var uTime = gl.getUniformLocation(prog, "uTime");
    ["Black", "Indigo", "Blue", "Violet", "Peach"].forEach(function (name) {
      var c = hexToRgb(opts.colors[name.toLowerCase()]);
      gl.uniform3f(gl.getUniformLocation(prog, "u" + name), c[0], c[1], c[2]);
    });

    function resize() {
      var scale = Math.min(window.devicePixelRatio || 1, 1.5) * opts.renderScale;
      var w = Math.max(2, Math.floor(canvas.clientWidth * scale));
      var h = Math.max(2, Math.floor(canvas.clientHeight * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
    }

    var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var timeOffset = (options && typeof options.startTime === "number") ? options.startTime : 8.0;
    var t0 = performance.now();
    var raf = 0, running = false, frozenAt = null;

    function draw(now) {
      var t = frozenAt !== null ? frozenAt : timeOffset + ((now - t0) / 1000) * opts.speed;
      gl.uniform1f(uTime, t);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function loop(now) {
      draw(now);
      raf = running ? requestAnimationFrame(loop) : 0;
    }
    function play() {
      if (running || reduceMotion) return;
      running = true;
      raf = requestAnimationFrame(loop);
    }
    function pause() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }

    window.addEventListener("resize", function () { resize(); if (!running) draw(performance.now()); });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) pause(); else play();
    });

    resize();
    if (reduceMotion) { frozenAt = timeOffset; draw(0); } else { play(); }
    canvas.classList.add("is-ready");

    return {
      play: play,
      pause: pause,
      // freeze on a specific time (handy for screenshots / design comparison)
      setTime: function (t) { frozenAt = t; pause(); draw(0); },
      gl: gl
    };
  }

  global.MelodyBackground = { start: start, defaults: DEFAULTS };
})(window);
