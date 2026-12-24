/* ==========================================================================
   chat鸡䴙䴘 — app.js
   A very serious AI chat interface that only ever answers with real bird calls.
   No build step, no dependencies, no network requests besides local audio.
   ========================================================================== */
(function () {
  "use strict";

  const STORAGE_KEY = "ji-piti.conversations.v1";
  const MAX_TEXT = 2000;
  const MAX_CONVERSATIONS = 60;
  const MAX_MESSAGES = 240;
  const WAVEFORM_BARS = 48;
  const GREBE_MARK = "assets/img/grebe-mark.svg";
  // 50 ms of silence — played once inside the first user gesture to unlock iOS/Safari audio.
  const SILENT_WAV =
    "data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA";

  const THINKING_LINES = [
    "正在清嗓子…",
    "正在翻鸟谱…",
    "正在把风声调小…",
    "正在和啄木鸟对暗号…",
    "快好了，它在找调…",
  ];

  const SVG_NS = "http://www.w3.org/2000/svg";
  const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)");
  const MOBILE_QUERY = window.matchMedia("(max-width: 960px)");

  // ---------- Small DOM helpers ----------

  function $(id) {
    return document.getElementById(id);
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function icon(name, extraClass) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "icon" + (extraClass ? " " + extraClass : ""));
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const use = document.createElementNS(SVG_NS, "use");
    use.setAttribute("href", "#i-" + name);
    svg.appendChild(use);
    return svg;
  }

  function link(href, text, extraClass) {
    const a = document.createElement("a");
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    if (extraClass) a.className = extraClass;
    a.textContent = text;
    return a;
  }

  // ---------- DOM references ----------

  const mainEl = $("main");
  const sidebar = $("sidebar");
  const sidebarScrim = $("sidebar-scrim");
  const menuBtn = $("menu-btn");
  const sidebarClose = $("sidebar-close");
  const newChatBtn = $("new-chat-btn");
  const mobileNewChat = $("mobile-new-chat");
  const historyList = $("history-list");
  const historyEmpty = $("history-empty");
  const openGalleryBtn = $("open-gallery");
  const openAboutBtn = $("open-about");

  const datasetStatus = $("dataset-status");
  const datasetStatusText = $("dataset-status-text");
  const hero = $("hero");
  const heroSub = document.querySelector(".hero-sub");
  const suggestions = $("suggestions");
  const chatScroll = $("chat-scroll");
  const messagesEl = $("messages");

  const composerForm = $("composer-form");
  const input = $("composer-input");
  const charCount = $("char-count");
  const sendBtn = $("send-btn");

  const toast = $("toast");
  const toastMsg = $("toast-msg");
  const toastAction = $("toast-action");
  const announcer = $("sr-announcer");

  const galleryDialog = $("gallery-dialog");
  const gallerySearch = $("gallery-search");
  const galleryResult = $("gallery-result");
  const galleryList = $("gallery-list");
  const galleryEmpty = $("gallery-empty");
  const gallerySub = $("gallery-sub");
  const galleryPlayerNote = $("gallery-player-note");
  const galleryCountBadge = $("gallery-count");

  const aboutDialog = $("about-dialog");
  const aboutRepoLink = $("about-repo-link");

  // ---------- Formatters & ids ----------

  const numberFmt = new Intl.NumberFormat("zh-CN");
  const timeFmt = new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const monthDayFmt = new Intl.DateTimeFormat("zh-CN", {
    month: "numeric",
    day: "numeric",
  });
  const fullDateFmt = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  let idCounter = 0;
  function newId(prefix) {
    idCounter += 1;
    return (
      prefix +
      "-" +
      Date.now().toString(36) +
      "-" +
      idCounter.toString(36) +
      Math.random().toString(36).slice(2, 6)
    );
  }

  function sameDay(a, b) {
    return (
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate()
    );
  }

  function formatHistoryTime(ts) {
    const d = new Date(ts);
    const now = new Date();
    if (Number.isNaN(d.getTime())) return "";
    if (sameDay(d, now)) return timeFmt.format(d);
    if (d.getFullYear() === now.getFullYear()) return monthDayFmt.format(d);
    return fullDateFmt.format(d);
  }

  function formatMessageTime(ts) {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? "" : timeFmt.format(d);
  }

  function formatFullTime(ts) {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? "" : fullDateFmt.format(d);
  }

  function formatTime(seconds) {
    const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return m + ":" + String(s).padStart(2, "0");
  }

  function titleFrom(text) {
    const clean = text.replace(/\s+/g, " ").trim();
    const chars = Array.from(clean);
    return chars.length > 24 ? chars.slice(0, 24).join("") + "…" : clean;
  }

  function truncateTitle(text, max) {
    const chars = Array.from(text);
    return chars.length > max ? chars.slice(0, max).join("") + "…" : text;
  }

  // ---------- State ----------

  let manifestData = null;
  let speciesList = [];
  let speciesById = new Map();
  let clipById = new Map();
  let allClipIds = [];
  let clipBag = [];
  let lastPickedClipId = null;

  let state = { conversations: [], activeId: null };
  let storageOK = true;
  let sidebarOpen = false;
  let pending = null; // { conversationId, userMessageId, timer, rotateTimer, lineIndex }
  let toastTimer = 0;
  let toastCleanupTimer = 0;
  let toastActionHandler = null;

  const galleryRowBySpecies = new Map();

  function getActiveConversation() {
    if (!state.activeId) return null;
    return state.conversations.find((c) => c.id === state.activeId) || null;
  }

  function findConversation(id) {
    return state.conversations.find((c) => c.id === id) || null;
  }

  function announce(text) {
    if (!announcer) return;
    announcer.textContent = "";
    window.setTimeout(() => {
      announcer.textContent = text;
    }, 30);
  }

  // ---------- Persistence ----------

  function loadConversations() {
    let raw = null;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch (err) {
      storageOK = false;
      return [];
    }
    if (!raw) return [];

    let data;
    try {
      data = JSON.parse(raw);
    } catch (err) {
      return [];
    }
    if (!Array.isArray(data)) return [];

    const cleaned = [];
    for (const item of data) {
      if (!item || typeof item !== "object") continue;
      if (typeof item.id !== "string" || !Array.isArray(item.messages)) continue;
      const createdAt = Number(item.createdAt) || Date.now();
      const updatedAt = Number(item.updatedAt) || createdAt;
      const msgs = [];

      for (const m of item.messages) {
        if (!m || typeof m !== "object") continue;
        const at = Number(m.at) || createdAt;
        if (m.role === "user" && typeof m.text === "string" && m.text.trim()) {
          const msg = { id: typeof m.id === "string" ? m.id : newId("m"), role: "user", at, text: m.text };
          // A reply interrupted by a page reload leaves a pending flag behind.
          if (m.pending) msg.stale = true;
          msgs.push(msg);
        } else if (m.role === "assistant" && typeof m.clipId === "string") {
          msgs.push({
            id: typeof m.id === "string" ? m.id : newId("m"),
            role: "assistant",
            at,
            clipId: m.clipId,
          });
        }
      }

      if (!msgs.length) continue;
      const title =
        typeof item.title === "string" && item.title.trim()
          ? item.title
          : titleFrom(msgs.find((m) => m.role === "user")?.text || "未命名对话");

      cleaned.push({
        id: item.id,
        title,
        createdAt,
        updatedAt,
        messages: msgs.slice(-MAX_MESSAGES),
      });
    }

    cleaned.sort((a, b) => b.updatedAt - a.updatedAt);
    return cleaned.slice(0, MAX_CONVERSATIONS);
  }

  function persist() {
    if (!storageOK) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.conversations));
    } catch (err) {
      storageOK = false;
      showToast("对话记录没能保存，可能是浏览器存储空间已满。", { duration: 6000 });
    }
  }

  function trimConversations() {
    if (state.conversations.length <= MAX_CONVERSATIONS) return;
    state.conversations.sort((a, b) => b.updatedAt - a.updatedAt);
    state.conversations.length = MAX_CONVERSATIONS;
  }

  // ---------- Toast ----------

  function hideToast() {
    window.clearTimeout(toastTimer);
    toast.classList.remove("is-visible");
    toastActionHandler = null;
    window.clearTimeout(toastCleanupTimer);
    toastCleanupTimer = window.setTimeout(() => {
      toast.hidden = true;
    }, 220);
  }

  function showToast(message, options) {
    options = options || {};
    window.clearTimeout(toastTimer);
    window.clearTimeout(toastCleanupTimer);
    toastMsg.textContent = message;

    if (options.actionLabel && typeof options.onAction === "function") {
      toastAction.hidden = false;
      toastAction.textContent = options.actionLabel;
      toastActionHandler = options.onAction;
    } else {
      toastAction.hidden = true;
      toastAction.textContent = "";
      toastActionHandler = null;
    }

    toast.hidden = false;
    toast.classList.remove("is-visible");
    // Force a reflow so the slide/fade transition replays for back-to-back toasts.
    void toast.offsetWidth;
    toast.classList.add("is-visible");
    toastTimer = window.setTimeout(hideToast, options.duration || 4200);
  }

  toastAction.addEventListener("click", () => {
    const handler = toastActionHandler;
    hideToast();
    if (handler) handler();
  });

  // ---------- Clip picking: a shuffled bag, never the same bird twice in a row ----------

  function shuffleIds(ids) {
    for (let i = ids.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = ids[i];
      ids[i] = ids[j];
      ids[j] = tmp;
    }
    return ids;
  }

  function refillClipBag(excludeId) {
    clipBag = allClipIds.filter((id) => id !== excludeId);
    shuffleIds(clipBag);
  }

  function pickNextClip(excludeId) {
    const exclude = excludeId || null;
    if (!allClipIds.length) return null;
    if (!clipBag.length) refillClipBag(exclude);
    let index = clipBag.findIndex((id) => id !== exclude);
    if (index === -1) {
      refillClipBag(exclude);
      index = 0;
    }
    const id = clipBag.splice(index, 1)[0];
    lastPickedClipId = id;
    return clipById.get(id) || null;
  }

  function pickSpeciesClip(species, excludeId) {
    if (!species || !species.clips.length) return null;
    const pool = species.clips.filter((c) => c.id !== excludeId);
    const list = pool.length ? pool : species.clips;
    return list[Math.floor(Math.random() * list.length)];
  }

  // ---------- Deterministic waveform shapes ----------

  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function waveformHeights(seed, count) {
    const rand = mulberry32(hashString(seed));
    const heights = [];
    let value = 0.55;
    for (let i = 0; i < count; i += 1) {
      const target = 0.12 + rand() * 0.88;
      value = value * 0.42 + target * 0.58;
      const shaped = 0.2 + Math.pow(Math.max(0, Math.min(1, value)), 0.85) * 0.8;
      heights.push(Math.max(0.18, Math.min(1, shaped)));
    }
    return heights;
  }

  // ---------- Single shared audio player ----------

  const audio = new Audio();
  audio.preload = "auto";

  const player = {
    kind: null, // "message" | "gallery"
    clip: null,
    speciesId: null,
    conversationId: null,
    messageId: null,
    state: "idle", // idle | loading | playing | paused | ended | blocked | error
    note: "",
    src: "",
    startRatio: null,
  };

  let loadToken = 0;
  let tickerId = 0;

  function audioSrcFor(clip) {
    return new URL("dataset/" + clip.file, document.baseURI).href;
  }

  function sourceMatches() {
    return !!player.clip && !!player.src && audio.src === player.src;
  }

  function activeDuration() {
    if (!player.clip) return 0;
    if (Number.isFinite(audio.duration) && audio.duration > 0) return audio.duration;
    return Number(player.clip.duration) || 0;
  }

  function startTicker() {
    if (tickerId) return;
    const step = function () {
      if (player.state !== "playing") {
        tickerId = 0;
        return;
      }
      updateActiveProgressUI();
      tickerId = window.requestAnimationFrame(step);
    };
    tickerId = window.requestAnimationFrame(step);
  }

  function stopTicker() {
    if (tickerId) window.cancelAnimationFrame(tickerId);
    tickerId = 0;
  }

  function handlePlayFailure(err) {
    if (err && err.name === "AbortError") {
      if (player.clip && player.state === "loading" && audio.paused) {
        setPlayerState("paused");
      }
      return;
    }
    if (err && err.name === "NotAllowedError") {
      setPlayerState("blocked", "浏览器拦住了自动播放，点一下播放键听听它怎么叫。");
      if (player.clip) {
        announce("浏览器拦住了自动播放。请点击播放键，收听" + player.clip.species.nameZh + "的鸣叫。");
      }
      return;
    }
    setPlayerState("error", "这段录音没能播放出来。检查网络后再点一次，或者换一只鸟。");
    announce("这段录音没能播放出来。");
  }

  function requestPlay(token) {
    if (!player.clip || token !== loadToken) return;
    let promise;
    try {
      promise = audio.play();
    } catch (err) {
      handlePlayFailure(err);
      return;
    }
    if (promise && typeof promise.then === "function") {
      promise.then(
        function () {},
        function (err) {
          if (token !== loadToken) return;
          handlePlayFailure(err);
        }
      );
    }
  }

  function selectClipForPlayback(target, clip, options) {
    if (!clip) return;
    options = options || {};
    loadToken += 1;
    const token = loadToken;
    stopTicker();

    player.kind = target.kind;
    player.clip = clip;
    player.speciesId = target.speciesId || null;
    player.conversationId = target.conversationId || null;
    player.messageId = target.messageId || null;
    player.state = "loading";
    player.note = "";
    player.src = audioSrcFor(clip);
    player.startRatio = options.startRatio == null ? null : options.startRatio;

    try {
      audio.pause();
    } catch (err) {
      /* noop */
    }
    audio.src = player.src;
    try {
      audio.load();
      audio.currentTime = 0;
    } catch (err) {
      /* noop */
    }

    syncPlaybackUI();
    requestPlay(token);
  }

  function resumePlayback() {
    if (!player.clip) return;
    if (player.state === "ended") {
      try {
        audio.currentTime = 0;
      } catch (err) {
        /* noop */
      }
    }
    setPlayerState("loading");
    requestPlay(loadToken);
  }

  function pausePlayback() {
    if (!player.clip || player.state !== "playing") return;
    try {
      audio.pause();
    } catch (err) {
      /* noop */
    }
    if (player.state === "playing") setPlayerState("paused");
  }

  function stopPlayback() {
    loadToken += 1;
    stopTicker();
    const hadSource = !!player.clip || !!player.src;

    player.kind = null;
    player.clip = null;
    player.speciesId = null;
    player.conversationId = null;
    player.messageId = null;
    player.state = "idle";
    player.note = "";
    player.src = "";
    player.startRatio = null;

    if (hadSource) {
      try {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      } catch (err) {
        /* noop */
      }
    }
    syncPlaybackUI();
  }

  function setPlayerState(next, note) {
    if (!player.clip && next !== "idle") return;
    const prev = player.state;
    player.state = next;
    player.note = note || "";

    if (next === "playing") startTicker();
    else stopTicker();

    if (player.clip) {
      const sp = player.clip.species;
      if (next === "playing" && prev !== "playing") {
        announce("正在播放" + sp.nameZh + "的鸣叫。");
      } else if (next === "ended" && prev !== "ended") {
        announce(sp.nameZh + "的鸣叫播放完了。");
      }
    }
    syncPlaybackUI();
  }

  function seekPlayerRatio(ratio) {
    if (!player.clip) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    if (player.state === "loading" || player.state === "blocked") {
      player.startRatio = clamped;
    }
    const dur = activeDuration();
    if (dur > 0) {
      try {
        audio.currentTime = clamped * dur;
      } catch (err) {
        player.startRatio = clamped;
      }
    }
    updateActiveProgressUI();
  }

  function applyStartRatio() {
    if (player.startRatio == null) return;
    const dur = activeDuration();
    if (!(dur > 0)) return;
    const ratio = Math.max(0, Math.min(1, player.startRatio));
    player.startRatio = null;
    try {
      audio.currentTime = ratio * dur;
    } catch (err) {
      /* noop */
    }
  }

  audio.addEventListener("playing", function () {
    if (!sourceMatches()) return;
    if (player.state !== "playing") setPlayerState("playing");
  });

  audio.addEventListener("pause", function () {
    if (!sourceMatches() || audio.ended || !audio.paused) return;
    if (player.state === "playing") setPlayerState("paused");
  });

  audio.addEventListener("ended", function () {
    if (!sourceMatches()) return;
    setPlayerState("ended");
  });

  audio.addEventListener("error", function () {
    if (!sourceMatches()) return;
    if (["loading", "playing", "paused"].indexOf(player.state) === -1) return;
    setPlayerState("error", "这段录音没能播放出来。检查网络后再点一次，或者换一只鸟。");
    announce("这段录音没能播放出来。");
  });

  audio.addEventListener("loadedmetadata", function () {
    if (!sourceMatches()) return;
    applyStartRatio();
    syncPlaybackUI();
  });

  audio.addEventListener("durationchange", function () {
    if (!sourceMatches()) return;
    applyStartRatio();
    updateActiveProgressUI();
  });

  audio.addEventListener("timeupdate", function () {
    if (!sourceMatches()) return;
    if (player.state === "playing" || player.state === "paused") updateActiveProgressUI();
  });

  // ---------- Playback UI sync ----------

  function findCard(conversationId, messageId) {
    const cards = messagesEl.querySelectorAll(".bird-card");
    for (const card of cards) {
      if (card.dataset.messageId === messageId && card.dataset.conversationId === conversationId) {
        return card;
      }
    }
    return null;
  }

  function isCardActive(card) {
    return (
      !!player.clip &&
      player.kind === "message" &&
      card.dataset.conversationId === player.conversationId &&
      card.dataset.messageId === player.messageId &&
      card.dataset.clipId === player.clip.id
    );
  }

  function paintCardProgress(card, ratio, cur, dur, valueText) {
    const wave = card.querySelector(".waveform");
    if (!wave) return;
    const bars = wave.querySelectorAll(".bar");
    const clamped = Math.max(0, Math.min(1, ratio));
    const count = Math.round(clamped * bars.length);
    if (Number(card.dataset.barCount) !== count) {
      for (let i = 0; i < bars.length; i += 1) {
        bars[i].classList.toggle("is-played", i < count);
      }
      card.dataset.barCount = String(count);
    }
    wave.setAttribute("aria-valuenow", String(Math.round(clamped * 100)));
    wave.setAttribute("aria-valuetext", valueText);
    const time = card.querySelector(".time");
    if (time) time.textContent = formatTime(cur) + " / " + formatTime(dur);
  }

  function resetCardUI(card) {
    card.dataset.state = "idle";
    card.dataset.barCount = "-1";
    const name = card.dataset.speciesName || "鸟";
    const playBtn = card.querySelector(".play-btn");
    if (playBtn) playBtn.setAttribute("aria-label", "播放" + name + "的鸣叫");
    const note = card.querySelector(".player-note");
    if (note) {
      note.hidden = true;
      note.textContent = "";
    }
    paintCardProgress(card, 0, 0, Number(card.dataset.duration) || 0, "尚未播放");
  }

  function setCardActiveUI(card) {
    card.dataset.state = player.state;
    const name = card.dataset.speciesName || "鸟";
    const playBtn = card.querySelector(".play-btn");
    let label = "播放" + name + "的鸣叫";
    if (player.state === "playing") label = "暂停" + name + "的鸣叫";
    else if (player.state === "loading") label = "正在加载" + name + "的鸣叫";
    else if (player.state === "paused") label = "继续播放" + name + "的鸣叫";
    else if (player.state === "ended") label = "重新播放" + name + "的鸣叫";
    else if (player.state === "blocked") label = "点击播放" + name + "的鸣叫";
    else if (player.state === "error") label = "重新加载" + name + "的鸣叫";
    if (playBtn) playBtn.setAttribute("aria-label", label);

    const note = card.querySelector(".player-note");
    let noteText = "";
    if (player.state === "blocked") {
      noteText = player.note || "浏览器拦住了自动播放，点一下播放键听听它怎么叫。";
    } else if (player.state === "error") {
      noteText = player.note || "这段录音没能播放出来。检查网络后再点一次，或者换一只鸟。";
    }
    if (note) {
      note.hidden = !noteText;
      note.textContent = noteText;
    }

    const dur = activeDuration() || Number(card.dataset.duration) || 0;
    let cur = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
    if (player.state === "ended") cur = dur;
    cur = Math.max(0, Math.min(cur, dur || cur));
    const ratio = dur > 0 ? Math.max(0, Math.min(1, cur / dur)) : 0;

    let valueText;
    if (player.state === "blocked") valueText = "等待点击播放";
    else if (player.state === "error") valueText = "加载失败";
    else if (player.state === "loading" && cur === 0) valueText = "正在加载";
    else if (player.state === "ended") valueText = "播放完毕";
    else valueText = Math.round(ratio * 100) + "%，" + formatTime(cur) + " / " + formatTime(dur);

    paintCardProgress(card, ratio, cur, dur, valueText);
  }

  function syncCardStates() {
    const cards = messagesEl.querySelectorAll(".bird-card");
    cards.forEach(function (card) {
      if (!card.dataset.clipId) return; // fallback card for a clip that no longer exists
      if (isCardActive(card)) setCardActiveUI(card);
      else resetCardUI(card);
    });
  }

  function updateActiveProgressUI() {
    if (!player.clip || player.kind !== "message") return;
    const card = findCard(player.conversationId, player.messageId);
    if (card && isCardActive(card)) setCardActiveUI(card);
  }

  function syncGalleryUI() {
    galleryRowBySpecies.forEach(function (row, spId) {
      const sp = speciesById.get(spId);
      if (!sp) return;
      const active = !!player.clip && player.kind === "gallery" && player.speciesId === spId;
      const st = active ? player.state : "idle";
      const highlighted = active && (st === "loading" || st === "playing" || st === "paused" || st === "blocked");
      row.classList.toggle("is-previewing", highlighted);
      row.dataset.state = st;
      const btn = row.querySelector(".gallery-play");
      if (btn) {
        let label = "试听" + sp.nameZh + "的鸣叫";
        if (st === "playing" || st === "loading") label = "暂停试听" + sp.nameZh + "的鸣叫";
        else if (st === "paused" || st === "blocked") label = "继续试听" + sp.nameZh + "的鸣叫";
        btn.setAttribute("aria-label", label);
      }
    });

    if (!galleryPlayerNote) return;
    if (!galleryDialog.open || player.kind !== "gallery" || !player.clip) {
      galleryPlayerNote.hidden = true;
      galleryPlayerNote.textContent = "";
      return;
    }
    const sp = player.clip.species;
    let text = "";
    switch (player.state) {
      case "loading":
      case "playing":
        text = "正在试听：" + sp.nameZh + " · “" + player.clip.translation + "”";
        break;
      case "paused":
        text = "已暂停：" + sp.nameZh;
        break;
      case "blocked":
        text = "点一下播放键，继续试听" + sp.nameZh + "。";
        break;
      case "ended":
        text = "听完了：" + sp.nameZh + "。再点一下，换一段它的鸣叫。";
        break;
      case "error":
        text = "这段录音没能播放出来，再点一次试试。";
        break;
      default:
        text = "";
    }
    galleryPlayerNote.hidden = !text;
    galleryPlayerNote.textContent = text;
  }

  function syncPlaybackUI() {
    syncCardStates();
    syncGalleryUI();
  }

  // ---------- First-gesture audio unlock (iOS / Safari) ----------

  let unlockAttached = false;

  function detachUnlockListeners() {
    if (!unlockAttached) return;
    unlockAttached = false;
    window.removeEventListener("pointerdown", unlockAudioOnce, true);
    window.removeEventListener("keydown", unlockAudioOnce, true);
    window.removeEventListener("touchstart", unlockAudioOnce, true);
  }

  function unlockAudioOnce() {
    detachUnlockListeners();
    if (player.clip) return;
    const token = ++loadToken;
    try {
      audio.src = SILENT_WAV;
      const promise = audio.play();
      if (promise && typeof promise.then === "function") {
        promise.then(
          function () {
            if (token !== loadToken || player.clip) return;
            try {
              audio.pause();
              audio.removeAttribute("src");
              audio.load();
            } catch (err) {
              /* noop */
            }
          },
          function () {}
        );
      }
    } catch (err) {
      /* noop */
    }
  }

  function attachUnlockListeners() {
    if (unlockAttached) return;
    unlockAttached = true;
    window.addEventListener("pointerdown", unlockAudioOnce, true);
    window.addEventListener("keydown", unlockAudioOnce, true);
    window.addEventListener("touchstart", unlockAudioOnce, { capture: true, passive: true });
  }

  // ---------- Message & card builders ----------

  function makeAvatar() {
    const img = document.createElement("img");
    img.className = "avatar";
    img.src = GREBE_MARK;
    img.width = 34;
    img.height = 34;
    img.alt = "";
    return img;
  }

  function makeAssistantMeta(ts) {
    const meta = el("div", "assistant-meta");
    const name = el("span", "assistant-name", "鸡䴙䴘");
    name.setAttribute("translate", "no");
    const time = document.createElement("time");
    time.className = "msg-time";
    const d = new Date(ts);
    if (!Number.isNaN(d.getTime())) {
      time.dateTime = d.toISOString();
      time.title = formatFullTime(ts);
    }
    time.textContent = formatMessageTime(ts);
    meta.append(name, time);
    return meta;
  }

  function buildUserMessage(msg, conversationId) {
    const wrap = el("div", "msg msg-user");
    wrap.dataset.messageId = msg.id;
    wrap.dataset.conversationId = conversationId;
    wrap.append(el("div", "user-bubble", msg.text));
    if (msg.stale) {
      wrap.append(el("p", "msg-note", "上次这只鸟没来得及开口，再发一次试试。"));
    }
    return wrap;
  }

  function buildThinkingNode() {
    const wrap = el("div", "msg msg-assistant msg-thinking");
    wrap.dataset.pendingId = pending.userMessageId;
    const body = el("div", "assistant-body");
    const bubble = el("div", "thinking");
    bubble.setAttribute("role", "status");

    const bars = el("span", "thinking-bars");
    bars.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 4; i += 1) bars.append(document.createElement("i"));

    const line = THINKING_LINES[pending.lineIndex % THINKING_LINES.length];
    bubble.append(bars, el("span", "thinking-text", line));
    body.append(makeAssistantMeta(Date.now()), bubble);
    wrap.append(makeAvatar(), body);
    return wrap;
  }

  function creditSeparator() {
    const sep = el("span", "credit-sep", " · ");
    sep.setAttribute("aria-hidden", "true");
    return sep;
  }

  function textActionButton(action, label, iconName, extraClass, title) {
    const btn = el("button", "text-btn");
    btn.type = "button";
    btn.dataset.action = action;
    if (title) btn.title = title;
    if (iconName) btn.append(icon(iconName, extraClass));
    btn.append(el("span", "", label));
    return btn;
  }

  function buildBirdCard(message, conversationId) {
    const clip = clipById.get(message.clipId);
    const card = el("article", "bird-card");
    const nameId = "bird-name-" + message.id;
    card.dataset.messageId = message.id;
    card.dataset.conversationId = conversationId;
    card.dataset.clipId = clip ? clip.id : "";
    card.dataset.state = "idle";
    card.setAttribute("aria-labelledby", nameId);

    if (!clip) {
      card.classList.add("is-missing");
      const head = el("div", "bird-head");
      const h = el("h2", "bird-name", "这只鸟飞走了");
      h.id = nameId;
      head.append(h);
      const note = el(
        "p",
        "missing-note",
        "这段录音已经不在数据集里了。换一只鸟，或者重新问一次吧。"
      );
      const foot = el("div", "card-foot");
      const actions = el("div", "card-actions");
      actions.append(
        textActionButton("regenerate", "换一只鸟", "shuffle", "", "从鸟谱里另选一段鸟鸣")
      );
      foot.append(actions);
      card.append(head, note, foot);
      return card;
    }

    const sp = clip.species;
    const src = clip.source || {};
    card.dataset.speciesName = sp.nameZh;
    card.dataset.duration = String(clip.duration);

    const head = el("div", "bird-head");
    const name = el("h2", "bird-name", sp.nameZh);
    name.id = nameId;
    name.setAttribute("translate", "no");

    const taxon = el("p", "bird-taxon");
    const en = el("span", "bird-en", sp.nameEn);
    en.lang = "en";
    const sep = el("span", "bird-sep", "·");
    sep.setAttribute("aria-hidden", "true");
    const latin = el("span", "bird-latin", sp.scientificName);
    latin.lang = "la";
    taxon.append(en, sep, latin);
    head.append(name, taxon);

    const playerRow = el("div", "player");
    const playBtn = el("button", "play-btn");
    playBtn.type = "button";
    playBtn.dataset.action = "play";
    playBtn.setAttribute("aria-label", "播放" + sp.nameZh + "的鸣叫");
    playBtn.append(icon("play", "icon-play"), icon("pause", "icon-pause"), icon("replay", "icon-replay"));

    const wave = el("div", "waveform");
    wave.setAttribute("role", "slider");
    wave.setAttribute("tabindex", "0");
    wave.setAttribute("aria-label", sp.nameZh + "鸣叫的播放进度");
    wave.setAttribute("aria-valuemin", "0");
    wave.setAttribute("aria-valuemax", "100");
    wave.setAttribute("aria-valuenow", "0");
    wave.setAttribute("aria-valuetext", "尚未播放");
    const heights = waveformHeights(clip.id + ":" + clip.duration, WAVEFORM_BARS);
    heights.forEach(function (h, i) {
      const bar = el("span", "bar");
      bar.style.setProperty("--h", h.toFixed(3));
      bar.style.setProperty("--i", String(i));
      wave.append(bar);
    });

    const time = el("span", "time", "0:00 / " + formatTime(clip.duration));
    time.setAttribute("aria-hidden", "true");
    const note = el("p", "player-note");
    note.hidden = true;
    playerRow.append(playBtn, wave, time, note);

    const translation = el("div", "translation");
    translation.append(
      el("span", "translation-label", "鸟语翻译"),
      el("p", "translation-text", clip.translation)
    );

    const foot = el("div", "card-foot");
    const credit = el("p", "credit");
    credit.append(document.createTextNode("录音："));
    credit.append(link(src.authorUrl || src.observationUrl || "#", src.author || "佚名"));
    credit.append(creditSeparator());
    credit.append(link(src.licenseUrl || "https://creativecommons.org/", src.license || src.licenseShort || "CC"));
    credit.append(creditSeparator());
    const obs = link(src.observationUrl || "https://www.inaturalist.org/", "iNaturalist 观察记录");
    obs.append(icon("external"));
    credit.append(obs);

    const actions = el("div", "card-actions");
    actions.append(
      textActionButton("regenerate", "换一只鸟", "shuffle", "", "从鸟谱里另选一段鸟鸣")
    );
    const copyBtn = el("button", "text-btn");
    copyBtn.type = "button";
    copyBtn.dataset.action = "copy";
    copyBtn.title = "复制鸟语翻译和录音署名";
    copyBtn.append(icon("copy", "icon-copy"), icon("check", "icon-check"), el("span", "", "复制"));
    actions.append(copyBtn);

    foot.append(credit, actions);
    card.append(head, playerRow, translation, foot);
    return card;
  }

  function buildAssistantMessage(msg, conversationId) {
    const wrap = el("div", "msg msg-assistant");
    wrap.dataset.messageId = msg.id;
    wrap.dataset.conversationId = conversationId;
    const body = el("div", "assistant-body");
    body.append(makeAssistantMeta(msg.at), buildBirdCard(msg, conversationId));
    wrap.append(makeAvatar(), body);
    return wrap;
  }

  // ---------- Card actions ----------

  function activeMessageForCard(card) {
    const convo = getActiveConversation();
    if (!convo || convo.id !== card.dataset.conversationId) return null;
    return (
      convo.messages.find(function (m) {
        return m.id === card.dataset.messageId && m.role === "assistant";
      }) || null
    );
  }

  function toggleCardPlayback(card) {
    const clip = clipById.get(card.dataset.clipId);
    if (!clip) return;
    const active = isCardActive(card);
    if (!active || player.state === "idle" || player.state === "error") {
      selectClipForPlayback(
        {
          kind: "message",
          conversationId: card.dataset.conversationId,
          messageId: card.dataset.messageId,
        },
        clip
      );
      return;
    }
    if (player.state === "playing") {
      pausePlayback();
      return;
    }
    if (player.state === "loading") return;
    if (player.state === "paused" || player.state === "blocked" || player.state === "ended") {
      resumePlayback();
    }
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(
        function () {
          return true;
        },
        function () {
          return legacyCopy(text);
        }
      );
    }
    return Promise.resolve(legacyCopy(text));
  }

  function legacyCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (err) {
      ok = false;
    }
    ta.remove();
    return ok;
  }

  function markCopied(btn) {
    btn.classList.add("is-done");
    const label = btn.querySelector("span");
    if (label) label.textContent = "已复制";
    announce("已复制这段鸟语翻译和录音署名。");
    if (btn._copyTimer) window.clearTimeout(btn._copyTimer);
    btn._copyTimer = window.setTimeout(function () {
      if (!btn.isConnected) return;
      btn.classList.remove("is-done");
      const text = btn.querySelector("span");
      if (text) text.textContent = "复制";
    }, 1800);
  }

  function handleCopy(card, btn) {
    const msg = activeMessageForCard(card);
    const clip = msg ? clipById.get(msg.clipId) : null;
    if (!clip) {
      showToast("这只鸟飞走了，没有可复制的资料。");
      return;
    }
    const sp = clip.species;
    const src = clip.source || {};
    const lines = [
      "【" + sp.nameZh + "】" + sp.nameEn + "（" + sp.scientificName + "）",
      "鸟语翻译：" + clip.translation,
      "录音：" + (src.author || "佚名") + " · " + (src.license || src.licenseShort || "CC"),
      "来源：" + (src.observationUrl || "https://www.inaturalist.org/"),
      "—— chat鸡䴙䴘，只会鸟叫的 AI",
    ];
    copyText(lines.join("\n")).then(function (ok) {
      if (ok) markCopied(btn);
      else showToast("复制没有成功，请手动选中文字复制。");
    });
  }

  function handleRegenerate(card) {
    const convo = getActiveConversation();
    if (!convo || convo.id !== card.dataset.conversationId) return;
    const msg = activeMessageForCard(card);
    if (!msg) return;
    const clip = pickNextClip(msg.clipId);
    if (!clip) {
      showToast("鸟谱里暂时没有别的鸟叫了。");
      return;
    }
    msg.clipId = clip.id;
    convo.updatedAt = Date.now();
    persist();
    const newCard = buildBirdCard(msg, convo.id);
    card.replaceWith(newCard);
    updateHistory();
    selectClipForPlayback(
      { kind: "message", conversationId: convo.id, messageId: msg.id },
      clip
    );
    announce("换了一只：" + clip.species.nameZh + "。");
  }

  messagesEl.addEventListener("click", function (e) {
    const btn = e.target.closest ? e.target.closest("button[data-action]") : null;
    if (!btn || !messagesEl.contains(btn)) return;
    const card = btn.closest(".bird-card");
    if (!card) return;
    const action = btn.dataset.action;
    if (action === "play") toggleCardPlayback(card);
    else if (action === "regenerate") handleRegenerate(card);
    else if (action === "copy") handleCopy(card, btn);
  });

  // ---------- Waveform scrubbing ----------

  let dragSeek = null;

  function waveformRatio(wave, clientX) {
    const rect = wave.getBoundingClientRect();
    if (!rect.width) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  }

  function activeRatio() {
    if (!player.clip) return 0;
    if (player.state === "ended") return 1;
    const dur = activeDuration();
    if (!(dur > 0)) return 0;
    const cur = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
    return Math.max(0, Math.min(1, cur / dur));
  }

  messagesEl.addEventListener("pointerdown", function (e) {
    const wave = e.target.closest ? e.target.closest(".waveform") : null;
    if (!wave || !messagesEl.contains(wave)) return;
    const card = wave.closest(".bird-card");
    if (!card || !card.dataset.clipId) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const clip = clipById.get(card.dataset.clipId);
    if (!clip) return;

    e.preventDefault();
    const ratio = waveformRatio(wave, e.clientX);
    try {
      wave.focus({ preventScroll: true });
    } catch (err) {
      /* noop */
    }

    const active = isCardActive(card);
    if (!active || player.state === "idle" || player.state === "error") {
      selectClipForPlayback(
        {
          kind: "message",
          conversationId: card.dataset.conversationId,
          messageId: card.dataset.messageId,
        },
        clip,
        { startRatio: ratio }
      );
    } else {
      const wasEnded = player.state === "ended";
      const wasPausedLike = player.state === "paused" || player.state === "blocked";
      if (wasEnded) setPlayerState("paused");
      seekPlayerRatio(ratio);
      if (wasEnded || wasPausedLike) resumePlayback();
    }

    dragSeek = { pointerId: e.pointerId, wave: wave, card: card };
    try {
      wave.setPointerCapture(e.pointerId);
    } catch (err) {
      /* noop */
    }
  });

  window.addEventListener("pointermove", function (e) {
    if (!dragSeek || e.pointerId !== dragSeek.pointerId) return;
    const ratio = waveformRatio(dragSeek.wave, e.clientX);
    if (!isCardActive(dragSeek.card)) return;
    if (player.state === "playing" || player.state === "paused" || player.state === "loading") {
      seekPlayerRatio(ratio);
    } else {
      player.startRatio = ratio;
    }
  });

  function endSeekDrag(e) {
    if (!dragSeek || e.pointerId !== dragSeek.pointerId) return;
    try {
      dragSeek.wave.releasePointerCapture(e.pointerId);
    } catch (err) {
      /* noop */
    }
    dragSeek = null;
  }
  window.addEventListener("pointerup", endSeekDrag);
  window.addEventListener("pointercancel", endSeekDrag);

  messagesEl.addEventListener("keydown", function (e) {
    const wave = e.target.closest ? e.target.closest(".waveform") : null;
    if (!wave || !messagesEl.contains(wave)) return;
    const card = wave.closest(".bird-card");
    if (!card || !card.dataset.clipId) return;
    const clip = clipById.get(card.dataset.clipId);
    if (!clip) return;

    const active = isCardActive(card);
    const current = active ? activeRatio() : 0;
    let ratio = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") ratio = Math.min(1, current + 0.05);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") ratio = Math.max(0, current - 0.05);
    else if (e.key === "Home") ratio = 0;
    else if (e.key === "End") ratio = 1;
    else return;

    e.preventDefault();
    if (!active || player.state === "idle" || player.state === "error") {
      selectClipForPlayback(
        {
          kind: "message",
          conversationId: card.dataset.conversationId,
          messageId: card.dataset.messageId,
        },
        clip,
        { startRatio: ratio }
      );
      return;
    }

    const wasEnded = player.state === "ended";
    const wasPausedLike = player.state === "paused" || player.state === "blocked";
    if (wasEnded) setPlayerState("paused");
    seekPlayerRatio(ratio);
    if (wasEnded || wasPausedLike) resumePlayback();
  });

  // ---------- Conversation rendering ----------

  function updateHeroVisibility() {
    hero.hidden = messagesEl.children.length > 0;
  }

  let stickToBottom = true;

  function scrollToBottom(smooth) {
    const top = chatScroll.scrollHeight;
    stickToBottom = true;
    if (smooth && !REDUCED_MOTION.matches) {
      chatScroll.scrollTo({ top: top, behavior: "smooth" });
    } else {
      chatScroll.scrollTop = top;
    }
  }

  function keepChatAtBottom() {
    if (stickToBottom) chatScroll.scrollTop = chatScroll.scrollHeight;
  }

  function removeThinkingNodes(userMessageId) {
    const nodes = messagesEl.querySelectorAll(".msg-thinking");
    nodes.forEach(function (node) {
      if (node.dataset.pendingId === userMessageId) node.remove();
    });
  }

  function appendThinkingNode() {
    if (!pending) return;
    removeThinkingNodes(pending.userMessageId);
    messagesEl.append(buildThinkingNode());
  }

  function thinkingTextNode() {
    if (!pending) return null;
    const nodes = messagesEl.querySelectorAll(".msg-thinking");
    for (const node of nodes) {
      if (node.dataset.pendingId === pending.userMessageId) {
        return node.querySelector(".thinking-text");
      }
    }
    return null;
  }

  function renderActiveConversation() {
    const convo = getActiveConversation();
    messagesEl.replaceChildren();

    if (!convo) {
      hero.hidden = false;
      messagesEl.setAttribute("aria-busy", "false");
      syncPlaybackUI();
      updateHistory();
      updateComposerState();
      chatScroll.scrollTop = 0;
      return;
    }

    convo.messages.forEach(function (msg) {
      if (msg.role === "user") messagesEl.append(buildUserMessage(msg, convo.id));
      else messagesEl.append(buildAssistantMessage(msg, convo.id));
    });

    const isPendingHere = !!pending && pending.conversationId === convo.id;
    if (isPendingHere) appendThinkingNode();
    messagesEl.setAttribute("aria-busy", isPendingHere ? "true" : "false");
    updateHeroVisibility();
    syncPlaybackUI();
    updateHistory();
    updateComposerState();
    scrollToBottom(false);
  }

  function updateHistory() {
    historyList.replaceChildren();
    const sorted = state.conversations.slice().sort(function (a, b) {
      return b.updatedAt - a.updatedAt;
    });
    historyEmpty.hidden = sorted.length > 0;

    sorted.forEach(function (convo) {
      const li = el("li", "history-item");
      const isActive = convo.id === state.activeId;
      if (isActive) li.classList.add("is-active");

      const openBtn = el("button", "history-open");
      openBtn.type = "button";
      openBtn.dataset.conversationId = convo.id;
      if (isActive) openBtn.setAttribute("aria-current", "true");
      const title = el("span", "history-title", convo.title);
      title.title = convo.title;
      const time = document.createElement("time");
      time.className = "history-time";
      time.dateTime = new Date(convo.updatedAt).toISOString();
      time.textContent = formatHistoryTime(convo.updatedAt);
      time.title = formatFullTime(convo.updatedAt);
      openBtn.append(title, time);

      const delBtn = el("button", "history-delete");
      delBtn.type = "button";
      delBtn.dataset.deleteId = convo.id;
      delBtn.title = "删除对话";
      delBtn.setAttribute("aria-label", "删除对话：" + convo.title);
      delBtn.append(icon("trash"));

      li.append(openBtn, delBtn);
      historyList.append(li);
    });
  }

  function syncUrl() {
    try {
      const params = new URLSearchParams(window.location.search);
      if (state.activeId) params.set("c", state.activeId);
      else params.delete("c");
      const qs = params.toString();
      const next =
        window.location.pathname + (qs ? "?" + qs : "") + window.location.hash;
      window.history.replaceState(null, "", next);
    } catch (err) {
      /* History API can be unavailable in sandboxed frames or some file:// setups. */
    }
  }

  function openConversation(id) {
    const convo = findConversation(id);
    if (!convo) return;
    const fromSidebar = sidebarOpen;
    if (state.activeId === id) {
      if (fromSidebar) closeSidebar({ returnFocus: true });
      return;
    }
    state.activeId = id;
    syncUrl();
    renderActiveConversation();
    if (fromSidebar) closeSidebar({ returnFocus: true });
  }

  function startNewChat() {
    const fromSidebar = sidebarOpen;
    if (state.activeId !== null) {
      state.activeId = null;
      renderActiveConversation();
    } else {
      chatScroll.scrollTop = 0;
      updateHistory();
      updateComposerState();
    }
    syncUrl();
    if (fromSidebar) closeSidebar({ returnFocus: false });
    try {
      input.focus({ preventScroll: true });
    } catch (err) {
      input.focus();
    }
  }

  function deleteConversation(id) {
    const index = state.conversations.findIndex(function (c) {
      return c.id === id;
    });
    if (index < 0) return;
    const wasActive = state.activeId === id;
    const removed = state.conversations[index];

    if (pending && pending.conversationId === id) cancelPending();
    if (player.kind === "message" && player.conversationId === id) stopPlayback();

    state.conversations.splice(index, 1);
    if (wasActive) {
      state.activeId = null;
      syncUrl();
      renderActiveConversation();
    } else {
      updateHistory();
      updateComposerState();
    }
    persist();

    showToast("已删除「" + truncateTitle(removed.title, 16) + "」", {
      actionLabel: "撤销",
      duration: 6500,
      onAction: function () {
        undoConversationDelete(removed, index);
      },
    });
  }

  function undoConversationDelete(convo, index) {
    if (findConversation(convo.id)) return;
    if (state.conversations.length >= MAX_CONVERSATIONS) {
      state.conversations.sort(function (a, b) {
        return b.updatedAt - a.updatedAt;
      });
      state.conversations.length = MAX_CONVERSATIONS - 1;
    }
    state.conversations.splice(Math.min(index, state.conversations.length), 0, convo);
    if (state.activeId === null) {
      state.activeId = convo.id;
      syncUrl();
      renderActiveConversation();
    } else {
      updateHistory();
      updateComposerState();
    }
    persist();
    announce("已恢复对话：" + convo.title);
  }

  // ---------- Sending & the thinking pause ----------

  function cancelPending() {
    if (!pending) return;
    window.clearTimeout(pending.timer);
    window.clearInterval(pending.rotateTimer);
    const userId = pending.userMessageId;
    const convo = findConversation(pending.conversationId);
    if (convo) {
      const userMsg = convo.messages.find(function (m) {
        return m.id === userId;
      });
      if (userMsg) {
        delete userMsg.pending;
        userMsg.stale = true;
      }
    }
    pending = null;
    removeThinkingNodes(userId);
    messagesEl.setAttribute("aria-busy", "false");
    updateComposerState();
  }

  function startReply(convo, userMsg) {
    pending = {
      conversationId: convo.id,
      userMessageId: userMsg.id,
      lineIndex: 0,
      timer: 0,
      rotateTimer: 0,
    };
    persist();
    appendThinkingNode();
    messagesEl.setAttribute("aria-busy", "true");
    updateComposerState();
    scrollToBottom(false);

    pending.rotateTimer = window.setInterval(function () {
      if (!pending) return;
      pending.lineIndex = (pending.lineIndex + 1) % THINKING_LINES.length;
      const textNode = thinkingTextNode();
      if (textNode) textNode.textContent = THINKING_LINES[pending.lineIndex];
    }, 560);

    const convoId = convo.id;
    const userMsgId = userMsg.id;
    const delay = 1150 + Math.round(Math.random() * 700);
    pending.timer = window.setTimeout(function () {
      finishReply(convoId, userMsgId);
    }, delay);
  }

  function finishReply(conversationId, userMessageId) {
    if (
      !pending ||
      pending.conversationId !== conversationId ||
      pending.userMessageId !== userMessageId
    ) {
      return;
    }
    window.clearTimeout(pending.timer);
    window.clearInterval(pending.rotateTimer);
    pending = null;
    messagesEl.setAttribute("aria-busy", "false");
    removeThinkingNodes(userMessageId);

    const convo = findConversation(conversationId);
    if (!convo) {
      updateComposerState();
      return;
    }

    const userMsg = convo.messages.find(function (m) {
      return m.id === userMessageId;
    });
    if (userMsg) {
      delete userMsg.pending;
      delete userMsg.stale;
    }

    const excludeId =
      player.clip && player.kind === "message" ? player.clip.id : lastPickedClipId;
    const clip = pickNextClip(excludeId);
    const at = Date.now();
    const reply = { id: newId("m"), role: "assistant", at: at, clipId: clip ? clip.id : "" };

    if (clip) {
      convo.messages.push(reply);
      if (convo.messages.length > MAX_MESSAGES) {
        convo.messages.splice(0, convo.messages.length - MAX_MESSAGES);
      }
    }
    convo.updatedAt = at;
    persist();

    if (clip) {
      if (state.activeId === conversationId) {
        messagesEl.append(buildAssistantMessage(reply, conversationId));
        updateHeroVisibility();
        syncPlaybackUI();
        scrollToBottom(true);
        selectClipForPlayback(
          { kind: "message", conversationId: conversationId, messageId: reply.id },
          clip
        );
      } else {
        showToast("「" + clip.species.nameZh + "」的回复到了。", {
          actionLabel: "去听听",
          duration: 5600,
          onAction: function () {
            openConversation(conversationId);
          },
        });
        announce("新回复到了：" + clip.species.nameZh + "的鸣叫。");
      }
    }

    updateHistory();
    updateComposerState();
  }

  function handleSend(text, options) {
    options = options || {};
    const value = String(text || "").trim().slice(0, MAX_TEXT);
    if (!value) return;
    if (!manifestData) {
      showToast("鸟鸣数据集还没准备好，稍等一下。");
      return;
    }
    if (pending) {
      showToast("正在挑下一只鸟，稍等一下。");
      return;
    }

    const now = Date.now();
    let convo = getActiveConversation();
    if (!convo) {
      convo = {
        id: newId("c"),
        title: titleFrom(value),
        createdAt: now,
        updatedAt: now,
        messages: [],
      };
      state.conversations.unshift(convo);
      state.activeId = convo.id;
      syncUrl();
    }

    const userMsg = { id: newId("m"), role: "user", at: now, text: value, pending: true };
    convo.messages.push(userMsg);
    convo.updatedAt = now;
    if (convo.messages.length > MAX_MESSAGES) {
      convo.messages.splice(0, convo.messages.length - MAX_MESSAGES);
    }
    trimConversations();

    input.value = "";
    autoResize();
    updateCharCount();
    updateComposerState();

    hero.hidden = true;
    messagesEl.append(buildUserMessage(userMsg, convo.id));
    updateHistory();
    startReply(convo, userMsg);

    if (options.focusComposer) {
      try {
        input.focus({ preventScroll: true });
      } catch (err) {
        input.focus();
      }
    }
  }

  // ---------- Composer ----------

  function autoResize() {
    input.style.height = "auto";
    const next = Math.min(Math.max(input.scrollHeight, 40), 180);
    input.style.height = next + "px";
  }

  function updateCharCount() {
    const len = input.value.length;
    if (len >= 1600) {
      charCount.hidden = false;
      charCount.textContent = numberFmt.format(len) + " / " + numberFmt.format(MAX_TEXT);
      charCount.classList.toggle("is-limit", len >= 1950);
    } else {
      charCount.hidden = true;
      charCount.textContent = "";
      charCount.classList.remove("is-limit");
    }
  }

  function updateComposerState() {
    const hasData = !!manifestData;
    const busy = !!pending;
    input.disabled = !hasData;
    sendBtn.disabled = !hasData || busy || !input.value.trim();
    sendBtn.setAttribute("aria-label", busy ? "正在挑选鸟鸣，请稍候" : "发送消息");
    composerForm.classList.toggle("is-busy", busy);
    const btns = suggestions.querySelectorAll(".suggestion");
    btns.forEach(function (btn) {
      btn.disabled = !hasData || busy;
    });
  }

  // ---------- Sidebar (mobile drawer) ----------

  function focusQuietly(node) {
    if (!node) return;
    try {
      node.focus({ preventScroll: true });
    } catch (err) {
      try {
        node.focus();
      } catch (e) {
        /* noop */
      }
    }
  }

  function syncSidebarState() {
    if (!MOBILE_QUERY.matches) {
      sidebarOpen = false;
      sidebar.classList.remove("is-open");
      sidebarScrim.classList.remove("is-visible");
      sidebar.inert = false;
      mainEl.inert = false;
      menuBtn.setAttribute("aria-expanded", "false");
    } else {
      sidebar.inert = !sidebarOpen;
      mainEl.inert = sidebarOpen;
    }
  }

  function openSidebar() {
    if (!MOBILE_QUERY.matches) return;
    sidebarOpen = true;
    sidebar.classList.add("is-open");
    sidebarScrim.classList.add("is-visible");
    menuBtn.setAttribute("aria-expanded", "true");
    sidebar.inert = false;
    mainEl.inert = true;
    focusQuietly(sidebarClose);
  }

  function closeSidebar(options) {
    options = options || {};
    const wasOpen = sidebarOpen;
    sidebarOpen = false;
    sidebar.classList.remove("is-open");
    sidebarScrim.classList.remove("is-visible");
    menuBtn.setAttribute("aria-expanded", "false");
    if (MOBILE_QUERY.matches) {
      sidebar.inert = true;
      mainEl.inert = false;
    } else {
      sidebar.inert = false;
      mainEl.inert = false;
    }
    if (wasOpen && options.returnFocus && MOBILE_QUERY.matches) focusQuietly(menuBtn);
  }

  // ---------- Dialogs ----------

  function openDialog(dialog) {
    if (!dialog || dialog.open) return;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }

  function closeDialog(dialog) {
    if (!dialog || !dialog.open) return;
    try {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    } catch (err) {
      dialog.removeAttribute("open");
    }
  }

  function bindDialog(dialog) {
    dialog.addEventListener("click", function (e) {
      if (e.target === dialog) {
        closeDialog(dialog);
        return;
      }
      const closer = e.target.closest ? e.target.closest("[data-close-dialog]") : null;
      if (closer && dialog.contains(closer)) closeDialog(dialog);
    });
  }

  function openGallery() {
    if (!manifestData) {
      showToast("鸟鸣图鉴还没准备好。");
      return;
    }
    if (sidebarOpen) closeSidebar({ returnFocus: false });
    gallerySearch.value = "";
    filterGallery();
    if (galleryPlayerNote) {
      galleryPlayerNote.hidden = true;
      galleryPlayerNote.textContent = "";
    }
    syncGalleryUI();
    openDialog(galleryDialog);
    focusQuietly(gallerySearch);
  }

  function openAbout() {
    if (sidebarOpen) closeSidebar({ returnFocus: false });
    openDialog(aboutDialog);
  }

  // ---------- Gallery ----------

  function renderGallery() {
    galleryList.replaceChildren();
    galleryRowBySpecies.clear();

    speciesList.forEach(function (sp) {
      const li = el("li", "gallery-row");
      li.dataset.speciesId = sp.id;
      li.dataset.state = "idle";

      const btn = el("button", "gallery-play");
      btn.type = "button";
      btn.dataset.galleryPlay = "true";
      btn.setAttribute("aria-label", "试听" + sp.nameZh + "的鸣叫");
      btn.append(icon("play", "icon-play"), icon("pause", "icon-pause"));

      const info = el("div", "gallery-info");
      const titleLine = el("div", "gallery-title-line");
      const h3 = el("h3", "", sp.nameZh);
      h3.setAttribute("translate", "no");
      const count = el("span", "gallery-count", numberFmt.format(sp.clips.length) + " 段鸣叫");
      titleLine.append(h3, count);

      const taxon = el("p", "gallery-taxon");
      const en = el("span", "", sp.nameEn);
      en.lang = "en";
      const sep1 = el("span", "", "·");
      sep1.setAttribute("aria-hidden", "true");
      const latin = el("i", "", sp.scientificName);
      latin.lang = "la";
      const sep2 = el("span", "", "·");
      sep2.setAttribute("aria-hidden", "true");
      const taxonLink = link(sp.taxonUrl || "https://www.inaturalist.org/", "iNaturalist 分类", "gallery-link");
      taxonLink.setAttribute("aria-label", "在 iNaturalist 查看" + sp.nameZh + "的分类页（新窗口）");
      taxonLink.append(icon("external"));
      taxon.append(en, sep1, latin, sep2, taxonLink);

      info.append(titleLine, taxon, el("p", "gallery-note", sp.note || ""));
      li.append(btn, info);

      galleryRowBySpecies.set(sp.id, li);
      galleryList.append(li);
    });

    const speciesCountText = numberFmt.format(speciesList.length);
    const clipCountText = numberFmt.format(allClipIds.length);
    if (gallerySub) gallerySub.textContent = speciesCountText + " 种鸟 · " + clipCountText + " 段真实鸣叫";
    filterGallery();
  }

  function filterGallery() {
    const query = gallerySearch.value.trim().toLowerCase();
    const tokens = query.split(/\s+/).filter(Boolean);
    let shown = 0;

    speciesList.forEach(function (sp) {
      const hay = (sp.nameZh + " " + sp.nameEn + " " + sp.scientificName).toLowerCase();
      const match = tokens.every(function (token) {
        return hay.indexOf(token) !== -1;
      });
      const row = galleryRowBySpecies.get(sp.id);
      if (row) row.hidden = !match;
      if (match) shown += 1;
    });

    galleryEmpty.hidden = shown > 0;
    if (!tokens.length) {
      galleryResult.textContent =
        "共 " + numberFmt.format(speciesList.length) + " 种 · " + numberFmt.format(allClipIds.length) + " 段鸣叫";
    } else if (shown > 0) {
      galleryResult.textContent = "找到 " + numberFmt.format(shown) + " 种";
    } else {
      galleryResult.textContent = "找到 0 种";
    }
  }

  function toggleSpeciesPreview(sp) {
    const active = player.kind === "gallery" && player.speciesId === sp.id && !!player.clip;
    if (active) {
      const currentClip = player.clip;
      if (player.state === "playing") {
        pausePlayback();
        return;
      }
      if (player.state === "loading") return;
      if (player.state === "paused" || player.state === "blocked") {
        resumePlayback();
        return;
      }
      if (player.state === "error") {
        selectClipForPlayback({ kind: "gallery", speciesId: sp.id }, currentClip);
        return;
      }
    }
    const exclude = active && player.clip ? player.clip.id : null;
    const clip = pickSpeciesClip(sp, exclude);
    if (clip) selectClipForPlayback({ kind: "gallery", speciesId: sp.id }, clip);
  }

  function setupRepoLink() {
    const host = window.location.hostname.toLowerCase();
    const m = host.match(/^([^.]+)\.github\.io$/);
    if (!m) {
      aboutRepoLink.hidden = true;
      return;
    }
    const segments = window.location.pathname.split("/").filter(Boolean);
    let repo;
    if (segments.length) {
      try {
        repo = decodeURIComponent(segments[0]);
      } catch (err) {
        repo = segments[0];
      }
    } else {
      repo = m[1] + ".github.io";
    }
    aboutRepoLink.href =
      "https://github.com/" + encodeURIComponent(m[1]) + "/" + encodeURIComponent(repo);
    aboutRepoLink.hidden = false;
  }

  function populateCounts() {
    const sc = numberFmt.format(speciesList.length);
    const cc = numberFmt.format(allClipIds.length);
    const heroCount = $("hero-species-count");
    const aboutSpecies = $("about-species-count");
    const aboutClips = $("about-clip-count");
    if (heroCount) heroCount.textContent = sc;
    if (aboutSpecies) aboutSpecies.textContent = sc;
    if (aboutClips) aboutClips.textContent = cc;
    if (galleryCountBadge) galleryCountBadge.textContent = sc + " 种";
    if (gallerySub) gallerySub.textContent = sc + " 种鸟 · " + cc + " 段真实鸣叫";
    datasetStatusText.textContent = sc + " 种鸟 · " + cc + " 段真实鸣叫已就绪";
  }

  // ---------- Static event wiring ----------

  function bindStaticEvents() {
    chatScroll.addEventListener(
      "scroll",
      function () {
        stickToBottom =
          chatScroll.scrollHeight - chatScroll.scrollTop - chatScroll.clientHeight < 96;
      },
      { passive: true }
    );
    window.addEventListener("resize", keepChatAtBottom);
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", keepChatAtBottom);
    }

    historyList.addEventListener("click", function (e) {
      const del = e.target.closest ? e.target.closest(".history-delete") : null;
      if (del) {
        deleteConversation(del.dataset.deleteId);
        return;
      }
      const open = e.target.closest ? e.target.closest(".history-open") : null;
      if (open) openConversation(open.dataset.conversationId);
    });

    newChatBtn.addEventListener("click", startNewChat);
    mobileNewChat.addEventListener("click", startNewChat);
    menuBtn.addEventListener("click", openSidebar);
    sidebarClose.addEventListener("click", function () {
      closeSidebar({ returnFocus: true });
    });
    sidebarScrim.addEventListener("click", function () {
      closeSidebar({ returnFocus: true });
    });

    openGalleryBtn.addEventListener("click", openGallery);
    openAboutBtn.addEventListener("click", openAbout);
    bindDialog(galleryDialog);
    bindDialog(aboutDialog);

    galleryDialog.addEventListener("close", function () {
      if (player.kind === "gallery") stopPlayback();
      if (galleryPlayerNote) {
        galleryPlayerNote.hidden = true;
        galleryPlayerNote.textContent = "";
      }
      if (MOBILE_QUERY.matches) focusQuietly(menuBtn);
    });

    aboutDialog.addEventListener("close", function () {
      if (MOBILE_QUERY.matches) focusQuietly(menuBtn);
    });

    gallerySearch.addEventListener("input", filterGallery);
    galleryList.addEventListener("click", function (e) {
      const btn = e.target.closest ? e.target.closest("button[data-gallery-play]") : null;
      if (!btn) return;
      const row = btn.closest(".gallery-row");
      if (!row) return;
      const sp = speciesById.get(row.dataset.speciesId);
      if (sp) toggleSpeciesPreview(sp);
    });

    composerForm.addEventListener("submit", function (e) {
      e.preventDefault();
      handleSend(input.value, { focusComposer: true });
    });

    input.addEventListener("input", function () {
      autoResize();
      updateCharCount();
      updateComposerState();
    });

    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        if (pending) {
          showToast("正在挑下一只鸟，稍等一下。");
          return;
        }
        handleSend(input.value, { focusComposer: true });
      }
    });

    suggestions.addEventListener("click", function (e) {
      const btn = e.target.closest ? e.target.closest(".suggestion") : null;
      if (!btn || btn.disabled) return;
      handleSend(btn.dataset.prompt || btn.textContent || "", { focusComposer: false });
    });

    document.addEventListener("keydown", function (e) {
      if (
        e.key === "Escape" &&
        sidebarOpen &&
        !galleryDialog.open &&
        !aboutDialog.open
      ) {
        closeSidebar({ returnFocus: true });
      }
    });

    const onMediaChange = function () {
      syncSidebarState();
    };
    if (typeof MOBILE_QUERY.addEventListener === "function") {
      MOBILE_QUERY.addEventListener("change", onMediaChange);
    } else if (typeof MOBILE_QUERY.addListener === "function") {
      MOBILE_QUERY.addListener(onMediaChange);
    }
  }

  // ---------- Manifest & boot ----------

  function isValidManifest(data) {
    if (!data || !Array.isArray(data.species) || !data.species.length) return false;
    return data.species.every(function (sp) {
      if (!sp || typeof sp.id !== "string" || !sp.nameZh || !sp.nameEn) return false;
      if (!Array.isArray(sp.clips) || !sp.clips.length) return false;
      return sp.clips.every(function (c) {
        if (!c || typeof c.id !== "string" || typeof c.file !== "string") return false;
        if (typeof c.duration !== "number" || !c.translation) return false;
        const s = c.source;
        return !!(s && s.author && s.license && s.observationUrl);
      });
    });
  }

  function showDatasetError() {
    manifestData = null;
    datasetStatus.classList.remove("is-loading");
    datasetStatus.classList.add("is-error");
    datasetStatusText.textContent = "鸟鸣数据集加载失败";
    const title = $("hero-title");
    if (title) title.textContent = "鸟儿们还没到场。";
    if (heroSub) {
      heroSub.textContent =
        "没能读取 dataset/manifest.json。请用本地静态服务器打开页面（例如 python -m http.server），或确认数据集文件完整后再刷新。";
    }
    if (suggestions) suggestions.hidden = true;
    openGalleryBtn.disabled = true;
    if (input) input.placeholder = "数据集未加载";
    updateComposerState();
    announce("鸟鸣数据集加载失败。请用本地静态服务器打开页面。");
  }

  async function init() {
    attachUnlockListeners();
    bindStaticEvents();
    syncSidebarState();
    setupRepoLink();
    datasetStatus.classList.add("is-loading");
    updateComposerState();

    let data = window.__JI_PITI_MANIFEST__;
    if (!isValidManifest(data)) {
      try {
        const res = await fetch("dataset/manifest.json", { cache: "no-store" });
        if (res.ok) data = await res.json();
      } catch (err) {
        data = null;
      }
    }

    if (!isValidManifest(data)) {
      showDatasetError();
      return;
    }

    manifestData = data;
    speciesList = data.species;
    speciesById = new Map();
    clipById = new Map();
    allClipIds = [];

    speciesList.forEach(function (sp) {
      speciesById.set(sp.id, sp);
      sp.clips.forEach(function (clip) {
        if (clipById.has(clip.id)) return;
        clip.species = sp;
        clipById.set(clip.id, clip);
        allClipIds.push(clip.id);
      });
    });

    state.conversations = loadConversations();
    state.activeId = null;
    try {
      const wanted = new URLSearchParams(window.location.search).get("c");
      if (wanted && findConversation(wanted)) state.activeId = wanted;
    } catch (err) {
      /* Ignore malformed query strings. */
    }

    renderGallery();
    populateCounts();
    updateComposerState();
    updateCharCount();
    autoResize();
    renderActiveConversation();
    syncUrl();

    datasetStatus.classList.remove("is-loading");
    datasetStatus.classList.add("is-ready");
    document.documentElement.dataset.ready = "true";

    if (!storageOK) {
      showToast("这个浏览器不允许本地存储，对话只在当前页面保留。", { duration: 6000 });
    }
  }

  init();
})();
