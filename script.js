"use strict";

const WORDS = ["NOTHING", "UNNAMED"];
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const FONT_STACK =
  getComputedStyle(document.documentElement).getPropertyValue("--font").trim() ||
  "system-ui, sans-serif";

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function store(key, value) {
  try { localStorage.setItem(key, value); } catch { /* private mode: ignore */ }
}

function load(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

/* ---------- text scramble ---------- */

const GLYPHS = "NOTHIGUAMED#%&*+=/<>_01";

function scramble(el, to, { duration = 900, glyphs = GLYPHS } = {}) {
  cancelAnimationFrame(el._scrambleRaf);
  if (reduceMotion) {
    el.textContent = to;
    return;
  }
  const from = [...el.textContent];
  const target = [...to];
  const pool = [...glyphs];
  const len = Math.max(from.length, target.length);
  const reveal = Array.from({ length: len }, (_, i) => 0.25 + (i / len) * 0.5 + Math.random() * 0.25);
  const start = performance.now();

  const frame = (now) => {
    const t = (now - start) / duration;
    let out = "";
    for (let i = 0; i < len; i++) {
      if (t >= reveal[i]) out += target[i] ?? "";
      else if (t >= reveal[i] - 0.45) out += pool[(Math.random() * pool.length) | 0];
      else out += from[i] ?? "";
    }
    el.textContent = out;
    if (t < 1) el._scrambleRaf = requestAnimationFrame(frame);
    else el.textContent = to;
  };
  el._scrambleRaf = requestAnimationFrame(frame);
}

/* ---------- hero: particle text NOTHING ⇄ UNNAMED ---------- */

(() => {
  const section = document.getElementById("hero");
  const canvas = document.getElementById("particles");
  const ctx = canvas.getContext("2d");
  const label = document.getElementById("scramble");
  const stat = document.getElementById("pcount");

  const BG = "11,11,10";
  const WORD_COLORS = ["#ecebe7", "#ff4d2e", "#7b8cff", "#ffd166"];
  const TRANSIT = "#7b8cff";
  const MAX_V = 1.6;

  let W = 0;
  let H = 0;
  let size = 2;
  let targets = [[], []];
  let particles = [];
  let moving = new Int32Array(0);
  let current = 0;
  let running = false;
  let visible = true;
  const pointer = { x: -1e4, y: -1e4 };
  const form = document.getElementById("heroForm");
  const input = document.getElementById("heroInput");

  // The words the particles spell. Separate several with "/" to cycle through them on click.
  const MAX_WORDS = 6;
  const MAX_CHARS = 20;
  function parseWords(text) {
    return String(text || "")
      .split(/[/／]/)
      .map((w) => [...w.trim()].slice(0, MAX_CHARS).join(""))
      .filter(Boolean)
      .slice(0, MAX_WORDS);
  }

  function initialWords() {
    const fromUrl = parseWords(new URLSearchParams(location.search).get("text"));
    if (fromUrl.length) return fromUrl;
    try {
      const saved = JSON.parse(load("heroWords") || "null");
      if (Array.isArray(saved)) {
        const words = parseWords(saved.filter((w) => typeof w === "string").join("/"));
        if (words.length) return words;
      }
    } catch { /* ignore bad saved data */ }
    return [...WORDS];
  }

  let words = initialWords();
  const colorOf = (idx) => WORD_COLORS[idx % WORD_COLORS.length];

  // Ways to lay a word out: one line, or two lines when that lets it be larger.
  // Words with spaces break at the space nearest the middle; CJK text can break anywhere;
  // a single Latin word never breaks.
  function layouts(word) {
    const chars = [...word];
    const options = [[word]];
    const spaces = chars.map((c, i) => (/\s/.test(c) ? i : -1)).filter((i) => i > 0);
    if (spaces.length) {
      const mid = chars.length / 2;
      const at = spaces.reduce((a, b) => (Math.abs(b - mid) < Math.abs(a - mid) ? b : a));
      options.push([chars.slice(0, at).join("").trim(), chars.slice(at).join("").trim()]);
    } else if (chars.length >= 4 && !/[A-Za-z0-9]/.test(word)) {
      const at = Math.ceil(chars.length / 2);
      options.push([chars.slice(0, at).join(""), chars.slice(at).join("")]);
    }
    return options;
  }

  function fit(o, lines) {
    const base = 100;
    o.font = `900 ${base}px ${FONT_STACK}`;
    const widest = Math.max(...lines.map((l) => o.measureText(l).width)) || 1;
    const byWidth = (W * 0.88 * base) / widest;
    const byHeight = lines.length === 1 ? Math.min(W * 0.2, H * 0.34) : (H * 0.5) / (lines.length * 1.1);
    return Math.min(byWidth, byHeight);
  }

  function sample(o, word) {
    let lines = [word];
    let fs = 0;
    for (const option of layouts(word)) {
      const size = fit(o, option);
      if (size > fs * 1.15) {
        fs = size;
        lines = option;
      }
    }
    const gap = Math.max(3, Math.round(fs / 38));
    o.clearRect(0, 0, W, H);
    o.font = `900 ${fs}px ${FONT_STACK}`;
    o.textAlign = "center";
    o.textBaseline = "middle";
    o.fillStyle = "#fff";
    const lh = fs * 1.1;
    lines.forEach((line, i) => o.fillText(line, W / 2, H * 0.45 + (i - (lines.length - 1) / 2) * lh));
    const data = o.getImageData(0, 0, W, H).data;
    const pts = [];
    for (let y = 0; y < H; y += gap) {
      for (let x = 0; x < W; x += gap) {
        if (data[(y * W + x) * 4 + 3] > 140) pts.push({ x: x + rand(-0.6, 0.6), y: y + rand(-0.6, 0.6) });
      }
    }
    shuffle(pts);
    pts.size = Math.max(1.4, gap * 0.62);
    return pts;
  }

  function build() {
    const rect = section.getBoundingClientRect();
    W = Math.max(1, Math.round(rect.width));
    H = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const off = document.createElement("canvas");
    off.width = W;
    off.height = H;
    const o = off.getContext("2d", { willReadFrequently: true });
    // A word with no visible ink (only spaces, an unsupported glyph) falls back to "∅".
    targets = words.map((w) => {
      const pts = sample(o, w);
      return pts.length ? pts : sample(o, "∅");
    });
    if (current >= words.length) current = 0;
    size = targets[current].size;

    const n = Math.max(1, ...targets.map((t) => t.length));
    const old = particles;
    particles = Array.from({ length: n }, (_, i) =>
      old[i] || { x: rand(0, W), y: rand(0, H), vx: 0, vy: 0, k: rand(0.006, 0.02), i }
    );
    moving = new Int32Array(n);
    if (stat) stat.textContent = n.toLocaleString("zh-Hant");

    ctx.fillStyle = `rgb(${BG})`;
    ctx.fillRect(0, 0, W, H);
    if (reduceMotion) drawStatic();
  }

  function drawStatic() {
    const t = targets[current];
    ctx.fillStyle = `rgb(${BG})`;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = colorOf(current);
    for (const p of t) ctx.fillRect(p.x, p.y, size, size);
  }

  function step() {
    const t = targets[current];
    const len = t.length;
    if (!len) return;

    ctx.fillStyle = `rgba(${BG},0.3)`;
    ctx.fillRect(0, 0, W, H);

    const R = Math.min(112.5, W * 0.15);
    const R2 = R * R;
    let m = 0;
    ctx.fillStyle = colorOf(current);

    for (let n = 0; n < particles.length; n++) {
      const p = particles[n];
      const tp = t[p.i % len];
      // Inside the cursor circle the pull back to the letter fades out and a soft
      // push eases the particle toward the circle's edge, so it drifts out slowly.
      let pull = 1;
      const dx = p.x - pointer.x;
      const dy = p.y - pointer.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < R2) {
        const d = Math.sqrt(d2) || 1;
        pull = Math.min(Math.max((d - R * 0.8) / (R * 0.2), 0), 1);
        const f = (R - d) * 0.003;
        p.vx += (dx / d) * f;
        p.vy += (dy / d) * f;
      }

      p.vx += (tp.x - p.x) * p.k * pull;
      p.vy += (tp.y - p.y) * p.k * pull;

      if (d2 < R2) {
        // Speed limit inside the circle keeps the parting slow and steady.
        const v2 = p.vx * p.vx + p.vy * p.vy;
        if (v2 > MAX_V * MAX_V) {
          const sc = MAX_V / Math.sqrt(v2);
          p.vx *= sc;
          p.vy *= sc;
        }
      }

      p.vx *= 0.86;
      p.vy *= 0.86;
      p.x += p.vx;
      p.y += p.vy;

      if (p.vx * p.vx + p.vy * p.vy < 0.4) ctx.fillRect(p.x, p.y, size, size);
      else moving[m++] = n;
    }

    ctx.fillStyle = TRANSIT;
    for (let j = 0; j < m; j++) {
      const p = particles[moving[j]];
      ctx.fillRect(p.x, p.y, size, size);
    }
  }

  function loop() {
    if (!running) return;
    step();
    requestAnimationFrame(loop);
  }

  function start() {
    if (running || reduceMotion || !visible || document.hidden) return;
    running = true;
    requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
  }

  function setWord(idx) {
    current = idx;
    size = targets[idx].size;
    scramble(label, words[idx]);
    if (reduceMotion) drawStatic();
    else for (const p of particles) {
      p.vx += rand(-7, 7);
      p.vy += rand(-7, 7);
    }
  }

  section.addEventListener("pointermove", (e) => {
    const r = section.getBoundingClientRect();
    pointer.x = e.clientX - r.left;
    pointer.y = e.clientY - r.top;
  });
  section.addEventListener("pointerleave", () => {
    pointer.x = pointer.y = -1e4;
  });
  section.addEventListener("click", (e) => {
    if (e.target.closest("a, form")) return;
    setWord((current + 1) % words.length);
  });

  let resizeTimer = 0;
  let lastWidth = window.innerWidth;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      // Mobile browsers fire resize when the URL bar hides; only rebuild on real width changes or big height changes.
      const rect = section.getBoundingClientRect();
      if (window.innerWidth === lastWidth && Math.abs(rect.height - H) < 120) return;
      lastWidth = window.innerWidth;
      build();
    }, 200);
  });

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) start();
    else stop();
  }).observe(section);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else start();
  });

  function setWords(list, save) {
    words = list.length ? list : [...WORDS];
    current = 0;
    if (save) store("heroWords", JSON.stringify(words));
    label.setAttribute("aria-label", words.join(" / "));
    input.value = words.join(" / ");
    build();
    setWord(0);
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const list = parseWords(input.value);
    setWords(list.length ? list : [...WORDS], true);
    input.blur();
  });

  document.getElementById("heroReset").addEventListener("click", () => {
    try { localStorage.removeItem("heroWords"); } catch { /* ignore */ }
    setWords([...WORDS], false);
  });

  input.value = words.join(" / ");
  label.textContent = words[0];
  label.setAttribute("aria-label", words.join(" / "));

  if (window.matchMedia("(pointer: coarse)").matches) {
    document.querySelector(".hero .hint").textContent = "劃過去，點一下";
  }

  build();
  start();
})();

/* ---------- reveal on scroll ---------- */

(() => {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add("in");
        e.target.dispatchEvent(new CustomEvent("revealed"));
        io.unobserve(e.target);
      }
    },
    { threshold: 0.15 }
  );
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
})();

/* ---------- 01 flip tiles ---------- */

(() => {
  const row = document.getElementById("flipRow");
  const [a, b] = WORDS.map((w) => [...w]);

  const tiles = a.map((front, i) => {
    const back = b[i];
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "tile";
    tile.setAttribute("aria-label", `${front} 翻成 ${back}`);
    tile.innerHTML =
      `<span class="card">` +
      `<span class="face front${front === "N" ? " is-n" : ""}">${front}</span>` +
      `<span class="face back${back === "N" ? " is-n" : ""}">${back}</span>` +
      `</span>`;

    tile.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse") return;
      tile._entered = performance.now();
      tile.classList.toggle("flipped");
    });
    tile.addEventListener("click", () => {
      // A mouse sweep already flipped it on enter; don't flip it straight back.
      if (performance.now() - (tile._entered || 0) < 500) return;
      tile.classList.toggle("flipped");
    });
    row.append(tile);
    return tile;
  });

  let demo = [];
  const cancelDemo = () => { demo.forEach(clearTimeout); demo = []; };

  function wave(on) {
    tiles.forEach((t, i) => setTimeout(() => t.classList.toggle("flipped", on), i * 70));
  }

  row.addEventListener("pointerdown", cancelDemo);
  row.addEventListener("pointerover", cancelDemo);

  let allFlipped = false;
  document.getElementById("flipAll").addEventListener("click", () => {
    cancelDemo();
    allFlipped = !tiles.every((t) => t.classList.contains("flipped"));
    wave(allFlipped);
  });

  document.getElementById("flip").addEventListener(
    "revealed",
    () => {
      if (reduceMotion) return;
      demo = [setTimeout(() => wave(true), 500), setTimeout(() => wave(false), 2000)];
    },
    { once: true }
  );
})();

/* ---------- 02 spotlight ---------- */

(() => {
  const spot = document.getElementById("spot");
  let tx = 0.5;
  let ty = 0.5;
  let x = 0.5;
  let y = 0.5;
  let r = 0;
  let hover = false;
  let running = false;
  const t0 = performance.now();

  function aim(e) {
    const b = spot.getBoundingClientRect();
    tx = (e.clientX - b.left) / b.width;
    ty = (e.clientY - b.top) / b.height;
    hover = true;
  }

  spot.addEventListener("pointermove", aim);
  spot.addEventListener("pointerdown", aim);
  spot.addEventListener("pointerleave", () => { hover = false; });

  function frame(now) {
    if (!running) return;
    const w = spot.clientWidth;
    if (!hover && !reduceMotion) {
      const t = (now - t0) / 1000;
      tx = 0.5 + Math.sin(t * 0.7) * 0.38;
      ty = 0.5 + Math.sin(t * 1.3) * 0.3;
    }
    const tr = hover ? w * 0.16 + 40 : w * 0.08 + 24;
    const ease = reduceMotion ? 1 : 0.16;
    x += (tx - x) * ease;
    y += (ty - y) * ease;
    r += (tr - r) * (reduceMotion ? 1 : 0.1);
    spot.style.setProperty("--x", `${(x * 100).toFixed(2)}%`);
    spot.style.setProperty("--y", `${(y * 100).toFixed(2)}%`);
    spot.style.setProperty("--r", `${r.toFixed(1)}px`);
    requestAnimationFrame(frame);
  }

  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !running) {
      running = true;
      requestAnimationFrame(frame);
    } else if (!entry.isIntersecting) {
      running = false;
    }
  }).observe(spot);
})();

/* ---------- marquee bands ---------- */

document.querySelectorAll(".band .track").forEach((track, i) => {
  const unit = i ? "UNNAMED ✳ 沒有名字 ✳ NOTHING ✳ 什麼都沒有 ✳ " : "NOTHING ● UNNAMED ● NOTHING ● UNNAMED ● ";
  const span = `<span>${unit.repeat(4)}</span>`;
  track.innerHTML = span + span;
});

/* ---------- 03 name the nothing ---------- */

(() => {
  const out = document.getElementById("nameOut");
  const form = document.getElementById("nameForm");
  const input = document.getElementById("nameInput");
  const list = document.getElementById("namedList");
  const countEl = document.getElementById("namedCount");
  const MAX = 24;

  const CHARS = [..."無名空白霧隙默影寂淡零虛微遠未某夜灰浮缺靜餘幽渺螢塵朔晦"];
  const ADJ = ["很安靜的", "還沒醒的", "被遺忘的", "剛出生的", "透明的", "有點冷的", "沒人看見的", "幾乎不存在的"];
  const NOUN = ["什麼", "東西", "地方", "下午", "念頭", "房間", "聲音"];
  const VOID = ["虛無", "空白", "沉默", "缺口", "未知"];
  const LATIN_A = ["Nul", "Vo", "Ne", "Um", "Ae", "Lo", "Mi", "Ish", "Oon"];
  const LATIN_B = ["ra", "th", "on", "il", "um", "en", "ma", "ve"];

  const templates = [
    () => pick(CHARS) + pick(CHARS),
    () => pick(CHARS) + pick(CHARS) + pick(CHARS),
    () => `第 ${Math.floor(rand(1, 1000))} 號${pick(VOID)}`,
    () => `一個${pick(ADJ)}${pick(NOUN)}`,
    () => pick(LATIN_A) + pick(LATIN_B) + pick(["", "a", "is", "o", "e"]),
  ];

  let named = [];
  try {
    named = JSON.parse(load("named") || "[]").filter((s) => typeof s === "string").slice(0, MAX);
  } catch { named = []; }

  function render() {
    list.replaceChildren(
      ...named.map((name) => {
        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = name;
        btn.title = "還回去";
        btn.addEventListener("click", () => {
          named = named.filter((n) => n !== name);
          save();
          render();
        });
        li.append(btn);
        return li;
      })
    );
    countEl.textContent = named.length
      ? `取了 ${named.length} 個名字。點一下可以還回去。`
      : "還沒有名字。";
  }

  function save() {
    store("named", JSON.stringify(named));
    document.dispatchEvent(new CustomEvent("named-change"));
  }

  function give(name) {
    name = name.trim().slice(0, 24) || pick(templates)();
    scramble(out, name, { duration: 1000, glyphs: "無名空白虛░▒▓NOTHINGUAMED" });
    document.title = `${name} · unnamed`;
    named = [name, ...named.filter((n) => n !== name)].slice(0, MAX);
    save();
    render();
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    give(input.value);
    input.value = "";
  });

  document.getElementById("nameRandom").addEventListener("click", () => give(""));

  if (named[0]) out.textContent = named[0];
  render();
})();

/* ---------- 04 doing nothing ---------- */

(() => {
  const box = document.getElementById("idle");
  const timeEl = document.getElementById("idleTime");
  const msgEl = document.getElementById("idleMsg");
  const bestEl = document.getElementById("idleBest");
  const root = document.documentElement;

  const MESSAGES = [
    [0, "別動。"],
    [3, "很好，繼續。"],
    [10, "你什麼都沒在做。"],
    [20, "呼吸可以，其他不行。"],
    [30, "畫面開始暗下來了。"],
    [45, "你正在變成 NOTHING。"],
    [60, "你已經 UNNAMED 了。"],
    [120, "……"],
  ];

  let last = performance.now();
  let best = Number(load("idleBest")) || 0;

  const fmt = (ms) => {
    const s = ms / 1000;
    const m = Math.floor(s / 60);
    const sec = Math.floor((s % 60) * 10) / 10;
    return `${String(m).padStart(2, "0")}:${sec.toFixed(1).padStart(4, "0")}`;
  };

  function wake() {
    const idle = performance.now() - last;
    if (idle > best) {
      best = idle;
      store("idleBest", String(Math.round(best)));
      bestEl.textContent = fmt(best);
    }
    last = performance.now();
  }

  for (const type of ["pointermove", "pointerdown", "keydown", "wheel", "touchstart", "scroll"]) {
    window.addEventListener(type, wake, { passive: true });
  }

  bestEl.textContent = fmt(best);

  let lastMsg = "";
  setInterval(() => {
    const idle = performance.now() - last;
    const s = idle / 1000;
    timeEl.textContent = fmt(idle);
    let msg = MESSAGES[0][1];
    for (const [at, text] of MESSAGES) if (s >= at) msg = text;
    if (msg !== lastMsg) {
      msgEl.textContent = msg;
      lastMsg = msg;
    }
    box.classList.toggle("deep", s >= 10);
    root.style.setProperty("--dim", Math.min(Math.max((s - 30) / 30, 0), 1) * 0.65);
  }, 100);
})();

/* ---------- 05 the button that does nothing ---------- */

(() => {
  const button = document.getElementById("count");
  const text = document.getElementById("countText");
  let count = Number(load("count")) || 0;

  const render = () => {
    button.textContent = count;
    text.textContent = count;
  };

  function poof() {
    if (reduceMotion) return;
    const r = button.getBoundingClientRect();
    const s = document.createElement("span");
    s.className = "poof";
    s.textContent = pick(["nothing", "什麼都沒有", "unnamed", "……", "沒事", "∅"]);
    s.style.left = `${r.left + r.width / 2 + rand(-30, 30)}px`;
    s.style.top = `${r.top + rand(0, r.height * 0.4)}px`;
    s.style.setProperty("--dx", `${rand(-90, 90)}px`);
    s.addEventListener("animationend", () => s.remove());
    document.body.append(s);
  }

  // Easter egg: whenever the count contains "67" (67, 167, 670…), SIX SEVEN.
  const six7 = document.getElementById("six7");
  const rain = six7.querySelector(".six7-rain");
  let six7Timer = 0;
  let audio = null;

  function dootDoot() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const now = audio.currentTime;
      [[0, 392], [0.18, 523.25]].forEach(([at, freq]) => {
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = "square";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, now + at);
        gain.gain.exponentialRampToValueAtTime(0.05, now + at + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.14);
        osc.connect(gain).connect(audio.destination);
        osc.start(now + at);
        osc.stop(now + at + 0.16);
      });
    } catch { /* no audio: the visuals still play */ }
  }

  function sixSeven() {
    clearTimeout(six7Timer);
    six7.classList.remove("out");
    six7.hidden = false;
    button.classList.add("six7-btn");
    dootDoot();

    if (!reduceMotion) {
      rain.replaceChildren(
        ...Array.from({ length: 28 }, () => {
          const s = document.createElement("span");
          s.textContent = "67";
          s.style.left = `${rand(0, 96)}%`;
          s.style.fontSize = `${rand(1.2, 4).toFixed(2)}rem`;
          s.style.color = pick(["#ff4d2e", "#ffd166", "#ecebe7", "#7b8cff"]);
          s.style.animationDuration = `${rand(1.4, 2.8).toFixed(2)}s`;
          s.style.animationDelay = `${rand(0, 0.9).toFixed(2)}s`;
          s.style.setProperty("--rot", `${rand(-260, 260).toFixed(0)}deg`);
          return s;
        })
      );
    }

    six7Timer = setTimeout(() => {
      six7.classList.add("out");
      button.classList.remove("six7-btn");
      six7Timer = setTimeout(() => {
        six7.hidden = true;
        rain.replaceChildren();
      }, 400);
    }, 3000);
  }

  document.addEventListener("six7", sixSeven);

  button.addEventListener("click", () => {
    count += 1;
    store("count", count);
    render();
    if (String(count).includes("67")) sixSeven();
    else poof();
  });

  render();
})();

/* ---------- 06 daily nothing forecast ---------- */

(() => {
  // Seeded by today's local date, so everyone gets the same forecast all day.
  function mulberry32(a) {
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const today = new Date();
  const y = today.getFullYear();
  const m = today.getMonth() + 1;
  const d = today.getDate();
  const r = mulberry32(y * 10000 + m * 100 + d);
  const draw = (list, n) => {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, n);
  };

  const WEATHER = [
    "零星的沒有名字",
    "局部多雲，雲也沒有名字",
    "偶有一陣什麼",
    "大片空白，能見度良好",
    "濃霧，看不清自己",
    "晴，萬里無物",
    "微量的念頭，稍後轉為沉默",
    "陣發性想不起來",
    "短暫的意義，很快就散了",
    "無風，連風都沒有",
    "有一點點東西，不用擔心",
    "安靜到可以聽見空白",
  ];
  const GOOD = ["發呆", "取名", "看天花板", "按那個按鈕", "什麼都不做", "寫信給虛無", "忘記一件事", "往下捲到底"];
  const BAD = ["解釋", "急著命名", "秒回訊息", "找意義", "想太多", "太認真"];

  const index = Math.floor(r() * 101);
  const slots = ["上午", "中午", "下午", "深夜"];
  const weather = draw(WEATHER, slots.length);
  const chances = slots.map(() => Math.floor(r() * 100));
  const [good1, good2] = draw(GOOD, 2);
  const [bad] = draw(BAD, 1);

  const list = document.getElementById("fcList");
  list.replaceChildren(
    ...slots.map((slot, i) => {
      const li = document.createElement("li");
      const time = document.createElement("span");
      time.className = "fc-time";
      time.textContent = slot;
      const text = document.createElement("span");
      text.textContent = weather[i];
      const bar = document.createElement("span");
      bar.className = "fc-bar";
      const track = document.createElement("span");
      track.className = "fc-track";
      const fill = document.createElement("i");
      fill.style.width = `${chances[i]}%`;
      track.append(fill);
      bar.append(track, `降名機率 ${chances[i]}%`);
      li.append(time, text, bar);
      return li;
    })
  );

  const advice = document.getElementById("fcAdvice");
  advice.innerHTML = `<b>宜</b>　${good1}、${good2}<br><b>忌</b>　${bad}`;
  document.getElementById("fcDate").textContent = `${y} 年 ${m} 月 ${d} 日。明天會換。`;

  const indexEl = document.getElementById("fcIndex");
  indexEl.textContent = index;
  document.getElementById("forecast").addEventListener(
    "revealed",
    () => {
      if (reduceMotion) return;
      const start = performance.now();
      const tick = (now) => {
        const t = Math.min((now - start) / 1200, 1);
        indexEl.textContent = Math.round(index * (1 - (1 - t) ** 3));
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    },
    { once: true }
  );
})();

/* ---------- 07 black hole ---------- */

(() => {
  const box = document.getElementById("bh");
  const canvas = document.getElementById("bhCanvas");
  const ctx = canvas.getContext("2d");
  const countEl = document.getElementById("bhCount");

  const THINGS = [
    "名字", "意義", "星期一", "煩惱", "作業", "未讀", "待辦", "截止日", "昨天", "密碼",
    "NOTHING", "UNNAMED", "鬧鐘", "雜念", "尷尬", "廣告", "bug", "嗯", "？", "會議",
  ];
  const COLORS = ["#ecebe7", "#ecebe7", "#ecebe7", "#ff4d2e", "#7b8cff", "#ffd166"];
  const GM = 1250;
  const BASE_R = 26;

  let W = 0;
  let H = 0;
  let running = false;
  let last = 0;
  let spawnAt = 0;
  let spin = 0;
  let swallowed = Number(load("swallowed")) || 0;
  const hole = { x: 0, y: 0, r: BASE_R };
  const bodies = [];
  let drag = null;

  countEl.textContent = swallowed;

  function resize() {
    const r = box.getBoundingClientRect();
    W = r.width;
    H = r.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!hole.x) {
      hole.x = W / 2;
      hole.y = H / 2;
    }
    hole.x = Math.min(hole.x, W);
    hole.y = Math.min(hole.y, H);
    if (!running) frame(performance.now());
  }

  function spawn(x, y, text) {
    const custom = text !== undefined;
    if (x === undefined) {
      // Random words drift in from beyond the edges; your own words start just inside one, so you see them go.
      const out = custom ? -24 : 30;
      const side = Math.floor(Math.random() * 4);
      x = side === 0 ? -out : side === 1 ? W + out : rand(W * 0.1, W * 0.9);
      y = side === 2 ? -out : side === 3 ? H + out : rand(H * 0.1, H * 0.9);
    }
    const dx = hole.x - x;
    const dy = hole.y - y;
    const d = Math.hypot(dx, dy) || 1;
    const v = (custom ? rand(0.35, 0.6) : rand(0.5, 0.9)) * Math.sqrt(GM / d);
    const pull = custom ? 1.3 : 0.8;
    const dir = Math.random() < 0.5 ? 1 : -1;
    bodies.push({
      x,
      y,
      vx: (-dy / d) * v * dir + (dx / d) * pull,
      vy: (dx / d) * v * dir + (dy / d) * pull,
      text: custom ? text : pick(THINGS),
      size: custom ? rand(22, 30) : rand(14, 24),
      color: custom ? "#ffd166" : pick(COLORS),
      custom,
      dying: 0,
    });
    if (bodies.length > 45) bodies.splice(bodies.findIndex((b) => !b.custom), 1);
  }

  function drawHole() {
    const { x, y, r } = hole;
    const glow = ctx.createRadialGradient(x, y, r * 0.9, x, y, r * 3.2);
    glow.addColorStop(0, "rgba(255,209,102,0.85)");
    glow.addColorStop(0.18, "rgba(255,77,46,0.45)");
    glow.addColorStop(0.55, "rgba(123,140,255,0.1)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Accretion disk, tilted and slowly wobbling.
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.35 + Math.sin(spin) * 0.06);
    for (const [rx, ry, a, lw] of [[2.6, 0.5, 0.55, 3], [2.0, 0.38, 0.8, 2]]) {
      ctx.strokeStyle = `rgba(255,${a > 0.6 ? 209 : 120},${a > 0.6 ? 102 : 60},${a})`;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * rx, r * ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,243,196,0.7)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.04, 0, Math.PI * 2);
    ctx.stroke();
  }

  function frame(now) {
    const dt = Math.min((now - last) / 16.7, 3) || 1;
    last = now;
    spin += 0.02 * dt;
    ctx.clearRect(0, 0, W, H);

    if (running && !reduceMotion && now > spawnAt) {
      spawn();
      spawnAt = now + rand(700, 1300);
    }

    // Hawking radiation: the hole slowly shrinks back when it isn't fed.
    hole.r += (BASE_R - hole.r) * 0.0015 * dt;

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = bodies.length - 1; i >= 0; i--) {
      const b = bodies[i];
      let dx = hole.x - b.x;
      let dy = hole.y - b.y;
      const d = Math.hypot(dx, dy) || 1;

      if (b.dying) {
        b.dying -= dt;
        b.x += dx * 0.18 * dt;
        b.y += dy * 0.18 * dt;
        if (b.dying <= 0) {
          bodies.splice(i, 1);
          swallowed += 1;
          countEl.textContent = swallowed;
          store("swallowed", swallowed);
          hole.r = Math.min(hole.r + 1.6, 72);
          if (b.custom) announce(b.text);
          continue;
        }
      } else {
        const a = (GM / (d * d)) * dt;
        b.vx += (dx / d) * a;
        b.vy += (dy / d) * a;
        b.vx *= 1 - 0.006 * dt;
        b.vy *= 1 - 0.006 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (d < hole.r * 1.1) b.dying = 18;
        if (b.x < -W || b.x > W * 2 || b.y < -H || b.y > H * 2) {
          bodies.splice(i, 1);
          continue;
        }
      }

      // Spaghettification: stretch along the line to the hole as it gets close.
      dx = hole.x - b.x;
      dy = hole.y - b.y;
      const dist = Math.hypot(dx, dy) || 1;
      const stretch = Math.min((hole.r * 2.2) / dist, 3);
      const angle = Math.atan2(dy, dx);
      ctx.save();
      ctx.globalAlpha = b.dying ? Math.max(b.dying / 18, 0) : 1;
      ctx.translate(b.x, b.y);
      ctx.rotate(angle);
      ctx.scale(1 + stretch, 1 / (1 + stretch * 0.6));
      ctx.rotate(-angle);
      ctx.font = `700 ${b.size}px ${FONT_STACK}`;
      ctx.fillStyle = b.color;
      ctx.fillText(b.text, 0, 0);
      ctx.restore();
    }

    drawHole();
    if (running) requestAnimationFrame(frame);
  }

  const msgEl = document.getElementById("bhMsg");
  const eaten = [];
  let msgTimer = 0;

  function announce(word) {
    eaten.push(word);
    clearTimeout(msgTimer);
    // Gather words swallowed close together into one line.
    msgTimer = setTimeout(() => {
      const list = eaten.splice(0);
      msgEl.replaceChildren(
        ...list.flatMap((w, i) => {
          const b = document.createElement("b");
          b.textContent = `「${w}」`;
          return i ? ["、", b] : [b];
        }),
        list.length > 1 ? "都沒了。" : "沒了。"
      );
    }, 350);
  }

  document.getElementById("bhForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("bhInput");
    const words = input.value
      .split(/[/／]/)
      .map((w) => [...w.trim()].slice(0, 16).join(""))
      .filter(Boolean)
      .slice(0, 8);
    if (!words.length) {
      input.focus();
      return;
    }
    input.value = "";
    words.forEach((w, i) => setTimeout(() => spawn(undefined, undefined, w), i * 280));
    msgEl.textContent = words.length > 1 ? `丟了 ${words.length} 個。` : `「${words[0]}」掉下去了。`;
  });

  function local(e) {
    const r = box.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  box.addEventListener("pointerdown", (e) => {
    const [x, y] = local(e);
    if (Math.hypot(x - hole.x, y - hole.y) < Math.max(hole.r * 2, 40)) {
      drag = { dx: hole.x - x, dy: hole.y - y };
      box.setPointerCapture(e.pointerId);
      box.style.cursor = "grabbing";
    } else {
      spawn(x, y);
      if (!running) frame(performance.now());
    }
  });
  box.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const [x, y] = local(e);
    hole.x = Math.min(Math.max(x + drag.dx, 0), W);
    hole.y = Math.min(Math.max(y + drag.dy, 0), H);
  });
  const endDrag = () => {
    drag = null;
    box.style.cursor = "";
  };
  box.addEventListener("pointerup", endDrag);
  box.addEventListener("pointercancel", endDrag);

  new ResizeObserver(resize).observe(box);
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    } else if (!entry.isIntersecting) {
      running = false;
    }
  }).observe(box);
})();

/* ---------- 08 letters to the void ---------- */

(() => {
  const form = document.getElementById("letterForm");
  const text = document.getElementById("letterText");
  const fly = document.getElementById("letterFly");
  const note = document.getElementById("letterNote");
  let sent = Number(load("lettersSent")) || 0;
  let clearTimer = 0;

  const describe = () => {
    note.textContent = sent
      ? `寄了 ${sent} 封。沒有回信。`
      : "寫的東西不會被留下。";
  };

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const content = text.value;
    if (!content.trim()) {
      text.focus();
      return;
    }
    sent += 1;
    store("lettersSent", sent);
    text.value = "";
    note.textContent = "寄出了。";
    setTimeout(describe, 2200);
    if (reduceMotion) return;

    clearTimeout(clearTimer);
    fly.replaceChildren(
      ...[...content].map((ch) => {
        if (ch === "\n") return document.createElement("br");
        const s = document.createElement("span");
        s.textContent = ch;
        return s;
      })
    );
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        fly.querySelectorAll("span").forEach((s, i) => {
          s.style.transitionDelay = `${Math.min(i * 12, 700) + rand(0, 200)}ms`;
          s.style.transform =
            `translate(${rand(-70, 70)}px, ${rand(-240, -90)}px) rotate(${rand(-120, 120)}deg) scale(${rand(0.3, 0.8)})`;
          s.style.opacity = "0";
          s.style.filter = "blur(2px)";
        });
      })
    );
    clearTimer = setTimeout(() => fly.replaceChildren(), 3400);
  });

  describe();
})();

/* ---------- 09 the last you ---------- */

(() => {
  const lastEl = document.getElementById("ghostLast");
  const nowEl = document.getElementById("ghostNow");
  const replayBtn = document.getElementById("ghostReplay");
  const PX_PER_M = 3779.5; // 96 CSS px per inch
  const CAT_M = 0.46;
  const fine = window.matchMedia("(pointer: fine)").matches;

  let previous = null;
  let meta = null;
  try {
    previous = JSON.parse(load("ghostPath") || "null");
    meta = JSON.parse(load("ghostMeta") || "null");
  } catch { /* ignore bad saved data */ }

  const path = [];
  const t0 = performance.now();
  let dist = 0;
  let lastPoint = null;
  let lastSample = 0;

  window.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const x = e.pageX;
    const y = e.pageY;
    if (lastPoint) dist += Math.hypot(x - lastPoint[0], y - lastPoint[1]);
    lastPoint = [x, y];
    const now = performance.now();
    if (now - lastSample >= 80) {
      path.push([Math.round(now - t0), +(x / document.documentElement.clientWidth).toFixed(4), Math.round(y)]);
      if (path.length > 1200) path.shift();
      lastSample = now;
    }
  }, { passive: true });

  function save() {
    if (path.length < 10) return;
    store("ghostPath", JSON.stringify(path));
    store("ghostMeta", JSON.stringify({ d: Math.round(dist), t: Math.round(performance.now() - t0), at: Date.now() }));
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });
  window.addEventListener("pagehide", save);

  setInterval(() => { nowEl.textContent = (dist / PX_PER_M).toFixed(2); }, 500);

  if (!fine) {
    lastEl.textContent = "要用滑鼠。";
    return;
  }

  const valid = Array.isArray(previous) && previous.length >= 10 && meta && typeof meta.d === "number";
  if (!valid) return;

  const meters = meta.d / PX_PER_M;
  const secs = Math.round((meta.t || 0) / 1000);
  const when = new Date(meta.at || Date.now()).toLocaleDateString("zh-Hant", { month: "long", day: "numeric" });
  const strong = (s) => {
    const el = document.createElement("strong");
    el.textContent = s;
    return el;
  };
  lastEl.replaceChildren(
    `上一次（${when}）：待了 `,
    strong(secs >= 60 ? `${Math.floor(secs / 60)} 分 ${secs % 60} 秒` : `${secs} 秒`),
    "，走了 ",
    strong(meters.toFixed(2)),
    ` 公尺，大約 ${Math.max(1, Math.round(meters / CAT_M))} 隻貓那麼長。`
  );
  replayBtn.hidden = false;

  let playing = false;
  function replay() {
    if (playing) return;
    playing = true;
    const pts = [];
    let t = 0;
    previous.forEach((p, i) => {
      if (i) t += Math.min(Math.max(p[0] - previous[i - 1][0], 0), 1200);
      pts.push([t, p[1], p[2]]);
    });
    const dot = document.createElement("div");
    dot.className = "ghost-dot";
    document.body.append(dot);
    const w = document.documentElement.clientWidth;
    const start = performance.now();
    let i = 0;
    const step = (now) => {
      const el = now - start;
      while (i < pts.length - 1 && pts[i + 1][0] <= el) i++;
      if (i >= pts.length - 1) {
        dot.style.opacity = "0";
        setTimeout(() => {
          dot.remove();
          playing = false;
        }, 900);
        return;
      }
      const [ta, xa, ya] = pts[i];
      const [tb, xb, yb] = pts[i + 1];
      const k = (el - ta) / (tb - ta || 1);
      dot.style.left = `${(xa + (xb - xa) * k) * w}px`;
      dot.style.top = `${ya + (yb - ya) * k}px`;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  replayBtn.addEventListener("click", replay);
  if (!reduceMotion) setTimeout(replay, 1500);
})();

/* ---------- the abyss ---------- */

(() => {
  const abyss = document.getElementById("abyss");
  const msg = document.getElementById("abyssMsg");
  const depthEl = document.getElementById("abyssDepth");
  const endEl = document.getElementById("abyssEnd");
  const countEl = document.getElementById("abyssCount");
  const MAX_DEPTH = 11000;
  const MESSAGES = [
    [0, "往下捲。"],
    [0.1, "這裡開始沒有東西了。"],
    [0.22, "真的沒有。"],
    [0.34, "你還在捲。"],
    [0.46, "一半了。一半的什麼都沒有。"],
    [0.58, "光線到不了這裡。"],
    [0.7, "有東西在看你嗎？沒有。"],
    [0.82, "快到了。到什麼？"],
    [0.94, "到底了。這裡什麼都沒有。"],
  ];

  let count = Number(load("abyssCount")) || 0;
  let counted = false;
  let lastMsg = "";
  let queued = false;

  function update() {
    queued = false;
    const r = abyss.getBoundingClientRect();
    const total = r.height - window.innerHeight;
    const p = Math.min(Math.max(-r.top / total, 0), 1);
    const bottom = p >= 0.94;
    depthEl.textContent =
      Math.round(p * MAX_DEPTH).toLocaleString("zh-Hant") + (bottom ? "（跟馬里亞納海溝差不多深）" : "");
    let text = MESSAGES[0][1];
    for (const [at, t] of MESSAGES) if (p >= at) text = t;
    if (text !== lastMsg) {
      msg.textContent = text;
      lastMsg = text;
    }
    msg.style.opacity = String(1 - Math.sin(p * Math.PI) * 0.45);
    if (bottom && !counted) {
      counted = true;
      count += 1;
      store("abyssCount", count);
    }
    if (p < 0.5) counted = false;
    countEl.textContent = count;
    endEl.hidden = !bottom;
  }

  // Landing at the bottom on load (the browser restoring scroll) doesn't count as a visit.
  const r0 = abyss.getBoundingClientRect();
  if (-r0.top / (r0.height - window.innerHeight) >= 0.94) counted = true;

  window.addEventListener("scroll", () => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(update);
    }
  }, { passive: true });
  update();
})();

/* ---------- hidden things ---------- */

(() => {
  const blackoutEl = document.getElementById("blackout");
  let blackoutTimer = 0;

  function blackout() {
    clearTimeout(blackoutTimer);
    blackoutEl.classList.add("on");
    blackoutTimer = setTimeout(() => blackoutEl.classList.remove("on"), 2600);
  }

  function unname() {
    document.querySelectorAll(".label").forEach((el) => {
      if (!el.dataset.orig) el.dataset.orig = el.textContent;
      scramble(el, "（未命名）", { glyphs: "無名空白虛░▒▓NOTHINGUAMED" });
      setTimeout(() => scramble(el, el.dataset.orig), 3000);
    });
  }

  // Type "nothing" or "unnamed" anywhere outside a text box.
  let typed = "";
  window.addEventListener("keydown", (e) => {
    if (e.target instanceof Element && e.target.closest("input, textarea")) return;
    if (e.key.length !== 1) return;
    typed = (typed + e.key.toLowerCase()).slice(-12);
    if (typed.endsWith("nothing")) {
      typed = "";
      blackout();
    } else if (typed.endsWith("unnamed")) {
      typed = "";
      unname();
    }
  });

  // The tab goes empty while you're away.
  let title = "";
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      title = document.title;
      document.title = "（什麼都沒有）";
    } else if (title) {
      document.title = title;
    }
  });

  window.nothing = () => {
    blackout();
    return undefined;
  };
  console.log("%cNOTHING ≈ UNNAMED", "font: 900 28px system-ui, sans-serif; color: #ff4d2e;");
  console.log("這裡也什麼都沒有。\n輸入 nothing()");
})();

/* ---------- 10 gacha of nothing ---------- */

(() => {
  const card = document.getElementById("gcard");
  const rarEl = document.getElementById("gRar");
  const nameEl = document.getElementById("gName");
  const descEl = document.getElementById("gDesc");
  const statEl = document.getElementById("gStat");
  const book = document.getElementById("gBook");
  const button = document.getElementById("gDraw");

  const RARITY = { N: "普通", R: "稀有", SR: "很稀有", SSR: "傳說" };
  const POOL = [
    { id: "blank", r: "N", w: 18, name: "空白", desc: "就是空白。" },
    { id: "none", r: "N", w: 18, name: "什麼都沒有", desc: "真的沒有。" },
    { id: "air", r: "N", w: 17, name: "一點空氣", desc: "吸一口就沒了。" },
    { id: "quiet", r: "N", w: 17, name: "安靜", desc: "聽不到。" },
    { id: "white", r: "R", w: 8, name: "很白的空白", desc: "比空白更白。" },
    { id: "silence", r: "R", w: 7, name: "剛好的沉默", desc: "不長不短。" },
    { id: "yesterday", r: "R", w: 7, name: "昨天", desc: "已經過去了。" },
    { id: "forgot", r: "SR", w: 3.5, name: "忘掉的名字", desc: "想不起來。" },
    { id: "3pm", r: "SR", w: 3.5, name: "下午三點", desc: "最空的時候。" },
    { id: "shiny", r: "SSR", w: 1, name: "發光的什麼都沒有", desc: "很亮，但什麼都沒有。" },
  ];
  const total = POOL.reduce((s, p) => s + p.w, 0);

  let got = {};
  try {
    got = JSON.parse(load("gacha") || "{}") || {};
  } catch { got = {}; }
  let pulls = Object.values(got).reduce((s, n) => s + (Number(n) || 0), 0);

  function roll() {
    let x = Math.random() * total;
    for (const p of POOL) {
      x -= p.w;
      if (x < 0) return p;
    }
    return POOL[0];
  }

  function renderBook() {
    const seen = POOL.filter((p) => got[p.id]).length;
    statEl.textContent = pulls ? `抽了 ${pulls} 次。收集 ${seen} / ${POOL.length}。` : "抽了也只會是空的。";
    book.replaceChildren(
      ...POOL.map((p) => {
        const li = document.createElement("li");
        if (got[p.id]) {
          li.dataset.r = p.r;
          li.textContent = `${p.name} ×${got[p.id]}`;
        } else {
          li.className = "unseen";
          li.textContent = "？？？";
        }
        return li;
      })
    );
  }

  function show(p) {
    card.dataset.r = p.r;
    rarEl.textContent = `${p.r}・${RARITY[p.r]}`;
    nameEl.textContent = p.name;
    descEl.textContent = p.desc;
    card.classList.add("show");
  }

  button.addEventListener("click", () => {
    const p = roll();
    got[p.id] = (got[p.id] || 0) + 1;
    pulls += 1;
    store("gacha", JSON.stringify(got));
    renderBook();
    if (card.classList.contains("show") && !reduceMotion) {
      card.classList.remove("show");
      button.disabled = true;
      setTimeout(() => {
        show(p);
        button.disabled = false;
      }, 380);
    } else {
      show(p);
    }
  });

  renderBook();
})();

/* ---------- 11 a drawing pad that forgets ---------- */

(() => {
  const pad = document.getElementById("pad");
  const canvas = document.getElementById("padCanvas");
  const ctx = canvas.getContext("2d");
  const note = document.getElementById("padNote");
  const LIFE = 3200;
  const strokes = [];
  let current = null;
  let count = 0;
  let running = false;
  let W = 0;
  let H = 0;

  function resize() {
    const r = pad.getBoundingClientRect();
    W = r.width;
    H = r.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const at = (e) => {
    const r = pad.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top, performance.now()];
  };

  pad.addEventListener("pointerdown", (e) => {
    pad.setPointerCapture(e.pointerId);
    current = [at(e)];
    strokes.push(current);
    count += 1;
    note.textContent = `畫了 ${count} 筆。`;
    start();
  });
  pad.addEventListener("pointermove", (e) => {
    if (current) current.push(at(e));
  });
  const end = () => {
    if (!current) return;
    current = null;
    setTimeout(() => {
      if (!strokes.length) note.textContent = `畫了 ${count} 筆。都不見了。`;
    }, LIFE + 100);
  };
  pad.addEventListener("pointerup", end);
  pad.addEventListener("pointercancel", end);

  function frame() {
    const now = performance.now();
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let s = strokes.length - 1; s >= 0; s--) {
      const pts = strokes[s];
      if (pts !== current && now - pts[pts.length - 1][2] > LIFE) {
        strokes.splice(s, 1);
        continue;
      }
      if (pts.length === 1) pts.push([pts[0][0] + 0.1, pts[0][1], pts[0][2]]);
      for (let i = 1; i < pts.length; i++) {
        const a = 1 - (now - pts[i][2]) / LIFE;
        if (a <= 0) continue;
        ctx.strokeStyle = `rgba(236,235,231,${a.toFixed(3)})`;
        ctx.lineWidth = 2 + a * 3;
        ctx.beginPath();
        ctx.moveTo(pts[i - 1][0], pts[i - 1][1]);
        ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();
      }
    }
    if (strokes.length) requestAnimationFrame(frame);
    else running = false;
  }

  function start() {
    if (running) return;
    running = true;
    requestAnimationFrame(frame);
  }

  new ResizeObserver(resize).observe(pad);
})();

/* ---------- 12 your stars ---------- */

(() => {
  const sky = document.getElementById("sky");
  const canvas = document.getElementById("skyCanvas");
  const ctx = canvas.getContext("2d");
  const note = document.getElementById("skyNote");
  let W = 0;
  let H = 0;
  let running = false;
  let names = [];
  let loaded = false;
  const born = new Map();
  const dust = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), r: rand(0.3, 1.1), p: rand(0, 6.28) }));
  const pointer = { x: -1e4, y: -1e4 };

  // Same name, same place in the sky.
  function hash(str, seed) {
    let h = 2166136261 ^ seed;
    for (const ch of str) {
      h ^= ch.codePointAt(0);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) / 4294967295;
  }

  function readNames() {
    let list = [];
    try {
      list = JSON.parse(load("named") || "[]").filter((s) => typeof s === "string");
    } catch { list = []; }
    const now = performance.now();
    if (loaded) for (const n of list) if (!names.includes(n)) born.set(n, now);
    loaded = true;
    names = list.slice().reverse();
    note.textContent = names.length
      ? `${names.length} 顆星星。都是你取的名字。`
      : "還沒有星星。先取一個名字。";
    if (!running && W) frame(performance.now());
  }

  function resize() {
    const r = sky.getBoundingClientRect();
    W = r.width;
    H = r.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!running) frame(performance.now());
  }

  const place = (name) => [W * (0.08 + hash(name, 1) * 0.84), H * (0.1 + hash(name, 2) * 0.75)];

  function frame(now) {
    const t = now / 1000;
    ctx.clearRect(0, 0, W, H);

    for (const d of dust) {
      ctx.globalAlpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.3 + d.p));
      ctx.fillStyle = "#ecebe7";
      ctx.beginPath();
      ctx.arc(d.x * W, d.y * H, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const pts = names.map(place);
    ctx.strokeStyle = "rgba(123,140,255,0.28)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();

    let hover = null;
    names.forEach((name, i) => {
      const [x, y] = pts[i];
      const size = 1.8 + Math.min([...name].length, 8) * 0.35;
      const tw = 0.75 + 0.25 * Math.sin(t * 2 + hash(name, 3) * 6.28);
      const glow = ctx.createRadialGradient(x, y, 0, x, y, size * 6);
      glow.addColorStop(0, `rgba(255,243,196,${0.55 * tw})`);
      glow.addColorStop(1, "rgba(255,243,196,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, size * 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff8e1";
      ctx.beginPath();
      ctx.arc(x, y, size * tw, 0, Math.PI * 2);
      ctx.fill();

      const b = born.get(name);
      if (b !== undefined) {
        const k = (now - b) / 1500;
        if (k < 1) {
          ctx.strokeStyle = `rgba(255,209,102,${(1 - k).toFixed(3)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x, y, 6 + k * 60, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          born.delete(name);
        }
      }
      if (Math.hypot(pointer.x - x, pointer.y - y) < 26) hover = [name, x, y];
    });

    if (hover) {
      const [name, x, y] = hover;
      ctx.font = `600 15px ${FONT_STACK}`;
      ctx.textBaseline = "middle";
      const w = ctx.measureText(name).width;
      const left = x + 14 + w > W - 8;
      ctx.textAlign = left ? "right" : "left";
      ctx.fillStyle = "#ecebe7";
      ctx.fillText(name, left ? x - 14 : x + 14, y);
    }

    if (running) requestAnimationFrame(frame);
  }

  const aim = (e) => {
    const r = sky.getBoundingClientRect();
    pointer.x = e.clientX - r.left;
    pointer.y = e.clientY - r.top;
  };
  sky.addEventListener("pointermove", aim);
  sky.addEventListener("pointerdown", aim);
  sky.addEventListener("pointerleave", () => { pointer.x = pointer.y = -1e4; });

  document.addEventListener("named-change", readNames);
  readNames();
  new ResizeObserver(resize).observe(sky);
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !running && !reduceMotion) {
      running = true;
      requestAnimationFrame(frame);
    } else if (!entry.isIntersecting) {
      running = false;
    }
  }).observe(sky);
})();

/* ---------- 13 echo ---------- */

(() => {
  const form = document.getElementById("echoForm");
  const input = document.getElementById("echoInput");
  const out = document.getElementById("echoOut");
  const timers = [];

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) {
      input.focus();
      return;
    }
    input.value = "";
    timers.splice(0).forEach(clearTimeout);
    out.replaceChildren();

    // Each echo loses a few more characters, until nothing is left.
    const chars = [...text];
    const order = shuffle(chars.map((c, i) => i).filter((i) => chars[i].trim()));
    const per = Math.max(1, Math.ceil(order.length / 4));
    const lines = [chars.join("")];
    const cur = [...chars];
    while (order.length) {
      for (const i of order.splice(0, per)) cur[i] = /[　-鿿＀-￯]/.test(cur[i]) ? "　" : " ";
      lines.push(cur.join(""));
    }
    lines[lines.length - 1] = "……";

    lines.forEach((line, i) => {
      timers.push(
        setTimeout(() => {
          const p = document.createElement("p");
          p.className = "echo-line";
          p.textContent = line;
          p.style.fontSize = `clamp(1.1rem, ${(4.2 - i * 0.45).toFixed(2)}vw, ${(2.6 - i * 0.3).toFixed(2)}rem)`;
          p.style.opacity = String(Math.max(1 - i * 0.18, 0.2));
          p.style.paddingLeft = `${i * 0.8}em`;
          out.append(p);
        }, reduceMotion ? 0 : i * 650)
      );
    });
  });
})();

/* ---------- konami: the world turns inside out ---------- */

(() => {
  const CODE = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
  let pos = 0;
  let timer = 0;
  window.addEventListener("keydown", (e) => {
    if (e.target instanceof Element && e.target.closest("input, textarea")) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    pos = key === CODE[pos] ? pos + 1 : key === CODE[0] ? 1 : 0;
    if (pos === CODE.length) {
      pos = 0;
      clearTimeout(timer);
      document.documentElement.classList.add("inverted");
      timer = setTimeout(() => document.documentElement.classList.remove("inverted"), 5000);
    }
  });
})();

/* ---------- break a character ---------- */

// Match a canvas to its box at the screen's pixel density. Returns [width, height, density].
function fitCanvas(box, canvas, ctx) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = box.clientWidth;
  const H = box.clientHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return [W, H, dpr];
}

(() => {
  const box = document.getElementById("breakBox");
  const canvas = document.getElementById("breakCanvas");
  const ctx = canvas.getContext("2d");
  const form = document.getElementById("breakForm");
  const input = document.getElementById("breakInput");
  const back = document.getElementById("breakBack");
  const msg = document.getElementById("breakMsg");

  const PIECES = 8;
  const TINTS = ["#ff4d2e", "#ffd166", "#7b8cff"];
  let W = 0;
  let H = 0;
  let dpr = 1;
  let S = 0; // side of the square the character sits in
  let ox = 0;
  let oy = 0;
  let char = "無";
  let glyph = null;
  let pieces = [];
  let whole = true;
  let helped = false;
  let drag = null;
  let dragged = false;
  let flash = 0;
  let running = false;
  let last = 0;

  function firstChar(text) {
    const t = text.trim();
    if (!t) return "";
    if (window.Intl && Intl.Segmenter) return [...new Intl.Segmenter("zh-Hant").segment(t)][0].segment;
    return [...t][0];
  }

  // Cut the drawn character into pieces: first along its natural gaps (separate strokes),
  // then big connected parts are split further so every character breaks into several.
  function cut() {
    const px = Math.round(S * dpr);
    glyph = document.createElement("canvas");
    glyph.width = glyph.height = px;
    const g = glyph.getContext("2d", { willReadFrequently: true });
    let fs = px * 0.88;
    g.font = `900 ${fs}px ${FONT_STACK}`;
    fs *= Math.min(1, (px * 0.96) / (g.measureText(char).width || 1));
    g.font = `900 ${fs}px ${FONT_STACK}`;
    g.textAlign = "center";
    g.textBaseline = "alphabetic";
    g.fillStyle = "#ecebe7";
    const m = g.measureText(char);
    g.fillText(char, px / 2, px / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    const src = g.getImageData(0, 0, px, px);
    const ink = (i) => src.data[i * 4 + 3] > 16;

    const owner = new Int32Array(px * px).fill(-1);
    const queue = new Int32Array(px * px);
    const near = (i) => {
      const x = i % px;
      return [x > 0 ? i - 1 : -1, x < px - 1 ? i + 1 : -1, i - px, i + px < px * px ? i + px : -1];
    };
    const flood = (seeds, ids, open) => {
      let tail = 0;
      seeds.forEach((s, k) => { owner[s] = ids[k]; queue[tail++] = s; });
      for (let head = 0; head < tail; head++) {
        for (const j of near(queue[head])) {
          if (j >= 0 && open(j)) {
            owner[j] = owner[queue[head]];
            queue[tail++] = j;
          }
        }
      }
      return queue.slice(0, tail);
    };

    let parts = [];
    let total = 0;
    for (let i = 0; i < px * px; i++) {
      if (!ink(i) || owner[i] !== -1) continue;
      const part = flood([i], [parts.length], (j) => owner[j] === -1 && ink(j));
      parts.push(part);
      total += part.length;
    }
    // Specks are too small to grab.
    parts = parts.filter((part) => part.length > total * 0.004);

    let next = parts.length + 1;
    const groups = [];
    for (const part of parts) {
      const k = Math.max(1, Math.round((PIECES * part.length) / total));
      const seeds = [part[Math.floor(Math.random() * part.length)]];
      while (seeds.length < k) {
        let far = part[0];
        let best = -1;
        for (let n = 0; n < part.length; n += 7) {
          const x = part[n] % px;
          const y = Math.floor(part[n] / px);
          const d = Math.min(...seeds.map((s) => (x - (s % px)) ** 2 + (y - Math.floor(s / px)) ** 2));
          if (d > best) {
            best = d;
            far = part[n];
          }
        }
        seeds.push(far);
      }
      const base = next;
      next += k;
      for (const i of part) owner[i] = -2;
      flood(seeds, seeds.map((_, n) => base + n), (j) => owner[j] === -2);
      const split = seeds.map(() => []);
      for (const i of part) split[owner[i] - base].push(i);
      groups.push(...split.filter((list) => list.length));
    }

    const colorful = /\p{Extended_Pictographic}/u.test(char);
    pieces = groups.map((list, n) => {
      let x0 = px, y0 = px, x1 = 0, y1 = 0;
      for (const i of list) {
        const x = i % px;
        const y = Math.floor(i / px);
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
      const w = x1 - x0 + 1;
      const h = y1 - y0 + 1;
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const cg = c.getContext("2d");
      const out = cg.createImageData(w, h);
      for (const i of list) {
        const at = ((Math.floor(i / px) - y0) * w + (i % px) - x0) * 4;
        for (let b = 0; b < 4; b++) out.data[at + b] = src.data[i * 4 + b];
      }
      cg.putImageData(out, 0, 0);
      const tint = document.createElement("canvas");
      tint.width = w;
      tint.height = h;
      const tg = tint.getContext("2d");
      tg.drawImage(c, 0, 0);
      if (!colorful) {
        tg.globalCompositeOperation = "source-in";
        tg.fillStyle = TINTS[n % TINTS.length];
        tg.fillRect(0, 0, w, h);
      }
      const hx = ox + (x0 + w / 2) / dpr;
      const hy = oy + (y0 + h / 2) / dpr;
      return { img: c, tint, data: out.data, pw: w, w: w / dpr, h: h / dpr, hx, hy, x: hx, y: hy, a: 0, vx: 0, vy: 0, va: 0, state: "home" };
    });
  }

  function reset() {
    [W, H, dpr] = fitCanvas(box, canvas, ctx);
    S = Math.min(H * 0.74, W * 0.8);
    ox = Math.round((W / 2 - S / 2) * dpr) / dpr;
    oy = Math.round((H * 0.44 - S / 2) * dpr) / dpr;
    drag = null;
    whole = true;
    back.hidden = true;
    cut();
    draw(performance.now());
  }

  const left = () => pieces.filter((p) => p.state !== "home").length;

  function say() {
    msg.textContent = whole ? (helped ? "回去了。" : "拼好了。") : `還有 ${left()} 片。拖回去。`;
  }

  function shatter() {
    if (!pieces.length) return;
    whole = false;
    helped = false;
    drag = null;
    for (const p of pieces) {
      p.state = "loose";
      p.vx = rand(-5, 5) + (p.hx - W / 2) * 0.03;
      p.vy = rand(-9, -2);
      p.va = rand(-0.12, 0.12);
    }
    back.hidden = false;
    say();
    if (reduceMotion) {
      for (let i = 0; i < 400; i++) pieces.forEach((p) => move(p, 1));
      draw(performance.now());
    } else start();
  }

  function move(p, dt) {
    if (p.state === "loose") {
      p.vy += 0.55 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.a += p.va * dt;
      const cos = Math.abs(Math.cos(p.a));
      const sin = Math.abs(Math.sin(p.a));
      const ey = (cos * p.h + sin * p.w) / 2;
      const ex = (cos * p.w + sin * p.h) / 2;
      if (p.x < ex + 6 || p.x > W - ex - 6) {
        p.x = Math.min(Math.max(p.x, ex + 6), W - ex - 6);
        p.vx *= -0.5;
      }
      if (p.y > H - ey - 10) {
        p.y = H - ey - 10;
        p.vx *= 0.8;
        // Tip over onto the nearest flat side.
        const flat = Math.round(p.a / (Math.PI / 2)) * (Math.PI / 2);
        p.va = p.va * 0.6 + (flat - p.a) * 0.08;
        p.vy = Math.abs(p.vy) > 2 ? -p.vy * 0.35 : 0;
        if (!p.vy && Math.abs(p.vx) < 0.05 && Math.abs(p.va) < 0.002) p.state = "rest";
      }
    } else if (p.state === "homing") {
      const e = 1 - 0.8 ** dt;
      p.x += (p.hx - p.x) * e;
      p.y += (p.hy - p.y) * e;
      p.a -= p.a * e;
      if (Math.hypot(p.hx - p.x, p.hy - p.y) < 0.5 && Math.abs(p.a) < 0.01) {
        p.x = p.hx;
        p.y = p.hy;
        p.a = 0;
        p.state = "home";
        if (!left()) {
          whole = true;
          back.hidden = true;
          flash = performance.now();
        }
        say();
      }
    } else if (p.state === "held") {
      p.a -= p.a * (1 - 0.8 ** dt);
    }
  }

  function draw(now) {
    ctx.clearRect(0, 0, W, H);
    if (!whole) {
      ctx.globalAlpha = 0.09;
      ctx.drawImage(glyph, ox, oy, glyph.width / dpr, glyph.height / dpr);
      ctx.globalAlpha = 1;
    }
    const paint = (p, img) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      ctx.drawImage(img, -p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    };
    for (const p of pieces) if (p.state === "home") paint(p, p.img);
    for (const p of pieces) if (p.state !== "home" && p.state !== "held") paint(p, p.tint);
    if (drag) paint(drag.p, drag.p.tint);
    const f = flash ? 1 - (now - flash) / 700 : 0;
    if (f > 0) {
      ctx.globalAlpha = f;
      for (const p of pieces) paint(p, p.tint);
      ctx.globalAlpha = 1;
    } else flash = 0;
  }

  function frame(now) {
    const dt = Math.min((now - last) / 16.7, 2.5) || 1;
    last = now;
    for (const p of pieces) move(p, dt);
    draw(now);
    if (drag || flash || pieces.some((p) => p.state !== "home" && p.state !== "rest")) requestAnimationFrame(frame);
    else running = false;
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }

  const local = (e) => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  // The piece under the point, or the closest one a fingertip could have meant.
  function hit(x, y) {
    let found = null;
    let best = 16;
    for (const p of pieces) {
      if (p.state === "home" || p.state === "homing") continue;
      const dx = x - p.x;
      const dy = y - p.y;
      const lx = dx * Math.cos(-p.a) - dy * Math.sin(-p.a) + p.w / 2;
      const ly = dx * Math.sin(-p.a) + dy * Math.cos(-p.a) + p.h / 2;
      const out = Math.hypot(Math.max(-lx, lx - p.w, 0), Math.max(-ly, ly - p.h, 0));
      const solid = !out && p.data[(Math.floor(ly * dpr) * p.pw + Math.floor(lx * dpr)) * 4 + 3] > 0;
      const d = solid ? -1 : out + 1;
      if (d < best) {
        best = d;
        found = p;
      }
    }
    return found;
  }

  // Let the page scroll normally unless the finger lands on a piece.
  canvas.addEventListener("touchstart", (e) => {
    const [x, y] = local(e.touches[0]);
    if (!whole && hit(x, y)) e.preventDefault();
  }, { passive: false });

  canvas.addEventListener("pointerdown", (e) => {
    dragged = false;
    if (whole || drag) return;
    const [x, y] = local(e);
    const p = hit(x, y);
    if (!p) return;
    canvas.setPointerCapture(e.pointerId);
    p.a = Math.atan2(Math.sin(p.a), Math.cos(p.a));
    p.state = "held";
    p.vx = p.vy = p.va = 0;
    drag = { p, id: e.pointerId, dx: p.x - x, dy: p.y - y };
    dragged = true;
    start();
  });
  canvas.addEventListener("pointermove", (e) => {
    const [x, y] = local(e);
    if (!drag) {
      if (e.pointerType === "mouse") canvas.style.cursor = whole ? "pointer" : hit(x, y) ? "grab" : "default";
      return;
    }
    if (e.pointerId !== drag.id) return;
    canvas.style.cursor = "grabbing";
    const nx = x + drag.dx;
    const ny = y + drag.dy;
    drag.p.vx = Math.max(-14, Math.min(14, (nx - drag.p.x) * 0.5));
    drag.p.vy = Math.max(-14, Math.min(14, (ny - drag.p.y) * 0.5));
    drag.p.x = Math.min(Math.max(nx, 0), W);
    drag.p.y = Math.min(Math.max(ny, 0), H);
  });
  const drop = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { p } = drag;
    drag = null;
    canvas.style.cursor = "";
    p.state = Math.hypot(p.x - p.hx, p.y - p.hy) < Math.max(24, S * 0.1) ? "homing" : "loose";
    start();
  };
  canvas.addEventListener("pointerup", drop);
  canvas.addEventListener("pointercancel", drop);
  canvas.addEventListener("click", () => {
    if (whole && !dragged) shatter();
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    char = firstChar(input.value) || char;
    input.value = "";
    flash = 0;
    reset();
    if (pieces.length) shatter();
    else msg.textContent = "這個字拆不開。";
  });

  back.addEventListener("click", () => {
    helped = true;
    drag = null;
    pieces.filter((p) => p.state !== "home").forEach((p, i) => {
      p.a = Math.atan2(Math.sin(p.a), Math.cos(p.a));
      p.state = "rest";
      setTimeout(() => {
        if (p.state !== "rest") return;
        p.state = "homing";
        start();
      }, reduceMotion ? 0 : i * 90);
    });
  });

  let seenW = 0;
  new ResizeObserver(() => {
    if (box.clientWidth === seenW) return;
    seenW = box.clientWidth;
    reset();
    msg.textContent = "點一下就會碎。";
  }).observe(box);
})();

/* ---------- find the odd one ---------- */

(() => {
  const grid = document.getElementById("oddGrid");
  const none = document.getElementById("oddNone");
  const msg = document.getElementById("oddMsg");
  const stat = document.getElementById("oddStat");

  const PAIRS = [
    "大太", "白百", "名各", "未末", "土士", "日曰", "己已", "人入", "空究", "王玉",
    "天夭", "千干", "田由", "今令", "木本", "晴睛", "大犬", "無舞", "沒汲", "戊戌",
  ];
  let streak = 0;
  let best = Number(load("oddBest")) || 0;
  let answer = -1; // -1: every character is the same
  let locked = false;
  let bag = [];

  const side = () => Math.min(3 + Math.ceil(streak / 2), 8);

  function render() {
    stat.textContent = `連對 ${streak} 題。最多 ${best} 題。`;
  }

  function deal() {
    locked = false;
    if (!bag.length) bag = shuffle([...PAIRS]);
    let [a, b] = [...bag.pop()];
    if (Math.random() < 0.5) [a, b] = [b, a];
    const n = side();
    // After a few rounds, sometimes there is nothing to find.
    answer = streak >= 2 && Math.random() < 0.25 ? -1 : Math.floor(Math.random() * n * n);
    grid.style.setProperty("--n", n);
    grid.replaceChildren(
      ...Array.from({ length: n * n }, (_, i) => {
        const cell = document.createElement("button");
        cell.type = "button";
        cell.textContent = i === answer ? b : a;
        cell.dataset.i = i;
        return cell;
      })
    );
    render();
  }

  function guess(i) {
    if (locked) return;
    locked = true;
    const right = i === answer;
    const cells = grid.children;
    if (answer >= 0) cells[answer].classList.add("hit");
    if (right) {
      streak += 1;
      best = Math.max(best, streak);
      store("oddBest", best);
      msg.textContent = answer < 0 ? "對，沒有。" : "對。";
    } else {
      streak = 0;
      if (i >= 0) cells[i].classList.add("miss");
      msg.textContent = answer < 0 ? "這次沒有。" : "在這裡。";
    }
    render();
    setTimeout(deal, right ? 650 : 1500);
  }

  grid.addEventListener("click", (e) => {
    const cell = e.target.closest("button");
    if (cell) guess(Number(cell.dataset.i));
  });
  none.addEventListener("click", () => guess(-1));
  deal();
})();

/* ---------- seven strings ---------- */

(() => {
  const box = document.getElementById("strBox");
  const canvas = document.getElementById("strCanvas");
  const ctx = canvas.getContext("2d");
  const note = document.getElementById("strNote");
  const toggle = document.getElementById("strSound");

  // A pentatonic scale, so any order sounds fine.
  const NOTES = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33];
  const strings = [...WORDS[0]].map((a, i) => ({ a, b: WORDS[1][i], amp: 0, t: 0, flips: 0 }));
  let W = 0;
  let H = 0;
  let audio = null;
  let out = null;
  let buffers = [];
  let on = false;
  let running = false;
  let prev = null;

  const xOf = (i) => (W * (i + 0.5)) / strings.length;

  // Karplus-Strong: a burst of noise going round a short delay line sounds like a plucked string.
  function makeBuffer(freq) {
    const rate = audio.sampleRate;
    const buf = audio.createBuffer(1, Math.floor(rate * 2.2), rate);
    const data = buf.getChannelData(0);
    const n = Math.round(rate / freq);
    for (let i = 0; i < data.length; i++) {
      data[i] = i < n ? rand(-1, 1) : 0.4985 * (data[i - n] + data[i - n + 1]);
    }
    const fade = Math.floor(rate * 0.2);
    for (let i = 0; i < fade; i++) data[data.length - 1 - i] *= i / fade;
    return buf;
  }

  function setSound(want) {
    if (want && !audio) {
      try {
        audio = new (window.AudioContext || window.webkitAudioContext)();
        out = audio.createGain();
        out.gain.value = 0.22;
        out.connect(audio.destination);
        buffers = NOTES.map(makeBuffer);
      } catch {
        audio = null;
        note.textContent = "這裡沒有聲音。";
        toggle.hidden = true;
        return;
      }
    }
    if (audio && want) audio.resume();
    on = want;
    toggle.textContent = on ? "關聲音" : "開聲音";
    toggle.setAttribute("aria-pressed", String(on));
    note.textContent = on ? "劃過去。" : "沒有聲音，也可以彈。";
  }

  function pluck(i, force) {
    const s = strings[i];
    s.amp = Math.min(6 + force * 22, 26);
    s.t = performance.now();
    s.flips += 1;
    if (on && audio) {
      const src = audio.createBufferSource();
      const gain = audio.createGain();
      src.buffer = buffers[i];
      gain.gain.value = 0.35 + Math.min(force, 1) * 0.65;
      src.connect(gain).connect(out);
      src.start();
    }
    start();
  }

  function draw(now) {
    ctx.clearRect(0, 0, W, H);
    const top = 26;
    const bottom = H - 62;
    const size = Math.min(W / 12, 34);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `900 ${size}px ${FONT_STACK}`;
    let alive = false;
    strings.forEach((s, i) => {
      const x = xOf(i);
      const age = (now - s.t) / 1000;
      const amp = s.amp * Math.exp(-age * 2.4);
      const live = amp > 0.15;
      if (live) alive = true;
      const sway = live && !reduceMotion ? amp * Math.cos(age * (52 + i * 7)) : 0;
      const glow = Math.min(amp / 10, 1);
      ctx.strokeStyle = live ? `rgba(255,${Math.round(77 + 132 * (1 - glow))},${Math.round(46 + 56 * (1 - glow))},${0.45 + glow * 0.55})` : "#4a4944";
      ctx.lineWidth = 3.4 - i * 0.3;
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.quadraticCurveTo(x + sway * 2, (top + bottom) / 2, x, bottom);
      ctx.stroke();
      ctx.fillStyle = "#4a4944";
      ctx.fillRect(x - 5, top - 3, 10, 3);
      ctx.fillRect(x - 5, bottom, 10, 3);
      // Each pluck turns the letter over to the other word.
      const other = s.flips % 2 === 1;
      ctx.fillStyle = other ? "#ff4d2e" : "#ecebe7";
      ctx.fillText(other ? s.b : s.a, x, bottom + 34);
    });
    return alive;
  }

  function frame(now) {
    if (draw(now)) requestAnimationFrame(frame);
    else running = false;
  }

  function start() {
    if (running) return;
    running = true;
    requestAnimationFrame(frame);
  }

  const local = (e) => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, performance.now()];
  };

  canvas.addEventListener("pointerdown", (e) => {
    if (!audio) setSound(true);
    const [x, t] = local(e);
    prev = [x, t];
    const i = Math.min(Math.max(Math.floor((x / W) * strings.length), 0), strings.length - 1);
    if (Math.abs(x - xOf(i)) < 20) pluck(i, 0.5);
  });
  canvas.addEventListener("pointermove", (e) => {
    const [x, t] = local(e);
    if (prev) {
      const [px, pt] = prev;
      const speed = Math.abs(x - px) / Math.max(t - pt, 4);
      strings.forEach((_, i) => {
        const sx = xOf(i);
        if ((px < sx && x >= sx) || (px > sx && x <= sx)) pluck(i, Math.min(speed / 2.5, 1));
      });
    }
    prev = [x, t];
  });
  const leave = () => { prev = null; };
  // On touch screens audio may only start once the finger lifts.
  canvas.addEventListener("click", () => {
    if (on && audio && audio.state !== "running") audio.resume();
  });
  canvas.addEventListener("pointerup", () => {
    if (on && audio && audio.state !== "running") audio.resume();
  });
  canvas.addEventListener("pointerleave", leave);
  canvas.addEventListener("pointercancel", leave);
  toggle.addEventListener("click", () => setSound(!on));

  new ResizeObserver(() => {
    [W, H] = fitCanvas(box, canvas, ctx);
    draw(performance.now());
  }).observe(box);
})();

/* ---------- count to ten ---------- */

(() => {
  const time = document.getElementById("tenTime");
  const msg = document.getElementById("tenMsg");
  const btn = document.getElementById("tenBtn");
  const bestEl = document.getElementById("tenBest");
  const GOAL = 10;
  let started = 0;
  let forgot = 0;
  let best = load("tenBest") === null ? null : Number(load("tenBest"));

  const renderBest = () => {
    bestEl.textContent = best === null ? "" : best === 0 ? "最接近：剛好。" : `最接近：差 ${best.toFixed(2)} 秒。`;
  };

  function finish(text, line) {
    clearTimeout(forgot);
    started = 0;
    time.textContent = text;
    time.classList.remove("counting");
    msg.textContent = line;
    btn.textContent = "再一次";
  }

  btn.addEventListener("click", () => {
    const now = performance.now();
    if (!started) {
      started = now;
      time.textContent = "?.??";
      time.classList.add("counting");
      msg.textContent = "數。";
      btn.textContent = "停";
      forgot = setTimeout(() => finish("?.??", "你忘了。"), 60000);
      return;
    }
    if (now - started < 400) return; // a double click, not an answer
    const sec = Math.floor((now - started) / 10) / 100;
    const off = Math.round(Math.abs(sec - GOAL) * 100) / 100;
    const line =
      off === 0 ? "剛好十秒。" :
      off <= 0.15 ? `差 ${off.toFixed(2)} 秒。很準。` :
      `${sec < GOAL ? "太快了" : "太慢了"}，差 ${off.toFixed(2)} 秒。`;
    finish(sec.toFixed(2), line);
    if (best === null || off < best) {
      best = off;
      store("tenBest", best);
    }
    renderBest();
    if (Math.floor(sec * 10 + 1e-6) === 67) document.dispatchEvent(new CustomEvent("six7"));
  });

  renderBest();
})();

/* ---------- table of contents ---------- */

(() => {
  const btn = document.getElementById("tocBtn");
  const nav = document.getElementById("toc");
  const list = document.getElementById("tocList");
  const hero = document.getElementById("hero");
  const sections = [...document.querySelectorAll("main section[id]")].filter((s) => s.querySelector(".label"));

  // Built from the section labels, so new or renamed sections show up on their own.
  const links = sections.map((sec) => {
    const label = sec.querySelector(".label").textContent.trim();
    const [num, ...rest] = label.split(" — ");
    const a = document.createElement("a");
    a.href = `#${sec.id}`;
    const n = document.createElement("span");
    n.textContent = rest.length ? num : "";
    a.append(n, rest.length ? rest.join(" — ") : label);
    const li = document.createElement("li");
    li.append(a);
    list.append(li);
    return a;
  });

  function setOpen(open) {
    nav.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    if (open) (list.querySelector("a.current") || links[0])?.focus({ preventScroll: true });
  }

  btn.addEventListener("click", () => setOpen(nav.hidden));
  list.addEventListener("click", (e) => {
    if (e.target.closest("a")) setOpen(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !nav.hidden) {
      setOpen(false);
      btn.focus();
    }
  });
  document.addEventListener("pointerdown", (e) => {
    if (!nav.hidden && !e.target.closest("#toc, #tocBtn")) setOpen(false);
  });

  // Show the button once the hero is (almost) out of view. A hero merely touching the top edge
  // still counts as intersecting, so go by how much of it is visible.
  new IntersectionObserver(
    ([entry]) => {
      const onHero = entry.intersectionRatio >= 0.15;
      btn.classList.toggle("on", !onHero);
      if (onHero) setOpen(false);
    },
    { threshold: [0, 0.15] }
  ).observe(hero);

  // The section crossing the middle of the screen is the current one.
  const tocSpy = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const i = sections.indexOf(e.target);
        links.forEach((a, j) => a.classList.toggle("current", i === j));
      }
    },
    { rootMargin: "-45% 0px -50% 0px" }
  );
  sections.forEach((s) => tocSpy.observe(s));
})();
