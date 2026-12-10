// ================= Helpers =================
const $ = (sel) => document.querySelector(sel);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const rand = (min, max) => min + Math.random() * (max - min);
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const stage = $("#stage");
const gift = $("#gift");
const card = $("#card");
const mini = $("#mini");
const letter = $("#letter");
const msgEl = $("#msg");
const maker = $("#maker");
const vfxRing = $("#vfxRing");
const vfxRing2 = $("#vfxRing2");
const soundBtn = $("#soundBtn");

// ================= Sound effects (Web Audio API) =================
const sfx = (() => {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let muted = false;

  function ensure() {
    if (muted || !AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = 0.75;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  function getNoise(c) {
    if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) return noiseBuf;
    const len = c.sampleRate;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    noiseBuf = buf;
    return buf;
  }

  function tone(c, { type = "sine", freq, endFreq, at = 0, dur = 0.2, gain = 0.2, attack = 0.008 }) {
    const t = c.currentTime + at;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(c, { at = 0, dur = 0.1, freq = 1400, endFreq, q = 1.5, gain = 0.15, filter = "bandpass" }) {
    const t = c.currentTime + at;
    const src = c.createBufferSource();
    src.buffer = getNoise(c);
    const flt = c.createBiquadFilter();
    flt.type = filter;
    flt.frequency.setValueAtTime(freq, t);
    if (endFreq) flt.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    flt.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  return {
    isMuted: () => muted,
    toggleMute() {
      muted = !muted;
      if (master && ctx) {
        master.gain.setTargetAtTime(muted ? 0 : 0.75, ctx.currentTime, 0.02);
      }
      return muted;
    },
    // Sound 1: Tactile tap + box shake rustle when pressing the gift
    playBoxClick() {
      const c = ensure();
      if (!c) return;
      tone(c, { type: "triangle", freq: 185, endFreq: 68, dur: 0.12, gain: 0.36 });
      noise(c, { dur: 0.07, freq: 1900, q: 1.6, gain: 0.16 });
      tone(c, { type: "sine", freq: 523.25, dur: 0.28, gain: 0.075, attack: 0.01 });

      // Subtle shake rattles synced to the 850ms box shake
      [0.14, 0.34, 0.54].forEach((offset, idx) => {
        noise(c, { at: offset, dur: 0.055, freq: 1400 + idx * 260, q: 2.1, gain: 0.085 });
        tone(c, { at: offset, type: "sine", freq: 240 + idx * 25, endFreq: 115, dur: 0.045, gain: 0.07 });
      });
    },
    // Sound 2: Confetti cannon pop + warm festive music-box & shimmer chord when the gift opens
    playGiftOpen() {
      const c = ensure();
      if (!c) return;

      // 1. Punchy confetti-cannon thump + crisp paper burst (no synthetic sweep)
      tone(c, { type: "sine", freq: 130, endFreq: 44, dur: 0.17, gain: 0.4, attack: 0.004 });
      noise(c, { dur: 0.09, freq: 1100, endFreq: 3200, q: 0.9, gain: 0.28 });
      // Airy confetti flutter tail
      noise(c, { at: 0.06, dur: 0.42, freq: 3800, endFreq: 1600, q: 0.7, gain: 0.11, filter: "highpass" });

      // 2. Warm velvet pad swell underneath (C major 9 warmth)
      [261.63, 329.63, 392.0, 493.88].forEach((f) => {
        tone(c, { type: "sine", freq: f, at: 0.08, dur: 1.75, gain: 0.055, attack: 0.18 });
        tone(c, { type: "triangle", freq: f * 1.004, at: 0.08, dur: 1.6, gain: 0.018, attack: 0.22 });
      });

      // 3. Festive music-box / glockenspiel cascade timed with lid lift & confetti burst
      const bells = [
        { f: 392.0, at: 0.1 },   // G4
        { f: 523.25, at: 0.17 }, // C5
        { f: 659.25, at: 0.24 }, // E5
        { f: 783.99, at: 0.31 }, // G5
        { f: 987.77, at: 0.39 }, // B5
        { f: 1046.5, at: 0.48 }, // C6
        { f: 1318.51, at: 0.58 }, // E6
      ];
      bells.forEach(({ f, at }, i) => {
        tone(c, { type: "sine", freq: f, at, dur: 1.15 + i * 0.08, gain: 0.12, attack: 0.005 });
        tone(c, { type: "sine", freq: f * 1.003, at, dur: 1.05 + i * 0.08, gain: 0.06, attack: 0.008 });
        tone(c, { type: "triangle", freq: f * 2.0, at, dur: 0.35, gain: 0.025, attack: 0.004 });
      });

      // 4. Delicate fairy-dust / sleigh-bell shimmer tail
      [2093.0, 2637.02, 3135.96, 3951.07].forEach((f, i) => {
        tone(c, { type: "sine", freq: f, at: 0.45 + i * 0.11, dur: 0.45, gain: 0.022, attack: 0.01 });
      });
    },
    // Subtle paper swoosh when flipping the card
    playCardFlip() {
      const c = ensure();
      if (!c) return;
      noise(c, { dur: 0.18, freq: 850, endFreq: 2200, q: 1.4, gain: 0.11 });
    },
  };
})();

// ================= Fit the stage to any screen =================
let scale = 1;

function fit() {
  scale = Math.min(innerWidth / 440, innerHeight / 720, 1.3);
  document.documentElement.style.setProperty("--scale", scale.toFixed(3));
}

// ================= Card content (read from the URL) =================
const DEFAULTS = {
  to: "Lina",
  msg: "Just a little reminder that you're appreciated more than words can say. Wishing you endless joy and bright days ahead.",
  from: "Sami",
};

function readUrlData() {
  const raw = location.search || (location.hash.includes("=") ? `?${location.hash.slice(1)}` : "");
  const params = new URLSearchParams(raw);
  const hasCustom = params.has("to") || params.has("msg") || params.has("from");
  return {
    hasCustom,
    to: params.get("to")?.trim() || DEFAULTS.to,
    msg: params.get("msg")?.trim() || DEFAULTS.msg,
    from: params.get("from")?.trim() || DEFAULTS.from,
  };
}

let { hasCustom, ...data } = readUrlData();

function render() {
  for (const id of ["introName", "cardTo", "miniTo", "dearTo", "tagTo"]) {
    $(`#${id}`).textContent = data.to;
  }
  $("#fromName").textContent = data.from;
  document.title = hasCustom ? `A gift for ${data.to}` : "Gift Box Unboxing Card";

  const initial = data.from.trim().charAt(0).toUpperCase() || "G";
  $("#seal").textContent = initial;
  $("#miniSeal").textContent = initial;

  $("#dateText").textContent = new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" });

  // split the message into words (preserving line breaks) so they can fade in one by one
  msgEl.textContent = "";
  const lines = data.msg.split(/\r?\n/);
  let wordIndex = 0;
  lines.forEach((line, lineIdx) => {
    if (lineIdx > 0) msgEl.append(document.createElement("br"));
    const words = line.trim().split(/\s+/).filter(Boolean);
    words.forEach((word) => {
      const span = document.createElement("span");
      span.className = "w";
      span.textContent = word;
      span.style.setProperty("--i", wordIndex++);
      msgEl.append(span, " ");
    });
  });
  letter.style.setProperty("--sign-delay", `${wordIndex * 55 + 800}ms`);
}

// ================= Confetti =================
function setupCanvas(canvas) {
  const ctx = canvas.getContext("2d");
  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  addEventListener("resize", resize);
  return ctx;
}

// two layers: [behind the box and card, in front of everything]
const layers = [setupCanvas($("#confettiBack")), setupCanvas($("#confetti"))];

const PAPER_COLORS = ["#d8c3a0", "#efe2c8", "#ffffff", "#ffffff", "#c9b089", "#1c2230"];
const STREAMER_COLORS = ["#d8c3a0", "#c9b089", "#e8dcc4"];
const FOIL_DARK = [150, 120, 78]; // gold foil in shadow
const FOIL_LIGHT = [255, 246, 222]; // gold foil catching the light

let pieces = [];
let running = false;
let lastTime = 0;

function makePiece(x, y, vx, vy, backChance, maxLife, forcedType) {
  const r = Math.random();
  const type = forcedType || (r < 0.14 ? "streamer" : r < 0.48 ? "foil" : r < 0.58 ? "dot" : r < 0.68 ? "sparkle" : "paper");
  const back = Math.random() < backChance;
  const depth = back ? rand(0.6, 0.85) : rand(0.9, 1.15); // far pieces are smaller

  return {
    type,
    layer: back ? 0 : 1,
    depth,
    x,
    y,
    vx,
    vy,
    w: rand(5, 9) * depth,
    h: rand(9, 15) * depth,
    len: rand(34, 60) * depth,
    rot: rand(0, Math.PI * 2),
    spin: rand(-0.12, 0.12),
    tilt: rand(0, Math.PI * 2),
    tiltSpeed: rand(0.08, 0.2),
    wave: rand(0, Math.PI * 2),
    seed: rand(0, 1000),
    color: PAPER_COLORS[(Math.random() * PAPER_COLORS.length) | 0],
    streamerColor: STREAMER_COLORS[(Math.random() * STREAMER_COLORS.length) | 0],
    life: 0,
    maxLife,
  };
}

// a cone of confetti + golden sparkles released in 5 quick waves, so it feels like a pop
function burst(x, y, count) {
  const s = Math.max(scale, 0.7);
  // radial golden sparkle burst
  const sparkleCount = reduceMotion ? 8 : 22;
  for (let i = 0; i < sparkleCount; i++) {
    const angle = (Math.PI * 2 * i) / sparkleCount + rand(-0.12, 0.12);
    const speed = rand(5, 13) * s;
    pieces.push(
      makePiece(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed - 2 * s, 0.25, rand(900, 1500), "sparkle")
    );
  }

  for (let wave = 0; wave < 5; wave++) {
    setTimeout(() => {
      for (let i = 0; i < count / 5; i++) {
        const angle = -Math.PI / 2 + rand(-0.75, 0.75);
        const speed = rand(11, 21) * s * (1 - wave * 0.06);
        pieces.push(
          makePiece(x + rand(-30, 30) * s, y, Math.cos(angle) * speed, Math.sin(angle) * speed, 0.45, rand(4200, 5600))
        );
      }
      startConfetti();
    }, wave * 45);
  }
}

// a slow shower from above, mostly behind the card so the letter stays readable
function shower(count) {
  for (let i = 0; i < count; i++) {
    const x = rand(0, innerWidth);
    const y = rand(-innerHeight * 0.5, -20);
    pieces.push(makePiece(x, y, rand(-0.5, 0.5), rand(0.5, 2), 0.8, 9000));
  }
  startConfetti();
}

function startConfetti() {
  if (running) return;
  running = true;
  lastTime = 0;
  requestAnimationFrame(tick);
}

function tick(now) {
  // time-based, so it moves the same on 60Hz, 120Hz and slow phones
  const dt = lastTime ? Math.max(0, Math.min((now - lastTime) / 16.67, 4)) : 1;
  lastTime = now;

  layers.forEach((ctx) => ctx.clearRect(0, 0, innerWidth, innerHeight));
  pieces = pieces.filter((p) => p.life < p.maxLife && p.y < innerHeight + 80);

  for (const p of pieces) {
    p.life += dt * 16.67;

    // air drag + gravity, with a slow top speed like real paper
    const drag = Math.pow(p.type === "streamer" ? 0.962 : 0.975, dt);
    p.vx *= drag;
    p.vy = p.vy * drag + 0.22 * dt;
    const maxFall = (p.type === "dot" ? 3.4 : p.type === "streamer" ? 1.8 : 2.4) * p.depth;
    p.vy = Math.min(p.vy, maxFall);

    // side-to-side flutter once it starts falling
    const sway = p.vy > 0 ? Math.sin(now * 0.003 + p.seed) * 0.9 * p.depth : 0;

    p.x += (p.vx + sway) * dt;
    p.y += p.vy * dt;
    p.rot += p.spin * dt;
    p.tilt += p.tiltSpeed * dt;
    p.wave += 0.18 * dt;

    drawPiece(layers[p.layer], p);
  }

  if (pieces.length) requestAnimationFrame(tick);
  else running = false;
}

function drawPiece(ctx, p) {
  const fadeIn = Math.min(1, p.life / 120);
  const fadeOut = Math.min(1, (p.maxLife - p.life) / 700);
  ctx.globalAlpha = Math.max(0, Math.min(fadeIn, fadeOut)) * (p.layer === 0 ? 0.85 : 1);

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rot);

  if (p.type === "sparkle") {
    const twinkle = 0.65 + 0.35 * Math.sin(p.wave * 2);
    const r = p.w * 0.9 * twinkle;
    ctx.fillStyle = "#fff6de";
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.quadraticCurveTo(0, 0, 0, r);
    ctx.quadraticCurveTo(0, 0, -r, 0);
    ctx.quadraticCurveTo(0, 0, 0, -r);
    ctx.fill();
  } else if (p.type === "streamer") {
    // curly ribbon that keeps wiggling
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const px = (t - 0.5) * p.len;
      const py = Math.sin(p.wave + t * 6) * 5 * p.depth;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.strokeStyle = p.streamerColor;
    ctx.lineWidth = 2.4 * p.depth;
    ctx.lineCap = "round";
    ctx.stroke();
  } else {
    const flip = Math.cos(p.tilt); // the piece turning over
    ctx.scale(1, flip);

    if (p.type === "foil") {
      // brighter when facing the light, darker when turned away
      const shine = Math.pow(Math.abs(Math.sin(p.tilt + p.rot)), 3);
      const [r, g, b] = FOIL_DARK.map((d, i) => Math.round(d + (FOIL_LIGHT[i] - d) * shine));
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * 0.8);
    } else if (p.type === "dot") {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.w * 0.45, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      if (flip < 0) {
        // back side of the paper is a little darker
        ctx.fillStyle = "rgba(0, 0, 0, 0.12)";
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
    }
  }
  ctx.restore();
}

// ================= Unboxing sequence =================
let opened = false;
let seqId = 0;

function triggerVfxRing(mode) {
  if (reduceMotion) return;
  for (const el of [vfxRing, vfxRing2]) {
    if (!el) continue;
    el.classList.remove("pulse", "burst");
    void el.offsetWidth;
    if (el === vfxRing || mode === "burst") el.classList.add(mode);
  }
}

// Put the front card exactly where the 3D card is, then let it glide to the centre
function handOffCard() {
  const m = mini.getBoundingClientRect();
  const st = stage.getBoundingClientRect();

  // the front card's centre with no transform, in stage units
  const homeX = 210;
  const homeY = 60 + 390 / 2;

  const dx = (m.left + m.width / 2 - st.left) / scale - homeX;
  const dy = (m.top + m.height / 2 - st.top) / scale - homeY;
  const size = m.width / scale / 290;

  card.style.transition = "none";
  card.style.transform = `translate(calc(-50% + ${dx}px), ${dy}px) scale(${size})`;
  stage.classList.add("card-out");
  void card.offsetWidth; // lock in the start position
  card.style.transition = "";
  card.style.transform = "";
}

async function openGift() {
  if (opened) return;
  opened = true;
  const id = ++seqId;
  gift.disabled = true;
  document.body.classList.add("is-opening");

  // 1. click SFX + pulse VFX + shake
  sfx.playBoxClick();
  triggerVfxRing("pulse");
  stage.classList.add("is-shaking");
  await wait(850);
  if (id !== seqId) return;

  // 2. lid lifts off, open SFX + burst VFX, the light comes on, confetti pops
  stage.classList.remove("is-shaking");
  stage.classList.add("is-open");
  sfx.playGiftOpen();
  triggerVfxRing("burst");
  setTimeout(() => {
    if (id !== seqId) return;
    const r = gift.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height * 0.25, reduceMotion ? 30 : 130);
  }, 180);
  await wait(500);
  if (id !== seqId) return;

  // 3. card rises out of the box
  stage.classList.add("card-rise");
  await wait(950);
  if (id !== seqId) return;

  // 4. card glides to the front
  handOffCard();
  await wait(1100);
  if (id !== seqId) return;

  // 5. flip and reveal the message
  card.classList.add("flipped");
  sfx.playCardFlip();
  letter.classList.add("write");
  shower(reduceMotion ? 20 : 70);
  await wait(1200);
  if (id !== seqId) return;
  stage.classList.add("done");
}

function reset() {
  ++seqId;
  document.body.classList.remove("is-opening");
  vfxRing.classList.remove("pulse", "burst");
  if (vfxRing2) vfxRing2.classList.remove("pulse", "burst");
  stage.classList.add("no-anim");
  stage.classList.remove("is-shaking", "is-open", "card-rise", "card-out", "done");
  card.classList.remove("flipped");
  letter.classList.remove("write");
  pieces = [];
  void stage.offsetWidth; // apply instantly, without animating back
  stage.classList.remove("no-anim");

  opened = false;
  gift.disabled = false;
  gift.focus({ preventScroll: true });
}

gift.addEventListener("click", openGift);

card.addEventListener("click", () => {
  if (stage.classList.contains("card-out")) {
    card.classList.toggle("flipped");
    sfx.playCardFlip();
  }
});

soundBtn.addEventListener("click", () => {
  const muted = sfx.toggleMute();
  soundBtn.classList.toggle("is-muted", muted);
  soundBtn.setAttribute("aria-pressed", String(muted));
  soundBtn.setAttribute("aria-label", muted ? "Unmute sound" : "Mute sound");
});

$("#replayBtn").addEventListener("click", reset);

// ================= Create your own =================
const fTo = $("#fTo");
const fMsg = $("#fMsg");
const fFrom = $("#fFrom");
const count = $("#count");
const status = $("#status");
const shareBox = $("#shareBox");
const shareUrl = $("#shareUrl");
const shareBtn = $("#shareBtn");

function updateCount() {
  count.textContent = `${fMsg.value.length} / 220`;
}

function readForm(forShare = false) {
  const rawMsg = fMsg.value.trim();
  const hasAnyInput = Boolean(fTo.value.trim() || rawMsg || fFrom.value.trim());
  return {
    to: fTo.value.trim() || (forShare || hasAnyInput ? "Friend" : DEFAULTS.to),
    msg: rawMsg || DEFAULTS.msg,
    from: fFrom.value.trim() || (forShare || hasAnyInput ? "A Friend" : DEFAULTS.from),
  };
}

function buildLink(d) {
  const url = new URL(location.href);
  url.hash = "";
  url.search = new URLSearchParams(d).toString();
  return url.toString();
}

function applyForm(forShare = false) {
  data = readForm(forShare);
  hasCustom = data.to !== DEFAULTS.to || data.msg !== DEFAULTS.msg || data.from !== DEFAULTS.from;
  const link = buildLink(data);
  try {
    history.replaceState(null, "", link);
  } catch {
    // ignore on restricted origins such as file://
  }
  render();
  return link;
}

function openMaker() {
  fTo.value = data.to === DEFAULTS.to ? "" : data.to;
  fMsg.value = data.msg === DEFAULTS.msg ? "" : data.msg;
  fFrom.value = data.from === DEFAULTS.from ? "" : data.from;
  status.textContent = "";
  shareBox.hidden = true;
  shareUrl.value = "";
  updateCount();
  maker.showModal();
  fTo.focus();
}

$("#makeBtn").addEventListener("click", openMaker);
$("#topMakeBtn").addEventListener("click", openMaker);

fMsg.addEventListener("input", updateCount);
$("#closeBtn").addEventListener("click", () => maker.close());
maker.addEventListener("click", (e) => {
  if (e.target === maker) maker.close(); // click on the backdrop
});

$("#previewBtn").addEventListener("click", () => {
  applyForm(false);
  maker.close();
  reset();
});

async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to legacy copy
    }
  }
  shareUrl.select();
  shareUrl.setSelectionRange(0, text.length);
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  }
}

$("#copyBtn").addEventListener("click", async () => {
  if (!fMsg.value.trim()) {
    status.textContent = "Please write a message first.";
    fMsg.focus();
    return;
  }
  const link = applyForm(true);
  shareUrl.value = link;
  shareBox.hidden = false;
  shareBtn.hidden = typeof navigator.share !== "function";

  const copied = await copyText(link);
  status.textContent = copied
    ? "Link copied! Send it to someone — they'll see your message when they open it."
    : "Your link is ready below — copy and send it!";
});

shareBtn.addEventListener("click", async () => {
  if (!shareUrl.value || typeof navigator.share !== "function") return;
  try {
    await navigator.share({
      title: `A gift for ${data.to}`,
      text: `${data.from} sent you a gift card`,
      url: shareUrl.value,
    });
  } catch {
    // user cancelled share sheet
  }
});

// ================= Start =================
addEventListener("resize", fit);
fit();
render();
