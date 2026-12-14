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
    document.querySelector(".hero .hint").textContent = "用手指劃過粒子・點一下切換";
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
        btn.title = "點一下，讓它回到沒有名字";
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
      ? `你已經替 ${named.length} 個虛無取了名字。點名字可以把它還回去。`
      : "還沒有任何東西被命名。";
  }

  function save() {
    store("named", JSON.stringify(named));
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

  button.addEventListener("click", () => {
    count += 1;
    store("count", count);
    render();
    if (String(count).includes("67")) sixSeven();
    else poof();
  });

  render();
})();
