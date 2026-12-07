// Entities Engine — Icon Catalog, Action Popup, Standees, Tokens, Multi-Select & Board Anchoring
window.DarkElf = window.DarkElf || { state: {}, dom: {}, fn: {} };
window.DarkElf.initEntities = function(host) {
  const S = host;
  const {
    tableWorld, tabletop, getAllKnownPlayers, syncSheetVisibility, renderFolderTabs,
    rotatePointCW, getSheetBaseDimensions, scheduleAutoSave, getCharacterOwnerLabel,
    isCharacterAssignedToLocal, isAssigneeMatchLocal, getAssignableActors, openCharacterSheetById,
    transferCharacterOwnership, assignSheetToPlayer, renderSettingsRoster,
    isSafeAvatarDataUrl
  } = host;

  // Game-Icons.net CC BY 3.0 Vector Icon Catalog (4,134 icons; Icon #1 = DCC Luck Token)
  const FALLBACK_LUCK_ICON = {
    id: 'luck',
    name: 'Luck Token',
    label: 'Luck Token',
    tags: ['luck', 'money', 'star', 'symbol'],
    major: 'abstract',
    b: '<circle cx="256" cy="256" r="204" fill="none" stroke="currentColor" stroke-width="38"/><path fill="currentColor" d="M256 90l40 110 110 40-110 40-40 110-40-110-110-40 110-40 40-110z"/>'
  };
  const GAME_ICONS_CAT = (window.GAME_ICONS_CATALOG && Array.isArray(window.GAME_ICONS_CATALOG.icons) && window.GAME_ICONS_CATALOG.icons.length)
    ? window.GAME_ICONS_CATALOG
    : { viewBox: '0 0 512 512', majorTags: [{ id: 'abstract', label: 'Abstract', tags: ['abstract'] }], tagLabels: {}, icons: [FALLBACK_LUCK_ICON] };

  const GAME_ICONS = GAME_ICONS_CAT.icons;
  const GAME_ICON_BY_ID = new Map();
  GAME_ICONS.forEach(ic => {
    if (!ic.label) ic.label = ic.name || ic.id;
    GAME_ICON_BY_ID.set(ic.id, ic);
  });

  const LEGACY_ICON_ALIAS = {
    adventurer: 'cowled',
    warrior: 'barbarian',
    wizard: 'wizard-face',
    cleric: 'nun-face',
    thief: 'bandit',
    dwarf: 'dwarf-face',
    elf: 'elf-ear',
    halfling: 'hood',
    dragon: 'dragon-head',
    goblin: 'goblin-head',
    sword: 'broadsword',
    shield: 'edged-shield',
    potion: 'potion-ball',
    door: 'wooden-door',
    trap: 'mantrap',
    coin: 'crown-coin',
    gem: 'gems',
    key: 'skeleton-key',
    book: 'spell-book',
    scroll: 'scroll-unfurled',
    bow: 'bow-arrow',
    axe: 'battle-axe',
    staff: 'wizard-staff',
    skull: 'skull-crossed-bones',
    spider: 'spider-alt',
    rat: 'rat',
    slime: 'slime',
    ghost: 'spectre',
    eye: 'evil-eyes',
    stairs: 'stairs',
    flag: 'banner',
    pillar: 'greek-temple'
  };

  const ICON_CONTEXT_PRESETS = {
    standee: { tags: ['head'], label: 'Head & Face', defaultIcon: 'cowled' },
    weapon: { tags: ['arrow', 'blade'], label: 'Arrow & Spear + Blade, Sword & Knife', defaultIcon: 'broadsword' },
    equipment: { tags: ['tool'], label: 'Tool', defaultIcon: 'rope-coil' },
    treasure: { tags: null, label: null, defaultIcon: 'chest' },
    armor: { tags: ['armor', 'shield'], label: 'Armor & Shield', defaultIcon: 'edged-shield' },
    magic_item: { tags: null, label: null, defaultIcon: 'ring' },
    consumable: { tags: ['bottle'], label: 'Bottle & Potion', defaultIcon: 'potion-ball' },
    luck: { tags: null, label: null, defaultIcon: 'luck' },
    'floor-icon': { tags: null, label: null, defaultIcon: 'wooden-door' },
    token: { tags: null, label: null, defaultIcon: 'luck' }
  };

  function resolveIconId(iconId) {
    if (!iconId) return 'luck';
    if (GAME_ICON_BY_ID.has(iconId)) return iconId;
    const mapped = LEGACY_ICON_ALIAS[iconId];
    if (mapped && GAME_ICON_BY_ID.has(mapped)) return mapped;
    return GAME_ICONS[0] ? GAME_ICONS[0].id : 'luck';
  }

  function getGameIconDef(iconId) {
    return GAME_ICON_BY_ID.get(resolveIconId(iconId)) || GAME_ICONS[0] || FALLBACK_LUCK_ICON;
  }

  function getGameIconSvg(iconId, className = '') {
    const def = getGameIconDef(iconId);
    const clsAttr = className ? ` class="${className}"` : '';
    const vb = GAME_ICONS_CAT.viewBox || '0 0 512 512';
    return `<svg${clsAttr} viewBox="${vb}" fill="currentColor" aria-hidden="true">${def.b || ''}</svg>`;
  }

  function getIconsMatchingTags(tagList) {
    if (!Array.isArray(tagList) || tagList.length === 0) return GAME_ICONS;
    const set = new Set(tagList);
    return GAME_ICONS.filter(ic => Array.isArray(ic.tags) && ic.tags.some(t => set.has(t)));
  }

  // Curated UI-harmonized mimeo/riso color palette (player colors ALWAYS prepended first; standard colors start with Map Blue)
  const UI_ENTITY_PALETTE = [
    { color: '#6fa9de', label: 'Map Blue' },
    { color: '#38145c', label: 'Mimeo Violet' },
    { color: '#9e2a15', label: 'Oxblood Crimson' },
    { color: '#0f5e59', label: 'Deep Teal' },
    { color: '#1f4e8c', label: 'Cobalt Blueprint' },
    { color: '#1c5d33', label: 'Forest Pine' },
    { color: '#9a5b0c', label: 'Burnt Ochre' },
    { color: '#7c1d59', label: 'Mulberry Plum' },
    { color: '#221c29', label: 'Charcoal Ink' },
    { color: '#486581', label: 'Slate Blue' },
    { color: '#b5451b', label: 'Rust Terracotta' }
  ];

  function getEntityPaletteColors() {
    const players = [];
    const seen = new Set();
    const addPlayer = (color, label) => {
      const norm = String(color || '').trim().toLowerCase();
      if (!norm || seen.has(norm)) return;
      seen.add(norm);
      players.push({ color: norm, label, isPlayer: true });
    };

    const localColor = getLocalOwnerColor();
    const localHandle = (S.personHandleInput && S.personHandleInput.value.trim()) || (S.currentUserRole === 'gm' ? 'Judge' : 'You');
    addPlayer(localColor, `${localHandle} (You)`);
    if (S.currentUserRole !== 'gm') {
      addPlayer('#9e2a15', 'Judge');
    }
    const remotePeers = window.getPlayerPeers ? window.getPlayerPeers() : [];
    remotePeers.forEach(p => {
      if (!p) return;
      const pColor = p.color || (window.getCanonicalActorColor ? window.getCanonicalActorColor(p.role || 'player', p.id) : null);
      const pName = (p.handle && p.handle.trim()) || 'Player';
      addPlayer(pColor, pName);
    });
    S.rosterPlayers.forEach(rp => {
      if (rp && rp.color) addPlayer(rp.color, rp.name || 'Player');
    });

    const palette = [];
    UI_ENTITY_PALETTE.forEach(sw => {
      const norm = sw.color.toLowerCase();
      if (!seen.has(norm)) {
        seen.add(norm);
        palette.push({ color: norm, label: sw.label, isPlayer: false });
      }
    });
    return { players, palette };
  }

  window.GAME_ICONS = GAME_ICONS;
  window.getGameIconSvg = getGameIconSvg;
  window.getEntityPaletteColors = getEntityPaletteColors;

  // Unified Floating Action Pop-up for Standees, Map Floor Icons & Tabletop Coin Tokens
  const entityActionPopup = document.getElementById('entity-action-popup');
  const entityPopupTitle = document.getElementById('entity-popup-title');
  const entityPopupCharSec = document.getElementById('entity-popup-char-sec');
  const entityPopupCharSelect = document.getElementById('entity-popup-char-select');
  const btnEntityOpenSheet = document.getElementById('btn-entity-open-sheet');
  const entityPopupVitalsSec = document.getElementById('entity-popup-vitals-sec');
  const entityPopupHp = document.getElementById('entity-popup-hp');
  const entityPopupMaxHp = document.getElementById('entity-popup-max-hp');
  const entityPopupNotes = document.getElementById('entity-popup-notes');
  const entityPopupAssignSec = document.getElementById('entity-popup-assign-sec');
  const entityPopupAssign = document.getElementById('entity-popup-assign');
  const entityPopupColors = document.getElementById('entity-popup-colors');
  const entityPopupSizeSec = document.getElementById('entity-popup-size-sec');
  const entityIconGrid = document.getElementById('entity-icon-grid');
  const btnEntityOpenNote = document.getElementById('btn-entity-open-note');
  const btnEntityIconToggle = document.getElementById('btn-entity-icon-toggle');
  const btnEntityDuplicate = document.getElementById('btn-entity-duplicate');
  const btnEntityRemove = document.getElementById('btn-entity-remove');
  const btnEntityClose = document.getElementById('btn-entity-popup-close');

  function closeEntityActionPopup() {
    S.activeEntityPopup = null;
    if (entityActionPopup) entityActionPopup.hidden = true;
    if (entityIconGrid) entityIconGrid.hidden = true;
    document.querySelectorAll('.map-floor-icon.is-selected').forEach(n => n.classList.remove('is-selected'));
  }
  window.closeEntityActionPopup = closeEntityActionPopup;

  function positionEntityPopupNearRect(anchorRect) {
    if (!entityActionPopup || !anchorRect) return;
    const tRect = tabletop.getBoundingClientRect();
    const pw = entityActionPopup.offsetWidth || 232;
    const ph = entityActionPopup.offsetHeight || 190;
    const relLeft = anchorRect.left - tRect.left;
    const relTop = anchorRect.top - tRect.top;
    const relRight = anchorRect.right - tRect.left;
    const relBottom = anchorRect.bottom - tRect.top;

    let x = relRight + 10;
    let y = relTop - 6;
    if (x + pw > tRect.width - 10) x = relLeft - pw - 10;
    if (x < 10) x = Math.max(10, Math.min(tRect.width - pw - 10, relLeft + (anchorRect.width - pw) / 2));
    if (y + ph > tRect.height - 10) y = Math.max(10, relBottom - ph);
    if (y < 10) y = 10;

    entityActionPopup.style.left = `${Math.round(x)}px`;
    entityActionPopup.style.top = `${Math.round(y)}px`;
  }

  function renderEntityPopupContents() {
    if (!S.activeEntityPopup || !entityActionPopup) return;
    const ctx = S.activeEntityPopup;
    entityPopupTitle.textContent = ctx.title || 'Token';

    if (entityPopupCharSec && entityPopupCharSelect && btnEntityOpenSheet) {
      const isStandee = ctx.kind === 'standee';
      entityPopupCharSec.hidden = !isStandee;
      if (isStandee) {
        const curCharId = ctx.getCharId ? (ctx.getCharId() || '') : '';
        entityPopupCharSelect.innerHTML = '';
        const noneOpt = document.createElement('option');
        noneOpt.value = '';
        noneOpt.textContent = 'Unlinked';
        entityPopupCharSelect.appendChild(noneOpt);
        S.characters.forEach(ch => {
          const sEl = ch.elementId ? document.getElementById(ch.elementId) : null;
          if (sEl && sEl.dataset.folderId === 'folder-bin') return;
          const opt = document.createElement('option');
          opt.value = ch.id;
          const nm = (ch.values && ch.values['fld-name']) ? ch.values['fld-name'] : 'Unnamed';
          const ow = getCharacterOwnerLabel(ch);
          opt.textContent = ow ? `${nm} (${ow})` : nm;
          if (ch.id === curCharId) opt.selected = true;
          entityPopupCharSelect.appendChild(opt);
        });
        btnEntityOpenSheet.disabled = !curCharId;
        btnEntityOpenSheet.style.opacity = curCharId ? '1' : '0.45';
      }
    }

    if (entityPopupVitalsSec && entityPopupHp && entityPopupNotes) {
      const showVitals = !!(ctx.kind === 'standee' && typeof ctx.canViewVitals === 'function' && ctx.canViewVitals());
      entityPopupVitalsSec.hidden = !showVitals;
      if (showVitals) {
        const hpVal = ctx.getHp ? String(ctx.getHp() ?? '') : '';
        const maxHpVal = ctx.getMaxHp ? String(ctx.getMaxHp() ?? '') : '';
        const notesVal = ctx.getNotes ? String(ctx.getNotes() ?? '') : '';
        if (document.activeElement !== entityPopupHp) entityPopupHp.value = hpVal;
        if (entityPopupMaxHp && document.activeElement !== entityPopupMaxHp) entityPopupMaxHp.value = maxHpVal;
        if (document.activeElement !== entityPopupNotes) entityPopupNotes.value = notesVal;
      }
    }

    if (btnEntityOpenNote) {
      btnEntityOpenNote.hidden = !(typeof ctx.onOpenNote === 'function');
    }
    if (btnEntityDuplicate) {
      const canDup = typeof ctx.onDuplicate === 'function';
      btnEntityDuplicate.hidden = !canDup;
      btnEntityDuplicate.textContent = 'Duplicate';
      btnEntityDuplicate.title = 'Click for ×1, or click & drag right for ×1–×8';
      btnEntityDuplicate.classList.remove('is-active');
    }

    if (entityPopupSizeSec) {
      entityPopupSizeSec.hidden = ctx.showSize === false;
      const sizeRow = entityPopupSizeSec.querySelector('.entity-size-row');
      const sizeOpts = Array.isArray(ctx.sizeOptions) && ctx.sizeOptions.length ? ctx.sizeOptions : [1, 2, 3];
      const curSz = Number(ctx.getSize ? ctx.getSize() : 1);
      if (sizeRow) {
        sizeRow.innerHTML = '';
        sizeOpts.forEach(sz => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `die-popup-btn${Math.abs(sz - curSz) < 0.01 ? ' is-active' : ''}`;
          btn.dataset.entitySize = String(sz);
          btn.textContent = `${sz}x`;
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (S.activeEntityPopup && S.activeEntityPopup.onSize) S.activeEntityPopup.onSize(sz);
            renderEntityPopupContents();
            if (S.activeEntityPopup && S.activeEntityPopup.getAnchorRect) {
              positionEntityPopupNearRect(S.activeEntityPopup.getAnchorRect());
            }
          });
          sizeRow.appendChild(btn);
        });
      }
    }

    if (entityPopupAssignSec && entityPopupAssign) {
      const canAssign = typeof ctx.onAssign === 'function';
      entityPopupAssignSec.hidden = !canAssign;
      if (canAssign) {
        const curAssigned = String((ctx.getAssignedTo ? ctx.getAssignedTo() : '') || '').trim();
        entityPopupAssign.innerHTML = '';

        const unassignBtn = document.createElement('button');
        unassignBtn.type = 'button';
        unassignBtn.className = `entity-swatch is-unassign${!curAssigned ? ' is-active' : ''}`;
        unassignBtn.title = 'Unassigned';
        unassignBtn.setAttribute('aria-label', 'Unassign');
        unassignBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          ctx.onAssign('', '', '');
          renderEntityPopupContents();
        });
        entityPopupAssign.appendChild(unassignBtn);

        getAssignableActors().forEach(actor => {
          const btn = document.createElement('button');
          btn.type = 'button';
          const isAct = curAssigned === actor.id;
          btn.className = `entity-swatch is-player-color${isAct ? ' is-active' : ''}`;
          btn.style.background = actor.color;
          btn.title = `Assign to ${actor.name}`;
          btn.setAttribute('aria-label', `Assign to ${actor.name}`);
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            ctx.onAssign(actor.id, actor.name, actor.color);
            renderEntityPopupContents();
          });
          entityPopupAssign.appendChild(btn);
        });
      }
    }

    const currentColor = String((ctx.getColor ? ctx.getColor() : '') || '').trim().toLowerCase();
    const { players, palette } = getEntityPaletteColors();
    entityPopupColors.innerHTML = '';
    const makeSwatch = (sw) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `entity-swatch${sw.isPlayer ? ' is-player-swatch' : ''}${sw.color === currentColor ? ' is-active' : ''}`;
      btn.style.background = sw.color;
      btn.dataset.color = sw.color;
      btn.title = sw.label;
      btn.setAttribute('aria-label', btn.title);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (ctx.onColor) ctx.onColor(sw.color);
        renderEntityPopupContents();
      });
      return btn;
    };
    players.forEach(sw => entityPopupColors.appendChild(makeSwatch(sw)));
    if (players.length > 0 && palette.length > 0) {
      const sep = document.createElement('span');
      sep.className = 'entity-swatch-divider';
      sep.setAttribute('aria-hidden', 'true');
      entityPopupColors.appendChild(sep);
    }
    palette.forEach(sw => entityPopupColors.appendChild(makeSwatch(sw)));

    const currentIcon = resolveIconId(ctx.getIcon ? ctx.getIcon() : 'luck');
    const preset = ICON_CONTEXT_PRESETS[ctx.iconContext || ctx.kind] || ICON_CONTEXT_PRESETS.token;
    const quickList = preset.tags ? getIconsMatchingTags(preset.tags) : GAME_ICONS;
    entityIconGrid.innerHTML = '';
    quickList.slice(0, 30).forEach(ic => {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = `entity-icon-cell${ic.id === currentIcon ? ' is-active' : ''}`;
      cell.dataset.iconId = ic.id;
      cell.title = ic.name || ic.id;
      cell.setAttribute('aria-label', ic.name || ic.id);
      cell.innerHTML = getGameIconSvg(ic.id);
      cell.addEventListener('click', (e) => {
        e.stopPropagation();
        if (ctx.onIcon) ctx.onIcon(ic.id);
        renderEntityPopupContents();
      });
      entityIconGrid.appendChild(cell);
    });
  }

  // Full Searchable Major-Tag Icon Chooser Modal Controller
  const iconChooserBackdrop = document.getElementById('icon-chooser-backdrop');
  const iconModalTitle = document.getElementById('icon-modal-title');
  const iconModalCount = document.getElementById('icon-modal-count');
  const iconChooserSearch = document.getElementById('icon-chooser-search');
  const iconChooserTags = document.getElementById('icon-chooser-tags');
  const iconChooserBody = document.getElementById('icon-chooser-body');
  const iconModalHoverInfo = document.getElementById('icon-modal-hover-info');
  const btnIconModalClose = document.getElementById('btn-icon-modal-close');
  let iconChooserState = null;

  function closeIconChooserModal() {
    iconChooserState = null;
    if (iconChooserBackdrop) iconChooserBackdrop.hidden = true;
  }
  window.closeIconChooserModal = closeIconChooserModal;

  function buildIconModalCell(ic, activeId, onPick) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = `icon-modal-cell${ic.id === activeId ? ' is-active' : ''}`;
    cell.dataset.iconId = ic.id;
    cell.title = ic.name || ic.id;
    cell.setAttribute('aria-label', ic.name || ic.id);
    cell.innerHTML = getGameIconSvg(ic.id);
    cell.addEventListener('mouseenter', () => {
      if (iconModalHoverInfo) {
        const tagStr = (ic.tags || []).map(t => (GAME_ICONS_CAT.tagLabels && GAME_ICONS_CAT.tagLabels[t]) || t).join(', ');
        iconModalHoverInfo.textContent = `${ic.name || ic.id}${tagStr ? ` — [${tagStr}]` : ''}`;
      }
    });
    cell.addEventListener('click', (e) => {
      e.stopPropagation();
      onPick(ic.id);
    });
    return cell;
  }

  function renderIconChooserModal() {
    if (!iconChooserState || !iconChooserBody || !iconChooserTags) return;
    const st = iconChooserState;
    const query = (iconChooserSearch ? iconChooserSearch.value : '').trim().toLowerCase();
    const activeId = resolveIconId(st.currentIcon);

    // Render tag filter pills
    iconChooserTags.innerHTML = '';
    const addPill = (key, label, isCtx = false) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `icon-tag-pill${isCtx ? ' is-context-pill' : ''}${st.activeTab === key ? ' is-active' : ''}`;
      b.dataset.tagTab = key;
      b.textContent = label;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        st.activeTab = key;
        st.pageLimit = 120;
        renderIconChooserModal();
      });
      iconChooserTags.appendChild(b);
    };

    if (st.contextTags && st.contextTags.length) {
      addPill('__context__', st.contextLabel || 'Recommended', true);
    }
    addPill('__all__', 'All (By Major Tag)', false);
    (GAME_ICONS_CAT.majorTags || []).forEach(mt => {
      addPill(mt.id, mt.label, false);
    });

    iconChooserBody.innerHTML = '';
    const pickIcon = (id) => {
      st.currentIcon = id;
      const cb = st.onSelect;
      closeIconChooserModal();
      if (cb) cb(id);
      if (S.activeEntityPopup) renderEntityPopupContents();
    };

    // Search mode: instant search across entire 4,134-icon catalog (or within active context if context tab is locked? Search across all so user can always find anything!)
    if (query) {
      const qTerms = query.split(/\s+/).filter(Boolean);
      const matches = GAME_ICONS.filter(ic => {
        const hay = `${ic.name || ''} ${ic.id} ${(ic.tags || []).join(' ')} ${(ic.tags || []).map(t => (GAME_ICONS_CAT.tagLabels && GAME_ICONS_CAT.tagLabels[t]) || '').join(' ')}`.toLowerCase();
        return qTerms.every(term => hay.includes(term));
      });
      iconModalCount.textContent = `${matches.length} match${matches.length === 1 ? '' : 'es'}`;
      if (!matches.length) {
        const empty = document.createElement('div');
        empty.style.cssText = 'padding:1.2rem;text-align:center;font-size:0.76rem;color:var(--mimeo-violet-dim);';
        empty.textContent = `No icons found for "${query}".`;
        iconChooserBody.appendChild(empty);
        return;
      }
      const grid = document.createElement('div');
      grid.className = 'icon-group-grid';
      matches.slice(0, st.pageLimit).forEach(ic => grid.appendChild(buildIconModalCell(ic, activeId, pickIcon)));
      iconChooserBody.appendChild(grid);
      if (matches.length > st.pageLimit) {
        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'die-popup-btn';
        moreBtn.style.alignSelf = 'center';
        moreBtn.textContent = `Show More (${matches.length - st.pageLimit} remaining)`;
        moreBtn.addEventListener('click', () => { st.pageLimit += 160; renderIconChooserModal(); });
        iconChooserBody.appendChild(moreBtn);
      }
      return;
    }

    // All Icons divided by Major Tags
    if (st.activeTab === '__all__') {
      iconModalCount.textContent = `${GAME_ICONS.length} icons`;
      const grouped = new Map();
      GAME_ICONS.forEach(ic => {
        const m = ic.major || 'misc';
        if (!grouped.has(m)) grouped.set(m, []);
        grouped.get(m).push(ic);
      });
      (GAME_ICONS_CAT.majorTags || []).forEach(mt => {
        const list = grouped.get(mt.id) || [];
        if (!list.length) return;
        const sec = document.createElement('section');
        sec.dataset.majorTag = mt.id;
        const head = document.createElement('div');
        head.className = 'icon-group-header';
        head.innerHTML = `<span>${escapeHtml(mt.label)}</span><span>${list.length}</span>`;
        sec.appendChild(head);

        const grid = document.createElement('div');
        grid.className = 'icon-group-grid';
        const previewCount = st.expandedMajors.has(mt.id) ? list.length : Math.min(24, list.length);
        list.slice(0, previewCount).forEach(ic => grid.appendChild(buildIconModalCell(ic, activeId, pickIcon)));
        sec.appendChild(grid);

        if (list.length > previewCount) {
          const expBtn = document.createElement('button');
          expBtn.type = 'button';
          expBtn.className = 'die-popup-btn';
          expBtn.style.marginTop = '0.35rem';
          expBtn.textContent = `Show all ${list.length} in ${mt.label}`;
          expBtn.addEventListener('click', () => {
            st.expandedMajors.add(mt.id);
            renderIconChooserModal();
          });
          sec.appendChild(expBtn);
        }
        iconChooserBody.appendChild(sec);
      });
      return;
    }

    // Filtered single context or single Major Tag
    let filtered = [];
    if (st.activeTab === '__context__' && st.contextTags && st.contextTags.length) {
      filtered = getIconsMatchingTags(st.contextTags);
    } else {
      const mt = (GAME_ICONS_CAT.majorTags || []).find(m => m.id === st.activeTab);
      if (mt && Array.isArray(mt.tags) && mt.tags.length) {
        const tSet = new Set(mt.tags);
        filtered = GAME_ICONS.filter(ic => ic.major === mt.id || (Array.isArray(ic.tags) && ic.tags.some(t => tSet.has(t))));
      } else {
        filtered = GAME_ICONS.filter(ic => ic.major === st.activeTab);
      }
    }
    iconModalCount.textContent = `${filtered.length} icons`;
    const grid = document.createElement('div');
    grid.className = 'icon-group-grid';
    filtered.slice(0, st.pageLimit).forEach(ic => grid.appendChild(buildIconModalCell(ic, activeId, pickIcon)));
    iconChooserBody.appendChild(grid);
    if (filtered.length > st.pageLimit) {
      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'die-popup-btn';
      moreBtn.style.alignSelf = 'center';
      moreBtn.textContent = `Show More (${filtered.length - st.pageLimit} remaining)`;
      moreBtn.addEventListener('click', () => { st.pageLimit += 160; renderIconChooserModal(); });
      iconChooserBody.appendChild(moreBtn);
    }
  }

  function openIconChooserModal(opts = {}) {
    if (!iconChooserBackdrop) return;
    const preset = ICON_CONTEXT_PRESETS[opts.context || 'token'] || ICON_CONTEXT_PRESETS.token;
    const ctxTags = opts.filterTags !== undefined ? opts.filterTags : preset.tags;
    const ctxLabel = opts.filterLabel !== undefined ? opts.filterLabel : preset.label;
    iconChooserState = {
      title: opts.title || 'Choose Icon',
      currentIcon: opts.currentIcon || preset.defaultIcon || 'luck',
      contextTags: ctxTags,
      contextLabel: ctxLabel,
      activeTab: (ctxTags && ctxTags.length) ? '__context__' : '__all__',
      pageLimit: 120,
      expandedMajors: new Set(),
      onSelect: opts.onSelect || null
    };
    if (iconModalTitle) iconModalTitle.textContent = iconChooserState.title;
    if (iconChooserSearch) iconChooserSearch.value = '';
    if (iconModalHoverInfo) iconModalHoverInfo.textContent = 'Hover an icon to inspect tags. Icons by Game-Icons.net (CC BY 3.0).';
    iconChooserBackdrop.hidden = false;
    renderIconChooserModal();
    if (iconChooserSearch) setTimeout(() => iconChooserSearch.focus(), 20);
  }
  window.openIconChooserModal = openIconChooserModal;

  if (btnIconModalClose) {
    btnIconModalClose.addEventListener('click', (e) => { e.stopPropagation(); closeIconChooserModal(); });
  }
  if (iconChooserBackdrop) {
    iconChooserBackdrop.addEventListener('pointerdown', (e) => e.stopPropagation());
    iconChooserBackdrop.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.target === iconChooserBackdrop) closeIconChooserModal();
    });
  }
  if (iconChooserSearch) {
    let searchTimer = null;
    iconChooserSearch.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        if (iconChooserState) {
          iconChooserState.pageLimit = 120;
          renderIconChooserModal();
        }
      }, 40);
    });
  }

  function openEntityActionPopup(ctx, openIconsInitially = false) {
    if (!entityActionPopup || !ctx) return;
    S.activeEntityPopup = ctx;
    entityIconGrid.hidden = true;
    renderEntityPopupContents();
    entityActionPopup.hidden = false;
    const rect = ctx.getAnchorRect ? ctx.getAnchorRect() : null;
    if (rect) positionEntityPopupNearRect(rect);
    if (openIconsInitially) {
      openIconChooserModal({
        title: `Choose Icon — ${ctx.title || 'Token'}`,
        context: ctx.iconContext || ctx.kind || 'token',
        currentIcon: ctx.getIcon ? ctx.getIcon() : 'luck',
        onSelect: (id) => {
          if (ctx.onIcon) ctx.onIcon(id);
        }
      });
    }
  }
  window.openEntityActionPopup = openEntityActionPopup;

  if (entityActionPopup) {
    entityActionPopup.addEventListener('pointerdown', (e) => e.stopPropagation());
    entityActionPopup.addEventListener('click', (e) => e.stopPropagation());
  }
  if (btnEntityClose) {
    btnEntityClose.addEventListener('click', (e) => { e.stopPropagation(); closeEntityActionPopup(); });
  }
  if (entityPopupCharSelect) {
    entityPopupCharSelect.addEventListener('pointerdown', (e) => e.stopPropagation());
    entityPopupCharSelect.addEventListener('change', (e) => {
      e.stopPropagation();
      if (S.activeEntityPopup && S.activeEntityPopup.onLinkChar) {
        S.activeEntityPopup.onLinkChar(entityPopupCharSelect.value || null);
        renderEntityPopupContents();
      }
    });
  }
  if (btnEntityOpenSheet) {
    btnEntityOpenSheet.addEventListener('click', (e) => {
      e.stopPropagation();
      if (S.activeEntityPopup && S.activeEntityPopup.onOpenSheet) {
        S.activeEntityPopup.onOpenSheet();
      }
    });
  }
  if (entityPopupHp) {
    entityPopupHp.addEventListener('pointerdown', (e) => e.stopPropagation());
    entityPopupHp.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') e.stopPropagation();
    });
    entityPopupHp.addEventListener('input', (e) => {
      e.stopPropagation();
      if (S.activeEntityPopup && typeof S.activeEntityPopup.onHpInput === 'function') {
        S.activeEntityPopup.onHpInput(entityPopupHp.value);
      }
    });
  }
  if (entityPopupMaxHp) {
    entityPopupMaxHp.addEventListener('pointerdown', (e) => e.stopPropagation());
    entityPopupMaxHp.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') e.stopPropagation();
    });
    entityPopupMaxHp.addEventListener('input', (e) => {
      e.stopPropagation();
      if (S.activeEntityPopup && typeof S.activeEntityPopup.onMaxHpInput === 'function') {
        S.activeEntityPopup.onMaxHpInput(entityPopupMaxHp.value);
      }
    });
  }
  if (entityPopupNotes) {
    entityPopupNotes.addEventListener('pointerdown', (e) => e.stopPropagation());
    entityPopupNotes.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') e.stopPropagation();
    });
    entityPopupNotes.addEventListener('input', (e) => {
      e.stopPropagation();
      if (S.activeEntityPopup && typeof S.activeEntityPopup.onNotesInput === 'function') {
        S.activeEntityPopup.onNotesInput(entityPopupNotes.value);
      }
    });
  }
  if (btnEntityOpenNote) {
    btnEntityOpenNote.addEventListener('click', (e) => {
      e.stopPropagation();
      if (S.activeEntityPopup && typeof S.activeEntityPopup.onOpenNote === 'function') {
        S.activeEntityPopup.onOpenNote();
      }
    });
  }
  if (btnEntityIconToggle) {
    btnEntityIconToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!S.activeEntityPopup) return;
      const ctx = S.activeEntityPopup;
      openIconChooserModal({
        title: `Choose Icon — ${ctx.title || 'Token'}`,
        context: ctx.iconContext || ctx.kind || 'token',
        currentIcon: ctx.getIcon ? ctx.getIcon() : 'luck',
        onSelect: (id) => {
          if (ctx.onIcon) ctx.onIcon(id);
        }
      });
    });
  }
  if (btnEntityDuplicate) {
    let dupDrag = null;
    const resetDupBtn = () => {
      btnEntityDuplicate.textContent = 'Duplicate';
      btnEntityDuplicate.classList.remove('is-active');
      btnEntityDuplicate.style.cursor = '';
    };
    btnEntityDuplicate.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !S.activeEntityPopup || typeof S.activeEntityPopup.onDuplicate !== 'function') return;
      e.stopPropagation();
      e.preventDefault();
      dupDrag = {
        pointerId: e.pointerId,
        startX: e.clientX,
        count: 1
      };
      btnEntityDuplicate.classList.add('is-active');
      btnEntityDuplicate.style.cursor = 'ew-resize';
      btnEntityDuplicate.textContent = 'Duplicate ×1';
      try { btnEntityDuplicate.setPointerCapture(e.pointerId); } catch (_) {}
    });
    btnEntityDuplicate.addEventListener('pointermove', (e) => {
      if (!dupDrag || e.pointerId !== dupDrag.pointerId) return;
      e.stopPropagation();
      const dx = Math.max(0, e.clientX - dupDrag.startX);
      const nextCount = Math.max(1, Math.min(8, 1 + Math.floor(dx / 22)));
      if (nextCount !== dupDrag.count) {
        dupDrag.count = nextCount;
        btnEntityDuplicate.textContent = `Duplicate ×${nextCount}`;
      }
    });
    const finishDupDrag = (e, cancelled) => {
      if (!dupDrag || (e && e.pointerId !== dupDrag.pointerId)) return;
      const count = dupDrag.count;
      const pid = dupDrag.pointerId;
      dupDrag = null;
      try { btnEntityDuplicate.releasePointerCapture(pid); } catch (_) {}
      resetDupBtn();
      if (!cancelled && S.activeEntityPopup && typeof S.activeEntityPopup.onDuplicate === 'function') {
        const fn = S.activeEntityPopup.onDuplicate;
        closeEntityActionPopup();
        fn(count);
      }
    };
    btnEntityDuplicate.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      finishDupDrag(e, false);
    });
    btnEntityDuplicate.addEventListener('pointercancel', (e) => {
      finishDupDrag(e, true);
    });
  }
  if (btnEntityRemove) {
    btnEntityRemove.addEventListener('click', (e) => {
      e.stopPropagation();
      const fn = S.activeEntityPopup && S.activeEntityPopup.onRemove;
      closeEntityActionPopup();
      if (fn) fn();
    });
  }
  if (entityPopupSizeSec) {
    entityPopupSizeSec.querySelectorAll('[data-entity-size]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const sz = parseInt(btn.dataset.entitySize, 10) || 1;
        if (S.activeEntityPopup && S.activeEntityPopup.onSize) S.activeEntityPopup.onSize(sz);
        renderEntityPopupContents();
        if (S.activeEntityPopup && S.activeEntityPopup.getAnchorRect) {
          positionEntityPopupNearRect(S.activeEntityPopup.getAnchorRect());
        }
      });
    });
  }
  window.addEventListener('pointerdown', (e) => {
    if (iconChooserBackdrop && !iconChooserBackdrop.hidden) return;
    if (!S.activeEntityPopup || !entityActionPopup || entityActionPopup.hidden) return;
    if (e.target.closest('#entity-action-popup, .table-standee, .map-lifted-standee, .map-floor-icon, .table-token')) return;
    closeEntityActionPopup();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (iconChooserBackdrop && !iconChooserBackdrop.hidden) {
        closeIconChooserModal();
      } else if (S.activeEntityPopup) {
        closeEntityActionPopup();
      }
    }
  });

  // Independent 3D Tabletop Character Standees (Separate from Maps)
  const selectedStandeeIds = new Set();
  let activeStandeeDrag = null;

  function syncStandeeSelectionClasses() {
    if (!tableWorld) return;
    tableWorld.querySelectorAll('.table-standee').forEach(stEl => {
      stEl.classList.toggle('is-selected', selectedStandeeIds.has(stEl.dataset.standeeId));
    });
  }
  window.getSelectedStandeeIds = () => Array.from(selectedStandeeIds);
  window.setSelectedStandeeIds = (ids) => {
    selectedStandeeIds.clear();
    if (ids) ids.forEach(id => selectedStandeeIds.add(id));
    syncStandeeSelectionClasses();
  };
  window.clearSelectedStandees = () => {
    selectedStandeeIds.clear();
    syncStandeeSelectionClasses();
  };

  window.addEventListener('pointermove', (e) => {
    if (!activeStandeeDrag || e.pointerId !== activeStandeeDrag.pointerId) return;
    const { items, startWorld, startClient } = activeStandeeDrag;
    if (!items || items.length === 0) {
      activeStandeeDrag = null;
      window._isDraggingSheet = false;
      return;
    }
    const dist = Math.hypot(e.clientX - startClient.x, e.clientY - startClient.y);
    if (!activeStandeeDrag.hasDragged && dist >= 6) {
      activeStandeeDrag.hasDragged = true;
      closeEntityActionPopup();
      items.forEach(it => { if (it.el) it.el.classList.add('is-dragging'); });
      if (window.updatePersonCircleScale) window.updatePersonCircleScale();
    }
    if (!activeStandeeDrag.hasDragged) return;
    const nowWorld = screenClientToCanonicalWorld(e.clientX, e.clientY);
    const dwx = nowWorld.x - startWorld.x;
    const dwy = nowWorld.y - startWorld.y;
    items.forEach(it => {
      if (!it.st || !it.el || !it.el.isConnected) return;
      it.st.x = Math.max(40, Math.min(WORLD_SIZE - 40, it.origX + dwx));
      it.st.y = Math.max(40, Math.min(WORLD_SIZE - 40, it.origY + dwy));
      const vp = rotatePointCW(it.st.x, it.st.y, WORLD_SIZE / 2, WORLD_SIZE / 2, S.currentViewRotation);
      it.el.style.left = `${Math.round(vp.x)}px`;
      it.el.style.top = `${Math.round(vp.y)}px`;
      updateStandeeMapAnchor(it.st, vp.x, vp.y);
      syncStandeeMapScaleForEl(it.el);
    });
    if (window.broadcastP2PLiveDrag) {
      const liveStandees = items.filter(it => it.st).map(it => ({ id: it.st.id, x: Math.round(it.st.x), y: Math.round(it.st.y) }));
      if (liveStandees.length > 0) window.broadcastP2PLiveDrag('standee', liveStandees);
    }
  });

  function isStandeeAssignedToLocal(st) {
    if (!st || S.currentUserRole === 'observer') return false;
    const linked = st.charId ? S.characters.find(ch => ch.id === st.charId) : null;
    if (linked && isCharacterAssignedToLocal && isCharacterAssignedToLocal(linked)) return true;
    if (isAssigneeMatchLocal && isAssigneeMatchLocal(st.assignedTo || '', st.assignedName || '', st.ownerId || '')) return true;
    return false;
  }

  function canLocalViewStandeeVitals(st) {
    if (!st) return false;
    if (S.currentUserRole === 'gm') return true;
    return isStandeeAssignedToLocal(st);
  }

  function getStandeeEffectiveVitals(st) {
    if (!st) return { hp: '', maxHp: '' };
    const linked = st.charId ? S.characters.find(ch => ch.id === st.charId) : null;
    if (linked && linked.values) {
      const hasLinkedHp = linked.values['fld-hp'] !== undefined && linked.values['fld-hp'] !== '';
      const hasLinkedMax = linked.values['fld-hp-max'] !== undefined && linked.values['fld-hp-max'] !== '';
      return {
        hp: hasLinkedHp ? String(linked.values['fld-hp']) : (st.hp != null ? String(st.hp) : ''),
        maxHp: hasLinkedMax ? String(linked.values['fld-hp-max']) : (st.maxHp != null ? String(st.maxHp) : '')
      };
    }
    return {
      hp: st.hp != null ? String(st.hp) : '',
      maxHp: st.maxHp != null ? String(st.maxHp) : ''
    };
  }

  function updateStandeeLifeBar(barEl, fillEl, st) {
    if (!barEl || !fillEl || !st) return;
    if (!canLocalViewStandeeVitals(st)) {
      barEl.hidden = true;
      return;
    }
    const { hp, maxHp } = getStandeeEffectiveVitals(st);
    const maxNum = parseFloat(maxHp);
    if (!Number.isFinite(maxNum) || maxNum <= 0) {
      barEl.hidden = true;
      return;
    }
    const rawCur = parseFloat(hp);
    const curNum = Number.isFinite(rawCur) ? rawCur : maxNum;
    const pct = Math.max(0, Math.min(100, Math.round((curNum / maxNum) * 100)));
    barEl.hidden = false;
    barEl.dataset.hpPct = String(pct);
    fillEl.style.width = `${pct}%`;
    fillEl.classList.toggle('is-wounded', pct <= 50 && pct > 25);
    fillEl.classList.toggle('is-critical', pct <= 25);
  }

  function openStandeePopup(standeeId, el) {
    const getCur = () => S.standees.find(st => st.id === standeeId);
    const cur = getCur();
    if (!cur || !el) return;
    openEntityActionPopup({
      kind: 'standee',
      iconContext: 'standee',
      id: standeeId,
      title: `${cur.name || 'Standee'} — Standee`,
      showSize: true,
      getAnchorRect: () => (el.querySelector('.standee-card') || el).getBoundingClientRect(),
      getCharId: () => getCur()?.charId || '',
      canViewVitals: () => canLocalViewStandeeVitals(getCur()),
      getHp: () => getStandeeEffectiveVitals(getCur()).hp,
      getMaxHp: () => getStandeeEffectiveVitals(getCur()).maxHp,
      onHpInput: (val) => {
        const c = getCur();
        if (!c) return;
        c.hp = val;
        const linked = c.charId ? S.characters.find(ch => ch.id === c.charId) : null;
        if (linked) {
          if (!linked.values) linked.values = {};
          linked.values['fld-hp'] = val;
          const sheetEl = linked.elementId ? document.getElementById(linked.elementId) : null;
          const hpInp = sheetEl ? sheetEl.querySelector('[data-field-id="fld-hp"]') : null;
          if (hpInp && document.activeElement !== hpInp) hpInp.value = val;
        }
        renderTableStandees();
        scheduleAutoSave();
      },
      onMaxHpInput: (val) => {
        const c = getCur();
        if (!c) return;
        c.maxHp = val;
        const linked = c.charId ? S.characters.find(ch => ch.id === c.charId) : null;
        if (linked) {
          if (!linked.values) linked.values = {};
          linked.values['fld-hp-max'] = val;
          const sheetEl = linked.elementId ? document.getElementById(linked.elementId) : null;
          const maxInp = sheetEl ? sheetEl.querySelector('[data-field-id="fld-hp-max"]') : null;
          if (maxInp && document.activeElement !== maxInp) maxInp.value = val;
        }
        renderTableStandees();
        scheduleAutoSave();
      },
      getNotes: () => {
        const c = getCur();
        return c && typeof c.notes === 'string' ? c.notes : '';
      },
      onNotesInput: (val) => {
        const c = getCur();
        if (!c) return;
        c.notes = val;
        scheduleAutoSave();
      },
      getSize: () => Number(getCur()?.sizeMult) || 1,
      getAssignedTo: () => {
        const c = getCur();
        if (!c) return '';
        const linked = c.charId ? S.characters.find(ch => ch.id === c.charId) : null;
        return (linked && linked.assignedTo) || c.assignedTo || '';
      },
      onAssign: (targetId, targetName, targetColor) => {
        const c = getCur();
        if (!c) return;
        const linked = c.charId ? S.characters.find(ch => ch.id === c.charId) : null;
        if (linked) {
          transferCharacterOwnership(linked, targetId, targetName);
          c.customColor = null;
          c.assignedTo = targetId || null;
          c.assignedName = targetName || '';
          resolveStandeeAppearance(c);
          renderTableStandees();
        } else {
          c.assignedTo = targetId || null;
          c.assignedName = targetName || '';
          if (targetId) {
            c.ownerId = targetId;
            c.ownerColor = targetColor || getActorColorById(targetId);
            c.customColor = null;
          } else {
            c.ownerId = S.localOwnerId;
            c.ownerColor = getLocalOwnerColor();
          }
          renderTableStandees();
          scheduleAutoSave();
        }
      },
      getColor: () => getCur()?.customColor || getCur()?.ownerColor || getLocalOwnerColor(),
      getIcon: () => resolveIconId(getCur()?.iconId || 'cowled'),
      onLinkChar: (nextCharId) => {
        const c = getCur();
        if (!c) return;
        c.charId = nextCharId || null;
        if (nextCharId) {
          c.customColor = null;
          const linked = S.characters.find(ch => ch.id === nextCharId);
          if (linked) {
            if (linked.iconId) c.iconId = resolveIconId(linked.iconId);
            else if (c.iconId) linked.iconId = resolveIconId(c.iconId);
            if (!linked.values) linked.values = {};
            if (linked.values['fld-hp']) c.hp = String(linked.values['fld-hp']);
            else if (c.hp) linked.values['fld-hp'] = String(c.hp);
            if (linked.values['fld-hp-max']) c.maxHp = String(linked.values['fld-hp-max']);
            else if (c.maxHp) linked.values['fld-hp-max'] = String(c.maxHp);
          }
        }
        resolveStandeeAppearance(c);
        if (S.activeEntityPopup) S.activeEntityPopup.title = `${c.name || 'Standee'} — Standee`;
        renderTableStandees();
        S.characters.forEach(ch => S.renderCharacterSheet(ch));
        scheduleAutoSave();
      },
      onOpenSheet: () => {
        const cid = getCur()?.charId;
        if (cid) openCharacterSheetById(cid);
      },
      onSize: (sz) => {
        const c = getCur();
        if (!c) return;
        c.sizeMult = sz;
        renderTableStandees();
        scheduleAutoSave();
      },
      onColor: (col) => {
        const c = getCur();
        if (!c) return;
        const linked = c.charId ? S.characters.find(ch => ch.id === c.charId) : null;
        if (linked && linked.assignedTo && linked.assignedTo !== 'gm' && window.updatePlayerColor) {
          // Keep Player, Character Sheet title bar, and all linked Standees in the exact same color
          c.customColor = null;
          window.updatePlayerColor(linked.assignedTo, col);
        } else {
          c.customColor = col;
          renderTableStandees();
          scheduleAutoSave();
        }
      },
      onIcon: (ic) => {
        const c = getCur();
        if (!c) return;
        const resolved = resolveIconId(ic);
        c.iconId = resolved;
        if (c.charId) {
          const linked = S.characters.find(ch => ch.id === c.charId);
          if (linked) {
            linked.iconId = resolved;
            S.standees.forEach(st => { if (st.charId === linked.id) st.iconId = resolved; });
            S.renderCharacterSheet(linked);
          }
        }
        renderTableStandees();
        scheduleAutoSave();
      },
      onDuplicate: (count) => {
        const c = getCur();
        if (!c) return;
        const n = Math.max(1, Math.min(8, parseInt(count, 10) || 1));
        const sizeMult = Number(c.sizeMult) || 1;
        const step = 48 * sizeMult;
        const baseTs = Date.now();
        for (let i = 0; i < n; i++) {
          const col = (i % 4) + 1;
          const row = Math.floor(i / 4);
          const nx = Math.max(40, Math.min(WORLD_SIZE - 40, c.x + col * step));
          const ny = Math.max(40, Math.min(WORLD_SIZE - 40, c.y + row * step));
          const clone = {
            id: `standee-${baseTs}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            charId: c.charId || null,
            name: c.name,
            iconId: c.iconId,
            sizeMult: sizeMult,
            customColor: c.customColor || null,
            ownerId: c.ownerId || S.localOwnerId,
            ownerColor: c.ownerColor || getLocalOwnerColor(),
            hp: typeof c.hp === 'string' ? c.hp : '',
            maxHp: typeof c.maxHp === 'string' ? c.maxHp : '',
            notes: typeof c.notes === 'string' ? c.notes : '',
            x: nx,
            y: ny
          };
          const vp = rotatePointCW(clone.x, clone.y, WORLD_SIZE / 2, WORLD_SIZE / 2, S.currentViewRotation);
          updateStandeeMapAnchor(clone, vp.x, vp.y);
          S.standees.push(clone);
        }
        renderTableStandees();
        scheduleAutoSave();
      },
      onRemove: () => {
        selectedStandeeIds.delete(standeeId);
        S.standees = S.standees.filter(st => st.id !== standeeId);
        renderTableStandees();
        scheduleAutoSave();
      }
    }, false);
  }

  const endActiveStandeeDrag = (e) => {
    if (!activeStandeeDrag || (e && e.pointerId !== activeStandeeDrag.pointerId)) return;
    const { el, standeeId, hasDragged, shiftClick, items } = activeStandeeDrag;
    activeStandeeDrag = null;
    window._isDraggingSheet = false;
    (items || []).forEach(it => {
      if (it.el) {
        it.el.classList.remove('is-dragging');
        if (hasDragged && it.st) {
          const vp = rotatePointCW(it.st.x, it.st.y, WORLD_SIZE / 2, WORLD_SIZE / 2, S.currentViewRotation);
          updateStandeeMapAnchor(it.st, vp.x, vp.y);
          if (window.updateEntityInitiativeAnchor) window.updateEntityInitiativeAnchor(it.st, vp.x, vp.y);
        }
        syncStandeeMapScaleForEl(it.el);
      }
    });
    if (window.updatePersonCircleScale) window.updatePersonCircleScale();
    if (!hasDragged && e && e.type === 'pointerup' && el && el.isConnected) {
      if (!shiftClick) {
        if (selectedStandeeIds.size > 1) {
          selectedStandeeIds.clear();
          selectedStandeeIds.add(standeeId);
          syncStandeeSelectionClasses();
        }
        openStandeePopup(standeeId, el);
      }
    } else if (hasDragged) {
      window._suppressTableClickUntil = performance.now() + 350;
      scheduleAutoSave();
    }
  };
  window.addEventListener('pointerup', endActiveStandeeDrag);
  window.addEventListener('pointercancel', endActiveStandeeDrag);
  window.addEventListener('blur', () => { if (activeStandeeDrag) endActiveStandeeDrag(null); });

  function getLocalOwnerColor() {
    if (window.getLocalActorColor) return window.getLocalActorColor();
    return S.currentUserRole === 'gm' ? '#9e2a15' : USER_COLOR;
  }

  function getActorColorById(actorId) {
    if (!actorId) return getLocalOwnerColor();
    if (actorId === 'gm') return '#9e2a15';
    const rawPeerId = sessionStorage.getItem('dankelf_peer_id') || '';
    if (actorId === S.localOwnerId || (rawPeerId && actorId === rawPeerId) || actorId === 'user-main') {
      const localRp = S.rosterPlayers.find(rp => rp && (rp.id === S.localOwnerId || (rawPeerId && rp.id === rawPeerId)));
      if (localRp && localRp.color && S.currentUserRole !== 'gm') return localRp.color;
      return getLocalOwnerColor();
    }
    const rosterMatch = S.rosterPlayers.find(rp => rp && rp.id === actorId);
    if (rosterMatch && rosterMatch.color) return rosterMatch.color;
    const remotePeers = window.getPlayerPeers ? window.getPlayerPeers() : [];
    const peerMatch = remotePeers.find(p => p && (p.id === actorId || p.assignedPlayerId === actorId));
    if (peerMatch && peerMatch.color) return peerMatch.color;
    if (window.getCanonicalActorColor) {
      return window.getCanonicalActorColor('player', actorId);
    }
    return getLocalOwnerColor();
  }
  window.getActorColorById = getActorColorById;

  function getCharacterOwnerColor(char) {
    if (!char) return getLocalOwnerColor();
    if (char.assignedTo === 'gm') return '#9e2a15';
    if (char.assignedTo) return getActorColorById(char.assignedTo);
    if (isCharacterAssignedToLocal(char)) return getLocalOwnerColor();
    const sheet = char.elementId ? document.getElementById(char.elementId) : null;
    if (sheet && sheet.dataset.ownerId) return getActorColorById(sheet.dataset.ownerId);
    return getLocalOwnerColor();
  }

  function syncAllAssociatedColors() {
    // 1. Update every Character Sheet title bar to its assigned player's canonical color
    S.characters.forEach(ch => {
      const sheet = ch.elementId ? document.getElementById(ch.elementId) : null;
      if (!sheet) return;
      const col = getCharacterOwnerColor(ch);
      sheet.style.setProperty('--sheet-owner-color', col);
      sheet.dataset.ownerColor = col;
    });
    // 2. Update Person Sheet title bar
    const pSheet = document.getElementById('person-sheet');
    if (pSheet) pSheet.style.setProperty('--sheet-owner-color', getLocalOwnerColor());
    // 3. Re-sync all standees so linked standees always match their character's player color
    S.standees.forEach(st => {
      if (st && st.charId) {
        const linked = S.characters.find(ch => ch.id === st.charId);
        if (linked && linked.assignedTo) {
          st.customColor = null;
          st.ownerColor = getCharacterOwnerColor(linked);
        }
      } else if (st && st.assignedTo) {
        st.customColor = null;
        st.ownerColor = getActorColorById(st.assignedTo);
      }
    });
    // 4. Re-sync assigned tokens & note/item/drawing sheets
    S.tableTokens.forEach(tk => {
      if (tk && tk.assignedTo) {
        tk.color = getActorColorById(tk.assignedTo);
      }
    });
    if (window.refreshAllSheetAssignSelects) window.refreshAllSheetAssignSelects();
    renderTableStandees();
    renderTableTokens();
    renderFolderTabs();
    renderSettingsRoster();
  }
  window.syncAllAssociatedColors = syncAllAssociatedColors;

  function updatePlayerColor(playerId, newColor) {
    if (!playerId || !newColor || playerId === 'gm') return;
    const cleanColor = String(newColor).trim().toLowerCase();
    const rawPeerId = sessionStorage.getItem('dankelf_peer_id') || '';
    const rp = S.rosterPlayers.find(x => x && x.id === playerId);
    if (rp) {
      rp.color = cleanColor;
    } else if (playerId !== 'user-main') {
      const known = getAllKnownPlayers().find(x => x.id === playerId);
      S.rosterPlayers.push({ id: playerId, name: known ? known.name : 'Player', color: cleanColor });
    }
    // Update connected peer color & promotedPeers record if present
    Object.keys(S.promotedPeers).forEach(pid => {
      const rec = S.promotedPeers[pid];
      if (rec && (rec.playerId === playerId || pid === playerId)) {
        rec.color = cleanColor;
      }
    });
    if (playerId === S.localOwnerId || (rawPeerId && playerId === rawPeerId) || playerId === 'user-main') {
      S.localAssignedColor = cleanColor;
      sessionStorage.setItem('dankelf_assigned_player_color', cleanColor);
    }
    // Clear customColor override on all standees linked to characters owned by this player
    S.standees.forEach(st => {
      const linked = st.charId ? S.characters.find(ch => ch.id === st.charId) : null;
      if ((linked && linked.assignedTo === playerId) || st.ownerId === playerId) {
        st.customColor = null;
        st.ownerColor = cleanColor;
      }
    });
    if (window.refreshPeersUI) window.refreshPeersUI();
    syncAllAssociatedColors();
    if (window.broadcastP2PPresence) window.broadcastP2PPresence();
    scheduleAutoSave();
  }
  window.updatePlayerColor = updatePlayerColor;

  function screenClientToTableView(clientX, clientY) {
    const rect = tabletop.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const viewW = tabletop.clientWidth || 1000;
    const viewH = tabletop.clientHeight || 800;
    const tf = window.getTabletopTransform ? window.getTabletopTransform() : { scale: 1, panX: 0, panY: 0, tilt: 0, bearing: 0 };
    const tScale = tf.scale || 1;
    const tPanX = tf.panX || 0;
    const tPanY = tf.panY || 0;
    const tiltRad = ((tf.tilt || 0) * Math.PI) / 180;
    const bearRad = ((tf.bearing || 0) * Math.PI) / 180;
    const cosB = Math.cos(bearRad), sinB = Math.sin(bearRad);
    const cosT = Math.cos(tiltRad), sinT = Math.sin(tiltRad);
    const persp = 3200;
    const half = WORLD_SIZE / 2;
    const u = sx - viewW / 2;
    const v = sy - viewH / 2;
    const x0 = half * tScale + tPanX - viewW / 2;
    const y0 = half * tScale + tPanY - viewH / 2;
    const denom = cosT * tScale * persp - v * sinT;
    const safeDenom = Math.abs(denom) < 40 ? (denom < 0 ? -40 : 40) : denom;
    const by = ((v - y0) * persp) / safeDenom;
    const tz = -by * sinT;
    const pFactor = persp / Math.max(100, persp - tz);
    const bx = (u / pFactor - x0) / tScale;
    const cx = bx * cosB + by * sinB;
    const cy = -bx * sinB + by * cosB;
    return { x: cx + half, y: cy + half };
  }
  window.screenClientToTableView = screenClientToTableView;

  function screenClientToCanonicalWorld(clientX, clientY) {
    const half = WORLD_SIZE / 2;
    const vp = screenClientToTableView(clientX, clientY);
    const invDeg = (360 - ((S.currentViewRotation % 360) + 360) % 360) % 360;
    return rotatePointCW(vp.x, vp.y, half, half, invDeg);
  }

  function getViewportBottomSpawnRect(itemW, itemH, staggerIdx = 0) {
    const w = Math.max(40, Number(itemW) || 595);
    const h = Math.max(40, Number(itemH) || 770);
    const fallbackLeft = Math.max(0, Math.min(WORLD_SIZE - w, Math.round((WORLD_SIZE - w) / 2)));
    const fallbackTop = Math.max(0, Math.min(WORLD_SIZE - h, Math.round(WORLD_SIZE - h - 180)));
    if (!tabletop) return { left: fallbackLeft, top: fallbackTop };

    const rect = tabletop.getBoundingClientRect();
    if (!rect || rect.width < 100 || rect.height < 100) {
      return { left: fallbackLeft, top: fallbackTop };
    }
    const padX = Math.min(32, rect.width * 0.04);
    const padTop = 54;
    const padBottom = 56;
    const samplePts = [
      [rect.left + padX, rect.top + padTop],
      [rect.right - padX, rect.top + padTop],
      [rect.left + padX, rect.bottom - padBottom],
      [rect.right - padX, rect.bottom - padBottom]
    ];
    const viewPts = samplePts.map(([cx, cy]) => {
      const wp = screenClientToCanonicalWorld(cx, cy);
      return rotatePointCW(wp.x, wp.y, WORLD_SIZE / 2, WORLD_SIZE / 2, S.currentViewRotation);
    });
    const visMinX = Math.max(16, Math.min(WORLD_SIZE - 16, Math.min(...viewPts.map(p => p.x))));
    const visMaxX = Math.max(visMinX + 40, Math.min(WORLD_SIZE - 16, Math.max(...viewPts.map(p => p.x))));
    const visMinY = Math.max(16, Math.min(WORLD_SIZE - 16, Math.min(...viewPts.map(p => p.y))));
    const visMaxY = Math.max(visMinY + 40, Math.min(WORLD_SIZE - 16, Math.max(...viewPts.map(p => p.y))));
    const visW = visMaxX - visMinX;
    const visH = visMaxY - visMinY;

    const step = ((Number(staggerIdx) || 0) % 6);
    const stagX = (step - 2) * 26;
    const stagY = step * 18;

    let left = visMinX + (visW - w) / 2 + stagX;
    if (w <= visW) {
      left = Math.max(visMinX, Math.min(visMaxX - w, left));
    } else {
      left = visMinX + (visW - w) / 2;
    }

    let top;
    if (h <= visH) {
      top = visMaxY - h - 14 - stagY;
      top = Math.max(visMinY, Math.min(visMaxY - h, top));
    } else {
      top = visMinY + 12 + Math.min(48, stagY * 0.5);
    }

    return {
      left: Math.max(0, Math.min(WORLD_SIZE - w, Math.round(left))),
      top: Math.max(0, Math.min(WORLD_SIZE - h, Math.round(top)))
    };
  }
  window.getViewportBottomSpawnRect = getViewportBottomSpawnRect;

  function resolveStandeeAppearance(s) {
    const linked = s.charId ? S.characters.find(c => c.id === s.charId) : null;
    if (linked) {
      s.name = (linked.values && linked.values['fld-name'] && linked.values['fld-name'].trim())
        ? linked.values['fld-name'].trim()
        : 'Adventurer';
      s.ownerColor = getCharacterOwnerColor(linked);
      s.ownerId = linked.assignedTo || S.localOwnerId;
      if (linked.iconId) {
        s.iconId = resolveIconId(linked.iconId);
      } else if (s.iconId) {
        linked.iconId = resolveIconId(s.iconId);
      }
      // Associated Player + Character + Standee always share the exact same color
      if (linked.assignedTo) {
        s.customColor = null;
      }
    } else if (!s.ownerColor || s.ownerId === S.localOwnerId) {
      s.ownerColor = getLocalOwnerColor();
    }
    if (!s.iconId) s.iconId = 'cowled';
    else s.iconId = resolveIconId(s.iconId);
    if (![1, 2, 3].includes(Number(s.sizeMult))) s.sizeMult = 1;
    return s;
  }

  function createDefaultStandeeData() {
    return {
      id: 'standee-default-1',
      charId: null,
      name: 'Adventurer',
      iconId: 'cowled',
      sizeMult: 1,
      customColor: null,
      ownerId: S.localOwnerId,
      ownerColor: getLocalOwnerColor(),
      x: 1500,
      y: 2360
    };
  }

  const STANDEE_BASE_WIDTH = 54;
  const STANDEE_SUPERSAMPLE = 4;

  function isMapSheetVisibleOnTable(m) {
    if (!m || !m.isConnected || !tableWorld || !tableWorld.contains(m)) return false;
    return !(
      m.style.display === 'none' ||
      m.classList.contains('in-folder') ||
      m.classList.contains('is-minimized') ||
      m.classList.contains('is-shaded') ||
      m.classList.contains('is-lifted')
    );
  }

  function getMapCanvasRectInView(mapEl) {
    if (!mapEl) return null;
    const mx = parseFloat(mapEl.style.left) || mapEl.offsetLeft || 0;
    const my = parseFloat(mapEl.style.top) || mapEl.offsetTop || 0;
    const canvasEl = mapEl.querySelector('.map-canvas-container');
    if (!canvasEl) {
      const mw = mapEl.offsetWidth || parseFloat(mapEl.style.width) || 1190;
      const mh = mapEl.offsetHeight || parseFloat(mapEl.style.height) || 770;
      const titleH = (mapEl.querySelector('.paper-title-bar')?.offsetHeight) || 26;
      const tbH = (mapEl.querySelector('.map-toolbar')?.offsetHeight) || 34;
      return { left: mx + 2, top: my + 2 + titleH + tbH, width: Math.max(0, mw - 4), height: Math.max(0, mh - titleH - tbH - 4) };
    }
    let ox = 0;
    let oy = 0;
    let cur = canvasEl;
    while (cur && cur !== mapEl) {
      ox += cur.offsetLeft;
      oy += cur.offsetTop;
      const parent = cur.offsetParent;
      if (parent && parent !== mapEl) {
        ox += parent.clientLeft || 0;
        oy += parent.clientTop || 0;
      }
      cur = parent;
    }
    const left = mx + (mapEl.clientLeft || 0) + ox;
    const top = my + (mapEl.clientTop || 0) + oy;
    const width = canvasEl.offsetWidth || Math.max(0, (mapEl.offsetWidth || 1190) - 4);
    const height = canvasEl.offsetHeight || Math.max(0, (mapEl.offsetHeight || 770) - oy - 4);
    return { left, top, width, height };
  }

  function findMapUnderStandee(viewX, viewY) {
    if (!tableWorld) return null;
    const maps = Array.from(tableWorld.querySelectorAll('.tabloid-map-sheet'));
    let best = null;
    let bestZ = -Infinity;
    maps.forEach((m, idx) => {
      if (!isMapSheetVisibleOnTable(m)) return;
      const rect = getMapCanvasRectInView(m);
      if (!rect) return;
      if (viewX >= rect.left && viewX <= rect.left + rect.width && viewY >= rect.top && viewY <= rect.top + rect.height) {
        const z = (parseInt(m.style.zIndex, 10) || 10) * 1000 + idx;
        if (z >= bestZ) {
          bestZ = z;
          best = {
            mapEl: m,
            mapId: m.dataset.mapId || '',
            canvasRect: rect,
            gridScale: Math.max(15, parseFloat(m.dataset.gridScale) || 35)
          };
        }
      }
    });
    return best;
  }

  function updateStandeeMapAnchor(cur, viewX, viewY) {
    if (!cur) return;
    const hit = findMapUnderStandee(viewX, viewY);
    if (hit && hit.mapId && hit.canvasRect) {
      cur.mapId = hit.mapId;
      cur.mapU = viewX - hit.canvasRect.left;
      cur.mapV = viewY - hit.canvasRect.top;
    } else {
      cur.mapId = null;
      cur.mapU = null;
      cur.mapV = null;
    }
  }

  function syncAnchoredStandeesForMap(mapEl, scaleRatio = 1, pivot = null, panDelta = null, deleting = false) {
    if (!mapEl) return;
    const mapId = mapEl.dataset.mapId || '';
    if (!mapId) return;
    const visibleOnTable = !deleting && isMapSheetVisibleOnTable(mapEl);
    const rect = visibleOnTable ? getMapCanvasRectInView(mapEl) : null;
    const sheetZ = parseInt(mapEl.style.zIndex || '10', 10) || 10;
    const invDeg = (360 - ((S.currentViewRotation % 360 + 360) % 360)) % 360;

    S.standees.forEach(st => {
      if (!st || st.mapId !== mapId) return;
      const el = tableWorld ? tableWorld.querySelector(`.table-standee[data-standee-id="${CSS.escape(st.id)}"]`) : null;
      if (deleting) {
        st.mapId = null;
        st.mapU = null;
        st.mapV = null;
        if (el) {
          el.style.display = '';
          el.style.zIndex = '';
        }
        return;
      }
      if (typeof st.mapU !== 'number' || typeof st.mapV !== 'number') return;
      if (scaleRatio && scaleRatio !== 1 && Number.isFinite(scaleRatio)) {
        if (pivot && Number.isFinite(pivot.x) && Number.isFinite(pivot.y)) {
          st.mapU = pivot.x + (st.mapU - pivot.x) * scaleRatio;
          st.mapV = pivot.y + (st.mapV - pivot.y) * scaleRatio;
        } else {
          st.mapU = st.mapU * scaleRatio;
          st.mapV = st.mapV * scaleRatio;
        }
      }
      if (panDelta && (panDelta.dx || panDelta.dy)) {
        st.mapU += panDelta.dx;
        st.mapV += panDelta.dy;
      }
      if (visibleOnTable && rect) {
        const vx = rect.left + st.mapU;
        const vy = rect.top + st.mapV;
        const wp = rotatePointCW(vx, vy, WORLD_SIZE / 2, WORLD_SIZE / 2, invDeg);
        st.x = Math.max(40, Math.min(WORLD_SIZE - 40, wp.x));
        st.y = Math.max(40, Math.min(WORLD_SIZE - 40, wp.y));
        if (el && !el.classList.contains('is-dragging')) {
          el.style.display = '';
          el.style.left = `${Math.round(vx)}px`;
          el.style.top = `${Math.round(vy)}px`;
          el.style.zIndex = String(sheetZ + 2);
        }
      } else if (el && !el.classList.contains('is-dragging')) {
        el.style.display = 'none';
      }
    });

    syncTableFogMirrorForMap(mapEl, deleting);
    syncAllStandeeMapScales();
    renderLiftedMapStandees();
    if (window.refreshMinimap) window.refreshMinimap();
  }
  window.syncAnchoredStandeesForMap = syncAnchoredStandeesForMap;

  function isPointCoveredByMapFog(mapEl, u, v) {
    if (!mapEl || typeof u !== 'number' || typeof v !== 'number') return false;
    const mapId = mapEl.dataset.mapId || '';
    if (!mapId) return false;
    const fogMask = mapEl.querySelector(`#fog-mask-${CSS.escape(mapId)}`);
    if (!fogMask || fogMask.children.length === 0) return false;
    let covered = false;
    Array.from(fogMask.children).forEach(el => {
      const fill = String(el.getAttribute('fill') || '').trim().toLowerCase();
      const isCover = fill === 'white' || fill === '#fff' || fill === '#ffffff';
      const isReveal = fill === 'black' || fill === '#000' || fill === '#000000';
      if (!isCover && !isReveal) return;
      if (el.getAttribute('width') === '100%' && el.getAttribute('height') === '100%') {
        covered = isCover;
        return;
      }
      const rx = parseFloat(el.getAttribute('x') || '0');
      const ry = parseFloat(el.getAttribute('y') || '0');
      const rw = parseFloat(el.getAttribute('width') || '0');
      const rh = parseFloat(el.getAttribute('height') || '0');
      if (u >= rx && u <= rx + rw && v >= ry && v <= ry + rh) {
        covered = isCover;
      }
    });
    return covered;
  }

  function syncTableFogMirrorForMap(mapEl, deleting = false) {
    if (!tableWorld || !mapEl) return;
    const mapId = mapEl.dataset.mapId || '';
    if (!mapId) return;
    let mirror = tableWorld.querySelector(`.table-fog-mirror[data-fog-map-id="${CSS.escape(mapId)}"]`);
    const fogMask = mapEl.querySelector(`#fog-mask-${CSS.escape(mapId)}`);
    const hasFog = !!(fogMask && fogMask.children.length > 0);
    const visibleOnTable = !deleting && hasFog && isMapSheetVisibleOnTable(mapEl);
    const rect = visibleOnTable ? getMapCanvasRectInView(mapEl) : null;
    if (!visibleOnTable || !rect) {
      if (mirror) mirror.remove();
      mapEl.classList.remove('has-table-fog-mirror');
      return;
    }
    if (!mirror) {
      mirror = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      mirror.setAttribute('class', 'table-fog-mirror');
      mirror.dataset.fogMapId = mapId;
      mirror.innerHTML = `<defs><mask id="table-fog-mask-${mapId}"></mask></defs><rect width="100%" height="100%" fill="#2b1742" mask="url(#table-fog-mask-${mapId})"/>`;
      tableWorld.appendChild(mirror);
    }
    const mirrorMask = mirror.querySelector(`#table-fog-mask-${CSS.escape(mapId)}`);
    if (mirrorMask && mirrorMask.innerHTML !== fogMask.innerHTML) {
      mirrorMask.innerHTML = fogMask.innerHTML;
    }
    const sheetZ = parseInt(mapEl.style.zIndex || '12', 10) || 12;
    mirror.style.left = `${Math.round(rect.left)}px`;
    mirror.style.top = `${Math.round(rect.top)}px`;
    mirror.style.width = `${Math.round(rect.width)}px`;
    mirror.style.height = `${Math.round(rect.height)}px`;
    mirror.style.zIndex = String(sheetZ + 3);
    mapEl.classList.add('has-table-fog-mirror');
  }
  window.syncTableFogMirrorForMap = syncTableFogMirrorForMap;

  function isPointCoveredByHigherSheet(viewX, viewY, ownSheetEl, ownSheetZ) {
    if (!tableWorld || !ownSheetEl) return false;
    const sheets = tableWorld.querySelectorAll('.letter-paper-sheet');
    for (const s of sheets) {
      if (s === ownSheetEl || s.id === 'person-sheet') continue;
      if (s.classList.contains('is-lifted') || s.classList.contains('in-folder') || s.classList.contains('is-minimized') || s.classList.contains('is-shaded')) continue;
      if (s.style.display === 'none' || s.dataset.onTable === 'false') continue;
      const sz = parseInt(s.style.zIndex || '12', 10) || 12;
      if (sz <= ownSheetZ) continue;
      const left = Number.isFinite(parseFloat(s.style.left)) ? parseFloat(s.style.left) : s.offsetLeft;
      const top = Number.isFinite(parseFloat(s.style.top)) ? parseFloat(s.style.top) : s.offsetTop;
      const dims = getSheetBaseDimensions(s);
      const w = s.offsetWidth || dims.w;
      const h = s.offsetHeight || dims.h;
      if (viewX >= left && viewX <= left + w && viewY >= top && viewY <= top + h) {
        return true;
      }
    }
    return false;
  }

  // Anchor standees & tokens placed on tabletop boards/papers so they move/hide/stack with the sheet
  const BOARD_ANCHOR_SELECTOR = '.initiative-board-sheet, .drawing-sheet, .handout-sheet, .tabloid-map-sheet, .character-sheet';
  function isBoardAnchorSheet(sheetEl) {
    return !!(sheetEl && (
      sheetEl.classList.contains('initiative-board-sheet') ||
      sheetEl.classList.contains('drawing-sheet') ||
      sheetEl.classList.contains('handout-sheet') ||
      sheetEl.classList.contains('tabloid-map-sheet') ||
      sheetEl.classList.contains('character-sheet')
    ));
  }
  function findBoardAnchorSheetById(sheetId) {
    if (!tableWorld || !sheetId) return null;
    const esc = CSS.escape(sheetId);
    return tableWorld.querySelector(
      `.initiative-board-sheet[data-note-id="${esc}"], .drawing-sheet[data-note-id="${esc}"], .handout-sheet[data-note-id="${esc}"], .tabloid-map-sheet[data-map-id="${esc}"], .character-sheet[id="${esc}"]`
    );
  }

  function isInitiativeSheetVisibleOnTable(sheetEl) {
    if (!sheetEl || !sheetEl.isConnected) return false;
    if (sheetEl.style.display === 'none') return false;
    if (sheetEl.classList.contains('in-folder') || sheetEl.classList.contains('is-minimized') || sheetEl.classList.contains('is-shaded')) return false;
    if (sheetEl.dataset.folderId === 'folder-bin') return false;
    return true;
  }

  function findInitiativeSheetUnderPoint(viewX, viewY) {
    if (!tableWorld) return null;
    const sheets = Array.from(tableWorld.querySelectorAll(BOARD_ANCHOR_SELECTOR));
    let best = null;
    let bestZ = -Infinity;
    sheets.forEach(s => {
      if (!isInitiativeSheetVisibleOnTable(s)) return;
      const left = Number.isFinite(parseFloat(s.style.left)) ? parseFloat(s.style.left) : s.offsetLeft;
      const top = Number.isFinite(parseFloat(s.style.top)) ? parseFloat(s.style.top) : s.offsetTop;
      const dims = getSheetBaseDimensions(s);
      const w = s.offsetWidth || dims.w;
      const h = s.offsetHeight || dims.h;
      if (viewX >= left && viewX <= left + w && viewY >= top && viewY <= top + h) {
        const z = parseInt(s.style.zIndex || '0', 10) || 0;
        if (z >= bestZ) {
          bestZ = z;
          best = { sheetEl: s, initSheetId: s.dataset.noteId || s.dataset.mapId || s.id, left, top, w, h };
        }
      }
    });
    return best;
  }

  function updateEntityInitiativeAnchor(entity, viewX, viewY) {
    if (!entity) return;
    if (entity.mapId) {
      entity.initSheetId = null;
      entity.initU = null;
      entity.initV = null;
      return;
    }
    const hit = findInitiativeSheetUnderPoint(viewX, viewY);
    if (hit && hit.initSheetId) {
      entity.initSheetId = hit.initSheetId;
      entity.initU = viewX - hit.left;
      entity.initV = viewY - hit.top;
    } else {
      entity.initSheetId = null;
      entity.initU = null;
      entity.initV = null;
    }
  }
  window.updateEntityInitiativeAnchor = updateEntityInitiativeAnchor;

  function syncAnchoredEntitiesForInitiativeSheet(sheetEl, deleting = false) {
    if (!sheetEl) return;
    const initId = sheetEl.dataset.noteId || sheetEl.dataset.mapId || sheetEl.id;
    if (!initId) return;
    const visible = !deleting && isInitiativeSheetVisibleOnTable(sheetEl);
    const left = Number.isFinite(parseFloat(sheetEl.style.left)) ? parseFloat(sheetEl.style.left) : sheetEl.offsetLeft;
    const top = Number.isFinite(parseFloat(sheetEl.style.top)) ? parseFloat(sheetEl.style.top) : sheetEl.offsetTop;
    const invDeg = (360 - ((S.currentViewRotation % 360 + 360) % 360)) % 360;

    const sheetZ = (parseInt(sheetEl.style.zIndex || '10', 10) || 10);

    S.standees.forEach(st => {
      if (!st || st.initSheetId !== initId) return;
      const el = tableWorld ? tableWorld.querySelector(`.table-standee[data-standee-id="${CSS.escape(st.id)}"]`) : null;
      if (deleting) {
        st.initSheetId = null;
        st.initU = null;
        st.initV = null;
        if (el) {
          el.style.display = '';
          el.style.zIndex = '';
        }
        return;
      }
      if (visible && typeof st.initU === 'number' && typeof st.initV === 'number') {
        const vx = left + st.initU;
        const vy = top + st.initV;
        const wp = rotatePointCW(vx, vy, WORLD_SIZE / 2, WORLD_SIZE / 2, invDeg);
        st.x = Math.max(40, Math.min(WORLD_SIZE - 40, wp.x));
        st.y = Math.max(40, Math.min(WORLD_SIZE - 40, wp.y));
        if (el && !el.classList.contains('is-dragging')) {
          el.style.display = '';
          el.style.left = `${Math.round(vx)}px`;
          el.style.top = `${Math.round(vy)}px`;
          el.style.zIndex = String(sheetZ + 2);
        }
      } else if (el) {
        el.style.display = 'none';
      }
    });

    S.tableTokens.forEach(tk => {
      if (!tk || tk.initSheetId !== initId) return;
      const el = tableWorld ? tableWorld.querySelector(`.table-token[data-token-id="${CSS.escape(tk.id)}"]`) : null;
      if (deleting) {
        tk.initSheetId = null;
        tk.initU = null;
        tk.initV = null;
        if (el) {
          el.style.display = '';
          el.style.zIndex = '';
        }
        return;
      }
      if (visible && typeof tk.initU === 'number' && typeof tk.initV === 'number') {
        const vx = left + tk.initU;
        const vy = top + tk.initV;
        const wp = rotatePointCW(vx, vy, WORLD_SIZE / 2, WORLD_SIZE / 2, invDeg);
        tk.x = Math.max(40, Math.min(WORLD_SIZE - 40, wp.x));
        tk.y = Math.max(40, Math.min(WORLD_SIZE - 40, wp.y));
        if (el && !el.classList.contains('is-dragging')) {
          el.style.display = '';
          el.style.left = `${Math.round(vx)}px`;
          el.style.top = `${Math.round(vy)}px`;
          el.style.zIndex = String(sheetZ + 1);
        }
      } else if (el) {
        el.style.display = 'none';
      }
    });
  }
  window.syncAnchoredEntitiesForInitiativeSheet = syncAnchoredEntitiesForInitiativeSheet;

  // Render & interact with anchored standees and tokens directly on maximized (.is-lifted) maps
  let activeLiftedStandeeDrag = null;
  let activeLiftedTokenDrag = null;

  function getLiftedCanvasOffset(mapEl) {
    const canvasEl = mapEl ? mapEl.querySelector('.map-canvas-container') : null;
    let ox = 2;
    let oy = 28;
    if (canvasEl && mapEl) {
      let lx = 0, ly = 0, cur = canvasEl;
      while (cur && cur !== mapEl) {
        lx += cur.offsetLeft;
        ly += cur.offsetTop;
        const parent = cur.offsetParent;
        if (parent && parent !== mapEl) {
          lx += parent.clientLeft || 0;
          ly += parent.clientTop || 0;
        }
        cur = parent;
      }
      ox = (mapEl.clientLeft || 0) + lx;
      oy = (mapEl.clientTop || 0) + ly;
    }
    return { ox, oy };
  }

  function syncStandeeWorldFromLiftedMap(st, mapEl) {
    if (!st || !mapEl || typeof st.mapU !== 'number' || typeof st.mapV !== 'number') return;
    const prePos = mapEl._preLiftPos;
    if (!prePos) return;
    const { ox, oy } = getLiftedCanvasOffset(mapEl);
    const vx = prePos.left + ox + st.mapU;
    const vy = prePos.top + oy + st.mapV;
    const invDeg = (360 - ((S.currentViewRotation % 360 + 360) % 360)) % 360;
    const wp = rotatePointCW(vx, vy, WORLD_SIZE / 2, WORLD_SIZE / 2, invDeg);
    st.x = Math.max(40, Math.min(WORLD_SIZE - 40, wp.x));
    st.y = Math.max(40, Math.min(WORLD_SIZE - 40, wp.y));
  }

  function syncTokenWorldFromLiftedMap(tok, mapEl) {
    if (!tok || !mapEl || typeof tok.initU !== 'number' || typeof tok.initV !== 'number') return;
    const prePos = mapEl._preLiftPos;
    if (!prePos) return;
    const vx = prePos.left + tok.initU;
    const vy = prePos.top + tok.initV;
    const invDeg = (360 - ((S.currentViewRotation % 360 + 360) % 360)) % 360;
    const wp = rotatePointCW(vx, vy, WORLD_SIZE / 2, WORLD_SIZE / 2, invDeg);
    tok.x = Math.max(40, Math.min(WORLD_SIZE - 40, wp.x));
    tok.y = Math.max(40, Math.min(WORLD_SIZE - 40, wp.y));
  }

  window.addEventListener('pointermove', (e) => {
    if (activeLiftedTokenDrag && e.pointerId === activeLiftedTokenDrag.pointerId) {
      const drag = activeLiftedTokenDrag;
      const cur = S.tableTokens.find(tk => tk.id === drag.tokenId);
      if (!cur || !drag.el || !drag.el.isConnected || !drag.mapEl || !drag.mapEl.classList.contains('is-lifted')) {
        activeLiftedTokenDrag = null;
        window._isDraggingSheet = false;
        return;
      }
      const dist = Math.hypot(e.clientX - drag.startClient.x, e.clientY - drag.startClient.y);
      if (!drag.hasDragged && dist >= 4) {
        drag.hasDragged = true;
        closeEntityActionPopup();
        drag.el.classList.add('is-dragging');
      }
      if (!drag.hasDragged) return;
      const tf = window.getTabletopTransform ? window.getTabletopTransform() : { inspectScale: 1 };
      const sc = tf.inspectScale || 1;
      const canvasEl = drag.mapEl.querySelector('.map-canvas-container');
      const maxW = (canvasEl && canvasEl.clientWidth) || 1180;
      const maxH = (canvasEl && canvasEl.clientHeight) || 700;
      const nextCX = Math.max(12, Math.min(maxW - 12, drag.origCX + (e.clientX - drag.startClient.x) / sc));
      const nextCY = Math.max(12, Math.min(maxH - 12, drag.origCY + (e.clientY - drag.startClient.y) / sc));
      const { ox, oy } = getLiftedCanvasOffset(drag.mapEl);
      cur.initU = Math.round(nextCX + ox);
      cur.initV = Math.round(nextCY + oy);
      drag.el.style.left = `${Math.round(nextCX)}px`;
      drag.el.style.top = `${Math.round(nextCY)}px`;
      syncTokenWorldFromLiftedMap(cur, drag.mapEl);
      return;
    }
    if (!activeLiftedStandeeDrag || e.pointerId !== activeLiftedStandeeDrag.pointerId) return;
    const drag = activeLiftedStandeeDrag;
    const cur = S.standees.find(st => st.id === drag.standeeId);
    if (!cur || !drag.el || !drag.el.isConnected || !drag.mapEl || !drag.mapEl.classList.contains('is-lifted')) {
      activeLiftedStandeeDrag = null;
      window._isDraggingSheet = false;
      return;
    }
    const dist = Math.hypot(e.clientX - drag.startClient.x, e.clientY - drag.startClient.y);
    if (!drag.hasDragged && dist >= 4) {
      drag.hasDragged = true;
      closeEntityActionPopup();
      drag.el.classList.add('is-dragging');
    }
    if (!drag.hasDragged) return;
    const tf = window.getTabletopTransform ? window.getTabletopTransform() : { inspectScale: 1 };
    const sc = tf.inspectScale || 1;
    const canvasEl = drag.mapEl.querySelector('.map-canvas-container');
    const maxW = (canvasEl && canvasEl.clientWidth) || 1180;
    const maxH = (canvasEl && canvasEl.clientHeight) || 700;
    const nextU = Math.max(8, Math.min(maxW - 8, drag.origU + (e.clientX - drag.startClient.x) / sc));
    const nextV = Math.max(8, Math.min(maxH - 8, drag.origV + (e.clientY - drag.startClient.y) / sc));
    cur.mapU = nextU;
    cur.mapV = nextV;
    drag.el.style.left = `${Math.round(nextU)}px`;
    drag.el.style.top = `${Math.round(nextV)}px`;
    syncStandeeWorldFromLiftedMap(cur, drag.mapEl);
  });

  const endActiveLiftedStandeeDrag = (e) => {
    if (activeLiftedTokenDrag && (!e || e.pointerId === activeLiftedTokenDrag.pointerId)) {
      const { tokenId, el, hasDragged, pointerId } = activeLiftedTokenDrag;
      activeLiftedTokenDrag = null;
      window._isDraggingSheet = false;
      if (el) {
        el.classList.remove('is-dragging');
        try { el.releasePointerCapture(pointerId); } catch (_) {}
      }
      if (!hasDragged && e && e.type === 'pointerup' && el && el.isConnected) {
        openTableTokenPopup(tokenId, el);
      } else if (hasDragged) {
        renderTableTokens();
        scheduleAutoSave();
      }
      return;
    }
    if (!activeLiftedStandeeDrag || (e && e.pointerId !== activeLiftedStandeeDrag.pointerId)) return;
    const { standeeId, el, hasDragged, pointerId } = activeLiftedStandeeDrag;
    activeLiftedStandeeDrag = null;
    window._isDraggingSheet = false;
    if (el) {
      el.classList.remove('is-dragging');
      try { el.releasePointerCapture(pointerId); } catch (_) {}
    }
    if (!hasDragged && e && e.type === 'pointerup' && el && el.isConnected) {
      openStandeePopup(standeeId, el);
    } else if (hasDragged) {
      window._suppressTableClickUntil = performance.now() + 350;
      scheduleAutoSave();
    }
  };
  window.addEventListener('pointerup', endActiveLiftedStandeeDrag);
  window.addEventListener('pointercancel', endActiveLiftedStandeeDrag);
  window.addEventListener('blur', () => {
    if (activeLiftedTokenDrag) endActiveLiftedStandeeDrag(null);
    if (activeLiftedStandeeDrag) endActiveLiftedStandeeDrag(null);
  });

  function renderLiftedMapStandees() {
    document.querySelectorAll('.tabloid-map-sheet .map-lifted-standees-layer').forEach(layer => {
      const mapEl = layer.closest('.tabloid-map-sheet');
      if (!mapEl || !mapEl.classList.contains('is-lifted')) {
        if (layer.childElementCount > 0) layer.innerHTML = '';
        return;
      }
      const mapId = mapEl.dataset.mapId || '';
      const gridScale = Math.max(15, parseFloat(mapEl.dataset.gridScale) || 35);
      const anchored = S.standees.filter(st => st && st.mapId === mapId && typeof st.mapU === 'number' && typeof st.mapV === 'number');

      const existing = new Map();
      layer.querySelectorAll('.map-lifted-standee').forEach(el => {
        existing.set(el.dataset.standeeId, el);
      });
      const liveIds = new Set();

      anchored.forEach(s => {
        resolveStandeeAppearance(s);
        liveIds.add(s.id);
        let el = existing.get(s.id);
        if (!el) {
          el = document.createElement('div');
          el.className = 'map-lifted-standee';
          el.dataset.standeeId = s.id;
          el.innerHTML = `<div class="map-lifted-standee-art-slot"></div><div class="map-lifted-standee-life-bar" hidden><div class="map-lifted-standee-life-fill"></div></div><span class="map-lifted-standee-label"></span>`;
          el.addEventListener('click', (e) => e.stopPropagation());
          el.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            if (mapEl.dataset.activeTool && mapEl.dataset.activeTool !== 'select') return;
            e.stopPropagation();
            e.preventDefault();
            const cur = S.standees.find(st => st.id === s.id);
            if (!cur) return;
            layer.querySelectorAll('.map-lifted-standee').forEach(n => n.classList.remove('is-selected'));
            el.classList.add('is-selected');
            window._isDraggingSheet = true;
            activeLiftedStandeeDrag = {
              standeeId: s.id,
              mapEl,
              el,
              pointerId: e.pointerId,
              hasDragged: false,
              startClient: { x: e.clientX, y: e.clientY },
              origU: cur.mapU,
              origV: cur.mapV
            };
            try { el.setPointerCapture(e.pointerId); } catch (_) {}
          });
          layer.appendChild(el);
        }

        const sizeMult = [1, 2, 3].includes(Number(s.sizeMult)) ? Number(s.sizeMult) : 1;
        const cardW = Math.max(24, Math.round(gridScale * sizeMult));
        const cardH = Math.round(cardW * 1.3);
        const effectiveColor = s.customColor || s.ownerColor || getLocalOwnerColor();
        const resolvedIcon = resolveIconId(s.iconId || 'cowled');

        el.style.width = `${cardW}px`;
        el.style.height = `${cardH}px`;
        el.style.setProperty('--standee-color', effectiveColor);
        el.classList.toggle('is-selected', selectedStandeeIds.has(s.id));
        el.dataset.charId = s.charId || '';
        el.dataset.iconId = resolvedIcon;
        el.title = `${s.name || 'Standee'} (Click for options, drag to move on map)`;

        if (!el.classList.contains('is-dragging')) {
          el.style.left = `${Math.round(s.mapU)}px`;
          el.style.top = `${Math.round(s.mapV)}px`;
        }

        const artSlot = el.querySelector('.map-lifted-standee-art-slot');
        if (artSlot && artSlot.dataset.renderedIcon !== resolvedIcon) {
          artSlot.innerHTML = getGameIconSvg(resolvedIcon, 'map-lifted-standee-art');
          artSlot.dataset.renderedIcon = resolvedIcon;
        }
        const lbl = el.querySelector('.map-lifted-standee-label');
        if (lbl) lbl.textContent = s.name || 'Standee';
        updateStandeeLifeBar(
          el.querySelector('.map-lifted-standee-life-bar'),
          el.querySelector('.map-lifted-standee-life-fill'),
          s
        );
        const isOwnLifted = S.currentUserRole !== 'gm' && isStandeeAssignedToLocal(s);
        const isLiftedFogged = !!(S.currentUserRole !== 'gm' && !isOwnLifted && isPointCoveredByMapFog(mapEl, s.mapU, s.mapV));
        el.classList.toggle('is-own-assigned', isOwnLifted);
        el.classList.toggle('is-fogged-hidden', isLiftedFogged);
      });

      existing.forEach((el, id) => {
        if (!liveIds.has(id)) el.remove();
      });

      const anchoredTokens = Array.isArray(S.tableTokens)
        ? S.tableTokens.filter(tk => tk && tk.initSheetId === mapId && typeof tk.initU === 'number' && typeof tk.initV === 'number')
        : [];
      const existingTokens = new Map();
      layer.querySelectorAll('.map-lifted-token').forEach(el => {
        existingTokens.set(el.dataset.tokenId, el);
      });
      const liveTokenIds = new Set();
      const { ox, oy } = getLiftedCanvasOffset(mapEl);

      anchoredTokens.forEach(t => {
        liveTokenIds.add(t.id);
        let el = existingTokens.get(t.id);
        if (!el) {
          el = document.createElement('div');
          el.className = 'map-lifted-token';
          el.dataset.tokenId = t.id;
          el.innerHTML = `<div class="map-lifted-token-art-slot" style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;pointer-events:none;border-radius:50%;overflow:hidden;"></div><span class="map-lifted-token-label"></span>`;
          el.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            if (mapEl.dataset.activeTool && mapEl.dataset.activeTool !== 'select') return;
            e.stopPropagation();
            e.preventDefault();
            const cur = S.tableTokens.find(tk => tk.id === t.id);
            if (!cur) return;
            layer.querySelectorAll('.map-lifted-standee, .map-lifted-token').forEach(n => n.classList.remove('is-selected'));
            el.classList.add('is-selected');
            const curOffset = getLiftedCanvasOffset(mapEl);
            const origCX = (typeof cur.initU === 'number' ? cur.initU : 120) - curOffset.ox;
            const origCY = Math.max(14, (typeof cur.initV === 'number' ? cur.initV : 120) - curOffset.oy);
            window._isDraggingSheet = true;
            activeLiftedTokenDrag = {
              tokenId: t.id,
              mapEl,
              el,
              pointerId: e.pointerId,
              hasDragged: false,
              startClient: { x: e.clientX, y: e.clientY },
              origCX,
              origCY
            };
            try { el.setPointerCapture(e.pointerId); } catch (_) {}
          });
          layer.appendChild(el);
        }

        const szMult = [0.25, 0.5, 1, 2].includes(Number(t.sizeMult)) ? Number(t.sizeMult) : 1;
        const diameter = Math.max(16, Math.round(69 * szMult));
        const col = t.color || getLocalOwnerColor();
        const iconId = resolveIconId(t.iconId || 'luck');
        const safeAvatar = isSafeAvatarDataUrl(t.avatarUrl) ? t.avatarUrl : '';

        el.style.width = `${diameter}px`;
        el.style.height = `${diameter}px`;
        el.style.setProperty('--token-color', col);
        el.classList.toggle('is-selected', selectedTokenIds.has(t.id));
        el.dataset.iconId = iconId;
        el.title = `${t.label || getGameIconDef(iconId).label} (Click for options, drag to move on sheet)`;

        if (!el.classList.contains('is-dragging')) {
          el.style.left = `${Math.round(Math.max(14, t.initU - ox))}px`;
          el.style.top = `${Math.round(Math.max(14, t.initV - oy))}px`;
        }

        const artSlot = el.querySelector('.map-lifted-token-art-slot');
        if (artSlot) {
          if (safeAvatar) {
            if (artSlot.dataset.renderedAvatar !== safeAvatar) {
              artSlot.innerHTML = '';
              const img = document.createElement('img');
              img.className = 'map-lifted-token-avatar';
              img.src = safeAvatar;
              img.alt = t.label || 'Token';
              artSlot.appendChild(img);
              artSlot.dataset.renderedAvatar = safeAvatar;
              artSlot.dataset.renderedIcon = '';
            }
          } else if (artSlot.dataset.renderedIcon !== iconId || artSlot.dataset.renderedAvatar) {
            artSlot.innerHTML = getGameIconSvg(iconId, 'map-lifted-token-art');
            artSlot.dataset.renderedIcon = iconId;
            artSlot.dataset.renderedAvatar = '';
          }
        }
        const lbl = el.querySelector('.map-lifted-token-label');
        if (lbl) {
          if (t.label && t.label.trim()) {
            lbl.textContent = t.label.trim();
            lbl.style.display = 'block';
          } else {
            lbl.style.display = 'none';
          }
        }
      });

      existingTokens.forEach((el, id) => {
        if (!liveTokenIds.has(id)) el.remove();
      });
    });
  }
  window.renderLiftedMapStandees = renderLiftedMapStandees;

  function syncStandeeMapScaleForEl(el) {
    if (!el) return;
    const wrap = el.querySelector('.standee-scale-wrap');
    if (!wrap) return;
    const cur = S.standees.find(st => st.id === el.dataset.standeeId);
    const sizeMult = (cur && [1, 2, 3].includes(Number(cur.sizeMult))) ? Number(cur.sizeMult) : 1;
    const vx = parseFloat(el.style.left) || 0;
    const vy = parseFloat(el.style.top) || 0;
    const ownMapEl = (!el.classList.contains('is-dragging') && cur && cur.mapId)
      ? document.querySelector(`.tabloid-map-sheet[data-map-id="${CSS.escape(cur.mapId)}"]`)
      : null;
    const hit = ownMapEl
      ? { mapEl: ownMapEl, mapId: cur.mapId, gridScale: Math.max(15, parseFloat(ownMapEl.dataset.gridScale) || 35) }
      : findMapUnderStandee(vx, vy);
    if (cur && hit && !cur.mapId && !el.classList.contains('is-dragging') && hit.canvasRect) {
      cur.mapId = hit.mapId;
      cur.mapU = vx - hit.canvasRect.left;
      cur.mapV = vy - hit.canvasRect.top;
    }
    const scale = hit
      ? Math.max(0.28, Math.min(6.0, (hit.gridScale * sizeMult) / STANDEE_BASE_WIDTH))
      : sizeMult;
    const renderScale = scale / STANDEE_SUPERSAMPLE;
    el.dataset.onMapId = hit ? hit.mapId : '';
    el.dataset.mapScale = scale.toFixed(4);
    el.dataset.sizeMult = String(sizeMult);
    el.classList.toggle('is-on-map', !!hit);
    wrap.style.transform = `scale3d(${renderScale.toFixed(5)}, ${renderScale.toFixed(5)}, ${renderScale.toFixed(5)})`;
    if (el.classList.contains('is-dragging')) {
      el.style.zIndex = '';
      el.classList.remove('is-covered-by-sheet', 'is-fogged-hidden');
    } else if (hit && hit.mapEl) {
      const mapZ = parseInt(hit.mapEl.style.zIndex || '15', 10) || 15;
      const ownAssigned = S.currentUserRole !== 'gm' && isStandeeAssignedToLocal(cur);
      const underFog = !!(cur && typeof cur.mapU === 'number' && typeof cur.mapV === 'number' && isPointCoveredByMapFog(hit.mapEl, cur.mapU, cur.mapV));
      const fogged = !!(S.currentUserRole !== 'gm' && underFog && !ownAssigned);
      el.style.zIndex = String(ownAssigned && underFog ? mapZ + 4 : mapZ + 2);
      const covered = isPointCoveredByHigherSheet(vx, vy, hit.mapEl, mapZ);
      el.classList.toggle('is-covered-by-sheet', covered);
      el.classList.toggle('is-fogged-hidden', fogged);
    } else if (cur && cur.initSheetId && tableWorld) {
      const initEl = findBoardAnchorSheetById(cur.initSheetId);
      if (initEl) {
        const initZ = parseInt(initEl.style.zIndex || '12', 10) || 12;
        el.style.zIndex = String(initZ + 2);
        const covered = isPointCoveredByHigherSheet(vx, vy, initEl, initZ);
        el.classList.toggle('is-covered-by-sheet', covered);
      } else {
        el.style.zIndex = '';
        el.classList.remove('is-covered-by-sheet');
      }
      el.classList.remove('is-fogged-hidden');
    } else {
      el.style.zIndex = '';
      el.classList.remove('is-covered-by-sheet', 'is-fogged-hidden');
    }
  }

  function syncAllStandeeMapScales() {
    if (!tableWorld) return;
    tableWorld.querySelectorAll('.tabloid-map-sheet').forEach(m => syncTableFogMirrorForMap(m, false));
    tableWorld.querySelectorAll('.table-fog-mirror').forEach(mir => {
      const mid = mir.dataset.fogMapId || '';
      if (!mid || !tableWorld.querySelector(`.tabloid-map-sheet[data-map-id="${CSS.escape(mid)}"]`)) {
        mir.remove();
      }
    });
    tableWorld.querySelectorAll('.table-standee').forEach(syncStandeeMapScaleForEl);
  }
  window.syncStandeeMapScales = syncAllStandeeMapScales;

  function renderTableStandees() {
    if (!tableWorld) return;
    const existingEls = new Map();
    tableWorld.querySelectorAll('.table-standee').forEach(el => {
      existingEls.set(el.dataset.standeeId, el);
    });

    const liveIds = new Set();
    S.standees.forEach(s => {
      if (!s || !s.id) return;
      resolveStandeeAppearance(s);
      liveIds.add(s.id);

      let el = existingEls.get(s.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'table-standee';
        el.dataset.standeeId = s.id;
        el.innerHTML = `
          <div class="standee-scale-wrap">
            <div class="standee-map-base" aria-hidden="true"></div>
            <div class="standee-shadow" aria-hidden="true"></div>
            <div class="standee-card">
              <div class="standee-art-slot" style="display:flex;align-items:center;justify-content:center;pointer-events:none;"></div>
              <div class="standee-life-bar" hidden><div class="standee-life-fill"></div></div>
              <div class="standee-nameplate"></div>
            </div>
          </div>
        `;

        el.addEventListener('click', (e) => e.stopPropagation());
        el.addEventListener('pointerdown', (e) => {
          if (e.button !== 0 || e.altKey) return;
          e.stopPropagation();
          e.preventDefault();
          const cur = S.standees.find(st => st.id === s.id);
          if (!cur) return;
          document.querySelectorAll('.table-token').forEach(tEl => tEl.classList.remove('is-selected'));
          if (e.shiftKey) {
            if (selectedStandeeIds.has(s.id)) {
              selectedStandeeIds.delete(s.id);
              syncStandeeSelectionClasses();
              if (selectedStandeeIds.size !== 1) closeEntityActionPopup();
              return;
            }
            selectedStandeeIds.add(s.id);
            syncStandeeSelectionClasses();
            if (selectedStandeeIds.size > 1) closeEntityActionPopup();
          } else if (!selectedStandeeIds.has(s.id)) {
            selectedStandeeIds.clear();
            selectedStandeeIds.add(s.id);
            syncStandeeSelectionClasses();
          }
          const dragItems = [];
          selectedStandeeIds.forEach(selId => {
            const stObj = S.standees.find(st => st.id === selId);
            const stEl = tableWorld.querySelector(`.table-standee[data-standee-id="${CSS.escape(selId)}"]`);
            if (stObj && stEl) {
              dragItems.push({ id: selId, st: stObj, el: stEl, origX: stObj.x, origY: stObj.y });
            }
          });
          window._isDraggingSheet = true;
          activeStandeeDrag = {
            standeeId: s.id,
            el: el,
            pointerId: e.pointerId,
            hasDragged: false,
            shiftClick: !!e.shiftKey,
            startClient: { x: e.clientX, y: e.clientY },
            startWorld: screenClientToCanonicalWorld(e.clientX, e.clientY),
            items: dragItems
          };
        });

        tableWorld.appendChild(el);
      }

      const effectiveColor = s.customColor || s.ownerColor || getLocalOwnerColor();
      el.style.setProperty('--standee-color', effectiveColor);
      el.classList.toggle('is-selected', selectedStandeeIds.has(s.id));
      el.dataset.charId = s.charId || '';
      const resolvedStandeeIcon = resolveIconId(s.iconId || 'cowled');
      el.dataset.iconId = resolvedStandeeIcon;
      el.title = `${s.name || 'Standee'} (Click for options, drag to move)`;
      const artSlot = el.querySelector('.standee-art-slot');
      if (artSlot && artSlot.dataset.renderedIcon !== resolvedStandeeIcon) {
        artSlot.innerHTML = getGameIconSvg(resolvedStandeeIcon, 'standee-art');
        artSlot.dataset.renderedIcon = resolvedStandeeIcon;
      }
      const plate = el.querySelector('.standee-nameplate');
      if (plate) plate.textContent = s.name || 'Standee';
      updateStandeeLifeBar(
        el.querySelector('.standee-life-bar'),
        el.querySelector('.standee-life-fill'),
        s
      );

      if (!el.classList.contains('is-dragging')) {
        let vp = null;
        let isHiddenWithParent = false;
        let anchorZ = null;
        if (s.mapId && typeof s.mapU === 'number' && typeof s.mapV === 'number') {
          const mapEl = tableWorld.querySelector(`.tabloid-map-sheet[data-map-id="${CSS.escape(s.mapId)}"]`);
          if (isMapSheetVisibleOnTable(mapEl)) {
            const rect = getMapCanvasRectInView(mapEl);
            if (rect) {
              vp = { x: rect.left + s.mapU, y: rect.top + s.mapV };
              const invDeg = (360 - ((S.currentViewRotation % 360 + 360) % 360)) % 360;
              const wp = rotatePointCW(vp.x, vp.y, WORLD_SIZE / 2, WORLD_SIZE / 2, invDeg);
              s.x = Math.max(40, Math.min(WORLD_SIZE - 40, wp.x));
              s.y = Math.max(40, Math.min(WORLD_SIZE - 40, wp.y));
              anchorZ = (parseInt(mapEl.style.zIndex || '10', 10) || 10) + 1;
            }
          } else {
            isHiddenWithParent = true;
          }
        } else if (s.initSheetId) {
          const initEl = findBoardAnchorSheetById(s.initSheetId);
          if (initEl && isInitiativeSheetVisibleOnTable(initEl) && typeof s.initU === 'number' && typeof s.initV === 'number') {
            const left = Number.isFinite(parseFloat(initEl.style.left)) ? parseFloat(initEl.style.left) : initEl.offsetLeft;
            const top = Number.isFinite(parseFloat(initEl.style.top)) ? parseFloat(initEl.style.top) : initEl.offsetTop;
            vp = { x: left + s.initU, y: top + s.initV };
            const invDeg = (360 - ((S.currentViewRotation % 360 + 360) % 360)) % 360;
            const wp = rotatePointCW(vp.x, vp.y, WORLD_SIZE / 2, WORLD_SIZE / 2, invDeg);
            s.x = Math.max(40, Math.min(WORLD_SIZE - 40, wp.x));
            s.y = Math.max(40, Math.min(WORLD_SIZE - 40, wp.y));
            anchorZ = (parseInt(initEl.style.zIndex || '10', 10) || 10) + 1;
          } else {
            isHiddenWithParent = true;
          }
        }
        if (!vp) {
          vp = rotatePointCW(s.x, s.y, WORLD_SIZE / 2, WORLD_SIZE / 2, S.currentViewRotation);
        }
        el.style.display = isHiddenWithParent ? 'none' : '';
        el.style.left = `${Math.round(vp.x)}px`;
        el.style.top = `${Math.round(vp.y)}px`;
        if (anchorZ !== null) el.style.zIndex = String(anchorZ);
      }
    });

    existingEls.forEach((el, id) => {
      if (!liveIds.has(id)) el.remove();
    });

    if (window.updatePersonCircleScale) window.updatePersonCircleScale();
    syncAllStandeeMapScales();
    renderLiftedMapStandees();
    if (window.refreshMinimap) window.refreshMinimap();
  }
  window.refreshTableStandees = renderTableStandees;

  // Flat Tabletop Circular Coin / Item Tokens (Luck Tokens, Treasure & Equipment coins)
  const selectedTokenIds = new Set();
  let activeTokenDrag = null;

  function syncTokenSelectionClasses() {
    if (tableWorld) {
      tableWorld.querySelectorAll('.table-token').forEach(tkEl => {
        tkEl.classList.toggle('is-selected', selectedTokenIds.has(tkEl.dataset.tokenId));
      });
    }
    document.querySelectorAll('.map-lifted-token').forEach(tkEl => {
      tkEl.classList.toggle('is-selected', selectedTokenIds.has(tkEl.dataset.tokenId));
    });
  }
  window.getSelectedTokenIds = () => Array.from(selectedTokenIds);
  window.setSelectedTokenIds = (ids) => {
    selectedTokenIds.clear();
    if (ids) ids.forEach(id => selectedTokenIds.add(id));
    syncTokenSelectionClasses();
  };
  window.clearSelectedTokens = () => {
    selectedTokenIds.clear();
    syncTokenSelectionClasses();
  };

  // Delete or Backspace key deletes all currently selected standees and tokens
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Delete' && e.key !== 'Backspace') return;
    const tag = document.activeElement?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable;
    if (isTyping) return;
    if (document.querySelector('dialog[open]')) return;
    if (selectedStandeeIds.size === 0 && selectedTokenIds.size === 0) return;
    e.preventDefault();
    let changed = false;
    if (selectedStandeeIds.size > 0) {
      S.standees = S.standees.filter(st => !selectedStandeeIds.has(st.id));
      selectedStandeeIds.clear();
      changed = true;
    }
    if (selectedTokenIds.size > 0) {
      S.tableTokens = S.tableTokens.filter(tk => !selectedTokenIds.has(tk.id));
      selectedTokenIds.clear();
      changed = true;
    }
    if (changed) {
      closeEntityActionPopup();
      renderTableStandees();
      renderTableTokens();
      scheduleAutoSave();
    }
  });

  function syncTokenZIndex(t, el) {
    if (!t || !el) return;
    if (el.classList.contains('is-dragging')) {
      el.style.zIndex = '';
      el.classList.remove('is-fogged-hidden');
      return;
    }
    if (t.initSheetId && tableWorld) {
      const initEl = findBoardAnchorSheetById(t.initSheetId);
      if (initEl) {
        const sheetZ = parseInt(initEl.style.zIndex || '10', 10) || 10;
        el.style.zIndex = String(sheetZ + 1);
        let fogged = false;
        if (S.currentUserRole !== 'gm' && initEl.classList.contains('tabloid-map-sheet') && typeof t.initU === 'number' && typeof t.initV === 'number') {
          const canvasRect = getMapCanvasRectInView(initEl);
          const sLeft = Number.isFinite(parseFloat(initEl.style.left)) ? parseFloat(initEl.style.left) : initEl.offsetLeft;
          const sTop = Number.isFinite(parseFloat(initEl.style.top)) ? parseFloat(initEl.style.top) : initEl.offsetTop;
          if (canvasRect) {
            fogged = isPointCoveredByMapFog(initEl, (sLeft + t.initU) - canvasRect.left, (sTop + t.initV) - canvasRect.top);
          }
        }
        el.classList.toggle('is-fogged-hidden', fogged);
        return;
      }
    }
    el.style.zIndex = '';
    el.classList.remove('is-fogged-hidden');
  }

  window.addEventListener('pointermove', (e) => {
    if (!activeTokenDrag || e.pointerId !== activeTokenDrag.pointerId) return;
    const { tokenItems, standeeItems, startWorld, startClient } = activeTokenDrag;
    if ((!tokenItems || tokenItems.length === 0) && (!standeeItems || standeeItems.length === 0)) {
      activeTokenDrag = null;
      window._isDraggingSheet = false;
      return;
    }
    const dist = Math.hypot(e.clientX - startClient.x, e.clientY - startClient.y);
    if (!activeTokenDrag.hasDragged && dist >= 6) {
      activeTokenDrag.hasDragged = true;
      closeEntityActionPopup();
      (tokenItems || []).forEach(it => { if (it.el) { it.el.classList.add('is-dragging'); it.el.style.zIndex = ''; } });
      (standeeItems || []).forEach(it => { if (it.el) it.el.classList.add('is-dragging'); });
    }
    if (!activeTokenDrag.hasDragged) return;
    const nowWorld = screenClientToCanonicalWorld(e.clientX, e.clientY);
    const dwx = nowWorld.x - startWorld.x;
    const dwy = nowWorld.y - startWorld.y;
    (tokenItems || []).forEach(it => {
      if (!it.tk || !it.el || !it.el.isConnected) return;
      it.tk.x = Math.max(40, Math.min(WORLD_SIZE - 40, it.origX + dwx));
      it.tk.y = Math.max(40, Math.min(WORLD_SIZE - 40, it.origY + dwy));
      const vp = rotatePointCW(it.tk.x, it.tk.y, WORLD_SIZE / 2, WORLD_SIZE / 2, S.currentViewRotation);
      it.el.style.left = `${Math.round(vp.x)}px`;
      it.el.style.top = `${Math.round(vp.y)}px`;
    });
    (standeeItems || []).forEach(it => {
      if (!it.st || !it.el || !it.el.isConnected) return;
      it.st.x = Math.max(40, Math.min(WORLD_SIZE - 40, it.origX + dwx));
      it.st.y = Math.max(40, Math.min(WORLD_SIZE - 40, it.origY + dwy));
      const vp = rotatePointCW(it.st.x, it.st.y, WORLD_SIZE / 2, WORLD_SIZE / 2, S.currentViewRotation);
      it.el.style.left = `${Math.round(vp.x)}px`;
      it.el.style.top = `${Math.round(vp.y)}px`;
      updateStandeeMapAnchor(it.st, vp.x, vp.y);
      syncStandeeMapScaleForEl(it.el);
    });
    if (window.broadcastP2PLiveDrag) {
      const liveTokens = (tokenItems || []).filter(it => it.tk).map(it => ({ id: it.tk.id, x: Math.round(it.tk.x), y: Math.round(it.tk.y) }));
      if (liveTokens.length > 0) window.broadcastP2PLiveDrag('token', liveTokens);
      const liveStandees = (standeeItems || []).filter(it => it.st).map(it => ({ id: it.st.id, x: Math.round(it.st.x), y: Math.round(it.st.y) }));
      if (liveStandees.length > 0) window.broadcastP2PLiveDrag('standee', liveStandees);
    }
  });

  function openTableTokenPopup(tokenId, el) {
    const getCur = () => S.tableTokens.find(t => t.id === tokenId);
    const cur = getCur();
    if (!cur || !el) return;
    const findLinkedNoteSheet = (sid) => {
      if (!sid) return null;
      const esc = CSS.escape(sid);
      return document.querySelector(`.letter-paper-sheet[data-note-id="${esc}"]`)
        || document.querySelector(`.letter-paper-sheet[data-map-id="${esc}"]`)
        || document.getElementById(sid);
    };
    const linkedSheet = findLinkedNoteSheet(cur.sourceNoteId);
    const canOpenNoteSheet = !!(linkedSheet && linkedSheet.dataset.folderId !== 'folder-bin');
    const canOpenPlayerSheet = !!(cur.playerId && S.currentUserRole === 'gm' && (S.rosterPlayers.some(rp => rp.id === cur.playerId) || getAllKnownPlayers().some(p => p.id === cur.playerId)));
    const canOpenSheet = canOpenNoteSheet || canOpenPlayerSheet;
    openEntityActionPopup({
      kind: 'table-token',
      iconContext: cur.category || 'token',
      id: tokenId,
      title: `${cur.label || 'Token'} — Token`,
      showSize: true,
      sizeOptions: [0.25, 0.5, 1, 2],
      getAnchorRect: () => (el.querySelector('.table-token-disc') || el).getBoundingClientRect(),
      getSize: () => {
        const v = Number(getCur()?.sizeMult);
        return [0.25, 0.5, 1, 2].includes(v) ? v : 1;
      },
      getAssignedTo: () => {
        const c = getCur();
        if (!c) return '';
        const ls = findLinkedNoteSheet(c.sourceNoteId);
        return (ls && ls.dataset.assignedTo) || c.assignedTo || '';
      },
      onAssign: (targetId, targetName, targetColor) => {
        const c = getCur();
        if (!c) return;
        c.assignedTo = targetId || null;
        c.assignedName = targetName || '';
        if (targetColor) c.color = targetColor;
        const ls = findLinkedNoteSheet(c.sourceNoteId);
        if (ls && typeof assignSheetToPlayer === 'function') {
          assignSheetToPlayer(ls, targetId, targetName);
        } else {
          renderTableTokens();
          scheduleAutoSave();
        }
      },
      getColor: () => getCur()?.color || getLocalOwnerColor(),
      getIcon: () => resolveIconId(getCur()?.iconId || 'luck'),
      onOpenNote: canOpenSheet ? () => {
        const c = getCur();
        if (!c) return;
        if (c.playerId && S.currentUserRole === 'gm' && window.openJudgePlayerSheet) {
          closeEntityActionPopup();
          window.openJudgePlayerSheet(c.playerId);
          return;
        }
        if (!c.sourceNoteId) return;
        const sheetEl = findLinkedNoteSheet(c.sourceNoteId);
        if (!sheetEl || sheetEl.dataset.folderId === 'folder-bin') return;
        sheetEl.dataset.onTable = 'true';
        sheetEl.classList.remove('is-minimized', 'is-shaded');
        syncSheetVisibility(sheetEl);
        sheetEl.style.zIndex = window.allocateSheetZIndex ? window.allocateSheetZIndex() : (S.topZIndex += 4);
        if (window.syncSheetZGroup) window.syncSheetZGroup(sheetEl);
        closeEntityActionPopup();
        if (window.liftItemToInspection) window.liftItemToInspection(sheetEl);
        renderFolderTabs();
        if (window.refreshMinimap) window.refreshMinimap();
        scheduleAutoSave();
      } : null,
      onSize: (sz) => {
        const c = getCur();
        if (!c) return;
        c.sizeMult = sz;
        c.customSized = true;
        delete c._autoPaperScale;
        renderTableTokens();
        scheduleAutoSave();
      },
      onColor: (col) => {
        const c = getCur();
        if (!c) return;
        c.color = col;
        renderTableTokens();
        scheduleAutoSave();
      },
      onIcon: (ic) => {
        const c = getCur();
        if (!c) return;
        c.iconId = ic;
        c.avatarUrl = '';
        renderTableTokens();
        scheduleAutoSave();
      },
      onDuplicate: (count) => {
        const c = getCur();
        if (!c) return;
        const n = Math.max(1, Math.min(8, parseInt(count, 10) || 1));
        const szMult = [0.25, 0.5, 1, 2].includes(Number(c.sizeMult)) ? Number(c.sizeMult) : 1;
        const step = Math.max(24, Math.round(52 * szMult));
        const baseTs = Date.now();
        const invDeg = (360 - ((S.currentViewRotation % 360 + 360) % 360)) % 360;
        const anchorEl = c.initSheetId ? findBoardAnchorSheetById(c.initSheetId) : null;
        for (let i = 0; i < n; i++) {
          const col = (i % 4) + 1;
          const row = Math.floor(i / 4);
          let nextU = null;
          let nextV = null;
          let nx = Math.max(60, Math.min(WORLD_SIZE - 60, Math.round(c.x + col * step)));
          let ny = Math.max(60, Math.min(WORLD_SIZE - 60, Math.round(c.y + row * step)));
          if (c.initSheetId && typeof c.initU === 'number' && typeof c.initV === 'number') {
            nextU = Math.round(c.initU + col * step);
            nextV = Math.round(c.initV + row * step);
            if (anchorEl) {
              const pLeft = (anchorEl.classList.contains('is-lifted') && anchorEl._preLiftPos)
                ? anchorEl._preLiftPos.left
                : (Number.isFinite(parseFloat(anchorEl.style.left)) ? parseFloat(anchorEl.style.left) : anchorEl.offsetLeft);
              const pTop = (anchorEl.classList.contains('is-lifted') && anchorEl._preLiftPos)
                ? anchorEl._preLiftPos.top
                : (Number.isFinite(parseFloat(anchorEl.style.top)) ? parseFloat(anchorEl.style.top) : anchorEl.offsetTop);
              const wp = rotatePointCW(pLeft + nextU, pTop + nextV, WORLD_SIZE / 2, WORLD_SIZE / 2, invDeg);
              nx = Math.max(60, Math.min(WORLD_SIZE - 60, Math.round(wp.x)));
              ny = Math.max(60, Math.min(WORLD_SIZE - 60, Math.round(wp.y)));
            }
          }
          S.tableTokens.push({
            id: `token-${baseTs}-${i}-${Math.random().toString(36).slice(2, 5)}`,
            label: c.label,
            iconId: c.iconId,
            avatarUrl: c.avatarUrl || '',
            playerId: null,
            category: c.category || 'token',
            color: c.color || getLocalOwnerColor(),
            assignedTo: c.assignedTo || null,
            assignedName: c.assignedName || '',
            sizeMult: szMult,
            customSized: !!c.customSized,
            sourceNoteId: c.sourceNoteId || null,
            initSheetId: c.initSheetId || null,
            initU: nextU,
            initV: nextV,
            x: nx,
            y: ny
          });
        }
        renderTableTokens();
        scheduleAutoSave();
      },
      onRemove: () => {
        S.tableTokens = S.tableTokens.filter(t => t.id !== tokenId);
        renderTableTokens();
        scheduleAutoSave();
      }
    }, false);
  }

  const endActiveTokenDrag = (e) => {
    if (!activeTokenDrag || (e && e.pointerId !== activeTokenDrag.pointerId)) return;
    const { el, tokenId, hasDragged, shiftClick, tokenItems, standeeItems } = activeTokenDrag;
    activeTokenDrag = null;
    window._isDraggingSheet = false;
    let tokenSizeAutoChanged = false;
    (tokenItems || []).forEach(it => {
      if (it.el) it.el.classList.remove('is-dragging');
      if (hasDragged && it.tk && window.updateEntityInitiativeAnchor) {
        const wasOnPaper = !!it.tk.initSheetId;
        const vp = rotatePointCW(it.tk.x, it.tk.y, WORLD_SIZE / 2, WORLD_SIZE / 2, S.currentViewRotation);
        window.updateEntityInitiativeAnchor(it.tk, vp.x, vp.y);
        const nowOnPaper = !!it.tk.initSheetId;
        if (!wasOnPaper && nowOnPaper && !it.tk.customSized && Number(it.tk.sizeMult) === 1) {
          it.tk.sizeMult = 0.5;
          it.tk._autoPaperScale = true;
          tokenSizeAutoChanged = true;
        } else if (wasOnPaper && !nowOnPaper && it.tk._autoPaperScale && !it.tk.customSized) {
          it.tk.sizeMult = 1;
          delete it.tk._autoPaperScale;
          tokenSizeAutoChanged = true;
        }
      }
      if (it.tk && it.el) syncTokenZIndex(it.tk, it.el);
    });
    if (tokenSizeAutoChanged) renderTableTokens();
    (standeeItems || []).forEach(it => {
      if (it.el) it.el.classList.remove('is-dragging');
      if (hasDragged && it.st) {
        const vp = rotatePointCW(it.st.x, it.st.y, WORLD_SIZE / 2, WORLD_SIZE / 2, S.currentViewRotation);
        updateStandeeMapAnchor(it.st, vp.x, vp.y);
        if (window.updateEntityInitiativeAnchor) window.updateEntityInitiativeAnchor(it.st, vp.x, vp.y);
      }
      if (it.el) syncStandeeMapScaleForEl(it.el);
    });
    if (!hasDragged && e && e.type === 'pointerup' && el && el.isConnected) {
      if (!shiftClick) {
        if (selectedTokenIds.size > 1 || selectedStandeeIds.size > 0) {
          selectedTokenIds.clear();
          selectedTokenIds.add(tokenId);
          selectedStandeeIds.clear();
          syncTokenSelectionClasses();
          syncStandeeSelectionClasses();
        }
        openTableTokenPopup(tokenId, el);
      }
    } else if (hasDragged) {
      window._suppressTableClickUntil = performance.now() + 350;
      scheduleAutoSave();
    }
  };
  window.addEventListener('pointerup', endActiveTokenDrag);
  window.addEventListener('pointercancel', endActiveTokenDrag);
  window.addEventListener('blur', () => { if (activeTokenDrag) endActiveTokenDrag(null); });

  function renderTableTokens() {
    if (!tableWorld) return;
    const existing = new Map();
    tableWorld.querySelectorAll('.table-token').forEach(el => existing.set(el.dataset.tokenId, el));
    const liveIds = new Set();

    const TOKEN_VALID_SIZES = [0.25, 0.5, 1, 2];
    const TOKEN_SUPERSAMPLE = 4;
    S.tableTokens.forEach(t => {
      if (!t || !t.id) return;
      if (!t.iconId) t.iconId = 'luck';
      if (!TOKEN_VALID_SIZES.includes(Number(t.sizeMult))) t.sizeMult = 1;
      liveIds.add(t.id);

      let el = existing.get(t.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'table-token';
        el.dataset.tokenId = t.id;
        el.innerHTML = `
          <div class="table-token-scale-wrap">
            <div class="table-token-shadow" aria-hidden="true"></div>
            <div class="table-token-disc"></div>
            <div class="table-token-label"></div>
          </div>
        `;
        el.addEventListener('pointerdown', (e) => {
          if (e.button !== 0 || e.altKey) return;
          e.stopPropagation();
          e.preventDefault();
          const cur = S.tableTokens.find(tk => tk.id === t.id);
          if (!cur) return;
          if (e.shiftKey) {
            if (selectedTokenIds.has(t.id)) {
              selectedTokenIds.delete(t.id);
              syncTokenSelectionClasses();
              if (selectedTokenIds.size + selectedStandeeIds.size !== 1) closeEntityActionPopup();
              return;
            }
            selectedTokenIds.add(t.id);
            syncTokenSelectionClasses();
            if (selectedTokenIds.size + selectedStandeeIds.size > 1) closeEntityActionPopup();
          } else if (!selectedTokenIds.has(t.id)) {
            selectedTokenIds.clear();
            selectedTokenIds.add(t.id);
            selectedStandeeIds.clear();
            syncTokenSelectionClasses();
            syncStandeeSelectionClasses();
          }
          const tokenItems = [];
          selectedTokenIds.forEach(selId => {
            const tkObj = S.tableTokens.find(tk => tk.id === selId);
            const tkEl = tableWorld.querySelector(`.table-token[data-token-id="${CSS.escape(selId)}"]`);
            if (tkObj && tkEl) tokenItems.push({ id: selId, tk: tkObj, el: tkEl, origX: tkObj.x, origY: tkObj.y });
          });
          const standeeItems = [];
          selectedStandeeIds.forEach(selId => {
            const stObj = S.standees.find(st => st.id === selId);
            const stEl = tableWorld.querySelector(`.table-standee[data-standee-id="${CSS.escape(selId)}"]`);
            if (stObj && stEl) standeeItems.push({ id: selId, st: stObj, el: stEl, origX: stObj.x, origY: stObj.y });
          });
          window._isDraggingSheet = true;
          activeTokenDrag = {
            tokenId: t.id,
            el,
            pointerId: e.pointerId,
            hasDragged: false,
            shiftClick: !!e.shiftKey,
            startClient: { x: e.clientX, y: e.clientY },
            startWorld: screenClientToCanonicalWorld(e.clientX, e.clientY),
            tokenItems,
            standeeItems
          };
        });
        tableWorld.appendChild(el);
      }

      const col = t.color || getLocalOwnerColor();
      el.style.setProperty('--token-color', col);
      el.dataset.iconId = t.iconId;
      el.dataset.sizeMult = String(t.sizeMult);
      el.title = `${t.label || getGameIconDef(t.iconId).label} (Click for options, drag to move)`;
      const disc = el.querySelector('.table-token-disc');
      const safeAvatar = isSafeAvatarDataUrl(t.avatarUrl) ? t.avatarUrl : '';
      if (disc) {
        if (safeAvatar) {
          if (disc.dataset.renderedAvatar !== safeAvatar) {
            disc.innerHTML = '';
            const img = document.createElement('img');
            img.src = safeAvatar;
            img.alt = t.label || 'Player';
            disc.appendChild(img);
            disc.dataset.renderedAvatar = safeAvatar;
            disc.dataset.renderedIcon = '';
          }
        } else if (disc.dataset.renderedIcon !== t.iconId || disc.dataset.renderedAvatar) {
          disc.innerHTML = getGameIconSvg(t.iconId);
          disc.dataset.renderedIcon = t.iconId;
          disc.dataset.renderedAvatar = '';
        }
      }
      const lbl = el.querySelector('.table-token-label');
      if (lbl) {
        if (t.label && t.label.trim()) {
          lbl.textContent = t.label.trim();
          lbl.style.display = 'block';
        } else {
          lbl.style.display = 'none';
        }
      }
      const wrap = el.querySelector('.table-token-scale-wrap');
      if (wrap) {
        const renderScale = (Number(t.sizeMult) * 1.5) / TOKEN_SUPERSAMPLE;
        wrap.style.transform = `scale3d(${renderScale.toFixed(5)}, ${renderScale.toFixed(5)}, ${renderScale.toFixed(5)})`;
      }
      if (t.initSheetId) {
        const initEl = findBoardAnchorSheetById(t.initSheetId);
        const visibleParent = !!(initEl && isInitiativeSheetVisibleOnTable(initEl));
        el.style.display = visibleParent ? '' : 'none';
        if (visibleParent && !el.classList.contains('is-dragging') && typeof t.initU === 'number' && typeof t.initV === 'number') {
          const pLeft = Number.isFinite(parseFloat(initEl.style.left)) ? parseFloat(initEl.style.left) : initEl.offsetLeft;
          const pTop = Number.isFinite(parseFloat(initEl.style.top)) ? parseFloat(initEl.style.top) : initEl.offsetTop;
          const vx = pLeft + t.initU;
          const vy = pTop + t.initV;
          const invDeg = (360 - ((S.currentViewRotation % 360 + 360) % 360)) % 360;
          const wp = rotatePointCW(vx, vy, WORLD_SIZE / 2, WORLD_SIZE / 2, invDeg);
          t.x = Math.max(40, Math.min(WORLD_SIZE - 40, wp.x));
          t.y = Math.max(40, Math.min(WORLD_SIZE - 40, wp.y));
          el.style.left = `${Math.round(vx)}px`;
          el.style.top = `${Math.round(vy)}px`;
        }
      } else {
        el.style.display = '';
        if (!el.classList.contains('is-dragging')) {
          const vp = rotatePointCW(t.x, t.y, WORLD_SIZE / 2, WORLD_SIZE / 2, S.currentViewRotation);
          el.style.left = `${Math.round(vp.x)}px`;
          el.style.top = `${Math.round(vp.y)}px`;
        }
      }
      el.classList.toggle('is-selected', selectedTokenIds.has(t.id));
      syncTokenZIndex(t, el);
    });

    existing.forEach((el, id) => {
      if (!liveIds.has(id)) el.remove();
    });
    renderLiftedMapStandees();
    if (window.refreshMinimap) window.refreshMinimap();
  }
  window.refreshTableTokens = renderTableTokens;

  function createTableToken(opts = {}) {
    const idx = S.tableTokens.length;
    const invDeg = (360 - ((S.currentViewRotation % 360 + 360) % 360)) % 360;
    const spawnRect = getViewportBottomSpawnRect(69, 69, idx);
    const defaultSeatPos = rotatePointCW(spawnRect.left + 34.5, spawnRect.top + 34.5, WORLD_SIZE / 2, WORLD_SIZE / 2, invDeg);
    const wx = Number.isFinite(opts.x) ? opts.x : defaultSeatPos.x;
    const wy = Number.isFinite(opts.y) ? opts.y : defaultSeatPos.y;
    const defaultSize = opts.initSheetId ? 0.5 : 1;
    const token = {
      id: `token-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: typeof opts.label === 'string' ? opts.label : 'Token',
      iconId: resolveIconId(opts.iconId || 'nefertiti'),
      avatarUrl: isSafeAvatarDataUrl(opts.avatarUrl) ? opts.avatarUrl : '',
      playerId: opts.playerId || null,
      category: opts.category || 'token',
      color: opts.color || getLocalOwnerColor(),
      assignedTo: opts.assignedTo || null,
      assignedName: typeof opts.assignedName === 'string' ? opts.assignedName : '',
      sizeMult: [0.25, 0.5, 1, 2].includes(Number(opts.sizeMult)) ? Number(opts.sizeMult) : defaultSize,
      sourceNoteId: opts.sourceNoteId || null,
      initSheetId: opts.initSheetId || null,
      initU: typeof opts.initU === 'number' ? opts.initU : null,
      initV: typeof opts.initV === 'number' ? opts.initV : null,
      x: Math.max(60, Math.min(WORLD_SIZE - 60, Math.round(wx))),
      y: Math.max(60, Math.min(WORLD_SIZE - 60, Math.round(wy)))
    };
    S.tableTokens.push(token);
    renderTableTokens();
    scheduleAutoSave();
    return token;
  }
  window.createTableToken = createTableToken;

  function createStandeeForCharacter(char = null, spawnPos = null) {
    const offsetIdx = S.standees.length;
    const spreadX = ((offsetIdx % 5) - 2) * 68;
    const invDeg = (360 - ((S.currentViewRotation % 360 + 360) % 360)) % 360;
    const vpSpawn = getViewportBottomSpawnRect(64, 80, offsetIdx);
    const defaultWp = rotatePointCW(vpSpawn.left + 32, vpSpawn.top + 40, WORLD_SIZE / 2, WORLD_SIZE / 2, invDeg);
    let wx = defaultWp.x;
    let wy = defaultWp.y;

    if (spawnPos && Number.isFinite(spawnPos.x) && Number.isFinite(spawnPos.y)) {
      wx = spawnPos.x;
      wy = spawnPos.y;
    } else if (char && char.elementId) {
      const sheetEl = document.getElementById(char.elementId);
      if (sheetEl && sheetEl._getWindowMeta) {
        const meta = sheetEl._getWindowMeta();
        if (Number.isFinite(meta.left) && Number.isFinite(meta.top)) {
          wx = meta.left + 297 + spreadX * 0.4;
          wy = meta.top - 40;
        }
      }
    }

    wx = Math.max(60, Math.min(WORLD_SIZE - 60, Math.round(wx)));
    wy = Math.max(60, Math.min(WORLD_SIZE - 60, Math.round(wy)));

    const name = (char && char.values && char.values['fld-name'] && char.values['fld-name'].trim())
      ? char.values['fld-name'].trim()
      : `Standee ${S.standees.length + 1}`;
    const ownerColor = char ? getCharacterOwnerColor(char) : getLocalOwnerColor();
    const ownerId = char ? (char.assignedTo || S.localOwnerId) : S.localOwnerId;

    const headPool = getIconsMatchingTags(['head']);
    const fallbackHeadIcon = headPool.length ? headPool[S.standees.length % headPool.length].id : 'cowled';
    const defaultHeadIcon = (char && char.iconId) ? resolveIconId(char.iconId) : fallbackHeadIcon;
    if (char && !char.iconId) {
      char.iconId = defaultHeadIcon;
      S.renderCharacterSheet(char);
    }
    const standee = {
      id: `standee-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      charId: char ? char.id : null,
      name,
      iconId: defaultHeadIcon,
      sizeMult: 1,
      customColor: null,
      ownerId,
      ownerColor,
      hp: (char && char.values && char.values['fld-hp']) ? String(char.values['fld-hp']) : '',
      maxHp: (char && char.values && char.values['fld-hp-max']) ? String(char.values['fld-hp-max']) : '',
      notes: '',
      x: wx,
      y: wy
    };
    S.standees.push(standee);
    renderTableStandees();
    scheduleAutoSave();

    const feed = document.getElementById('feed');
    if (feed) {
      const entry = document.createElement('div');
      entry.className = 'feed-entry';
      entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">Created tabletop standee for <strong>${escapeHtml(name)}</strong>.</span>`;
      feed.appendChild(entry);
      feed.scrollTop = feed.scrollHeight;
    }
    return standee;
  }
  window.createStandeeForCharacter = createStandeeForCharacter;

  return {
    resolveIconId, getGameIconDef, getGameIconSvg, getIconsMatchingTags, entityPopupTitle,
    closeEntityActionPopup, openIconChooserModal, openEntityActionPopup, getLocalOwnerColor,
    getActorColorById, getCharacterOwnerColor, updatePlayerColor, screenClientToCanonicalWorld,
    resolveStandeeAppearance, updateStandeeMapAnchor, syncAnchoredStandeesForMap,
    isBoardAnchorSheet, syncAnchoredEntitiesForInitiativeSheet, syncStandeeMapScaleForEl,
    renderTableStandees, syncTokenZIndex, renderTableTokens, createTableToken, createStandeeForCharacter
  };
};
