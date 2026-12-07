// Map Engine — Vector Drafting, Grids, Fog of War, Background Images & Corner Resize
window.DarkElf = window.DarkElf || { state: {}, dom: {}, fn: {} };
window.DarkElf.initMapEngine = function(host) {
  const S = host;
  const {
    tableWorld,
    btnCreateMap,
    btnCreateLetter,
    btnCreateTabloid,
    btnCreateCard,
    btnCreateSticky,
    rotatePointCW,
    getSheetBaseDimensions,
    scheduleAutoSave,
    wireSheet,
    syncSheetAssignControl,
    assignSheetToPlayer,
    resolveIconId,
    getGameIconDef,
    getGameIconSvg,
    closeEntityActionPopup,
    openEntityActionPopup,
    openIconChooserModal,
    getLocalOwnerColor,
    screenClientToCanonicalWorld,
    createStandeeForCharacter,
    createTableToken,
    renderTableTokens
  } = host;

  const TOOLBAR_ICONS = {
    undo: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4L2 7l3 3"/><path d="M2.5 7H10a3.5 3.5 0 110 7H7"/></svg>',
    redo: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4l3 3-3 3"/><path d="M13.5 7H6a3.5 3.5 0 100 7h3"/></svg>',
    clear: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h10M5.5 4V2.5h5V4M4.5 4l.7 9.5h5.6l.7-9.5"/><path d="M6.8 6.8l2.4 3.4M9.2 6.8l-2.4 3.4"/></svg>',
    stock: (fill) => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M3 2h7l3 3v9H3V2z" fill="${fill}"/><path d="M10 2v3h3"/></svg>`,
    orientPortrait: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="4" y="1.8" width="8" height="12.4"/></svg>',
    orientLandscape: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="1.8" y="4" width="12.4" height="8"/></svg>',
    gridBlank: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="2" width="12" height="12"/></svg>',
    gridSq: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="2" y="2" width="12" height="12"/><path d="M6 2v12M10 2v12M2 6h12M2 10h12"/></svg>',
    gridHex: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><polygon points="8,1.5 13.5,4.7 13.5,11.3 8,14.5 2.5,11.3 2.5,4.7"/></svg>',
    snap: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 3v5a4 4 0 008 0V3"/><path d="M2.5 3h3M10.5 3h3"/></svg>',
    select: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M3 1.8l10 6.2-4.6 1.1 2.2 4.3-1.8.9-2.2-4.3-3.6 3.1V1.8z"/></svg>',
    pan: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v12M2 8h12M6 4l2-2 2 2M6 12l2 2 2-2M4 6L2 8l2 2M12 6l2 2-2 2"/></svg>',
    pen: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11.6 2.2l2.2 2.2-8.4 8.4-3.1.9.9-3.1 8.4-8.4z"/><path d="M9.8 4l2.2 2.2"/></svg>',
    line: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><line x1="3" y1="13" x2="13" y2="3"/><circle cx="3" cy="13" r="1.4" fill="currentColor"/><circle cx="13" cy="3" r="1.4" fill="currentColor"/></svg>',
    rect: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2.5" y="3.5" width="11" height="9"/></svg>',
    circle: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="8" cy="8" r="5.3"/></svg>',
    arc: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2.5 12.5A6.5 6.5 0 0113.5 12.5"/><circle cx="2.5" cy="12.5" r="1.2" fill="currentColor"/><circle cx="13.5" cy="12.5" r="1.2" fill="currentColor"/></svg>',
    poly: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><polygon points="8,2 14,6.4 11.7,13.5 4.3,13.5 2,6.4"/></svg>',
    eraseShape: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2.5l4 4-6.2 6.2H3.8l-1.5-1.5 7.2-8.7z"/><path d="M6 6.2l3.8 3.8M3 13.5h10.5"/></svg>',
    eraseArea: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><rect x="2.2" y="2.2" width="11.6" height="11.6" stroke-dasharray="2.5 2"/><path d="M5.5 5.5l5 5M10.5 5.5l-5 5"/></svg>',
    fillStroke: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="10" height="10"/></svg>',
    fillNone: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="3" y="3" width="10" height="10" stroke-dasharray="2.4 2"/><line x1="3" y1="13" x2="13" y2="3"/></svg>',
    fillSolid: '<svg viewBox="0 0 16 16" fill="currentColor"><rect x="3" y="3" width="10" height="10"/></svg>',
    fillHatch: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="2.5" y="2.5" width="11" height="11"/><path d="M2.5 7l4.5-4.5M2.5 11.5l9-9M6 13.5l7.5-7.5M10.5 13.5l3-3"/></svg>',
    boolAdd: '<svg viewBox="0 0 16 16" fill="currentColor" stroke="currentColor" stroke-width="1.2"><rect x="2.5" y="2.5" width="7.2" height="7.2"/><rect x="6.3" y="6.3" width="7.2" height="7.2"/></svg>',
    boolSub: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="2.5" y="2.5" width="7.2" height="7.2" fill="currentColor"/><rect x="6.3" y="6.3" width="7.2" height="7.2" stroke-dasharray="2 1.5"/></svg>',
    boolInt: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="2.5" y="2.5" width="7.2" height="7.2"/><rect x="6.3" y="6.3" width="7.2" height="7.2"/><rect x="6.3" y="6.3" width="3.4" height="3.4" fill="currentColor"/></svg>',
    boolOff: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="2.2" y="2.2" width="6.2" height="6.2"/><rect x="7.6" y="7.6" width="6.2" height="6.2"/></svg>',
    fogCover: '<svg viewBox="0 0 16 16" fill="currentColor" stroke="currentColor" stroke-width="1.3"><rect x="2" y="2.5" width="12" height="11" rx="1.5"/></svg>',
    fogReveal: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M1.5 8s2.6-4 6.5-4 6.5 4 6.5 4-2.6 4-6.5 4-6.5-4-6.5-4z"/><circle cx="8" cy="8" r="2" fill="currentColor"/></svg>',
    fogAll: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M4.5 12h7.5a2.8 2.8 0 00.4-5.6A4 4 0 004.7 5.2 3 3 0 004.5 12z"/></svg>',
    fogClear: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="3"/><path d="M8 1.8v2M8 12.2v2M1.8 8h2M12.2 8h2M3.6 3.6l1.4 1.4M11 11l1.4 1.4M12.4 3.6L11 5M5 11l-1.4 1.4"/></svg>',
    addText: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><rect x="1.8" y="2.2" width="12.4" height="11.6" stroke-dasharray="2.4 2"/><path d="M5 5.6h6M8 5.6v5.2"/></svg>',
    addImage: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><rect x="1.8" y="2.6" width="12.4" height="10.8"/><circle cx="5.4" cy="6" r="1.2" fill="currentColor" stroke="none"/><path d="M2.5 12l3.3-3.4 2.4 2.3 2.1-2.1 2.7 3.2"/></svg>',
    imgLocked: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M5 7V5a3 3 0 016 0v2h1a1 1 0 011 1v5.5a1 1 0 01-1 1H4a1 1 0 01-1-1V8a1 1 0 011-1h1zm1.5 0h3V5a1.5 1.5 0 00-3 0v2z"/></svg>',
    imgUnlocked: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M10.5 7V5a2.5 2.5 0 00-4.9-.7l-1.4-.4A4 4 0 0112 5v2h.5a1 1 0 011 1v5.5a1 1 0 01-1 1h-9a1 1 0 01-1-1V8a1 1 0 011-1h7z"/></svg>',
    addStandee: '<svg viewBox="0 0 16 16" fill="currentColor"><circle cx="8" cy="4.2" r="2.5"/><path d="M5 12.2l1.2-4.8h3.6L11 12.2H5z"/><rect x="3" y="12.8" width="10" height="1.7" rx="0.5"/></svg>',
    addIcon: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><polygon points="8,1.8 9.9,5.8 14.3,6.4 11.1,9.5 11.9,13.9 8,11.8 4.1,13.9 4.9,9.5 1.7,6.4 6.1,5.8"/></svg>',
    addToken: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="5.6"/><circle cx="8" cy="8" r="2.7"/></svg>',
    delSelected: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h10M6 4V2.5h4V4M4.5 4l.6 9.5h5.8l.6-9.5"/></svg>',
    scaleDown: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7.2" cy="7.2" r="4.6"/><path d="M5 7.2h4.4M10.7 10.7L14 14"/></svg>',
    scaleUp: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7.2" cy="7.2" r="4.6"/><path d="M5 7.2h4.4M7.2 5v4.4M10.7 10.7L14 14"/></svg>',
    inkColor: (col) => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M8 1.8C6 4.8 3.2 7.5 3.2 10.2a4.8 4.8 0 009.6 0C12.8 7.5 10 4.8 8 1.8z" fill="${col}"/></svg>`,
    bucket: (col) => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M3 8.2L7.8 3.4l4.8 4.8-3.8 3.8a1.5 1.5 0 01-2.1 0L3 8.2z" fill="${col}"/><path d="M5.6 5.6L7.8 2.2"/><path d="M13.2 10.2c0 1.4-1.2 2.4-1.2 2.4s-1.2-1-1.2-2.4a1.2 1.2 0 112.4 0z" fill="${col}" stroke="currentColor" stroke-width="1.1"/></svg>`,
    duplicate: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="2.2" y="5" width="8.5" height="8.5"/><path d="M5.5 5V2.5h8.3v8.3h-2.5"/></svg>'
  };

  const STOCK_SWATCH_HEX = { goldenrod: '#e8a735', cream: '#f6efdc', paleblue: '#dcebf7', map: '#dcebf7' };

  function setBtnTip(btn, tipText) {
    if (!btn) return;
    btn.dataset.tip = tipText;
    btn.title = tipText;
    btn.setAttribute('aria-label', tipText);
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.tabloid-map-sheet.is-lifted').forEach(ms => {
        if (ms._cancelActiveDraw) ms._cancelActiveDraw();
      });
      return;
    }
    const tag = document.activeElement?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable;
    if (isTyping || !(e.metaKey || e.ctrlKey)) return;
    const key = (e.key || '').toLowerCase();
    const isUndo = key === 'z' && !e.shiftKey;
    const isRedo = (key === 'z' && e.shiftKey) || (key === 'y' && !e.shiftKey);
    if (!isUndo && !isRedo) return;
    const targetMap = document.querySelector('.tabloid-map-sheet.is-lifted');
    if (!targetMap) return;
    e.preventDefault();
    if (isUndo && targetMap._undoMap) targetMap._undoMap();
    else if (isRedo && targetMap._redoMap) targetMap._redoMap();
  });

  // Unified Paper Component Controller: Write, Vector Tools, Grids, Transforms & Booleans
  function wireMapSheet(sheet, initialMapData = null) {
    const mapId = sheet.dataset.mapId;
    const orientBtn = sheet.querySelector('[data-action="orient"]');
    const stockBtn = sheet.querySelector('[data-action="paper-stock"]');
    const inkColorBtn = sheet.querySelector('[data-action="ink-color"]');
    const inkColorTray = sheet.querySelector('.map-color-tray');
    const bucketBtn = sheet.querySelector('[data-tool="bucket"]');
    const clearDrawBtn = sheet.querySelector('[data-action="map-clear"]');
    const addTextBoxBtn = sheet.querySelector('[data-action="add-text-box"]');
    const addLinkedTokenBtn = sheet.querySelector('[data-action="add-linked-token"]');
    const textBoxesLayer = sheet.querySelector('.paper-text-boxes-layer');
    const gridModeBtn = sheet.querySelector('[data-action="grid-mode"]');
    const gridScaleRange = sheet.querySelector('[data-action="grid-scale"]');
    const scaleVal = sheet.querySelector('.map-scale-val');
    const snapBtn = sheet.querySelector('[data-action="snap-toggle"]');
    const addAvatarBtn = sheet.querySelector('[data-action="add-avatar"]');
    const addFloorIconBtn = sheet.querySelector('[data-action="add-floor-icon"]');
    const addBgImageBtn = sheet.querySelector('[data-action="add-bg-image"]');
    const bgFileInput = sheet.querySelector('.map-bg-file-input');
    const bgLockBtn = sheet.querySelector('[data-action="bg-image-lock"]');
    const toolsToggleBtn = sheet.querySelector('.btn-map-tools-toggle');
    const bgImageLayer = sheet.querySelector('.map-bg-image-layer');
    const shapeDelBtn = sheet.querySelector('[data-action="shape-del"]');
    const shapeScaleDownBtn = sheet.querySelector('[data-action="shape-scale-down"]');
    const shapeScaleUpBtn = sheet.querySelector('[data-action="shape-scale-up"]');
    const toolBtns = sheet.querySelectorAll('[data-tool]');
    const fillBtns = sheet.querySelectorAll('[data-fill]');
    const boolBtns = sheet.querySelectorAll('[data-bool]');
    const undoBtn = sheet.querySelector('[data-action="map-undo"]');
    const redoBtn = sheet.querySelector('[data-action="map-redo"]');
    const container = sheet.querySelector('.map-canvas-container');
    const floorIconsLayer = sheet.querySelector('.map-floor-icons-layer');
    const svg = sheet.querySelector('.map-svg-surface');
    const bgRect = sheet.querySelector('.map-grid-bg');
    const shapesGroup = sheet.querySelector('.map-shapes-group');
    const tempGroup = sheet.querySelector('.map-temp-group');
    const marqueeRect = sheet.querySelector('.map-marquee');
    const fogMaskGroup = sheet.querySelector(`#fog-mask-${mapId}`);
    const fogAllBtn = sheet.querySelector('[data-action="fog-all"]');
    const fogClearBtn = sheet.querySelector('[data-action="fog-clear"]');
    const sqPattern = sheet.querySelector(`#grid-sq-${mapId}`);
    const hexPattern = sheet.querySelector(`#grid-hex-${mapId}`);

    let paperFormat = normalizePaperFormat(initialMapData && initialMapData.paperFormat, 'tabloid');
    let paperStock = normalizePaperStock(initialMapData && initialMapData.paperStock, paperFormat);
    const isSticky = paperFormat === 'sticky';
    let stickyColor = (initialMapData && typeof initialMapData.stickyColor === 'string' && /^#[0-9a-f]{6}$/i.test(initialMapData.stickyColor.trim()))
      ? initialMapData.stickyColor.trim().toLowerCase()
      : '#fff3a3';
    let stickyText = (initialMapData && typeof initialMapData.stickyText === 'string') ? initialMapData.stickyText : '';
    let stickyTextColor = (initialMapData && typeof initialMapData.stickyTextColor === 'string' && initialMapData.stickyTextColor.trim())
      ? initialMapData.stickyTextColor.trim().toLowerCase()
      : String(getLocalOwnerColor() || '#9e2a15').trim().toLowerCase();
    let stickyMode = 'type';
    const stickyBar = sheet.querySelector('.sticky-mini-bar');
    const stickyDrawBtn = sheet.querySelector('[data-sticky-mode="draw"]');
    const stickyTypeBtn = sheet.querySelector('[data-sticky-mode="type"]');
    const stickyColorBtn = sheet.querySelector('[data-sticky-action="color"]');
    const stickyColorTray = sheet.querySelector('.sticky-color-tray');
    const stickyDupBtn = sheet.querySelector('[data-sticky-action="dup"]');
    const stickyTextarea = sheet.querySelector('.sticky-note-textarea');
    let textBoxes = [];
    let selectedTextBoxId = null;
    let itemIcon = (initialMapData && typeof initialMapData.itemIcon === 'string') ? initialMapData.itemIcon : null;
    let toolsOpen = isSticky ? false : ((initialMapData && typeof initialMapData.toolsOpen === 'boolean')
      ? initialMapData.toolsOpen
      : !sheet.classList.contains('is-tools-hidden'));
    let currentTool = isSticky ? 'select' : 'freehand';
    let currentInkColor = isSticky
      ? String(getLocalOwnerColor() || '#9e2a15').trim().toLowerCase()
      : ((initialMapData && typeof initialMapData.inkColor === 'string' && initialMapData.inkColor.trim())
        ? initialMapData.inkColor.trim().toLowerCase()
        : String(getLocalOwnerColor() || '#9e2a15').trim().toLowerCase());
    let currentFill = 'stroke';
    let currentBoolMode = 'add';
    let gridModes = ['grid', 'hex', 'blank'];
    let gridModeIdx = isSticky ? 2 : 0;
    let gridScale = 35;
    let isSnapOn = false;
    function isSnapActive() {
      return paperFormat !== 'card' && paperFormat !== 'sticky' && isSnapOn;
    }
    let isPortrait = (initialMapData && typeof initialMapData.isPortrait === 'boolean')
      ? initialMapData.isPortrait
      : (PAPER_FORMATS[paperFormat] ? PAPER_FORMATS[paperFormat].defaultPortrait : false);
    let customWidth = null;
    let customHeight = null;
    let mapPanX = 0;
    let mapPanY = 0;
    let selectedShape = null;
    let floorIcons = [];
    let bgImage = null; // { dataUrl, x, y, w, h, locked }
    let isBgImageSelected = false;
    let isDraggingBgImage = false;
    let isScalingBgImage = false;
    let bgDragStart = null;

    function syncStickyTitleFromContent() {
      if (paperFormat !== 'sticky') return;
      const firstLine = String(stickyText || '')
        .split(/\r?\n/)
        .map(l => l.replace(/\s+/g, ' ').trim())
        .find(l => l.length > 0) || '';
      const maxLen = 20;
      const derived = firstLine
        ? (firstLine.length > maxLen ? `${firstLine.slice(0, maxLen - 1).trimEnd()}…` : firstLine)
        : 'Sticky Note';
      const titlePlate = sheet.querySelector('.bar-title-plate');
      if (titlePlate && titlePlate.textContent !== derived) {
        titlePlate.textContent = derived;
      }
      sheet.setAttribute('aria-label', derived);
    }

    function applyStickyVisuals() {
      if (paperFormat !== 'sticky') return;
      const toPastel = (window.DarkElf && window.DarkElf.hexToPastel) ? window.DarkElf.hexToPastel : ((c) => c);
      const barHex = stickyColor === '#fff3a3' ? '#f0df7c' : toPastel(stickyColor, 0.79);
      sheet.style.setProperty('--sheet-paper-bg', stickyColor);
      sheet.style.setProperty('--sheet-bar-bg', barHex);
      sheet.dataset.stickyColor = stickyColor;
      const dot = stickyColorBtn ? stickyColorBtn.querySelector('.sticky-color-dot') : null;
      if (dot) dot.style.background = stickyColor;
      if (stickyTextarea) {
        stickyTextarea.style.color = stickyTextColor || String(getLocalOwnerColor() || '#9e2a15');
        if (document.activeElement !== stickyTextarea && stickyTextarea.value !== stickyText) {
          stickyTextarea.value = stickyText;
        }
      }
      syncStickyTitleFromContent();
    }

    function applyPaperFormatAndStockClasses() {
      sheet.dataset.paperFormat = paperFormat;
      sheet.dataset.paperStock = paperStock;
      if (itemIcon) sheet.dataset.itemIcon = itemIcon;
      else delete sheet.dataset.itemIcon;
      ['letter', 'tabloid', 'card', 'sticky'].forEach(f => sheet.classList.toggle(`paper-format-${f}`, paperFormat === f));
      ['goldenrod', 'cream', 'paleblue', 'map'].forEach(st => sheet.classList.toggle(`paper-stock-${st}`, paperStock === st));
      if (paperFormat === 'sticky') {
        applyStickyVisuals();
      }
      if (stockBtn) {
        const curIdx = PAPER_STOCKS.indexOf(paperStock);
        const nextStock = PAPER_STOCKS[(curIdx >= 0 ? curIdx + 1 : 0) % PAPER_STOCKS.length];
        const curLbl = (window.DarkElf && window.DarkElf.PAPER_STOCK_LABELS && window.DarkElf.PAPER_STOCK_LABELS[paperStock]) || 'Cream';
        const nextLbl = (window.DarkElf && window.DarkElf.PAPER_STOCK_LABELS && window.DarkElf.PAPER_STOCK_LABELS[nextStock]) || 'Pale Blue';
        const nextSwatchHex = STOCK_SWATCH_HEX[nextStock] || '#dcebf7';
        stockBtn.innerHTML = TOOLBAR_ICONS.stock(nextSwatchHex);
        stockBtn.dataset.nextStock = nextStock;
        setBtnTip(stockBtn, `Paper: ${curLbl} → Switch to ${nextLbl}`);
      }
    }
    applyPaperFormatAndStockClasses();

    function syncOrientBtnUI() {
      if (!orientBtn) return;
      orientBtn.innerHTML = isPortrait ? TOOLBAR_ICONS.orientPortrait : TOOLBAR_ICONS.orientLandscape;
      setBtnTip(orientBtn, `Orientation: ${isPortrait ? 'Portrait' : 'Landscape'} (click to flip)`);
    }
    syncOrientBtnUI();

    function syncSnapBtnUI() {
      if (!snapBtn) return;
      snapBtn.classList.toggle('is-active', isSnapOn);
      snapBtn.innerHTML = TOOLBAR_ICONS.snap;
      setBtnTip(snapBtn, `Snap to Grid: ${isSnapOn ? 'ON' : 'OFF'}`);
    }
    syncSnapBtnUI();

    function syncInkColorUI() {
      sheet.dataset.inkColor = currentInkColor;
      if (inkColorBtn) {
        inkColorBtn.innerHTML = TOOLBAR_ICONS.inkColor(currentInkColor);
        setBtnTip(inkColorBtn, `Ink Color (${currentInkColor})`);
      }
      if (bucketBtn) {
        bucketBtn.innerHTML = TOOLBAR_ICONS.bucket(currentInkColor);
        setBtnTip(bucketBtn, `Paint Bucket (${currentInkColor})`);
      }
      if (window.refreshLocalHandCursor) window.refreshLocalHandCursor();
    }
    syncInkColorUI();

    function renderInkColorTray() {
      if (!inkColorTray) return;
      const pal = (typeof window.getEntityPaletteColors === 'function')
        ? window.getEntityPaletteColors()
        : { players: [], palette: [{ color: '#6fa9de', label: 'Map Blue' }, { color: '#38145c', label: 'Mimeo Violet' }] };
      inkColorTray.innerHTML = '';
      const addSwatch = (sw) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `map-color-swatch${sw.isPlayer ? ' is-player-swatch' : ''}${sw.color === currentInkColor ? ' is-active' : ''}`;
        b.style.background = sw.color;
        b.dataset.color = sw.color;
        b.title = sw.label;
        b.setAttribute('aria-label', sw.label);
        b.addEventListener('pointerdown', (e) => e.stopPropagation());
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          currentInkColor = sw.color;
          syncInkColorUI();
          inkColorTray.classList.remove('is-open');
          scheduleAutoSave();
        });
        inkColorTray.appendChild(b);
      };
      pal.players.forEach(addSwatch);
      if (pal.players.length > 0 && pal.palette.length > 0) {
        const sep = document.createElement('span');
        sep.className = 'map-color-divider';
        sep.setAttribute('aria-hidden', 'true');
        inkColorTray.appendChild(sep);
      }
      pal.palette.forEach(addSwatch);
    }

    if (inkColorBtn && inkColorTray) {
      inkColorBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
      inkColorBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = !inkColorTray.classList.contains('is-open');
        if (willOpen) renderInkColorTray();
        inkColorTray.classList.toggle('is-open', willOpen);
      });
    }

    function setToolsOpen(open, shouldSave = false) {
      toolsOpen = !!open;
      sheet.classList.toggle('is-tools-hidden', !toolsOpen);
      if (!toolsOpen && inkColorTray) inkColorTray.classList.remove('is-open');
      if (toolsToggleBtn) {
        toolsToggleBtn.classList.toggle('is-active', toolsOpen);
        const tip = toolsOpen ? 'Hide Paper Tools' : 'Show Paper Tools';
        toolsToggleBtn.title = tip;
        toolsToggleBtn.setAttribute('aria-label', tip);
      }
      if (window.syncAnchoredStandeesForMap) window.syncAnchoredStandeesForMap(sheet, 1);
      else if (window.syncStandeeMapScales) window.syncStandeeMapScales();
      if (shouldSave) scheduleAutoSave();
    }

    function getDefaultTextBoxFontSize() {
      return paperFormat === 'card' ? 13 : 15;
    }

    function normalizeTextBoxes(list, fallbackText = '') {
      if (Array.isArray(list)) {
        return list
          .filter(tb => tb && typeof tb === 'object')
          .map((tb, idx) => {
            const rawFs = Number(tb.fontSize);
            const fontSize = (Number.isFinite(rawFs) && rawFs >= 10 && rawFs <= 48) ? Math.round(rawFs) : null;
            return {
              id: (typeof tb.id === 'string' && tb.id) ? tb.id : `tb-${Date.now()}-${idx}`,
              x: Number.isFinite(Number(tb.x)) ? Math.round(Number(tb.x)) : 20,
              y: Number.isFinite(Number(tb.y)) ? Math.round(Number(tb.y)) : 20,
              w: Math.max(32, Number.isFinite(Number(tb.w)) ? Math.round(Number(tb.w)) : (paperFormat === 'card' ? 280 : 340)),
              h: Math.max(22, Number.isFinite(Number(tb.h)) ? Math.round(Number(tb.h)) : (paperFormat === 'card' ? 110 : 140)),
              text: typeof tb.text === 'string' ? tb.text : '',
              color: (typeof tb.color === 'string' && tb.color.trim()) ? tb.color.trim() : null,
              fontSize,
              bold: !!tb.bold,
              italic: !!tb.italic
            };
          });
      }
      if (typeof fallbackText === 'string' && fallbackText.trim().length > 0) {
        const dims = getPaperFormatDimensions(paperFormat, isPortrait);
        return [{
          id: `tb-legacy-${mapId}`,
          x: 18,
          y: 18,
          w: Math.max(160, dims.w - 36),
          h: Math.max(80, dims.h - 80),
          text: fallbackText,
          color: null,
          fontSize: null,
          bold: false,
          italic: false
        }];
      }
      return [];
    }

    function shrinkTextBoxToContent(tb, boxEl) {
      if (!tb) return false;
      const rawText = typeof tb.text === 'string' ? tb.text : '';
      if (!rawText.trim()) return false;
      const inp = boxEl ? boxEl.querySelector('.paper-text-box-input') : null;
      const cs = inp ? getComputedStyle(inp) : null;
      const mirror = document.createElement('div');
      mirror.style.position = 'fixed';
      mirror.style.left = '-9999px';
      mirror.style.top = '-9999px';
      mirror.style.visibility = 'hidden';
      mirror.style.pointerEvents = 'none';
      mirror.style.boxSizing = 'border-box';
      mirror.style.fontFamily = cs ? cs.fontFamily : 'system-ui, -apple-system, sans-serif';
      mirror.style.fontSize = cs ? cs.fontSize : `${tb.fontSize || getDefaultTextBoxFontSize()}px`;
      mirror.style.fontWeight = cs ? cs.fontWeight : (tb.bold ? '700' : '400');
      mirror.style.fontStyle = cs ? cs.fontStyle : (tb.italic ? 'italic' : 'normal');
      mirror.style.lineHeight = cs ? cs.lineHeight : '1.42';
      mirror.style.padding = cs ? cs.padding : '3px 5px';
      mirror.style.whiteSpace = 'pre';
      mirror.textContent = rawText;
      document.body.appendChild(mirror);
      const naturalW = Math.ceil(mirror.getBoundingClientRect().width) + 10;
      const nextW = Math.max(36, Math.min(tb.w, naturalW));
      mirror.style.width = `${nextW}px`;
      mirror.style.whiteSpace = 'pre-wrap';
      mirror.style.wordBreak = 'break-word';
      const naturalH = Math.ceil(mirror.getBoundingClientRect().height) + 6;
      mirror.remove();
      const nextH = Math.max(24, naturalH);
      const changed = (nextW !== tb.w || nextH !== tb.h);
      tb.w = nextW;
      tb.h = nextH;
      if (boxEl) {
        boxEl.style.width = `${tb.w}px`;
        boxEl.style.height = `${tb.h}px`;
      }
      return changed;
    }

    function deselectTextBox(commitChange = true) {
      const activeEl = document.activeElement;
      const activeBox = (activeEl && activeEl.closest && textBoxesLayer && textBoxesLayer.contains(activeEl))
        ? activeEl.closest('.paper-text-box')
        : null;
      const targetId = selectedTextBoxId || (activeBox ? activeBox.dataset.textBoxId : null);
      if (activeEl && activeBox && typeof activeEl.blur === 'function') {
        activeEl.blur();
      }
      let shrunk = false;
      if (targetId) {
        const tb = textBoxes.find(x => x.id === targetId);
        const boxEl = textBoxesLayer ? textBoxesLayer.querySelector(`.paper-text-box[data-text-box-id="${CSS.escape(targetId)}"]`) : null;
        if (tb) {
          shrunk = shrinkTextBoxToContent(tb, boxEl);
        }
      }
      selectedTextBoxId = null;
      if (textBoxesLayer) {
        textBoxesLayer.querySelectorAll('.paper-text-box.is-selected').forEach(b => b.classList.remove('is-selected'));
      }
      if (shrunk && commitChange) {
        commitMapHistory();
        scheduleAutoSave();
      }
    }
    sheet._deselectTextBox = () => deselectTextBox(true);

    function renderTextBoxes(focusBoxId = null) {
      if (!textBoxesLayer) return;
      const activeBoxEl = document.activeElement && document.activeElement.closest
        ? document.activeElement.closest('.paper-text-box')
        : null;
      const focusedId = activeBoxEl && textBoxesLayer.contains(activeBoxEl) ? activeBoxEl.dataset.textBoxId : null;
      const existing = new Map();
      textBoxesLayer.querySelectorAll('.paper-text-box').forEach(el => {
        existing.set(el.dataset.textBoxId, el);
      });
      const liveIds = new Set();

      textBoxes.forEach(tb => {
        liveIds.add(tb.id);
        let box = existing.get(tb.id);
        if (!box) {
          box = document.createElement('div');
          box.className = 'paper-text-box';
          box.dataset.textBoxId = tb.id;
          box.innerHTML = `
            <div class="paper-text-box-bar" title="Drag to move text box">
              <span class="paper-text-box-drag-grip">⋮⋮</span>
              <div class="paper-text-box-fmt-group">
                <button type="button" class="paper-text-box-fmt-btn" data-tb-fmt="size-down" title="Smaller text" aria-label="Decrease text size">−</button>
                <button type="button" class="paper-text-box-fmt-btn" data-tb-fmt="size-up" title="Larger text" aria-label="Increase text size">+</button>
                <button type="button" class="paper-text-box-fmt-btn" data-tb-fmt="bold" title="Bold" aria-label="Toggle bold"><strong>B</strong></button>
                <button type="button" class="paper-text-box-fmt-btn" data-tb-fmt="italic" title="Italic" aria-label="Toggle italic"><em>i</em></button>
              </div>
              <button type="button" class="paper-text-box-del" title="Delete text box" aria-label="Delete text box">×</button>
            </div>
            <textarea class="paper-text-box-input" placeholder="Type text..."></textarea>
            <div class="paper-text-box-resize" title="Drag to resize text box"></div>
          `;

          const bar = box.querySelector('.paper-text-box-bar');
          const fmtBtns = box.querySelectorAll('.paper-text-box-fmt-btn');
          const delBtn = box.querySelector('.paper-text-box-del');
          const inp = box.querySelector('.paper-text-box-input');
          const resizer = box.querySelector('.paper-text-box-resize');

          fmtBtns.forEach(fBtn => {
            fBtn.addEventListener('pointerdown', (e) => {
              e.stopPropagation();
              e.preventDefault();
            });
            fBtn.addEventListener('click', (e) => {
              e.stopPropagation();
              const cur = textBoxes.find(x => x.id === tb.id);
              if (!cur) return;
              const act = fBtn.dataset.tbFmt;
              const curSize = cur.fontSize || getDefaultTextBoxFontSize();
              if (act === 'size-down') {
                cur.fontSize = Math.max(10, curSize - 2);
              } else if (act === 'size-up') {
                cur.fontSize = Math.min(48, curSize + 2);
              } else if (act === 'bold') {
                cur.bold = !cur.bold;
              } else if (act === 'italic') {
                cur.italic = !cur.italic;
              }
              selectedTextBoxId = cur.id;
              renderTextBoxes();
              if (inp && inp.scrollHeight > cur.h) {
                cur.h = Math.max(cur.h, inp.scrollHeight + 6);
                box.style.height = `${cur.h}px`;
              }
              commitMapHistory();
              scheduleAutoSave();
            });
          });

          box.addEventListener('pointerdown', (e) => {
            if (!sheet.classList.contains('is-lifted')) return;
            if (currentTool === 'bucket') {
              e.stopPropagation();
              e.preventDefault();
              const cur = textBoxes.find(x => x.id === tb.id);
              if (cur) {
                cur.color = currentInkColor;
                renderTextBoxes();
                commitMapHistory();
                scheduleAutoSave();
              }
              return;
            }
            if (currentTool !== 'select') return;
            e.stopPropagation();
            selectedTextBoxId = tb.id;
            textBoxesLayer.querySelectorAll('.paper-text-box').forEach(b => b.classList.toggle('is-selected', b.dataset.textBoxId === tb.id));
          });

          inp.addEventListener('pointerdown', (e) => {
            if (!sheet.classList.contains('is-lifted') || currentTool !== 'select') return;
            e.stopPropagation();
          });
          inp.addEventListener('input', () => {
            const cur = textBoxes.find(x => x.id === tb.id);
            if (cur) cur.text = inp.value;
            scheduleAutoSave();
          });
          inp.addEventListener('change', () => {
            commitMapHistory();
          });
          inp.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              deselectTextBox(true);
            }
          });

          delBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
          delBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            textBoxes = textBoxes.filter(x => x.id !== tb.id);
            if (selectedTextBoxId === tb.id) selectedTextBoxId = null;
            renderTextBoxes();
            commitMapHistory();
            scheduleAutoSave();
          });

          bar.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 || e.target.closest('button') || !sheet.classList.contains('is-lifted')) return;
            e.stopPropagation();
            e.preventDefault();
            const cur = textBoxes.find(x => x.id === tb.id);
            if (!cur) return;
            const startClient = { x: e.clientX, y: e.clientY };
            const startPos = { x: cur.x, y: cur.y };
            const getScale = () => {
              const r = container.getBoundingClientRect();
              const cw = container.clientWidth || 1;
              return r.width / cw || 1;
            };
            bar.setPointerCapture(e.pointerId);
            window._isDraggingSheet = true;
            const onMove = (me) => {
              const sc = getScale();
              cur.x = Math.round(startPos.x + (me.clientX - startClient.x) / sc);
              cur.y = Math.round(startPos.y + (me.clientY - startClient.y) / sc);
              box.style.left = `${cur.x}px`;
              box.style.top = `${cur.y}px`;
            };
            const onUp = () => {
              window._isDraggingSheet = false;
              bar.removeEventListener('pointermove', onMove);
              bar.removeEventListener('pointerup', onUp);
              bar.removeEventListener('pointercancel', onUp);
              try { bar.releasePointerCapture(e.pointerId); } catch (_) {}
              commitMapHistory();
              scheduleAutoSave();
            };
            bar.addEventListener('pointermove', onMove);
            bar.addEventListener('pointerup', onUp);
            bar.addEventListener('pointercancel', onUp);
          });

          resizer.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 || !sheet.classList.contains('is-lifted')) return;
            e.stopPropagation();
            e.preventDefault();
            const cur = textBoxes.find(x => x.id === tb.id);
            if (!cur) return;
            const startClient = { x: e.clientX, y: e.clientY };
            const startSize = { w: cur.w, h: cur.h };
            const getScale = () => {
              const r = container.getBoundingClientRect();
              const cw = container.clientWidth || 1;
              return r.width / cw || 1;
            };
            resizer.setPointerCapture(e.pointerId);
            window._isDraggingSheet = true;
            const onMove = (me) => {
              const sc = getScale();
              cur.w = Math.max(80, Math.round(startSize.w + (me.clientX - startClient.x) / sc));
              cur.h = Math.max(36, Math.round(startSize.h + (me.clientY - startClient.y) / sc));
              box.style.width = `${cur.w}px`;
              box.style.height = `${cur.h}px`;
            };
            const onUp = () => {
              window._isDraggingSheet = false;
              resizer.removeEventListener('pointermove', onMove);
              resizer.removeEventListener('pointerup', onUp);
              resizer.removeEventListener('pointercancel', onUp);
              try { resizer.releasePointerCapture(e.pointerId); } catch (_) {}
              commitMapHistory();
              scheduleAutoSave();
            };
            resizer.addEventListener('pointermove', onMove);
            resizer.addEventListener('pointerup', onUp);
            resizer.addEventListener('pointercancel', onUp);
          });

          textBoxesLayer.appendChild(box);
        }

        box.style.left = `${tb.x}px`;
        box.style.top = `${tb.y}px`;
        box.style.width = `${tb.w}px`;
        box.style.height = `${tb.h}px`;
        box.classList.toggle('is-selected', selectedTextBoxId === tb.id);
        const inp = box.querySelector('.paper-text-box-input');
        if (inp) {
          inp.style.color = tb.color || 'var(--mimeo-violet)';
          inp.style.fontSize = tb.fontSize ? `${tb.fontSize}px` : '';
          inp.style.fontWeight = tb.bold ? '700' : '400';
          inp.style.fontStyle = tb.italic ? 'italic' : 'normal';
          if (focusedId !== tb.id && inp.value !== tb.text) {
            inp.value = tb.text;
          }
        }
        const bBtn = box.querySelector('[data-tb-fmt="bold"]');
        if (bBtn) bBtn.classList.toggle('is-active', !!tb.bold);
        const iBtn = box.querySelector('[data-tb-fmt="italic"]');
        if (iBtn) iBtn.classList.toggle('is-active', !!tb.italic);
        if (focusBoxId && tb.id === focusBoxId && inp) {
          setTimeout(() => { try { inp.focus(); } catch (_) {} }, 0);
        }
      });

      existing.forEach((el, id) => {
        if (!liveIds.has(id)) el.remove();
      });
    }

    if (addTextBoxBtn) {
      addTextBoxBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
      addTextBoxBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!sheet.classList.contains('is-lifted')) return;
        const cw = container.clientWidth || 420;
        const ch = container.clientHeight || 280;
        const offset = (textBoxes.length % 5) * 24;
        const defW = paperFormat === 'card' ? Math.min(280, cw - 36) : Math.min(340, cw - 48);
        const defH = paperFormat === 'card' ? 96 : 130;
        const newBox = {
          id: `tb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          x: Math.max(16, Math.min(Math.max(16, cw - defW - 16), 24 + offset)),
          y: Math.max(16, Math.min(Math.max(16, ch - defH - 16), 24 + offset)),
          w: defW,
          h: defH,
          text: '',
          color: currentInkColor,
          fontSize: getDefaultTextBoxFontSize(),
          bold: false,
          italic: false
        };
        textBoxes.push(newBox);
        selectedTextBoxId = newBox.id;
        currentTool = 'select';
        if (typeof syncActiveToolUI === 'function') syncActiveToolUI();
        renderTextBoxes(newBox.id);
        setToolsOpen(false);
        commitMapHistory();
        scheduleAutoSave();
      });
    }

    function setStickyMode(mode, shouldFocus = false) {
      if (paperFormat !== 'sticky') return;
      stickyMode = mode === 'draw' ? 'draw' : 'type';
      sheet.dataset.stickyMode = stickyMode;
      currentInkColor = String(getLocalOwnerColor() || '#9e2a15').trim().toLowerCase();
      currentTool = stickyMode === 'draw' ? 'freehand' : 'select';
      syncInkColorUI();
      if (typeof syncActiveToolUI === 'function') syncActiveToolUI();
      if (stickyDrawBtn) stickyDrawBtn.classList.toggle('is-active', stickyMode === 'draw');
      if (stickyTypeBtn) stickyTypeBtn.classList.toggle('is-active', stickyMode === 'type');
      if (stickyColorTray) stickyColorTray.classList.remove('is-open');
      if (stickyMode === 'type' && shouldFocus && stickyTextarea) {
        setTimeout(() => { try { stickyTextarea.focus(); } catch (_) {} }, 0);
      } else if (stickyMode === 'draw' && stickyTextarea && document.activeElement === stickyTextarea) {
        try { stickyTextarea.blur(); } catch (_) {}
      }
    }

    function renderStickyColorTray() {
      if (!stickyColorTray) return;
      const toPastel = (window.DarkElf && window.DarkElf.hexToPastel) ? window.DarkElf.hexToPastel : ((c) => c);
      const pal = (typeof window.getEntityPaletteColors === 'function')
        ? window.getEntityPaletteColors()
        : { players: [], palette: [{ color: '#6fa9de', label: 'Map Blue' }, { color: '#38145c', label: 'Mimeo Violet' }] };
      stickyColorTray.innerHTML = '';
      const seen = new Set();
      const addPastel = (pastelHex, label, isPlayer) => {
        const norm = String(pastelHex || '#fff3a3').toLowerCase();
        if (seen.has(norm)) return;
        seen.add(norm);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `map-color-swatch${isPlayer ? ' is-player-swatch' : ''}${norm === stickyColor ? ' is-active' : ''}`;
        b.style.background = norm;
        b.dataset.color = norm;
        b.title = label;
        b.setAttribute('aria-label', label);
        b.addEventListener('pointerdown', (e) => e.stopPropagation());
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          stickyColor = norm;
          applyStickyVisuals();
          stickyColorTray.classList.remove('is-open');
          commitMapHistory();
          scheduleAutoSave();
        });
        stickyColorTray.appendChild(b);
      };
      addPastel('#fff3a3', 'Pastel Yellow', false);
      let addedPlayers = 0;
      (pal.players || []).forEach(p => {
        const prev = seen.size;
        addPastel(toPastel(p.color, 0.87), `Pastel ${p.label}`, true);
        if (seen.size > prev) addedPlayers++;
      });
      if (addedPlayers > 0 && (pal.palette || []).length > 0) {
        const div = document.createElement('span');
        div.className = 'map-color-tray-divider';
        stickyColorTray.appendChild(div);
      }
      (pal.palette || []).forEach(sw => {
        addPastel(toPastel(sw.color, 0.87), `Pastel ${sw.label}`, false);
      });
    }

    if (paperFormat === 'sticky') {
      if (stickyDrawBtn) {
        stickyDrawBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
        stickyDrawBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          setStickyMode('draw', false);
        });
      }
      if (stickyTypeBtn) {
        stickyTypeBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
        stickyTypeBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          setStickyMode('type', true);
        });
      }
      if (stickyColorBtn && stickyColorTray) {
        stickyColorBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
        stickyColorBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const willOpen = !stickyColorTray.classList.contains('is-open');
          if (willOpen) renderStickyColorTray();
          stickyColorTray.classList.toggle('is-open', willOpen);
        });
        document.addEventListener('pointerdown', (e) => {
          if (!stickyColorTray.classList.contains('is-open')) return;
          if (!e.target.closest || !e.target.closest('.sticky-color-wrap')) {
            stickyColorTray.classList.remove('is-open');
          }
        });
      }
      if (stickyDupBtn) {
        const attachDup = (window.DarkElf && window.DarkElf.attachDragMultiple)
          ? window.DarkElf.attachDragMultiple
          : ((el, fn) => el.addEventListener('click', (ev) => { ev.stopPropagation(); fn(1); }));
        attachDup(stickyDupBtn, (count) => {
          const n = Math.max(1, Math.min(8, parseInt(count, 10) || 1));
          const baseMeta = sheet._getWindowMeta ? sheet._getWindowMeta() : { left: 1200, top: 1800 };
          const curLeft = Number.isFinite(baseMeta.left) ? baseMeta.left : 1200;
          const curTop = Number.isFinite(baseMeta.top) ? baseMeta.top : 1800;
          for (let i = 0; i < n; i++) {
            const col = (i % 4) + 1;
            const row = Math.floor(i / 4);
            spawnUnifiedPaperSheet({
              paperFormat: 'sticky',
              stickyColor: stickyColor,
              stickyText: stickyText,
              stickyTextColor: stickyTextColor,
              shapesHtml: shapesGroup ? shapesGroup.innerHTML : '',
              sharedWithAll: sheet.dataset.sharedWithAll === 'true',
              left: Math.min(WORLD_SIZE - 260, curLeft + col * 36),
              top: Math.min(WORLD_SIZE - 260, curTop + row * 36 + col * 14)
            }, false);
          }
          scheduleAutoSave();
        }, { label: 'Sticky' });
      }
      if (stickyTextarea) {
        stickyTextarea.addEventListener('pointerdown', (e) => {
          if (!sheet.classList.contains('is-lifted') || stickyMode !== 'type') return;
          e.stopPropagation();
        });
        stickyTextarea.addEventListener('input', () => {
          stickyText = stickyTextarea.value;
          stickyTextColor = String(getLocalOwnerColor() || '#9e2a15').trim().toLowerCase();
          stickyTextarea.style.color = stickyTextColor;
          syncStickyTitleFromContent();
          scheduleAutoSave();
        });
        stickyTextarea.addEventListener('change', () => {
          commitMapHistory();
        });
      }
      applyStickyVisuals();
      setStickyMode('type', false);
    }

    function isPaperBlank() {
      const hasShapes = !!(shapesGroup && shapesGroup.childElementCount > 0);
      const hasTexts = textBoxes.length > 0 || (paperFormat === 'sticky' && stickyText.trim().length > 0);
      const hasImg = !!(bgImage && bgImage.dataUrl);
      const hasIcons = floorIcons.length > 0;
      return !hasShapes && !hasTexts && !hasImg && !hasIcons;
    }

    function syncDefaultToolForBlankState() {
      if (paperFormat === 'sticky') {
        setStickyMode('type', false);
        return;
      }
      currentTool = isPaperBlank() ? 'freehand' : 'select';
      if (typeof syncActiveToolUI === 'function') syncActiveToolUI();
    }
    sheet._syncDefaultToolOnLift = syncDefaultToolForBlankState;

    if (stockBtn) {
      stockBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
      stockBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const curIdx = PAPER_STOCKS.indexOf(paperStock);
        paperStock = PAPER_STOCKS[(curIdx + 1) % PAPER_STOCKS.length];
        applyPaperFormatAndStockClasses();
        scheduleAutoSave();
      });
    }

    if (clearDrawBtn) {
      clearDrawBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
      clearDrawBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (shapesGroup.childElementCount === 0 && floorIcons.length === 0) return;
        deselectShape();
        shapesGroup.innerHTML = '';
        floorIcons = [];
        renderFloorIcons();
        closeEntityActionPopup();
        setToolsOpen(false);
        commitMapHistory();
        scheduleAutoSave();
      });
    }

    const attachDragMultiple = (window.DarkElf && window.DarkElf.attachDragMultiple)
      ? window.DarkElf.attachDragMultiple
      : ((el, fn) => { if (el) el.addEventListener('click', () => fn(1)); });

    if (addLinkedTokenBtn && createTableToken) {
      attachDragMultiple(addLinkedTokenBtn, (count) => {
        const n = Math.max(1, Math.min(8, parseInt(count, 10) || 1));
        const titlePlate = sheet.querySelector('.bar-title-plate');
        const label = (titlePlate ? titlePlate.textContent.trim() : '') || (PAPER_FORMATS[paperFormat]?.label || 'Token');
        const chosenIcon = resolveIconId(itemIcon || 'nefertiti');
        const dims = getSheetBaseDimensions(sheet);
        const prePos = (sheet.classList.contains('is-lifted') && sheet._preLiftPos)
          ? sheet._preLiftPos
          : {
              left: Number.isFinite(parseFloat(sheet.style.left)) ? parseFloat(sheet.style.left) : (sheet.offsetLeft || 1200),
              top: Number.isFinite(parseFloat(sheet.style.top)) ? parseFloat(sheet.style.top) : (sheet.offsetTop || 1500)
            };
        const invDeg = (360 - ((S.currentViewRotation % 360 + 360) % 360)) % 360;
        for (let i = 0; i < n; i++) {
          const existingOnSheet = Array.isArray(S.tableTokens) ? S.tableTokens.filter(t => t && t.initSheetId === mapId).length : 0;
          const stagX = ((existingOnSheet % 5) - 2) * 44;
          const stagY = Math.floor(existingOnSheet / 5) * 44;
          const initU = Math.max(48, Math.min(dims.w - 48, Math.round(dims.w / 2 + stagX)));
          const initV = Math.max(64, Math.min(dims.h - 48, Math.round(dims.h * 0.65 + stagY)));
          const wp = rotatePointCW(prePos.left + initU, prePos.top + initV, WORLD_SIZE / 2, WORLD_SIZE / 2, invDeg);
          createTableToken({
            label,
            iconId: chosenIcon,
            color: getLocalOwnerColor(),
            sizeMult: 0.5,
            category: 'item',
            sourceNoteId: mapId,
            initSheetId: mapId,
            initU,
            initV,
            assignedTo: sheet.dataset.assignedTo || null,
            assignedName: sheet.dataset.assignedName || '',
            x: wp.x,
            y: wp.y
          });
        }
        if (window.syncAnchoredEntitiesForInitiativeSheet) window.syncAnchoredEntitiesForInitiativeSheet(sheet);
        if (window.renderLiftedMapStandees) window.renderLiftedMapStandees();
        currentTool = 'select';
        if (typeof syncActiveToolUI === 'function') syncActiveToolUI();
        setToolsOpen(false);
        scheduleAutoSave();
      }, { label: 'Token' });
    }

    setToolsOpen(toolsOpen, false);

    if (toolsToggleBtn) {
      toolsToggleBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
      toolsToggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setToolsOpen(!toolsOpen, true);
      });
    }

    function syncSelectionToolbarButtons() {
      const hasShape = !!selectedShape;
      const hasBgSel = !!(bgImage && isBgImageSelected);
      if (shapeDelBtn) shapeDelBtn.style.display = (hasShape || hasBgSel) ? 'inline-flex' : 'none';
      const canScale = hasShape || (hasBgSel && !bgImage.locked);
      if (shapeScaleDownBtn) shapeScaleDownBtn.style.display = canScale ? 'inline-flex' : 'none';
      if (shapeScaleUpBtn) shapeScaleUpBtn.style.display = canScale ? 'inline-flex' : 'none';
      if (bgLockBtn) {
        bgLockBtn.style.display = bgImage ? 'inline-flex' : 'none';
        if (bgImage) {
          bgLockBtn.innerHTML = bgImage.locked ? TOOLBAR_ICONS.imgLocked : TOOLBAR_ICONS.imgUnlocked;
          setBtnTip(bgLockBtn, bgImage.locked ? 'Unlock Background Image' : 'Lock Background Image');
          bgLockBtn.classList.toggle('is-active', !!bgImage.locked);
        }
      }
    }

    function renderBgImage() {
      if (!bgImageLayer) return;
      if (!bgImage || !bgImage.dataUrl) {
        bgImageLayer.innerHTML = '';
        isBgImageSelected = false;
        syncSelectionToolbarButtons();
        return;
      }
      let imgEl = bgImageLayer.querySelector('.map-bg-image-el');
      if (!imgEl) {
        imgEl = document.createElement('img');
        imgEl.className = 'map-bg-image-el';
        imgEl.alt = 'Map background';
        bgImageLayer.appendChild(imgEl);
      }
      if (imgEl.dataset.srcRef !== bgImage.dataUrl) {
        imgEl.src = bgImage.dataUrl;
        imgEl.dataset.srcRef = bgImage.dataUrl;
      }
      imgEl.style.left = `${Math.round(bgImage.x)}px`;
      imgEl.style.top = `${Math.round(bgImage.y)}px`;
      imgEl.style.width = `${Math.max(24, Math.round(bgImage.w))}px`;
      imgEl.style.height = `${Math.max(24, Math.round(bgImage.h))}px`;

      let frameEl = container.querySelector('.map-bg-image-frame');
      if (!frameEl) {
        frameEl = document.createElement('div');
        frameEl.className = 'map-bg-image-frame';
        frameEl.innerHTML = '<span class="map-bg-image-badge"></span><span class="map-bg-image-handle"></span>';
        container.appendChild(frameEl);
      }
      frameEl.style.left = `${Math.round(bgImage.x)}px`;
      frameEl.style.top = `${Math.round(bgImage.y)}px`;
      frameEl.style.width = `${Math.max(24, Math.round(bgImage.w))}px`;
      frameEl.style.height = `${Math.max(24, Math.round(bgImage.h))}px`;
      frameEl.classList.toggle('is-visible', !!isBgImageSelected);
      frameEl.classList.toggle('is-locked', !!bgImage.locked);
      const badge = frameEl.querySelector('.map-bg-image-badge');
      if (badge) badge.textContent = bgImage.locked ? 'Image Locked' : 'Image Unlocked — Drag or Scale';
      const handle = frameEl.querySelector('.map-bg-image-handle');
      if (handle) handle.style.display = bgImage.locked ? 'none' : 'block';
      syncSelectionToolbarButtons();
    }

    function handleMapBgFile(file) {
      if (!file || !file.type || !file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        const rawUrl = reader.result;
        const probe = new Image();
        probe.onload = () => {
          const maxDim = 1600;
          const scale = Math.min(1, maxDim / Math.max(probe.width || 1, probe.height || 1));
          const cw = Math.max(1, Math.round((probe.width || 1) * scale));
          const ch = Math.max(1, Math.round((probe.height || 1) * scale));
          const c = document.createElement('canvas');
          c.width = cw;
          c.height = ch;
          const ctx = c.getContext('2d');
          let out = rawUrl;
          if (ctx) {
            ctx.drawImage(probe, 0, 0, cw, ch);
            try {
              const webp = c.toDataURL('image/webp', 0.84);
              if (webp && webp.startsWith('data:image/webp')) out = webp;
              else out = c.toDataURL('image/jpeg', 0.84);
            } catch (_) {}
          }
          const viewW = container.clientWidth || 1100;
          const viewH = container.clientHeight || 680;
          const fitScale = Math.min(1, (viewW * 0.85) / cw, (viewH * 0.85) / ch);
          const w = Math.max(80, Math.round(cw * fitScale));
          const h = Math.max(80, Math.round(ch * fitScale));
          bgImage = {
            dataUrl: out,
            x: Math.round((viewW - w) / 2),
            y: Math.round((viewH - h) / 2),
            w,
            h,
            locked: false
          };
          deselectShape();
          isBgImageSelected = true;
          renderBgImage();
          commitMapHistory();
          scheduleAutoSave();
        };
        probe.src = rawUrl;
      };
      reader.readAsDataURL(file);
    }

    if (addBgImageBtn && bgFileInput) {
      addBgImageBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setToolsOpen(false);
        bgFileInput.value = '';
        bgFileInput.click();
      });
      bgFileInput.addEventListener('change', () => {
        const f = bgFileInput.files && bgFileInput.files[0];
        if (f) handleMapBgFile(f);
      });
    }

    if (bgLockBtn) {
      bgLockBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!bgImage) return;
        bgImage.locked = !bgImage.locked;
        renderBgImage();
        commitMapHistory();
        scheduleAutoSave();
      });
    }

    // Per-map Undo/Redo history stack (50 snapshots)
    const MAX_MAP_HISTORY = 50;
    let mapHistory = [];
    let mapHistoryIdx = -1;

    function captureMapSnapshot() {
      return JSON.stringify({
        shapesHtml: shapesGroup ? shapesGroup.innerHTML : '',
        fogHtml: fogMaskGroup ? fogMaskGroup.innerHTML : '',
        floorIcons: floorIcons,
        textBoxes: textBoxes,
        stickyColor: stickyColor,
        stickyText: stickyText,
        stickyTextColor: stickyTextColor,
        bgImage: bgImage ? { ...bgImage } : null,
        gridScale: gridScale,
        mapPanX: mapPanX,
        mapPanY: mapPanY
      });
    }

    function updateMapHistoryButtons() {
      if (undoBtn) undoBtn.disabled = mapHistoryIdx <= 0;
      if (redoBtn) redoBtn.disabled = mapHistoryIdx < 0 || mapHistoryIdx >= mapHistory.length - 1;
    }

    function commitMapHistory() {
      const snap = captureMapSnapshot();
      if (mapHistoryIdx >= 0 && mapHistory[mapHistoryIdx] === snap) {
        updateMapHistoryButtons();
        return;
      }
      if (mapHistoryIdx < mapHistory.length - 1) {
        mapHistory = mapHistory.slice(0, mapHistoryIdx + 1);
      }
      mapHistory.push(snap);
      if (mapHistory.length > MAX_MAP_HISTORY) {
        mapHistory.shift();
      }
      mapHistoryIdx = mapHistory.length - 1;
      updateMapHistoryButtons();
    }

    function applyMapSnapshot(snapStr) {
      if (!snapStr) return;
      try {
        const s = JSON.parse(snapStr);
        deselectShape();
        if (shapesGroup && typeof s.shapesHtml === 'string') {
          shapesGroup.innerHTML = s.shapesHtml;
          shapesGroup.querySelectorAll('.is-selected-shape').forEach(el => el.classList.remove('is-selected-shape'));
        }
        if (fogMaskGroup && typeof s.fogHtml === 'string') {
          fogMaskGroup.innerHTML = s.fogHtml;
          if (window.syncTableFogMirrorForMap) window.syncTableFogMirrorForMap(sheet);
        }
        if (Array.isArray(s.floorIcons)) {
          floorIcons = JSON.parse(JSON.stringify(s.floorIcons));
        }
        if (Array.isArray(s.textBoxes)) {
          textBoxes = normalizeTextBoxes(s.textBoxes);
        }
        if (typeof s.stickyColor === 'string') stickyColor = s.stickyColor;
        if (typeof s.stickyText === 'string') stickyText = s.stickyText;
        if (typeof s.stickyTextColor === 'string') stickyTextColor = s.stickyTextColor;
        if (paperFormat === 'sticky') applyStickyVisuals();
        bgImage = (s.bgImage && s.bgImage.dataUrl) ? { ...s.bgImage } : null;
        if (typeof s.gridScale === 'number') {
          gridScale = s.gridScale;
          gridScaleRange.value = gridScale;
          scaleVal.innerText = `${gridScale}px`;
        }
        if (typeof s.mapPanX === 'number') mapPanX = s.mapPanX;
        if (typeof s.mapPanY === 'number') mapPanY = s.mapPanY;
        applyGridPatternScale(gridScale);
        renderBgImage();
        renderTextBoxes();
        renderFloorIcons();
        if (window.syncAnchoredStandeesForMap) window.syncAnchoredStandeesForMap(sheet, 1);
        else if (window.syncStandeeMapScales) window.syncStandeeMapScales();
        scheduleAutoSave();
      } catch (_) {}
      updateMapHistoryButtons();
    }

    function undoMap() {
      if (mapHistoryIdx <= 0) return;
      mapHistoryIdx--;
      applyMapSnapshot(mapHistory[mapHistoryIdx]);
    }

    function redoMap() {
      if (mapHistoryIdx < 0 || mapHistoryIdx >= mapHistory.length - 1) return;
      mapHistoryIdx++;
      applyMapSnapshot(mapHistory[mapHistoryIdx]);
    }

    sheet._undoMap = undoMap;
    sheet._redoMap = redoMap;

    if (undoBtn) {
      undoBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        undoMap();
      });
    }
    if (redoBtn) {
      redoBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        redoMap();
      });
    }

    function renderFloorIcons() {
      if (!floorIconsLayer) return;
      floorIconsLayer.innerHTML = '';
      floorIcons.forEach(fi => {
        if (!fi || !fi.id) return;
        const szMult = [1, 2, 3].includes(Number(fi.sizeMult)) ? Number(fi.sizeMult) : 1;
        const pxSize = Math.max(18, Math.round(gridScale * szMult));
        const el = document.createElement('div');
        el.className = 'map-floor-icon';
        el.dataset.floorIconId = fi.id;
        const resolvedFiIcon = resolveIconId(fi.iconId || 'wooden-door');
        el.dataset.iconId = resolvedFiIcon;
        el.dataset.sizeMult = String(szMult);
        el.style.left = `${fi.x}px`;
        el.style.top = `${fi.y}px`;
        el.style.width = `${pxSize * 3}px`;
        el.style.height = `${pxSize * 3}px`;
        el.style.setProperty('--floor-icon-color', fi.color || '#38145c');
        el.title = `${getGameIconDef(resolvedFiIcon).label} (Click for options, drag to move)`;
        el.innerHTML = getGameIconSvg(resolvedFiIcon);

        let dragInfo = null;
        el.addEventListener('pointerdown', (e) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          e.preventDefault();
          if (currentTool === 'bucket') {
            fi.color = currentInkColor;
            renderFloorIcons();
            commitMapHistory();
            scheduleAutoSave();
            return;
          }
          floorIconsLayer.querySelectorAll('.map-floor-icon').forEach(n => n.classList.remove('is-selected'));
          el.classList.add('is-selected');
          const pt = getPoint(e, false);
          dragInfo = {
            pointerId: e.pointerId,
            hasDragged: false,
            startClient: { x: e.clientX, y: e.clientY },
            offsetX: fi.x - pt.rawX,
            offsetY: fi.y - pt.rawY
          };
          try { el.setPointerCapture(e.pointerId); } catch (_) {}
        });

        el.addEventListener('pointermove', (e) => {
          if (!dragInfo || e.pointerId !== dragInfo.pointerId) return;
          e.stopPropagation();
          const dist = Math.hypot(e.clientX - dragInfo.startClient.x, e.clientY - dragInfo.startClient.y);
          if (!dragInfo.hasDragged && dist >= 5) {
            dragInfo.hasDragged = true;
            closeEntityActionPopup();
            el.classList.add('is-dragging');
          }
          if (!dragInfo.hasDragged) return;
          const pt = getPoint(e, false);
          let nx = pt.rawX + dragInfo.offsetX;
          let ny = pt.rawY + dragInfo.offsetY;
          if (isSnapActive()) {
            const half = (gridScale * szMult) / 2;
            nx = Math.round((nx - half) / gridScale) * gridScale + half;
            ny = Math.round((ny - half) / gridScale) * gridScale + half;
          }
          const cw = container.clientWidth || 1000;
          const ch = container.clientHeight || 700;
          fi.x = Math.max(12, Math.min(cw - 12, Math.round(nx)));
          fi.y = Math.max(12, Math.min(ch - 12, Math.round(ny)));
          el.style.left = `${fi.x}px`;
          el.style.top = `${fi.y}px`;
        });

        const finishDrag = (e) => {
          if (!dragInfo || (e && e.pointerId !== dragInfo.pointerId)) return;
          const wasDrag = dragInfo.hasDragged;
          dragInfo = null;
          el.classList.remove('is-dragging');
          try { if (e) el.releasePointerCapture(e.pointerId); } catch (_) {}
          if (!wasDrag && e && e.type === 'pointerup') {
            openFloorIconPopup(fi.id, false);
          } else if (wasDrag) {
            scheduleAutoSave();
          }
        };
        el.addEventListener('pointerup', finishDrag);
        el.addEventListener('pointercancel', finishDrag);
        floorIconsLayer.appendChild(el);
      });
    }

    function openFloorIconPopup(iconEntryId, openIconsInitially = false) {
      const getCur = () => floorIcons.find(f => f.id === iconEntryId);
      const cur = getCur();
      if (!cur) return;
      openEntityActionPopup({
        kind: 'floor-icon',
        id: iconEntryId,
        title: `${getGameIconDef(cur.iconId || 'wooden-door').label} — Map Icon`,
        showSize: true,
        getAnchorRect: () => {
          const node = floorIconsLayer && floorIconsLayer.querySelector(`[data-floor-icon-id="${iconEntryId}"]`);
          return (node || container).getBoundingClientRect();
        },
        getSize: () => Number(getCur()?.sizeMult) || 1,
        getColor: () => getCur()?.color || '#38145c',
        getIcon: () => resolveIconId(getCur()?.iconId || 'wooden-door'),
        onSize: (sz) => {
          const c = getCur();
          if (!c) return;
          c.sizeMult = sz;
          renderFloorIcons();
          scheduleAutoSave();
        },
        onColor: (col) => {
          const c = getCur();
          if (!c) return;
          c.color = col;
          renderFloorIcons();
          scheduleAutoSave();
        },
        onIcon: (ic) => {
          const c = getCur();
          if (!c) return;
          c.iconId = ic;
          renderFloorIcons();
          scheduleAutoSave();
        },
        onDuplicate: (count) => {
          const c = getCur();
          if (!c) return;
          const n = Math.max(1, Math.min(8, parseInt(count, 10) || 1));
          const szMult = [1, 2, 3].includes(Number(c.sizeMult)) ? Number(c.sizeMult) : 1;
          const step = Math.max(22, Math.round(gridScale * szMult * 0.85));
          const cw = container.clientWidth || 700;
          const ch = container.clientHeight || 500;
          const baseTs = Date.now();
          for (let i = 0; i < n; i++) {
            const col = (i % 4) + 1;
            const row = Math.floor(i / 4);
            let nx = Math.max(16, Math.min(cw - 16, Math.round(c.x + col * step)));
            let ny = Math.max(16, Math.min(ch - 16, Math.round(c.y + row * step)));
            floorIcons.push({
              id: `ficon-${baseTs}-${i}-${Math.random().toString(36).slice(2, 5)}`,
              iconId: c.iconId || 'wooden-door',
              color: c.color || '#38145c',
              sizeMult: szMult,
              x: nx,
              y: ny
            });
          }
          renderFloorIcons();
          commitMapHistory();
          scheduleAutoSave();
        },
        onRemove: () => {
          floorIcons = floorIcons.filter(f => f.id !== iconEntryId);
          renderFloorIcons();
          scheduleAutoSave();
        }
      }, openIconsInitially);
    }

    if (addFloorIconBtn) {
      addFloorIconBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const cw = container.clientWidth || 700;
        const ch = container.clientHeight || 500;
        const spread = (floorIcons.length % 5) * gridScale;
        let fx = Math.round(cw * 0.5 + spread - gridScale * 2);
        let fy = Math.round(ch * 0.5);
        if (isSnapActive()) {
          fx = Math.floor(fx / gridScale) * gridScale + Math.round(gridScale / 2);
          fy = Math.floor(fy / gridScale) * gridScale + Math.round(gridScale / 2);
        }
        const entry = {
          id: `ficon-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          iconId: 'wooden-door',
          color: currentInkColor,
          sizeMult: 1,
          x: fx,
          y: fy
        };
        floorIcons.push(entry);
        renderFloorIcons();
        setToolsOpen(false);
        scheduleAutoSave();
        openFloorIconPopup(entry.id, true);
      });
    }

    sheet.dataset.gridScale = String(gridScale);

    function applyGridPatternScale(scalePx) {
      sheet.dataset.gridScale = String(scalePx);
      if (sqPattern) {
        sqPattern.setAttribute('width', scalePx);
        sqPattern.setAttribute('height', scalePx);
        sqPattern.setAttribute('x', mapPanX.toFixed(2));
        sqPattern.setAttribute('y', mapPanY.toFixed(2));
        const p = sqPattern.querySelector('path');
        if (p) p.setAttribute('d', `M ${scalePx} 0 L 0 0 0 ${scalePx}`);
      }
      if (hexPattern) {
        const hexFactor = scalePx / 35;
        hexPattern.setAttribute('patternTransform', `translate(${mapPanX.toFixed(2)}, ${mapPanY.toFixed(2)}) scale(${hexFactor.toFixed(4)})`);
      }
    }

    function shiftMapViewportContent(dx, dy) {
      if (!dx && !dy) return;
      if (bgImage) {
        bgImage.x += dx;
        bgImage.y += dy;
        renderBgImage();
      }
      if (textBoxes.length > 0) {
        textBoxes.forEach(tb => {
          tb.x = Math.round(tb.x + dx);
          tb.y = Math.round(tb.y + dy);
        });
        renderTextBoxes();
      }
      if (shapesGroup.children.length > 0) {
        Array.from(shapesGroup.children).forEach(shape => {
          transformSingleShape(shape, (x, y) => [x + dx, y + dy]);
        });
      }
      if (fogMaskGroup && fogMaskGroup.children.length > 0) {
        Array.from(fogMaskGroup.children).forEach(fEl => {
          if (fEl.getAttribute('width') === '100%' && fEl.getAttribute('height') === '100%') return;
          transformSingleShape(fEl, (x, y) => [x + dx, y + dy]);
        });
      }
      if (floorIcons.length > 0) {
        floorIcons.forEach(fi => {
          fi.x = Math.round(fi.x + dx);
          fi.y = Math.round(fi.y + dy);
          const iconEl = floorIconsLayer && floorIconsLayer.querySelector(`[data-floor-icon-id="${CSS.escape(fi.id)}"]`);
          if (iconEl) {
            iconEl.style.left = `${fi.x}px`;
            iconEl.style.top = `${fi.y}px`;
          }
        });
      }
      container.querySelectorAll('.map-avatar-token').forEach(tok => {
        const l = parseFloat(tok.style.left) || tok.offsetLeft || 0;
        const t = parseFloat(tok.style.top) || tok.offsetTop || 0;
        tok.style.left = `${Math.round(l + dx)}px`;
        tok.style.top = `${Math.round(t + dy)}px`;
      });
      mapPanX += dx;
      mapPanY += dy;
      applyGridPatternScale(gridScale);
    }

    function applyGridModeUI() {
      const mode = gridModes[gridModeIdx] || 'grid';
      if (mode === 'grid') {
        gridModeBtn.innerHTML = TOOLBAR_ICONS.gridSq;
        setBtnTip(gridModeBtn, 'Grid: Square (click to cycle)');
        bgRect.setAttribute('fill', `url(#grid-sq-${mapId})`);
      } else if (mode === 'hex') {
        gridModeBtn.innerHTML = TOOLBAR_ICONS.gridHex;
        setBtnTip(gridModeBtn, 'Grid: Hex (click to cycle)');
        bgRect.setAttribute('fill', `url(#grid-hex-${mapId})`);
      } else {
        gridModeBtn.innerHTML = TOOLBAR_ICONS.gridBlank;
        setBtnTip(gridModeBtn, 'Grid: Blank (click to cycle)');
        bgRect.setAttribute('fill', 'none');
      }
    }

    function inferFillKind(el) {
      if (!el) return 'stroke';
      if (el.dataset && el.dataset.fillKind) return el.dataset.fillKind;
      const fill = (el.getAttribute('fill') || 'none').trim();
      const stroke = (el.getAttribute('stroke') || 'none').trim();
      if (fill.startsWith('url(')) return 'pattern';
      if (fill !== 'none' && fill !== 'transparent' && fill !== '') return 'solid';
      if (stroke !== 'none' && stroke !== 'transparent' && stroke !== '') return 'stroke';
      return 'none';
    }

    function ensureHatchPatternForColor(inkColor) {
      const cleanHex = String(inkColor || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!cleanHex) return `pat-hatch-${mapId}`;
      const patId = `pat-hatch-${mapId}-${cleanHex}`;
      const defs = svg && svg.querySelector('defs');
      if (defs && !defs.querySelector(`#${CSS.escape(patId)}`)) {
        const pat = document.createElementNS('http://www.w3.org/2000/svg', 'pattern');
        pat.setAttribute('id', patId);
        pat.setAttribute('width', '8');
        pat.setAttribute('height', '8');
        pat.setAttribute('patternTransform', 'rotate(45 0 0)');
        pat.setAttribute('patternUnits', 'userSpaceOnUse');
        const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        ln.setAttribute('x1', '0');
        ln.setAttribute('y1', '0');
        ln.setAttribute('x2', '0');
        ln.setAttribute('y2', '8');
        ln.setAttribute('stroke', inkColor);
        ln.setAttribute('stroke-width', '1.5');
        pat.appendChild(ln);
        defs.appendChild(pat);
      }
      return patId;
    }

    function syncHatchPatternsInShapes() {
      if (!shapesGroup) return;
      shapesGroup.querySelectorAll('[fill^="url(#pat-hatch-"]').forEach(el => {
        const ink = el.dataset.inkColor || el.getAttribute('stroke') || '#6fa9de';
        if (ink && ink !== 'none') {
          const patId = ensureHatchPatternForColor(ink);
          el.setAttribute('fill', `url(#${patId})`);
        }
      });
    }

    function inferShapeColor(el) {
      if (!el) return currentInkColor;
      if (el.dataset && el.dataset.inkColor) return el.dataset.inkColor;
      const st = (el.getAttribute('stroke') || '').trim();
      if (st && st !== 'none' && st !== 'transparent') return st;
      const fl = (el.getAttribute('fill') || '').trim();
      if (fl && fl !== 'none' && fl !== 'transparent' && !fl.startsWith('url(')) return fl;
      return currentInkColor;
    }

    function applyFillStyleToEl(el, fillKind, inkColor = currentInkColor) {
      const col = inkColor || currentInkColor || '#38145c';
      el.dataset.fillKind = fillKind;
      el.dataset.inkColor = col;
      el.setAttribute('stroke-linejoin', 'round');
      if (fillKind === 'solid') {
        el.setAttribute('fill', col);
        el.setAttribute('stroke', col);
        el.setAttribute('stroke-width', '2');
      } else if (fillKind === 'pattern') {
        const patId = ensureHatchPatternForColor(col);
        el.setAttribute('fill', `url(#${patId})`);
        el.setAttribute('stroke', col);
        el.setAttribute('stroke-width', '2');
      } else if (fillKind === 'stroke') {
        el.setAttribute('fill', 'none');
        el.setAttribute('stroke', col);
        el.setAttribute('stroke-width', '2');
      } else {
        el.setAttribute('fill', 'none');
        el.setAttribute('stroke', 'none');
        el.setAttribute('stroke-width', '0');
      }
    }

    function applyPreviewStyleToEl(el, fillKind, inkColor = currentInkColor) {
      if (fillKind === 'none') {
        el.setAttribute('fill', 'rgba(244, 241, 232, 0.4)');
        el.setAttribute('stroke', 'var(--user-color)');
        el.setAttribute('stroke-width', '1.5');
        el.setAttribute('stroke-dasharray', '4 3');
      } else {
        el.removeAttribute('stroke-dasharray');
        applyFillStyleToEl(el, fillKind, inkColor);
      }
    }

    function createMapPathEl(rings, fillKind, inkColor = currentInkColor) {
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('class', 'map-shape');
      p.setAttribute('fill-rule', 'evenodd');
      p.setAttribute('d', MapPolyBool.ringsToPathD(rings));
      applyFillStyleToEl(p, fillKind, inkColor);
      return p;
    }

    function commitBooleanArea(newRings, fillKind, inkColor = currentInkColor) {
      const cleanNew = newRings.map(MapPolyBool.cleanRing).filter(r => r.length >= 3);
      if (!cleanNew.length) return;

      const mode = (fillKind === 'none') ? 'sub' : (currentBoolMode || 'add');

      if (mode === 'off') {
        if (fillKind !== 'none') {
          shapesGroup.appendChild(createMapPathEl(cleanNew, fillKind, inkColor));
        }
        commitMapHistory();
        return;
      }

      const existingChildren = Array.from(shapesGroup.children);
      let mergedRings = cleanNew;
      const absorbedEls = [];

      for (const el of existingChildren) {
        const elColor = inferShapeColor(el);
        const isOpen = el.dataset.shapeKind === 'open' || el.tagName.toLowerCase() === 'line';
        if (isOpen) {
          if (mode === 'sub') {
            const pts = MapPolyBool.parseOpenPathToPoints(el);
            const clipped = MapPolyBool.clipOpenPolylineOutside(pts, cleanNew);
            if (clipped.length === 0) {
              el.remove();
            } else {
              const origLen = pts.length;
              const changed = clipped.length !== 1 || clipped[0].length !== origLen ||
                Math.hypot(clipped[0][0][0] - pts[0][0], clipped[0][0][1] - pts[0][1]) > 0.2 ||
                Math.hypot(clipped[0][clipped[0].length - 1][0] - pts[origLen - 1][0], clipped[0][clipped[0].length - 1][1] - pts[origLen - 1][1]) > 0.2;
              if (changed) {
                const parent = el.parentNode;
                const nextSib = el.nextSibling;
                el.remove();
                clipped.forEach(run => {
                  const segPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                  segPath.setAttribute('class', 'map-shape');
                  segPath.dataset.shapeKind = 'open';
                  segPath.dataset.fillKind = 'stroke';
                  segPath.dataset.inkColor = elColor;
                  segPath.setAttribute('fill', 'none');
                  segPath.setAttribute('stroke', elColor);
                  segPath.setAttribute('stroke-width', '2');
                  segPath.setAttribute('stroke-linecap', 'round');
                  segPath.setAttribute('stroke-linejoin', 'round');
                  segPath.setAttribute('d', run.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${Number(pt[0].toFixed(2))} ${Number(pt[1].toFixed(2))}`).join(' '));
                  parent.insertBefore(segPath, nextSib);
                });
              }
            }
          }
          continue;
        }

        const elRings = MapPolyBool.shapeElToRings(el);
        if (!elRings.length) continue;
        if (!MapPolyBool.multiPolysTouchOrOverlap(elRings, mergedRings)) continue;

        const elFill = inferFillKind(el);
        if (mode === 'sub') {
          const rem = MapPolyBool.polyBoolOp(elRings, cleanNew, 'diff');
          if (!rem.length) {
            el.remove();
          } else {
            el.replaceWith(createMapPathEl(rem, elFill, elColor));
          }
        } else if (mode === 'int') {
          // Intersection A ∩ B = A - (A - B)
          const outside = MapPolyBool.polyBoolOp(elRings, cleanNew, 'diff');
          const inter = outside.length ? MapPolyBool.polyBoolOp(elRings, outside, 'diff') : elRings;
          if (!inter.length) {
            el.remove();
          } else {
            el.replaceWith(createMapPathEl(inter, elFill, elColor));
          }
        } else if (elFill === fillKind && elColor.toLowerCase() === String(inkColor || '').toLowerCase()) {
          // Add mode, same fill & same color -> Boolean UNION
          mergedRings = MapPolyBool.polyBoolOp(elRings, mergedRings, 'union');
          absorbedEls.push(el);
        } else {
          // Add mode, different fill or color -> Boolean OVERWRITE (subtract new area from existing)
          const rem = MapPolyBool.polyBoolOp(elRings, cleanNew, 'diff');
          if (!rem.length) {
            el.remove();
          } else {
            el.replaceWith(createMapPathEl(rem, elFill, elColor));
          }
        }
      }

      absorbedEls.forEach(el => el.remove());

      if (mode === 'add' && fillKind !== 'none' && mergedRings.length) {
        shapesGroup.appendChild(createMapPathEl(mergedRings, fillKind, inkColor));
      }
      commitMapHistory();
    }

    function transformSingleShape(shape, fn) {
      const tag = shape.tagName.toLowerCase();
      if (tag === 'line') {
        const [x1, y1] = fn(parseFloat(shape.getAttribute('x1')) || 0, parseFloat(shape.getAttribute('y1')) || 0);
        const [x2, y2] = fn(parseFloat(shape.getAttribute('x2')) || 0, parseFloat(shape.getAttribute('y2')) || 0);
        shape.setAttribute('x1', Number(x1.toFixed(2)));
        shape.setAttribute('y1', Number(y1.toFixed(2)));
        shape.setAttribute('x2', Number(x2.toFixed(2)));
        shape.setAttribute('y2', Number(y2.toFixed(2)));
      } else if (tag === 'rect') {
        const x = parseFloat(shape.getAttribute('x')) || 0;
        const y = parseFloat(shape.getAttribute('y')) || 0;
        const w = parseFloat(shape.getAttribute('width')) || 0;
        const h = parseFloat(shape.getAttribute('height')) || 0;
        const [nx1, ny1] = fn(x, y);
        const [nx2, ny2] = fn(x + w, y + h);
        shape.setAttribute('x', Number(Math.min(nx1, nx2).toFixed(2)));
        shape.setAttribute('y', Number(Math.min(ny1, ny2).toFixed(2)));
        shape.setAttribute('width', Number(Math.abs(nx2 - nx1).toFixed(2)));
        shape.setAttribute('height', Number(Math.abs(ny2 - ny1).toFixed(2)));
      } else if (tag === 'circle') {
        const cx = parseFloat(shape.getAttribute('cx')) || 0;
        const cy = parseFloat(shape.getAttribute('cy')) || 0;
        const r = parseFloat(shape.getAttribute('r')) || 0;
        const [ncx, ncy] = fn(cx, cy);
        const [rx, ry] = fn(cx + r, cy);
        shape.setAttribute('cx', Number(ncx.toFixed(2)));
        shape.setAttribute('cy', Number(ncy.toFixed(2)));
        shape.setAttribute('r', Number(Math.hypot(rx - ncx, ry - ncy).toFixed(2)));
      } else if (tag === 'polygon') {
        const pts = (shape.getAttribute('points') || '').trim().split(/\s+/).filter(Boolean).map(p => {
          const [px, py] = p.split(',').map(Number);
          const [nx, ny] = fn(px, py);
          return `${Number(nx.toFixed(2))},${Number(ny.toFixed(2))}`;
        }).join(' ');
        shape.setAttribute('points', pts);
      } else if (tag === 'path') {
        shape.setAttribute('d', MapPolyBool.transformPathD(shape.getAttribute('d') || '', fn));
      }
      shape.removeAttribute('transform');
    }

    function createMapAvatarToken(leftPx = 60, topPx = 60) {
      const token = document.createElement('div');
      token.className = 'map-avatar-token';
      token.setAttribute('title', 'Blank Avatar Token (Drag to move)');
      token.innerHTML = `<div class="avatar-ring"></div>`;

      token.style.left = `${leftPx}px`;
      token.style.top = `${topPx}px`;
      container.appendChild(token);

      let isDraggingToken = false;
      let tokenStartPos = { x: 0, y: 0 };
      let pointerStart = { x: 0, y: 0 };

      token.addEventListener('pointerdown', (e) => {
        if (!sheet.classList.contains('is-lifted')) return;
        e.stopPropagation();
        isDraggingToken = true;
        token.setPointerCapture(e.pointerId);
        token.classList.add('is-selected');
        tokenStartPos = { x: token.offsetLeft, y: token.offsetTop };
        pointerStart = { x: e.clientX, y: e.clientY };
      });

      token.addEventListener('pointermove', (e) => {
        if (!isDraggingToken) return;
        const svgRect = svg.getBoundingClientRect();
        const scaleX = svgRect.width / container.clientWidth;
        const dx = (e.clientX - pointerStart.x) / (scaleX || 1);
        const dy = (e.clientY - pointerStart.y) / (scaleX || 1);
        let nx = tokenStartPos.x + dx;
        let ny = tokenStartPos.y + dy;
        if (isSnapActive()) {
          nx = Math.round(nx / gridScale) * gridScale;
          ny = Math.round(ny / gridScale) * gridScale;
        }
        token.style.left = `${nx}px`;
        token.style.top = `${ny}px`;
      });

      token.addEventListener('pointerup', (e) => {
        if (!isDraggingToken) return;
        isDraggingToken = false;
        try { token.releasePointerCapture(e.pointerId); } catch (_) {}
        token.classList.remove('is-selected');
        scheduleAutoSave();
      });

      return token;
    }

    function applyMapStateData(mapData, preserveActiveDrag = false) {
      if (!mapData || typeof mapData !== 'object') return;
      if (typeof mapData.paperFormat === 'string') {
        paperFormat = normalizePaperFormat(mapData.paperFormat, paperFormat);
      }
      if (typeof mapData.paperStock === 'string') {
        paperStock = normalizePaperStock(mapData.paperStock, paperFormat);
      }
      if (typeof mapData.stickyColor === 'string' && /^#[0-9a-f]{6}$/i.test(mapData.stickyColor.trim())) {
        stickyColor = mapData.stickyColor.trim().toLowerCase();
      }
      if (typeof mapData.stickyText === 'string') {
        stickyText = mapData.stickyText;
      }
      if (typeof mapData.stickyTextColor === 'string' && mapData.stickyTextColor.trim()) {
        stickyTextColor = mapData.stickyTextColor.trim().toLowerCase();
      }
      if (typeof mapData.itemIcon === 'string') {
        itemIcon = mapData.itemIcon || null;
      }
      if (Array.isArray(mapData.textBoxes)) {
        textBoxes = normalizeTextBoxes(mapData.textBoxes);
        renderTextBoxes();
      } else if (typeof mapData.textContent === 'string' && mapData.textContent.trim().length > 0 && textBoxes.length === 0) {
        textBoxes = normalizeTextBoxes(null, mapData.textContent);
        renderTextBoxes();
      }
      if (typeof mapData.toolsOpen === 'boolean') {
        toolsOpen = mapData.toolsOpen;
        sheet.classList.toggle('is-tools-hidden', !toolsOpen);
        if (toolsToggleBtn) {
          toolsToggleBtn.classList.toggle('is-active', toolsOpen);
          toolsToggleBtn.title = toolsOpen ? 'Hide Paper Tools' : 'Show Paper Tools';
        }
      }
      applyPaperFormatAndStockClasses();

      if (typeof mapData.isPortrait === 'boolean') {
        isPortrait = mapData.isPortrait;
      }
      sheet.classList.toggle('is-portrait', isPortrait);
      syncOrientBtnUI();
      sheet.style.width = '';
      sheet.style.height = '';

      if (paperFormat !== 'sticky' && typeof mapData.title === 'string') {
        const titlePlate = sheet.querySelector('.bar-title-plate');
        if (titlePlate) titlePlate.textContent = mapData.title;
        sheet.setAttribute('aria-label', mapData.title);
      }

      if (typeof mapData.gridModeIdx === 'number') {
        gridModeIdx = mapData.gridModeIdx % gridModes.length;
        applyGridModeUI();
      } else if (typeof mapData.gridMode === 'string') {
        const gmMap = { square: 0, grid: 0, hex: 1, blank: 2, none: 2 };
        if (mapData.gridMode in gmMap) {
          gridModeIdx = gmMap[mapData.gridMode];
          applyGridModeUI();
        }
      }

      if (typeof mapData.gridScale === 'number') {
        gridScale = mapData.gridScale;
        gridScaleRange.value = String(gridScale);
        scaleVal.innerText = `${gridScale}px`;
        applyGridPatternScale(gridScale);
      }

      if (typeof mapData.isSnapOn === 'boolean') {
        isSnapOn = mapData.isSnapOn;
        syncSnapBtnUI();
      }

      if (typeof mapData.shapesHtml === 'string') {
        shapesGroup.innerHTML = mapData.shapesHtml;
        shapesGroup.querySelectorAll('.is-selected-shape').forEach(el => el.classList.remove('is-selected-shape'));
        syncHatchPatternsInShapes();
      } else if (Array.isArray(mapData.shapes)) {
        shapesGroup.innerHTML = '';
        mapData.shapes.forEach(s => {
          if (!s || !s.type) return;
          if (s.type === 'rect') {
            const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
            r.setAttribute('class', 'map-shape');
            r.setAttribute('x', s.x || 0);
            r.setAttribute('y', s.y || 0);
            r.setAttribute('width', s.w || 0);
            r.setAttribute('height', s.h || 0);
            r.setAttribute('stroke', 'var(--map-grid-blue)');
            r.setAttribute('stroke-width', '2');
            r.setAttribute('fill', s.fill || 'none');
            shapesGroup.appendChild(r);
          } else if (s.type === 'circle') {
            const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
            c.setAttribute('class', 'map-shape');
            c.setAttribute('cx', s.cx || 0);
            c.setAttribute('cy', s.cy || 0);
            c.setAttribute('r', s.r || 10);
            c.setAttribute('stroke', 'var(--map-grid-blue)');
            c.setAttribute('stroke-width', '2');
            c.setAttribute('fill', s.fill || 'none');
            shapesGroup.appendChild(c);
          } else if (s.type === 'path' && typeof s.d === 'string') {
            const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            p.setAttribute('class', 'map-shape');
            p.setAttribute('d', s.d);
            p.setAttribute('stroke', s.stroke || 'var(--map-grid-blue)');
            p.setAttribute('stroke-width', String(s.strokeWidth || 2));
            p.setAttribute('stroke-linecap', 'round');
            p.setAttribute('stroke-linejoin', 'round');
            p.setAttribute('fill', s.fill || 'none');
            shapesGroup.appendChild(p);
          }
        });
      }

      if (fogMaskGroup && typeof mapData.fogHtml === 'string') {
        fogMaskGroup.innerHTML = mapData.fogHtml;
        if (window.syncTableFogMirrorForMap) window.syncTableFogMirrorForMap(sheet);
      }

      if (Array.isArray(mapData.tokens)) {
        const draggingToken = preserveActiveDrag && container.querySelector('.map-avatar-token.is-selected');
        if (!draggingToken) {
          container.querySelectorAll('.map-avatar-token').forEach(el => el.remove());
          mapData.tokens.forEach(t => {
            createMapAvatarToken(typeof t.left === 'number' ? t.left : 60, typeof t.top === 'number' ? t.top : 60);
          });
        }
      }

      if (typeof mapData.mapPanX === 'number') mapPanX = mapData.mapPanX;
      if (typeof mapData.mapPanY === 'number') mapPanY = mapData.mapPanY;
      applyGridPatternScale(gridScale);

      if (Array.isArray(mapData.floorIcons)) {
        floorIcons = JSON.parse(JSON.stringify(mapData.floorIcons));
        renderFloorIcons();
      }
      if (mapData.bgImage !== undefined) {
        bgImage = (mapData.bgImage && typeof mapData.bgImage.dataUrl === 'string' && /^data:image\//i.test(mapData.bgImage.dataUrl))
          ? {
              dataUrl: mapData.bgImage.dataUrl,
              x: Number(mapData.bgImage.x) || 0,
              y: Number(mapData.bgImage.y) || 0,
              w: Math.max(24, Number(mapData.bgImage.w) || 400),
              h: Math.max(24, Number(mapData.bgImage.h) || 300),
              locked: !!mapData.bgImage.locked
            }
          : null;
        renderBgImage();
      }

      if (window.syncStandeeMapScales) window.syncStandeeMapScales();
    }

    // Hydrate initial map data if provided
    if (initialMapData) {
      applyMapStateData(initialMapData, false);
    }
    syncDefaultToolForBlankState();
    commitMapHistory();

    sheet._applyMapState = function(mapData) {
      applyMapStateData(mapData, true);
    };

    sheet._getMapState = function() {
      const titlePlate = sheet.querySelector('.bar-title-plate');
      const tokens = Array.from(container.querySelectorAll('.map-avatar-token')).map(t => ({
        left: parseFloat(t.style.left) || t.offsetLeft || 60,
        top: parseFloat(t.style.top) || t.offsetTop || 60
      }));
      return {
        id: mapId,
        paperFormat: paperFormat,
        paperStock: paperStock,
        inkColor: currentInkColor,
        stickyColor: paperFormat === 'sticky' ? stickyColor : undefined,
        stickyText: paperFormat === 'sticky' ? stickyText : undefined,
        stickyTextColor: paperFormat === 'sticky' ? stickyTextColor : undefined,
        textBoxes: textBoxes.map(tb => ({
          id: tb.id,
          x: tb.x,
          y: tb.y,
          w: tb.w,
          h: tb.h,
          text: tb.text,
          color: tb.color || null,
          fontSize: tb.fontSize || null,
          bold: !!tb.bold,
          italic: !!tb.italic
        })),
        itemIcon: itemIcon,
        toolsOpen: toolsOpen,
        title: titlePlate ? titlePlate.textContent.trim() : (PAPER_FORMATS[paperFormat]?.label || 'Paper'),
        isPortrait: isPortrait,
        customWidth: customWidth,
        customHeight: customHeight,
        gridModeIdx: gridModeIdx,
        gridScale: gridScale,
        mapPanX: mapPanX,
        mapPanY: mapPanY,
        isSnapOn: isSnapOn,
        shapesHtml: shapesGroup.innerHTML,
        fogHtml: fogMaskGroup ? fogMaskGroup.innerHTML : '',
        tokens: tokens,
        floorIcons: JSON.parse(JSON.stringify(floorIcons)),
        bgImage: bgImage ? { ...bgImage } : null,
        ...(sheet._getWindowMeta ? sheet._getWindowMeta() : {})
      };
    };

    // Orientation Toggle (flips between calibrated Portrait and Landscape dimensions)
    orientBtn.addEventListener('click', () => {
      isPortrait = !isPortrait;
      sheet.classList.toggle('is-portrait', isPortrait);
      syncOrientBtnUI();
      sheet.style.width = '';
      sheet.style.height = '';
      if (sheet.classList.contains('is-lifted')) {
        window.liftItemToInspection(sheet, true);
      }
      if (window.refreshMinimap) window.refreshMinimap();
      if (window.syncAnchoredStandeesForMap) window.syncAnchoredStandeesForMap(sheet, 1);
      else if (window.syncStandeeMapScales) window.syncStandeeMapScales();
      scheduleAutoSave();
    });

    // Grid Mode (Square Grid, Hex, Blank)
    gridModeBtn.addEventListener('click', () => {
      gridModeIdx = (gridModeIdx + 1) % gridModes.length;
      applyGridModeUI();
      scheduleAutoSave();
    });

    // Grid Scale & Center-Anchored Proportional Scaling of Shapes, Fog, Icons & On-Map Standees
    gridScaleRange.addEventListener('input', () => {
      const newScale = parseInt(gridScaleRange.value, 10);
      const prevScale = gridScale || 35;
      const scaleRatio = (prevScale > 0 && newScale !== prevScale) ? (newScale / prevScale) : 1;
      scaleVal.innerText = `${newScale}px`;
      const cx = (container.clientWidth || 1000) / 2;
      const cy = (container.clientHeight || 650) / 2;

      if (newScale !== gridScale && scaleRatio !== 1) {
        const scalePt = (x, y) => [cx + (x - cx) * scaleRatio, cy + (y - cy) * scaleRatio];
        if (shapesGroup.children.length > 0) {
          Array.from(shapesGroup.children).forEach(shape => {
            transformSingleShape(shape, scalePt);
          });
        }
        if (fogMaskGroup && fogMaskGroup.children.length > 0) {
          Array.from(fogMaskGroup.children).forEach(fEl => {
            if (fEl.getAttribute('width') === '100%' && fEl.getAttribute('height') === '100%') return;
            transformSingleShape(fEl, scalePt);
          });
        }
        if (floorIcons.length > 0) {
          floorIcons.forEach(fi => {
            fi.x = Math.round(cx + (fi.x - cx) * scaleRatio);
            fi.y = Math.round(cy + (fi.y - cy) * scaleRatio);
          });
        }
        container.querySelectorAll('.map-avatar-token').forEach(tok => {
          const l = parseFloat(tok.style.left) || tok.offsetLeft || 0;
          const t = parseFloat(tok.style.top) || tok.offsetTop || 0;
          tok.style.left = `${Math.round(cx + (l - cx) * scaleRatio)}px`;
          tok.style.top = `${Math.round(cy + (t - cy) * scaleRatio)}px`;
        });
        mapPanX = cx + (mapPanX - cx) * scaleRatio;
        mapPanY = cy + (mapPanY - cy) * scaleRatio;
      }

      gridScale = newScale;
      applyGridPatternScale(gridScale);
      renderFloorIcons();
      if (window.syncAnchoredStandeesForMap) window.syncAnchoredStandeesForMap(sheet, scaleRatio, { x: cx, y: cy });
      else if (window.syncStandeeMapScales) window.syncStandeeMapScales();
      scheduleAutoSave();
    });

    gridScaleRange.addEventListener('change', () => {
      commitMapHistory();
    });

    // Snap to Grid Toggle
    snapBtn.addEventListener('click', () => {
      isSnapOn = !isSnapOn;
      syncSnapBtnUI();
      scheduleAutoSave();
    });

    if (fogAllBtn && fogMaskGroup) {
      fogAllBtn.addEventListener('click', () => {
        fogMaskGroup.innerHTML = '<rect x="0" y="0" width="100%" height="100%" fill="white"/>';
        if (window.syncTableFogMirrorForMap) window.syncTableFogMirrorForMap(sheet);
        if (window.syncStandeeMapScales) window.syncStandeeMapScales();
        setToolsOpen(false);
        commitMapHistory();
        scheduleAutoSave();
      });
    }
    if (fogClearBtn && fogMaskGroup) {
      fogClearBtn.addEventListener('click', () => {
        fogMaskGroup.innerHTML = '';
        if (window.syncTableFogMirrorForMap) window.syncTableFogMirrorForMap(sheet);
        if (window.syncStandeeMapScales) window.syncStandeeMapScales();
        setToolsOpen(false);
        commitMapHistory();
        scheduleAutoSave();
      });
    }

    // Drawing / Interaction State
    let isDrawing = false;
    let startPt = null;
    let activeEl = null;
    let freehandPoints = [];
    let polyVertices = [];
    let isMovingSelected = false;
    let isPanningMapViewport = false;
    let mapPanLastPt = null;
    let mapPanMoved = false;

    // 2-Stage Interactive Arc State: stage 0 (idle), 1 (dragging chord), 1.5 (click P1), 2 (bending curve)
    let arcState = { stage: 0, p0: null, p1: null, ctrl: null, previewEl: null, guideEl: null, dotEl: null };

    function resetArcState() {
      if (arcState.previewEl) arcState.previewEl.remove();
      if (arcState.guideEl) arcState.guideEl.remove();
      if (arcState.dotEl) arcState.dotEl.remove();
      arcState = { stage: 0, p0: null, p1: null, ctrl: null, previewEl: null, guideEl: null, dotEl: null };
    }

    function cancelActiveDraw() {
      resetArcState();
      if (activeEl) { activeEl.remove(); activeEl = null; }
      polyVertices = [];
      freehandPoints = [];
      isDrawing = false;
      marqueeRect.style.display = 'none';
    }

    // Tool Selection
    function syncActiveToolUI() {
      sheet.dataset.activeTool = currentTool;
      toolBtns.forEach(b => b.classList.toggle('is-active', b.dataset.tool === currentTool));
      if (window.refreshLocalHandCursor) window.refreshLocalHandCursor();
    }
    syncActiveToolUI();
    toolBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        cancelActiveDraw();
        if (btn.dataset.tool !== 'select') deselectTextBox(true);
        currentTool = btn.dataset.tool;
        syncActiveToolUI();
        deselectShape();
        setToolsOpen(false);
      });
    });

    // Fill Selection (Stroke, None, Solid, Hatch)
    fillBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        fillBtns.forEach(b => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        currentFill = btn.dataset.fill;
        if (arcState.stage === 2 && arcState.previewEl) {
          applyPreviewStyleToEl(arcState.previewEl, currentFill);
        }
      });
    });

    // Boolean Draw Mode Selection (Add / Sub / Int / Off)
    boolBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        boolBtns.forEach(b => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        currentBoolMode = btn.dataset.bool || 'add';
      });
    });

    function getPoint(e, applySnap = true) {
      const pt = svg.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const loc = pt.matrixTransform(svg.getScreenCTM().inverse());
      let x = loc.x;
      let y = loc.y;
      if (applySnap && isSnapActive()) {
        x = Math.round((x - mapPanX) / gridScale) * gridScale + mapPanX;
        y = Math.round((y - mapPanY) / gridScale) * gridScale + mapPanY;
      }
      return { x, y, rawX: loc.x, rawY: loc.y };
    }

    function selectShape(shape) {
      deselectShape();
      selectedShape = shape;
      selectedShape.classList.add('is-selected-shape');
      shapeDelBtn.style.display = 'inline-flex';
      shapeScaleDownBtn.style.display = 'inline-flex';
      shapeScaleUpBtn.style.display = 'inline-flex';
    }

    function deselectShape() {
      if (selectedShape) {
        selectedShape.classList.remove('is-selected-shape');
        selectedShape = null;
      }
      if (floorIconsLayer) {
        floorIconsLayer.querySelectorAll('.map-floor-icon.is-selected').forEach(n => n.classList.remove('is-selected'));
      }
      if (isBgImageSelected) {
        isBgImageSelected = false;
        renderBgImage();
      } else {
        syncSelectionToolbarButtons();
      }
    }

    shapeDelBtn.addEventListener('click', () => {
      if (selectedShape) {
        selectedShape.remove();
        deselectShape();
        commitMapHistory();
        scheduleAutoSave();
      } else if (bgImage && isBgImageSelected) {
        bgImage = null;
        isBgImageSelected = false;
        const frameEl = container.querySelector('.map-bg-image-frame');
        if (frameEl) frameEl.remove();
        renderBgImage();
        commitMapHistory();
        scheduleAutoSave();
      }
    });

    shapeScaleDownBtn.addEventListener('click', () => {
      if (selectedShape) {
        scaleShape(selectedShape, 0.9);
        commitMapHistory();
        scheduleAutoSave();
      } else if (bgImage && isBgImageSelected && !bgImage.locked) {
        const cx = bgImage.x + bgImage.w / 2;
        const cy = bgImage.y + bgImage.h / 2;
        bgImage.w = Math.max(40, bgImage.w * 0.9);
        bgImage.h = Math.max(40, bgImage.h * 0.9);
        bgImage.x = cx - bgImage.w / 2;
        bgImage.y = cy - bgImage.h / 2;
        renderBgImage();
        commitMapHistory();
        scheduleAutoSave();
      }
    });

    shapeScaleUpBtn.addEventListener('click', () => {
      if (selectedShape) {
        scaleShape(selectedShape, 1.1);
        commitMapHistory();
        scheduleAutoSave();
      } else if (bgImage && isBgImageSelected && !bgImage.locked) {
        const cx = bgImage.x + bgImage.w / 2;
        const cy = bgImage.y + bgImage.h / 2;
        bgImage.w = Math.min(4000, bgImage.w * 1.1);
        bgImage.h = Math.min(4000, bgImage.h * 1.1);
        bgImage.x = cx - bgImage.w / 2;
        bgImage.y = cy - bgImage.h / 2;
        renderBgImage();
        commitMapHistory();
        scheduleAutoSave();
      }
    });

    function scaleShape(shape, factor) {
      try {
        const bbox = shape.getBBox();
        const cx = bbox.x + bbox.width / 2;
        const cy = bbox.y + bbox.height / 2;
        transformSingleShape(shape, (x, y) => [cx + (x - cx) * factor, cy + (y - cy) * factor]);
      } catch (_) {}
    }

    // Add Independent Tabletop Standee(s) (click or drag right for ×1–×8)
    attachDragMultiple(addAvatarBtn, (count) => {
      const n = Math.max(1, Math.min(8, parseInt(count, 10) || 1));
      let spawnPos = null;
      if (sheet._getWindowMeta) {
        const meta = sheet._getWindowMeta();
        const dims = getSheetBaseDimensions(sheet, meta);
        if (Number.isFinite(meta.left) && Number.isFinite(meta.top)) {
          spawnPos = { x: meta.left + dims.w / 2, y: meta.top + dims.h / 2 };
        }
      }
      const cw = container.clientWidth || getPaperFormatDimensions(paperFormat, isPortrait).w;
      const ch = container.clientHeight || Math.max(180, getPaperFormatDimensions(paperFormat, isPortrait).h - 32);
      for (let i = 0; i < n; i++) {
        const created = createStandeeForCharacter(null, spawnPos);
        if (created && sheet.dataset.mapId) {
          const existingStandees = Array.isArray(S.standees) ? S.standees.filter(st => st && st.mapId === sheet.dataset.mapId).length : 0;
          const stagX = ((existingStandees % 5) - 2) * 34;
          const stagY = Math.floor(existingStandees / 5) * 34;
          created.mapId = sheet.dataset.mapId;
          created.mapU = Math.max(36, Math.min(cw - 36, Math.round(cw / 2 + stagX)));
          created.mapV = Math.max(36, Math.min(ch - 36, Math.round(ch / 2 + stagY)));
        }
      }
      if (window.syncAnchoredStandeesForMap) window.syncAnchoredStandeesForMap(sheet, 1);
      currentTool = 'select';
      if (typeof syncActiveToolUI === 'function') syncActiveToolUI();
      setToolsOpen(false);
      scheduleAutoSave();
    }, { label: 'Standee' });

    function updateArcPreview(apexPt) {
      const { p0, p1 } = arcState;
      if (!p0 || !p1) return;
      // Exact quadratic Bezier control point so curve apex at t=0.5 passes directly through cursor apexPt
      const cx = 2 * apexPt.x - 0.5 * (p0.x + p1.x);
      const cy = 2 * apexPt.y - 0.5 * (p0.y + p1.y);
      arcState.ctrl = { x: cx, y: cy };
      const closeSuffix = currentFill === 'stroke' ? '' : ' Z';
      if (arcState.previewEl) {
        arcState.previewEl.setAttribute('d', `M ${p0.x} ${p0.y} Q ${Number(cx.toFixed(2))} ${Number(cy.toFixed(2))} ${p1.x} ${p1.y}${closeSuffix}`);
        applyPreviewStyleToEl(arcState.previewEl, currentFill);
      }
      if (arcState.guideEl) {
        const midX = (p0.x + p1.x) * 0.5;
        const midY = (p0.y + p1.y) * 0.5;
        arcState.guideEl.setAttribute('d', `M ${p0.x} ${p0.y} L ${p1.x} ${p1.y} M ${midX} ${midY} L ${apexPt.x} ${apexPt.y}`);
      }
      if (arcState.dotEl) {
        arcState.dotEl.setAttribute('cx', apexPt.x);
        arcState.dotEl.setAttribute('cy', apexPt.y);
        arcState.dotEl.style.display = 'block';
      }
    }

    function commitArc() {
      const { p0, p1, ctrl } = arcState;
      if (!p0 || !p1 || !ctrl) { resetArcState(); return; }
      if (currentFill === 'stroke') {
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('class', 'map-shape');
        path.dataset.shapeKind = 'open';
        path.dataset.fillKind = 'stroke';
        path.dataset.inkColor = currentInkColor;
        path.setAttribute('d', `M ${p0.x} ${p0.y} Q ${Number(ctrl.x.toFixed(2))} ${Number(ctrl.y.toFixed(2))} ${p1.x} ${p1.y}`);
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', currentInkColor);
        path.setAttribute('stroke-width', '2');
        path.setAttribute('stroke-linecap', 'round');
        shapesGroup.appendChild(path);
      } else {
        const curvePts = [[p0.x, p0.y], ...MapPolyBool.sampleQuadBezier(p0.x, p0.y, ctrl.x, ctrl.y, p1.x, p1.y, 24)];
        commitBooleanArea([curvePts], currentFill);
      }
      resetArcState();
      scheduleAutoSave();
    }

    sheet._cancelActiveDraw = cancelActiveDraw;

    svg.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || currentTool === 'text' || !sheet.classList.contains('is-lifted')) return;
      deselectTextBox(true);
      e.stopPropagation();
      const pt = getPoint(e);

      if (currentTool === 'bucket') {
        if (e.target && e.target !== bgRect && e.target !== svg && shapesGroup.contains(e.target)) {
          const isOpen = e.target.dataset.shapeKind === 'open' || e.target.tagName.toLowerCase() === 'line';
          const fk = isOpen ? 'stroke' : inferFillKind(e.target);
          applyFillStyleToEl(e.target, fk, currentInkColor);
          commitMapHistory();
          scheduleAutoSave();
        }
        return;
      }

      if (currentTool === 'erase-shape') {
        if (e.target && e.target !== bgRect && e.target !== svg && shapesGroup.contains(e.target)) {
          e.target.remove();
          commitMapHistory();
          scheduleAutoSave();
        }
        return;
      }

      if (currentTool === 'erase-area' || currentTool === 'fog-cover' || currentTool === 'fog-reveal') {
        isDrawing = true;
        startPt = pt;
        marqueeRect.setAttribute('x', pt.x);
        marqueeRect.setAttribute('y', pt.y);
        marqueeRect.setAttribute('width', 0);
        marqueeRect.setAttribute('height', 0);
        marqueeRect.style.display = 'block';
        svg.setPointerCapture(e.pointerId);
        return;
      }

      if (currentTool === 'pan') {
        deselectShape();
        isPanningMapViewport = true;
        mapPanLastPt = getPoint(e, false);
        mapPanMoved = false;
        svg.style.cursor = 'grabbing';
        try { svg.setPointerCapture(e.pointerId); } catch (_) {}
        return;
      }

      if (currentTool === 'select') {
        if (e.target && shapesGroup.contains(e.target)) {
          isBgImageSelected = false;
          renderBgImage();
          selectShape(e.target);
          isMovingSelected = true;
          startPt = pt;
          svg.setPointerCapture(e.pointerId);
        } else if (bgImage) {
          const rawPt = getPoint(e, false);
          const px = rawPt.rawX;
          const py = rawPt.rawY;
          const onCornerHandle = isBgImageSelected && !bgImage.locked &&
            Math.abs(px - (bgImage.x + bgImage.w)) <= 16 &&
            Math.abs(py - (bgImage.y + bgImage.h)) <= 16;
          const insideBg = px >= bgImage.x && px <= bgImage.x + bgImage.w && py >= bgImage.y && py <= bgImage.y + bgImage.h;
          if (onCornerHandle) {
            isScalingBgImage = true;
            bgDragStart = { px, py, x: bgImage.x, y: bgImage.y, w: bgImage.w, h: bgImage.h, aspect: bgImage.w / Math.max(1, bgImage.h) };
            try { svg.setPointerCapture(e.pointerId); } catch (_) {}
          } else if (insideBg) {
            deselectShape();
            isBgImageSelected = true;
            renderBgImage();
            if (!bgImage.locked) {
              isDraggingBgImage = true;
              bgDragStart = { px, py, x: bgImage.x, y: bgImage.y };
              try { svg.setPointerCapture(e.pointerId); } catch (_) {}
            }
          } else {
            deselectShape();
          }
        } else {
          deselectShape();
        }
        return;
      }

      if (currentTool === 'arc') {
        if (arcState.stage === 2) {
          updateArcPreview(pt);
          commitArc();
          return;
        }
        if (arcState.stage === 1.5) {
          if (Math.hypot(pt.x - arcState.p0.x, pt.y - arcState.p0.y) > 4) {
            arcState.p1 = pt;
            arcState.stage = 2;
            const mid = { x: (arcState.p0.x + pt.x) * 0.5, y: (arcState.p0.y + pt.y) * 0.5 };
            updateArcPreview(mid);
          }
          return;
        }
        // Start stage 1: set chord start P0
        resetArcState();
        arcState.stage = 1;
        arcState.p0 = pt;
        arcState.p1 = pt;
        const guide = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        guide.setAttribute('d', `M ${pt.x} ${pt.y} L ${pt.x} ${pt.y}`);
        guide.setAttribute('fill', 'none');
        guide.setAttribute('stroke', 'var(--user-color)');
        guide.setAttribute('stroke-width', '1.2');
        guide.setAttribute('stroke-dasharray', '4 3');
        tempGroup.appendChild(guide);

        const prev = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        prev.setAttribute('class', 'map-shape');
        prev.setAttribute('d', `M ${pt.x} ${pt.y}`);
        applyPreviewStyleToEl(prev, currentFill);
        tempGroup.appendChild(prev);

        const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('r', '4');
        dot.setAttribute('fill', 'var(--user-color)');
        dot.setAttribute('stroke', 'var(--map-paper)');
        dot.setAttribute('stroke-width', '1.5');
        dot.style.display = 'none';
        tempGroup.appendChild(dot);

        arcState.guideEl = guide;
        arcState.previewEl = prev;
        arcState.dotEl = dot;
        svg.setPointerCapture(e.pointerId);
        return;
      }

      if (currentTool === 'polygon') {
        polyVertices.push({ x: pt.x, y: pt.y });
        if (polyVertices.length === 1) {
          const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
          poly.setAttribute('class', 'map-shape');
          applyPreviewStyleToEl(poly, currentFill);
          poly.setAttribute('points', `${pt.x},${pt.y}`);
          tempGroup.appendChild(poly);
          activeEl = poly;
        } else {
          const ptsStr = polyVertices.map(v => `${v.x},${v.y}`).join(' ');
          activeEl.setAttribute('points', ptsStr);
        }
        return;
      }

      // Line, Rect, Circle, Freehand
      isDrawing = true;
      startPt = pt;
      try { svg.setPointerCapture(e.pointerId); } catch (_) {}

      if (currentTool === 'line') {
        activeEl = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        activeEl.setAttribute('class', 'map-shape');
        activeEl.dataset.shapeKind = 'open';
        activeEl.dataset.fillKind = 'stroke';
        activeEl.dataset.inkColor = currentInkColor;
        activeEl.setAttribute('x1', pt.x);
        activeEl.setAttribute('y1', pt.y);
        activeEl.setAttribute('x2', pt.x);
        activeEl.setAttribute('y2', pt.y);
        activeEl.setAttribute('stroke', currentInkColor);
        activeEl.setAttribute('stroke-width', '2');
        tempGroup.appendChild(activeEl);
      } else if (currentTool === 'rect') {
        activeEl = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        activeEl.setAttribute('class', 'map-shape');
        activeEl.setAttribute('x', pt.x);
        activeEl.setAttribute('y', pt.y);
        activeEl.setAttribute('width', 0);
        activeEl.setAttribute('height', 0);
        applyPreviewStyleToEl(activeEl, currentFill);
        tempGroup.appendChild(activeEl);
      } else if (currentTool === 'circle') {
        activeEl = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        activeEl.setAttribute('class', 'map-shape');
        activeEl.setAttribute('cx', pt.x);
        activeEl.setAttribute('cy', pt.y);
        activeEl.setAttribute('r', 0);
        applyPreviewStyleToEl(activeEl, currentFill);
        tempGroup.appendChild(activeEl);
      } else if (currentTool === 'freehand') {
        if (paperFormat === 'sticky') {
          currentInkColor = String(getLocalOwnerColor() || '#9e2a15').trim().toLowerCase();
          syncInkColorUI();
        }
        freehandPoints = [pt];
        activeEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        activeEl.setAttribute('class', 'map-shape');
        activeEl.setAttribute('d', `M ${pt.x} ${pt.y}`);
        applyPreviewStyleToEl(activeEl, currentFill);
        tempGroup.appendChild(activeEl);
      }
    });

    svg.addEventListener('pointermove', (e) => {
      if (isPanningMapViewport && mapPanLastPt) {
        const rawPt = getPoint(e, false);
        const dx = rawPt.rawX - mapPanLastPt.rawX;
        const dy = rawPt.rawY - mapPanLastPt.rawY;
        if (Math.abs(dx) > 0.25 || Math.abs(dy) > 0.25) {
          mapPanLastPt = rawPt;
          mapPanMoved = true;
          shiftMapViewportContent(dx, dy);
          if (window.syncAnchoredStandeesForMap) window.syncAnchoredStandeesForMap(sheet, 1, null, { dx, dy });
        }
        return;
      }

      const pt = getPoint(e);

      if (isDraggingBgImage && bgImage && bgDragStart) {
        const rawPt = getPoint(e, false);
        bgImage.x = bgDragStart.x + (rawPt.rawX - bgDragStart.px);
        bgImage.y = bgDragStart.y + (rawPt.rawY - bgDragStart.py);
        renderBgImage();
        return;
      }

      if (isScalingBgImage && bgImage && bgDragStart) {
        const rawPt = getPoint(e, false);
        const dx = rawPt.rawX - bgDragStart.px;
        const dy = rawPt.rawY - bgDragStart.py;
        const nextW = Math.max(40, Math.min(4000, bgDragStart.w + (Math.abs(dx) >= Math.abs(dy) ? dx : dy * bgDragStart.aspect)));
        bgImage.w = nextW;
        bgImage.h = Math.max(40, nextW / bgDragStart.aspect);
        renderBgImage();
        return;
      }

      if (isMovingSelected && selectedShape) {
        const dx = pt.x - startPt.x;
        const dy = pt.y - startPt.y;
        if (dx !== 0 || dy !== 0) {
          startPt = pt;
          transformSingleShape(selectedShape, (x, y) => [x + dx, y + dy]);
        }
        return;
      }

      if ((currentTool === 'erase-area' || currentTool === 'fog-cover' || currentTool === 'fog-reveal') && isDrawing) {
        const mx = Math.min(startPt.x, pt.x);
        const my = Math.min(startPt.y, pt.y);
        const mw = Math.abs(pt.x - startPt.x);
        const mh = Math.abs(pt.y - startPt.y);
        marqueeRect.setAttribute('x', mx);
        marqueeRect.setAttribute('y', my);
        marqueeRect.setAttribute('width', mw);
        marqueeRect.setAttribute('height', mh);
        return;
      }

      if (currentTool === 'arc') {
        if (arcState.stage === 1 || arcState.stage === 1.5) {
          arcState.p1 = pt;
          if (arcState.guideEl) {
            arcState.guideEl.setAttribute('d', `M ${arcState.p0.x} ${arcState.p0.y} L ${pt.x} ${pt.y}`);
          }
          if (arcState.previewEl) {
            arcState.previewEl.setAttribute('d', `M ${arcState.p0.x} ${arcState.p0.y} L ${pt.x} ${pt.y}`);
          }
          return;
        }
        if (arcState.stage === 2) {
          updateArcPreview(pt);
          return;
        }
      }

      if (currentTool === 'polygon' && activeEl && polyVertices.length > 0) {
        const ptsStr = [...polyVertices, { x: pt.x, y: pt.y }].map(v => `${v.x},${v.y}`).join(' ');
        activeEl.setAttribute('points', ptsStr);
        return;
      }

      if (!isDrawing || !activeEl) return;

      if (currentTool === 'line') {
        activeEl.setAttribute('x2', pt.x);
        activeEl.setAttribute('y2', pt.y);
      } else if (currentTool === 'rect') {
        const rx = Math.min(startPt.x, pt.x);
        const ry = Math.min(startPt.y, pt.y);
        const rw = Math.abs(pt.x - startPt.x);
        const rh = Math.abs(pt.y - startPt.y);
        activeEl.setAttribute('x', rx);
        activeEl.setAttribute('y', ry);
        activeEl.setAttribute('width', rw);
        activeEl.setAttribute('height', rh);
      } else if (currentTool === 'circle') {
        const r = Math.hypot(pt.x - startPt.x, pt.y - startPt.y);
        activeEl.setAttribute('r', r);
      } else if (currentTool === 'freehand') {
        const prev = freehandPoints[freehandPoints.length - 1];
        if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 3) {
          freehandPoints.push(pt);
          const d = freehandPoints.map((p, idx) => (idx === 0 ? `M ${p.x} ${p.y}` : `L ${p.x} ${p.y}`)).join(' ');
          activeEl.setAttribute('d', currentFill === 'stroke' ? d : `${d} Z`);
        }
      }
    });

    svg.addEventListener('pointerup', (e) => {
      if (isPanningMapViewport) {
        isPanningMapViewport = false;
        mapPanLastPt = null;
        svg.style.cursor = '';
        try { svg.releasePointerCapture(e.pointerId); } catch (_) {}
        if (mapPanMoved) {
          commitMapHistory();
          scheduleAutoSave();
        }
        return;
      }

      if (isDraggingBgImage || isScalingBgImage) {
        isDraggingBgImage = false;
        isScalingBgImage = false;
        bgDragStart = null;
        try { svg.releasePointerCapture(e.pointerId); } catch (_) {}
        commitMapHistory();
        scheduleAutoSave();
        return;
      }

      if (isMovingSelected) {
        isMovingSelected = false;
        try { svg.releasePointerCapture(e.pointerId); } catch (_) {}
        commitMapHistory();
        scheduleAutoSave();
        return;
      }

      if (currentTool === 'arc' && arcState.stage === 1) {
        try { svg.releasePointerCapture(e.pointerId); } catch (_) {}
        const pt = getPoint(e);
        if (Math.hypot(pt.x - arcState.p0.x, pt.y - arcState.p0.y) > 4) {
          arcState.p1 = pt;
          arcState.stage = 2;
          const mid = { x: (arcState.p0.x + pt.x) * 0.5, y: (arcState.p0.y + pt.y) * 0.5 };
          updateArcPreview(mid);
        } else {
          // Click without drag -> let user click second endpoint P1
          arcState.stage = 1.5;
        }
        return;
      }

      if ((currentTool === 'erase-area' || currentTool === 'fog-cover' || currentTool === 'fog-reveal') && isDrawing) {
        isDrawing = false;
        marqueeRect.style.display = 'none';
        try { svg.releasePointerCapture(e.pointerId); } catch (_) {}

        const mx = parseFloat(marqueeRect.getAttribute('x'));
        const my = parseFloat(marqueeRect.getAttribute('y'));
        const mw = parseFloat(marqueeRect.getAttribute('width'));
        const mh = parseFloat(marqueeRect.getAttribute('height'));

        if (mw > 2 && mh > 2) {
          if (currentTool === 'erase-area') {
            Array.from(shapesGroup.children).forEach(shape => {
              try {
                const b = shape.getBBox();
                if (b.x < mx + mw && b.x + b.width > mx && b.y < my + mh && b.y + b.height > my) {
                  shape.remove();
                }
              } catch (_) {}
            });
          } else if (fogMaskGroup) {
            const fRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
            fRect.setAttribute('x', mx);
            fRect.setAttribute('y', my);
            fRect.setAttribute('width', mw);
            fRect.setAttribute('height', mh);
            fRect.setAttribute('fill', currentTool === 'fog-cover' ? 'white' : 'black');
            fogMaskGroup.appendChild(fRect);
            if (window.syncTableFogMirrorForMap) window.syncTableFogMirrorForMap(sheet);
            if (window.syncStandeeMapScales) window.syncStandeeMapScales();
          }
          commitMapHistory();
          scheduleAutoSave();
        }
        return;
      }

      if (currentTool === 'polygon') return;

      if (isDrawing && activeEl) {
        isDrawing = false;
        try { svg.releasePointerCapture(e.pointerId); } catch (_) {}

        if (currentTool === 'line') {
          const x1 = parseFloat(activeEl.getAttribute('x1')) || 0;
          const y1 = parseFloat(activeEl.getAttribute('y1')) || 0;
          const x2 = parseFloat(activeEl.getAttribute('x2')) || 0;
          const y2 = parseFloat(activeEl.getAttribute('y2')) || 0;
          if (Math.hypot(x2 - x1, y2 - y1) > 2) {
            shapesGroup.appendChild(activeEl);
          } else {
            activeEl.remove();
          }
        } else if (currentTool === 'rect') {
          const rx = parseFloat(activeEl.getAttribute('x')) || 0;
          const ry = parseFloat(activeEl.getAttribute('y')) || 0;
          const rw = parseFloat(activeEl.getAttribute('width')) || 0;
          const rh = parseFloat(activeEl.getAttribute('height')) || 0;
          activeEl.remove();
          if (rw > 2 && rh > 2) {
            commitBooleanArea([MapPolyBool.rectToRing(rx, ry, rw, rh)], currentFill);
          }
        } else if (currentTool === 'circle') {
          const cx = parseFloat(activeEl.getAttribute('cx')) || 0;
          const cy = parseFloat(activeEl.getAttribute('cy')) || 0;
          const r = parseFloat(activeEl.getAttribute('r')) || 0;
          activeEl.remove();
          if (r > 2) {
            commitBooleanArea([MapPolyBool.circleToRing(cx, cy, r, 48)], currentFill);
          }
        } else if (currentTool === 'freehand') {
          if (freehandPoints.length >= 3 && currentFill !== 'stroke') {
            const ring = freehandPoints.map(p => [p.x, p.y]);
            activeEl.remove();
            commitBooleanArea([ring], currentFill);
          } else if (freehandPoints.length >= 2 && currentFill === 'stroke') {
            const first = freehandPoints[0], last = freehandPoints[freehandPoints.length - 1];
            const closed = freehandPoints.length >= 4 && Math.hypot(last.x - first.x, last.y - first.y) <= Math.max(18, gridScale * 0.6);
            if (closed) {
              const ring = freehandPoints.map(p => [p.x, p.y]);
              activeEl.remove();
              commitBooleanArea([ring], 'stroke');
            } else {
              activeEl.dataset.shapeKind = 'open';
              activeEl.dataset.fillKind = 'stroke';
              activeEl.dataset.inkColor = currentInkColor;
              activeEl.setAttribute('fill', 'none');
              activeEl.setAttribute('stroke', currentInkColor);
              activeEl.setAttribute('stroke-width', '2');
              shapesGroup.appendChild(activeEl);
            }
          } else {
            activeEl.remove();
          }
          freehandPoints = [];
        }

        activeEl = null;
        commitMapHistory();
        scheduleAutoSave();
      }
    });

    // Double Click to Commit Polygon (works both on table and maximized)
    svg.addEventListener('dblclick', (e) => {
      if (currentTool === 'polygon' && activeEl && polyVertices.length >= 3) {
        const ring = polyVertices.map(v => [v.x, v.y]);
        activeEl.remove();
        polyVertices = [];
        activeEl = null;
        commitBooleanArea([ring], currentFill);
        scheduleAutoSave();
      }
    });
  }

  // Create or Hydrate Tabloid Map Sheet
  function spawnMapSheet(mapData = null, launchMaximized = true) {
    S.mapCount++;
    const fmt = normalizePaperFormat(mapData && mapData.paperFormat, 'tabloid');
    const stock = normalizePaperStock(mapData && mapData.paperStock, fmt);
    const fmtDef = PAPER_FORMATS[fmt] || PAPER_FORMATS.tabloid;
    const initPortrait = (mapData && typeof mapData.isPortrait === 'boolean') ? mapData.isPortrait : fmtDef.defaultPortrait;
    const initDims = getPaperFormatDimensions(fmt, initPortrait);
    const mapId = mapData && mapData.id ? mapData.id : `map-${Date.now()}-${S.mapCount}`;
    const mapTitle = (fmt === 'sticky')
      ? 'Sticky Note'
      : (mapData && mapData.title ? mapData.title : (fmt === 'tabloid' ? `Map #${S.mapCount} (Tabloid 17×11)` : `${fmtDef.label} #${S.mapCount}`));

    const newSheet = document.createElement('article');
    newSheet.className = `letter-paper-sheet tabloid-map-sheet paper-format-${fmt} paper-stock-${stock}${initPortrait ? ' is-portrait' : ''} is-selected`;
    newSheet.dataset.mapId = mapId;
    newSheet.dataset.paperFormat = fmt;
    newSheet.dataset.paperStock = stock;
    newSheet.setAttribute('aria-label', mapTitle);

    const vpSpawn = window.getViewportBottomSpawnRect
      ? window.getViewportBottomSpawnRect(initDims.w, initDims.h, S.mapCount - 1)
      : { left: (WORLD_SIZE - initDims.w) / 2 + ((S.mapCount - 1) * 30) % 150, top: (WORLD_SIZE - initDims.h) / 2 + ((S.mapCount - 1) * 30) % 150 };
    const spawnX = (mapData && typeof mapData.left === 'number') ? mapData.left : vpSpawn.left;
    const spawnY = (mapData && typeof mapData.top === 'number') ? mapData.top : vpSpawn.top;
    newSheet.style.left = `${spawnX}px`;
    newSheet.style.top = `${spawnY}px`;
    const nextMapZ = window.allocateSheetZIndex ? window.allocateSheetZIndex() : (S.topZIndex += 4);
    newSheet.style.zIndex = (mapData && typeof mapData.zIndex === 'number') ? mapData.zIndex : nextMapZ;

    newSheet.innerHTML = `
      <div class="paper-title-bar">
        <div class="bar-btn-group">
          <button type="button" class="bar-btn btn-close" aria-label="Put away sheet">✕</button>
          <button type="button" class="bar-btn btn-pin" title="Pin / Freeze location" aria-label="Pin sheet location">
            <svg width="10" height="10" viewBox="0 0 16 16" fill="currentColor">
              <path d="M4 1h8l-1 4 2 3v2H9v5l-1 1-1-1v-5H3V8l2-3-1-4z"/>
            </svg>
          </button>
        </div>
        
        <div class="bar-stripes" aria-hidden="true"></div>
        <div class="bar-title-plate">${escapeHtml(mapTitle)}</div>

        <div class="bar-btn-group">
          <button type="button" class="bar-btn btn-map-tools-toggle" title="Show / Hide Paper Tools" aria-label="Show or hide paper tools">☰</button>
          <button type="button" class="bar-btn btn-shade" title="Shade / Unshade" aria-label="Shade sheet">▲</button>
          <button type="button" class="bar-btn btn-min" title="Minimize" aria-label="Minimize sheet">—</button>
          <button type="button" class="bar-btn btn-max" title="${launchMaximized ? 'Restore to Table' : 'Maximize'}" aria-label="Maximize sheet">${launchMaximized ? '❐' : '□'}</button>
        </div>
      </div>

      <div class="paper-body">
        ${fmt === 'sticky' ? `
        <div class="sticky-mini-bar" role="toolbar" aria-label="Sticky note options">
          <div class="sticky-mini-group">
            <button type="button" class="sticky-mini-btn" data-sticky-mode="draw" title="Draw (your color)" aria-label="Draw mode">${TOOLBAR_ICONS.pen}</button>
            <button type="button" class="sticky-mini-btn is-active" data-sticky-mode="type" title="Type (your color)" aria-label="Type mode"><strong>T</strong></button>
            <button type="button" class="sticky-mini-btn" data-sticky-action="dup" title="Duplicate sticky (click or drag right for ×1–×8)" aria-label="Duplicate sticky note">${TOOLBAR_ICONS.duplicate}</button>
          </div>
          <div class="sticky-color-wrap">
            <button type="button" class="sticky-mini-btn sticky-color-btn" data-sticky-action="color" title="Sticky color" aria-label="Choose pastel sticky color"><span class="sticky-color-dot"></span></button>
            <div class="sticky-color-tray" role="menu" aria-label="Pastel sticky colors"></div>
          </div>
        </div>
        ` : ''}
        <div class="map-toolbar">
          <div class="map-toolbar-group">
            <button type="button" class="map-tool-btn map-history-btn" data-action="map-undo" data-tip="Undo (Cmd/Ctrl+Z)" title="Undo (Cmd/Ctrl+Z)" aria-label="Undo" disabled>${TOOLBAR_ICONS.undo}</button>
            <button type="button" class="map-tool-btn map-history-btn" data-action="map-redo" data-tip="Redo (Cmd/Ctrl+Shift+Z)" title="Redo (Cmd/Ctrl+Shift+Z)" aria-label="Redo" disabled>${TOOLBAR_ICONS.redo}</button>
            <button type="button" class="map-tool-btn" data-action="map-clear" data-tip="Clear Drawings" title="Clear Drawings" aria-label="Clear drawings">${TOOLBAR_ICONS.clear}</button>
          </div>
          <div class="map-toolbar-group">
            <button type="button" class="map-tool-btn" data-action="paper-stock" data-tip="Paper Stock: Cream (click to cycle)" title="Paper Stock: Cream (click to cycle)" aria-label="Cycle paper stock">${TOOLBAR_ICONS.stock(STOCK_SWATCH_HEX[stock] || '#f6efdc')}</button>
            <button type="button" class="map-tool-btn" data-action="orient" data-tip="Orientation: ${initPortrait ? 'Portrait' : 'Landscape'} (click to flip)" title="Orientation: ${initPortrait ? 'Portrait' : 'Landscape'}" aria-label="Toggle portrait or landscape">${initPortrait ? TOOLBAR_ICONS.orientPortrait : TOOLBAR_ICONS.orientLandscape}</button>
            <button type="button" class="map-tool-btn map-only-tool" data-action="grid-mode" data-tip="Grid: Blank (click to cycle)" title="Grid: Blank (click to cycle)" aria-label="Cycle grid mode">${TOOLBAR_ICONS.gridBlank}</button>
          </div>
          <div class="map-toolbar-group map-only-tool">
            <input type="range" class="map-tool-range" data-action="grid-scale" min="15" max="105" step="5" value="35" title="Grid Scale" aria-label="Grid scale">
            <span class="map-scale-val">35px</span>
            <button type="button" class="map-tool-btn" data-action="snap-toggle" data-tip="Snap to Grid: OFF" title="Snap to Grid: OFF" aria-label="Toggle snap to grid">${TOOLBAR_ICONS.snap}</button>
          </div>
          <div class="map-toolbar-group">
            <div class="map-color-picker-wrap">
              <button type="button" class="map-tool-btn" data-action="ink-color" data-tip="Ink Color" title="Ink Color" aria-label="Choose ink color">${TOOLBAR_ICONS.inkColor('#9e2a15')}</button>
              <div class="map-color-tray" role="menu" aria-label="Ink colors"></div>
            </div>
            <button type="button" class="map-tool-btn" data-tool="bucket" data-tip="Paint Bucket" title="Paint Bucket" aria-label="Paint bucket recolor tool">${TOOLBAR_ICONS.bucket('#9e2a15')}</button>
            <button type="button" class="map-tool-btn" data-tool="select" data-tip="Select / Move" title="Select / Move" aria-label="Select tool">${TOOLBAR_ICONS.select}</button>
            <button type="button" class="map-tool-btn map-only-tool" data-tool="pan" data-tip="Pan Canvas" title="Pan Canvas" aria-label="Pan canvas">${TOOLBAR_ICONS.pan}</button>
            <button type="button" class="map-tool-btn is-active" data-tool="freehand" data-tip="Freehand Pen" title="Freehand Pen" aria-label="Freehand pen">${TOOLBAR_ICONS.pen}</button>
            <button type="button" class="map-tool-btn map-only-tool" data-tool="line" data-tip="Line" title="Line" aria-label="Draw line">${TOOLBAR_ICONS.line}</button>
            <button type="button" class="map-tool-btn map-only-tool" data-tool="rect" data-tip="Rectangle" title="Rectangle" aria-label="Draw rectangle">${TOOLBAR_ICONS.rect}</button>
            <button type="button" class="map-tool-btn map-only-tool" data-tool="circle" data-tip="Circle" title="Circle" aria-label="Draw circle">${TOOLBAR_ICONS.circle}</button>
            <button type="button" class="map-tool-btn map-only-tool" data-tool="arc" data-tip="Arc (drag chord, bend, click)" title="Arc" aria-label="Draw arc">${TOOLBAR_ICONS.arc}</button>
            <button type="button" class="map-tool-btn map-only-tool" data-tool="polygon" data-tip="Polygon (dbl-click finish)" title="Polygon" aria-label="Draw polygon">${TOOLBAR_ICONS.poly}</button>
          </div>
          <div class="map-toolbar-group">
            <button type="button" class="map-tool-btn" data-tool="erase-shape" data-tip="Erase Shape" title="Erase Shape" aria-label="Erase shape">${TOOLBAR_ICONS.eraseShape}</button>
            <button type="button" class="map-tool-btn map-only-tool" data-tool="erase-area" data-tip="Erase Area" title="Erase Area" aria-label="Erase area">${TOOLBAR_ICONS.eraseArea}</button>
          </div>
          <div class="map-toolbar-group map-only-tool">
            <button type="button" class="map-tool-btn is-active" data-fill="stroke" data-tip="Fill: Outline" title="Fill: Outline" aria-label="Stroke outline">${TOOLBAR_ICONS.fillStroke}</button>
            <button type="button" class="map-tool-btn" data-fill="none" data-tip="Fill: Carve / None" title="Fill: Carve / None" aria-label="No fill">${TOOLBAR_ICONS.fillNone}</button>
            <button type="button" class="map-tool-btn" data-fill="solid" data-tip="Fill: Solid" title="Fill: Solid" aria-label="Solid fill">${TOOLBAR_ICONS.fillSolid}</button>
            <button type="button" class="map-tool-btn" data-fill="pattern" data-tip="Fill: Hatch" title="Fill: Hatch" aria-label="Hatch pattern fill">${TOOLBAR_ICONS.fillHatch}</button>
          </div>
          <div class="map-toolbar-group map-only-tool">
            <button type="button" class="map-tool-btn is-active" data-bool="add" data-tip="Boolean: Add / Union" title="Boolean: Add / Union" aria-label="Boolean union">${TOOLBAR_ICONS.boolAdd}</button>
            <button type="button" class="map-tool-btn" data-bool="sub" data-tip="Boolean: Subtract" title="Boolean: Subtract" aria-label="Boolean subtract">${TOOLBAR_ICONS.boolSub}</button>
            <button type="button" class="map-tool-btn" data-bool="int" data-tip="Boolean: Intersect" title="Boolean: Intersect" aria-label="Boolean intersect">${TOOLBAR_ICONS.boolInt}</button>
            <button type="button" class="map-tool-btn" data-bool="off" data-tip="Boolean: Off (Layer)" title="Boolean: Off" aria-label="Boolean off">${TOOLBAR_ICONS.boolOff}</button>
          </div>
          <div class="map-toolbar-group map-fog-controls map-only-tool">
            <button type="button" class="map-tool-btn" data-tool="fog-cover" data-tip="Fog: Cover Box" title="Fog: Cover Box" aria-label="Cover with fog">${TOOLBAR_ICONS.fogCover}</button>
            <button type="button" class="map-tool-btn" data-tool="fog-reveal" data-tip="Fog: Reveal Box" title="Fog: Reveal Box" aria-label="Reveal fog">${TOOLBAR_ICONS.fogReveal}</button>
            <button type="button" class="map-tool-btn" data-action="fog-all" data-tip="Fog: Cover All" title="Fog: Cover All" aria-label="Cover entire sheet with fog">${TOOLBAR_ICONS.fogAll}</button>
            <button type="button" class="map-tool-btn" data-action="fog-clear" data-tip="Fog: Clear All" title="Fog: Clear All" aria-label="Clear all fog">${TOOLBAR_ICONS.fogClear}</button>
          </div>
          <div class="map-toolbar-group">
            <button type="button" class="map-tool-btn" data-action="add-text-box" data-tip="Add Text Box" title="Add Text Box" aria-label="Add text box">${TOOLBAR_ICONS.addText}</button>
            <button type="button" class="map-tool-btn" data-action="add-bg-image" data-tip="Add Background Image" title="Add Background Image" aria-label="Add background image">${TOOLBAR_ICONS.addImage}</button>
            <input type="file" class="map-bg-file-input" accept="image/*" style="display:none;" />
            <button type="button" class="map-tool-btn" data-action="bg-image-lock" data-tip="Lock Background Image" title="Lock Background Image" aria-label="Lock or unlock image" style="display:none;">${TOOLBAR_ICONS.imgUnlocked}</button>
            <button type="button" class="map-tool-btn" data-action="add-avatar" data-tip="Add Standee" title="Add Standee" aria-label="Add standee">${TOOLBAR_ICONS.addStandee}</button>
            <button type="button" class="map-tool-btn" data-action="add-floor-icon" data-tip="Add Floor Icon" title="Add Floor Icon" aria-label="Add floor icon">${TOOLBAR_ICONS.addIcon}</button>
            <button type="button" class="map-tool-btn" data-action="add-linked-token" data-tip="Add Linked Token" title="Add Linked Token" aria-label="Add linked token">${TOOLBAR_ICONS.addToken}</button>
            <select class="sheet-assign-select" aria-label="Assign sheet to player" title="Assign sheet to player"></select>
            <button type="button" class="map-tool-btn" data-action="shape-del" data-tip="Delete Selected" title="Delete Selected" aria-label="Delete selected" style="display:none;">${TOOLBAR_ICONS.delSelected}</button>
            <button type="button" class="map-tool-btn" data-action="shape-scale-down" data-tip="Scale Down -10%" title="Scale Down -10%" aria-label="Scale down 10 percent" style="display:none;">${TOOLBAR_ICONS.scaleDown}</button>
            <button type="button" class="map-tool-btn" data-action="shape-scale-up" data-tip="Scale Up +10%" title="Scale Up +10%" aria-label="Scale up 10 percent" style="display:none;">${TOOLBAR_ICONS.scaleUp}</button>
          </div>
        </div>

        <div class="map-canvas-container">
          <div class="map-bg-image-layer"></div>
          <svg class="map-svg-surface" width="100%" height="100%">
            <defs>
              <pattern id="grid-sq-${mapId}" width="35" height="35" patternUnits="userSpaceOnUse">
                <path d="M 35 0 L 0 0 0 35" fill="none" stroke="var(--map-grid-blue)" stroke-width="1"/>
              </pattern>
              <pattern id="grid-hex-${mapId}" width="60" height="103.923" patternUnits="userSpaceOnUse">
                <path d="M 30 0 L 60 17.3205 L 60 51.9615 L 30 69.282 L 0 51.9615 L 0 17.3205 Z M 30 69.282 L 30 103.923" stroke="var(--map-grid-blue)" stroke-width="1" fill="none"/>
              </pattern>
              <pattern id="pat-hatch-${mapId}" width="8" height="8" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                <line x1="0" y1="0" x2="0" y2="8" stroke="var(--map-grid-blue)" stroke-width="1.5"/>
              </pattern>
            </defs>
            <rect class="map-grid-bg" width="100%" height="100%" fill="url(#grid-sq-${mapId})"/>
            <g class="map-shapes-group"></g>
            <g class="map-temp-group"></g>
            <rect class="map-marquee" style="display:none;" fill="rgba(158, 42, 21, 0.15)" stroke="var(--user-color)" stroke-dasharray="3 3"/>
          </svg>
          <div class="paper-text-boxes-layer"></div>
          ${fmt === 'sticky' ? `<textarea class="sticky-note-textarea" placeholder="Write a note..."></textarea>` : ''}
          <div class="map-floor-icons-layer"></div>
          <div class="map-lifted-standees-layer"></div>
          <svg class="map-fog-overlay" width="100%" height="100%">
            <defs>
              <mask id="fog-mask-${mapId}"></mask>
            </defs>
            <rect width="100%" height="100%" fill="#2b1742" mask="url(#fog-mask-${mapId})"/>
          </svg>
        </div>
      </div>
    `;

    const isNewSpawn = !mapData || !mapData.id;
    if (isNewSpawn) {
      document.querySelectorAll('.letter-paper-sheet').forEach(el => el.classList.remove('is-selected'));
    }
    tableWorld.appendChild(newSheet);
    wireSheet(newSheet);

    const assignSelect = newSheet.querySelector('.sheet-assign-select');
    if (assignSelect) {
      syncSheetAssignControl(newSheet);
      assignSelect.addEventListener('pointerdown', (e) => e.stopPropagation());
      assignSelect.addEventListener('click', (e) => e.stopPropagation());
      assignSelect.addEventListener('change', (e) => {
        e.stopPropagation();
        const val = assignSelect.value || '';
        const opt = assignSelect.options[assignSelect.selectedIndex];
        assignSheetToPlayer(newSheet, val, val ? (opt?.dataset?.ownerName || '') : '');
      });
    }
    wireMapSheet(newSheet, mapData);

    if (mapData && !isNewSpawn && newSheet._applyWindowMeta) {
      newSheet._applyWindowMeta(mapData);
    }

    if (launchMaximized) {
      window.liftItemToInspection(newSheet);
    }

    if (window.refreshMinimap) window.refreshMinimap();

    if (isNewSpawn) {
      if (!(mapData && mapData.silentFeed)) {
        const feed = document.getElementById('feed');
        if (feed) {
          const entry = document.createElement('div');
          entry.className = 'feed-entry';
          entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">Created ${escapeHtml(mapTitle)}.</span>`;
          feed.appendChild(entry);
        }
      }
      scheduleAutoSave();
    }

    return newSheet;
  }

  function spawnUnifiedPaperSheet(opts = {}, launchMaximized = false) {
    const fmt = normalizePaperFormat(opts && opts.paperFormat, 'letter');
    const def = PAPER_FORMATS[fmt] || PAPER_FORMATS.letter;
    return spawnMapSheet({
      paperFormat: fmt,
      paperStock: normalizePaperStock(opts && opts.paperStock, fmt),
      isPortrait: (opts && typeof opts.isPortrait === 'boolean') ? opts.isPortrait : def.defaultPortrait,
      gridMode: (opts && opts.gridMode) ? opts.gridMode : 'blank',
      toolsOpen: (opts && typeof opts.toolsOpen === 'boolean') ? opts.toolsOpen : false,
      ...opts
    }, launchMaximized);
  }
  window.spawnUnifiedPaperSheet = spawnUnifiedPaperSheet;

  const paperPopoverEl = document.getElementById('paper-popover');
  function closePaperPopover() {
    if (paperPopoverEl && paperPopoverEl.hidePopover) {
      try { paperPopoverEl.hidePopover(); } catch (_) {}
    }
  }
  const attachToolbarDragMultiple = (window.DarkElf && window.DarkElf.attachDragMultiple)
    ? window.DarkElf.attachDragMultiple
    : ((el, fn) => { if (el) el.addEventListener('click', () => fn(1)); });
  const spawnManyPapers = (paperFormat, count) => {
    const n = Math.max(1, Math.min(8, parseInt(count, 10) || 1));
    for (let i = 0; i < n; i++) {
      spawnUnifiedPaperSheet({ paperFormat }, false);
    }
    closePaperPopover();
  };

  if (btnCreateLetter) {
    attachToolbarDragMultiple(btnCreateLetter, (c) => spawnManyPapers('letter', c), { label: 'Letter' });
  }
  if (btnCreateTabloid) {
    attachToolbarDragMultiple(btnCreateTabloid, (c) => spawnManyPapers('tabloid', c), { label: 'Tabloid' });
  }
  if (btnCreateCard) {
    attachToolbarDragMultiple(btnCreateCard, (c) => spawnManyPapers('card', c), { label: 'Index Card' });
  }
  if (btnCreateSticky) {
    attachToolbarDragMultiple(btnCreateSticky, (c) => spawnManyPapers('sticky', c), { label: 'Sticky' });
  }
  if (btnCreateMap) {
    btnCreateMap.addEventListener('click', () => {
      spawnUnifiedPaperSheet({ paperFormat: 'tabloid' }, false);
    });
  }

  return { wireMapSheet, spawnMapSheet, spawnUnifiedPaperSheet };
};
