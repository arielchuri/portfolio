// Sheets Engine — Character Sheets, Number Scrubber, Notes, Items, Initiative, Drawings, Handouts & Death Stamp
window.DarkElf = window.DarkElf || { state: {}, dom: {}, fn: {} };
window.DarkElf.initSheets = function(host) {
  const S = host;
  const {
    tableWorld, tabletop, btnCreateCharacter, btnCreatePaper, btnCreateDrawing,
    btnCreateHandout, btnPersonAddChar, getLocalDisplayName, syncSheetVisibility,
    permanentlyDeleteSheet, rotatePointCW, scheduleAutoSave, getSheetLookupKey,
    wireSheet, getRandomOldTimeyName, renderInitiativeBoardClocks, getCharacterOwnerLabel,
    isCharacterAssignedToLocal, buildCharOwnerSelect, openCharacterSheetById,
    focusStandeeForCharacter, transferCharacterOwnership, syncSheetAssignControl,
    assignSheetToPlayer, resolveIconId, getGameIconSvg, getIconsMatchingTags,
    entityPopupTitle, openIconChooserModal, getLocalOwnerColor, getActorColorById,
    getCharacterOwnerColor, resolveStandeeAppearance, renderTableStandees,
    renderTableTokens, createTableToken, createStandeeForCharacter
  } = host;

  // Update Controlled Characters list on Person Sheet
  function updatePersonSheetControlled() {
    const listEl = document.getElementById('person-controlled-list');
    if (!listEl) return;
    listEl.innerHTML = '';

    const controlled = S.characters.filter(c => {
      const el = document.getElementById(c.elementId);
      return !c.isArchived && (!el || el.dataset.folderId !== 'folder-bin') && isCharacterAssignedToLocal(c);
    });
    if (controlled.length === 0) {
      listEl.innerHTML = '<span style="font-size: 0.7rem; color: var(--mimeo-violet-dim); font-style: italic;">No characters assigned to you yet. Choose yourself in a character sheet\'s Owner menu.</span>';
      return;
    }

    controlled.forEach(c => {
      const item = document.createElement('div');
      item.className = 'person-char-item';
      item.style.gap = '0.35rem';
      const name = c.values['fld-name'] || 'Unnamed Character';
      const linkedCount = S.standees.filter(st => st.charId === c.id).length;

      const nameSpan = document.createElement('span');
      nameSpan.style.cssText = 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      nameSpan.textContent = linkedCount > 0 ? `${name} (${linkedCount} standee${linkedCount > 1 ? 's' : ''})` : name;
      item.appendChild(nameSpan);

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'inv-mini-btn';
      openBtn.textContent = 'Open';
      openBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openCharacterSheetById(c.id);
      });
      item.appendChild(openBtn);

      const giveSel = document.createElement('select');
      giveSel.className = 'folder-card-select';
      giveSel.style.maxWidth = '135px';
      giveSel.title = 'Give this character to another player or Judge';
      buildCharOwnerSelect(giveSel, c, 'Give');
      giveSel.addEventListener('pointerdown', (e) => e.stopPropagation());
      giveSel.addEventListener('click', (e) => e.stopPropagation());
      giveSel.addEventListener('change', (e) => {
        e.stopPropagation();
        const val = giveSel.value || null;
        const opt = giveSel.options[giveSel.selectedIndex];
        transferCharacterOwnership(c, val, val ? (opt?.dataset?.ownerName || '') : '');
      });
      item.appendChild(giveSel);

      item.addEventListener('click', () => {
        const el = document.getElementById(c.elementId);
        if (el) {
          el.dataset.onTable = 'true';
          syncSheetVisibility(el);
          el.style.zIndex = window.allocateSheetZIndex ? window.allocateSheetZIndex() : (S.topZIndex += 4);
          if (window.syncSheetZGroup) window.syncSheetZGroup(el);
          document.querySelectorAll('.letter-paper-sheet').forEach(s => s.classList.remove('is-selected'));
          el.classList.add('is-selected');

          const tf = window.getTabletopTransform ? window.getTabletopTransform() : { scale: 1 };
          const viewW = tabletop.clientWidth;
          const viewH = tabletop.clientHeight;
          const targetX = el.offsetLeft + el.offsetWidth / 2;
          const targetY = el.offsetTop + el.offsetHeight / 2;

          if (window.setTablePan) {
            window.setTablePan((viewW / 2) - targetX * tf.scale, (viewH / 2) - targetY * tf.scale);
          }
          if (window.refreshMinimap) window.refreshMinimap();
        }
      });
      listEl.appendChild(item);
    });
  }

  function saveAndSyncTemplate() {
    S.characters.forEach(c => {
      renderCharacterSheet(c);
    });
    updatePersonSheetControlled();
    scheduleAutoSave();
  }
  window.exitCharacterEditMode = function() {
    // Character sheet layout is fixed (Dungeon Crawl Classics); no layout edit mode.
  };

  // Click-Drag Number Scrubber for numeric DCC Character Sheet fields (matches dice roller drag feel)
  const DCC_NUMERIC_FIELDS = {
    'fld-ac':         { label: 'AC',           min: 0,    signed: false },
    'fld-ac-natural': { label: 'Natural AC',   min: 0,    signed: false },
    'fld-hp':         { label: 'HP',           min: null, signed: false },
    'fld-hp-max':     { label: 'Max HP',       min: 0,    signed: false },
    'fld-speed':      { label: 'Speed',        min: 0,    signed: false },
    'fld-level':      { label: 'Level',        min: 0,    signed: false },
    'fld-xp':         { label: 'XP',           min: 0,    signed: false },
    'fld-init':       { label: 'Initiative',   min: null, signed: true  },
    'fld-ref':        { label: 'Ref',          min: null, signed: true  },
    'fld-fort':       { label: 'Fort',         min: null, signed: true  },
    'fld-will':       { label: 'Will',         min: null, signed: true  },
    'fld-str':        { label: 'Strength',     min: 0,    signed: false },
    'fld-str-max':    { label: 'STR Max',      min: 0,    signed: false },
    'fld-agl':        { label: 'Agility',      min: 0,    signed: false },
    'fld-agl-max':    { label: 'AGL Max',      min: 0,    signed: false },
    'fld-sta':        { label: 'Stamina',      min: 0,    signed: false },
    'fld-sta-max':    { label: 'STA Max',      min: 0,    signed: false },
    'fld-per':        { label: 'Personality',  min: 0,    signed: false },
    'fld-per-max':    { label: 'PER Max',      min: 0,    signed: false },
    'fld-lck':        { label: 'Luck',         min: 0,    signed: false },
    'fld-lck-max':    { label: 'LCK Max',      min: 0,    signed: false },
    'fld-int':        { label: 'Intelligence', min: 0,    signed: false },
    'fld-int-max':    { label: 'INT Max',      min: 0,    signed: false }
  };

  let activeNumScrub = null;
  const numScrubHud = document.getElementById('num-scrub-hud');

  function formatNumericScrubValue(n, cfg) {
    const clamped = (cfg && typeof cfg.min === 'number') ? Math.max(cfg.min, n) : n;
    if (cfg && cfg.signed && clamped > 0) return `+${clamped}`;
    return String(clamped);
  }

  function showNumScrubHud(input, label, valStr, delta) {
    if (!numScrubHud || !input) return;
    const r = input.getBoundingClientRect();
    const deltaStr = delta > 0 ? `(+${delta})` : delta < 0 ? `(${delta})` : '(0)';
    numScrubHud.innerHTML = `${escapeHtml(label)}: ${escapeHtml(valStr)}<span class="num-scrub-delta">${escapeHtml(deltaStr)}</span>`;
    numScrubHud.hidden = false;
    const hudW = numScrubHud.offsetWidth || 96;
    const hudH = numScrubHud.offsetHeight || 26;
    const tailH = 10;
    const anchorX = r.left + r.width / 2;
    const bx = Math.max(8, Math.min(window.innerWidth - hudW - 8, Math.round(anchorX - hudW / 2)));
    let by = Math.round(r.top - hudH - tailH - 2);
    const placeBelow = by < 8;
    if (placeBelow) {
      by = Math.min(window.innerHeight - hudH - 8, Math.round(r.bottom + tailH + 2));
    }
    const tailX = Math.max(12, Math.min(hudW - 12, Math.round(anchorX - bx)));
    numScrubHud.classList.toggle('is-below', placeBelow);
    numScrubHud.style.left = `${bx}px`;
    numScrubHud.style.top = `${by}px`;
    numScrubHud.style.setProperty('--tail-x', `${tailX}px`);
  }

  function syncLinkedStandeesVitals(char) {
    if (!char || !Array.isArray(S.standees)) return;
    let touched = false;
    const hpVal = char.values && char.values['fld-hp'] !== undefined ? String(char.values['fld-hp']) : '';
    const maxVal = char.values && char.values['fld-hp-max'] !== undefined ? String(char.values['fld-hp-max']) : '';
    S.standees.forEach(st => {
      if (st && st.charId === char.id) {
        st.hp = hpVal;
        st.maxHp = maxVal;
        touched = true;
      }
    });
    if (touched) renderTableStandees();
  }

  function finishNumScrub(cancelled = false) {
    if (!activeNumScrub) return;
    const { input, char, fieldId, pointerId, hasDragged, origRaw } = activeNumScrub;
    activeNumScrub = null;
    try { input.releasePointerCapture(pointerId); } catch (_) {}
    input.classList.remove('is-scrubbing');
    document.body.style.cursor = '';
    if (numScrubHud) numScrubHud.hidden = true;
    if (cancelled) {
      input.value = origRaw;
      char.values[fieldId] = origRaw;
      if (fieldId === 'fld-hp' || fieldId === 'fld-hp-max') syncLinkedStandeesVitals(char);
    } else if (!hasDragged) {
      input.focus();
      input.select();
    } else {
      if (fieldId === 'fld-hp' || fieldId === 'fld-hp-max') syncLinkedStandeesVitals(char);
      scheduleAutoSave();
    }
  }

  window.addEventListener('pointermove', (e) => {
    if (!activeNumScrub || e.pointerId !== activeNumScrub.pointerId) return;
    const st = activeNumScrub;
    const dx = e.clientX - st.startX;
    if (!st.hasDragged && Math.abs(dx) >= 6) {
      st.hasDragged = true;
      st.input.blur();
      st.input.classList.add('is-scrubbing');
      document.body.style.cursor = 'ew-resize';
    }
    if (!st.hasDragged) return;
    const effectiveDx = dx - Math.sign(dx) * 6;
    const stepMult = e.shiftKey ? 5 : 1;
    const steps = Math.trunc(effectiveDx / 14) * stepMult;
    const nextNum = st.startVal + steps;
    const formatted = formatNumericScrubValue(nextNum, st.cfg);
    const actualNum = parseInt(formatted, 10) || 0;
    const actualDelta = actualNum - st.startVal;
    if (formatted !== st.input.value) {
      st.input.value = formatted;
      st.char.values[st.fieldId] = formatted;
      if (st.fieldId === 'fld-hp' || st.fieldId === 'fld-hp-max') syncLinkedStandeesVitals(st.char);
    }
    showNumScrubHud(st.input, st.cfg.label || st.fieldId, formatted, actualDelta);
  });

  window.addEventListener('pointerup', (e) => {
    if (activeNumScrub && e.pointerId === activeNumScrub.pointerId) finishNumScrub(false);
  });
  window.addEventListener('pointercancel', (e) => {
    if (activeNumScrub && e.pointerId === activeNumScrub.pointerId) finishNumScrub(true);
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeNumScrub) {
      e.preventDefault();
      e.stopPropagation();
      finishNumScrub(true);
    }
  }, true);

  function attachNumberScrub(input, char, fieldId, cfg) {
    input.classList.add('dcc-num-scrub');
    input.setAttribute('inputmode', 'numeric');
    input.title = `${cfg.label}: Click to type, or click + drag left/right to -/+ (Shift ×5)`;
    input.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      if (document.activeElement === input) return;
      e.preventDefault();
      const origRaw = input.value || '';
      const parsed = parseInt(origRaw, 10);
      const startVal = Number.isFinite(parsed) ? parsed : 0;
      activeNumScrub = {
        input,
        char,
        fieldId,
        cfg,
        pointerId: e.pointerId,
        startX: e.clientX,
        startVal,
        origRaw,
        hasDragged: false
      };
      try { input.setPointerCapture(e.pointerId); } catch (_) {}
    });
  }

  function renderCharacterSheet(char) {
    const sheet = document.getElementById(char.elementId);
    if (!sheet) return;

    sheet.dataset.assignedTo = char.assignedTo || '';
    sheet.dataset.assignedName = char.assignedName || '';
    const ownerColor = getCharacterOwnerColor(char);
    sheet.style.setProperty('--sheet-owner-color', ownerColor);
    sheet.dataset.ownerColor = ownerColor;

    const isZeroLevel = char.sheetVariant === 'dcc-0';
    sheet.dataset.sheetVariant = isZeroLevel ? 'dcc-0' : 'dcc-1';
    sheet.classList.toggle('is-zero-level', isZeroLevel);

    const titlePlate = sheet.querySelector('.bar-title-plate');
    if (titlePlate) {
      const charName = char.values['fld-name'] || 'Unnamed';
      const ownerLabel = getCharacterOwnerLabel(char);
      const sheetTag = isZeroLevel ? '0-Level Sheet' : 'Character Sheet';
      titlePlate.innerText = `${charName} — ${sheetTag}${ownerLabel ? ` (${ownerLabel})` : ''}${char.isArchived ? ' [ARCHIVED]' : ''}`;
    }

    const body = sheet.querySelector('.paper-body');
    if (!body) return;
    body.innerHTML = '';

    // Top Owner / Give & Standee Association Bar
    const ownerBar = document.createElement('div');
    ownerBar.className = 'char-owner-bar';
    ownerBar.style.cssText = 'display:flex;align-items:center;gap:0.35rem;padding-bottom:0.25rem;border-bottom:1px dashed var(--mimeo-violet-faint);flex-shrink:0;';

    const ownerSelect = document.createElement('select');
    ownerSelect.className = 'footer-action-btn char-owner-select';
    ownerSelect.title = 'Give or assign character to Judge, a player, or leave unassigned';
    ownerSelect.style.cssText = 'flex:1;max-width:none;text-align:left;padding:0 0.35rem;';
    buildCharOwnerSelect(ownerSelect, char);
    ownerSelect.addEventListener('pointerdown', (e) => e.stopPropagation());
    ownerSelect.addEventListener('change', (e) => {
      e.stopPropagation();
      const val = ownerSelect.value || null;
      const selectedOpt = ownerSelect.options[ownerSelect.selectedIndex];
      transferCharacterOwnership(char, val, val ? (selectedOpt?.dataset?.ownerName || '') : '');
    });
    ownerBar.appendChild(ownerSelect);

    const linkedStandees = S.standees.filter(st => st.charId === char.id);
    if (linkedStandees.length > 0) {
      const findStBtn = document.createElement('button');
      findStBtn.type = 'button';
      findStBtn.className = 'footer-action-btn btn-find-standee';
      findStBtn.textContent = `Standee (${linkedStandees.length})`;
      findStBtn.title = 'Focus linked standee on the tabletop';
      findStBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
      findStBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        focusStandeeForCharacter(char.id);
      });
      ownerBar.appendChild(findStBtn);
    }
    body.appendChild(ownerBar);

    // Fixed Dungeon Crawl Classics (DCC) Character Sheet (layout locked to wireframe; values only editable)
    if (!char.values || typeof char.values !== 'object') char.values = {};

    const bindFieldInput = (el, fieldId, isName = false) => {
      el.dataset.fieldId = fieldId;
      el.value = char.values[fieldId] || '';
      el.setAttribute('autocomplete', 'off');
      const numCfg = DCC_NUMERIC_FIELDS[fieldId];
      if (numCfg && el.tagName === 'INPUT') {
        attachNumberScrub(el, char, fieldId, numCfg);
      } else {
        el.addEventListener('pointerdown', (e) => e.stopPropagation());
      }
      el.addEventListener('input', (e) => {
        if (numCfg && el.tagName === 'INPUT') {
          const cleaned = e.target.value.replace(/[^0-9+\-]/g, '');
          if (cleaned !== e.target.value) e.target.value = cleaned;
        }
        char.values[fieldId] = e.target.value;
        if (isName) {
          const name = e.target.value.trim() || 'Unnamed';
          const ownerLabel = getCharacterOwnerLabel(char);
          const sheetTag = char.sheetVariant === 'dcc-0' ? '0-Level Sheet' : 'Character Sheet';
          if (titlePlate) {
            titlePlate.innerText = `${name} — ${sheetTag}${ownerLabel ? ` (${ownerLabel})` : ''}${char.isArchived ? ' [ARCHIVED]' : ''}`;
          }
          updatePersonSheetControlled();
          renderTableStandees();
        }
        if (fieldId === 'fld-hp' || fieldId === 'fld-hp-max') {
          syncLinkedStandeesVitals(char);
        }
        scheduleAutoSave();
      });
      return el;
    };

    const makeLineField = (fieldId, labelText, extraInputClass = '', isName = false) => {
      const wrap = document.createElement('label');
      wrap.className = 'dcc-line-field';
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = `dcc-line-input${extraInputClass ? ' ' + extraInputClass : ''}`;
      bindFieldInput(inp, fieldId, isName);
      const lbl = document.createElement('span');
      lbl.className = 'dcc-line-label';
      lbl.textContent = labelText;
      wrap.appendChild(inp);
      wrap.appendChild(lbl);
      return wrap;
    };

    const makePlainBox = (fieldId, labelText, extraClass = '') => {
      const box = document.createElement('div');
      box.className = `dcc-box-field${extraClass ? ' ' + extraClass : ''}`;
      const lbl = document.createElement('span');
      lbl.className = 'dcc-box-label';
      lbl.textContent = labelText;
      const ta = document.createElement('textarea');
      ta.className = 'dcc-box-textarea';
      bindFieldInput(ta, fieldId, false);
      box.appendChild(lbl);
      box.appendChild(ta);
      return box;
    };

    const dccGrid = document.createElement('div');
    dccGrid.className = isZeroLevel ? 'dcc-sheet-grid dcc0-sheet-grid' : 'dcc-sheet-grid';

    // Column 1 helper: Editable Standee Icon (synced bidirectionally with linked tabletop standee)
    const linkedStForIcon = S.standees.find(st => st.charId === char.id);
    if (!char.iconId) {
      if (linkedStForIcon && linkedStForIcon.iconId) {
        char.iconId = resolveIconId(linkedStForIcon.iconId);
      } else {
        const headPool = getIconsMatchingTags(['head']);
        const idx = Math.max(0, S.characters.indexOf(char));
        char.iconId = headPool.length ? headPool[idx % headPool.length].id : 'cowled';
      }
    }
    const resolvedCharIcon = resolveIconId(char.iconId);

    const buildStandeeIconCol = () => {
      const col = document.createElement('div');
      col.className = 'dcc-standee-icon-col';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dcc-standee-icon-btn';
      btn.dataset.iconId = resolvedCharIcon;
      btn.title = 'Click to change standee icon (syncs with tabletop standee)';
      btn.setAttribute('aria-label', 'Change character standee icon');
      btn.innerHTML = `${getGameIconSvg(resolvedCharIcon)}<span class="dcc-standee-icon-edit-tag">edit</span>`;
      btn.addEventListener('pointerdown', (e) => e.stopPropagation());
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (window.openIconChooserModal) {
          window.openIconChooserModal({
            title: `${(char.values['fld-name'] || 'Character')} — Standee Icon`,
            context: 'standee',
            currentIcon: resolveIconId(char.iconId || 'cowled'),
            onSelect: (pickedIconId) => {
              const nextIcon = resolveIconId(pickedIconId);
              char.iconId = nextIcon;
              S.standees.forEach(st => {
                if (st.charId === char.id) st.iconId = nextIcon;
              });
              btn.dataset.iconId = nextIcon;
              btn.innerHTML = `${getGameIconSvg(nextIcon)}<span class="dcc-standee-icon-edit-tag">edit</span>`;
              renderTableStandees();
              scheduleAutoSave();
            }
          });
        }
      });
      const lbl = document.createElement('span');
      lbl.className = 'dcc-line-label';
      lbl.style.textAlign = 'center';
      lbl.textContent = 'standee icon';
      col.appendChild(btn);
      col.appendChild(lbl);
      return col;
    };

    const makeVitalCol = (mainId, mainLabel, subId, subLabel) => {
      const col = document.createElement('div');
      col.className = 'dcc-vital-col';
      const mainInp = document.createElement('input');
      mainInp.type = 'text';
      mainInp.className = 'dcc-vital-box';
      mainInp.setAttribute('aria-label', mainLabel);
      bindFieldInput(mainInp, mainId, false);
      const subRow = document.createElement('div');
      subRow.className = 'dcc-vital-subrow';
      const mainLbl = document.createElement('span');
      mainLbl.style.fontWeight = '700';
      mainLbl.textContent = mainLabel;
      const subWrap = document.createElement('label');
      subWrap.style.cssText = 'display:flex;align-items:flex-end;gap:4px;';
      const subLbl = document.createElement('span');
      subLbl.textContent = subLabel;
      const subInp = document.createElement('input');
      subInp.type = 'text';
      subInp.className = 'dcc-vital-sub-input';
      bindFieldInput(subInp, subId, false);
      subWrap.appendChild(subLbl);
      subWrap.appendChild(subInp);
      subRow.appendChild(mainLbl);
      subRow.appendChild(subWrap);
      col.appendChild(mainInp);
      col.appendChild(subRow);
      return col;
    };

    if (isZeroLevel) {
      // Compact DCC 0-Level Funnel Sheet
      const zRow1 = document.createElement('div');
      zRow1.className = 'dcc0-row-identity';
      zRow1.appendChild(makeLineField('fld-name', 'name', 'field-val-input', true));
      zRow1.appendChild(makeLineField('fld-occupation', 'occupation'));
      zRow1.appendChild(makeLineField('fld-alignment', 'align'));
      dccGrid.appendChild(zRow1);

      const zRowCombat = document.createElement('div');
      zRowCombat.className = 'dcc0-row-combat';
      zRowCombat.appendChild(buildStandeeIconCol());
      const zVitals = document.createElement('div');
      zVitals.className = 'dcc0-vitals-row';
      zVitals.appendChild(makeVitalCol('fld-ac', 'AC', 'fld-ac-natural', 'nat'));
      zVitals.appendChild(makeVitalCol('fld-hp', 'HP', 'fld-hp-max', 'max'));
      zRowCombat.appendChild(zVitals);

      const zSaves = document.createElement('div');
      zSaves.className = 'dcc0-saves-grid';
      zSaves.appendChild(makeLineField('fld-speed', 'speed'));
      zSaves.appendChild(makeLineField('fld-init', 'init'));
      zSaves.appendChild(makeLineField('fld-ref', 'ref'));
      zSaves.appendChild(makeLineField('fld-fort', 'fort'));
      zSaves.appendChild(makeLineField('fld-will', 'will'));
      zSaves.appendChild(makeLineField('fld-treasure', 'coins'));
      zRowCombat.appendChild(zSaves);
      dccGrid.appendChild(zRowCombat);

      const zAbilities = document.createElement('div');
      zAbilities.className = 'dcc0-ability-strip';
      const Z_ABILITIES = [
        { id: 'fld-str', short: 'STR' },
        { id: 'fld-agl', short: 'AGL' },
        { id: 'fld-sta', short: 'STA' },
        { id: 'fld-per', short: 'PER' },
        { id: 'fld-int', short: 'INT' },
        { id: 'fld-lck', short: 'LCK' }
      ];
      const modFn = (window.DarkElf && window.DarkElf.dccAbilityMod)
        ? window.DarkElf.dccAbilityMod
        : ((s) => { const n = parseInt(s, 10); if (!Number.isFinite(n)) return 0; if (n <= 3) return -3; if (n <= 5) return -2; if (n <= 8) return -1; if (n <= 12) return 0; if (n <= 15) return 1; if (n <= 17) return 2; return 3; });
      Z_ABILITIES.forEach(ab => {
        const cell = document.createElement('div');
        cell.className = 'dcc0-ability-cell';
        const lbl = document.createElement('span');
        lbl.className = 'dcc0-ability-label';
        lbl.textContent = ab.short;
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'dcc-score-box dcc0-score-box';
        inp.setAttribute('aria-label', ab.short);
        bindFieldInput(inp, ab.id, false);
        const modEl = document.createElement('span');
        modEl.className = 'dcc0-ability-mod';
        const syncMod = () => {
          const raw = String(inp.value || '').trim();
          if (!raw) { modEl.textContent = '—'; return; }
          const m = modFn(raw);
          modEl.textContent = m > 0 ? `+${m}` : String(m);
        };
        syncMod();
        inp.addEventListener('input', syncMod);
        cell.appendChild(lbl);
        cell.appendChild(inp);
        cell.appendChild(modEl);
        zAbilities.appendChild(cell);
      });
      dccGrid.appendChild(zAbilities);

      const zAugur = makeLineField('fld-lucky-roll', 'birth augur & lucky roll');
      dccGrid.appendChild(zAugur);

      const zGearRow = document.createElement('div');
      zGearRow.className = 'dcc0-gear-row';
      zGearRow.appendChild(makePlainBox('fld-weapon', 'weapon & attack'));
      zGearRow.appendChild(makePlainBox('fld-gear', 'trade good & equipment'));
      dccGrid.appendChild(zGearRow);

      const zBottomRow = document.createElement('div');
      zBottomRow.className = 'dcc0-bottom-row';
      zBottomRow.appendChild(makeLineField('fld-languages', 'languages'));
      zBottomRow.appendChild(makeLineField('fld-notes', 'traits & notes'));
      dccGrid.appendChild(zBottomRow);
    } else {
      // Standard Level 1+ DCC Character Sheet
      // Row 1: Name + Title
      const rowId1 = document.createElement('div');
      rowId1.className = 'dcc-row-identity-1';
      rowId1.appendChild(makeLineField('fld-name', 'Name', 'field-val-input', true));
      rowId1.appendChild(makeLineField('fld-title', 'Title'));
      dccGrid.appendChild(rowId1);

      // Row 2: occupation | class | alignment | speed
      const rowId2 = document.createElement('div');
      rowId2.className = 'dcc-row-identity-2';
      rowId2.appendChild(makeLineField('fld-occupation', 'occupation'));
      rowId2.appendChild(makeLineField('fld-class', 'class'));
      rowId2.appendChild(makeLineField('fld-alignment', 'alignment'));
      rowId2.appendChild(makeLineField('fld-speed', 'speed'));
      dccGrid.appendChild(rowId2);

      // Row 3: Editable Standee Icon | Stacked AC & HP | 3 compact stat columns
      const rowCombat = document.createElement('div');
      rowCombat.className = 'dcc-row-combat';
      rowCombat.appendChild(buildStandeeIconCol());

      const vitalsStack = document.createElement('div');
      vitalsStack.className = 'dcc-vitals-stack';
      vitalsStack.appendChild(makeVitalCol('fld-ac', 'AC', 'fld-ac-natural', 'natural'));
      vitalsStack.appendChild(makeVitalCol('fld-hp', 'HP', 'fld-hp-max', 'maximum'));
      rowCombat.appendChild(vitalsStack);

      const combatStats = document.createElement('div');
      combatStats.className = 'dcc-combat-stats';

      const statCol1 = document.createElement('div');
      statCol1.className = 'dcc-stat-stack';
      statCol1.appendChild(makeLineField('fld-level', 'level'));
      statCol1.appendChild(makeLineField('fld-xp', 'xp'));

      const statCol2 = document.createElement('div');
      statCol2.className = 'dcc-stat-stack';
      statCol2.appendChild(makeLineField('fld-melee-atk', 'melee attack'));
      statCol2.appendChild(makeLineField('fld-melee-dmg', 'melee damage'));
      statCol2.appendChild(makeLineField('fld-missile-atk', 'missile attack'));
      statCol2.appendChild(makeLineField('fld-missile-dmg', 'missile damage'));

      const statCol3 = document.createElement('div');
      statCol3.className = 'dcc-stat-stack';
      statCol3.appendChild(makeLineField('fld-init', 'initiative'));
      statCol3.appendChild(makeLineField('fld-action-dice', 'action dice'));
      statCol3.appendChild(makeLineField('fld-attack', 'attack'));
      statCol3.appendChild(makeLineField('fld-crit-die', 'crit die'));
      statCol3.appendChild(makeLineField('fld-crit-table', 'crit table'));

      combatStats.appendChild(statCol1);
      combatStats.appendChild(statCol2);
      combatStats.appendChild(statCol3);
      rowCombat.appendChild(combatStats);
      dccGrid.appendChild(rowCombat);

      // Row 4: Left (Abilities + Saves + Languages) | Right (2x2 weapons, equipment, treasure, armor)
      const rowMiddle = document.createElement('div');
      rowMiddle.className = 'dcc-row-middle';

      const leftCol = document.createElement('div');
      leftCol.className = 'dcc-left-abilities';

      const abilityGrid = document.createElement('div');
      abilityGrid.className = 'dcc-ability-grid';

      const DCC_ABILITY_ROWS = [
        { id: 'fld-str', maxId: 'fld-str-max', label: 'strength', save: null },
        { id: 'fld-agl', maxId: 'fld-agl-max', label: 'agility', save: { id: 'fld-ref', label: 'ref' } },
        { id: 'fld-sta', maxId: 'fld-sta-max', label: 'stamina', save: { id: 'fld-fort', label: 'fort' } },
        { id: 'fld-per', maxId: 'fld-per-max', label: 'personality', save: { id: 'fld-will', label: 'will' } },
        { id: 'fld-lck', maxId: 'fld-lck-max', label: 'luck', save: { id: 'fld-lucky-roll', label: 'Lucky roll' } },
        { id: 'fld-int', maxId: 'fld-int-max', label: 'intelligence', save: null }
      ];

      DCC_ABILITY_ROWS.forEach(rowDef => {
        const abCell = document.createElement('div');
        abCell.className = 'dcc-ability-cell';

        const meta = document.createElement('div');
        meta.className = 'dcc-ability-meta';
        const abName = document.createElement('span');
        abName.className = 'dcc-ability-name';
        abName.textContent = rowDef.label;
        const maxWrap = document.createElement('label');
        maxWrap.className = 'dcc-ability-max-wrap';
        const maxInp = document.createElement('input');
        maxInp.type = 'text';
        maxInp.className = 'dcc-ability-max-input';
        maxInp.setAttribute('aria-label', `${rowDef.label} max`);
        bindFieldInput(maxInp, rowDef.maxId, false);
        const maxLbl = document.createElement('span');
        maxLbl.className = 'dcc-ability-max-label';
        maxLbl.textContent = 'max';
        maxWrap.appendChild(maxInp);
        maxWrap.appendChild(maxLbl);
        meta.appendChild(abName);
        meta.appendChild(maxWrap);

        const scoreInp = document.createElement('input');
        scoreInp.type = 'text';
        scoreInp.className = 'dcc-score-box';
        scoreInp.setAttribute('aria-label', rowDef.label);
        bindFieldInput(scoreInp, rowDef.id, false);

        abCell.appendChild(meta);
        abCell.appendChild(scoreInp);
        abilityGrid.appendChild(abCell);

        if (rowDef.save) {
          const svCell = document.createElement('div');
          svCell.className = 'dcc-save-cell';
          const svLbl = document.createElement('span');
          svLbl.className = 'dcc-save-label';
          svLbl.textContent = rowDef.save.label;
          const isLucky = rowDef.save.id === 'fld-lucky-roll';
          const svInp = document.createElement(isLucky ? 'textarea' : 'input');
          if (!isLucky) svInp.type = 'text';
          svInp.className = isLucky ? 'dcc-score-box dcc-lucky-box' : 'dcc-score-box';
          svInp.setAttribute('aria-label', rowDef.save.label);
          bindFieldInput(svInp, rowDef.save.id, false);
          svCell.appendChild(svLbl);
          svCell.appendChild(svInp);
          abilityGrid.appendChild(svCell);
        } else {
          const spacer = document.createElement('div');
          abilityGrid.appendChild(spacer);
        }
      });

      leftCol.appendChild(abilityGrid);

      const langRow = document.createElement('label');
      langRow.className = 'dcc-languages-row';
      const langLbl = document.createElement('span');
      langLbl.className = 'dcc-languages-label';
      langLbl.textContent = 'Languages';
      const langTa = document.createElement('textarea');
      langTa.className = 'dcc-languages-input';
      bindFieldInput(langTa, 'fld-languages', false);
      langRow.appendChild(langLbl);
      langRow.appendChild(langTa);
      leftCol.appendChild(langRow);

      const rightGear = document.createElement('div');
      rightGear.className = 'dcc-gear-grid';
      rightGear.appendChild(makePlainBox('fld-weapon', 'weapons'));
      rightGear.appendChild(makePlainBox('fld-gear', 'equipment'));
      rightGear.appendChild(makePlainBox('fld-treasure', 'treasure'));
      rightGear.appendChild(makePlainBox('fld-armor', 'armor'));

      rowMiddle.appendChild(leftCol);
      rowMiddle.appendChild(rightGear);
      dccGrid.appendChild(rowMiddle);

      // Row 5: Full-Width Notes Box
      dccGrid.appendChild(makePlainBox('fld-notes', 'notes', 'dcc-notes-box'));
    }

    body.appendChild(dccGrid);

    // Footer Actions: Create Standee, Promote (for 0-level), Archive, Delete
    const footer = document.createElement('div');
    footer.className = 'sheet-footer-actions';

    const standeeBtn = document.createElement('button');
    standeeBtn.type = 'button';
    standeeBtn.className = 'footer-action-btn btn-create-standee';
    standeeBtn.innerText = 'Create Standee';
    standeeBtn.title = 'Spawn a standing tabletop character standee outlined in the owning player color';
    standeeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      createStandeeForCharacter(char);
      standeeBtn.innerText = 'Standee Added';
      setTimeout(() => { if (standeeBtn.isConnected) standeeBtn.innerText = 'Create Standee'; }, 1200);
    });
    footer.appendChild(standeeBtn);

    if (isZeroLevel) {
      const promoteBtn = document.createElement('button');
      promoteBtn.type = 'button';
      promoteBtn.className = 'footer-action-btn btn-promote-char';
      promoteBtn.innerText = 'Promote to Lvl 1';
      promoteBtn.title = 'Upgrade surviving 0-level peasant to full Level 1 DCC sheet (preserves all stats & gear)';
      promoteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        char.sheetVariant = 'dcc-1';
        if (!char.values['fld-level'] || char.values['fld-level'] === '0') char.values['fld-level'] = '1';
        if (char.values['fld-class'] === '0-Level') char.values['fld-class'] = '';
        renderCharacterSheet(char);
        scheduleAutoSave();
      });
      footer.appendChild(promoteBtn);
    }

    const archiveBtn = document.createElement('button');
    archiveBtn.type = 'button';
    archiveBtn.className = `footer-action-btn ${char.isArchived ? 'is-active' : ''}`;
    archiveBtn.innerText = char.isArchived ? 'Unarchive' : 'Archive Character';
    archiveBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      char.isArchived = !char.isArchived;
      saveAndSyncTemplate();
    });
    footer.appendChild(archiveBtn);

    const hasStamps = (sheet._getStamps && sheet._getStamps().length > 0) || (Array.isArray(char.deathStamps) && char.deathStamps.length > 0);
    if (hasStamps) {
      const clearStampBtn = document.createElement('button');
      clearStampBtn.type = 'button';
      clearStampBtn.className = 'footer-action-btn';
      clearStampBtn.innerText = 'Clear Stamps';
      clearStampBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        char.deathStamps = [];
        if (sheet._clearStamps) sheet._clearStamps();
        renderCharacterSheet(char);
        scheduleAutoSave();
      });
      footer.appendChild(clearStampBtn);
    }

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'footer-action-btn btn-danger';
    delBtn.innerText = 'Delete Character';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (confirm('Delete this character sheet from the table?')) {
        permanentlyDeleteSheet(sheet);
      }
    });
    footer.appendChild(delBtn);

    body.appendChild(footer);

    // Sync legacy deathStamps array into universal sheet stamp layer and render
    if (sheet._applyStamps && sheet._getStamps && sheet._getStamps().length === 0 && Array.isArray(char.deathStamps) && char.deathStamps.length > 0) {
      sheet._applyStamps(char.deathStamps);
    } else if (sheet._renderStamps) {
      sheet._renderStamps();
    }
    syncSheetVisibility(sheet);
  }

  // Create or Hydrate Character Function
  function createNewCharacter(assignedToUser = true, charData = null, createOpts = null) {
    const charCount = S.characters.length + 1;
    const nowId = Date.now() + Math.floor(Math.random() * 10000);
    const charId = charData && charData.id ? charData.id : `char-${nowId}`;
    const elementId = charData && charData.elementId ? charData.elementId : `char-sheet-${nowId}`;
    const initialVariant = (charData && charData.sheetVariant)
      ? charData.sheetVariant
      : ((createOpts && createOpts.sheetVariant) ? createOpts.sheetVariant : 'dcc-1');
    const initVals = (charData && charData.values)
      ? { ...charData.values }
      : { ...(createOpts && createOpts.values ? createOpts.values : {}) };
    const randomName = initVals['fld-name'] || getRandomOldTimeyName();
    initVals['fld-name'] = randomName;

    const headPool = getIconsMatchingTags(['head']);
    const defaultCharIcon = (charData && charData.iconId)
      ? resolveIconId(charData.iconId)
      : (headPool.length ? headPool[(charCount - 1) % headPool.length].id : 'cowled');

    const newChar = {
      id: charId,
      elementId: elementId,
      sheetVariant: initialVariant,
      assignedTo: charData ? (charData.assignedTo || null) : (assignedToUser ? (S.currentUserRole === 'gm' ? 'gm' : S.localOwnerId) : null),
      assignedName: charData ? (charData.assignedName || '') : (assignedToUser ? getLocalDisplayName() : ''),
      iconId: defaultCharIcon,
      isArchived: charData ? !!charData.isArchived : false,
      hiddenSections: charData && charData.hiddenSections ? { ...charData.hiddenSections } : {},
      hiddenFields: charData && charData.hiddenFields ? { ...charData.hiddenFields } : {},
      values: initVals,
      wallet: charData && charData.wallet ? { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0, ...charData.wallet } : { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
      inventory: charData && Array.isArray(charData.inventory) ? JSON.parse(JSON.stringify(charData.inventory)) : [],
      goals: charData && Array.isArray(charData.goals) ? JSON.parse(JSON.stringify(charData.goals)) : [],
      deathStamps: charData && Array.isArray(charData.deathStamps) ? JSON.parse(JSON.stringify(charData.deathStamps)) : []
    };

    const isZero = initialVariant === 'dcc-0';
    let sheet = document.getElementById(elementId);
    if (!sheet) {
      sheet = document.createElement('article');
      sheet.className = `letter-paper-sheet character-sheet${isZero ? ' is-zero-level' : ''} is-selected`;
      sheet.id = elementId;
      sheet.dataset.charId = charId;
      sheet.dataset.sheetVariant = initialVariant;
      sheet.setAttribute('aria-label', `${isZero ? '0-Level Sheet' : 'Character Sheet'} ${randomName}`);

      const baseW = isZero ? 520 : 595;
      const baseH = isZero ? 540 : 770;
      const vpSpawn = window.getViewportBottomSpawnRect
        ? window.getViewportBottomSpawnRect(baseW, baseH, charCount - 1)
        : { left: (WORLD_SIZE - baseW) / 2 + (((charCount - 1) * 35) % 180), top: 2150 + (((charCount - 1) * 35) % 180) };
      const spawnX = (charData && typeof charData.left === 'number')
        ? charData.left
        : ((createOpts && typeof createOpts.left === 'number') ? createOpts.left : vpSpawn.left);
      const spawnY = (charData && typeof charData.top === 'number')
        ? charData.top
        : ((createOpts && typeof createOpts.top === 'number') ? createOpts.top : vpSpawn.top);
      sheet.style.left = `${spawnX}px`;
      sheet.style.top = `${spawnY}px`;
      const nextCharZ = window.allocateSheetZIndex ? window.allocateSheetZIndex() : (S.topZIndex += 4);
      sheet.style.zIndex = (charData && typeof charData.zIndex === 'number') ? charData.zIndex : nextCharZ;

      sheet.innerHTML = `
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
          <div class="bar-title-plate">${escapeHtml(randomName)} — Character Sheet</div>

          <div class="bar-btn-group">
            <button type="button" class="bar-btn btn-shade" title="Shade / Unshade" aria-label="Shade sheet">▲</button>
            <button type="button" class="bar-btn btn-min" title="Minimize" aria-label="Minimize sheet">—</button>
            <button type="button" class="bar-btn btn-max" title="Maximize" aria-label="Maximize sheet">□</button>
          </div>
        </div>

        <div class="paper-body">
          <!-- Rendered dynamically by template engine -->
        </div>
      `;

      if (!charData) {
        document.querySelectorAll('.letter-paper-sheet').forEach(s => s.classList.remove('is-selected'));
      }
      tableWorld.appendChild(sheet);
      wireSheet(sheet);
    }

    sheet.dataset.assignedTo = newChar.assignedTo || '';
    sheet.dataset.assignedName = newChar.assignedName || '';

    if (charData && sheet._applyWindowMeta) {
      sheet._applyWindowMeta(charData);
    }

    S.characters.push(newChar);
    renderCharacterSheet(newChar);
    updatePersonSheetControlled();
    if (window.refreshMinimap) window.refreshMinimap();

    if (!charData) {
      const feed = document.getElementById('feed');
      if (feed) {
        const entry = document.createElement('div');
        entry.className = 'feed-entry roll-entry';
        entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">New character created: "${escapeHtml(randomName)}".</span>`;
        feed.appendChild(entry);
        feed.scrollTop = feed.scrollHeight;
        if (window.saveLocalFeedSnapshot) window.saveLocalFeedSnapshot();
      }
      scheduleAutoSave();
    }

    return newChar;
  }
  window.createNewCharacter = createNewCharacter;

  // Character sheet layout is fixed (Dungeon Crawl Classics); arrow-key layout reordering removed.


  // Create Character Sheet Button Handlers
  if (btnCreateCharacter) {
    btnCreateCharacter.addEventListener('click', () => {
      createNewCharacter(true);
    });
  }

  if (btnPersonAddChar) {
    btnPersonAddChar.addEventListener('click', (e) => {
      e.stopPropagation();
      createNewCharacter(true);
    });
  }

  // Create or Hydrate Blank Paper / Treasure-Equipment Note Sheet
  const ITEM_CATEGORY_ICONS = {
    treasure: 'chest',
    weapon: 'broadsword',
    armor: 'edged-shield',
    magic_item: 'ring',
    equipment: 'rope-coil',
    consumable: 'potion-ball',
    luck: 'luck'
  };

  function spawnNoteSheet(noteData = null) {
    S.paperCount++;
    const noteId = noteData && noteData.id ? noteData.id : `note-${Date.now()}-${S.paperCount}`;
    const isInitiativeSheet = !!(noteData && noteData.kind === 'initiative');
    const isDrawingSheet = !!(noteData && noteData.kind === 'drawing');
    const isHandoutSheet = !!(noteData && noteData.kind === 'handout');
    const isItemSheet = !!(noteData && noteData.kind === 'item');
    const itemCategory = (noteData && noteData.itemCategory) ? noteData.itemCategory : 'treasure';
    const itemIconInit = resolveIconId((noteData && noteData.itemIcon) || ITEM_CATEGORY_ICONS[itemCategory] || 'chest');
    const noteTitle = noteData && noteData.title ? noteData.title : (isInitiativeSheet ? 'Initiative & Clocks' : (isDrawingSheet ? `Drawing #${S.paperCount}` : (isHandoutSheet ? `Handout #${S.paperCount}` : (isItemSheet ? `Treasure #${S.paperCount}` : `Note #${S.paperCount}`))));
    const itemNameVal = (noteData && typeof noteData.itemName === 'string') ? noteData.itemName : noteTitle;

    const newSheet = document.createElement('article');
    newSheet.className = `letter-paper-sheet note-sheet${isItemSheet ? ' item-sheet' : ''}${isInitiativeSheet ? ' initiative-board-sheet' : ''}${isDrawingSheet ? ' drawing-sheet' : ''}${isHandoutSheet ? ' handout-sheet' : ''} is-selected`;
    newSheet.dataset.noteId = noteId;
    newSheet.dataset.noteKind = (noteData && noteData.kind) ? noteData.kind : (isItemSheet ? 'item' : 'note');
    if (isInitiativeSheet) {
      newSheet.dataset.noMaximize = 'true';
      newSheet.dataset.sharedWithAll = 'true';
      newSheet.dataset.shownToAll = 'false';
    }
    if ((isDrawingSheet || isHandoutSheet) && (!noteData || noteData.sharedWithAll !== false)) {
      newSheet.dataset.sharedWithAll = 'true';
    }
    if (isItemSheet) newSheet.dataset.itemIcon = itemIconInit;
    newSheet.setAttribute('aria-label', noteTitle);

    const noteW = isInitiativeSheet ? 780 : ((isDrawingSheet || isHandoutSheet) ? 770 : 595);
    const noteH = isInitiativeSheet ? 470 : ((isDrawingSheet || isHandoutSheet) ? 595 : 770);
    const vpSpawn = window.getViewportBottomSpawnRect
      ? window.getViewportBottomSpawnRect(noteW, noteH, S.paperCount - 1)
      : { left: (WORLD_SIZE - noteW) / 2, top: 2050 };
    const spawnX = (noteData && typeof noteData.left === 'number') ? noteData.left : vpSpawn.left;
    const spawnY = (noteData && typeof noteData.top === 'number') ? noteData.top : vpSpawn.top;
    newSheet.style.left = `${spawnX}px`;
    newSheet.style.top = `${spawnY}px`;
    const nextNoteZ = window.allocateSheetZIndex ? window.allocateSheetZIndex() : (S.topZIndex += 4);
    newSheet.style.zIndex = (noteData && typeof noteData.zIndex === 'number') ? noteData.zIndex : nextNoteZ;

    const bodyInnerHtml = isInitiativeSheet ? `
        <div class="init-board-toolbar">
          <span class="init-board-heading">Initiative Track — Place Standees or Tokens Below</span>
          <button type="button" class="footer-action-btn btn-init-spawn-map-tokens" style="flex:0 0 auto; padding:2px 10px;" title="Create a matching tabletop token for every standee currently on a map">Create Tokens for Map Standees</button>
        </div>
        <div class="init-track-grid">
          ${[1, 2, 3, 4, 5, 6, 7, 8].map(n => `<div class="init-track-slot"><span class="init-track-num">${n}</span></div>`).join('')}
        </div>
        <div class="init-board-clocks-wrap">
          <span class="init-board-heading">Active Clocks</span>
          <div class="init-board-clocks"></div>
        </div>
    ` : '';

    const itemHeaderHtml = isItemSheet ? `
        <div class="item-sheet-meta">
          <input type="text" class="item-sheet-input item-name-input" value="${escapeHtml(itemNameVal)}" placeholder="Item / Treasure Name">
          <select class="item-sheet-select item-cat-select" aria-label="Item category">
            <option value="treasure"${itemCategory === 'treasure' ? ' selected' : ''}>Treasure</option>
            <option value="equipment"${itemCategory === 'equipment' ? ' selected' : ''}>Equipment</option>
            <option value="weapon"${itemCategory === 'weapon' ? ' selected' : ''}>Weapon</option>
            <option value="armor"${itemCategory === 'armor' ? ' selected' : ''}>Armor</option>
            <option value="magic_item"${itemCategory === 'magic_item' ? ' selected' : ''}>Magic Item</option>
            <option value="consumable"${itemCategory === 'consumable' ? ' selected' : ''}>Consumable</option>
            <option value="luck"${itemCategory === 'luck' ? ' selected' : ''}>Luck Token</option>
          </select>
          <select class="sheet-assign-select" aria-label="Assign item to player" title="Assign item to player"></select>
        </div>
    ` : (!isInitiativeSheet && !isDrawingSheet && !isHandoutSheet ? `
        <div class="note-assign-bar">
          <select class="sheet-assign-select" aria-label="Assign note to player" title="Assign note to player"></select>
        </div>
    ` : '');

    const itemFooterHtml = isItemSheet ? `
        <div class="item-sheet-footer">
          <button type="button" class="footer-action-btn item-icon-pick-btn btn-choose-item-icon" title="Choose icon for this item">
            <span class="item-icon-preview" style="display:inline-flex;">${getGameIconSvg(itemIconInit)}</span>
            <span>Icon</span>
          </button>
          <button type="button" class="footer-action-btn btn-create-item-token">Create Token</button>
        </div>
    ` : '';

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
        <div class="bar-title-plate">${escapeHtml(noteTitle)}</div>

        <div class="bar-btn-group">
          <button type="button" class="bar-btn btn-shade" title="Shade / Unshade" aria-label="Shade sheet">▲</button>
          <button type="button" class="bar-btn btn-min" title="Minimize" aria-label="Minimize sheet">—</button>
          <button type="button" class="bar-btn btn-max" title="Maximize" aria-label="Maximize sheet">□</button>
        </div>
      </div>

      <div class="paper-body" style="display:flex; flex-direction:column;">
        ${isInitiativeSheet ? bodyInnerHtml : (isDrawingSheet ? `
          <div class="drawing-sheet-assign-wrap">
            <select class="sheet-assign-select" aria-label="Assign drawing to player" title="Assign drawing to player"></select>
          </div>
          <div class="drawing-sheet-actions">
            <button type="button" class="drawing-sheet-btn btn-draw-undo" title="Undo your last stroke (Ctrl/Cmd+Z)" aria-label="Undo stroke" disabled>↶</button>
            <button type="button" class="drawing-sheet-btn btn-draw-redo" title="Redo your stroke (Ctrl/Cmd+Shift+Z)" aria-label="Redo stroke" disabled>↷</button>
            <button type="button" class="drawing-sheet-btn btn-draw-clear" style="width:auto; padding:0 7px; font-size:0.68rem; text-transform:uppercase;" title="Clear entire drawing canvas" aria-label="Clear drawing canvas" disabled>Clear</button>
          </div>
          <canvas class="drawing-sheet-canvas" width="1540" height="1124"></canvas>
        ` : (isHandoutSheet ? `
          <div class="handout-toolbar">
            <div style="display:flex; align-items:center; gap:0.35rem;">
              <button type="button" class="footer-action-btn btn-handout-upload" style="flex:0 0 auto; padding:2px 10px;">Upload Image</button>
              <button type="button" class="footer-action-btn btn-handout-orient" style="flex:0 0 auto; padding:2px 8px;" title="Toggle Portrait / Landscape">Landscape</button>
              <input type="file" class="handout-file-input" accept="image/*" style="display:none;" />
            </div>
            <select class="sheet-assign-select" aria-label="Assign handout to player" title="Assign handout to player"></select>
          </div>
          <div class="handout-image-stage">
            <img class="handout-image-preview" alt="Handout image" />
            <div class="handout-empty-prompt">Click "Upload Image" or drop an image file here</div>
          </div>
        ` : `${itemHeaderHtml}<textarea class="blank-paper-area" style="flex:1;" placeholder="Write or sketch notes here..."></textarea>${itemFooterHtml}`))}
      </div>
      ${isHandoutSheet ? `<div class="handout-resize-handle" title="Drag to resize handout (hold Shift for free aspect)" aria-label="Resize handout"></div>` : ''}
    `;

    if (!noteData) {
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

    const textarea = newSheet.querySelector('.blank-paper-area');
    if (textarea) {
      if (noteData && typeof noteData.content === 'string') {
        textarea.value = noteData.content;
      } else if (!noteData) {
        textarea.focus();
      }
      textarea.addEventListener('input', () => {
        scheduleAutoSave();
      });
    }

    if (isDrawingSheet) {
      const drawCanvas = newSheet.querySelector('.drawing-sheet-canvas');
      const btnDrawUndo = newSheet.querySelector('.btn-draw-undo');
      const btnDrawRedo = newSheet.querySelector('.btn-draw-redo');
      const btnDrawClear = newSheet.querySelector('.btn-draw-clear');
      const LOGICAL_W = 770;
      const LOGICAL_H = 562;
      const DPR_SCALE = 2;
      let strokes = Array.isArray(noteData && noteData.strokes)
        ? noteData.strokes.filter(s => s && s.id && Array.isArray(s.points) && s.points.length > 0).map(s => ({
            id: String(s.id),
            ownerId: String(s.ownerId || ''),
            color: String(s.color || '#38145c'),
            points: s.points.map(pt => [Number(pt[0]) || 0, Number(pt[1]) || 0])
          }))
        : [];
      const redoStack = [];
      const liveRemoteStrokes = new Map();
      let activeStroke = null;
      let activePointerId = null;
      let lastSentIdx = 0;
      let lastDrawStreamTs = 0;

      const syncUndoRedoButtons = () => {
        const hasMine = strokes.some(s => s.ownerId === S.localOwnerId);
        if (btnDrawUndo) btnDrawUndo.disabled = !hasMine;
        if (btnDrawRedo) btnDrawRedo.disabled = redoStack.length === 0;
        if (btnDrawClear) btnDrawClear.disabled = strokes.length === 0 && liveRemoteStrokes.size === 0 && !activeStroke;
      };

      const drawSingleStroke = (ctx, st) => {
        if (!st || !Array.isArray(st.points) || st.points.length === 0) return;
        const pts = st.points;
        ctx.save();
        ctx.strokeStyle = st.color || '#38145c';
        ctx.fillStyle = st.color || '#38145c';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (pts.length === 1) {
          ctx.beginPath();
          ctx.arc(pts[0][0], pts[0][1], 1.8, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(pts[0][0], pts[0][1]);
          for (let i = 1; i < pts.length - 1; i++) {
            const mx = (pts[i][0] + pts[i + 1][0]) * 0.5;
            const my = (pts[i][1] + pts[i + 1][1]) * 0.5;
            ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
          }
          const last = pts[pts.length - 1];
          ctx.lineTo(last[0], last[1]);
          ctx.stroke();
        }
        ctx.restore();
      };

      const redrawDrawingCanvas = () => {
        if (!drawCanvas) return;
        const ctx = drawCanvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(DPR_SCALE, 0, 0, DPR_SCALE, 0, 0);
        ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
        strokes.forEach(st => drawSingleStroke(ctx, st));
        liveRemoteStrokes.forEach(st => drawSingleStroke(ctx, st));
        if (activeStroke) drawSingleStroke(ctx, activeStroke);
      };

      const clientToCanvasPt = (clientX, clientY) => {
        const r = drawCanvas.getBoundingClientRect();
        const x = Math.max(0, Math.min(LOGICAL_W, ((clientX - r.left) / Math.max(1, r.width)) * LOGICAL_W));
        const y = Math.max(0, Math.min(LOGICAL_H, ((clientY - r.top) / Math.max(1, r.height)) * LOGICAL_H));
        return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
      };

      const streamStrokeUpdate = (st, done = false) => {
        if (!window.broadcastP2PDrawEvent) return;
        const sheetKey = getSheetLookupKey(newSheet);
        if (!sheetKey) return;
        if (done) {
          window.broadcastP2PDrawEvent({
            type: 'DRAW_STROKE',
            sheetKey,
            strokeId: st.id,
            ownerId: st.ownerId,
            color: st.color,
            points: st.points,
            replace: true,
            done: true
          });
        } else {
          const chunk = st.points.slice(lastSentIdx);
          if (chunk.length === 0) return;
          lastSentIdx = st.points.length;
          window.broadcastP2PDrawEvent({
            type: 'DRAW_STROKE',
            sheetKey,
            strokeId: st.id,
            ownerId: st.ownerId,
            color: st.color,
            points: chunk,
            replace: false,
            done: false
          });
        }
      };

      const performDrawUndo = () => {
        for (let i = strokes.length - 1; i >= 0; i--) {
          if (strokes[i].ownerId === S.localOwnerId) {
            const removed = strokes.splice(i, 1)[0];
            redoStack.push(removed);
            redrawDrawingCanvas();
            syncUndoRedoButtons();
            if (window.broadcastP2PDrawEvent) {
              window.broadcastP2PDrawEvent({
                type: 'DRAW_UNDO',
                sheetKey: getSheetLookupKey(newSheet),
                strokeId: removed.id
              });
            }
            scheduleAutoSave();
            return true;
          }
        }
        return false;
      };

      const performDrawRedo = () => {
        if (redoStack.length === 0) return false;
        const restored = redoStack.pop();
        if (!strokes.some(s => s.id === restored.id)) {
          strokes.push(restored);
        }
        redrawDrawingCanvas();
        syncUndoRedoButtons();
        if (window.broadcastP2PDrawEvent) {
          window.broadcastP2PDrawEvent({
            type: 'DRAW_REDO',
            sheetKey: getSheetLookupKey(newSheet),
            stroke: restored
          });
        }
        scheduleAutoSave();
        return true;
      };

      if (btnDrawUndo) {
        btnDrawUndo.addEventListener('pointerdown', (e) => e.stopPropagation());
        btnDrawUndo.addEventListener('click', (e) => {
          e.stopPropagation();
          performDrawUndo();
        });
      }
      if (btnDrawRedo) {
        btnDrawRedo.addEventListener('pointerdown', (e) => e.stopPropagation());
        btnDrawRedo.addEventListener('click', (e) => {
          e.stopPropagation();
          performDrawRedo();
        });
      }
      if (btnDrawClear) {
        btnDrawClear.addEventListener('pointerdown', (e) => e.stopPropagation());
        btnDrawClear.addEventListener('click', (e) => {
          e.stopPropagation();
          strokes.length = 0;
          redoStack.length = 0;
          liveRemoteStrokes.clear();
          activeStroke = null;
          activePointerId = null;
          redrawDrawingCanvas();
          syncUndoRedoButtons();
          if (window.broadcastP2PDrawEvent) {
            window.broadcastP2PDrawEvent({
              type: 'DRAW_CLEAR',
              sheetKey: getSheetLookupKey(newSheet)
            });
          }
          scheduleAutoSave();
        });
      }

      if (drawCanvas) {
        drawCanvas.addEventListener('pointerdown', (e) => {
          if (e.button !== 0 || e.altKey || e.metaKey || e.ctrlKey) return;
          if (S.currentUserRole === 'observer') return;
          e.stopPropagation();
          document.querySelectorAll('.letter-paper-sheet').forEach(el => el.classList.remove('is-selected'));
          newSheet.classList.add('is-selected');
          const pt = clientToCanvasPt(e.clientX, e.clientY);
          activePointerId = e.pointerId;
          activeStroke = {
            id: `stk-${S.localOwnerId}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            ownerId: S.localOwnerId,
            color: getLocalOwnerColor(),
            points: [pt]
          };
          redoStack.length = 0;
          lastSentIdx = 0;
          lastDrawStreamTs = performance.now();
          try { drawCanvas.setPointerCapture(e.pointerId); } catch (_) {}
          redrawDrawingCanvas();
          syncUndoRedoButtons();
          streamStrokeUpdate(activeStroke, false);
        });

        drawCanvas.addEventListener('pointermove', (e) => {
          if (!activeStroke || e.pointerId !== activePointerId) return;
          e.stopPropagation();
          const pt = clientToCanvasPt(e.clientX, e.clientY);
          const prev = activeStroke.points[activeStroke.points.length - 1];
          if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) >= 1.5) {
            activeStroke.points.push(pt);
            redrawDrawingCanvas();
            const now = performance.now();
            if (now - lastDrawStreamTs >= 33) {
              lastDrawStreamTs = now;
              streamStrokeUpdate(activeStroke, false);
            }
          }
        });

        const finishLocalStroke = (e) => {
          if (!activeStroke || (e && e.pointerId !== activePointerId)) return;
          const finished = activeStroke;
          activeStroke = null;
          activePointerId = null;
          if (e) { try { drawCanvas.releasePointerCapture(e.pointerId); } catch (_) {} }
          strokes.push(finished);
          redrawDrawingCanvas();
          syncUndoRedoButtons();
          streamStrokeUpdate(finished, true);
          scheduleAutoSave();
        };

        drawCanvas.addEventListener('pointerup', finishLocalStroke);
        drawCanvas.addEventListener('pointercancel', finishLocalStroke);
      }

      newSheet._performDrawUndo = performDrawUndo;
      newSheet._performDrawRedo = performDrawRedo;
      newSheet._getDrawingStrokes = () => strokes.map(s => ({
        id: s.id,
        ownerId: s.ownerId,
        color: s.color,
        points: s.points
      }));
      newSheet._applyDrawingStrokes = (incoming) => {
        if (!Array.isArray(incoming)) return;
        strokes = incoming
          .filter(s => s && s.id && Array.isArray(s.points) && s.points.length > 0)
          .map(s => ({
            id: String(s.id),
            ownerId: String(s.ownerId || ''),
            color: String(s.color || '#38145c'),
            points: s.points.map(pt => [Number(pt[0]) || 0, Number(pt[1]) || 0])
          }));
        redrawDrawingCanvas();
        syncUndoRedoButtons();
      };
      newSheet._receiveDrawingEvent = (ev) => {
        if (!ev) return;
        if (ev.type === 'DRAW_STROKE' && ev.strokeId && Array.isArray(ev.points)) {
          const pts = ev.points.map(pt => [Number(pt[0]) || 0, Number(pt[1]) || 0]);
          if (ev.done) {
            liveRemoteStrokes.delete(ev.strokeId);
            const idx = strokes.findIndex(s => s.id === ev.strokeId);
            const full = {
              id: String(ev.strokeId),
              ownerId: String(ev.ownerId || ''),
              color: String(ev.color || '#38145c'),
              points: pts
            };
            if (idx >= 0) strokes[idx] = full;
            else strokes.push(full);
          } else {
            let cur = liveRemoteStrokes.get(ev.strokeId);
            if (!cur || ev.replace) {
              cur = {
                id: String(ev.strokeId),
                ownerId: String(ev.ownerId || ''),
                color: String(ev.color || '#38145c'),
                points: pts
              };
              liveRemoteStrokes.set(ev.strokeId, cur);
            } else {
              cur.points.push(...pts);
            }
          }
          redrawDrawingCanvas();
          syncUndoRedoButtons();
        } else if (ev.type === 'DRAW_UNDO' && ev.strokeId) {
          liveRemoteStrokes.delete(ev.strokeId);
          strokes = strokes.filter(s => s.id !== ev.strokeId);
          redrawDrawingCanvas();
          syncUndoRedoButtons();
        } else if (ev.type === 'DRAW_CLEAR') {
          strokes.length = 0;
          redoStack.length = 0;
          liveRemoteStrokes.clear();
          redrawDrawingCanvas();
          syncUndoRedoButtons();
        } else if (ev.type === 'DRAW_REDO' && ev.stroke && ev.stroke.id) {
          if (!strokes.some(s => s.id === ev.stroke.id)) {
            strokes.push({
              id: String(ev.stroke.id),
              ownerId: String(ev.stroke.ownerId || ''),
              color: String(ev.stroke.color || '#38145c'),
              points: Array.isArray(ev.stroke.points) ? ev.stroke.points.map(pt => [Number(pt[0]) || 0, Number(pt[1]) || 0]) : []
            });
          }
          redrawDrawingCanvas();
          syncUndoRedoButtons();
        }
      };

      redrawDrawingCanvas();
      syncUndoRedoButtons();
    }

    if (isHandoutSheet) {
      const uploadBtn = newSheet.querySelector('.btn-handout-upload');
      const fileInput = newSheet.querySelector('.handout-file-input');
      const stageEl = newSheet.querySelector('.handout-image-stage');
      const imgEl = newSheet.querySelector('.handout-image-preview');
      const emptyEl = newSheet.querySelector('.handout-empty-prompt');
      const resizeHandle = newSheet.querySelector('.handout-resize-handle');
      const HANDOUT_TITLE_H = 28;
      let currentImageData = '';
      let handoutAspect = (noteData && Number(noteData.imageAspect) > 0.1) ? Number(noteData.imageAspect) : 0;
      let customWidth = (noteData && Number(noteData.customWidth) >= 160) ? Math.round(Number(noteData.customWidth)) : null;
      let customHeight = (noteData && Number(noteData.customHeight) >= 140) ? Math.round(Number(noteData.customHeight)) : null;

      const applyHandoutDimensions = (w, h, refitIfLifted = false) => {
        const nextW = Math.max(160, Math.min(1400, Math.round(w)));
        const nextH = Math.max(140, Math.min(1200, Math.round(h)));
        customWidth = nextW;
        customHeight = nextH;
        newSheet.style.width = `${nextW}px`;
        newSheet.style.height = `${nextH}px`;
        newSheet.dataset.handoutW = String(nextW);
        newSheet.dataset.handoutH = String(nextH);
        if (handoutAspect > 0) newSheet.dataset.handoutAspect = String(Number(handoutAspect.toFixed(4)));
        if (refitIfLifted && newSheet.classList.contains('is-lifted') && window.liftItemToInspection) {
          window.liftItemToInspection(newSheet, true);
        }
        if (window.refreshMinimap) window.refreshMinimap();
      };

      const fitHandoutToImageRatio = (natW, natH) => {
        if (!natW || !natH) return;
        const ratio = natW / natH;
        handoutAspect = ratio;
        newSheet.dataset.handoutAspect = String(Number(ratio.toFixed(4)));
        const maxLongBody = 680;
        let bodyW, bodyH;
        if (ratio >= 1) {
          bodyW = Math.min(maxLongBody, Math.max(280, natW));
          bodyH = Math.max(140, Math.round(bodyW / ratio));
        } else {
          bodyH = Math.min(maxLongBody, Math.max(240, natH));
          bodyW = Math.max(160, Math.round(bodyH * ratio));
        }
        newSheet.classList.toggle('is-portrait', bodyH > bodyW);
        applyHandoutDimensions(bodyW, bodyH + HANDOUT_TITLE_H, true);
      };

      if (customWidth && customHeight) {
        applyHandoutDimensions(customWidth, customHeight, false);
      }

      const applyHandoutImage = (dataUrl, autoFit = false) => {
        const safe = (typeof dataUrl === 'string' && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(dataUrl)) ? dataUrl : '';
        currentImageData = safe;
        newSheet.classList.toggle('has-handout-image', !!safe);
        if (imgEl) {
          if (safe) {
            imgEl.onload = () => {
              if (imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
                handoutAspect = imgEl.naturalWidth / imgEl.naturalHeight;
                newSheet.dataset.handoutAspect = String(Number(handoutAspect.toFixed(4)));
                if (autoFit || (!customWidth && !customHeight)) {
                  fitHandoutToImageRatio(imgEl.naturalWidth, imgEl.naturalHeight);
                  scheduleAutoSave();
                }
              }
            };
            imgEl.src = safe;
            imgEl.classList.add('has-image');
          } else {
            imgEl.onload = null;
            imgEl.removeAttribute('src');
            imgEl.classList.remove('has-image');
          }
        }
        if (emptyEl) emptyEl.style.display = safe ? 'none' : 'block';
        if (uploadBtn) uploadBtn.textContent = safe ? 'Replace Image' : 'Upload Image';
      };

      if (resizeHandle) {
        let hResize = null;
        resizeHandle.addEventListener('pointerdown', (e) => {
          if (e.button !== 0 || e.altKey) return;
          e.stopPropagation();
          e.preventDefault();
          const curW = customWidth || newSheet.offsetWidth || 770;
          const curH = customHeight || newSheet.offsetHeight || 595;
          hResize = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            startW: curW,
            startH: curH,
            aspect: handoutAspect > 0 ? handoutAspect : (curW / Math.max(100, curH - HANDOUT_TITLE_H))
          };
          window._isDraggingSheet = true;
          try { resizeHandle.setPointerCapture(e.pointerId); } catch (_) {}
        });
        window.addEventListener('pointermove', (e) => {
          if (!hResize || e.pointerId !== hResize.pointerId) return;
          const tf = window.getTabletopTransform ? window.getTabletopTransform() : { scale: 1, inspectScale: 1 };
          const sc = newSheet.classList.contains('is-lifted') ? (tf.inspectScale || 1) : (tf.scale || 1);
          const dx = (e.clientX - hResize.startX) / sc;
          const dy = (e.clientY - hResize.startY) / sc;
          let nextW = Math.max(160, Math.min(1400, Math.round(hResize.startW + dx)));
          let nextH;
          if (!e.shiftKey && hResize.aspect > 0) {
            const bodyH = Math.max(112, Math.round(nextW / hResize.aspect));
            nextH = Math.max(140, Math.min(1200, bodyH + HANDOUT_TITLE_H));
            nextW = Math.max(160, Math.min(1400, Math.round((nextH - HANDOUT_TITLE_H) * hResize.aspect)));
          } else {
            nextH = Math.max(140, Math.min(1200, Math.round(hResize.startH + dy)));
          }
          applyHandoutDimensions(nextW, nextH, false);
        });
        const finishHResize = (e) => {
          if (!hResize || (e && e.pointerId !== hResize.pointerId)) return;
          const pid = hResize.pointerId;
          hResize = null;
          window._isDraggingSheet = false;
          window._suppressTableClickUntil = performance.now() + 250;
          try { resizeHandle.releasePointerCapture(pid); } catch (_) {}
          if (newSheet.classList.contains('is-lifted') && window.liftItemToInspection) {
            window.liftItemToInspection(newSheet, true);
          }
          if (window.refreshMinimap) window.refreshMinimap();
          scheduleAutoSave();
        };
        window.addEventListener('pointerup', finishHResize);
        window.addEventListener('pointercancel', finishHResize);
        window.addEventListener('blur', () => finishHResize(null));
      }

      const handleHandoutImageFile = (file) => {
        if (!file || !file.type || !file.type.startsWith('image/')) return;
        const reader = new FileReader();
        reader.onload = () => {
          const rawUrl = reader.result;
          const probe = new Image();
          probe.onload = () => {
            const maxDim = 1200;
            const scale = Math.min(1, maxDim / Math.max(probe.width || 1, probe.height || 1));
            const w = Math.max(1, Math.round((probe.width || 1) * scale));
            const h = Math.max(1, Math.round((probe.height || 1) * scale));
            const c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            const ctx = c.getContext('2d');
            if (ctx) {
              ctx.drawImage(probe, 0, 0, w, h);
              let out = '';
              try { out = c.toDataURL('image/webp', 0.84); } catch (_) {}
              if (!out || !out.startsWith('data:image/webp')) {
                try { out = c.toDataURL('image/jpeg', 0.84); } catch (_) {}
              }
              applyHandoutImage(out || rawUrl, true);
              fitHandoutToImageRatio(w, h);
              scheduleAutoSave();
            }
          };
          probe.src = rawUrl;
        };
        reader.readAsDataURL(file);
      };

      if (uploadBtn && fileInput) {
        uploadBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
        uploadBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          fileInput.value = '';
          fileInput.click();
        });
        fileInput.addEventListener('change', () => {
          const f = fileInput.files && fileInput.files[0];
          if (f) handleHandoutImageFile(f);
        });
      }
      if (emptyEl && fileInput) {
        emptyEl.addEventListener('pointerdown', (e) => e.stopPropagation());
        emptyEl.addEventListener('click', (e) => {
          e.stopPropagation();
          fileInput.value = '';
          fileInput.click();
        });
      }
      if (stageEl) {
        stageEl.addEventListener('dragover', (e) => {
          e.preventDefault();
          e.stopPropagation();
          stageEl.classList.add('is-drop-hover');
        });
        stageEl.addEventListener('dragleave', () => {
          stageEl.classList.remove('is-drop-hover');
        });
        stageEl.addEventListener('drop', (e) => {
          e.preventDefault();
          e.stopPropagation();
          stageEl.classList.remove('is-drop-hover');
          const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
          if (f) handleHandoutImageFile(f);
        });
      }

      const orientBtn = newSheet.querySelector('.btn-handout-orient');
      const initHandoutPortrait = !!(noteData && noteData.isPortrait);
      newSheet.classList.toggle('is-portrait', initHandoutPortrait);
      if (orientBtn) {
        orientBtn.textContent = initHandoutPortrait ? 'Portrait' : 'Landscape';
        orientBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
        orientBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const nowP = newSheet.classList.toggle('is-portrait');
          orientBtn.textContent = nowP ? 'Portrait' : 'Landscape';
          if (newSheet.classList.contains('is-lifted') && window.liftItemToInspection) {
            window.liftItemToInspection(newSheet, true);
          }
          if (window.refreshMinimap) window.refreshMinimap();
          scheduleAutoSave();
        });
      }

      newSheet._getHandoutImage = () => currentImageData;
      newSheet._applyHandoutImage = (dataUrl, autoFit = false) => applyHandoutImage(dataUrl, autoFit);
      newSheet._getHandoutDims = () => ({ customWidth, customHeight, imageAspect: handoutAspect || undefined });
      newSheet._applyHandoutDims = (w, h, aspect) => {
        if (Number(aspect) > 0.1) handoutAspect = Number(aspect);
        if (Number(w) >= 160 && Number(h) >= 140) applyHandoutDimensions(Number(w), Number(h), false);
      };
      applyHandoutImage(noteData && noteData.imageData ? noteData.imageData : '', false);
    }

    if (isInitiativeSheet) {
      const spawnMapTokBtn = newSheet.querySelector('.btn-init-spawn-map-tokens');
      if (spawnMapTokBtn) {
        spawnMapTokBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
        spawnMapTokBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const onMapStandees = S.standees.filter(st => st && st.mapId);
          if (onMapStandees.length === 0) {
            const feed = document.getElementById('feed');
            if (feed) {
              const entry = document.createElement('div');
              entry.className = 'feed-entry';
              entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">No standees are currently placed on a map.</span>`;
              feed.appendChild(entry);
              feed.scrollTop = feed.scrollHeight;
            }
            return;
          }
          const sLeft = parseFloat(newSheet.style.left) || 1110;
          const sTop = parseFloat(newSheet.style.top) || 1650;
          const invDeg = (360 - ((S.currentViewRotation % 360 + 360) % 360)) % 360;
          onMapStandees.forEach((st, idx) => {
            resolveStandeeAppearance(st);
            const col = idx % 8;
            const row = Math.floor(idx / 8);
            const vx = sLeft + 55 + col * 92;
            const vy = sTop + 145 + row * 72;
            const wp = rotatePointCW(vx, vy, WORLD_SIZE / 2, WORLD_SIZE / 2, invDeg);
            createTableToken({
              label: st.name || 'Standee',
              iconId: resolveIconId(st.iconId || 'cowled'),
              color: st.customColor || st.ownerColor || getLocalOwnerColor(),
              sizeMult: 0.5,
              category: 'standee',
              initSheetId: noteId,
              initU: 55 + col * 92,
              initV: 145 + row * 72,
              x: wp.x,
              y: wp.y
            });
          });
          const feed = document.getElementById('feed');
          if (feed) {
            const entry = document.createElement('div');
            entry.className = 'feed-entry';
            entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">Created ${onMapStandees.length} initiative token${onMapStandees.length > 1 ? 's' : ''} for standees on the map.</span>`;
            feed.appendChild(entry);
            feed.scrollTop = feed.scrollHeight;
          }
        });
      }
      renderInitiativeBoardClocks();
    }

    if (isItemSheet) {
      const nameInput = newSheet.querySelector('.item-name-input');
      const catSelect = newSheet.querySelector('.item-cat-select');
      const tokenBtn = newSheet.querySelector('.btn-create-item-token');
      const iconPickBtn = newSheet.querySelector('.btn-choose-item-icon');
      const iconPreview = newSheet.querySelector('.item-icon-preview');
      const titlePlate = newSheet.querySelector('.bar-title-plate');
      let customIconChosen = !!(noteData && noteData.itemIcon);

      const setSheetIcon = (icId) => {
        const resolved = resolveIconId(icId);
        newSheet.dataset.itemIcon = resolved;
        if (iconPreview) iconPreview.innerHTML = getGameIconSvg(resolved);
      };

      if (nameInput) {
        nameInput.addEventListener('input', () => {
          const nm = nameInput.value.trim() || 'Item';
          if (titlePlate) titlePlate.textContent = nm;
          newSheet.setAttribute('aria-label', nm);
          let syncedTokens = false;
          S.tableTokens.forEach(tk => {
            if (tk.sourceNoteId === noteId) {
              tk.label = nm;
              syncedTokens = true;
              if (S.activeEntityPopup && S.activeEntityPopup.kind === 'table-token' && S.activeEntityPopup.id === tk.id) {
                S.activeEntityPopup.title = `${nm} — Token`;
                if (entityPopupTitle) entityPopupTitle.textContent = S.activeEntityPopup.title;
              }
            }
          });
          if (syncedTokens) renderTableTokens();
          scheduleAutoSave();
        });
      }
      if (catSelect) {
        catSelect.addEventListener('change', () => {
          if (!customIconChosen) {
            setSheetIcon(ITEM_CATEGORY_ICONS[catSelect.value] || 'chest');
          }
          scheduleAutoSave();
        });
      }
      if (iconPickBtn) {
        iconPickBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const cat = catSelect ? catSelect.value : 'treasure';
          openIconChooserModal({
            title: `Choose Icon — ${(nameInput && nameInput.value.trim()) || 'Item'}`,
            context: cat,
            currentIcon: newSheet.dataset.itemIcon || ITEM_CATEGORY_ICONS[cat] || 'chest',
            onSelect: (icId) => {
              customIconChosen = true;
              setSheetIcon(icId);
              scheduleAutoSave();
            }
          });
        });
      }
      if (tokenBtn) {
        tokenBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const cat = catSelect ? catSelect.value : 'treasure';
          const label = (nameInput && nameInput.value.trim()) || (titlePlate && titlePlate.textContent.trim()) || 'Item';
          const iconId = newSheet.dataset.itemIcon || ITEM_CATEGORY_ICONS[cat] || 'chest';
          let tx = 1500, ty = 2460;
          if (newSheet._getWindowMeta) {
            const meta = newSheet._getWindowMeta();
            if (Number.isFinite(meta.left) && Number.isFinite(meta.top)) {
              tx = meta.left + 297;
              ty = meta.top - 36;
            }
          }
          const assignedId = newSheet.dataset.assignedTo || null;
          const assignedName = newSheet.dataset.assignedName || '';
          const created = createTableToken({
            label,
            iconId,
            category: cat,
            color: assignedId ? getActorColorById(assignedId) : getLocalOwnerColor(),
            assignedTo: assignedId,
            assignedName: assignedName,
            sourceNoteId: noteId,
            x: tx,
            y: ty
          });
          const feed = document.getElementById('feed');
          if (feed && created) {
            const entry = document.createElement('div');
            entry.className = 'feed-entry';
            entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">Created tabletop token for "${escapeHtml(label)}".</span>`;
            feed.appendChild(entry);
          }
        });
      }
    }

    if (noteData && newSheet._applyWindowMeta) {
      newSheet._applyWindowMeta(noteData);
    }

    if (window.refreshMinimap) window.refreshMinimap();

    if (!noteData || noteData._isNewRef) {
      const feed = document.getElementById('feed');
      const entry = document.createElement('div');
      entry.className = 'feed-entry';
      entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">${noteData && noteData._isNewRef ? `New reference card "${escapeHtml(noteTitle)}" placed on table.` : 'New blank paper sheet placed on table.'}</span>`;
      feed.appendChild(entry);
      scheduleAutoSave();
    }

    return newSheet;
  }

  if (btnCreatePaper) {
    btnCreatePaper.addEventListener('click', () => {
      spawnNoteSheet(null);
    });
  }

  if (btnCreateDrawing) {
    btnCreateDrawing.addEventListener('click', () => {
      spawnNoteSheet({
        _isNewRef: true,
        kind: 'drawing',
        sharedWithAll: true,
        strokes: []
      });
    });
  }

  if (btnCreateHandout) {
    btnCreateHandout.addEventListener('click', () => {
      spawnNoteSheet({
        _isNewRef: true,
        kind: 'handout',
        sharedWithAll: true,
        imageData: ''
      });
    });
  }

  document.addEventListener('keydown', (e) => {
    if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
    const activeTag = document.activeElement && document.activeElement.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || (document.activeElement && document.activeElement.isContentEditable)) return;
    const tf = window.getTabletopTransform ? window.getTabletopTransform() : {};
    let targetDrawing = (tf.activeLiftedItem && tf.activeLiftedItem.classList.contains('drawing-sheet'))
      ? tf.activeLiftedItem
      : document.querySelector('.letter-paper-sheet.drawing-sheet.is-selected');
    if (!targetDrawing || !targetDrawing.isConnected) return;
    const handled = e.shiftKey
      ? (targetDrawing._performDrawRedo && targetDrawing._performDrawRedo())
      : (targetDrawing._performDrawUndo && targetDrawing._performDrawUndo());
    if (handled) e.preventDefault();
  });

  const refPopoverEl = document.getElementById('ref-popover');
  const btnRefLuck = document.getElementById('btn-ref-luck');
  const btnRefDeathStamp = document.getElementById('btn-ref-death-stamp');
  const deathStampBanner = document.getElementById('death-stamp-banner');
  const btnDeathStampCancel = document.getElementById('btn-death-stamp-cancel');
  let activeStampType = 'dead';
  let deathStampMode = false;

  function setDeathStampMode(active, stampType = 'dead') {
    deathStampMode = !!active;
    activeStampType = (typeof stampType === 'string' && PAPER_STAMPS[stampType]) ? stampType : 'dead';
    const def = PAPER_STAMPS[activeStampType] || PAPER_STAMPS.dead;
    document.body.classList.toggle('is-death-stamp-mode', deathStampMode);
    document.body.dataset.stampType = deathStampMode ? def.id : '';
    document.body.dataset.stampColor = deathStampMode ? (def.color || '#ff1a1a') : '';
    if (deathStampBanner) {
      deathStampBanner.hidden = !deathStampMode;
      const msgSpan = deathStampBanner.querySelector('span');
      if (msgSpan) msgSpan.textContent = `${def.label} STAMP ARMED — Click any paper to stamp (Shift+click for multiple, Esc to cancel)`;
    }
    if (btnRefDeathStamp) btnRefDeathStamp.classList.toggle('is-active', deathStampMode && activeStampType === 'dead');
    if (window.refreshLocalHandCursor) window.refreshLocalHandCursor();
  }
  window.armPaperStamp = (stampType = 'dead') => setDeathStampMode(true, stampType);

  if (btnRefDeathStamp) {
    btnRefDeathStamp.addEventListener('click', () => {
      setDeathStampMode(!deathStampMode);
      if (refPopoverEl && refPopoverEl.hidePopover) {
        try { refPopoverEl.hidePopover(); } catch (_) {}
      }
    });
  }
  if (btnDeathStampCancel) {
    btnDeathStampCancel.addEventListener('click', (e) => {
      e.stopPropagation();
      setDeathStampMode(false);
    });
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && deathStampMode) {
      setDeathStampMode(false);
    }
  });
  let suppressDeathStampClickUntil = 0;
  let stampAudioCtx = null;
  function playRubberStampSound() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!stampAudioCtx) stampAudioCtx = new Ctx();
      if (stampAudioCtx.state === 'suspended') stampAudioCtx.resume();
      const now = stampAudioCtx.currentTime;

      // Low rubber-pad thump
      const osc = stampAudioCtx.createOscillator();
      const oscGain = stampAudioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.085);
      oscGain.gain.setValueAtTime(0.45, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(oscGain);
      oscGain.connect(stampAudioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.12);

      // Crisp paper-impact smack noise burst
      const bufLen = Math.floor(stampAudioCtx.sampleRate * 0.065);
      const buf = stampAudioCtx.createBuffer(1, bufLen, stampAudioCtx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.28));
      }
      const noise = stampAudioCtx.createBufferSource();
      noise.buffer = buf;
      const bp = stampAudioCtx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(920, now);
      bp.Q.setValueAtTime(1.1, now);
      const nGain = stampAudioCtx.createGain();
      nGain.gain.setValueAtTime(0.5, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(stampAudioCtx.destination);
      noise.start(now);
    } catch (_) {}
  }

  document.addEventListener('click', (e) => {
    if (performance.now() < suppressDeathStampClickUntil) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    }
  }, { capture: true });

  document.addEventListener('pointerdown', (e) => {
    if (!deathStampMode || e.button !== 0) return;
    if (e.target.closest('#death-stamp-banner, #btn-ref-death-stamp, .paper-title-bar')) return;
    const targetSheet = e.target.closest('.letter-paper-sheet:not(#person-sheet):not(.gm-player-sheet)');
    if (!targetSheet || targetSheet.classList.contains('is-minimized') || targetSheet.classList.contains('is-shaded')) return;
    suppressDeathStampClickUntil = performance.now() + 450;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    const bodyEl = targetSheet.querySelector('.paper-body');
    if (!bodyEl) return;
    const rect = bodyEl.getBoundingClientRect();
    const xPct = Math.max(12, Math.min(88, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100));
    const yPct = Math.max(10, Math.min(90, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100));
    const mag = 6 + Math.random() * 30;
    const angle = Math.round((Math.random() < 0.5 ? -mag : mag) * 10) / 10;
    const stampDef = PAPER_STAMPS[activeStampType] || PAPER_STAMPS.dead;
    const newStamp = {
      type: stampDef.id,
      x: Math.round(xPct * 10) / 10,
      y: Math.round(yPct * 10) / 10,
      angle,
      _justStamped: true
    };
    if (targetSheet._addStamp) {
      targetSheet._addStamp(newStamp);
    }
    const charObj = targetSheet.dataset.charId ? S.characters.find(c => c.id === targetSheet.dataset.charId) : null;
    if (charObj) {
      charObj.deathStamps = targetSheet._getStamps ? targetSheet._getStamps() : [];
      renderCharacterSheet(charObj);
    }
    playRubberStampSound();
    targetSheet.classList.remove('is-stamp-shaking');
    void targetSheet.offsetWidth;
    targetSheet.classList.add('is-stamp-shaking');
    setTimeout(() => { if (targetSheet.isConnected) targetSheet.classList.remove('is-stamp-shaking'); }, 280);
    scheduleAutoSave();
    const feed = document.getElementById('feed');
    if (feed) {
      const titlePlate = targetSheet.querySelector('.bar-title-plate');
      const sheetName = (charObj && charObj.values && charObj.values['fld-name'])
        || (titlePlate ? titlePlate.innerText.trim() : '')
        || 'Paper';
      const entry = document.createElement('div');
      entry.className = 'feed-entry';
      entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">Stamped <strong>${escapeHtml(stampDef.label)}</strong> on <strong>${escapeHtml(sheetName)}</strong>.</span>`;
      feed.appendChild(entry);
      feed.scrollTop = feed.scrollHeight;
    }
    if (!e.shiftKey) setDeathStampMode(false);
    suppressDeathStampClickUntil = performance.now() + 600;
  }, { capture: true });
  const btnRefToken = document.getElementById('btn-ref-token');
  const btnRefStandee = document.getElementById('btn-ref-standee');
  const attachDragMultiple = (window.DarkElf && window.DarkElf.attachDragMultiple)
    ? window.DarkElf.attachDragMultiple
    : ((el, fn) => { if (el) el.addEventListener('click', () => fn(1)); });
  const closeRefPopover = () => {
    if (refPopoverEl && refPopoverEl.hidePopover) {
      try { refPopoverEl.hidePopover(); } catch (_) {}
    }
  };
  if (btnRefToken) {
    attachDragMultiple(btnRefToken, (count) => {
      const n = Math.max(1, Math.min(8, parseInt(count, 10) || 1));
      for (let i = 0; i < n; i++) {
        createTableToken({
          label: 'Token',
          iconId: 'nefertiti',
          color: getLocalOwnerColor()
        });
      }
      closeRefPopover();
    }, { label: 'Token' });
  }
  if (btnRefLuck) {
    attachDragMultiple(btnRefLuck, (count) => {
      const n = Math.max(1, Math.min(8, parseInt(count, 10) || 1));
      for (let i = 0; i < n; i++) {
        createTableToken({
          label: 'Luck',
          iconId: 'luck',
          color: '#5b8db8'
        });
      }
      closeRefPopover();
    }, { label: 'Luck' });
  }
  if (btnRefStandee) {
    attachDragMultiple(btnRefStandee, (count) => {
      const n = Math.max(1, Math.min(8, parseInt(count, 10) || 1));
      for (let i = 0; i < n; i++) {
        createStandeeForCharacter(null, null);
      }
      closeRefPopover();
    }, { label: 'Standee' });
  }


  return { updatePersonSheetControlled, saveAndSyncTemplate, renderCharacterSheet, createNewCharacter, spawnNoteSheet };
};
