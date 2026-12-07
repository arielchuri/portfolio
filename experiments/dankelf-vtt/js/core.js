// Dark Elf VTT — Shared Namespace, Globals & Action Feed
window.DarkElf = window.DarkElf || { state: {}, dom: {}, fn: {} };

const PAPER_FORMATS = {
  letter:  { id: 'letter',  label: 'Letter',      width: 595,  height: 770, defaultPortrait: true,  defaultStock: 'cream' },
  tabloid: { id: 'tabloid', label: 'Tabloid',     width: 1190, height: 770, defaultPortrait: false, defaultStock: 'cream' },
  card:    { id: 'card',    label: 'Index Card',  width: 420,  height: 280, defaultPortrait: false, defaultStock: 'paleblue' },
  sticky:  { id: 'sticky',  label: 'Sticky Note', width: 260,  height: 260, defaultPortrait: false, defaultStock: 'cream' },
  handout: { id: 'handout', label: 'Handout',     width: 770,  height: 595, defaultPortrait: false, defaultStock: 'cream' }
};
const PAPER_STOCKS = ['goldenrod', 'cream', 'paleblue'];
const PAPER_STOCK_LABELS = { goldenrod: 'Gold', cream: 'Cream', paleblue: 'Pale Blue' };

function hexToPastel(hex, lightness = 0.87) {
  if (typeof hex !== 'string') return '#fff3a3';
  const m = hex.trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return '#fff3a3';
  const num = parseInt(m[1], 16);
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d < 0.06) return lightness < 0.83 ? '#e8e2d3' : '#f4f0e4';
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  const lOrig = (max + min) / 2;
  const sOrig = d / (1 - Math.abs(2 * lOrig - 1));
  const s = Math.max(0.56, Math.min(0.84, sOrig * 0.95));
  const l = Math.max(0.74, Math.min(0.92, lightness));
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const toHex = (v) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${toHex(hue2rgb(h + 1 / 3))}${toHex(hue2rgb(h))}${toHex(hue2rgb(h - 1 / 3))}`;
}
window.DarkElf.hexToPastel = hexToPastel;

let dragMultHudEl = null;
function ensureDragMultHud() {
  if (!dragMultHudEl) {
    dragMultHudEl = document.getElementById('drag-mult-hud');
    if (!dragMultHudEl) {
      dragMultHudEl = document.createElement('div');
      dragMultHudEl.id = 'drag-mult-hud';
      dragMultHudEl.setAttribute('popover', 'manual');
      dragMultHudEl.hidden = true;
      document.body.appendChild(dragMultHudEl);
    } else if (!dragMultHudEl.hasAttribute('popover')) {
      dragMultHudEl.setAttribute('popover', 'manual');
    }
  }
  return dragMultHudEl;
}

function attachDragMultiple(btn, onSpawn, opts = {}) {
  if (!btn || typeof onSpawn !== 'function') return;
  const maxCount = Math.max(2, Number(opts.maxCount) || 8);
  const stepPx = Math.max(12, Number(opts.stepPx) || 22);
  const label = typeof opts.label === 'string' ? opts.label : '';
  let drag = null;
  let suppressClickUntil = 0;

  const hideHud = () => {
    const hud = ensureDragMultHud();
    if (!hud) return;
    if (typeof hud.hidePopover === 'function') {
      try {
        if (hud.matches(':popover-open')) hud.hidePopover();
      } catch (_) {}
    }
    hud.hidden = true;
  };
  const showHud = (count, x, y) => {
    const hud = ensureDragMultHud();
    if (!hud) return;
    hud.textContent = label ? `${label} ×${count}` : `×${count}`;
    hud.style.left = `${Math.round(x + 14)}px`;
    hud.style.top = `${Math.round(Math.max(8, y - 28))}px`;
    hud.hidden = false;
    if (typeof hud.showPopover === 'function') {
      try {
        if (!hud.matches(':popover-open')) hud.showPopover();
      } catch (_) {}
    }
  };

  btn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    drag = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      count: 1,
      hasDragged: false
    };
    btn.classList.add('is-drag-mult-active');
    try { btn.setPointerCapture(e.pointerId); } catch (_) {}
  });

  btn.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    e.stopPropagation();
    const dx = Math.max(0, e.clientX - drag.startX);
    const dy = Math.max(0, e.clientY - drag.startY);
    const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
    if (!drag.hasDragged && dist >= 8) {
      drag.hasDragged = true;
    }
    if (drag.hasDragged) {
      const span = Math.max(dx, dy * 0.7);
      drag.count = Math.max(1, Math.min(maxCount, 1 + Math.floor(span / stepPx)));
      showHud(drag.count, e.clientX, e.clientY);
    }
  });

  const finish = (e, cancelled) => {
    if (!drag || (e && e.pointerId !== drag.pointerId)) return;
    const count = drag.count;
    const pid = drag.pointerId;
    drag = null;
    btn.classList.remove('is-drag-mult-active');
    hideHud();
    try { btn.releasePointerCapture(pid); } catch (_) {}
    if (!cancelled) {
      suppressClickUntil = performance.now() + 350;
      onSpawn(count);
    }
  };

  btn.addEventListener('pointerup', (e) => {
    e.stopPropagation();
    finish(e, false);
  });
  btn.addEventListener('pointercancel', (e) => finish(e, true));

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (performance.now() < suppressClickUntil) {
      e.preventDefault();
      return;
    }
    onSpawn(1);
  });
}
window.DarkElf.attachDragMultiple = attachDragMultiple;
const PAPER_STAMPS = {
  dead: { id: 'dead', label: 'DEAD', iconId: 'pirate-flag', color: '#ff1a1a' }
};

function normalizePaperStamp(st) {
  if (!st || typeof st !== 'object') return null;
  const type = (typeof st.type === 'string' && Object.prototype.hasOwnProperty.call(PAPER_STAMPS, st.type)) ? st.type : 'dead';
  const x = Number(st.x);
  const y = Number(st.y);
  const angle = Number(st.angle);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return {
    type,
    x: Math.max(8, Math.min(92, Math.round(x * 10) / 10)),
    y: Math.max(8, Math.min(92, Math.round(y * 10) / 10)),
    angle: Number.isFinite(angle) ? Math.round(angle * 10) / 10 : -17,
    ...(st._justStamped ? { _justStamped: true } : {})
  };
}
function normalizePaperStamps(list) {
  if (!Array.isArray(list)) return [];
  return list.map(normalizePaperStamp).filter(Boolean);
}

function normalizePaperFormat(fmt, fallback = 'tabloid') {
  return (typeof fmt === 'string' && Object.prototype.hasOwnProperty.call(PAPER_FORMATS, fmt)) ? fmt : fallback;
}
function normalizePaperStock(stock, fmt = 'tabloid') {
  if (stock === 'map') return 'paleblue';
  if (typeof stock === 'string' && PAPER_STOCKS.includes(stock)) return stock;
  const def = PAPER_FORMATS[normalizePaperFormat(fmt)] || PAPER_FORMATS.tabloid;
  return def.defaultStock;
}
function getPaperFormatDimensions(fmt, isPortrait) {
  const def = PAPER_FORMATS[normalizePaperFormat(fmt)] || PAPER_FORMATS.tabloid;
  const longEdge = Math.max(def.width, def.height);
  const shortEdge = Math.min(def.width, def.height);
  const portrait = typeof isPortrait === 'boolean' ? isPortrait : def.defaultPortrait;
  return portrait ? { w: shortEdge, h: longEdge } : { w: longEdge, h: shortEdge };
}
window.DarkElf.PAPER_FORMATS = PAPER_FORMATS;
window.DarkElf.PAPER_STOCKS = PAPER_STOCKS;
window.DarkElf.PAPER_STOCK_LABELS = PAPER_STOCK_LABELS;
window.DarkElf.PAPER_STAMPS = PAPER_STAMPS;
window.DarkElf.normalizePaperStamp = normalizePaperStamp;
window.DarkElf.normalizePaperStamps = normalizePaperStamps;
window.DarkElf.normalizePaperFormat = normalizePaperFormat;
window.DarkElf.normalizePaperStock = normalizePaperStock;
window.DarkElf.getPaperFormatDimensions = getPaperFormatDimensions;


// Lightweight pagination for .paper-body (no scrollbars on elements)
window.refreshSheetPagination = function(sheet) {
  if (!sheet) return;
  const body = sheet.querySelector('.paper-body');
  if (!body || sheet.classList.contains('tabloid-map-sheet')) return;
  let pager = sheet.querySelector('.sheet-pager');
  if (!pager) {
    pager = document.createElement('div');
    pager.className = 'sheet-pager';
    pager.innerHTML = '<button type="button" data-page-dir="-1">◀</button><span data-page-label>1 / 1</span><button type="button" data-page-dir="1">▶</button>';
    sheet.appendChild(pager);
    pager.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-page-dir]');
      if (!btn) return;
      const dir = Number(btn.dataset.pageDir);
      const pageH = body.clientHeight || 1;
      const total = Math.max(1, Math.ceil(body.scrollHeight / pageH));
      const cur = Math.min(total - 1, Math.max(0, Math.round(body.scrollTop / pageH) + dir));
      body.scrollTop = cur * pageH;
      pager.querySelector('[data-page-label]').textContent = `${cur + 1} / ${total}`;
    });
  }
  const pageH = body.clientHeight || 1;
  const total = Math.max(1, Math.ceil(body.scrollHeight / pageH));
  pager.classList.toggle('is-visible', total > 1);
  const cur = Math.min(total - 1, Math.round(body.scrollTop / pageH));
  pager.querySelector('[data-page-label]').textContent = `${cur + 1} / ${total}`;
};
window.addEventListener('load', () => {
  setTimeout(() => {
    document.querySelectorAll('.letter-paper-sheet').forEach(window.refreshSheetPagination);
  }, 150);
});
const USER_COLOR = '#9e2a15';
const WORLD_SIZE = 3000; // Square 3000 × 3000 tabletop
const OVERSCROLL = 180;  // Allow panning 180px beyond table edge to see boundary and seat circle
const MIN_ZOOM_PADDING = 48; // Visible background margin on all sides at max zoom out

// 1. Action Feed Handler
function handleCommand() {
  const input = document.getElementById('omnibar');
  const val = input.value.trim();
  if (!val) return;
  if (window._omnibarHistory) {
    if (window._omnibarHistory[window._omnibarHistory.length - 1] !== val) {
      window._omnibarHistory.push(val);
    }
    window._omnibarHistoryIdx = -1;
  }

  if (val === '/gm' || val === '/role gm') {
    if (window.setUserRole) window.setUserRole('gm');
    input.value = '';
    return;
  }
  if (val === '/player' || val === '/role player') {
    if (window.setUserRole) window.setUserRole('player');
    input.value = '';
    return;
  }
  if (val.startsWith('/seat ')) {
    const seatArg = val.replace(/^\/seat\s+/, '').trim().toLowerCase();
    if (window.setUserSeatByCommand) window.setUserSeatByCommand(seatArg);
    input.value = '';
    return;
  }
  if (val === '/addchar' || val === '/newchar' || val === '/character') {
    if (window.createNewCharacter) window.createNewCharacter(true);
    input.value = '';
    return;
  }
  if (val === '/export system') {
    if (window.exportSystemJson) window.exportSystemJson();
    input.value = '';
    return;
  }
  if (val === '/export campaign' || val === '/export') {
    if (window.exportCampaignJson) window.exportCampaignJson();
    input.value = '';
    return;
  }
  if (val === '/import system') {
    const fi = document.getElementById('file-input-system');
    if (fi) fi.click();
    input.value = '';
    return;
  }
  if (val === '/import campaign' || val === '/import') {
    const fi = document.getElementById('file-input-campaign');
    if (fi) fi.click();
    input.value = '';
    return;
  }
  if (val === '/save') {
    if (window.saveCampaignNow) window.saveCampaignNow(true);
    input.value = '';
    return;
  }
  if (val.startsWith('/room ') || val.startsWith('/join ') || val.startsWith('/host ')) {
    const roomArg = val.replace(/^\/(room|join|host)\s+/, '').trim();
    if (roomArg && window.joinP2PRoom) window.joinP2PRoom(roomArg);
    input.value = '';
    return;
  }
  if (val === '/peers') {
    if (window.logP2PPeers) window.logP2PPeers();
    input.value = '';
    return;
  }
  if (val === '/cleardice' || val === '/clear dice' || val === 'clear dice') {
    if (window.clearTableDice) window.clearTableDice(true);
    input.value = '';
    return;
  }
  if (window.tryParseAndRollDice && window.tryParseAndRollDice(val)) {
    input.value = '';
    return;
  }

  const feed = document.getElementById('feed');
  const entry = document.createElement('div');
  entry.className = 'feed-entry';

  const now = new Date();
  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const userHandleInput = document.getElementById('person-handle-input');
  const userName = userHandleInput ? (userHandleInput.value.trim() || 'Player') : 'Player';

  entry.innerHTML = `<span class="timestamp">[${timeStr}]</span> <span class="content"><strong>${escapeHtml(userName)}:</strong> ${escapeHtml(val)}</span>`;
  feed.appendChild(entry);

  if (window.broadcastP2PFeedMessage) {
    window.broadcastP2PFeedMessage(userName, val, timeStr);
  }
  if (window.saveLocalFeedSnapshot) {
    window.saveLocalFeedSnapshot();
  }

  input.value = '';
  entry.scrollIntoView({ behavior: 'smooth' });
}

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

