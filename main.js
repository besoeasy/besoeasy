import * as lucide from "https://esm.sh/lucide@latest";
const { createIcons } = lucide;

// ── Email (obfuscated address + click to copy) ──────────────────
const EMAIL_PARTS = [97, 64, 98, 101, 115, 111, 101, 97, 115, 121, 46, 99, 111, 109]; // obfuscated "a@besoeasy.com"
const emailFrom = (parts) => parts.map((c) => String.fromCharCode(c)).join("");

let emailFallback = emailFrom(EMAIL_PARTS);
let copyFeedbackTimeout = null;

const mailLink = document.getElementById("mail-link");
const emailStatus = mailLink ? mailLink.querySelector(".copy-status") : null;

function copyEmailToClipboard(e, statusEl) {
  const email = emailFallback;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard
      .writeText(email)
      .then(() => {
        e.preventDefault();
        clearTimeout(copyFeedbackTimeout);
        statusEl.textContent = "(copied!)";
        statusEl.classList.add("is-copied");
        copyFeedbackTimeout = setTimeout(() => {
          statusEl.classList.remove("is-copied");
          setTimeout(() => {
            statusEl.textContent = "";
          }, 200);
        }, 2000);
      })
      .catch(() => {
        // fallback: default anchor behavior
      });
  }
}

if (mailLink && emailStatus) {
  mailLink.href = `mailto:${emailFallback}`;
  mailLink.addEventListener("click", (e) => copyEmailToClipboard(e, emailStatus));
}

// Hydrate all data-lucide elements
createIcons({ icons: lucide });

// ── localStorage GET cache (15 min) ──────────────────────────────
const CACHE_TTL_MS = 15 * 60 * 1000;
const cacheKey = (url) => `besoeasy:cache:${url}`;

function readCache(url) {
  try {
    const raw = localStorage.getItem(cacheKey(url));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !("timestamp" in parsed) || !("data" in parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(url, data) {
  try {
    localStorage.setItem(cacheKey(url), JSON.stringify({ timestamp: Date.now(), data }));
  } catch {}
}

function isFresh(entry) {
  return entry && Date.now() - entry.timestamp < CACHE_TTL_MS;
}

async function fetchJsonCached(url, fetchOpts = {}) {
  const cached = readCache(url);
  if (isFresh(cached)) return cached.data;
  try {
    const res = await fetch(url, fetchOpts);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    writeCache(url, data);
    return data;
  } catch (err) {
    if (cached) return cached.data;
    throw err;
  }
}

// ── IP Geolocation with Fallbacks ──────────────────────────────────
async function fetchLocation() {
  const fetchTimeout = async (url) => {
    const cached = readCache(url);
    if (isFresh(cached)) return cached.data;
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error("HTTP error");
      const data = await res.json();
      writeCache(url, data);
      return data;
    } catch (err) {
      if (cached) return cached.data;
      throw err;
    } finally {
      clearTimeout(id);
    }
  };

  // Provider 1: ipwho.is
  try {
    const d1 = await fetchTimeout("https://ipwho.is/");
    if (d1.city && d1.latitude) return { city: d1.city, tz: d1.timezone?.id || d1.timezone, lat: d1.latitude, lon: d1.longitude };
  } catch (e) {}

  // Provider 2: ipinfo.io
  try {
    const d2 = await fetchTimeout("https://ipinfo.io/json");
    if (d2.city && d2.loc) {
      const [lat, lon] = d2.loc.split(",").map(Number);
      return { city: d2.city, tz: d2.timezone, lat, lon };
    }
  } catch (e) {}

  return null;
}

const locationPromise = fetchLocation();

locationPromise.then((loc) => {
  if (loc && loc.city) {
    const slug = loc.city.toLowerCase().replace(/[^a-z0-9]/g, "");
    emailFallback = `${slug}@besoeasy.com`;
    const emailLabel = document.getElementById("email-value");
    if (emailLabel) emailLabel.textContent = emailFallback;
    if (mailLink) mailLink.href = `mailto:${emailFallback}`;
  }
});

// ── Binary snake along photo border ──────────────────────────────
const photoFrame = document.querySelector(".photo-frame");
const photoWrap = document.querySelector(".photo-wrap");
const snakeLayer = document.querySelector("[data-snake]");
const SNAKE_LEN = 14;

let snakeSpans = [];
let snakeSlots = 0;
let snakeHead = 0;
let snakeGeo = { w: 0, h: 0 };

function snakeSlot(i, w, h) {
  const SLOT = 12;
  const OFF = 10; // center each bit just outside the border
  const d = ((i * SLOT) % (2 * (w + h)) + 2 * (w + h)) % (2 * (w + h));
  let x, y, rot = 0;
  if (d < w) { x = d; y = -OFF; }
  else if (d < w + h) { x = w + OFF; y = d - w; rot = 90; }
  else if (d < 2 * w + h) { x = 2 * w + h - d; y = h + OFF; rot = 180; }
  else { x = -OFF; y = 2 * (w + h) - d; rot = -90; }
  return { x, y, rot };
}

function snakeBuild() {
  const w = photoWrap.offsetWidth;
  const h = photoWrap.offsetHeight;
  if (!w || !h) return;
  snakeGeo = { w, h };
  snakeSlots = Math.floor(2 * (w + h) / 12);
  snakeLayer.innerHTML = "";
  snakeSpans = [];
  for (let i = 0; i < snakeSlots; i++) {
    const s = document.createElement("span");
    snakeLayer.appendChild(s);
    snakeSpans.push(s);
  }
  snakeRender();
}

function snakeRender() {
  const { w, h } = snakeGeo;
  for (let i = 0; i < snakeSlots; i++) {
    const dist = (snakeHead - i + snakeSlots) % snakeSlots;
    const span = snakeSpans[i];
    if (dist >= SNAKE_LEN) { span.style.opacity = "0"; span.textContent = ""; span.style.transform = ""; continue; }
    const { x, y, rot } = snakeSlot(i, w, h);
    span.textContent = Math.random() < 0.5 ? "0" : "1";
    span.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${rot}deg)`;
    span.style.opacity = String(1 - dist / SNAKE_LEN);
  }
}

function snakeStep() {
  snakeHead = (snakeHead + 1) % snakeSlots;
  snakeRender();
}

if (photoFrame && photoWrap && snakeLayer) {
  snakeBuild();
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    snakeHead = 4;
    snakeRender();
  } else {
    setInterval(snakeStep, 180);
  }
  new ResizeObserver(() => snakeBuild()).observe(photoWrap);
}

// ── Activity Section (Writing) ──────────────────────────
const activitySection = document.getElementById("activity-section");
const activityList = document.getElementById("activity-list");

const allBlogItems = [];

function escapeHtml(str) {
  return str.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);
}

function timeAgo(iso) {
  const seconds = Math.floor((Date.now() - new Date(iso)) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  const years = Math.floor(days / 365);
  return `${years}y ago`;
}

function formatTag(str) {
  if (!str) return "Blog";
  if (str.length <= 3) return str.toUpperCase();
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function renderWritingList() {
  if (!allBlogItems.length || !activityList) return;

  activityList.innerHTML = "";

  allBlogItems.forEach((item) => {
    const a = document.createElement("a");
    a.className = "activity-item";
    a.href = item.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.innerHTML = `
      <span class="activity-tag">${escapeHtml(item.tag)}</span>
      <span class="activity-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</span>
      <span class="activity-time">${timeAgo(item.date_published)}</span>
      <span class="activity-arrow" aria-hidden="true">→</span>
    `;
    activityList.appendChild(a);
  });
}

function maybeShowActivity() {
  if (!allBlogItems.length) return;
  activitySection.hidden = false;
  requestAnimationFrame(() => activitySection.classList.add("is-visible"));
  createIcons({ icons: lucide });
}

async function loadBlog() {
  try {
    const data = await fetchJsonCached("https://blog.besoeasy.com/feed.json");
    const items = (data.items || []).map((item) => ({
      tag: formatTag(item.tags && item.tags[0] ? item.tags[0] : "Blog"),
      title: item.title || "",
      url: item.url || "https://blog.besoeasy.com",
      date_published: item.date_published,
    }));

    if (items.length) {
      allBlogItems.push(...items);
      renderWritingList();
      maybeShowActivity();
    }
  } catch (err) {}
}

loadBlog();
