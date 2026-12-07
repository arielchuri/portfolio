// 2. Navigation, Inspection & Mini-Map Controller
(function initTabletopNavigation() {
  const tabletop = document.getElementById('tabletop');
  const tableWorld = document.getElementById('tabletop-world');
  const inspectionWorld = document.getElementById('inspection-world');
  const btnZoomReset = document.getElementById('btn-zoom-reset');
  const btnZoomIn = document.getElementById('btn-zoom-in');
  const btnZoomOut = document.getElementById('btn-zoom-out');
  const omnibarInput = document.getElementById('omnibar');
  window._omnibarHistory = window._omnibarHistory || [];
  window._omnibarHistoryIdx = -1;
  if (omnibarInput) {
    omnibarInput.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp') {
        if (window._omnibarHistory.length === 0) return;
        e.preventDefault();
        if (window._omnibarHistoryIdx === -1) {
          window._omnibarHistoryIdx = window._omnibarHistory.length - 1;
        } else if (window._omnibarHistoryIdx > 0) {
          window._omnibarHistoryIdx--;
        }
        omnibarInput.value = window._omnibarHistory[window._omnibarHistoryIdx];
      } else if (e.key === 'ArrowDown') {
        if (window._omnibarHistoryIdx === -1) return;
        e.preventDefault();
        if (window._omnibarHistoryIdx < window._omnibarHistory.length - 1) {
          window._omnibarHistoryIdx++;
          omnibarInput.value = window._omnibarHistory[window._omnibarHistoryIdx];
        } else {
          window._omnibarHistoryIdx = -1;
          omnibarInput.value = '';
        }
      }
    });
  }
  const miniCanvas = document.getElementById('minimap-canvas');
  const miniCtx = miniCanvas.getContext('2d');

  let tablePanX = 0;
  let tablePanY = 0;
  let tableScale = 1.0;
  let tableTilt = 0;
  let tableBearing = 0;

  let activeLiftedItem = null;
  let inspectPanX = 0;
  let inspectPanY = 0;
  let inspectScale = 1.0;

  let isSpaceHeld = false;
  let isMouseOverTabletop = false;
  let panMotionTimer = null;

  // Expose current tabletop transform
  window.getTabletopTransform = function() {
    return {
      scale: tableScale,
      panX: tablePanX,
      panY: tablePanY,
      tilt: tableTilt,
      bearing: tableBearing,
      activeLiftedItem: activeLiftedItem,
      inspectScale: inspectScale,
      inspectPanX: inspectPanX,
      inspectPanY: inspectPanY
    };
  };

  window.setTablePan = function(x, y) {
    tablePanX = x;
    tablePanY = y;
    updateTransform();
  };

  // Calculate the minimum zoom allowed (only until a bit of background is visible on all sides)
  function getMinTableScale() {
    const viewW = tabletop.clientWidth;
    const viewH = tabletop.clientHeight;
    return Math.min(
      (viewW - MIN_ZOOM_PADDING * 2) / WORLD_SIZE,
      (viewH - MIN_ZOOM_PADDING * 2) / WORLD_SIZE
    );
  }

  // Clamping for Tabletop
  function clampTablePan() {
    const viewW = tabletop.clientWidth;
    const viewH = tabletop.clientHeight;
    const scaledWorld = WORLD_SIZE * tableScale;

    if (scaledWorld <= viewW) {
      tablePanX = (viewW - scaledWorld) / 2;
    } else {
      const minPanX = viewW - scaledWorld - OVERSCROLL;
      const maxPanX = OVERSCROLL;
      tablePanX = Math.min(maxPanX, Math.max(minPanX, tablePanX));
    }

    if (scaledWorld <= viewH) {
      tablePanY = (viewH - scaledWorld) / 2;
    } else {
      const minPanY = viewH - scaledWorld - OVERSCROLL;
      const maxPanY = OVERSCROLL;
      tablePanY = Math.min(maxPanY, Math.max(minPanY, tablePanY));
    }
  }

  // Clamping for Lifted Inspection View
  function clampInspectPan() {
    if (!activeLiftedItem) return;
    const viewW = tabletop.clientWidth;
    const viewH = tabletop.clientHeight;
    const itemW = activeLiftedItem.offsetWidth;
    const itemH = activeLiftedItem.offsetHeight;
    const scaledW = itemW * inspectScale;
    const scaledH = itemH * inspectScale;

    const margin = 60;
    const minPanX = viewW - scaledW - margin;
    const maxPanX = margin;
    const minPanY = viewH - scaledH - margin;
    const maxPanY = margin;

    if (minPanX < maxPanX) {
      inspectPanX = Math.min(maxPanX, Math.max(minPanX, inspectPanX));
    } else {
      inspectPanX = (viewW - scaledW) / 2;
    }

    if (minPanY < maxPanY) {
      inspectPanY = Math.min(maxPanY, Math.max(minPanY, inspectPanY));
    } else {
      inspectPanY = (viewH - scaledH) / 2;
    }
  }

  function updatePersonCircleScale() {
    const BASE_SIZE = 54;
    const MIN_PX = 36;
    const MAX_PX = 72;
    const targetScreenSize = Math.min(MAX_PX, Math.max(MIN_PX, BASE_SIZE * tableScale));
    const factor = targetScreenSize / (BASE_SIZE * tableScale);
    const billboard = `rotateZ(${-tableBearing}deg) rotateX(${-tableTilt}deg)`;

    const circle = document.getElementById('user-avatar-circle');
    if (circle) {
      circle.style.transform = `${billboard} scale(${factor})`;
      // Anchored at top center so scaling expands downward away from the table, never contacting tabletop
      circle.style.transformOrigin = 'top center';
    }

    const peerCircles = document.querySelectorAll('.peer-avatar-circle');
    peerCircles.forEach(pc => {
      pc.style.transform = `${billboard} scale(${factor})`;
      pc.style.transformOrigin = pc.dataset.origin || 'bottom center';
    });

    const standeeEls = document.querySelectorAll('.table-standee');
    const tiltRatio = tableTilt / 55;
    const shadowSkew = (-tableTilt * 0.45).toFixed(2);
    standeeEls.forEach(st => {
      const isDragging = st.classList.contains('is-dragging');
      // 4x supersampled internal coords (lift 24px -> 96px, shadow 8px -> 32px) for razor-sharp SVGs
      const liftZ = isDragging ? 96 : 0;
      const liftX = isDragging ? -16 : 0;
      const liftY = isDragging ? -32 : 0;
      const cardScale = isDragging ? 1.0336 : 1;
      const card = st.querySelector('.standee-card');
      if (card) {
        card.style.transform = `translateZ(${liftZ + 4}px) ${billboard} translate(${liftX}px, ${liftY}px) scale(${cardScale.toFixed(4)})`;
      }
      const shadow = st.querySelector('.standee-shadow');
      if (shadow) {
        const shadowScaleY = (1 - tiltRatio * 0.12).toFixed(3);
        shadow.style.transform = `rotateZ(${-tableBearing}deg) translate(32px, 32px) skewX(${shadowSkew}deg) scaleY(${shadowScaleY})`;
      }
    });
  }
  window.updatePersonCircleScale = updatePersonCircleScale;

  function updateTransform() {
    if (activeLiftedItem) {
      clampInspectPan();
      activeLiftedItem.style.transform = `translate(${inspectPanX}px, ${inspectPanY}px) scale(${inspectScale})`;
      
      btnZoomReset.style.display = 'block';
      btnZoomReset.innerText = Math.abs(inspectScale - 1.0) > 0.02
        ? `${Math.round(inspectScale * 100)}% (Reset)`
        : 'Reset View';
    } else {
      clampTablePan();
      const isTilted3D = Math.abs(tableTilt) > 0.01 || Math.abs(tableBearing) > 0.01;
      tableWorld.style.transformStyle = isTilted3D ? 'preserve-3d' : 'flat';
      tableWorld.style.transform = isTilted3D
        ? `translate(${tablePanX}px, ${tablePanY}px) scale(${tableScale}) translate(1500px, 1500px) rotateX(${tableTilt}deg) rotateZ(${tableBearing}deg) translate(-1500px, -1500px)`
        : `translate(${tablePanX}px, ${tablePanY}px) scale(${tableScale})`;

      if (Math.abs(tableScale - 1.0) > 0.02 || isTilted3D) {
        btnZoomReset.style.display = 'block';
        btnZoomReset.innerText = Math.abs(tableScale - 1.0) > 0.02
          ? `${Math.round(tableScale * 100)}% (Reset)`
          : 'Reset View';
      } else {
        btnZoomReset.style.display = 'none';
      }
    }

    updatePersonCircleScale();
    renderMinimap();
    if (window.redrawTableDice) window.redrawTableDice();
  }

  function resetToPlayerSide() {
    if (activeLiftedItem && window.restoreItemToTable) {
      window.restoreItemToTable(activeLiftedItem, activeLiftedItem._preLiftPos);
    }
    tableScale = 1.0;
    tableTilt = 0;
    tableBearing = 0;
    const viewW = tabletop.clientWidth || 1000;
    const viewH = tabletop.clientHeight || 800;
    // Center view on the player's side of the table (x: 1500, y: 2450)
    tablePanX = (viewW / 2) - (WORLD_SIZE / 2);
    tablePanY = (viewH / 2) - 2450;
  }

  // Click outside a maximized item to unmaximize it
  let inspectBackdropDown = null;
  tabletop.addEventListener('pointerdown', (e) => {
    if (!activeLiftedItem || e.button !== 0) {
      inspectBackdropDown = null;
      return;
    }
    const onBackdrop = e.target === inspectionWorld || e.target === tabletop;
    if (onBackdrop && !activeLiftedItem.contains(e.target)) {
      inspectBackdropDown = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
    } else {
      inspectBackdropDown = null;
    }
  });

  window.addEventListener('pointerup', (e) => {
    if (!inspectBackdropDown || e.pointerId !== inspectBackdropDown.pointerId) return;
    const down = inspectBackdropDown;
    inspectBackdropDown = null;
    if (!activeLiftedItem) return;
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    if (document.querySelector('dialog[open]')) return;
    const iconBackdrop = document.getElementById('icon-chooser-backdrop');
    if (iconBackdrop && !iconBackdrop.hidden) return;
    const entityPop = document.getElementById('entity-action-popup');
    if (entityPop && !entityPop.hidden) return;
    const onBackdrop = e.target === inspectionWorld || e.target === tabletop;
    if (onBackdrop && window.restoreItemToTable) {
      window.restoreItemToTable(activeLiftedItem, activeLiftedItem._preLiftPos);
    }
  });

  // Zoom Reset Button Click
  btnZoomReset.addEventListener('click', () => {
    if (activeLiftedItem && window.restoreItemToTable) {
      window.restoreItemToTable(activeLiftedItem, activeLiftedItem._preLiftPos);
    }
    resetToPlayerSide();
    updateTransform();
  });

  // Google Maps-style +/- Zoom Buttons
  function zoomByFactor(zoomFactor) {
    const cx = (tabletop.clientWidth || 1000) / 2;
    const cy = (tabletop.clientHeight || 800) / 2;
    if (activeLiftedItem) {
      const newScale = Math.min(Math.max(inspectScale * zoomFactor, 0.4), 3.0);
      if (newScale !== inspectScale) {
        inspectPanX = cx - (cx - inspectPanX) * (newScale / inspectScale);
        inspectPanY = cy - (cy - inspectPanY) * (newScale / inspectScale);
        inspectScale = newScale;
        updateTransform();
      }
    } else {
      const minScale = getMinTableScale();
      const newScale = Math.min(Math.max(tableScale * zoomFactor, minScale), 3.0);
      if (newScale !== tableScale) {
        tablePanX = cx - (cx - tablePanX) * (newScale / tableScale);
        tablePanY = cy - (cy - tablePanY) * (newScale / tableScale);
        tableScale = newScale;
        updateTransform();
      }
    }
  }
  if (btnZoomIn) btnZoomIn.addEventListener('click', () => zoomByFactor(1.2));
  if (btnZoomOut) btnZoomOut.addEventListener('click', () => zoomByFactor(1 / 1.2));

  // Wheel & Trackpad Camera Controls:
  // - Scroll (or pinch / Ctrl+scroll): Zoom in/out toward cursor
  // - Option/Alt + two-finger scroll: 3D Tilt & Bearing Orbit
  tabletop.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = tabletop.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    if (e.altKey && !activeLiftedItem) {
      tableBearing = Math.max(-15, Math.min(15, tableBearing - e.deltaX * 0.12));
      tableTilt = Math.max(0, Math.min(55, tableTilt + e.deltaY * 0.12));
      updateTransform();
      return;
    }

    const sensitivity = (e.ctrlKey || e.metaKey) ? 0.008 : 0.0022;
    const zoomFactor = Math.min(1.25, Math.max(0.8, Math.exp(-e.deltaY * sensitivity)));
    if (activeLiftedItem) {
      const newScale = Math.min(Math.max(inspectScale * zoomFactor, 0.4), 3.0);
      if (newScale !== inspectScale) {
        inspectPanX = mouseX - (mouseX - inspectPanX) * (newScale / inspectScale);
        inspectPanY = mouseY - (mouseY - inspectPanY) * (newScale / inspectScale);
        inspectScale = newScale;
        updateTransform();
      }
    } else {
      const minScale = getMinTableScale();
      const newScale = Math.min(Math.max(tableScale * zoomFactor, minScale), 3.0);
      if (newScale !== tableScale) {
        tablePanX = mouseX - (mouseX - tablePanX) * (newScale / tableScale);
        tablePanY = mouseY - (mouseY - tablePanY) * (newScale / tableScale);
        tableScale = newScale;
        updateTransform();
      }
    }
  }, { passive: false });

  // Pan Mode Cursors via Spacebar & Arrow Key Panning
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable;
    if (!isTyping && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
      const step = e.shiftKey ? 160 : 60;
      const dx = e.code === 'ArrowLeft' ? step : e.code === 'ArrowRight' ? -step : 0;
      const dy = e.code === 'ArrowUp' ? step : e.code === 'ArrowDown' ? -step : 0;
      if (activeLiftedItem) {
        inspectPanX += dx;
        inspectPanY += dy;
      } else {
        tablePanX += dx;
        tablePanY += dy;
      }
      updateTransform();
      return;
    }

    if (e.code === 'Space' && !isTyping) {
      e.preventDefault();
      if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
        try { document.activeElement.blur(); } catch (_) {}
      }
      if (!isSpaceHeld) {
        isSpaceHeld = true;
        spacePanLastPos = null;
        if (isMouseOverTabletop) {
          document.body.classList.add('is-pan-mode');
        }
      }
    }
  });

  let spacePanLastPos = null;
  let isSpaceClickPanning = false;
  window._suppressTableClickUntil = 0;

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      isSpaceHeld = false;
      isSpaceClickPanning = false;
      spacePanLastPos = null;
      document.body.classList.remove('is-pan-mode');
      document.body.classList.remove('is-panning-active');
    }
  });

  window.addEventListener('blur', () => {
    isSpaceHeld = false;
    isSpaceClickPanning = false;
    spacePanLastPos = null;
    isMiddlePanning = false;
    isMiddleOrbiting = false;
    document.body.classList.remove('is-pan-mode');
    document.body.classList.remove('is-panning-active');
  });

  tabletop.addEventListener('mouseenter', () => {
    isMouseOverTabletop = true;
    if (isSpaceHeld) document.body.classList.add('is-pan-mode');
  });

  tabletop.addEventListener('mouseleave', () => {
    isMouseOverTabletop = false;
    spacePanLastPos = null;
    document.body.classList.remove('is-pan-mode');
    if (!isMiddlePanning && !isSpaceClickPanning) {
      document.body.classList.remove('is-panning-active');
    }
  });

  // Mouse Pan while holding Space (works on hover-move AND click-drag; disabled when an item is maximized)
  tabletop.addEventListener('pointermove', (e) => {
    if (isSpaceHeld && !window._isDraggingSheet && !activeLiftedItem) {
      let dx = typeof e.movementX === 'number' ? e.movementX : 0;
      let dy = typeof e.movementY === 'number' ? e.movementY : 0;
      if (dx === 0 && dy === 0 && spacePanLastPos) {
        dx = e.clientX - spacePanLastPos.x;
        dy = e.clientY - spacePanLastPos.y;
      }
      spacePanLastPos = { x: e.clientX, y: e.clientY };
      if (dx !== 0 || dy !== 0) {
        document.body.classList.add('is-panning-active');
        clearTimeout(panMotionTimer);
        panMotionTimer = setTimeout(() => {
          if (!isSpaceClickPanning && !isMiddlePanning) {
            document.body.classList.remove('is-panning-active');
          }
        }, 120);
        const tiltCos = Math.max(0.35, Math.cos((tableTilt * Math.PI) / 180));
        tablePanX += dx;
        tablePanY += dy / tiltCos;
        updateTransform();
      }
    } else {
      spacePanLastPos = { x: e.clientX, y: e.clientY };
    }
  });

  // Primary Click-Drag on empty tabletop: Marquee Multi-Select (+ click outside maximized item to restore)
  let inspectOutsideDown = null;
  let marqueeState = null;
  let marqueeBoxEl = document.getElementById('tabletop-marquee-box');
  if (!marqueeBoxEl) {
    marqueeBoxEl = document.createElement('div');
    marqueeBoxEl.id = 'tabletop-marquee-box';
    marqueeBoxEl.hidden = true;
    tabletop.appendChild(marqueeBoxEl);
  }

  tabletop.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.altKey || isSpaceHeld || window._isDraggingSheet) return;
    const onInitBody = !!(e.target.closest('.initiative-board-sheet .paper-body') && !e.target.closest('button, input, textarea, select, a, .table-standee, .table-token'));
    const onBackground = e.target === tabletop || e.target.id === 'tabletop-world' || e.target.id === 'inspection-world' || onInitBody;
    if (!onBackground) return;
    if (activeLiftedItem) {
      inspectOutsideDown = { pointerId: e.pointerId, x: e.clientX, y: e.clientY };
      return;
    }
    marqueeState = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      curX: e.clientX,
      curY: e.clientY,
      active: false,
      additive: !!e.shiftKey,
      baseStandeeIds: new Set(window.getSelectedStandeeIds ? window.getSelectedStandeeIds() : []),
      baseTokenIds: new Set(window.getSelectedTokenIds ? window.getSelectedTokenIds() : [])
    };
  });

  window.addEventListener('pointermove', (e) => {
    if (!marqueeState || e.pointerId !== marqueeState.pointerId) return;
    marqueeState.curX = e.clientX;
    marqueeState.curY = e.clientY;
    const dist = Math.hypot(e.clientX - marqueeState.startX, e.clientY - marqueeState.startY);
    if (!marqueeState.active && dist < 5) return;
    if (!marqueeState.active) {
      marqueeState.active = true;
      if (window.closeEntityActionPopup) window.closeEntityActionPopup();
    }
    const tRect = tabletop.getBoundingClientRect();
    const x1 = Math.min(marqueeState.startX, marqueeState.curX);
    const y1 = Math.min(marqueeState.startY, marqueeState.curY);
    const x2 = Math.max(marqueeState.startX, marqueeState.curX);
    const y2 = Math.max(marqueeState.startY, marqueeState.curY);
    marqueeBoxEl.hidden = false;
    marqueeBoxEl.style.left = `${Math.round(x1 - tRect.left)}px`;
    marqueeBoxEl.style.top = `${Math.round(y1 - tRect.top)}px`;
    marqueeBoxEl.style.width = `${Math.round(x2 - x1)}px`;
    marqueeBoxEl.style.height = `${Math.round(y2 - y1)}px`;

    const nextStandees = marqueeState.additive ? new Set(marqueeState.baseStandeeIds) : new Set();
    document.querySelectorAll('.table-standee').forEach(stEl => {
      if (stEl.style.display === 'none') return;
      const id = stEl.dataset.standeeId;
      if (!id) return;
      const r = (stEl.querySelector('.standee-card') || stEl).getBoundingClientRect();
      if (r.right >= x1 && r.left <= x2 && r.bottom >= y1 && r.top <= y2) {
        nextStandees.add(id);
      }
    });
    if (window.setSelectedStandeeIds) window.setSelectedStandeeIds(nextStandees);

    const nextTokens = marqueeState.additive ? new Set(marqueeState.baseTokenIds) : new Set();
    document.querySelectorAll('.table-token').forEach(tkEl => {
      if (tkEl.style.display === 'none') return;
      const id = tkEl.dataset.tokenId;
      if (!id) return;
      const r = (tkEl.querySelector('.table-token-disc') || tkEl).getBoundingClientRect();
      if (r.right >= x1 && r.left <= x2 && r.bottom >= y1 && r.top <= y2) {
        nextTokens.add(id);
      }
    });
    if (window.setSelectedTokenIds) window.setSelectedTokenIds(nextTokens);
  });

  const endTablePan = (e) => {
    if (inspectOutsideDown && (!e || e.pointerId === inspectOutsideDown.pointerId)) {
      const down = inspectOutsideDown;
      inspectOutsideDown = null;
      if (e && e.type === 'pointerup' && activeLiftedItem) {
        const moveDist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
        if (moveDist < 6) {
          window.restoreItemToTable(activeLiftedItem, activeLiftedItem._preLiftPos);
        }
      }
    }
    if (marqueeState && (!e || e.pointerId === marqueeState.pointerId)) {
      marqueeState = null;
      if (marqueeBoxEl) marqueeBoxEl.hidden = true;
    }
    if (isMiddlePanning) {
      isMiddlePanning = false;
      window._suppressTableClickUntil = performance.now() + 350;
      document.body.classList.remove('is-panning-active');
    }
    if (isSpaceClickPanning) {
      isSpaceClickPanning = false;
      window._suppressTableClickUntil = performance.now() + 350;
      document.body.classList.remove('is-panning-active');
    }
    if (isMiddleOrbiting) {
      isMiddleOrbiting = false;
      window._suppressTableClickUntil = performance.now() + 400;
    }
  };
  window.addEventListener('pointerup', endTablePan);
  window.addEventListener('pointercancel', endTablePan);

  // Suppress accidental paper maximize clicks after Alt+orbit, Space+pan, or standee/token drag (never swallow UI buttons/popups)
  tabletop.addEventListener('click', (e) => {
    if (e.altKey || isSpaceHeld || performance.now() < (window._suppressTableClickUntil || 0)) {
      if (!e.altKey && !isSpaceHeld && e.target.closest('#entity-action-popup, .map-toolbar, .sticky-mini-bar, .paper-title-bar button, button, input, select, textarea')) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
    }
  }, { capture: true });

  // Middle Click-Drag: Pan Camera | Space+Drag: Pan Camera | Option/Alt + Drag: 3D Tilt & Bearing Orbit
  let isMiddlePanning = false;
  let middlePanLastX = 0;
  let middlePanLastY = 0;
  let isMiddleOrbiting = false;
  let middleStartX = 0;
  let middleStartY = 0;
  let middleStartTilt = 0;
  let middleStartBearing = 0;

  tabletop.addEventListener('pointerdown', (e) => {
    if (activeLiftedItem) return;
    if (e.button === 1) {
      e.preventDefault();
      e.stopPropagation();
      isMiddlePanning = true;
      middlePanLastX = e.clientX;
      middlePanLastY = e.clientY;
      window._suppressTableClickUntil = performance.now() + 350;
      document.body.classList.add('is-panning-active');
      return;
    }
    if (e.button === 0 && isSpaceHeld) {
      e.preventDefault();
      e.stopPropagation();
      isSpaceClickPanning = true;
      spacePanLastPos = { x: e.clientX, y: e.clientY };
      window._suppressTableClickUntil = performance.now() + 350;
      document.body.classList.add('is-panning-active');
      return;
    }
    const isAltDrag = e.button === 0 && e.altKey && !e.target.closest('input, textarea, select, button');
    if (!isAltDrag) return;
    e.preventDefault();
    e.stopPropagation();
    isMiddleOrbiting = true;
    window._suppressTableClickUntil = performance.now() + 450;
    middleStartX = e.clientX;
    middleStartY = e.clientY;
    middleStartTilt = tableTilt;
    middleStartBearing = tableBearing;
  }, { capture: true });

  window.addEventListener('pointermove', (e) => {
    if (isMiddlePanning) {
      if (activeLiftedItem) return;
      const dx = e.clientX - middlePanLastX;
      const dy = e.clientY - middlePanLastY;
      middlePanLastX = e.clientX;
      middlePanLastY = e.clientY;
      const tiltCos = Math.max(0.35, Math.cos((tableTilt * Math.PI) / 180));
      tablePanX += dx;
      tablePanY += dy / tiltCos;
      updateTransform();
      return;
    }
    if (!isMiddleOrbiting) return;
    window._suppressTableClickUntil = performance.now() + 450;
    const dx = e.clientX - middleStartX;
    const dy = e.clientY - middleStartY;
    tableBearing = Math.max(-15, Math.min(15, middleStartBearing + dx * 0.35));
    tableTilt = Math.max(0, Math.min(55, middleStartTilt - dy * 0.25));
    updateTransform();
  });

  // Edge Auto-Pan: smoothly scroll tabletop when dragging any sheet, standee, or token near/past the viewport edge
  let edgePanRaf = null;
  let edgePanPointer = null;
  let inSyntheticEdgeMove = false;

  function runEdgeAutoPanFrame() {
    edgePanRaf = null;
    if (!window._isDraggingSheet || activeLiftedItem || !edgePanPointer) return;
    const rect = tabletop.getBoundingClientRect();
    const edgeZone = 56;
    const maxSpeed = 14;
    const px = edgePanPointer.clientX;
    const py = edgePanPointer.clientY;

    let vx = 0;
    let vy = 0;
    if (px < rect.left + edgeZone) {
      const depth = Math.min(1, Math.max(0, (rect.left + edgeZone - px) / edgeZone));
      vx = maxSpeed * (0.25 + 0.75 * depth);
    } else if (px > rect.right - edgeZone) {
      const depth = Math.min(1, Math.max(0, (px - (rect.right - edgeZone)) / edgeZone));
      vx = -maxSpeed * (0.25 + 0.75 * depth);
    }
    if (py < rect.top + edgeZone) {
      const depth = Math.min(1, Math.max(0, (rect.top + edgeZone - py) / edgeZone));
      vy = maxSpeed * (0.25 + 0.75 * depth);
    } else if (py > rect.bottom - edgeZone) {
      const depth = Math.min(1, Math.max(0, (py - (rect.bottom - edgeZone)) / edgeZone));
      vy = -maxSpeed * (0.25 + 0.75 * depth);
    }

    if (vx !== 0 || vy !== 0) {
      const prevX = tablePanX;
      const prevY = tablePanY;
      const tiltCos = Math.max(0.35, Math.cos((tableTilt * Math.PI) / 180));
      tablePanX += vx;
      tablePanY += vy / tiltCos;
      updateTransform();
      if (tablePanX !== prevX || tablePanY !== prevY) {
        const target = (edgePanPointer.target && edgePanPointer.target.isConnected) ? edgePanPointer.target : window;
        inSyntheticEdgeMove = true;
        try {
          target.dispatchEvent(new PointerEvent('pointermove', {
            bubbles: true,
            cancelable: true,
            clientX: px,
            clientY: py,
            pointerId: edgePanPointer.pointerId,
            buttons: 1
          }));
        } catch (_) {}
        inSyntheticEdgeMove = false;
      }
    }
    edgePanRaf = requestAnimationFrame(runEdgeAutoPanFrame);
  }

  window.addEventListener('pointermove', (e) => {
    if (inSyntheticEdgeMove) return;
    if (!window._isDraggingSheet || activeLiftedItem) {
      edgePanPointer = null;
      if (edgePanRaf) { cancelAnimationFrame(edgePanRaf); edgePanRaf = null; }
      return;
    }
    edgePanPointer = { clientX: e.clientX, clientY: e.clientY, pointerId: e.pointerId, target: e.target };
    if (!edgePanRaf) edgePanRaf = requestAnimationFrame(runEdgeAutoPanFrame);
  }, { capture: true });

  const stopEdgeAutoPan = (force = false) => {
    if (!force && window._isDraggingSheet) return;
    edgePanPointer = null;
    if (edgePanRaf) { cancelAnimationFrame(edgePanRaf); edgePanRaf = null; }
  };
  window.addEventListener('pointerup', () => requestAnimationFrame(() => stopEdgeAutoPan(false)), { capture: true });
  window.addEventListener('pointercancel', () => stopEdgeAutoPan(true), { capture: true });
  window.addEventListener('blur', () => stopEdgeAutoPan(true));

  // Escape key unmaximizes any currently maximized/lifted sheet (when no higher overlay is open)
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !activeLiftedItem) return;
    if (document.querySelector('dialog[open]')) return;
    const iconBackdrop = document.getElementById('icon-chooser-backdrop');
    if (iconBackdrop && !iconBackdrop.hidden) return;
    const entityPop = document.getElementById('entity-action-popup');
    if (entityPop && !entityPop.hidden) return;
    if (document.body.classList.contains('is-death-stamp-mode')) return;
    e.preventDefault();
    window.restoreItemToTable(activeLiftedItem, activeLiftedItem._preLiftPos);
  });

  // Secondary Click (Context Menu) on Tabletop
  const ctxMenu = document.getElementById('tabletop-context-menu');
  const ctxToggleUi = document.getElementById('ctx-toggle-ui');
  if (ctxMenu) {
    let ctxTargetSheet = null;
    let ctxTargetFolderId = null;

    document.addEventListener('contextmenu', (e) => {
      const sheet = e.target.closest('.letter-paper-sheet');
      const folderTab = e.target.closest('.folder-tab');
      const onTabletop = tabletop.contains(e.target);
      if (!sheet && !folderTab && !onTabletop) return;

      e.preventDefault();
      ctxTargetSheet = sheet || null;
      ctxTargetFolderId = folderTab ? folderTab.dataset.folderId : null;

      // Clear dynamic context items
      ctxMenu.querySelectorAll('[data-ctx-dynamic="true"]').forEach(el => el.remove());
      const defaultBtns = ctxMenu.querySelectorAll('button:not([data-ctx-dynamic="true"])');

      if (sheet && sheet.id !== 'person-sheet') {
        defaultBtns.forEach(b => { b.style.display = 'none'; });
        const addDyn = (label, action) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.dataset.ctxAction = action;
          b.dataset.ctxDynamic = 'true';
          b.textContent = label;
          ctxMenu.appendChild(b);
        };
        addDyn('Maximize', 'sheet-max');
        addDyn(sheet.classList.contains('is-pinned') ? 'Unpin' : 'Pin', 'sheet-pin');
        addDyn('Close (to All)', 'sheet-close');
        addDyn('Move to Bin', 'sheet-bin');
      } else if (folderTab) {
        defaultBtns.forEach(b => { b.style.display = 'none'; });
        const addDyn = (label, action) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.dataset.ctxAction = action;
          b.dataset.ctxDynamic = 'true';
          b.textContent = label;
          ctxMenu.appendChild(b);
        };
        addDyn('Open Folder', 'folder-open');
        addDyn('Rename Folder', 'folder-rename');
        addDyn('Close Drawer', 'folder-close');
      } else {
        defaultBtns.forEach(b => { b.style.display = ''; });
        if (ctxToggleUi) {
          ctxToggleUi.innerText = document.body.classList.contains('ui-hidden') ? 'Show UI' : 'Hide UI';
        }
      }

      const rect = tabletop.getBoundingClientRect();
      ctxMenu.style.display = 'block';
      const mw = ctxMenu.offsetWidth || 160;
      const mh = ctxMenu.offsetHeight || 120;
      const left = Math.max(4, Math.min(e.clientX - rect.left, rect.width - mw - 4));
      const top = Math.max(4, Math.min(e.clientY - rect.top, rect.height - mh - 4));
      ctxMenu.style.left = `${left}px`;
      ctxMenu.style.top = `${top}px`;
    });

    ctxMenu.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-ctx-action]');
      if (!btn) return;
      const action = btn.dataset.ctxAction;
      ctxMenu.style.display = 'none';
      if (action === 'roll-d20') {
        if (window.tryParseAndRollDice) window.tryParseAndRollDice('1d20');
      } else if (action === 'reset-view' || action === 'home-view') {
        if (activeLiftedItem && window.restoreItemToTable) {
          window.restoreItemToTable(activeLiftedItem, activeLiftedItem._preLiftPos);
        }
        resetToPlayerSide();
        updateTransform();
      } else if (action === 'toggle-ui') {
        document.body.classList.toggle('ui-hidden');
      } else if (action === 'sheet-max' && ctxTargetSheet) {
        if (window.liftItemToInspection) window.liftItemToInspection(ctxTargetSheet);
      } else if (action === 'sheet-pin' && ctxTargetSheet) {
        const pinBtn = ctxTargetSheet.querySelector('.btn-pin');
        if (pinBtn) pinBtn.click();
      } else if (action === 'sheet-close' && ctxTargetSheet) {
        ctxTargetSheet.dataset.onTable = 'false';
        if (!ctxTargetSheet.dataset.folderId) ctxTargetSheet.dataset.folderId = 'folder-all';
        if (ctxTargetSheet.classList.contains('tabloid-map-sheet')) {
          ctxTargetSheet.dataset.sharedWithAll = 'false';
          ctxTargetSheet.dataset.shownToAll = 'false';
          if (window.updateBroadcastButton) window.updateBroadcastButton(ctxTargetSheet);
        }
        if (window.syncSheetVisibility) window.syncSheetVisibility(ctxTargetSheet);
        if (window.renderFolderTabs) window.renderFolderTabs();
        if (window.refreshMinimap) window.refreshMinimap();
        if (window.scheduleAutoSave) window.scheduleAutoSave();
      } else if (action === 'sheet-bin' && ctxTargetSheet) {
        if (window.trashOrDeleteSheet) {
          window.trashOrDeleteSheet(ctxTargetSheet);
        } else if (window.moveSheetToFolder) {
          window.moveSheetToFolder(ctxTargetSheet, 'folder-bin');
        }
      } else if (action === 'folder-open' && ctxTargetFolderId) {
        if (window.openFolderDrawer) window.openFolderDrawer(ctxTargetFolderId);
      } else if (action === 'folder-rename' && ctxTargetFolderId) {
        const tab = document.querySelector(`.folder-tab[data-folder-id="${ctxTargetFolderId}"]`);
        if (tab) tab.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      } else if (action === 'folder-close') {
        if (window.closeFolderDrawer) window.closeFolderDrawer();
      }
    });

    window.addEventListener('pointerdown', (e) => {
      if (!ctxMenu.contains(e.target)) {
        ctxMenu.style.display = 'none';
      }
    });
  }

  // Mini-Map Rendering: Shows overlapping item wireframes in true stacking order
  function renderMinimap() {
    const mw = miniCanvas.width;
    const mh = miniCanvas.height;
    miniCtx.clearRect(0, 0, mw, mh);

    const viewW = tabletop.clientWidth;
    const viewH = tabletop.clientHeight;

    if (activeLiftedItem) {
      miniCtx.fillStyle = '#f5be54';
      miniCtx.fillRect(0, 0, mw, mh);

      const itemW = activeLiftedItem.offsetWidth;
      const itemH = activeLiftedItem.offsetHeight;

      const margin = 10;
      const fitScale = Math.min((mw - margin * 2) / itemW, (mh - margin * 2) / itemH);
      const drawW = itemW * fitScale;
      const drawH = itemH * fitScale;
      const drawX = (mw - drawW) / 2;
      const drawY = (mh - drawH) / 2;

      miniCtx.strokeStyle = USER_COLOR;
      miniCtx.lineWidth = 1.5;
      miniCtx.strokeRect(drawX, drawY, drawW, drawH);

      const vpW = (viewW / inspectScale) * fitScale;
      const vpH = (viewH / inspectScale) * fitScale;
      const vpX = drawX - (inspectPanX / inspectScale) * fitScale;
      const vpY = drawY - (inspectPanY / inspectScale) * fitScale;

      miniCtx.fillStyle = 'rgba(56, 20, 92, 0.45)';
      miniCtx.fillRect(0, 0, mw, Math.max(0, vpY));
      miniCtx.fillRect(0, Math.max(0, vpY + vpH), mw, Math.max(0, mh - (vpY + vpH)));
      miniCtx.fillRect(0, Math.max(0, vpY), Math.max(0, vpX), Math.min(vpH, mh));
      miniCtx.fillRect(Math.max(0, vpX + vpW), Math.max(0, vpY), Math.max(0, mw - (vpX + vpW)), Math.min(vpH, mh));

      miniCtx.strokeStyle = '#38145c';
      miniCtx.lineWidth = 1.5;
      miniCtx.strokeRect(vpX, vpY, vpW, vpH);

    } else {
      miniCtx.fillStyle = '#e8a735';
      miniCtx.fillRect(0, 0, mw, mh);

      miniCtx.strokeStyle = '#38145c';
      miniCtx.lineWidth = 1;
      miniCtx.strokeRect(0, 0, mw, mh);

      // Iterate in true DOM stacking order so overlapping elements render accurately
      const sheets = tableWorld.querySelectorAll('.letter-paper-sheet');
      const localId = sessionStorage.getItem('dankelf_peer_id') || '';
      sheets.forEach(sheetEl => {
        if (sheetEl.classList.contains('in-folder')) return;
        const ownerId = sheetEl.dataset.ownerId || '';
        const isShared = sheetEl.dataset.sharedWithAll === 'true';
        if (sheetEl.id !== 'person-sheet' && ownerId && localId && ownerId !== localId && !isShared) return;
        if (sheetEl.style.display !== 'none' && !sheetEl.classList.contains('is-minimized')) {
          const sx = (sheetEl.offsetLeft / WORLD_SIZE) * mw;
          const sy = (sheetEl.offsetTop / WORLD_SIZE) * mh;
          const sw = (sheetEl.offsetWidth / WORLD_SIZE) * mw;
          const sh = (sheetEl.offsetHeight / WORLD_SIZE) * mh;

          const isSelected = sheetEl.classList.contains('is-selected');
          miniCtx.strokeStyle = isSelected ? USER_COLOR : '#38145c';
          miniCtx.lineWidth = isSelected ? 2 : 1;
          miniCtx.strokeRect(sx, sy, sw, sh);
        }
      });

      // Draw visible tabletop tokens (colored circles)
      tableWorld.querySelectorAll('.table-token').forEach(tokEl => {
        if (tokEl.style.display === 'none') return;
        const lx = parseFloat(tokEl.style.left);
        const ly = parseFloat(tokEl.style.top);
        if (!Number.isFinite(lx) || !Number.isFinite(ly)) return;
        const mx = (lx / WORLD_SIZE) * mw;
        const my = (ly / WORLD_SIZE) * mh;
        const col = tokEl.style.getPropertyValue('--token-color').trim() || '#38145c';
        miniCtx.beginPath();
        miniCtx.arc(mx, my, 3, 0, Math.PI * 2);
        miniCtx.fillStyle = col;
        miniCtx.fill();
        miniCtx.strokeStyle = tokEl.classList.contains('is-selected') ? USER_COLOR : '#38145c';
        miniCtx.lineWidth = 1;
        miniCtx.stroke();
      });

      // Draw visible standees (colored upward triangles)
      tableWorld.querySelectorAll('.table-standee').forEach(stEl => {
        if (stEl.style.display === 'none') return;
        const lx = parseFloat(stEl.style.left);
        const ly = parseFloat(stEl.style.top);
        if (!Number.isFinite(lx) || !Number.isFinite(ly)) return;
        const mx = (lx / WORLD_SIZE) * mw;
        const my = (ly / WORLD_SIZE) * mh;
        const col = stEl.style.getPropertyValue('--standee-color').trim() || '#38145c';
        miniCtx.beginPath();
        miniCtx.moveTo(mx, my - 3.6);
        miniCtx.lineTo(mx + 3.2, my + 2.8);
        miniCtx.lineTo(mx - 3.2, my + 2.8);
        miniCtx.closePath();
        miniCtx.fillStyle = col;
        miniCtx.fill();
        miniCtx.strokeStyle = stEl.classList.contains('is-selected') ? USER_COLOR : '#38145c';
        miniCtx.lineWidth = 1;
        miniCtx.stroke();
      });

      // Draw active dice (cream diamonds with player-color border)
      if (typeof window.getMinimapDice === 'function') {
        const dicePts = window.getMinimapDice();
        dicePts.forEach(dp => {
          const mx = (dp.vx / WORLD_SIZE) * mw;
          const my = (dp.vy / WORLD_SIZE) * mh;
          const r = 3;
          miniCtx.beginPath();
          miniCtx.moveTo(mx, my - r);
          miniCtx.lineTo(mx + r, my);
          miniCtx.lineTo(mx, my + r);
          miniCtx.lineTo(mx - r, my);
          miniCtx.closePath();
          miniCtx.fillStyle = '#fff9eb';
          miniCtx.fill();
          miniCtx.strokeStyle = dp.color || '#38145c';
          miniCtx.lineWidth = 1.25;
          miniCtx.stroke();
        });
      }

      let vpX = (-tablePanX / tableScale / WORLD_SIZE) * mw;
      let vpY = (-tablePanY / tableScale / WORLD_SIZE) * mh;
      let vpW = (viewW / tableScale / WORLD_SIZE) * mw;
      let vpH = (viewH / tableScale / WORLD_SIZE) * mh;

      vpX = Math.max(0, Math.min(mw - vpW, vpX));
      vpY = Math.max(0, Math.min(mh - vpH, vpY));
      vpW = Math.min(mw, vpW);
      vpH = Math.min(mh, vpH);

      miniCtx.fillStyle = 'rgba(56, 20, 92, 0.45)';
      miniCtx.fillRect(0, 0, mw, Math.max(0, vpY));
      miniCtx.fillRect(0, Math.max(0, vpY + vpH), mw, Math.max(0, mh - (vpY + vpH)));
      miniCtx.fillRect(0, Math.max(0, vpY), Math.max(0, vpX), Math.min(vpH, mh));
      miniCtx.fillRect(Math.max(0, vpX + vpW), Math.max(0, vpY), Math.max(0, mw - (vpX + vpW)), Math.min(vpH, mh));

      miniCtx.strokeStyle = '#38145c';
      miniCtx.lineWidth = 1.5;
      miniCtx.strokeRect(vpX, vpY, vpW, vpH);
    }
  }

  // Drag / Click on Mini-Map
  let isMiniDragging = false;
  function handleMinimapNav(e) {
    const rect = miniCanvas.getBoundingClientRect();
    const clickX = Math.max(0, Math.min(miniCanvas.width, e.clientX - rect.left));
    const clickY = Math.max(0, Math.min(miniCanvas.height, e.clientY - rect.top));

    if (activeLiftedItem) {
      const itemW = activeLiftedItem.offsetWidth;
      const itemH = activeLiftedItem.offsetHeight;
      const margin = 10;
      const fitScale = Math.min((miniCanvas.width - margin * 2) / itemW, (miniCanvas.height - margin * 2) / itemH);
      const drawX = (miniCanvas.width - (itemW * fitScale)) / 2;
      const drawY = (miniCanvas.height - (itemH * fitScale)) / 2;

      const itemTargetX = (clickX - drawX) / fitScale;
      const itemTargetY = (clickY - drawY) / fitScale;

      inspectPanX = (tabletop.clientWidth / 2) - (itemTargetX * inspectScale);
      inspectPanY = (tabletop.clientHeight / 2) - (itemTargetY * inspectScale);
    } else {
      const worldTargetX = (clickX / miniCanvas.width) * WORLD_SIZE;
      const worldTargetY = (clickY / miniCanvas.height) * WORLD_SIZE;

      tablePanX = (tabletop.clientWidth / 2) - (worldTargetX * tableScale);
      tablePanY = (tabletop.clientHeight / 2) - (worldTargetY * tableScale);
    }

    updateTransform();
  }

  miniCanvas.addEventListener('pointerdown', (e) => {
    isMiniDragging = true;
    miniCanvas.setPointerCapture(e.pointerId);
    handleMinimapNav(e);
  });

  miniCanvas.addEventListener('pointermove', (e) => {
    if (isMiniDragging) {
      handleMinimapNav(e);
    }
  });

  const endMiniDrag = (e) => {
    if (isMiniDragging) {
      isMiniDragging = false;
      try { miniCanvas.releasePointerCapture(e.pointerId); } catch (_) {}
    }
  };
  miniCanvas.addEventListener('pointerup', endMiniDrag);
  miniCanvas.addEventListener('pointercancel', endMiniDrag);

  function fitActiveLiftedItemToViewport() {
    if (!activeLiftedItem) return;
    const viewW = tabletop.clientWidth || 1000;
    const viewH = tabletop.clientHeight || 800;
    const itemW = activeLiftedItem.offsetWidth || 595;
    const itemH = activeLiftedItem.offsetHeight || 770;
    inspectScale = Math.min((viewW - 36) / itemW, (viewH - 52) / itemH, 2.2);
    inspectPanX = (viewW - itemW * inspectScale) / 2;
    inspectPanY = Math.max(10, (viewH - 32 - itemH * inspectScale) / 2);
  }
  window.refitActiveLiftedItem = fitActiveLiftedItemToViewport;

  // Window Maximization / Lifting into Hands
  window.liftItemToInspection = function(itemEl, forceRefit = false) {
    if (!itemEl || itemEl.dataset.noMaximize === 'true' || (activeLiftedItem === itemEl && !forceRefit)) return;
    if (window.cancelActiveSheetDrag) window.cancelActiveSheetDrag();
    window._isDraggingSheet = false;
    if (window.closeFolderDrawer) window.closeFolderDrawer();
    if (activeLiftedItem && activeLiftedItem !== itemEl) {
      window.restoreItemToTable(activeLiftedItem, activeLiftedItem._preLiftPos);
    }

    if (!itemEl.classList.contains('is-lifted')) {
      if (itemEl.classList.contains('tabloid-map-sheet') && window.syncStandeeMapScales) {
        window.syncStandeeMapScales();
      }
      itemEl._preLiftPos = {
        left: Number.isFinite(parseFloat(itemEl.style.left)) ? parseFloat(itemEl.style.left) : itemEl.offsetLeft,
        top: Number.isFinite(parseFloat(itemEl.style.top)) ? parseFloat(itemEl.style.top) : itemEl.offsetTop
      };
    }

    activeLiftedItem = itemEl;
    itemEl.style.display = 'flex';
    tableWorld.classList.add('under-inspection');
    inspectionWorld.classList.add('active');

    if (itemEl.parentElement !== inspectionWorld) {
      inspectionWorld.appendChild(itemEl);
    }
    if (!itemEl.classList.contains('is-lifted') && itemEl._syncDefaultToolOnLift) {
      itemEl._syncDefaultToolOnLift();
    }
    itemEl.classList.add('is-lifted');
    const bodyEl = itemEl.querySelector('.paper-body');
    if (bodyEl) bodyEl.inert = false;
    const btnMax = itemEl.querySelector('.btn-max');
    if (btnMax) {
      btnMax.title = 'Restore to Table';
      btnMax.innerText = '❐';
    }

    itemEl.style.left = '0px';
    itemEl.style.top = '0px';

    fitActiveLiftedItemToViewport();

    if (window.updateBroadcastButton) window.updateBroadcastButton(itemEl);
    if (window.syncStandeeMapScales) window.syncStandeeMapScales();
    if (window.renderLiftedMapStandees) window.renderLiftedMapStandees();
    updateTransform();
  };

  window.restoreItemToTable = function(itemEl, savedPos) {
    if (activeLiftedItem !== itemEl) return;

    if (itemEl._deselectTextBox) itemEl._deselectTextBox();
    itemEl.querySelectorAll('.map-floor-icon.is-selected').forEach(n => n.classList.remove('is-selected'));
    activeLiftedItem = null;
    tableWorld.classList.remove('under-inspection');
    inspectionWorld.classList.remove('active');

    itemEl.classList.remove('is-lifted');
    itemEl.style.transform = '';
    const bodyEl = itemEl.querySelector('.paper-body');
    if (bodyEl) {
      bodyEl.inert = true;
    }
    const btnMax = itemEl.querySelector('.btn-max');
    if (btnMax) {
      btnMax.title = 'Maximize';
      btnMax.innerText = '□';
    }
    tableWorld.appendChild(itemEl);
    itemEl.querySelectorAll('.remote-peer-hand').forEach(h => tableWorld.appendChild(h));

    const restorePos = savedPos || itemEl._preLiftPos;
    if (restorePos) {
      itemEl.style.left = `${restorePos.left}px`;
      itemEl.style.top = `${restorePos.top}px`;
    }

    if (itemEl.classList.contains('character-sheet') && window.exitCharacterEditMode) {
      window.exitCharacterEditMode();
    }
    if (itemEl.dataset.shownToAll === 'true') {
      itemEl.dataset.shownToAll = 'false';
    }
    if (window.syncSheetVisibility) window.syncSheetVisibility(itemEl);
    if (window.updateBroadcastButton) window.updateBroadcastButton(itemEl);
    if (itemEl.classList.contains('tabloid-map-sheet') && window.syncAnchoredStandeesForMap) {
      window.syncAnchoredStandeesForMap(itemEl, 1);
    } else if (window.syncStandeeMapScales) {
      window.syncStandeeMapScales();
    }
    if (window.syncAnchoredEntitiesForInitiativeSheet) {
      window.syncAnchoredEntitiesForInitiativeSheet(itemEl);
    }
    if (window.renderLiftedMapStandees) {
      window.renderLiftedMapStandees();
    }
    updateTransform();
    if (window.scheduleAutoSave) window.scheduleAutoSave();
  };

  resetToPlayerSide();
  window.addEventListener('resize', () => {
    if (activeLiftedItem) fitActiveLiftedItemToViewport();
    updateTransform();
  });
  window.refreshMinimap = renderMinimap;
  updateTransform();
})();
