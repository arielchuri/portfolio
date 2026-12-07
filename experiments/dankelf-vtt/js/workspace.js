// 3. Generic Window Controller & Dynamic Blank Paper Generator
(function initPaperWindows() {
  const tableWorld = document.getElementById('tabletop-world');
  const tabletop = document.getElementById('tabletop');
  const btnCreateCharacter = document.getElementById('btn-create-character');
  const btnCreatePaper = document.getElementById('btn-create-paper');
  const btnCreateDrawing = document.getElementById('btn-create-drawing');
  const btnCreateLetter = document.getElementById('btn-create-letter');
  const btnCreateTabloid = document.getElementById('btn-create-tabloid');
  const btnCreateCard = document.getElementById('btn-create-card');
  const btnCreateSticky = document.getElementById('btn-create-sticky');
  const btnCreateHandout = document.getElementById('btn-create-handout');
  const btnCreateMap = document.getElementById('btn-create-map');
  const btnPersonAddChar = document.getElementById('btn-person-add-char');

  let paperCount = 0;
  let mapCount = 0;
  let topZIndex = 15;

  function allocateSheetZIndex() {
    topZIndex = Math.max(15, Math.floor(topZIndex / 5) * 5 + 5);
    return topZIndex;
  }
  window.allocateSheetZIndex = allocateSheetZIndex;

  function syncSheetZGroup(sheetEl) {
    if (!sheetEl) return;
    if (typeof isBoardAnchorSheet === 'function' && isBoardAnchorSheet(sheetEl) && window.syncAnchoredEntitiesForInitiativeSheet) {
      window.syncAnchoredEntitiesForInitiativeSheet(sheetEl);
    }
    if (sheetEl.classList.contains('tabloid-map-sheet') && window.syncTableFogMirrorForMap) {
      window.syncTableFogMirrorForMap(sheetEl);
    }
    if (typeof syncAnchoredStickiesForSheet === 'function') {
      syncAnchoredStickiesForSheet(sheetEl);
    }
    if (window.syncStandeeMapScales) {
      window.syncStandeeMapScales();
    }
  }
  window.syncSheetZGroup = syncSheetZGroup;

  function normalizeSheetZBands() {
    if (!tableWorld) return;
    const sheets = Array.from(tableWorld.querySelectorAll('.letter-paper-sheet'));
    const indexed = sheets.map((el, idx) => ({
      el,
      idx,
      z: parseInt(el.style.zIndex || '10', 10) || 10
    }));
    indexed.sort((a, b) => (a.z - b.z) || (a.idx - b.idx));
    let nextBand = 15;
    indexed.forEach(item => {
      item.el.style.zIndex = String(nextBand);
      nextBand += 5;
    });
    topZIndex = Math.max(15, nextBand - 5);
    indexed.forEach(item => syncSheetZGroup(item.el));
  }
  window.normalizeSheetZBands = normalizeSheetZBands;
  let currentUserRole = 'player'; // 'observer' | 'player' | 'gm' (Judge)
  let currentPlayerSeatId = 'south-0'; // Remembered player seat (south-0..2, east-0..2, west-0..2)
  let currentSeatId = 'south-0';       // Active seat ('gm-0' when Judge, or currentPlayerSeatId when Player)
  let currentViewRotation = 0;         // 0 (South), 90 (East), 180 (North/Judge), 270 (West)
  let isHydratingState = false;
  let isApplyingRemoteState = false;
  let pendingLockedDice = null;
  let getStorageKey, serializeCampaignState, saveLocalFeedSnapshot, saveCampaignNow, applyCampaignState;
  let updatePersonSheetControlled, saveAndSyncTemplate, renderCharacterSheet, createNewCharacter, spawnNoteSheet;
  let standees = [];
  let tableTokens = [];
  let activeEntityPopup = null;
  let resolveIconId, getGameIconDef, getGameIconSvg, getIconsMatchingTags, entityPopupTitle,
      closeEntityActionPopup, openIconChooserModal, openEntityActionPopup, getLocalOwnerColor,
      getActorColorById, getCharacterOwnerColor, updatePlayerColor, screenClientToCanonicalWorld,
      resolveStandeeAppearance, updateStandeeMapAnchor, syncAnchoredStandeesForMap,
      isBoardAnchorSheet, syncAnchoredEntitiesForInitiativeSheet, syncStandeeMapScaleForEl,
      renderTableStandees, syncTokenZIndex, renderTableTokens, createTableToken, createStandeeForCharacter;
  let autoSaveTimer = null;

  const _navEntry = (performance && performance.getEntriesByType) ? performance.getEntriesByType('navigation')[0] : null;
  const _isPageReload = !!(_navEntry && _navEntry.type === 'reload');
  let _tabPeerId = _isPageReload ? sessionStorage.getItem('dankelf_peer_id') : null;
  if (!_tabPeerId) {
    _tabPeerId = 'peer-' + Math.random().toString(36).slice(2, 9);
    sessionStorage.setItem('dankelf_peer_id', _tabPeerId);
    if (!_isPageReload) {
      sessionStorage.removeItem('dankelf_assigned_player_id');
      sessionStorage.removeItem('dankelf_assigned_player_color');
    }
  }
  let localOwnerId = (_isPageReload && sessionStorage.getItem('dankelf_assigned_player_id')) || _tabPeerId;
  let localAssignedColor = (_isPageReload && sessionStorage.getItem('dankelf_assigned_player_color')) || null;
  let promotedPeers = {}; // { [peerId]: { role: 'player'|'observer', playerId, name, color } }

  // Role-Scoped Folder Architecture (Separate Personal Player Folders vs. Judge Campaign + Per-Player Folders)
  let rosterPlayers = [];
  let gmCustomFolders = [];
  let playerCustomFolders = [];
  let openFolderId = null;
  let folderSearchQuery = '';

  function getPlayerFoldersStorageKey() {
    return `dankelf_player_folders_${localOwnerId}`;
  }

  function loadLocalPlayerFolders() {
    try {
      const raw = localStorage.getItem(getPlayerFoldersStorageKey());
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        playerCustomFolders = parsed
          .filter(f => f && f.id && f.name)
          .map(f => ({ id: String(f.id), name: String(f.name).slice(0, 24), isCustom: true }));
      }
    } catch (_) {
      playerCustomFolders = [];
    }
  }

  function saveLocalPlayerFolders() {
    try {
      localStorage.setItem(getPlayerFoldersStorageKey(), JSON.stringify(playerCustomFolders));
    } catch (_) {}
  }
  loadLocalPlayerFolders();

  function getAllKnownPlayers() {
    const list = [];
    const seen = new Set();
    const addOne = (id, name, color, isConnected = false, connectedPeerId = null, avatar = '', notes = '', humanHandle = '') => {
      if (!id || id === 'gm' || seen.has(id)) return;
      seen.add(id);
      const resolvedColor = color || (window.getCanonicalActorColor ? window.getCanonicalActorColor('player', id) : '#0f5e59');
      list.push({
        id,
        name: (name && name.trim()) || 'Player',
        color: resolvedColor,
        isConnected,
        connectedPeerId,
        avatar: isSafeAvatarDataUrl(avatar) ? avatar : '',
        notes: typeof notes === 'string' ? notes : '',
        humanHandle: humanHandle || ''
      });
    };
    const peers = window.getPlayerPeers ? window.getPlayerPeers() : [];
    peers.forEach(p => {
      if (p && p.id && p.role === 'player') {
        const effId = p.assignedPlayerId || p.id;
        const rpMatch = rosterPlayers.find(rp => rp.id === effId);
        const av = (rpMatch && isSafeAvatarDataUrl(rpMatch.avatar)) ? rpMatch.avatar : (isSafeAvatarDataUrl(p.avatar) ? p.avatar : '');
        addOne(effId, rpMatch ? rpMatch.name : p.handle, (rpMatch && rpMatch.color) || p.color, true, p.id, av, rpMatch ? rpMatch.notes : '', p.handle || '');
      }
    });
    rosterPlayers.forEach(rp => {
      if (rp && rp.id) addOne(rp.id, rp.name, rp.color, false, null, rp.avatar || '', rp.notes || '', '');
    });
    return list;
  }
  window.getAllKnownPlayers = getAllKnownPlayers;

  function getActiveFolders() {
    if (currentUserRole === 'observer') {
      return [];
    }
    if (currentUserRole === 'gm') {
      const playerTabs = getAllKnownPlayers().map(p => ({
        id: `folder-player-${p.id}`,
        name: p.name,
        lockedName: true,
        isPlayerFolder: true,
        playerPeerId: p.id,
        playerColor: p.color
      }));
      return [
        { id: 'folder-players', name: 'Players', lockedName: true, smartKind: 'gm-players' },
        { id: 'folder-party', name: 'Party', lockedName: true, smartKind: 'gm-party' },
        ...playerTabs,
        { id: 'folder-all', name: 'All', lockedName: true, smartKind: 'gm-all' },
        ...gmCustomFolders,
        { id: 'folder-bin', name: 'Bin', lockedName: true, isBin: true }
      ];
    }
    return [
      { id: 'folder-my-chars', name: 'My Characters', lockedName: true, smartKind: 'player-chars' },
      { id: 'folder-my-stuff', name: 'My Stuff', lockedName: true, smartKind: 'player-stuff' },
      ...playerCustomFolders,
      { id: 'folder-bin', name: 'Bin', lockedName: true, isBin: true }
    ];
  }

  function getCustomFoldersForCurrentRole() {
    return currentUserRole === 'gm' ? gmCustomFolders : playerCustomFolders;
  }

  function createCustomFolderForCurrentRole(name) {
    const list = getCustomFoldersForCurrentRole();
    const nextNum = list.length + 1;
    const cleanName = (name && name.trim()) ? name.trim().slice(0, 24) : `Folder ${nextNum}`;
    const newFolder = {
      id: `folder-${currentUserRole}-${Date.now()}-${nextNum}`,
      name: cleanName,
      isCustom: true
    };
    list.push(newFolder);
    if (currentUserRole !== 'gm') saveLocalPlayerFolders();
    return newFolder;
  }

  function getSheetDisplayTitle(sheet) {
    if (!sheet) return 'Item';
    const plate = sheet.querySelector('.bar-title-plate');
    return plate ? plate.innerText.trim() : 'Item';
  }

  function getSheetCategoryTag(sheet) {
    if (!sheet) return 'letter';
    if (sheet.classList.contains('character-sheet')) return 'character';
    if (sheet.classList.contains('handout-sheet') || sheet.dataset.noteKind === 'handout') return 'handout';
    if (sheet.dataset && sheet.dataset.paperFormat) return sheet.dataset.paperFormat;
    if (sheet.classList.contains('tabloid-map-sheet')) return 'tabloid';
    return 'letter';
  }

  function getLocalDisplayName() {
    const inp = document.getElementById('person-handle-input');
    const val = inp && inp.value ? inp.value.trim() : '';
    return val || localStorage.getItem('dankelf_display_name') || (currentUserRole === 'gm' ? 'Judge' : currentUserRole === 'observer' ? 'Observer' : 'Player');
  }

  function isAssigneeMatchLocal(assignedTo, assignedName, ownerId) {
    if (!assignedTo || currentUserRole === 'observer') return false;
    if (assignedTo === 'gm') return currentUserRole === 'gm';
    const rawPeerId = sessionStorage.getItem('dankelf_peer_id') || '';
    if (assignedTo === localOwnerId || (rawPeerId && assignedTo === rawPeerId)) return true;
    if (assignedTo === 'user-main') return !ownerId || ownerId === localOwnerId || (rawPeerId && ownerId === rawPeerId);
    if (currentUserRole === 'player' && assignedName) {
      return assignedName.trim().toLowerCase() === getLocalDisplayName().trim().toLowerCase();
    }
    return false;
  }

  function isSheetAssignedToLocal(sheet) {
    if (!sheet) return false;
    return isAssigneeMatchLocal(sheet.dataset.assignedTo || '', sheet.dataset.assignedName || '', sheet.dataset.ownerId || '');
  }

  function isSheetOwnedOrAssignedToPlayer(sheet, playerId, playerName = '') {
    if (!sheet || !playerId) return false;
    if (sheet.dataset.assignedTo === playerId || sheet.dataset.ownerId === playerId) return true;
    if (playerName && sheet.dataset.assignedName) {
      return sheet.dataset.assignedName.trim().toLowerCase() === playerName.trim().toLowerCase();
    }
    return false;
  }

  function isSheetAccessibleToLocalPlayer(sheet) {
    if (!sheet || sheet.id === 'person-sheet') return false;
    if (currentUserRole === 'gm') return true;
    if (sheet.dataset.hiddenFromPlayers === 'true') return false;
    const ownerId = sheet.dataset.ownerId || '';
    const isShared = sheet.dataset.sharedWithAll === 'true';
    const isAssigned = isSheetAssignedToLocal(sheet);
    const isLocallyFiled = sheet.dataset.localFiledBy === localOwnerId;
    return (!ownerId || ownerId === localOwnerId || isShared || isAssigned || isLocallyFiled);
  }

  function getItemsForFolder(folder) {
    const allSheets = Array.from(document.querySelectorAll('.letter-paper-sheet:not(#person-sheet):not(.gm-player-sheet)'));
    if (!folder) return [];
    if (folder.isBin) {
      return allSheets.filter(s => s.dataset.folderId === 'folder-bin' && isSheetAccessibleToLocalPlayer(s));
    }
    const live = allSheets.filter(s => s.dataset.folderId !== 'folder-bin');
    if (folder.isPlayerFolder && folder.playerPeerId) {
      return live.filter(s => isSheetOwnedOrAssignedToPlayer(s, folder.playerPeerId, folder.name) || s.dataset.folderId === folder.id);
    }
    if (folder.smartKind === 'gm-party') {
      return live.filter(s => s.classList.contains('character-sheet'));
    }
    if (folder.smartKind === 'gm-all') {
      return live;
    }
    if (folder.smartKind === 'player-chars') {
      return live.filter(s => s.classList.contains('character-sheet') && isSheetAccessibleToLocalPlayer(s));
    }
    if (folder.smartKind === 'player-stuff') {
      return live.filter(s => !s.classList.contains('character-sheet') && isSheetAccessibleToLocalPlayer(s));
    }
    return live.filter(s => s.dataset.folderId === folder.id && isSheetAccessibleToLocalPlayer(s));
  }

  function syncSheetVisibility(sheet) {
    if (!sheet || sheet.id === 'person-sheet') return;
    const isShared = sheet.dataset.sharedWithAll === 'true';
    sheet.classList.toggle('is-shared-item', isShared);
    if (sheet.classList.contains('is-lifted')) {
      sheet.classList.remove('in-folder');
      sheet.style.display = 'flex';
      return;
    }
    const hiddenFromTable = sheet.dataset.onTable === 'false' || (!!sheet.dataset.folderId && sheet.dataset.onTable !== 'true');
    const ownerId = sheet.dataset.ownerId || localOwnerId;
    const isAssignedLocal = isSheetAssignedToLocal(sheet);
    const visibleOnTable = !hiddenFromTable && (currentUserRole === 'gm' || ownerId === localOwnerId || isShared || isAssignedLocal);

    sheet.classList.toggle('in-folder', hiddenFromTable);
    sheet.style.display = visibleOnTable ? 'flex' : 'none';
    if (sheet.classList.contains('tabloid-map-sheet') && window.syncAnchoredStandeesForMap) {
      window.syncAnchoredStandeesForMap(sheet, 1);
    }
    if (isBoardAnchorSheet(sheet) && window.syncAnchoredEntitiesForInitiativeSheet) {
      window.syncAnchoredEntitiesForInitiativeSheet(sheet);
    }
    if (!sheet.classList.contains('paper-format-sticky') && typeof syncAnchoredStickiesForSheet === 'function') {
      syncAnchoredStickiesForSheet(sheet);
    }
  }
  window.syncSheetVisibility = syncSheetVisibility;

  function renderFolderTabs() {
    const bar = document.getElementById('folder-tabs-bar');
    const addBtn = document.getElementById('btn-add-folder-tab');
    if (!bar || !addBtn) return;

    bar.querySelectorAll('.folder-tab').forEach(el => el.remove());

    const folders = getActiveFolders();
    folders.forEach(folder => {
      const storedCount = folder.smartKind === 'gm-players'
        ? getAllKnownPlayers().length
        : getItemsForFolder(folder).length;
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = `folder-tab ${openFolderId === folder.id ? 'is-active' : ''}`;
      tab.dataset.folderId = folder.id;
      if (folder.isPlayerFolder) tab.dataset.playerPeerId = folder.playerPeerId;
      tab.title = folder.isPlayerFolder
        ? `Player: ${folder.name} (${storedCount}) — Click to inspect, or drag sheet here to give to ${folder.name}`
        : folder.lockedName
          ? `${folder.name} (${storedCount}) — Click to open`
          : `${folder.name} (${storedCount} stored) — Click to open, double-click to rename, or drag sheet here`;
      const dotHtml = folder.isPlayerFolder
        ? `<span class="folder-tab-dot" style="background:${escapeHtml(folder.playerColor || '#0f5e59')};"></span>`
        : '';
      tab.innerHTML = `${dotHtml}<span class="folder-tab-label">${escapeHtml(folder.name)}</span><span class="folder-tab-count">${storedCount}</span>`;

      tab.addEventListener('click', (e) => {
        e.stopPropagation();
        if (openFolderId === folder.id) {
          closeFolderDrawer();
        } else {
          openFolderDrawer(folder.id);
        }
      });

      tab.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        if (folder.lockedName) return;
        const labelEl = tab.querySelector('.folder-tab-label');
        if (!labelEl) return;
        labelEl.contentEditable = 'true';
        labelEl.focus();
        const range = document.createRange();
        range.selectNodeContents(labelEl);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        const commit = () => {
          labelEl.contentEditable = 'false';
          const nextName = labelEl.textContent.trim().slice(0, 24);
          if (nextName) {
            folder.name = nextName;
            folder.customRenamed = true;
            if (currentUserRole !== 'gm') saveLocalPlayerFolders();
            scheduleAutoSave();
          }
          renderFolderTabs();
        };
        labelEl.addEventListener('blur', commit, { once: true });
        labelEl.addEventListener('keydown', (ke) => {
          if (ke.key === 'Enter') { ke.preventDefault(); labelEl.blur(); }
          if (ke.key === 'Escape') { labelEl.textContent = folder.name; labelEl.blur(); }
        });
      });

      bar.insertBefore(tab, addBtn);
    });
  }

  function closeFolderDrawer() {
    openFolderId = null;
    const drawer = document.getElementById('folder-drawer');
    if (drawer) drawer.classList.remove('is-open');
    renderFolderTabs();
  }

  function openFolderDrawer(folderId) {
    const folders = getActiveFolders();
    const folder = folders.find(f => f.id === folderId);
    if (!folder) {
      closeFolderDrawer();
      return;
    }
    openFolderId = folderId;
    const drawer = document.getElementById('folder-drawer');
    const listEl = document.getElementById('folder-drawer-list');
    const titleEl = document.getElementById('folder-drawer-title');
    const roleTagEl = document.getElementById('folder-drawer-role-tag');
    if (!drawer || !listEl) return;

    if (titleEl) {
      titleEl.textContent = folder.isPlayerFolder ? `Player: ${folder.name}` : folder.name;
    }
    if (roleTagEl) {
      roleTagEl.textContent = currentUserRole === 'gm' ? 'Judge View' : currentUserRole === 'observer' ? 'Observer' : 'My Folders';
    }

    listEl.innerHTML = '';

    const ICON_CHAR_SVG = '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm5 6v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1h10z"/></svg>';
    const ICON_MAP_SVG = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M1.5 3.5L5.5 2l5 1.5L14.5 2v10.5L10.5 14l-5-1.5-4 1.5V3.5z"/><path d="M5.5 2v10.5M10.5 3.5V14"/></svg>';
    const ICON_NOTE_SVG = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 1.5h7l3 3v10H3v-13z"/><path d="M5.5 7h5M5.5 10h5"/></svg>';
    const ICON_TRASH_SVG = '<svg width="11" height="11" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M5.5 1h5l1 1.5H14V4H2V2.5h2.5L5.5 1zM3.5 5h9l-.7 9.5a1 1 0 0 1-1 .5H5.2a1 1 0 0 1-1-.5L3.5 5z"/></svg>';

    if (folder.smartKind === 'gm-players' && currentUserRole === 'gm') {
      const barRow = document.createElement('div');
      barRow.className = 'players-folder-bar';

      const addPlayerBtn = document.createElement('button');
      addPlayerBtn.type = 'button';
      addPlayerBtn.className = 'footer-action-btn';
      addPlayerBtn.style.cssText = 'flex:0 0 auto; padding:2px 10px;';
      addPlayerBtn.textContent = '+ Add Player';
      addPlayerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const nm = prompt('New campaign player name:', '');
        if (!nm || !nm.trim()) return;
        const id = `player-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
        const color = window.getCanonicalActorColor ? window.getCanonicalActorColor('player', id) : '#0f5e59';
        rosterPlayers.push({ id, name: nm.trim().slice(0, 24), color, avatar: '', notes: '' });
        renderSettingsRoster();
        renderFolderTabs();
        openFolderDrawer('folder-players');
        scheduleAutoSave();
      });
      barRow.appendChild(addPlayerBtn);

      const seatedTokensBtn = document.createElement('button');
      seatedTokensBtn.type = 'button';
      seatedTokensBtn.className = 'footer-action-btn';
      seatedTokensBtn.style.cssText = 'flex:0 0 auto; padding:2px 10px;';
      seatedTokensBtn.textContent = 'Create Tokens for Seated Players';
      seatedTokensBtn.title = 'Spawn an avatar token for every campaign player with a currently seated real human';
      seatedTokensBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (window.createSeatedPlayerTokens) window.createSeatedPlayerTokens();
      });
      barRow.appendChild(seatedTokensBtn);

      listEl.appendChild(barRow);

      const q = (folderSearchQuery || '').trim().toLowerCase();
      let players = getAllKnownPlayers();
      if (q) {
        players = players.filter(p => p.name.toLowerCase().includes(q) || (p.humanHandle && p.humanHandle.toLowerCase().includes(q)));
      }
      if (players.length === 0) {
        const empty = document.createElement('span');
        empty.style.cssText = 'font-size:0.68rem; color:var(--mimeo-violet-dim); font-style:italic; grid-column: 1 / -1;';
        empty.textContent = q ? `No players matching "${q}".` : 'No campaign players yet. Click "+ Add Player" or seat a connected human.';
        listEl.appendChild(empty);
      } else {
        players.forEach(p => {
          const card = document.createElement('div');
          card.className = 'folder-grid-item';
          const avWrap = document.createElement('div');
          avWrap.className = 'player-folder-avatar';
          avWrap.style.background = p.color;
          renderAvatarElement(avWrap, p.avatar);

          const titleDiv = document.createElement('div');
          titleDiv.className = 'folder-grid-title';
          titleDiv.textContent = p.name;

          const metaDiv = document.createElement('div');
          metaDiv.className = 'folder-card-meta';
          metaDiv.textContent = p.isConnected
            ? `Seated human: ${p.humanHandle || p.name}`
            : 'Campaign player (offline)';

          card.appendChild(avWrap);
          card.appendChild(titleDiv);
          card.appendChild(metaDiv);

          const actions = document.createElement('div');
          actions.className = 'folder-grid-actions';

          const openBtn = document.createElement('button');
          openBtn.type = 'button';
          openBtn.className = 'sec-tool-btn';
          openBtn.title = 'Open Player Sheet';
          openBtn.textContent = '⤢';
          openBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (window.openJudgePlayerSheet) window.openJudgePlayerSheet(p.id);
          });
          actions.appendChild(openBtn);

          const tokBtn = document.createElement('button');
          tokBtn.type = 'button';
          tokBtn.className = 'sec-tool-btn';
          tokBtn.title = 'Create Avatar Token';
          tokBtn.textContent = '◉';
          tokBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (window.createPlayerAvatarToken) window.createPlayerAvatarToken(p.id);
          });
          actions.appendChild(tokBtn);

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'sec-tool-btn';
          delBtn.title = 'Delete Player from Campaign';
          delBtn.innerHTML = ICON_TRASH_SVG;
          delBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (confirm(`Delete player "${p.name}" from this campaign?`)) {
              if (window.deleteCampaignPlayer) window.deleteCampaignPlayer(p.id);
            }
          });
          actions.appendChild(delBtn);

          card.appendChild(actions);
          card.addEventListener('click', () => {
            if (window.openJudgePlayerSheet) window.openJudgePlayerSheet(p.id);
          });
          listEl.appendChild(card);
        });
      }

      drawer.classList.add('is-open');
      renderFolderTabs();
      return;
    }

    let items = getItemsForFolder(folder);
    const q = (folderSearchQuery || '').trim().toLowerCase();
    if (q) {
      items = items.filter(s => {
        const title = getSheetDisplayTitle(s).toLowerCase();
        const cat = getSheetCategoryTag(s);
        const owner = (s.dataset.assignedName || '').toLowerCase();
        return title.includes(q) || cat.includes(q) || owner.includes(q);
      });
    }

    if (items.length === 0) {
      listEl.innerHTML = `<span style="font-size:0.68rem; color:var(--mimeo-violet-dim); font-style:italic; grid-column: 1 / -1;">${q ? `No matches for "${escapeHtml(q)}".` : 'Empty folder.'}</span>`;
    } else {
      const customTargets = getCustomFoldersForCurrentRole();
      items.forEach(s => {
        const card = document.createElement('div');
        card.className = 'folder-grid-item';
        const title = getSheetDisplayTitle(s);
        const catTag = getSheetCategoryTag(s);
        const catLabel = catTag === 'card' ? 'INDEX CARD' : catTag.toUpperCase();
        const typeIcon = catTag === 'character' ? ICON_CHAR_SVG : catTag === 'tabloid' ? ICON_MAP_SVG : ICON_NOTE_SVG;

        const linkedChar = s.dataset.charId ? characters.find(c => c.id === s.dataset.charId) : null;
        const linkedStandeesCount = linkedChar ? standees.filter(st => st.charId === linkedChar.id).length : 0;
        const ownerLabel = linkedChar ? (getCharacterOwnerLabel(linkedChar) || 'Unassigned') : (s.dataset.assignedName || catLabel);
        const metaText = linkedChar
          ? `${ownerLabel}${linkedStandeesCount > 0 ? ` · ${linkedStandeesCount} standee${linkedStandeesCount > 1 ? 's' : ''}` : ''}`
          : ownerLabel;

        card.innerHTML = `<div class="folder-grid-icon">${typeIcon}</div><div class="folder-grid-title">${escapeHtml(title)}</div><div class="folder-card-meta">${escapeHtml(metaText)}</div>`;

        const actions = document.createElement('div');
        actions.className = 'folder-grid-actions';

        const maxBtn = document.createElement('button');
        maxBtn.type = 'button';
        maxBtn.className = 'sec-tool-btn';
        maxBtn.title = 'Maximize / Open';
        maxBtn.innerText = '⤢';
        maxBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (window.liftItemToInspection) window.liftItemToInspection(s);
        });
        actions.appendChild(maxBtn);

        if (s.dataset.folderId && s.dataset.onTable !== 'true') {
          const restoreBtn = document.createElement('button');
          restoreBtn.type = 'button';
          restoreBtn.className = 'sec-tool-btn';
          restoreBtn.title = 'Put on Table';
          restoreBtn.innerText = '↗';
          restoreBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            restoreSheetFromFolder(s);
          });
          actions.appendChild(restoreBtn);
        }

        if (linkedChar) {
          const stBtn = document.createElement('button');
          stBtn.type = 'button';
          stBtn.className = 'sec-tool-btn';
          stBtn.title = linkedStandeesCount > 0 ? 'Focus Standee on Table' : 'Create Standee';
          stBtn.innerText = linkedStandeesCount > 0 ? '◎' : '+S';
          stBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (linkedStandeesCount > 0) {
              focusStandeeForCharacter(linkedChar.id);
            } else {
              createStandeeForCharacter(linkedChar);
              openFolderDrawer(folderId);
            }
          });
          actions.appendChild(stBtn);
        }

        const lockBtn = document.createElement('button');
        lockBtn.type = 'button';
        lockBtn.className = 'sec-tool-btn';
        const isLocked = s.dataset.lockedToFolder === 'true';
        lockBtn.title = isLocked ? 'Unlock from folder' : 'Lock to folder';
        lockBtn.innerHTML = isLocked
          ? '<svg width="11" height="11" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4 7V5a4 4 0 1 1 8 0v2h1a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h1zm2 0h4V5a2 2 0 1 0-4 0v2z"/></svg>'
          : '<svg width="11" height="11" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M11 7V5a3 3 0 0 0-5.83-1H3.1A5 5 0 0 1 13 5v2h1a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h9z"/></svg>';
        lockBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          s.dataset.lockedToFolder = isLocked ? 'false' : 'true';
          openFolderDrawer(folderId);
          scheduleAutoSave();
        });
        actions.appendChild(lockBtn);

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'sec-tool-btn';
        delBtn.title = folderId === 'folder-bin' ? 'Delete Permanently' : 'Move to Bin';
        delBtn.setAttribute('aria-label', delBtn.title);
        delBtn.innerHTML = ICON_TRASH_SVG;
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const wasInBin = s.dataset.folderId === 'folder-bin';
          const ok = trashOrDeleteSheet(s);
          if (!ok) return;
          const toast = document.createElement('div');
          toast.textContent = wasInBin ? 'Deleted permanently' : 'Moved to Bin';
          toast.style.cssText = 'position:fixed;bottom:42px;right:20px;z-index:9999;background:var(--mimeo-violet);color:var(--cream-paper);padding:6px 12px;font-family:var(--font-mono);font-size:0.75rem;border:1px solid var(--cream-paper);box-shadow:3px 3px 0 rgba(0,0,0,0.25);';
          document.body.appendChild(toast);
          setTimeout(() => toast.remove(), 1800);
        });
        actions.appendChild(delBtn);
        card.appendChild(actions);

        // Quick Association Controls Row (Give character to player + Move to custom folder)
        if (!folder.isBin) {
          const ctrlRow = document.createElement('div');
          ctrlRow.className = 'folder-card-controls';
          ctrlRow.addEventListener('click', (e) => e.stopPropagation());

          if (linkedChar && (currentUserRole === 'gm' || !linkedChar.assignedTo || isCharacterAssignedToLocal(linkedChar))) {
            const giveSel = document.createElement('select');
            giveSel.className = 'folder-card-select folder-card-give';
            giveSel.title = 'Give / Assign character to player';
            buildCharOwnerSelect(giveSel, linkedChar, 'Give');
            giveSel.addEventListener('change', (e) => {
              e.stopPropagation();
              const val = giveSel.value || null;
              const opt = giveSel.options[giveSel.selectedIndex];
              transferCharacterOwnership(linkedChar, val, val ? (opt?.dataset?.ownerName || '') : '');
            });
            ctrlRow.appendChild(giveSel);
          }

          if (customTargets.length > 0) {
            const moveSel = document.createElement('select');
            moveSel.className = 'folder-card-select folder-card-move';
            moveSel.title = 'File into custom folder';
            const defOpt = document.createElement('option');
            defOpt.value = '';
            defOpt.textContent = 'Folder...';
            moveSel.appendChild(defOpt);
            customTargets.forEach(cf => {
              const opt = document.createElement('option');
              opt.value = cf.id;
              opt.textContent = cf.name;
              if (s.dataset.folderId === cf.id) opt.selected = true;
              moveSel.appendChild(opt);
            });
            moveSel.addEventListener('change', (e) => {
              e.stopPropagation();
              if (moveSel.value) moveSheetToFolder(s, moveSel.value);
            });
            ctrlRow.appendChild(moveSel);
          }

          if (ctrlRow.children.length > 0) card.appendChild(ctrlRow);
        }

        card.addEventListener('click', () => {
          const wasInBin = s.dataset.folderId === 'folder-bin';
          if (wasInBin) {
            delete s.dataset.folderId;
            delete s.dataset.localFiledBy;
          }
          s.dataset.onTable = 'true';
          syncSheetVisibility(s);
          s.style.zIndex = allocateSheetZIndex();
          syncSheetZGroup(s);
          document.querySelectorAll('.letter-paper-sheet').forEach(el => el.classList.remove('is-selected'));
          s.classList.add('is-selected');
          if (wasInBin) {
            renderFolderTabs();
            if (openFolderId === 'folder-bin') openFolderDrawer('folder-bin');
          }
          const sx = parseFloat(s.style.left || 0) + (s.offsetWidth || 595) / 2;
          const sy = parseFloat(s.style.top || 0) + (s.offsetHeight || 400) / 2;
          if (window.getTabletopTransform && window.setTablePan) {
            const tf = window.getTabletopTransform();
            const scale = tf.scale || 1;
            const viewW = tabletop.clientWidth || window.innerWidth;
            const viewH = tabletop.clientHeight || window.innerHeight;
            window.setTablePan(viewW / 2 - sx * scale, (viewH * 0.3) - sy * scale);
          }
          if (window.refreshMinimap) window.refreshMinimap();
          scheduleAutoSave();
        });
        listEl.appendChild(card);
      });
    }

    drawer.classList.add('is-open');
    renderFolderTabs();
  }
  window.syncSheetVisibility = syncSheetVisibility;
  window.renderFolderTabs = renderFolderTabs;
  window.openFolderDrawer = openFolderDrawer;
  window.closeFolderDrawer = closeFolderDrawer;

  const folderSearchInput = document.getElementById('folder-drawer-search');
  const btnFolderDrawerClose = document.getElementById('btn-folder-drawer-close');
  if (folderSearchInput) {
    folderSearchInput.addEventListener('pointerdown', (e) => e.stopPropagation());
    folderSearchInput.addEventListener('input', () => {
      folderSearchQuery = folderSearchInput.value || '';
      if (openFolderId) openFolderDrawer(openFolderId);
    });
  }
  if (btnFolderDrawerClose) {
    btnFolderDrawerClose.addEventListener('click', (e) => {
      e.stopPropagation();
      closeFolderDrawer();
    });
  }

  window.addEventListener('pointerdown', (e) => {
    if (!openFolderId) return;
    if (e.target.closest('#folder-drawer, #folder-tabs-bar, #tabletop-context-menu')) return;
    closeFolderDrawer();
  }, { capture: true });

  function showWorkspaceToast(message) {
    if (!message) return;
    const toast = document.createElement('div');
    toast.textContent = message;
    toast.style.cssText = 'position:fixed;bottom:42px;right:20px;z-index:100001;background:var(--mimeo-violet);color:var(--cream-paper);padding:6px 12px;font-family:var(--font-mono);font-size:0.75rem;border:1px solid var(--cream-paper);box-shadow:3px 3px 0 rgba(0,0,0,0.25);pointer-events:none;';
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 1800);
  }

  function permanentlyDeleteSheet(sheet) {
    if (!sheet || sheet.id === 'person-sheet') return;
    if (sheet.classList.contains('is-lifted') && window.restoreItemToTable) {
      window.restoreItemToTable(sheet);
    }
    if (sheet.dataset.charId) {
      const cid = sheet.dataset.charId;
      characters = characters.filter(c => c.id !== cid);
      standees.forEach(st => { if (st.charId === cid) st.charId = null; });
      renderTableStandees();
    }
    if (sheet.classList.contains('tabloid-map-sheet') && window.syncAnchoredStandeesForMap) {
      window.syncAnchoredStandeesForMap(sheet, 1, null, null, true);
    }
    if (typeof syncAnchoredStickiesForSheet === 'function') {
      syncAnchoredStickiesForSheet(sheet, true);
    }
    if (isBoardAnchorSheet(sheet) && window.syncAnchoredEntitiesForInitiativeSheet) {
      sheet.dataset.folderId = 'folder-bin';
      window.syncAnchoredEntitiesForInitiativeSheet(sheet, true);
    }
    sheet.remove();
    updatePersonSheetControlled();
    renderFolderTabs();
    if (openFolderId) openFolderDrawer(openFolderId);
    if (window.refreshMinimap) window.refreshMinimap();
    scheduleAutoSave();
  }

  function trashOrDeleteSheet(sheet) {
    if (!sheet || sheet.id === 'person-sheet') return false;
    if (sheet.dataset.folderId === 'folder-bin') {
      permanentlyDeleteSheet(sheet);
      return true;
    }
    if (sheet.dataset.lockedToFolder === 'true') {
      alert('Unlock this item from its folder before moving it to the Bin.');
      return false;
    }
    moveSheetToFolder(sheet, 'folder-bin');
    return true;
  }
  window.trashOrDeleteSheet = trashOrDeleteSheet;

  function moveSheetToFolder(sheet, folderId) {
    if (!sheet || sheet.id === 'person-sheet') return;
    const targetFolder = getActiveFolders().find(f => f.id === folderId);
    if (targetFolder && targetFolder.smartKind) return;
    // Dragging a sheet onto a GM Player folder assigns / gives it directly to that player!
    if (targetFolder && targetFolder.isPlayerFolder && targetFolder.playerPeerId) {
      if (sheet.dataset.charId) {
        const linkedChar = characters.find(c => c.id === sheet.dataset.charId);
        if (linkedChar) {
          transferCharacterOwnership(linkedChar, targetFolder.playerPeerId, targetFolder.name);
          return;
        }
      }
      sheet.dataset.assignedTo = targetFolder.playerPeerId;
      sheet.dataset.assignedName = targetFolder.name;
      sheet.dataset.ownerId = targetFolder.playerPeerId;
      sheet.dataset.onTable = 'true';
      delete sheet.dataset.folderId;
      syncSheetVisibility(sheet);
      renderFolderTabs();
      if (openFolderId) openFolderDrawer(openFolderId);
      scheduleAutoSave();
      return;
    }
    if (sheet.dataset.lockedToFolder === 'true' && sheet.dataset.folderId && sheet.dataset.folderId !== folderId) {
      return;
    }
    if (sheet.classList.contains('is-lifted') && window.restoreItemToTable) {
      window.restoreItemToTable(sheet, sheet._preLiftPos);
    }
    sheet.dataset.folderId = folderId;
    sheet.dataset.localFiledBy = localOwnerId;
    sheet.dataset.onTable = 'false';
    sheet.dataset.sharedWithAll = 'false';
    sheet.dataset.shownToAll = 'false';
    sheet.classList.remove('is-selected', 'is-stuck');
    updateBroadcastButton(sheet);
    syncSheetVisibility(sheet);
    updatePersonSheetControlled();
    renderFolderTabs();
    if (openFolderId) openFolderDrawer(openFolderId);
    if (window.refreshMinimap) window.refreshMinimap();
    scheduleAutoSave();
  }
  window.moveSheetToFolder = moveSheetToFolder;

  function restoreSheetFromFolder(sheet) {
    if (!sheet) return;
    if (sheet.dataset.lockedToFolder === 'true') return;
    const prevFolder = sheet.dataset.folderId;
    delete sheet.dataset.folderId;
    delete sheet.dataset.localFiledBy;
    sheet.dataset.onTable = 'true';
    sheet.dataset.sharedWithAll = 'true';
    sheet.dataset.shownToAll = 'false';
    updateBroadcastButton(sheet);
    sheet.style.zIndex = allocateSheetZIndex();
    syncSheetVisibility(sheet);
    syncSheetZGroup(sheet);
    document.querySelectorAll('.letter-paper-sheet').forEach(el => el.classList.remove('is-selected'));
    sheet.classList.add('is-selected');
    renderFolderTabs();
    if (openFolderId === prevFolder) openFolderDrawer(prevFolder);
    if (window.refreshMinimap) window.refreshMinimap();
    scheduleAutoSave();
  }

  function getHoveredFolderTab(clientX, clientY) {
    const tabs = document.querySelectorAll('.folder-tab');
    for (const tab of tabs) {
      const r = tab.getBoundingClientRect();
      if (clientX >= r.left - 8 && clientX <= r.right + 8 && clientY >= r.top - 10 && clientY <= r.bottom + 4) {
        return tab;
      }
    }
    return null;
  }

  function updateFolderDropHighlight(clientX, clientY) {
    const hovered = getHoveredFolderTab(clientX, clientY);
    document.querySelectorAll('.folder-tab').forEach(t => {
      t.classList.toggle('is-drop-target', t === hovered);
    });
    return hovered;
  }

  function clearFolderDropHighlights() {
    document.querySelectorAll('.folder-tab.is-drop-target').forEach(t => t.classList.remove('is-drop-target'));
  }

  // 10-Seat Canonical Table Topology:
  // 1 GM seat alone on North side (180°) + 9 Player seats across South (0°), East (90°), West (270°), max 3 per side
  const GM_SEAT = {
    id: 'gm-0',
    side: 'JUDGE NORTH SIDE',
    label: 'North Side — Judge Alone (180°)',
    theta: 180,
    wx: 1500,
    wy: -77,
    mx: 70,
    my: -26
  };

  const PLAYER_SEATS = [
    { id: 'south-0', side: 'SOUTH SIDE', label: 'South Side — Center (Player 1 · 0°)',  theta: 0,   wx: 1500, wy: 3077, mx: 70,  my: 166 },
    { id: 'east-0',  side: 'EAST SIDE',  label: 'East Side — Center (Player 2 · 90°)',  theta: 90,  wx: 3077, wy: 1500, mx: 166, my: 70  },
    { id: 'west-0',  side: 'WEST SIDE',  label: 'West Side — Center (Player 3 · 270°)', theta: 270, wx: -77,  wy: 1500, mx: -26, my: 70  },
    { id: 'south-1', side: 'SOUTH SIDE', label: 'South Side — Left (Player 4 · 0°)',    theta: 0,   wx: 900,  wy: 3077, mx: 30,  my: 166 },
    { id: 'east-1',  side: 'EAST SIDE',  label: 'East Side — Left (Player 5 · 90°)',    theta: 90,  wx: 3077, wy: 2100, mx: 166, my: 110 },
    { id: 'west-1',  side: 'WEST SIDE',  label: 'West Side — Left (Player 6 · 270°)',   theta: 270, wx: -77,  wy: 900,  mx: -26, my: 30  },
    { id: 'south-2', side: 'SOUTH SIDE', label: 'South Side — Right (Player 7 · 0°)',   theta: 0,   wx: 2100, wy: 3077, mx: 110, my: 166 },
    { id: 'east-2',  side: 'EAST SIDE',  label: 'East Side — Right (Player 8 · 90°)',   theta: 90,  wx: 3077, wy: 900,  mx: 166, my: 30  },
    { id: 'west-2',  side: 'WEST SIDE',  label: 'West Side — Right (Player 9 · 270°)',  theta: 270, wx: -77,  wy: 2100, mx: -26, my: 110 }
  ];

  const ALL_SEATS_MAP = new Map([
    [GM_SEAT.id, GM_SEAT],
    ...PLAYER_SEATS.map(s => [s.id, s])
  ]);

  function rotatePointCW(x, y, cx, cy, deg) {
    const d = ((deg % 360) + 360) % 360;
    const dx = x - cx;
    const dy = y - cy;
    if (d === 90)  return { x: cx - dy, y: cy + dx };
    if (d === 180) return { x: cx - dx, y: cy - dy };
    if (d === 270) return { x: cx + dy, y: cy - dx };
    return { x: cx + dx, y: cy + dy };
  }

  function getSheetBaseDimensions(sheet, meta = null) {
    if (sheet && sheet.classList.contains('is-zero-level')) {
      return { w: 520, h: 540 };
    }
    if (sheet && sheet.classList.contains('initiative-board-sheet')) {
      return { w: 780, h: 470 };
    }
    if (sheet && sheet.classList.contains('handout-sheet')) {
      const cw = (meta && Number(meta.customWidth) >= 160) ? Number(meta.customWidth) : (Number(sheet.dataset.handoutW) >= 160 ? Number(sheet.dataset.handoutW) : 0);
      const ch = (meta && Number(meta.customHeight) >= 140) ? Number(meta.customHeight) : (Number(sheet.dataset.handoutH) >= 140 ? Number(sheet.dataset.handoutH) : 0);
      if (cw && ch) return { w: cw, h: ch };
      const portrait = (meta && typeof meta.isPortrait === 'boolean') ? meta.isPortrait : sheet.classList.contains('is-portrait');
      return portrait ? { w: 595, h: 770 } : { w: 770, h: 595 };
    }
    if (sheet && sheet.classList.contains('drawing-sheet')) {
      const portrait = (meta && typeof meta.isPortrait === 'boolean') ? meta.isPortrait : sheet.classList.contains('is-portrait');
      return portrait ? { w: 595, h: 770 } : { w: 770, h: 595 };
    }
    const fmt = (meta && meta.paperFormat) || (sheet && sheet.dataset && sheet.dataset.paperFormat) || (sheet && sheet.classList.contains('tabloid-map-sheet') ? 'tabloid' : null);
    if (sheet && (sheet.classList.contains('tabloid-map-sheet') || fmt)) {
      const portrait = (meta && typeof meta.isPortrait === 'boolean') ? meta.isPortrait : sheet.classList.contains('is-portrait');
      return getPaperFormatDimensions(fmt || 'tabloid', portrait);
    }
    return { w: 595, h: 770 };
  }

  function worldToViewRect(wx, wy, w, h, deg = currentViewRotation) {
    const cx = wx + w / 2;
    const cy = wy + h / 2;
    const rc = rotatePointCW(cx, cy, WORLD_SIZE / 2, WORLD_SIZE / 2, deg);
    const vx = Math.max(0, Math.min(WORLD_SIZE - w, Math.round(rc.x - w / 2)));
    const vy = Math.max(0, Math.min(WORLD_SIZE - h, Math.round(rc.y - h / 2)));
    return { left: vx, top: vy };
  }

  function viewToWorldRect(vx, vy, w, h, deg = currentViewRotation) {
    const invDeg = (360 - ((deg % 360 + 360) % 360)) % 360;
    const cx = vx + w / 2;
    const cy = vy + h / 2;
    const wc = rotatePointCW(cx, cy, WORLD_SIZE / 2, WORLD_SIZE / 2, invDeg);
    const wx = Math.max(0, Math.min(WORLD_SIZE - w, Math.round(wc.x - w / 2)));
    const wy = Math.max(0, Math.min(WORLD_SIZE - h, Math.round(wc.y - h / 2)));
    return { left: wx, top: wy };
  }

  function positionCircleForSeat(seatObj, tableCircleEl, miniCircleEl) {
    if (!seatObj) return;
    const tv = rotatePointCW(seatObj.wx, seatObj.wy, WORLD_SIZE / 2, WORLD_SIZE / 2, currentViewRotation);
    if (tableCircleEl) {
      tableCircleEl.style.left = `${Math.round(tv.x - 27)}px`;
      tableCircleEl.style.top = `${Math.round(tv.y - 27)}px`;
      tableCircleEl.style.right = 'auto';
      tableCircleEl.style.bottom = 'auto';

      let origin = 'top center';
      if (tv.y > WORLD_SIZE) origin = 'top center';
      else if (tv.y < 0) origin = 'bottom center';
      else if (tv.x < 0) origin = 'right center';
      else if (tv.x > WORLD_SIZE) origin = 'left center';

      tableCircleEl.dataset.origin = origin;
      tableCircleEl.style.transformOrigin = origin;
    }
    if (miniCircleEl) {
      const mv = rotatePointCW(seatObj.mx, seatObj.my, 70, 70, currentViewRotation);
      miniCircleEl.style.left = `${Math.round(mv.x - 14)}px`;
      miniCircleEl.style.top = `${Math.round(mv.y - 14)}px`;
      miniCircleEl.style.right = 'auto';
      miniCircleEl.style.bottom = 'auto';
    }
  }

  function updateLocalSeatVisuals() {
    const seatObj = ALL_SEATS_MAP.get(currentSeatId) || PLAYER_SEATS[0];
    const boundaryEl = document.getElementById('tabletop-boundary-label');
    if (boundaryEl) {
      boundaryEl.innerText = `TABLE: 3000 × 3000 — ${seatObj.side} (${seatObj.theta}°)`;
    }
    const seatSelect = document.getElementById('person-seat-select');
    if (seatSelect) {
      seatSelect.value = seatObj.id;
      seatSelect.disabled = (currentUserRole === 'gm');
    }
    const uCircle = document.getElementById('user-avatar-circle');
    const mCircle = document.getElementById('minimap-person-circle');
    positionCircleForSeat(seatObj, uCircle, mCircle);
    if (window.updatePersonCircleScale) window.updatePersonCircleScale();
  }

  function applySeatAndRotateTable(nextSeatId) {
    const seatObj = ALL_SEATS_MAP.get(nextSeatId) || PLAYER_SEATS[0];
    const oldDeg = currentViewRotation;
    const newDeg = seatObj.theta;

    // Capture canonical world coordinates of all sheets under oldDeg before rotating
    const allSheets = Array.from(document.querySelectorAll('.letter-paper-sheet'));
    const worldSnapshots = allSheets.map(el => ({
      el,
      meta: el._getWindowMeta ? el._getWindowMeta() : null
    }));

    currentSeatId = seatObj.id;
    if (currentSeatId !== 'gm-0') {
      currentPlayerSeatId = currentSeatId;
    }
    currentViewRotation = newDeg;

    // Re-project all sheets into newDeg view coordinates if angle changed
    if (oldDeg !== newDeg) {
      worldSnapshots.forEach(item => {
        if (item.meta && item.el._applyWindowMeta) {
          item.el._applyWindowMeta(item.meta);
        }
      });
    }

    updateLocalSeatVisuals();
    if (window.refreshTableStandees) window.refreshTableStandees();
    if (window.refreshTableTokens) window.refreshTableTokens();
    if (window.refreshPeersUI) window.refreshPeersUI();
    if (window.refreshMinimap) window.refreshMinimap();
    if (window.redrawTableDice) window.redrawTableDice();
  }

  function scheduleAutoSave() {
    if (isHydratingState || isApplyingRemoteState) return;
    const statusEl = document.getElementById('autosave-status');
    if (statusEl) statusEl.innerText = 'Saving...';
    clearTimeout(autoSaveTimer);
    autoSaveTimer = setTimeout(() => {
      autoSaveTimer = null;
      saveCampaignNow(false);
    }, 250);
  }
  window.scheduleAutoSave = scheduleAutoSave;

  window.addEventListener('beforeunload', () => {
    if (autoSaveTimer) {
      clearTimeout(autoSaveTimer);
      autoSaveTimer = null;
      saveCampaignNow(false);
    }
  });

  function updateBroadcastButton(sheet) {
    if (!sheet) return;
    const btn = sheet.querySelector('.bar-btn-broadcast');
    const judgeBtn = sheet.querySelector('.bar-btn-judge-only');
    const isPersonal = sheet.id === 'person-sheet' || sheet.classList.contains('gm-player-sheet');

    if (btn) {
      if (isPersonal) {
        btn.style.display = 'none';
      } else {
        btn.style.display = 'inline-flex';
        btn.innerText = 'Share';
        btn.title = "Show maximized on everyone's screen (unsets Judge Only)";
        btn.classList.remove('is-active');
      }
    }

    if (judgeBtn) {
      if (isPersonal) {
        judgeBtn.style.display = 'none';
      } else {
        const isJudgeOnly = sheet.dataset.hiddenFromPlayers === 'true';
        judgeBtn.style.display = 'inline-flex';
        judgeBtn.innerText = 'Judge';
        judgeBtn.title = isJudgeOnly
          ? 'Judge Only: hidden from players (Click to reveal on table)'
          : 'Visible to players (Click to make Judge Only)';
        judgeBtn.classList.toggle('is-active', isJudgeOnly);
        judgeBtn.setAttribute('aria-pressed', isJudgeOnly ? 'true' : 'false');
      }
    }
  }
  window.updateBroadcastButton = updateBroadcastButton;

  const isInviteMode = !!(new URLSearchParams(window.location.search).get('room') || '').trim();

  function setRole(role, silent = false, fromJudgeGrant = false) {
    const remoteJudgeExists = !!(window.hasRemoteJudge && window.hasRemoteJudge());
    let nextRole = 'player';
    if (role === 'observer') {
      nextRole = 'observer';
    } else if (!isInviteMode && !remoteJudgeExists && role === 'gm') {
      nextRole = 'gm';
    } else if (role === 'gm' && (isInviteMode || remoteJudgeExists)) {
      nextRole = (currentUserRole === 'player') ? 'player' : 'observer';
      if (!silent) {
        const feed = document.getElementById('feed');
        if (feed) {
          const entry = document.createElement('div');
          entry.className = 'feed-entry';
          entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">Only one Judge is allowed per room.</span>`;
          feed.appendChild(entry);
          feed.scrollTop = feed.scrollHeight;
        }
      }
    } else if (role === 'player') {
      // Invited guests stay observer until explicitly promoted by the Judge
      nextRole = (isInviteMode && !fromJudgeGrant && currentUserRole === 'observer') ? 'observer' : 'player';
    }
    currentUserRole = nextRole;
    document.body.dataset.userRole = currentUserRole;
    const obsBtn = document.getElementById('person-role-observer');
    const playerBtn = document.getElementById('person-role-player');
    const gmBtn = document.getElementById('person-role-gm');
    if (obsBtn) obsBtn.classList.toggle('is-active', currentUserRole === 'observer');
    if (playerBtn) {
      playerBtn.classList.toggle('is-active', currentUserRole === 'player');
      if (isInviteMode) playerBtn.disabled = currentUserRole !== 'player';
    }
    if (gmBtn) {
      gmBtn.classList.toggle('is-active', currentUserRole === 'gm');
      gmBtn.style.display = (isInviteMode || remoteJudgeExists) ? 'none' : '';
    }

    const targetSeatId = currentUserRole === 'gm' ? 'gm-0' : (currentPlayerSeatId || 'south-0');
    applySeatAndRotateTable(targetSeatId);

    const tf = window.getTabletopTransform ? window.getTabletopTransform() : {};
    if (tf.activeLiftedItem) {
      updateBroadcastButton(tf.activeLiftedItem);
    }
    if (currentUserRole === 'gm' && window.syncGMPlayerFolders && window.getPlayerPeers) {
      window.syncGMPlayerFolders(window.getPlayerPeers());
    }
    closeFolderDrawer();
    renderFolderTabs();
    if (window.refreshCharacterAssignments) window.refreshCharacterAssignments();
    if (window.syncLocalAvatarColor) window.syncLocalAvatarColor();
    if (window.refreshMinimap) window.refreshMinimap();

    if (!silent) {
      const seatObj = ALL_SEATS_MAP.get(currentSeatId) || PLAYER_SEATS[0];
      const roleLabel = currentUserRole === 'gm' ? 'Judge' : currentUserRole === 'observer' ? 'Observer' : 'Player';
      const feed = document.getElementById('feed');
      if (feed) {
        const entry = document.createElement('div');
        entry.className = 'feed-entry roll-entry';
        entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">Role changed to ${roleLabel}${currentUserRole === 'observer' ? ' (watching table — no seat/folders)' : ` — Table rotated to ${escapeHtml(seatObj.label)}`}.</span>`;
        feed.appendChild(entry);
        feed.scrollTop = feed.scrollHeight;
        if (window.saveLocalFeedSnapshot) window.saveLocalFeedSnapshot();
      }
      scheduleAutoSave();
      if (window.broadcastP2PPresence) window.broadcastP2PPresence();
    }
  }
  window.setUserRole = setRole;
  document.body.dataset.userRole = currentUserRole;

  function syncGMPlayerFolders(playerPeers) {
    if (!Array.isArray(playerPeers)) return;
    let changed = false;
    playerPeers.forEach(peer => {
      if (!peer || !peer.id || peer.role !== 'player') return;
      const effId = peer.assignedPlayerId || peer.id;
      const playerName = (peer.handle && peer.handle.trim()) ? peer.handle.trim() : 'Player';
      const playerColor = peer.color || (window.getCanonicalActorColor ? window.getCanonicalActorColor('player', effId) : '#0f5e59');
      const peerAvatar = isSafeAvatarDataUrl(peer.avatar) ? peer.avatar : '';
      const existing = rosterPlayers.find(rp => rp.id === effId);
      if (!existing) {
        rosterPlayers.push({ id: effId, name: playerName, color: playerColor, avatar: peerAvatar, notes: '' });
        changed = true;
      } else {
        if (!peer.assignedPlayerId && (existing.name !== playerName || existing.color !== playerColor)) {
          existing.name = playerName;
          existing.color = playerColor;
          changed = true;
        }
        if (peerAvatar && existing.avatar !== peerAvatar) {
          existing.avatar = peerAvatar;
          changed = true;
        }
      }
    });
    renderSettingsRoster();
    renderFolderTabs();
    if (openFolderId === 'folder-players') openFolderDrawer('folder-players');
    if (changed) scheduleAutoSave();
  }
  window.syncGMPlayerFolders = syncGMPlayerFolders;

  function ensureRosterPlayer(playerId) {
    let rp = rosterPlayers.find(x => x && x.id === playerId);
    if (!rp) {
      const known = getAllKnownPlayers().find(x => x.id === playerId);
      if (!known) return null;
      rp = {
        id: known.id,
        name: known.name,
        color: known.color,
        avatar: known.avatar || '',
        notes: known.notes || ''
      };
      rosterPlayers.push(rp);
    }
    if (typeof rp.notes !== 'string') rp.notes = '';
    if (!isSafeAvatarDataUrl(rp.avatar)) rp.avatar = '';
    return rp;
  }

  function createPlayerAvatarToken(playerId, spawnPos = null) {
    const known = getAllKnownPlayers().find(p => p.id === playerId);
    const rp = rosterPlayers.find(x => x && x.id === playerId);
    const src = known || rp;
    if (!src) return null;
    const av = (rp && isSafeAvatarDataUrl(rp.avatar)) ? rp.avatar : (known && isSafeAvatarDataUrl(known.avatar) ? known.avatar : '');
    return createTableToken({
      label: src.name || 'Player',
      iconId: 'cowled',
      avatarUrl: av,
      playerId: src.id,
      category: 'player',
      color: src.color || getLocalOwnerColor(),
      x: spawnPos && Number.isFinite(spawnPos.x) ? spawnPos.x : undefined,
      y: spawnPos && Number.isFinite(spawnPos.y) ? spawnPos.y : undefined
    });
  }
  window.createPlayerAvatarToken = createPlayerAvatarToken;

  function createSeatedPlayerTokens() {
    const seated = getAllKnownPlayers().filter(p => p.isConnected);
    if (seated.length === 0) {
      const feed = document.getElementById('feed');
      if (feed) {
        const entry = document.createElement('div');
        entry.className = 'feed-entry';
        entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">No seated humans are currently connected as players.</span>`;
        feed.appendChild(entry);
        feed.scrollTop = feed.scrollHeight;
      }
      return [];
    }
    const created = seated.map(p => createPlayerAvatarToken(p.id)).filter(Boolean);
    const feed = document.getElementById('feed');
    if (feed && created.length) {
      const entry = document.createElement('div');
      entry.className = 'feed-entry';
      entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">Created ${created.length} avatar token${created.length > 1 ? 's' : ''} for seated players.</span>`;
      feed.appendChild(entry);
      feed.scrollTop = feed.scrollHeight;
    }
    return created;
  }
  window.createSeatedPlayerTokens = createSeatedPlayerTokens;

  function deleteCampaignPlayer(playerId) {
    if (currentUserRole !== 'gm' || !playerId) return;
    rosterPlayers = rosterPlayers.filter(rp => rp && rp.id !== playerId);
    Object.keys(promotedPeers).forEach(k => {
      if (k === playerId || (promotedPeers[k] && promotedPeers[k].playerId === playerId)) {
        delete promotedPeers[k];
      }
    });
    const existingSheet = document.getElementById(`gm-player-sheet-${playerId}`);
    if (existingSheet) {
      if (existingSheet.classList.contains('is-lifted') && window.restoreItemToTable) {
        window.restoreItemToTable(existingSheet);
      }
      existingSheet.remove();
    }
    renderSettingsRoster();
    renderFolderTabs();
    if (openFolderId === 'folder-players') openFolderDrawer('folder-players');
    else if (openFolderId === `folder-player-${playerId}`) closeFolderDrawer();
    if (window.refreshCharacterAssignments) window.refreshCharacterAssignments();
    scheduleAutoSave();
  }
  window.deleteCampaignPlayer = deleteCampaignPlayer;

  function openJudgePlayerSheet(playerId) {
    if (currentUserRole !== 'gm' || !playerId) return null;
    const rp = ensureRosterPlayer(playerId);
    if (!rp) return null;
    const known = getAllKnownPlayers().find(p => p.id === playerId);
    const sheetId = `gm-player-sheet-${playerId}`;
    let sheet = document.getElementById(sheetId);
    if (!sheet) {
      sheet = document.createElement('article');
      sheet.className = 'letter-paper-sheet gm-player-sheet';
      sheet.id = sheetId;
      sheet.dataset.playerSheetId = playerId;
      sheet.dataset.ownerId = localOwnerId;
      sheet.dataset.sharedWithAll = 'false';
      sheet.dataset.hiddenFromPlayers = 'true';
      sheet.dataset.onTable = 'true';
      sheet.style.left = '1202px';
      sheet.style.top = '1120px';
      sheet.innerHTML = `
        <div class="paper-title-bar">
          <div class="bar-btn-group">
            <button type="button" class="bar-btn btn-close" aria-label="Put away sheet">✕</button>
            <button type="button" class="bar-btn btn-pin" title="Pin / Freeze location" aria-label="Pin sheet location">
              <svg width="10" height="10" viewBox="0 0 16 16" fill="currentColor"><path d="M4 1h8l-1 4 2 3v2H9v5l-1 1-1-1v-5H3V8l2-3-1-4z"/></svg>
            </button>
          </div>
          <div class="bar-stripes" aria-hidden="true"></div>
          <div class="bar-title-plate"></div>
          <div class="bar-btn-group">
            <button type="button" class="bar-btn btn-shade" title="Shade / Unshade" aria-label="Shade sheet">▲</button>
            <button type="button" class="bar-btn btn-min" title="Minimize" aria-label="Minimize sheet">—</button>
            <button type="button" class="bar-btn btn-max" title="Maximize" aria-label="Maximize sheet">□</button>
          </div>
        </div>
        <div class="paper-body" style="display:flex; flex-direction:column; gap:0.65rem;"></div>
      `;
      tableWorld.appendChild(sheet);
      wireSheet(sheet);
    }

    const renderPlayerSheetBody = () => {
      const curRp = ensureRosterPlayer(playerId);
      if (!curRp) return;
      const curKnown = getAllKnownPlayers().find(p => p.id === playerId);
      sheet.style.setProperty('--player-sheet-color', curRp.color || '#0f5e59');
      const titlePlate = sheet.querySelector('.bar-title-plate');
      if (titlePlate) titlePlate.textContent = `${curRp.name} — Player Sheet`;
      sheet.setAttribute('aria-label', `${curRp.name} — Player Sheet`);

      const body = sheet.querySelector('.paper-body');
      if (!body) return;
      body.innerHTML = '';

      // Avatar + Create Avatar Token row
      const avGroup = document.createElement('div');
      avGroup.className = 'person-field-group';
      const avLabel = document.createElement('label');
      avLabel.className = 'person-field-label';
      avLabel.textContent = 'Player Avatar (128px)';
      const avRow = document.createElement('div');
      avRow.className = 'person-avatar-row';
      const avPrev = document.createElement('div');
      avPrev.className = 'person-avatar-preview';
      avPrev.style.background = curRp.color || '#0f5e59';
      renderAvatarElement(avPrev, curRp.avatar || (curKnown && curKnown.avatar) || '');

      const avActions = document.createElement('div');
      avActions.className = 'person-avatar-actions';
      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'footer-action-btn';
      upBtn.style.cssText = 'flex:0 0 auto; padding:0 0.55rem;';
      upBtn.textContent = 'Upload Avatar';
      const fileIn = document.createElement('input');
      fileIn.type = 'file';
      fileIn.accept = 'image/*';
      fileIn.style.display = 'none';
      upBtn.addEventListener('click', (e) => { e.stopPropagation(); fileIn.value = ''; fileIn.click(); });
      fileIn.addEventListener('change', async () => {
        const f = fileIn.files && fileIn.files[0];
        if (!f) return;
        try {
          const url = await resizeImageFileTo128(f);
          if (!isSafeAvatarDataUrl(url)) return;
          curRp.avatar = url;
          tableTokens.forEach(tk => { if (tk.playerId === curRp.id) tk.avatarUrl = url; });
          renderTableTokens();
          renderPlayerSheetBody();
          if (openFolderId === 'folder-players') openFolderDrawer('folder-players');
          scheduleAutoSave();
        } catch (_) {}
      });

      const tokBtn = document.createElement('button');
      tokBtn.type = 'button';
      tokBtn.className = 'footer-action-btn';
      tokBtn.style.cssText = 'flex:0 0 auto; padding:0 0.55rem;';
      tokBtn.textContent = 'Create Avatar Token';
      tokBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        createPlayerAvatarToken(curRp.id);
      });

      avActions.appendChild(upBtn);
      avActions.appendChild(tokBtn);
      if (isSafeAvatarDataUrl(curRp.avatar)) {
        const clrBtn = document.createElement('button');
        clrBtn.type = 'button';
        clrBtn.className = 'footer-action-btn btn-danger';
        clrBtn.style.cssText = 'flex:0 0 auto; padding:0 0.5rem;';
        clrBtn.textContent = 'Clear';
        clrBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          curRp.avatar = '';
          tableTokens.forEach(tk => { if (tk.playerId === curRp.id) tk.avatarUrl = ''; });
          renderTableTokens();
          renderPlayerSheetBody();
          if (openFolderId === 'folder-players') openFolderDrawer('folder-players');
          scheduleAutoSave();
        });
        avActions.appendChild(clrBtn);
      }

      avRow.appendChild(avPrev);
      avRow.appendChild(avActions);
      avRow.appendChild(fileIn);
      avGroup.appendChild(avLabel);
      avGroup.appendChild(avRow);
      body.appendChild(avGroup);

      // Player Name & Color
      const idRow = document.createElement('div');
      idRow.style.cssText = 'display:flex; gap:0.5rem; align-items:flex-end;';
      const nameWrap = document.createElement('div');
      nameWrap.className = 'person-field-group';
      nameWrap.style.flex = '1';
      const nameLbl = document.createElement('label');
      nameLbl.className = 'person-field-label';
      nameLbl.textContent = 'Player Name';
      const nameInp = document.createElement('input');
      nameInp.type = 'text';
      nameInp.className = 'person-input';
      nameInp.value = curRp.name || '';
      nameInp.addEventListener('pointerdown', (e) => e.stopPropagation());
      nameInp.addEventListener('input', () => {
        curRp.name = nameInp.value.trim().slice(0, 24) || 'Player';
        if (titlePlate) titlePlate.textContent = `${curRp.name} — Player Sheet`;
        tableTokens.forEach(tk => { if (tk.playerId === curRp.id) tk.label = curRp.name; });
        renderTableTokens();
        renderSettingsRoster();
        renderFolderTabs();
        if (openFolderId === 'folder-players') openFolderDrawer('folder-players');
        scheduleAutoSave();
      });
      nameWrap.appendChild(nameLbl);
      nameWrap.appendChild(nameInp);

      const colWrap = document.createElement('div');
      colWrap.className = 'person-field-group';
      const colLbl = document.createElement('label');
      colLbl.className = 'person-field-label';
      colLbl.textContent = 'Color';
      const colInp = document.createElement('input');
      colInp.type = 'color';
      colInp.value = curRp.color || '#0f5e59';
      colInp.style.cssText = 'width:40px; height:32px; border:1.5px solid var(--mimeo-violet); background:transparent; cursor:pointer;';
      colInp.addEventListener('pointerdown', (e) => e.stopPropagation());
      colInp.addEventListener('input', () => {
        curRp.color = colInp.value;
        if (window.updatePlayerColor) window.updatePlayerColor(curRp.id, colInp.value);
        tableTokens.forEach(tk => { if (tk.playerId === curRp.id) tk.color = colInp.value; });
        renderTableTokens();
        sheet.style.setProperty('--player-sheet-color', curRp.color);
        avPrev.style.background = curRp.color;
        scheduleAutoSave();
      });
      colWrap.appendChild(colLbl);
      colWrap.appendChild(colInp);

      idRow.appendChild(nameWrap);
      idRow.appendChild(colWrap);
      body.appendChild(idRow);

      // Seated Human Status
      const humanStatus = document.createElement('div');
      humanStatus.style.cssText = 'font-family:var(--font-mono); font-size:0.72rem; padding:0.35rem 0.5rem; border:1px solid var(--mimeo-violet-faint); background:rgba(56,20,92,0.04);';
      humanStatus.textContent = (curKnown && curKnown.isConnected)
        ? `Seated Human: ${curKnown.humanHandle || curKnown.name} (online)`
        : 'Seated Human: None currently connected (permanent campaign player)';
      body.appendChild(humanStatus);

      // Judge Notes about Player (quick info + larger extended notes block)
      const notesGroup = document.createElement('div');
      notesGroup.className = 'person-field-group';
      const notesLbl = document.createElement('label');
      notesLbl.className = 'person-field-label';
      notesLbl.textContent = 'Player Info & Quick Notes (Private)';
      const notesTa = document.createElement('textarea');
      notesTa.className = 'person-textarea';
      notesTa.style.minHeight = '90px';
      notesTa.placeholder = 'Pronouns, attendance, safety tools, player goals...';
      notesTa.value = curRp.notes || '';
      notesTa.addEventListener('pointerdown', (e) => e.stopPropagation());
      notesTa.addEventListener('input', () => {
        curRp.notes = notesTa.value;
        scheduleAutoSave();
      });
      notesGroup.appendChild(notesLbl);
      notesGroup.appendChild(notesTa);
      body.appendChild(notesGroup);

      const extNotesGroup = document.createElement('div');
      extNotesGroup.className = 'person-field-group';
      extNotesGroup.style.flex = '1';
      const extNotesLbl = document.createElement('label');
      extNotesLbl.className = 'person-field-label';
      extNotesLbl.textContent = 'Extended Notes & Session Log (Private)';
      const extNotesTa = document.createElement('textarea');
      extNotesTa.className = 'person-textarea';
      extNotesTa.style.minHeight = '220px';
      extNotesTa.style.flex = '1';
      extNotesTa.placeholder = 'Long-form campaign notes, character hooks, session highlights, Judge reminders...';
      extNotesTa.value = curRp.extendedNotes || '';
      extNotesTa.addEventListener('pointerdown', (e) => e.stopPropagation());
      extNotesTa.addEventListener('input', () => {
        curRp.extendedNotes = extNotesTa.value;
        scheduleAutoSave();
      });
      extNotesGroup.appendChild(extNotesLbl);
      extNotesGroup.appendChild(extNotesTa);
      body.appendChild(extNotesGroup);

      // Assigned Characters list
      const assignedChars = characters.filter(ch => ch.assignedTo === curRp.id);
      if (assignedChars.length > 0) {
        const chWrap = document.createElement('div');
        chWrap.className = 'person-field-group';
        const chLbl = document.createElement('label');
        chLbl.className = 'person-field-label';
        chLbl.textContent = 'Assigned Characters';
        const chRow = document.createElement('div');
        chRow.style.cssText = 'display:flex; flex-wrap:wrap; gap:0.35rem;';
        assignedChars.forEach(ch => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'footer-action-btn';
          b.style.cssText = 'flex:0 0 auto; padding:2px 8px;';
          b.textContent = (ch.values && ch.values['fld-name']) || 'Character';
          b.addEventListener('click', (e) => {
            e.stopPropagation();
            openCharacterSheetById(ch.id);
          });
          chRow.appendChild(b);
        });
        chWrap.appendChild(chLbl);
        chWrap.appendChild(chRow);
        body.appendChild(chWrap);
      }

      // Footer: Delete Player
      const foot = document.createElement('div');
      foot.className = 'sheet-footer-actions';
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'footer-action-btn btn-danger';
      delBtn.textContent = 'Delete Player from Campaign';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (confirm(`Permanently delete player "${curRp.name}" from this campaign?`)) {
          deleteCampaignPlayer(curRp.id);
        }
      });
      foot.appendChild(delBtn);
      body.appendChild(foot);
    };

    renderPlayerSheetBody();
    sheet.style.display = 'flex';
    sheet.classList.remove('in-folder', 'is-minimized', 'is-shaded');
    sheet.style.zIndex = allocateSheetZIndex();
    if (window.liftItemToInspection) window.liftItemToInspection(sheet);
    return sheet;
  }
  window.openJudgePlayerSheet = openJudgePlayerSheet;

  function setPlayerSeat(seatId, silent = false) {
    if (seatId === 'gm-0') {
      setRole('gm', silent);
      return;
    }
    const validSeat = ALL_SEATS_MAP.get(seatId);
    if (!validSeat) return;
    currentPlayerSeatId = validSeat.id;
    if (currentUserRole === 'gm') {
      currentUserRole = 'player';
      document.body.dataset.userRole = 'player';
      const playerBtn = document.getElementById('person-role-player');
      const gmBtn = document.getElementById('person-role-gm');
      if (playerBtn && gmBtn) {
        playerBtn.classList.add('is-active');
        gmBtn.classList.remove('is-active');
      }
    }
    applySeatAndRotateTable(validSeat.id);

    if (!silent) {
      const feed = document.getElementById('feed');
      if (feed) {
        const entry = document.createElement('div');
        entry.className = 'feed-entry roll-entry';
        entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">Seated at ${escapeHtml(validSeat.label)} — Table rotated so your icon is at the bottom.</span>`;
        feed.appendChild(entry);
        feed.scrollTop = feed.scrollHeight;
        if (window.saveLocalFeedSnapshot) window.saveLocalFeedSnapshot();
      }
      scheduleAutoSave();
      if (window.broadcastP2PPresence) window.broadcastP2PPresence();
    }
  }
  window.setPlayerSeat = setPlayerSeat;

  window.setUserSeatByCommand = function(arg) {
    const map = {
      'gm': 'gm-0', 'north': 'gm-0',
      'south': 'south-0', '1': 'south-0',
      'east': 'east-0',   '2': 'east-0',
      'west': 'west-0',   '3': 'west-0',
      '4': 'south-1', '5': 'east-1', '6': 'west-1',
      '7': 'south-2', '8': 'east-2', '9': 'west-2'
    };
    const resolved = map[arg] || (ALL_SEATS_MAP.has(arg) ? arg : null);
    if (resolved) setPlayerSeat(resolved, false);
  };

  function getSheetLookupKey(sheet) {
    if (!sheet) return null;
    if (sheet.dataset.charId) return `char:${sheet.dataset.charId}`;
    if (sheet.dataset.noteId) return `note:${sheet.dataset.noteId}`;
    if (sheet.dataset.mapId) return `map:${sheet.dataset.mapId}`;
    return sheet.id || null;
  }

  function findSheetByLookupKey(key) {
    if (!key) return null;
    if (key.startsWith('char:')) return document.querySelector(`.letter-paper-sheet[data-char-id="${key.slice(5)}"]`);
    if (key.startsWith('note:')) return document.querySelector(`.letter-paper-sheet[data-note-id="${key.slice(5)}"]`);
    if (key.startsWith('map:')) return document.querySelector(`.letter-paper-sheet[data-map-id="${key.slice(4)}"]`);
    return document.getElementById(key);
  }

  // Paper-Anchored Sticky Notes (Post-its dragged onto a paper move, hide, restore & stack with it)
  function isHostSheetVisibleOnTable(sheetEl) {
    if (!sheetEl || !sheetEl.isConnected) return false;
    if (sheetEl.dataset.folderId === 'folder-bin') return false;
    if (sheetEl.classList.contains('in-folder') || sheetEl.classList.contains('is-minimized') || sheetEl.classList.contains('is-shaded')) return false;
    if (sheetEl.style.display === 'none' || sheetEl.dataset.onTable === 'false') return false;
    return true;
  }

  function findAnchorSheetForSticky(stickyEl) {
    if (!tableWorld || !stickyEl || !stickyEl.classList.contains('paper-format-sticky')) return null;
    const sLeft = Number.isFinite(parseFloat(stickyEl.style.left)) ? parseFloat(stickyEl.style.left) : stickyEl.offsetLeft;
    const sTop = Number.isFinite(parseFloat(stickyEl.style.top)) ? parseFloat(stickyEl.style.top) : stickyEl.offsetTop;
    const cx = sLeft + (stickyEl.offsetWidth || 260) / 2;
    const cy = sTop + (stickyEl.offsetHeight || 260) / 2;
    let best = null;
    let bestZ = -Infinity;
    tableWorld.querySelectorAll('.letter-paper-sheet').forEach(candidate => {
      if (candidate === stickyEl || candidate.id === 'person-sheet' || candidate.classList.contains('gm-player-sheet')) return;
      if (candidate.classList.contains('paper-format-sticky')) return;
      if (candidate.classList.contains('is-lifted') || !isHostSheetVisibleOnTable(candidate)) return;
      const cLeft = Number.isFinite(parseFloat(candidate.style.left)) ? parseFloat(candidate.style.left) : candidate.offsetLeft;
      const cTop = Number.isFinite(parseFloat(candidate.style.top)) ? parseFloat(candidate.style.top) : candidate.offsetTop;
      const dims = getSheetBaseDimensions(candidate);
      const cw = candidate.offsetWidth || dims.w;
      const ch = candidate.offsetHeight || dims.h;
      if (cx >= cLeft && cx <= cLeft + cw && cy >= cTop && cy <= cTop + ch) {
        const z = parseInt(candidate.style.zIndex || '15', 10) || 15;
        if (z >= bestZ) {
          bestZ = z;
          best = { sheet: candidate, left: cLeft, top: cTop };
        }
      }
    });
    return best;
  }

  function syncAnchoredStickiesForSheet(hostSheet, deleting = false) {
    if (!tableWorld || !hostSheet || hostSheet.classList.contains('paper-format-sticky')) return;
    const hostKey = getSheetLookupKey(hostSheet);
    if (!hostKey) return;
    const hostVisible = !deleting && isHostSheetVisibleOnTable(hostSheet);
    const hostLeft = Number.isFinite(parseFloat(hostSheet.style.left)) ? parseFloat(hostSheet.style.left) : hostSheet.offsetLeft;
    const hostTop = Number.isFinite(parseFloat(hostSheet.style.top)) ? parseFloat(hostSheet.style.top) : hostSheet.offsetTop;
    const hostZ = parseInt(hostSheet.style.zIndex || '15', 10) || 15;

    document.querySelectorAll(`.letter-paper-sheet.paper-format-sticky[data-anchor-sheet-key="${CSS.escape(hostKey)}"]`).forEach(st => {
      if (deleting) {
        delete st.dataset.anchorSheetKey;
        delete st.dataset.anchorU;
        delete st.dataset.anchorV;
        return;
      }
      if (st.classList.contains('is-lifted')) return;
      if (st.dataset.folderId === 'folder-bin' || st.dataset.onTable === 'false') return;
      const u = parseFloat(st.dataset.anchorU);
      const v = parseFloat(st.dataset.anchorV);
      if (hostVisible) {
        if (Number.isFinite(u) && Number.isFinite(v)) {
          st.style.left = `${Math.round(hostLeft + u)}px`;
          st.style.top = `${Math.round(hostTop + v)}px`;
        }
        st.style.zIndex = String(hostZ + 1);
        st.style.display = 'flex';
        st.classList.remove('in-folder');
      } else {
        st.style.display = 'none';
      }
    });
  }
  window.syncAnchoredStickiesForSheet = syncAnchoredStickiesForSheet;

  function syncAllAnchoredStickies() {
    document.querySelectorAll('.letter-paper-sheet.paper-format-sticky[data-anchor-sheet-key]').forEach(st => {
      const host = findSheetByLookupKey(st.dataset.anchorSheetKey);
      if (host) syncAnchoredStickiesForSheet(host, false);
    });
  }
  window.syncAllAnchoredStickies = syncAllAnchoredStickies;

  // Deselect all sheets and standees when clicking on empty tabletop
  tabletop.addEventListener('pointerdown', (e) => {
    const onInitBody = !!(e.target.closest('.initiative-board-sheet .paper-body') && !e.target.closest('button, input, textarea, select, a, .table-standee, .table-token'));
    if (e.target === tabletop || e.target.id === 'tabletop-world' || e.target.id === 'inspection-world' || onInitBody) {
      if (e.shiftKey) return;
      document.querySelectorAll('.letter-paper-sheet, .table-standee, .table-token, .map-floor-icon').forEach(el => el.classList.remove('is-selected'));
      if (window.clearSelectedStandees) window.clearSelectedStandees();
      if (window.clearSelectedTokens) window.clearSelectedTokens();
      if (window.refreshMinimap) window.refreshMinimap();
    }
  });

  // Delegated Sheet Title-Bar Drag Controller (3D-aware, immune to DOM re-ordering, never leaks _isDraggingSheet)
  let activeTitleDrag = null;

  function clientToTableSheetPoint(clientX, clientY) {
    if (window.screenClientToTableView) {
      return window.screenClientToTableView(clientX, clientY);
    }
    const rect = tabletop.getBoundingClientRect();
    const tf = window.getTabletopTransform ? window.getTabletopTransform() : { scale: 1, panX: 0, panY: 0 };
    return {
      x: (clientX - rect.left - tf.panX) / (tf.scale || 1),
      y: (clientY - rect.top - tf.panY) / (tf.scale || 1)
    };
  }

  function cancelActiveSheetDrag() {
    if (!activeTitleDrag) return;
    const { sheet } = activeTitleDrag;
    activeTitleDrag = null;
    window._isDraggingSheet = false;
    if (sheet) sheet.classList.remove('is-stuck');
    clearFolderDropHighlights();
  }
  window.cancelActiveSheetDrag = cancelActiveSheetDrag;

  window.addEventListener('pointermove', (e) => {
    if (!activeTitleDrag || e.pointerId !== activeTitleDrag.pointerId) return;
    const drag = activeTitleDrag;
    const { sheet, titleBar, grabWorldOffsetX, grabWorldOffsetY } = drag;
    if (!sheet || !sheet.isConnected || sheet.classList.contains('is-lifted') || sheet.classList.contains('is-minimized')) {
      cancelActiveSheetDrag();
      return;
    }
    const dist = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
    if (!drag.hasDragged && dist < 3) return;
    drag.hasDragged = true;

    const pt = clientToTableSheetPoint(e.clientX, e.clientY);
    let nextX = pt.x - grabWorldOffsetX;
    let nextY = pt.y - grabWorldOffsetY;

    const overhangX = Math.round(sheet.offsetWidth * (2 / 3));
    const titleH = titleBar ? titleBar.offsetHeight : 32;
    nextX = Math.max(-overhangX, Math.min(WORLD_SIZE - sheet.offsetWidth + overhangX, nextX));
    nextY = Math.max(0, Math.min(WORLD_SIZE - titleH, nextY));

    sheet.style.left = `${Math.round(nextX)}px`;
    sheet.style.top = `${Math.round(nextY)}px`;

    updateFolderDropHighlight(e.clientX, e.clientY);
    if (window.refreshMinimap) window.refreshMinimap();
    if (sheet.classList.contains('tabloid-map-sheet') && window.syncAnchoredStandeesForMap) {
      window.syncAnchoredStandeesForMap(sheet, 1);
    } else if (window.syncStandeeMapScales) {
      window.syncStandeeMapScales();
    }
    if (isBoardAnchorSheet(sheet) && window.syncAnchoredEntitiesForInitiativeSheet) {
      window.syncAnchoredEntitiesForInitiativeSheet(sheet);
    }
    if (!sheet.classList.contains('paper-format-sticky')) {
      syncAnchoredStickiesForSheet(sheet);
    }
    if ((sheet.dataset.sharedWithAll === 'true' || sheet.dataset.charId) && window.broadcastP2PLiveDrag) {
      const sheetKey = getSheetLookupKey(sheet);
      if (sheetKey) {
        const wp = viewToWorldRect(nextX, nextY, sheet.offsetWidth || 595, sheet.offsetHeight || 770, currentViewRotation);
        window.broadcastP2PLiveDrag('sheet', [{ id: sheetKey, x: wp.left, y: wp.top }]);
      }
    }
  });

  const endActiveTitleDrag = (e, cancelled = false) => {
    if (!activeTitleDrag || (e && e.pointerId !== activeTitleDrag.pointerId)) return;
    const { sheet, hasDragged } = activeTitleDrag;
    activeTitleDrag = null;
    window._isDraggingSheet = false;
    if (sheet) sheet.classList.remove('is-stuck');
    clearFolderDropHighlights();
    if (!cancelled && hasDragged && sheet && sheet.isConnected && !sheet.classList.contains('is-lifted') && e) {
      const hoveredTab = getHoveredFolderTab(e.clientX, e.clientY);
      if (hoveredTab && hoveredTab.dataset.folderId && sheet.id !== 'person-sheet') {
        delete sheet.dataset.anchorSheetKey;
        delete sheet.dataset.anchorU;
        delete sheet.dataset.anchorV;
        moveSheetToFolder(sheet, hoveredTab.dataset.folderId);
      } else if (sheet.classList.contains('paper-format-sticky')) {
        const hit = findAnchorSheetForSticky(sheet);
        if (hit && hit.sheet) {
          const sLeft = Number.isFinite(parseFloat(sheet.style.left)) ? parseFloat(sheet.style.left) : sheet.offsetLeft;
          const sTop = Number.isFinite(parseFloat(sheet.style.top)) ? parseFloat(sheet.style.top) : sheet.offsetTop;
          sheet.dataset.anchorSheetKey = getSheetLookupKey(hit.sheet) || '';
          sheet.dataset.anchorU = String(Math.round(sLeft - hit.left));
          sheet.dataset.anchorV = String(Math.round(sTop - hit.top));
          syncAnchoredStickiesForSheet(hit.sheet);
        } else {
          delete sheet.dataset.anchorSheetKey;
          delete sheet.dataset.anchorU;
          delete sheet.dataset.anchorV;
          sheet.style.zIndex = allocateSheetZIndex();
        }
      } else if (sheet.classList.contains('tabloid-map-sheet') && window.syncAnchoredStandeesForMap) {
        window.syncAnchoredStandeesForMap(sheet, 1);
      }
      if (window.refreshMinimap) window.refreshMinimap();
      scheduleAutoSave();
    }
  };
  window.addEventListener('pointerup', (e) => endActiveTitleDrag(e, false));
  window.addEventListener('pointercancel', (e) => endActiveTitleDrag(e, true));
  window.addEventListener('blur', () => endActiveTitleDrag(null, true));

  let activeCloseMenuCleanup = null;

  // Wire up a letter paper sheet element with zoom-invariant dragging & top-stack selection
  function wireSheet(sheet) {
    if (!sheet.dataset.ownerId) sheet.dataset.ownerId = localOwnerId;
    if (!sheet.dataset.sharedWithAll) sheet.dataset.sharedWithAll = 'false';
    const titleBar = sheet.querySelector('.paper-title-bar');
    const titlePlate = sheet.querySelector('.bar-title-plate');
    const btnClose = sheet.querySelector('.btn-close');
    if (btnClose) {
      btnClose.removeAttribute('title');
      btnClose.setAttribute('aria-label', 'Put away sheet');
    }
    const isRenameableSheet = !!(titlePlate && sheet.id !== 'person-sheet' && !sheet.classList.contains('character-sheet') && !sheet.classList.contains('gm-player-sheet') && !sheet.classList.contains('paper-format-sticky'));
    if (isRenameableSheet) {
      titlePlate.classList.add('is-editable');
      titlePlate.title = 'Click when maximized (or double-click) to rename';
      const startInlineTitleEdit = (ev) => {
        if (titlePlate.querySelector('input')) return;
        ev.stopPropagation();
        ev.preventDefault();
        const prevTitle = titlePlate.textContent.trim() || 'Paper';
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'bar-title-edit-input';
        inp.value = prevTitle;
        inp.maxLength = 64;
        inp.setAttribute('aria-label', 'Rename sheet');
        titlePlate.textContent = '';
        titlePlate.appendChild(inp);
        let finished = false;
        const finish = (commit) => {
          if (finished) return;
          finished = true;
          const nextTitle = commit ? (inp.value.trim() || prevTitle) : prevTitle;
          titlePlate.textContent = nextTitle;
          sheet.setAttribute('aria-label', nextTitle);
          if (commit && nextTitle !== prevTitle) {
            const sid = sheet.dataset.noteId || sheet.dataset.mapId || '';
            if (sid && Array.isArray(tableTokens)) {
              let touched = false;
              tableTokens.forEach(tk => {
                if (tk && tk.sourceNoteId === sid) {
                  tk.label = nextTitle;
                  touched = true;
                }
              });
              if (touched && typeof renderTableTokens === 'function') renderTableTokens();
            }
            renderFolderTabs();
            if (openFolderId) openFolderDrawer(openFolderId);
            scheduleAutoSave();
          }
        };
        inp.addEventListener('pointerdown', (e) => e.stopPropagation());
        inp.addEventListener('click', (e) => e.stopPropagation());
        inp.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') {
            e.preventDefault();
            finish(true);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            finish(false);
          }
        });
        inp.addEventListener('blur', () => finish(true));
        inp.focus();
        inp.select();
      };
      titlePlate.addEventListener('pointerdown', (e) => {
        if (sheet.classList.contains('is-lifted') || titlePlate.querySelector('input')) {
          e.stopPropagation();
        }
      });
      titlePlate.addEventListener('click', (e) => {
        if (sheet.classList.contains('is-lifted')) {
          startInlineTitleEdit(e);
        }
      });
      titlePlate.addEventListener('dblclick', (e) => {
        startInlineTitleEdit(e);
      });
    }
    const btnPin = sheet.querySelector('.btn-pin');
    const btnShade = sheet.querySelector('.btn-shade');
    const btnMin = sheet.querySelector('.btn-min');
    const btnMax = sheet.querySelector('.btn-max');

    // Judge-Only Toggle (GM-only) + One-Shot Share Button on Window Title Bar
    let btnJudgeOnly = sheet.querySelector('.bar-btn-judge-only');
    let btnBroadcast = sheet.querySelector('.bar-btn-broadcast');
    const rightGroup = sheet.querySelector('.paper-title-bar .bar-btn-group:last-child');
    if (!btnBroadcast && rightGroup) {
      btnBroadcast = document.createElement('button');
      btnBroadcast.type = 'button';
      btnBroadcast.className = 'bar-btn bar-btn-broadcast';
      btnBroadcast.style.display = 'none';
      rightGroup.insertBefore(btnBroadcast, rightGroup.firstChild);
    }
    if (!btnJudgeOnly && rightGroup) {
      btnJudgeOnly = document.createElement('button');
      btnJudgeOnly.type = 'button';
      btnJudgeOnly.className = 'bar-btn bar-btn-judge-only gm-only-control';
      btnJudgeOnly.style.display = 'none';
      rightGroup.insertBefore(btnJudgeOnly, btnBroadcast || rightGroup.firstChild);
    }

    if (btnJudgeOnly) {
      btnJudgeOnly.addEventListener('click', (e) => {
        e.stopPropagation();
        if (currentUserRole !== 'gm') return;
        const nextJudgeOnly = !(sheet.dataset.hiddenFromPlayers === 'true');
        sheet.dataset.hiddenFromPlayers = nextJudgeOnly ? 'true' : 'false';
        sheet.dataset.sharedWithAll = nextJudgeOnly ? 'false' : 'true';
        if (nextJudgeOnly) sheet.dataset.shownToAll = 'false';
        if (!sheet.dataset.ownerId) sheet.dataset.ownerId = localOwnerId;
        syncSheetVisibility(sheet);
        updateBroadcastButton(sheet);
        saveCampaignNow(false);
      });
    }

    if (btnBroadcast) {
      updateBroadcastButton(sheet);
      btnBroadcast.addEventListener('click', (e) => {
        e.stopPropagation();
        const feed = document.getElementById('feed');
        const sheetTitlePlate = sheet.querySelector('.bar-title-plate');
        const sheetTitle = sheetTitlePlate ? sheetTitlePlate.innerText.replace(/\s*—.*$/, '') : 'Window';
        const userHandleInput = document.getElementById('person-handle-input');
        const userName = userHandleInput ? (userHandleInput.value.trim() || 'Player') : 'Player';

        // One-shot Share action: always unsets Judge Only, shares with all, and maximizes on everyone's screen
        sheet.dataset.hiddenFromPlayers = 'false';
        sheet.dataset.sharedWithAll = 'true';
        sheet.dataset.shownToAll = 'true';
        sheet.dataset.onTable = 'true';
        if (!sheet.dataset.ownerId) sheet.dataset.ownerId = localOwnerId;

        if (!sheet.classList.contains('is-lifted') && btnMax) {
          btnMax.click();
        } else if (!sheet.classList.contains('is-lifted') && window.liftItemToInspection) {
          window.liftItemToInspection(sheet);
        }

        syncSheetVisibility(sheet);
        updateBroadcastButton(sheet);

        if (feed) {
          const entry = document.createElement('div');
          entry.className = 'feed-entry';
          entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">${escapeHtml(userName)} shared "${escapeHtml(sheetTitle)}".</span>`;
          feed.appendChild(entry);
          feed.scrollTop = feed.scrollHeight;
        }
        saveCampaignNow(false);
        if (window.broadcastP2PShowToAll) {
          window.broadcastP2PShowToAll(getSheetLookupKey(sheet), true, sheetTitle, userName);
        }
      });
    }

    let isDragging = false;
    let isStuck = false;
    let isPinned = false;
    let lastTapTime = 0;
    let stickTimestamp = 0;
    let grabWorldOffsetX = 0;
    let grabWorldOffsetY = 0;
    let preMinPos = { left: sheet.offsetLeft || 1202, top: sheet.offsetTop || 2150 };
    let preLiftPos = { left: sheet.offsetLeft || 1202, top: sheet.offsetTop || 2150 };
    let sheetStamps = [];

    function renderSheetStamps() {
      const bEl = sheet.querySelector('.paper-body');
      if (!bEl) return;
      let layer = bEl.querySelector(':scope > .paper-stamps-layer');
      if (!sheetStamps.length) {
        if (layer) layer.remove();
        return;
      }
      if (!layer) {
        layer = document.createElement('div');
        layer.className = 'paper-stamps-layer';
        bEl.appendChild(layer);
      }
      layer.innerHTML = '';
      sheetStamps.forEach(st => {
        const def = PAPER_STAMPS[st.type] || PAPER_STAMPS.dead;
        const iconSvg = (typeof getGameIconSvg === 'function') ? getGameIconSvg(def.iconId, 'dcc-death-stamp-logo') : '';
        const stampEl = document.createElement('div');
        stampEl.className = `paper-stamp dcc-death-stamp${st._justStamped ? ' is-just-stamped' : ''}`;
        stampEl.dataset.stampType = def.id;
        stampEl.style.left = `${st.x}%`;
        stampEl.style.top = `${st.y}%`;
        stampEl.style.setProperty('--stamp-angle', `${st.angle}deg`);
        stampEl.style.setProperty('--stamp-color', def.color || '#ff1a1a');
        stampEl.innerHTML = `${iconSvg}<span class="dcc-death-stamp-word">${escapeHtml(def.label)}</span>`;
        layer.appendChild(stampEl);
        if (st._justStamped) delete st._justStamped;
      });
    }

    sheet._getStamps = function() {
      return sheetStamps.map(st => ({ type: st.type || 'dead', x: st.x, y: st.y, angle: st.angle }));
    };
    sheet._applyStamps = function(list) {
      sheetStamps = normalizePaperStamps(list);
      renderSheetStamps();
    };
    sheet._addStamp = function(stamp) {
      const clean = normalizePaperStamp(stamp);
      if (!clean) return;
      sheetStamps.push(clean);
      renderSheetStamps();
    };
    sheet._clearStamps = function() {
      sheetStamps = [];
      renderSheetStamps();
      if (sheet.dataset.charId) {
        const linkedChar = characters.find(c => c.id === sheet.dataset.charId);
        if (linkedChar) linkedChar.deathStamps = [];
      }
    };
    sheet._renderStamps = renderSheetStamps;

    sheet._getWindowMeta = function() {
      const isLifted = sheet.classList.contains('is-lifted');
      const liftPos = sheet._preLiftPos || preLiftPos;
      const curLeft = isLifted ? liftPos.left : ( parseInt(sheet.style.left, 10) || sheet.offsetLeft || 0 );
      const curTop = isLifted ? liftPos.top : ( parseInt(sheet.style.top, 10) || sheet.offsetTop || 0 );
      const dims = getSheetBaseDimensions(sheet, null);
      const worldMain = viewToWorldRect(curLeft, curTop, dims.w, dims.h, currentViewRotation);
      const worldPreMin = viewToWorldRect(preMinPos.left, preMinPos.top, dims.w, dims.h, currentViewRotation);
      const isOnTable = sheet.dataset.onTable === 'false' ? false : (!sheet.dataset.folderId || sheet.dataset.onTable === 'true');
      return {
        left: worldMain.left,
        top: worldMain.top,
        zIndex: parseInt(sheet.style.zIndex, 10) || 10,
        isPinned: isPinned,
        isShaded: sheet.classList.contains('is-shaded'),
        isMinimized: sheet.classList.contains('is-minimized'),
        preMinLeft: worldPreMin.left,
        preMinTop: worldPreMin.top,
        ownerId: sheet.dataset.ownerId || localOwnerId,
        assignedTo: sheet.dataset.assignedTo || null,
        assignedName: sheet.dataset.assignedName || '',
        sharedWithAll: sheet.dataset.sharedWithAll === 'true',
        folderId: sheet.dataset.folderId || null,
        onTable: isOnTable,
        shownToAll: sheet.dataset.shownToAll === 'true',
        hiddenFromPlayers: sheet.dataset.hiddenFromPlayers === 'true',
        anchorSheetKey: sheet.dataset.anchorSheetKey || null,
        anchorU: sheet.dataset.anchorU !== undefined ? parseFloat(sheet.dataset.anchorU) : null,
        anchorV: sheet.dataset.anchorV !== undefined ? parseFloat(sheet.dataset.anchorV) : null,
        stamps: sheet._getStamps()
      };
    };

    sheet._applyWindowMeta = function(meta) {
      if (!meta) return;
      const dims = getSheetBaseDimensions(sheet, meta);
      const isCurrentlyLifted = sheet.classList.contains('is-lifted');
      if (typeof meta.left === 'number' && typeof meta.top === 'number') {
        const viewMain = worldToViewRect(meta.left, meta.top, dims.w, dims.h, currentViewRotation);
        if (!isCurrentlyLifted) {
          sheet.style.left = `${viewMain.left}px`;
          sheet.style.top = `${viewMain.top}px`;
        }
        preLiftPos.left = viewMain.left;
        preLiftPos.top = viewMain.top;
        if (sheet._preLiftPos) {
          sheet._preLiftPos.left = viewMain.left;
          sheet._preLiftPos.top = viewMain.top;
        }
      } else {
        if (typeof meta.left === 'number') {
          if (!isCurrentlyLifted) sheet.style.left = `${meta.left}px`;
          preLiftPos.left = meta.left;
          if (sheet._preLiftPos) sheet._preLiftPos.left = meta.left;
        }
        if (typeof meta.top === 'number') {
          if (!isCurrentlyLifted) sheet.style.top = `${meta.top}px`;
          preLiftPos.top = meta.top;
          if (sheet._preLiftPos) sheet._preLiftPos.top = meta.top;
        }
      }
      if (typeof meta.preMinLeft === 'number' && typeof meta.preMinTop === 'number') {
        const viewPreMin = worldToViewRect(meta.preMinLeft, meta.preMinTop, dims.w, dims.h, currentViewRotation);
        preMinPos.left = viewPreMin.left;
        preMinPos.top = viewPreMin.top;
      } else {
        if (typeof meta.preMinLeft === 'number') preMinPos.left = meta.preMinLeft;
        if (typeof meta.preMinTop === 'number') preMinPos.top = meta.preMinTop;
      }
      if (typeof meta.zIndex === 'number') {
        sheet.style.zIndex = meta.zIndex;
        if (meta.zIndex > topZIndex) topZIndex = meta.zIndex;
      }
      isPinned = !!meta.isPinned;
      sheet.classList.toggle('is-pinned', isPinned);
      if (btnPin) {
        btnPin.classList.toggle('is-active', isPinned);
        btnPin.title = isPinned ? 'Unpin location' : 'Pin location';
      }
      const shaded = !!meta.isShaded;
      sheet.classList.toggle('is-shaded', shaded);
      if (btnShade) {
        btnShade.innerText = shaded ? '▼' : '▲';
        btnShade.title = shaded ? 'Unshade' : 'Shade';
      }
      const minimized = !!meta.isMinimized;
      sheet.classList.toggle('is-minimized', minimized);
      if (btnMin) {
        btnMin.title = minimized ? 'Restore' : 'Minimize';
      }
      sheet.dataset.ownerId = meta.ownerId || localOwnerId;
      if (meta.assignedTo !== undefined) {
        sheet.dataset.assignedTo = meta.assignedTo || '';
      }
      if (meta.assignedName !== undefined) {
        sheet.dataset.assignedName = meta.assignedName || '';
      }
      sheet.dataset.sharedWithAll = meta.sharedWithAll ? 'true' : 'false';
      if (meta.folderId) {
        sheet.dataset.folderId = meta.folderId;
      } else {
        delete sheet.dataset.folderId;
      }
      if (typeof meta.onTable === 'boolean') {
        sheet.dataset.onTable = meta.onTable ? 'true' : 'false';
      } else if (!meta.folderId) {
        sheet.dataset.onTable = 'true';
      }
      sheet.dataset.shownToAll = meta.shownToAll ? 'true' : 'false';
      sheet.dataset.hiddenFromPlayers = meta.hiddenFromPlayers ? 'true' : 'false';
      if (meta.anchorSheetKey) {
        sheet.dataset.anchorSheetKey = meta.anchorSheetKey;
        if (Number.isFinite(Number(meta.anchorU))) sheet.dataset.anchorU = String(Math.round(Number(meta.anchorU)));
        if (Number.isFinite(Number(meta.anchorV))) sheet.dataset.anchorV = String(Math.round(Number(meta.anchorV)));
      } else if (meta.anchorSheetKey === null) {
        delete sheet.dataset.anchorSheetKey;
        delete sheet.dataset.anchorU;
        delete sheet.dataset.anchorV;
      }
      if (Array.isArray(meta.stamps)) {
        sheet._applyStamps(meta.stamps);
      } else if (Array.isArray(meta.deathStamps)) {
        sheet._applyStamps(meta.deathStamps);
      }
      if (typeof syncSheetAssignControl === 'function') syncSheetAssignControl(sheet);
      syncSheetVisibility(sheet);
      updateBroadcastButton(sheet);
    };

    // Prevent pointerdown propagation on buttons so clicking them never cancels
    [btnClose, btnPin, btnShade, btnMin, btnMax, btnBroadcast, btnJudgeOnly].forEach(btn => {
      if (btn) {
        btn.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
        });
      }
    });

    // Pin Location Toggle
    if (btnPin) {
      btnPin.addEventListener('click', (e) => {
        e.stopPropagation();
        isPinned = !isPinned;
        sheet.classList.toggle('is-pinned', isPinned);
        btnPin.classList.toggle('is-active', isPinned);
        btnPin.title = isPinned ? 'Unpin location' : 'Pin location';

        const feed = document.getElementById('feed');
        if (feed) {
          const entry = document.createElement('div');
          entry.className = 'feed-entry';
          entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">${isPinned ? 'Window pinned: location frozen.' : 'Window unpinned: location movable.'}</span>`;
          feed.appendChild(entry);
        }
        scheduleAutoSave();
      });
    }

    function unmaximizeIfNeeded() {
      if (sheet.classList.contains('is-lifted')) {
        window.restoreItemToTable(sheet, sheet._preLiftPos || preLiftPos);
        if (btnMax) {
          btnMax.title = 'Maximize';
          btnMax.innerText = '□';
        }
      }
    }

    // Selection Handling: Promotes to top of stack via atomic 5-slot z-index band (no mid-drag DOM re-parenting)
    sheet.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button') || e.target.closest('input') || e.target.closest('textarea') || e.target.closest('.map-toolbar')) {
        return;
      }
      if (sheet.classList.contains('paper-format-sticky') && sheet.dataset.anchorSheetKey) {
        const hostSheet = findSheetByLookupKey(sheet.dataset.anchorSheetKey);
        if (hostSheet) {
          hostSheet.style.zIndex = allocateSheetZIndex();
          syncSheetZGroup(hostSheet);
        }
      } else {
        sheet.style.zIndex = allocateSheetZIndex();
        syncSheetZGroup(sheet);
      }

      document.querySelectorAll('.letter-paper-sheet').forEach(el => el.classList.remove('is-selected'));
      sheet.classList.add('is-selected');
      if (window.refreshMinimap) window.refreshMinimap();
      scheduleAutoSave();
    });

    const bodyEl = sheet.querySelector('.paper-body');
    if (bodyEl) {
      bodyEl.inert = !sheet.classList.contains('is-lifted');
    }

    // Expand on click when minimized, or maximize ANY sheet when clicking its body on the table
    sheet.addEventListener('click', (e) => {
      if (e.altKey || performance.now() < (window._suppressTableClickUntil || 0)) {
        return;
      }
      if (sheet.classList.contains('is-minimized')) {
        sheet.classList.remove('is-minimized');
        sheet.style.left = `${preMinPos.left}px`;
        sheet.style.top = `${preMinPos.top}px`;
        btnMin.title = 'Minimize';
        if (isBoardAnchorSheet(sheet) && window.syncAnchoredEntitiesForInitiativeSheet) {
          window.syncAnchoredEntitiesForInitiativeSheet(sheet);
        }
        if (window.refreshMinimap) window.refreshMinimap();
        scheduleAutoSave();
        e.stopPropagation();
        return;
      }
      if (sheet.classList.contains('is-lifted') || sheet.classList.contains('is-shaded') || sheet.dataset.noMaximize === 'true') {
        return;
      }
      if (activeTitleDrag && activeTitleDrag.sheet === sheet) return;
      if (e.target.closest('.paper-title-bar') || e.target.closest('button')) return;
      e.stopPropagation();
      preLiftPos = {
        left: Number.isFinite(parseFloat(sheet.style.left)) ? parseFloat(sheet.style.left) : sheet.offsetLeft,
        top: Number.isFinite(parseFloat(sheet.style.top)) ? parseFloat(sheet.style.top) : sheet.offsetTop
      };
      window.liftItemToInspection(sheet);
    });

    // Title Bar Dragging (delegated to window; 3D-accurate, zero stuck state)
    titleBar.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.altKey) return;
      if (e.target.closest('button, input')) return;
      if (isPinned) return;
      if (sheet.classList.contains('is-minimized')) return;
      if (sheet.classList.contains('is-lifted')) return;

      e.preventDefault();
      const pt = clientToTableSheetPoint(e.clientX, e.clientY);
      const curLeft = Number.isFinite(parseFloat(sheet.style.left)) ? parseFloat(sheet.style.left) : sheet.offsetLeft;
      const curTop = Number.isFinite(parseFloat(sheet.style.top)) ? parseFloat(sheet.style.top) : sheet.offsetTop;

      window._isDraggingSheet = true;
      activeTitleDrag = {
        sheet,
        titleBar,
        pointerId: e.pointerId,
        hasDragged: false,
        startClientX: e.clientX,
        startClientY: e.clientY,
        grabWorldOffsetX: pt.x - curLeft,
        grabWorldOffsetY: pt.y - curTop
      };
    });

    // Shade / Unshade Toggle
    btnShade.addEventListener('click', (e) => {
      e.stopPropagation();
      unmaximizeIfNeeded();

      const shaded = sheet.classList.toggle('is-shaded');
      btnShade.innerText = shaded ? '▼' : '▲';
      btnShade.title = shaded ? 'Unshade' : 'Shade';
      if (isBoardAnchorSheet(sheet) && window.syncAnchoredEntitiesForInitiativeSheet) {
        window.syncAnchoredEntitiesForInitiativeSheet(sheet);
      }
      if (window.refreshMinimap) window.refreshMinimap();
      scheduleAutoSave();
    });

    // Minimize Toggle (docks to lower-left table with offset)
    btnMin.addEventListener('click', (e) => {
      e.stopPropagation();
      unmaximizeIfNeeded();

      if (!sheet.classList.contains('is-minimized')) {
        preMinPos = { left: sheet.offsetLeft, top: sheet.offsetTop };
        sheet.classList.add('is-minimized');
        
        const minIndex = document.querySelectorAll('.letter-paper-sheet.is-minimized').length - 1;
        sheet.style.left = `${30 + minIndex * 210}px`;
        sheet.style.top = `${WORLD_SIZE - 60}px`;
        btnMin.title = 'Restore';
      } else {
        sheet.classList.remove('is-minimized');
        sheet.style.left = `${preMinPos.left}px`;
        sheet.style.top = `${preMinPos.top}px`;
        btnMin.title = 'Minimize';
      }
      if (isBoardAnchorSheet(sheet) && window.syncAnchoredEntitiesForInitiativeSheet) {
        window.syncAnchoredEntitiesForInitiativeSheet(sheet);
      }
      if (window.refreshMinimap) window.refreshMinimap();
      scheduleAutoSave();
    });

    // Maximize / Lift Toggle
    btnMax.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!sheet.classList.contains('is-lifted')) {
        preLiftPos = { left: sheet.offsetLeft, top: sheet.offsetTop };
        btnMax.title = 'Restore to Table';
        btnMax.innerText = '❐';
        window.liftItemToInspection(sheet);
      } else {
        btnMax.title = 'Maximize';
        btnMax.innerText = '□';
        window.restoreItemToTable(sheet, preLiftPos);
      }
    });

    // Close Button
    btnClose.addEventListener('click', (e) => {
      e.stopPropagation();
      if (sheet.id === 'person-sheet' || sheet.classList.contains('gm-player-sheet')) {
        unmaximizeIfNeeded();
        sheet.style.display = 'none';
        if (window.refreshMinimap) window.refreshMinimap();
        scheduleAutoSave();
        return;
      }

      if (activeCloseMenuCleanup) activeCloseMenuCleanup();
      document.querySelectorAll('.sheet-close-menu').forEach(m => m.remove());
      const rect = btnClose.getBoundingClientRect();
      const menu = document.createElement('div');
      menu.className = 'sheet-close-menu';
      menu.style.cssText = `position:fixed;left:${rect.left}px;top:${rect.bottom + 4}px;z-index:9999;background:var(--cream-paper);border:2px solid var(--mimeo-violet);box-shadow:4px 4px 0 var(--mimeo-violet);font-family:var(--font-mono);font-size:0.75rem;min-width:130px;color:var(--mimeo-violet);`;

      let closeMenu;
      const makeItem = (label, onClick) => {
        const item = document.createElement('div');
        item.textContent = label;
        item.style.cssText = 'padding:5px 10px;cursor:pointer;position:relative;white-space:nowrap;';
        item.addEventListener('mouseenter', () => { item.style.background = '#ede3cc'; });
        item.addEventListener('mouseleave', () => { item.style.background = ''; });
        item.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (closeMenu) closeMenu();
          onClick();
        });
        return item;
      };

      // 1. Put away (remove from table, keep in folder or All)
      menu.appendChild(makeItem('Put away', () => {
        unmaximizeIfNeeded();
        sheet.dataset.onTable = 'false';
        if (!sheet.dataset.folderId) sheet.dataset.folderId = 'folder-all';
        sheet.dataset.sharedWithAll = 'false';
        sheet.dataset.shownToAll = 'false';
        updateBroadcastButton(sheet);
        syncSheetVisibility(sheet);
        renderFolderTabs();
        if (window.refreshMinimap) window.refreshMinimap();
        scheduleAutoSave();
      }));

      // 2. Folder (submenu of custom folders + player folders for GM + Create Folder)
      const folderItem = document.createElement('div');
      folderItem.textContent = 'Folder ▸';
      folderItem.style.cssText = 'padding:5px 10px;cursor:pointer;position:relative;white-space:nowrap;';
      let isCreatingFolderInline = false;
      const sub = document.createElement('div');
      sub.style.cssText = 'display:none;position:absolute;left:100%;top:-2px;background:var(--cream-paper);border:2px solid var(--mimeo-violet);box-shadow:4px 4px 0 var(--mimeo-violet);min-width:146px;';
      getActiveFolders().filter(f => !f.smartKind && !f.isBin).forEach(f => {
        sub.appendChild(makeItem(f.isPlayerFolder ? `Give: ${f.name}` : f.name, () => {
          unmaximizeIfNeeded();
          moveSheetToFolder(sheet, f.id);
          if (!f.isPlayerFolder) showWorkspaceToast(`Filed in "${f.name}"`);
        }));
      });
      const createFolderRow = document.createElement('div');
      createFolderRow.dataset.closeAction = 'create-folder';
      createFolderRow.textContent = '+ Create Folder...';
      createFolderRow.style.cssText = 'padding:5px 10px;cursor:pointer;position:relative;white-space:nowrap;border-top:1px dashed var(--mimeo-violet);font-weight:700;';
      createFolderRow.addEventListener('mouseenter', () => { createFolderRow.style.background = '#ede3cc'; });
      createFolderRow.addEventListener('mouseleave', () => { createFolderRow.style.background = ''; });
      createFolderRow.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (isCreatingFolderInline) return;
        isCreatingFolderInline = true;
        sub.style.display = 'block';
        const defaultName = `Folder ${getCustomFoldersForCurrentRole().length + 1}`;
        createFolderRow.style.background = '';
        createFolderRow.style.padding = '6px 8px';
        createFolderRow.textContent = '';
        const form = document.createElement('div');
        form.style.cssText = 'display:flex;gap:4px;align-items:center;';
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.value = defaultName;
        inp.maxLength = 24;
        inp.setAttribute('aria-label', 'New folder name');
        inp.style.cssText = 'width:110px;padding:2px 5px;font-family:var(--font-mono);font-size:0.72rem;border:1px solid var(--mimeo-violet);background:#fff;color:var(--mimeo-violet);';
        const okBtn = document.createElement('button');
        okBtn.type = 'button';
        okBtn.textContent = 'Add';
        okBtn.dataset.closeAction = 'create-folder-confirm';
        okBtn.style.cssText = 'padding:2px 6px;font-family:var(--font-mono);font-size:0.7rem;font-weight:700;border:1px solid var(--mimeo-violet);background:var(--mimeo-violet);color:var(--cream-paper);cursor:pointer;';
        const commitCreateFolder = () => {
          const folderName = (inp.value || '').trim() || defaultName;
          const newFolder = createCustomFolderForCurrentRole(folderName);
          if (closeMenu) closeMenu();
          unmaximizeIfNeeded();
          moveSheetToFolder(sheet, newFolder.id);
          showWorkspaceToast(`Filed in "${newFolder.name}"`);
        };
        okBtn.addEventListener('click', (cev) => {
          cev.stopPropagation();
          commitCreateFolder();
        });
        inp.addEventListener('click', (iev) => iev.stopPropagation());
        inp.addEventListener('keydown', (kev) => {
          kev.stopPropagation();
          if (kev.key === 'Enter') {
            kev.preventDefault();
            commitCreateFolder();
          } else if (kev.key === 'Escape') {
            kev.preventDefault();
            if (closeMenu) closeMenu();
          }
        });
        form.appendChild(inp);
        form.appendChild(okBtn);
        createFolderRow.appendChild(form);
        inp.focus();
        inp.select();
      });
      sub.appendChild(createFolderRow);
      folderItem.appendChild(sub);
      folderItem.addEventListener('mouseenter', () => { folderItem.style.background = '#ede3cc'; sub.style.display = 'block'; });
      folderItem.addEventListener('mouseleave', () => {
        if (isCreatingFolderInline) return;
        folderItem.style.background = '';
        sub.style.display = 'none';
      });
      folderItem.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (isCreatingFolderInline) return;
        sub.style.display = sub.style.display === 'block' ? 'none' : 'block';
      });
      menu.appendChild(folderItem);

      // 3. Clear Stamps (if sheet has stamps)
      if (sheet._getStamps && sheet._getStamps().length > 0) {
        menu.appendChild(makeItem('Clear Stamps', () => {
          sheet._clearStamps();
          if (sheet.dataset.charId) {
            const linkedChar = characters.find(c => c.id === sheet.dataset.charId);
            if (linkedChar) renderCharacterSheet(linkedChar);
          }
          scheduleAutoSave();
        }));
      }

      // 4. Bin (always closes item and places it in the Bin folder)
      const binItem = makeItem('Bin', () => {
        if (sheet.dataset.lockedToFolder === 'true') {
          alert('Unlock this item from its folder before moving it to the Bin.');
          return;
        }
        unmaximizeIfNeeded();
        moveSheetToFolder(sheet, 'folder-bin');
        showWorkspaceToast('Moved to Bin');
      });
      binItem.dataset.closeAction = 'bin';
      menu.appendChild(binItem);

      document.body.appendChild(menu);
      const dismiss = (ev) => {
        if (!menu.contains(ev.target)) {
          closeMenu();
        }
      };
      closeMenu = () => {
        menu.remove();
        document.removeEventListener('pointerdown', dismiss);
        if (activeCloseMenuCleanup === closeMenu) activeCloseMenuCleanup = null;
      };
      activeCloseMenuCleanup = closeMenu;
      setTimeout(() => {
        if (menu.isConnected) document.addEventListener('pointerdown', dismiss);
      }, 0);
    });
  }

  // 20 Weird Old-Timey Names (Cross-Cultural)
  const OLD_TIMEY_NAMES = [
    'Habakkuk', 'Hildegund', 'Bartleby', 'Zebulon', 'Euphrasia',
    'Nicodemus', 'Melchior', 'Ozymandias', 'Vseslav', 'Belshazzar',
    'Thorfinn', 'Aloysius', 'Zephaniah', 'Morwenna', 'Polycarp',
    'Casimir', 'Wulfhere', 'Barnaby', 'Krikor', 'Radegund'
  ];

  function getRandomOldTimeyName() {
    return OLD_TIMEY_NAMES[Math.floor(Math.random() * OLD_TIMEY_NAMES.length)];
  }

  // Shared System Template: all character sheets update structure on save
  const SYSTEM_TEMPLATES = {
    dcc: {
      sections: [
        { id: 'sec-identity', title: 'Identity', fields: [{ id: 'fld-name', title: 'Name', isTitleVisible: true }, { id: 'fld-occupation', title: 'Occupation', isTitleVisible: true }, { id: 'fld-alignment', title: 'Alignment', isTitleVisible: true }, { id: 'fld-level', title: 'Level', isTitleVisible: true }] },
        { id: 'sec-abilities', title: 'Ability Scores', fields: [{ id: 'fld-str', title: 'Strength', isTitleVisible: true }, { id: 'fld-agl', title: 'Agility', isTitleVisible: true }, { id: 'fld-sta', title: 'Stamina', isTitleVisible: true }, { id: 'fld-per', title: 'Personality', isTitleVisible: true }, { id: 'fld-int', title: 'Intelligence', isTitleVisible: true }, { id: 'fld-lck', title: 'Luck', isTitleVisible: true }] },
        { id: 'sec-combat', title: 'Combat & Saves', fields: [{ id: 'fld-hp', title: 'HP', isTitleVisible: true }, { id: 'fld-ac', title: 'AC', isTitleVisible: true }, { id: 'fld-init', title: 'Initiative', isTitleVisible: true }, { id: 'fld-speed', title: 'Speed', isTitleVisible: true }, { id: 'fld-ref', title: 'Reflex', isTitleVisible: true }, { id: 'fld-fort', title: 'Fortitude', isTitleVisible: true }, { id: 'fld-will', title: 'Willpower', isTitleVisible: true }] },
        { id: 'sec-gear', title: 'Equipment & Notes', fields: [{ id: 'fld-weapon', title: 'Weapon', isTitleVisible: true }, { id: 'fld-gear', title: 'Starting Gear', isTitleVisible: true }, { id: 'fld-trade', title: 'Trade Goods', isTitleVisible: true }, { id: 'fld-notes', title: 'Notes', isTitleVisible: true }] }
      ]
    },
    dnd5e: {
      sections: [
        { id: 'sec-identity', title: 'Identity', fields: [{ id: 'fld-name', title: 'Name', isTitleVisible: true }, { id: 'fld-class', title: 'Class & Level', isTitleVisible: true }, { id: 'fld-species', title: 'Species', isTitleVisible: true }, { id: 'fld-bg', title: 'Background', isTitleVisible: true }] },
        { id: 'sec-abilities', title: 'Ability Scores', fields: [{ id: 'fld-str', title: 'STR', isTitleVisible: true }, { id: 'fld-dex', title: 'DEX', isTitleVisible: true }, { id: 'fld-con', title: 'CON', isTitleVisible: true }, { id: 'fld-int', title: 'INT', isTitleVisible: true }, { id: 'fld-wis', title: 'WIS', isTitleVisible: true }, { id: 'fld-cha', title: 'CHA', isTitleVisible: true }] },
        { id: 'sec-combat', title: 'Combat', fields: [{ id: 'fld-hp', title: 'HP', isTitleVisible: true }, { id: 'fld-ac', title: 'AC', isTitleVisible: true }, { id: 'fld-init', title: 'Initiative', isTitleVisible: true }, { id: 'fld-speed', title: 'Speed', isTitleVisible: true }, { id: 'fld-prof', title: 'Proficiency', isTitleVisible: true }] },
        { id: 'sec-gear', title: 'Attacks & Gear', fields: [{ id: 'fld-weapon', title: 'Weapons', isTitleVisible: true }, { id: 'fld-gear', title: 'Equipment', isTitleVisible: true }, { id: 'fld-notes', title: 'Features & Notes', isTitleVisible: true }] }
      ]
    },
    bx: {
      sections: [
        { id: 'sec-identity', title: 'Identity', fields: [{ id: 'fld-name', title: 'Name', isTitleVisible: true }, { id: 'fld-class', title: 'Class', isTitleVisible: true }, { id: 'fld-level', title: 'Level', isTitleVisible: true }, { id: 'fld-alignment', title: 'Alignment', isTitleVisible: true }] },
        { id: 'sec-abilities', title: 'Ability Scores', fields: [{ id: 'fld-str', title: 'STR', isTitleVisible: true }, { id: 'fld-int', title: 'INT', isTitleVisible: true }, { id: 'fld-wis', title: 'WIS', isTitleVisible: true }, { id: 'fld-dex', title: 'DEX', isTitleVisible: true }, { id: 'fld-con', title: 'CON', isTitleVisible: true }, { id: 'fld-cha', title: 'CHA', isTitleVisible: true }] },
        { id: 'sec-combat', title: 'Combat & Saves', fields: [{ id: 'fld-hp', title: 'HP', isTitleVisible: true }, { id: 'fld-ac', title: 'AC', isTitleVisible: true }, { id: 'fld-thac0', title: 'THAC0', isTitleVisible: true }, { id: 'fld-saves', title: 'Saves (D/W/P/B/S)', isTitleVisible: true }] },
        { id: 'sec-gear', title: 'Equipment', fields: [{ id: 'fld-weapon', title: 'Weapons', isTitleVisible: true }, { id: 'fld-gear', title: 'Gear & Coins', isTitleVisible: true }] }
      ]
    },
    daggerheart: {
      sections: [
        { id: 'sec-identity', title: 'Identity', fields: [{ id: 'fld-name', title: 'Name', isTitleVisible: true }, { id: 'fld-class', title: 'Class & Subclass', isTitleVisible: true }, { id: 'fld-ancestry', title: 'Ancestry & Community', isTitleVisible: true }, { id: 'fld-level', title: 'Level', isTitleVisible: true }] },
        { id: 'sec-traits', title: 'Traits', fields: [{ id: 'fld-agility', title: 'Agility', isTitleVisible: true }, { id: 'fld-strength', title: 'Strength', isTitleVisible: true }, { id: 'fld-finesse', title: 'Finesse', isTitleVisible: true }, { id: 'fld-instinct', title: 'Instinct', isTitleVisible: true }, { id: 'fld-presence', title: 'Presence', isTitleVisible: true }, { id: 'fld-knowledge', title: 'Knowledge', isTitleVisible: true }] },
        { id: 'sec-combat', title: 'Combat & Hope', fields: [{ id: 'fld-hp', title: 'HP', isTitleVisible: true }, { id: 'fld-stress', title: 'Stress', isTitleVisible: true }, { id: 'fld-evasion', title: 'Evasion', isTitleVisible: true }, { id: 'fld-armor', title: 'Armor', isTitleVisible: true }, { id: 'fld-hope', title: 'Hope', isTitleVisible: true }] },
        { id: 'sec-gear', title: 'Loadout', fields: [{ id: 'fld-weapon', title: 'Weapons', isTitleVisible: true }, { id: 'fld-cards', title: 'Domain Cards', isTitleVisible: true }] }
      ]
    },
    pathfinder: {
      sections: [
        { id: 'sec-identity', title: 'Identity', fields: [{ id: 'fld-name', title: 'Name', isTitleVisible: true }, { id: 'fld-class', title: 'Class & Level', isTitleVisible: true }, { id: 'fld-ancestry', title: 'Ancestry', isTitleVisible: true }, { id: 'fld-bg', title: 'Background', isTitleVisible: true }] },
        { id: 'sec-abilities', title: 'Ability Modifiers', fields: [{ id: 'fld-str', title: 'STR', isTitleVisible: true }, { id: 'fld-dex', title: 'DEX', isTitleVisible: true }, { id: 'fld-con', title: 'CON', isTitleVisible: true }, { id: 'fld-int', title: 'INT', isTitleVisible: true }, { id: 'fld-wis', title: 'WIS', isTitleVisible: true }, { id: 'fld-cha', title: 'CHA', isTitleVisible: true }] },
        { id: 'sec-combat', title: 'Combat & Saves', fields: [{ id: 'fld-hp', title: 'HP', isTitleVisible: true }, { id: 'fld-ac', title: 'AC', isTitleVisible: true }, { id: 'fld-fort', title: 'Fortitude', isTitleVisible: true }, { id: 'fld-ref', title: 'Reflex', isTitleVisible: true }, { id: 'fld-will', title: 'Will', isTitleVisible: true }] },
        { id: 'sec-gear', title: 'Strikes & Gear', fields: [{ id: 'fld-weapon', title: 'Strikes', isTitleVisible: true }, { id: 'fld-gear', title: 'Equipment', isTitleVisible: true }] }
      ]
    },
    shadowdark: {
      sections: [
        { id: 'sec-identity', title: 'Identity', fields: [{ id: 'fld-name', title: 'Name', isTitleVisible: true }, { id: 'fld-ancestry', title: 'Ancestry', isTitleVisible: true }, { id: 'fld-class', title: 'Class', isTitleVisible: true }, { id: 'fld-level', title: 'Level', isTitleVisible: true }] },
        { id: 'sec-abilities', title: 'Stats', fields: [{ id: 'fld-str', title: 'STR', isTitleVisible: true }, { id: 'fld-dex', title: 'DEX', isTitleVisible: true }, { id: 'fld-con', title: 'CON', isTitleVisible: true }, { id: 'fld-int', title: 'INT', isTitleVisible: true }, { id: 'fld-wis', title: 'WIS', isTitleVisible: true }, { id: 'fld-cha', title: 'CHA', isTitleVisible: true }] },
        { id: 'sec-combat', title: 'Combat', fields: [{ id: 'fld-hp', title: 'HP', isTitleVisible: true }, { id: 'fld-ac', title: 'AC', isTitleVisible: true }, { id: 'fld-atk', title: 'Attacks', isTitleVisible: true }] },
        { id: 'sec-gear', title: 'Gear & Torches', fields: [{ id: 'fld-gear', title: 'Gear Slots', isTitleVisible: true }, { id: 'fld-talents', title: 'Talents', isTitleVisible: true }] }
      ]
    },
    mothership: {
      sections: [
        { id: 'sec-identity', title: 'Identity', fields: [{ id: 'fld-name', title: 'Name', isTitleVisible: true }, { id: 'fld-class', title: 'Class', isTitleVisible: true }, { id: 'fld-pronouns', title: 'Pronouns', isTitleVisible: true }] },
        { id: 'sec-stats', title: 'Stats', fields: [{ id: 'fld-str', title: 'Strength', isTitleVisible: true }, { id: 'fld-spd', title: 'Speed', isTitleVisible: true }, { id: 'fld-int', title: 'Intellect', isTitleVisible: true }, { id: 'fld-cbt', title: 'Combat', isTitleVisible: true }] },
        { id: 'sec-saves', title: 'Saves & Stress', fields: [{ id: 'fld-san', title: 'Sanity', isTitleVisible: true }, { id: 'fld-fear', title: 'Fear', isTitleVisible: true }, { id: 'fld-body', title: 'Body', isTitleVisible: true }, { id: 'fld-hp', title: 'Health / Wounds', isTitleVisible: true }, { id: 'fld-stress', title: 'Stress / Panic', isTitleVisible: true }] },
        { id: 'sec-gear', title: 'Loadout', fields: [{ id: 'fld-weapon', title: 'Weapons', isTitleVisible: true }, { id: 'fld-gear', title: 'Equipment & Patches', isTitleVisible: true }] }
      ]
    },
    morkborg: {
      sections: [
        { id: 'sec-identity', title: 'Identity', fields: [{ id: 'fld-name', title: 'Name', isTitleVisible: true }, { id: 'fld-class', title: 'Class', isTitleVisible: true }, { id: 'fld-omen', title: 'Omens', isTitleVisible: true }] },
        { id: 'sec-abilities', title: 'Abilities', fields: [{ id: 'fld-agl', title: 'Agility', isTitleVisible: true }, { id: 'fld-pre', title: 'Presence', isTitleVisible: true }, { id: 'fld-str', title: 'Strength', isTitleVisible: true }, { id: 'fld-tgh', title: 'Toughness', isTitleVisible: true }] },
        { id: 'sec-combat', title: 'Combat', fields: [{ id: 'fld-hp', title: 'HP', isTitleVisible: true }, { id: 'fld-armor', title: 'Armor', isTitleVisible: true }, { id: 'fld-weapon', title: 'Weapons', isTitleVisible: true }] },
        { id: 'sec-gear', title: 'Equipment', fields: [{ id: 'fld-gear', title: 'Gear & Silver', isTitleVisible: true }, { id: 'fld-powers', title: 'Powers / Scrolls', isTitleVisible: true }] }
      ]
    },
    mcc: {
      sections: [
        { id: 'sec-identity', title: 'Identity', fields: [{ id: 'fld-name', title: 'Name', isTitleVisible: true }, { id: 'fld-genotype', title: 'Genotype', isTitleVisible: true }, { id: 'fld-level', title: 'Level', isTitleVisible: true }] },
        { id: 'sec-abilities', title: 'Ability Scores', fields: [{ id: 'fld-str', title: 'Strength', isTitleVisible: true }, { id: 'fld-agl', title: 'Agility', isTitleVisible: true }, { id: 'fld-sta', title: 'Stamina', isTitleVisible: true }, { id: 'fld-per', title: 'Personality', isTitleVisible: true }, { id: 'fld-int', title: 'Intelligence', isTitleVisible: true }, { id: 'fld-lck', title: 'Luck', isTitleVisible: true }] },
        { id: 'sec-combat', title: 'Combat & Saves', fields: [{ id: 'fld-hp', title: 'HP', isTitleVisible: true }, { id: 'fld-ac', title: 'AC', isTitleVisible: true }, { id: 'fld-ref', title: 'Reflex', isTitleVisible: true }, { id: 'fld-fort', title: 'Fortitude', isTitleVisible: true }, { id: 'fld-will', title: 'Willpower', isTitleVisible: true }] },
        { id: 'sec-gear', title: 'Mutations & Artifacts', fields: [{ id: 'fld-mutations', title: 'Mutations', isTitleVisible: true }, { id: 'fld-artifacts', title: 'Artifacts & Gear', isTitleVisible: true }] }
      ]
    },
    xcc: {
      sections: [
        { id: 'sec-identity', title: 'Identity', fields: [{ id: 'fld-name', title: 'Name', isTitleVisible: true }, { id: 'fld-class', title: 'Class', isTitleVisible: true }, { id: 'fld-fame', title: 'Fame / Mojo', isTitleVisible: true }, { id: 'fld-level', title: 'Level', isTitleVisible: true }] },
        { id: 'sec-abilities', title: 'Ability Scores', fields: [{ id: 'fld-str', title: 'Strength', isTitleVisible: true }, { id: 'fld-agl', title: 'Agility', isTitleVisible: true }, { id: 'fld-sta', title: 'Stamina', isTitleVisible: true }, { id: 'fld-per', title: 'Personality', isTitleVisible: true }, { id: 'fld-int', title: 'Intelligence', isTitleVisible: true }, { id: 'fld-lck', title: 'Luck', isTitleVisible: true }] },
        { id: 'sec-combat', title: 'Combat & Saves', fields: [{ id: 'fld-hp', title: 'HP', isTitleVisible: true }, { id: 'fld-ac', title: 'AC', isTitleVisible: true }, { id: 'fld-ref', title: 'Reflex', isTitleVisible: true }, { id: 'fld-fort', title: 'Fortitude', isTitleVisible: true }, { id: 'fld-will', title: 'Willpower', isTitleVisible: true }] },
        { id: 'sec-gear', title: 'Gear & Sponsors', fields: [{ id: 'fld-weapon', title: 'Weapons', isTitleVisible: true }, { id: 'fld-gear', title: 'Gear & Sponsors', isTitleVisible: true }] }
      ]
    },
    weirdfrontiers: {
      sections: [
        { id: 'sec-identity', title: 'Identity', fields: [{ id: 'fld-name', title: 'Name', isTitleVisible: true }, { id: 'fld-class', title: 'Class', isTitleVisible: true }, { id: 'fld-level', title: 'Level', isTitleVisible: true }] },
        { id: 'sec-abilities', title: 'Ability Scores', fields: [{ id: 'fld-str', title: 'Strength', isTitleVisible: true }, { id: 'fld-agl', title: 'Agility', isTitleVisible: true }, { id: 'fld-sta', title: 'Stamina', isTitleVisible: true }, { id: 'fld-per', title: 'Personality', isTitleVisible: true }, { id: 'fld-int', title: 'Intelligence', isTitleVisible: true }, { id: 'fld-lck', title: 'Luck', isTitleVisible: true }] },
        { id: 'sec-combat', title: 'Combat & Saves', fields: [{ id: 'fld-hp', title: 'HP', isTitleVisible: true }, { id: 'fld-ac', title: 'AC', isTitleVisible: true }, { id: 'fld-ref', title: 'Reflex', isTitleVisible: true }, { id: 'fld-fort', title: 'Fortitude', isTitleVisible: true }, { id: 'fld-will', title: 'Willpower', isTitleVisible: true }] },
        { id: 'sec-gear', title: 'Weird Gear', fields: [{ id: 'fld-weapon', title: 'Firearms & Weapons', isTitleVisible: true }, { id: 'fld-gear', title: 'Gear & Trail Notes', isTitleVisible: true }] }
      ]
    },
    'create-system': {
      sections: [
        { id: 'sec-identity', title: 'Identity', fields: [{ id: 'fld-name', title: 'Name', isTitleVisible: true }] }
      ]
    }
  };

  let systemTemplate = JSON.parse(JSON.stringify(SYSTEM_TEMPLATES.dcc));

  const ITEM_CATEGORIES = ['equipment', 'weapon', 'armor', 'ammo', 'potion', 'scroll', 'magic_item', 'treasure', 'misc', 'container'];
  const WALLET_COINS = ['cp', 'sp', 'ep', 'gp', 'pp'];
  let teamGoals = [];

  function renderGoalsChecklist(container, goalsArr, placeholderText, onMutate) {
    if (!container) return;
    container.innerHTML = '';

    const addRow = document.createElement('div');
    addRow.className = 'goal-add-row';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'goal-add-input';
    input.placeholder = placeholderText;
    input.addEventListener('pointerdown', (e) => e.stopPropagation());

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'inv-mini-btn';
    addBtn.innerText = '+ Add';

    const submitGoal = () => {
      const text = input.value.trim();
      if (!text) return;
      goalsArr.push({ id: 'goal-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5), text, done: false });
      input.value = '';
      onMutate();
    };
    addBtn.addEventListener('click', (e) => { e.stopPropagation(); submitGoal(); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submitGoal(); } });

    addRow.appendChild(input);
    addRow.appendChild(addBtn);
    container.appendChild(addRow);

    goalsArr.forEach((g, idx) => {
      const row = document.createElement('div');
      row.className = `goal-row ${g.done ? 'is-done' : ''}`;

      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.checked = !!g.done;
      chk.addEventListener('pointerdown', (e) => e.stopPropagation());
      chk.addEventListener('change', () => {
        g.done = chk.checked;
        onMutate();
      });

      const span = document.createElement('span');
      span.className = 'goal-text';
      span.style.flex = '1';
      span.innerText = g.text;

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'inv-mini-btn';
      delBtn.innerText = '✕';
      delBtn.title = 'Remove goal';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        goalsArr.splice(idx, 1);
        onMutate();
      });

      row.appendChild(chk);
      row.appendChild(span);
      row.appendChild(delBtn);
      container.appendChild(row);
    });
  }

  function wireSidebarDrawer(toggleId, bodyId, chevronId, displayMode = 'block') {
    const toggleEl = document.getElementById(toggleId);
    const bodyEl = document.getElementById(bodyId);
    const chevronEl = document.getElementById(chevronId);
    if (toggleEl && bodyEl) {
      toggleEl.addEventListener('click', () => {
        const isHidden = bodyEl.style.display === 'none';
        bodyEl.style.display = isHidden ? displayMode : 'none';
        if (chevronEl) chevronEl.innerText = isHidden ? '▾' : '▸';
      });
    }
    return bodyEl;
  }

  wireSidebarDrawer('settings-toggle', 'settings-body', 'settings-chevron', 'flex');

  const btnCollapseSidebar = document.getElementById('btn-collapse-sidebar');
  const btnExpandSidebar = document.getElementById('btn-expand-sidebar');
  const setSidebarCollapsed = (collapsed) => {
    document.body.classList.toggle('is-sidebar-collapsed', !!collapsed);
    if (window.refitActiveLiftedItem) window.refitActiveLiftedItem();
    window.dispatchEvent(new Event('resize'));
    if (window.refreshMinimap) window.refreshMinimap();
    if (window.redrawTableDice) window.redrawTableDice();
  };
  if (btnCollapseSidebar) {
    btnCollapseSidebar.addEventListener('click', (e) => {
      e.stopPropagation();
      setSidebarCollapsed(true);
    });
  }
  if (btnExpandSidebar) {
    btnExpandSidebar.addEventListener('click', (e) => {
      e.stopPropagation();
      setSidebarCollapsed(false);
    });
  }
  const teamGoalsBodyEl = wireSidebarDrawer('team-goals-toggle', 'team-goals-body', 'team-goals-chevron');
  const clocksBodyEl = wireSidebarDrawer('clocks-toggle', 'clocks-body', 'clocks-chevron');
  const teamGoalsContainerEl = document.getElementById('team-goals-container');
  const clocksContainerEl = document.getElementById('clocks-container');

  function renderTeamGoals() {
    renderGoalsChecklist(teamGoalsContainerEl, teamGoals, 'Add team goal...', () => {
      renderTeamGoals();
      scheduleAutoSave();
    });
  }
  renderTeamGoals();

  let clocks = [];

  function renderClocks() {
    if (!clocksContainerEl) return;
    clocksContainerEl.innerHTML = '';

    const addRow = document.createElement('div');
    addRow.className = 'inv-add-row';
    const titleInp = document.createElement('input');
    titleInp.type = 'text';
    titleInp.className = 'inv-add-input';
    titleInp.placeholder = 'Clock (Torch, Ritual...)';
    titleInp.addEventListener('pointerdown', (e) => e.stopPropagation());

    const segInp = document.createElement('input');
    segInp.type = 'number';
    segInp.min = '2';
    segInp.max = '12';
    segInp.value = '6';
    segInp.className = 'inv-qty-input';
    segInp.title = 'Segments';
    segInp.addEventListener('pointerdown', (e) => e.stopPropagation());

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'inv-mini-btn';
    addBtn.innerText = '+ Add';

    const addClock = () => {
      const title = titleInp.value.trim();
      if (!title) return;
      const max = Math.max(2, Math.min(12, parseInt(segInp.value, 10) || 6));
      clocks.push({
        id: 'clk-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
        title,
        current: 0,
        max,
        hidden: false
      });
      titleInp.value = '';
      renderClocks();
      scheduleAutoSave();
    };
    addBtn.addEventListener('click', (e) => { e.stopPropagation(); addClock(); });
    titleInp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addClock(); } });

    addRow.appendChild(titleInp);
    addRow.appendChild(segInp);
    addRow.appendChild(addBtn);
    clocksContainerEl.appendChild(addRow);

    clocks.forEach((clk, idx) => {
      const row = document.createElement('div');
      row.className = 'inv-item-row';
      row.style.flexWrap = 'wrap';
      if (clk.hidden) row.style.opacity = '0.55';

      const titleEl = document.createElement('span');
      titleEl.style.flex = '1';
      titleEl.style.minWidth = '80px';
      titleEl.innerText = `${clk.title} (${clk.current}/${clk.max})`;

      const pips = document.createElement('div');
      pips.className = 'clock-pips';
      for (let i = 1; i <= clk.max; i++) {
        const pip = document.createElement('button');
        pip.type = 'button';
        pip.className = `clock-pip ${i <= clk.current ? 'is-filled' : ''}`;
        pip.title = `${i}/${clk.max}`;
        pip.addEventListener('click', (e) => {
          e.stopPropagation();
          clk.current = (clk.current === i) ? i - 1 : i;
          renderClocks();
          scheduleAutoSave();
        });
        pips.appendChild(pip);
      }

      const hideBtn = document.createElement('button');
      hideBtn.type = 'button';
      hideBtn.className = 'inv-mini-btn';
      hideBtn.innerHTML = clk.hidden
        ? '<svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M2 8s2.5-4 6-4 6 4 6 4-2.5 4-6 4-6-4-6-4z"/><path d="M2.5 2.5l11 11"/></svg>'
        : '<svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M2 8s2.5-4 6-4 6 4 6 4-2.5 4-6 4-6-4-6-4z"/><circle cx="8" cy="8" r="2" fill="currentColor"/></svg>';
      hideBtn.title = clk.hidden ? 'Hidden from players' : 'Visible to players';
      hideBtn.setAttribute('aria-label', hideBtn.title);
      hideBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        clk.hidden = !clk.hidden;
        renderClocks();
        scheduleAutoSave();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'inv-mini-btn';
      delBtn.innerText = '✕';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        clocks.splice(idx, 1);
        renderClocks();
        scheduleAutoSave();
      });

      row.appendChild(titleEl);
      row.appendChild(pips);
      row.appendChild(hideBtn);
      row.appendChild(delBtn);
      clocksContainerEl.appendChild(row);
    });
    if (window.renderInitiativeBoardClocks) window.renderInitiativeBoardClocks();
  }
  renderClocks();

  function buildClockPieSvg(current, max) {
    const m = Math.max(2, Number(max) || 6);
    const c = Math.max(0, Math.min(m, Number(current) || 0));
    const cx = 16, cy = 16, r = 13.5;
    let wedges = '';
    for (let i = 0; i < m; i++) {
      const a0 = (i / m) * Math.PI * 2 - Math.PI / 2;
      const a1 = ((i + 1) / m) * Math.PI * 2 - Math.PI / 2;
      const x0 = (cx + r * Math.cos(a0)).toFixed(2);
      const y0 = (cy + r * Math.sin(a0)).toFixed(2);
      const x1 = (cx + r * Math.cos(a1)).toFixed(2);
      const y1 = (cy + r * Math.sin(a1)).toFixed(2);
      const large = (a1 - a0) > Math.PI ? 1 : 0;
      const filled = i < c;
      wedges += `<path d="M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1} Z" fill="${filled ? 'var(--mimeo-violet)' : 'transparent'}" stroke="var(--mimeo-violet)" stroke-width="1.3"/>`;
    }
    return `<svg class="init-clock-pie" viewBox="0 0 32 32" aria-hidden="true">${wedges}<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--mimeo-violet)" stroke-width="1.8"/></svg>`;
  }

  function renderInitiativeBoardClocks() {
    const visibleClocks = clocks.filter(clk => clk && !clk.hidden);
    document.querySelectorAll('.initiative-board-sheet .init-board-clocks').forEach(wrap => {
      wrap.innerHTML = '';
      if (visibleClocks.length === 0) {
        wrap.innerHTML = '<span style="font-family:var(--font-mono); font-size:0.68rem; color:var(--mimeo-violet-dim); font-style:italic;">No active player-visible clocks.</span>';
        return;
      }
      visibleClocks.forEach(clk => {
        const card = document.createElement('div');
        card.className = 'init-clock-card';
        card.innerHTML = `${buildClockPieSvg(clk.current, clk.max)}<div><div style="font-weight:700;">${escapeHtml(clk.title)}</div><div style="font-size:0.64rem; opacity:0.8;">${clk.current} / ${clk.max}</div></div>`;
        wrap.appendChild(card);
      });
    });
  }
  window.renderInitiativeBoardClocks = renderInitiativeBoardClocks;

  // In-Game Calendar (Shared Current Date + Strictly Private Per-Person Timestamped Day Notes)
  function formatLocalIsoDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  function formatRealTimestamp(d = new Date()) {
    const datePart = formatLocalIsoDate(d);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${datePart} ${hh}:${mm}`;
  }
  function parseIsoDateParts(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) {
      const now = new Date();
      return { y: now.getFullYear(), m: now.getMonth(), d: now.getDate() };
    }
    return { y: parseInt(m[1], 10), m: parseInt(m[2], 10) - 1, d: parseInt(m[3], 10) };
  }

  let calendarCurrentDate = formatLocalIsoDate(new Date());
  let calViewYear = parseIsoDateParts(calendarCurrentDate).y;
  let calViewMonth = parseIsoDateParts(calendarCurrentDate).m;
  let calSelectedDate = null;

  function getPrivateCalNotesKey() {
    const w = localStorage.getItem('dankelf_active_world') || 'default';
    return `dankelf_cal_notes_v1_${w}_${localOwnerId}`;
  }
  function loadPrivateCalNotes() {
    try {
      const raw = localStorage.getItem(getPrivateCalNotesKey());
      const parsed = raw ? JSON.parse(raw) : {};
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (_) {
      return {};
    }
  }
  function savePrivateCalNotes(map) {
    try {
      localStorage.setItem(getPrivateCalNotesKey(), JSON.stringify(map || {}));
    } catch (_) {}
  }

  const calModal = document.getElementById('calendar-modal');
  const btnOpenCalendar = document.getElementById('btn-open-calendar');
  const btnCalClose = document.getElementById('btn-calendar-close');
  const calDatePicker = document.getElementById('cal-current-date-picker');
  const btnCalPrevDay = document.getElementById('btn-cal-prev-day');
  const btnCalNextDay = document.getElementById('btn-cal-next-day');
  const btnCalPrevMonth = document.getElementById('btn-cal-prev-month');
  const btnCalNextMonth = document.getElementById('btn-cal-next-month');
  const calMonthLabel = document.getElementById('cal-month-label');
  const calDaysGrid = document.getElementById('cal-days-grid');
  const calNotesPanel = document.getElementById('cal-notes-panel');
  const calNotesDayLabel = document.getElementById('cal-notes-day-label');
  const calNotesList = document.getElementById('cal-notes-list');
  const btnCalAddNote = document.getElementById('btn-cal-add-note');

  const CAL_MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function renderCalendarDayNotes(dateStr, autoDraftIfEmpty = false) {
    if (!calNotesPanel || !calNotesList || !dateStr) return;
    calNotesPanel.hidden = false;
    if (calNotesDayLabel) calNotesDayLabel.textContent = `Day Notes: ${dateStr}`;
    calNotesList.innerHTML = '';

    const allNotes = loadPrivateCalNotes();
    let entries = Array.isArray(allNotes[dateStr]) ? allNotes[dateStr] : [];
    let draftOnly = false;
    if (entries.length === 0 && autoDraftIfEmpty) {
      entries = [{ id: `calnote-${Date.now()}`, createdAt: formatRealTimestamp(), text: '' }];
      draftOnly = true;
    }

    entries.forEach((entry) => {
      const card = document.createElement('div');
      card.className = 'cal-note-card';
      const meta = document.createElement('div');
      meta.className = 'cal-note-meta';
      const ts = document.createElement('span');
      ts.textContent = entry.createdAt || formatRealTimestamp();
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'inv-mini-btn';
      del.textContent = '✕';
      del.title = 'Delete note';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        const map = loadPrivateCalNotes();
        if (Array.isArray(map[dateStr])) {
          map[dateStr] = map[dateStr].filter(n => n.id !== entry.id);
          if (map[dateStr].length === 0) delete map[dateStr];
          savePrivateCalNotes(map);
        }
        renderCalendarDayNotes(dateStr, false);
        renderCalendarGrid();
      });
      meta.appendChild(ts);
      meta.appendChild(del);

      const ta = document.createElement('textarea');
      ta.className = 'cal-note-textarea';
      ta.placeholder = 'Write private note for this day...';
      ta.value = entry.text || '';
      ta.addEventListener('pointerdown', (e) => e.stopPropagation());
      ta.addEventListener('input', () => {
        const map = loadPrivateCalNotes();
        if (!Array.isArray(map[dateStr])) map[dateStr] = [];
        const found = map[dateStr].find(n => n.id === entry.id);
        if (found) {
          found.text = ta.value;
        } else {
          map[dateStr].push({ id: entry.id, createdAt: entry.createdAt, text: ta.value });
        }
        savePrivateCalNotes(map);
        if (draftOnly) {
          draftOnly = false;
          renderCalendarGrid();
        }
      });

      card.appendChild(meta);
      card.appendChild(ta);
      calNotesList.appendChild(card);
    });
  }

  function renderCalendarGrid() {
    if (!calDaysGrid) return;
    if (calDatePicker) calDatePicker.value = calendarCurrentDate;
    if (calMonthLabel) calMonthLabel.textContent = `${CAL_MONTH_NAMES[calViewMonth]} ${calViewYear}`;

    const privateNotes = loadPrivateCalNotes();
    calDaysGrid.innerHTML = '';

    const firstDow = new Date(calViewYear, calViewMonth, 1).getDay();
    const daysInMonth = new Date(calViewYear, calViewMonth + 1, 0).getDate();
    const prevMonthDays = new Date(calViewYear, calViewMonth, 0).getDate();

    for (let i = 0; i < 42; i++) {
      let cellYear = calViewYear;
      let cellMonth = calViewMonth;
      let dayNum = i - firstDow + 1;
      let outside = false;
      if (dayNum < 1) {
        outside = true;
        cellMonth = calViewMonth - 1;
        if (cellMonth < 0) { cellMonth = 11; cellYear--; }
        dayNum = prevMonthDays + dayNum;
      } else if (dayNum > daysInMonth) {
        outside = true;
        cellMonth = calViewMonth + 1;
        if (cellMonth > 11) { cellMonth = 0; cellYear++; }
        dayNum = dayNum - daysInMonth;
      }
      const iso = `${cellYear}-${String(cellMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cal-day-cell';
      if (outside) btn.classList.add('is-outside');
      if (iso === calendarCurrentDate) btn.classList.add('is-current-day');
      if (iso === calSelectedDate) btn.classList.add('is-selected-day');

      const numSpan = document.createElement('span');
      numSpan.textContent = String(dayNum);
      btn.appendChild(numSpan);

      const noteArr = privateNotes[iso];
      if (Array.isArray(noteArr) && noteArr.some(n => n && (n.text || '').trim())) {
        const dot = document.createElement('span');
        dot.className = 'cal-day-dot';
        dot.title = `${noteArr.length} private note${noteArr.length > 1 ? 's' : ''}`;
        btn.appendChild(dot);
      }

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        calSelectedDate = iso;
        if (outside) {
          calViewYear = cellYear;
          calViewMonth = cellMonth;
        }
        renderCalendarGrid();
        renderCalendarDayNotes(iso, true);
      });
      calDaysGrid.appendChild(btn);
    }
  }

  function setCalendarCurrentDate(nextIso, shouldSave = true) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(nextIso || ''))) return;
    calendarCurrentDate = nextIso;
    const p = parseIsoDateParts(calendarCurrentDate);
    calViewYear = p.y;
    calViewMonth = p.m;
    renderCalendarGrid();
    if (shouldSave) scheduleAutoSave();
  }
  window.renderCalendarGrid = renderCalendarGrid;

  if (btnOpenCalendar && calModal) {
    btnOpenCalendar.addEventListener('click', (e) => {
      e.stopPropagation();
      const p = parseIsoDateParts(calendarCurrentDate);
      calViewYear = p.y;
      calViewMonth = p.m;
      renderCalendarGrid();
      if (calSelectedDate) renderCalendarDayNotes(calSelectedDate, false);
      if (typeof calModal.showModal === 'function') calModal.showModal();
      else calModal.setAttribute('open', '');
    });
  }
  if (btnCalClose && calModal) {
    btnCalClose.addEventListener('click', () => {
      if (typeof calModal.close === 'function') calModal.close();
      else calModal.removeAttribute('open');
    });
  }
  if (calModal) {
    calModal.addEventListener('click', (e) => {
      if (e.target === calModal && typeof calModal.close === 'function') calModal.close();
    });
  }
  if (calDatePicker) {
    calDatePicker.addEventListener('change', () => {
      if (calDatePicker.value) setCalendarCurrentDate(calDatePicker.value, true);
    });
  }
  if (btnCalPrevDay) {
    btnCalPrevDay.addEventListener('click', () => {
      const p = parseIsoDateParts(calendarCurrentDate);
      const d = new Date(p.y, p.m, p.d - 1);
      setCalendarCurrentDate(formatLocalIsoDate(d), true);
    });
  }
  if (btnCalNextDay) {
    btnCalNextDay.addEventListener('click', () => {
      const p = parseIsoDateParts(calendarCurrentDate);
      const d = new Date(p.y, p.m, p.d + 1);
      setCalendarCurrentDate(formatLocalIsoDate(d), true);
    });
  }
  if (btnCalPrevMonth) {
    btnCalPrevMonth.addEventListener('click', () => {
      calViewMonth--;
      if (calViewMonth < 0) { calViewMonth = 11; calViewYear--; }
      renderCalendarGrid();
    });
  }
  if (btnCalNextMonth) {
    btnCalNextMonth.addEventListener('click', () => {
      calViewMonth++;
      if (calViewMonth > 11) { calViewMonth = 0; calViewYear++; }
      renderCalendarGrid();
    });
  }
  if (btnCalAddNote) {
    btnCalAddNote.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!calSelectedDate) calSelectedDate = calendarCurrentDate;
      const map = loadPrivateCalNotes();
      if (!Array.isArray(map[calSelectedDate])) map[calSelectedDate] = [];
      const newEntry = { id: `calnote-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, createdAt: formatRealTimestamp(), text: '' };
      map[calSelectedDate].push(newEntry);
      savePrivateCalNotes(map);
      renderCalendarDayNotes(calSelectedDate, false);
      renderCalendarGrid();
      const lastTa = calNotesList && calNotesList.querySelector('.cal-note-card:last-child .cal-note-textarea');
      if (lastTa) lastTa.focus();
    });
  }

  // Characters list (start empty; add via toolbar or Person Sheet)
  let characters = [];

  let activeEditingSecId = null;
  let selectedFieldId = null;
  let selectedSecId = null;

  function getCharacterOwnerLabel(char) {
    if (!char || !char.assignedTo) return '';
    if (char.assignedTo === 'gm') return char.assignedName || 'Judge';
    if (char.assignedTo === 'user-main') return char.assignedName || getLocalDisplayName();
    return char.assignedName || char.assignedTo;
  }

  function isCharacterAssignedToLocal(char) {
    if (!char) return false;
    const sheet = char.elementId ? document.getElementById(char.elementId) : null;
    const ownerId = sheet ? (sheet.dataset.ownerId || '') : '';
    return isAssigneeMatchLocal(char.assignedTo || '', char.assignedName || '', ownerId);
  }

  function getAssignableActors() {
    const list = [];
    const seen = new Set();
    const gmName = currentUserRole === 'gm' ? getLocalDisplayName() : 'Judge';
    list.push({ id: 'gm', name: gmName, label: `Judge (${gmName})`, color: '#9e2a15' });
    seen.add('gm');

    if (currentUserRole !== 'gm') {
      const selfName = getLocalDisplayName();
      list.push({ id: localOwnerId, name: selfName, label: `${selfName} (You)`, color: getLocalOwnerColor() });
      seen.add(localOwnerId);
    }

    getAllKnownPlayers().forEach(p => {
      if (!p || !p.id || seen.has(p.id)) return;
      list.push({ id: p.id, name: p.name, label: `Player: ${p.name}`, color: p.color });
      seen.add(p.id);
    });
    return list;
  }

  function buildCharOwnerSelect(selectEl, char, prefix = 'Owner') {
    if (!selectEl || !char) return;
    const actors = getAssignableActors();
    let currentVal = char.assignedTo || '';
    if (currentVal === 'user-main') {
      currentVal = currentUserRole === 'gm' ? 'gm' : localOwnerId;
    }
    selectEl.innerHTML = '';

    const noneOpt = document.createElement('option');
    noneOpt.value = '';
    noneOpt.textContent = `${prefix}: Unassigned`;
    noneOpt.dataset.ownerName = '';
    selectEl.appendChild(noneOpt);

    let matched = !currentVal;
    actors.forEach(a => {
      const opt = document.createElement('option');
      opt.value = a.id;
      opt.textContent = `${prefix}: ${a.label}`;
      opt.dataset.ownerName = a.name;
      if (currentVal === a.id || (currentUserRole !== 'gm' && a.id === localOwnerId && char.assignedName && char.assignedName.trim().toLowerCase() === a.name.trim().toLowerCase())) {
        opt.selected = true;
        matched = true;
      }
      selectEl.appendChild(opt);
    });

    if (!matched && currentVal) {
      const fallbackName = char.assignedName || currentVal;
      const opt = document.createElement('option');
      opt.value = currentVal;
      opt.textContent = `${prefix}: ${fallbackName}`;
      opt.dataset.ownerName = fallbackName;
      opt.selected = true;
      selectEl.appendChild(opt);
    }

    selectEl.classList.toggle('is-active', !!currentVal);
    selectEl.disabled = (currentUserRole !== 'gm' && !!char.assignedTo && !isCharacterAssignedToLocal(char));
  }

  function openCharacterSheetById(charId) {
    if (!charId) return false;
    const c = characters.find(ch => ch.id === charId);
    if (!c || !c.elementId) return false;
    const sheetEl = document.getElementById(c.elementId);
    if (!sheetEl) return false;
    if (sheetEl.dataset.folderId === 'folder-bin') return false;
    sheetEl.dataset.onTable = 'true';
    sheetEl.classList.remove('is-minimized', 'is-shaded');
    syncSheetVisibility(sheetEl);
    sheetEl.style.zIndex = allocateSheetZIndex();
    syncSheetZGroup(sheetEl);
    closeEntityActionPopup();
    if (window.liftItemToInspection) {
      window.liftItemToInspection(sheetEl);
    }
    renderFolderTabs();
    if (window.refreshMinimap) window.refreshMinimap();
    scheduleAutoSave();
    return true;
  }
  window.openCharacterSheetById = openCharacterSheetById;

  function focusStandeeForCharacter(charId) {
    const st = standees.find(s => s.charId === charId);
    if (!st) return false;
    const tf = window.getTabletopTransform ? window.getTabletopTransform() : { scale: 1 };
    if (tf.activeLiftedItem && window.restoreItemToTable) {
      window.restoreItemToTable(tf.activeLiftedItem);
    }
    const vp = rotatePointCW(st.x, st.y, WORLD_SIZE / 2, WORLD_SIZE / 2, currentViewRotation);
    const viewW = tabletop.clientWidth || 1000;
    const viewH = tabletop.clientHeight || 800;
    const sc = tf.scale || 1;
    if (window.setTablePan) {
      window.setTablePan((viewW / 2) - vp.x * sc, (viewH / 2) - vp.y * sc);
    }
    document.querySelectorAll('.table-standee, .table-token').forEach(el => el.classList.remove('is-selected'));
    const stEl = tableWorld && tableWorld.querySelector(`.table-standee[data-standee-id="${st.id}"]`);
    if (stEl) stEl.classList.add('is-selected');
    return true;
  }

  function transferCharacterOwnership(char, targetId, targetName = '') {
    if (!char) return;
    const cleanId = targetId || null;
    const resolvedName = cleanId
      ? (targetName || (cleanId === 'gm' ? 'Judge' : (getAllKnownPlayers().find(p => p.id === cleanId)?.name || cleanId)))
      : '';
    char.assignedTo = cleanId;
    char.assignedName = resolvedName;

    const sheetEl = char.elementId ? document.getElementById(char.elementId) : null;
    if (sheetEl) {
      sheetEl.dataset.assignedTo = cleanId || '';
      sheetEl.dataset.assignedName = resolvedName;
      if (cleanId) sheetEl.dataset.ownerId = cleanId;
      // If transferring away from local player, clear private custom folder so recipient sees it
      if (sheetEl.dataset.folderId && sheetEl.dataset.folderId !== 'folder-bin' && cleanId && cleanId !== localOwnerId) {
        delete sheetEl.dataset.folderId;
        sheetEl.dataset.onTable = 'true';
      }
      syncSheetVisibility(sheetEl);
    }

    // Auto-transfer all linked standees to the new owner & color
    standees.forEach(st => {
      if (st.charId === char.id) {
        st.ownerId = cleanId || localOwnerId;
        st.assignedTo = cleanId;
        st.assignedName = resolvedName;
        st.customColor = null;
      }
    });

    const charName = (char.values && char.values['fld-name']) ? char.values['fld-name'] : 'Character';
    const feed = document.getElementById('feed');
    if (feed) {
      const entry = document.createElement('div');
      entry.className = 'feed-entry';
      entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">${cleanId ? `Gave <strong>${escapeHtml(charName)}</strong> to <strong>${escapeHtml(resolvedName)}</strong>.` : `Unassigned <strong>${escapeHtml(charName)}</strong>.`}</span>`;
      feed.appendChild(entry);
      feed.scrollTop = feed.scrollHeight;
    }

    refreshCharacterAssignments();
    renderCharacterSheet(char);
    renderFolderTabs();
    if (openFolderId) openFolderDrawer(openFolderId);
    renderSettingsRoster();
    scheduleAutoSave();
  }
  window.transferCharacterOwnership = transferCharacterOwnership;

  function syncSheetAssignControl(sheet) {
    if (!sheet) return;
    const assignedTo = sheet.dataset.assignedTo || '';
    const assignedName = sheet.dataset.assignedName || '';
    const col = assignedTo ? getActorColorById(assignedTo) : '';
    if (col) {
      sheet.style.setProperty('--sheet-owner-color', col);
    } else {
      sheet.style.removeProperty('--sheet-owner-color');
    }
    const sel = sheet.querySelector('.sheet-assign-select');
    if (!sel) return;
    const actors = getAssignableActors();
    sel.innerHTML = '';
    const noneOpt = document.createElement('option');
    noneOpt.value = '';
    noneOpt.textContent = 'Assign: Unassigned';
    noneOpt.dataset.ownerName = '';
    sel.appendChild(noneOpt);
    let matched = !assignedTo;
    actors.forEach(a => {
      const opt = document.createElement('option');
      opt.value = a.id;
      opt.textContent = `Assign: ${a.name}`;
      opt.dataset.ownerName = a.name;
      if (assignedTo === a.id) {
        opt.selected = true;
        matched = true;
      }
      sel.appendChild(opt);
    });
    if (!matched && assignedTo) {
      const opt = document.createElement('option');
      opt.value = assignedTo;
      opt.textContent = `Assign: ${assignedName || assignedTo}`;
      opt.dataset.ownerName = assignedName || assignedTo;
      opt.selected = true;
      sel.appendChild(opt);
    }
    sel.classList.toggle('is-assigned', !!assignedTo);
  }

  function refreshAllSheetAssignSelects() {
    document.querySelectorAll('.letter-paper-sheet.note-sheet').forEach(s => syncSheetAssignControl(s));
  }
  window.refreshAllSheetAssignSelects = refreshAllSheetAssignSelects;

  function assignSheetToPlayer(sheet, targetId, targetName = '') {
    if (!sheet) return;
    const cleanId = targetId || '';
    const resolvedName = cleanId
      ? (targetName || (cleanId === 'gm' ? 'Judge' : (getAllKnownPlayers().find(p => p.id === cleanId)?.name || cleanId)))
      : '';
    sheet.dataset.assignedTo = cleanId;
    sheet.dataset.assignedName = resolvedName;
    syncSheetAssignControl(sheet);

    const noteId = sheet.dataset.noteId || sheet.dataset.mapId;
    if (noteId) {
      const actorColor = cleanId ? getActorColorById(cleanId) : '';
      let touchedTokens = false;
      tableTokens.forEach(tk => {
        if (tk.sourceNoteId === noteId) {
          tk.assignedTo = cleanId || null;
          tk.assignedName = resolvedName;
          if (actorColor) tk.color = actorColor;
          touchedTokens = true;
        }
      });
      if (touchedTokens) renderTableTokens();
    }

    syncSheetVisibility(sheet);
    renderFolderTabs();
    if (openFolderId) openFolderDrawer(openFolderId);
    if (window.refreshMinimap) window.refreshMinimap();
    scheduleAutoSave();
  }
  window.assignSheetToPlayer = assignSheetToPlayer;

  function renderSettingsRoster() {
    const listEl = document.getElementById('settings-roster-list');
    if (!listEl) return;
    listEl.innerHTML = '';

    // 1. Waiting Observers section (Judge can promote to Player or seat as existing roster player)
    const observers = (currentUserRole === 'gm' && window.getObserverPeers) ? window.getObserverPeers() : [];
    const known = getAllKnownPlayers();
    const offlineRoster = known.filter(p => !p.isConnected);

    if (observers.length > 0) {
      const obsHeader = document.createElement('div');
      obsHeader.style.cssText = 'font-size:0.62rem;font-weight:700;text-transform:uppercase;color:var(--mimeo-violet-dim);margin-top:0.15rem;';
      obsHeader.textContent = `Waiting Observers (${observers.length})`;
      listEl.appendChild(obsHeader);

      observers.forEach(obs => {
        const row = document.createElement('div');
        row.className = 'roster-player-row roster-observer-row';
        row.dataset.peerId = obs.id;
        row.innerHTML = `<span class="folder-tab-dot" style="background:#7a6f85;"></span><span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(obs.handle || 'Observer')}</span>`;
        const mkBtn = document.createElement('button');
        mkBtn.type = 'button';
        mkBtn.className = 'inv-mini-btn btn-roster-make-player';
        mkBtn.dataset.peerId = obs.id;
        mkBtn.textContent = 'Make Player';
        mkBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (window.judgeSetPeerRole) window.judgeSetPeerRole(obs.id, 'player', null);
        });
        row.appendChild(mkBtn);

        if (offlineRoster.length > 0) {
          const seatSel = document.createElement('select');
          seatSel.className = 'folder-card-select btn-roster-seat-as';
          seatSel.dataset.peerId = obs.id;
          seatSel.style.maxWidth = '96px';
          const dOpt = document.createElement('option');
          dOpt.value = '';
          dOpt.textContent = 'Seat as...';
          seatSel.appendChild(dOpt);
          offlineRoster.forEach(rp => {
            const o = document.createElement('option');
            o.value = rp.id;
            o.textContent = rp.name;
            seatSel.appendChild(o);
          });
          seatSel.addEventListener('change', (e) => {
            e.stopPropagation();
            if (seatSel.value && window.judgeSetPeerRole) window.judgeSetPeerRole(obs.id, 'player', seatSel.value);
          });
          row.appendChild(seatSel);
        }
        listEl.appendChild(row);
      });
    }

    // 2. Seated & Roster Players
    if (known.length === 0 && observers.length === 0) {
      listEl.innerHTML = '<span style="font-size:0.64rem; color:var(--mimeo-violet-dim); font-style:italic;">No players added yet.</span>';
      return;
    }
    known.forEach(p => {
      const charCount = characters.filter(c => c.assignedTo === p.id).length;
      const row = document.createElement('div');
      row.className = 'roster-player-row';
      row.dataset.playerId = p.id;

      const colorInput = document.createElement('input');
      colorInput.type = 'color';
      colorInput.value = /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#0f5e59';
      colorInput.title = `Change ${p.name}'s color (updates avatar, character sheets, and standees)`;
      colorInput.style.cssText = 'width:16px;height:16px;padding:0;border:1px solid var(--mimeo-violet);background:transparent;cursor:pointer;flex-shrink:0;';
      colorInput.addEventListener('pointerdown', (e) => e.stopPropagation());
      colorInput.addEventListener('change', (e) => {
        e.stopPropagation();
        if (window.updatePlayerColor) window.updatePlayerColor(p.id, colorInput.value);
      });
      row.appendChild(colorInput);

      const nameEl = document.createElement('span');
      nameEl.style.cssText = 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      nameEl.textContent = p.name;
      row.appendChild(nameEl);

      const countEl = document.createElement('span');
      countEl.style.cssText = 'font-size:0.62rem;color:var(--mimeo-violet-dim);';
      countEl.textContent = `${charCount} pc`;
      row.appendChild(countEl);

      if (currentUserRole === 'gm') {
        const fBtn = document.createElement('button');
        fBtn.type = 'button';
        fBtn.className = 'inv-mini-btn';
        fBtn.textContent = 'Folder';
        fBtn.title = `Open ${p.name}'s folder`;
        fBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          openFolderDrawer(`folder-player-${p.id}`);
        });
        row.appendChild(fBtn);
        if (p.isConnected && p.connectedPeerId) {
          const unBtn = document.createElement('button');
          unBtn.type = 'button';
          unBtn.className = 'inv-mini-btn btn-roster-unseat';
          unBtn.dataset.peerId = p.connectedPeerId;
          unBtn.textContent = 'Unseat';
          unBtn.title = `Move ${p.name} back to Observer`;
          unBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (window.judgeSetPeerRole) window.judgeSetPeerRole(p.connectedPeerId, 'observer');
          });
          row.appendChild(unBtn);
        }
      }
      if (!p.isConnected) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'inv-mini-btn';
        delBtn.textContent = '✕';
        delBtn.title = `Remove ${p.name} from roster`;
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          rosterPlayers = rosterPlayers.filter(rp => rp.id !== p.id);
          renderSettingsRoster();
          renderFolderTabs();
          refreshCharacterAssignments();
          scheduleAutoSave();
        });
        row.appendChild(delBtn);
      }
      listEl.appendChild(row);
    });
  }

  const settingsAddPlayerInput = document.getElementById('settings-add-player-input');
  const btnSettingsAddPlayer = document.getElementById('btn-settings-add-player');
  function addRosterPlayerFromInput() {
    if (currentUserRole !== 'gm' || !settingsAddPlayerInput) return;
    const name = settingsAddPlayerInput.value.trim().slice(0, 24);
    if (!name) return;
    const id = `player-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const color = window.getCanonicalActorColor ? window.getCanonicalActorColor('player', id) : '#0f5e59';
    rosterPlayers.push({ id, name, color });
    settingsAddPlayerInput.value = '';
    renderSettingsRoster();
    renderFolderTabs();
    refreshCharacterAssignments();
    scheduleAutoSave();
  }
  if (btnSettingsAddPlayer) {
    btnSettingsAddPlayer.addEventListener('click', (e) => { e.stopPropagation(); addRosterPlayerFromInput(); });
  }
  if (settingsAddPlayerInput) {
    settingsAddPlayerInput.addEventListener('pointerdown', (e) => e.stopPropagation());
    settingsAddPlayerInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); addRosterPlayerFromInput(); }
    });
  }
  renderSettingsRoster();

  function refreshCharacterAssignments() {
    characters.forEach(c => {
      const sheet = document.getElementById(c.elementId);
      if (!sheet) return;
      sheet.dataset.assignedTo = c.assignedTo || '';
      sheet.dataset.assignedName = c.assignedName || '';
      const titlePlate = sheet.querySelector('.bar-title-plate');
      if (titlePlate) {
        const charName = (c.values && c.values['fld-name']) ? c.values['fld-name'] : 'Unnamed';
        const ownerLabel = getCharacterOwnerLabel(c);
        titlePlate.innerText = `${charName} — Character Sheet${ownerLabel ? ` (${ownerLabel})` : ''}${c.isArchived ? ' [ARCHIVED]' : ''}`;
      }
      const sel = sheet.querySelector('.char-owner-select');
      if (sel) buildCharOwnerSelect(sel, c);
      syncSheetVisibility(sheet);
    });
    updatePersonSheetControlled();
    renderTableStandees();
    renderFolderTabs();
    renderSettingsRoster();
  }
  window.refreshCharacterAssignments = refreshCharacterAssignments;
  window.isCharacterAssignedToLocal = isCharacterAssignedToLocal;

  // Entities Engine (loaded from js/entities.js)
  ({
    resolveIconId, getGameIconDef, getGameIconSvg, getIconsMatchingTags, entityPopupTitle,
    closeEntityActionPopup, openIconChooserModal, openEntityActionPopup, getLocalOwnerColor,
    getActorColorById, getCharacterOwnerColor, updatePlayerColor, screenClientToCanonicalWorld,
    resolveStandeeAppearance, updateStandeeMapAnchor, syncAnchoredStandeesForMap,
    isBoardAnchorSheet, syncAnchoredEntitiesForInitiativeSheet, syncStandeeMapScaleForEl,
    renderTableStandees, syncTokenZIndex, renderTableTokens, createTableToken, createStandeeForCharacter
  } = window.DarkElf.initEntities({
    tableWorld, tabletop, getAllKnownPlayers, syncSheetVisibility, renderFolderTabs,
    rotatePointCW, getSheetBaseDimensions, scheduleAutoSave, getCharacterOwnerLabel,
    isCharacterAssignedToLocal, isAssigneeMatchLocal, getAssignableActors, openCharacterSheetById,
    transferCharacterOwnership, assignSheetToPlayer, renderSettingsRoster,
    isSafeAvatarDataUrl,
    get topZIndex() { return topZIndex; }, set topZIndex(v) { topZIndex = v; },
    get currentUserRole() { return currentUserRole; },
    get currentViewRotation() { return currentViewRotation; },
    get renderCharacterSheet() { return renderCharacterSheet; },
    get localOwnerId() { return localOwnerId; },
    get localAssignedColor() { return localAssignedColor; }, set localAssignedColor(v) { localAssignedColor = v; },
    get promotedPeers() { return promotedPeers; },
    get rosterPlayers() { return rosterPlayers; },
    get characters() { return characters; },
    get personHandleInput() { return personHandleInput; },
    get standees() { return standees; }, set standees(v) { standees = v; },
    get tableTokens() { return tableTokens; }, set tableTokens(v) { tableTokens = v; },
    get activeEntityPopup() { return activeEntityPopup; }, set activeEntityPopup(v) { activeEntityPopup = v; }
  }));

  // Drag top edge of folder drawer to resize height
  (function initFolderDrawerResize() {
    const drawer = document.getElementById('folder-drawer');
    const tabsBar = document.getElementById('folder-tabs-bar');
    if (!drawer) return;
    let resizing = false;
    drawer.addEventListener('pointermove', (e) => {
      if (resizing) return;
      const rect = drawer.getBoundingClientRect();
      drawer.style.cursor = (e.clientY - rect.top <= 8) ? 'ns-resize' : '';
    });
    drawer.addEventListener('pointerdown', (e) => {
      const rect = drawer.getBoundingClientRect();
      if (e.clientY - rect.top > 8) return;
      resizing = true;
      drawer.style.transition = 'none';
      if (tabsBar) tabsBar.style.transition = 'none';
      drawer.setPointerCapture(e.pointerId);
      e.stopPropagation();
    });
    drawer.addEventListener('pointermove', (e) => {
      if (!resizing) return;
      const newHeight = Math.max(140, Math.min(window.innerHeight * 0.85, window.innerHeight - e.clientY));
      document.documentElement.style.setProperty('--folder-drawer-height', `${newHeight}px`);
    });
    const stopResize = () => {
      if (!resizing) return;
      resizing = false;
      drawer.style.transition = '';
      if (tabsBar) tabsBar.style.transition = '';
    };
    drawer.addEventListener('pointerup', stopResize);
    drawer.addEventListener('pointercancel', stopResize);
  })();

  // Map Edit button
  document.addEventListener('click', (e) => {
    const editBtn = e.target.closest('.btn-map-edit');
    if (!editBtn) return;
    const sheet = editBtn.closest('.tabloid-map-sheet');
    if (sheet && window.liftItemToInspection) {
      e.stopPropagation();
      window.liftItemToInspection(sheet);
    }
  });

  // Initialize Person Sheet & User Avatar Circle
  const personSheet = document.getElementById('person-sheet');
  if (personSheet) wireSheet(personSheet);

  // Initialize Bottom Folder Tabs & Drawer
  const btnAddFolderTab = document.getElementById('btn-add-folder-tab');
  if (btnAddFolderTab) {
    btnAddFolderTab.addEventListener('click', (e) => {
      e.stopPropagation();
      const newFolder = createCustomFolderForCurrentRole();
      renderFolderTabs();
      openFolderDrawer(newFolder.id);
      scheduleAutoSave();
    });
  }
  renderFolderTabs();

  const userAvatarCircle = document.getElementById('user-avatar-circle');
  const minimapPersonCircle = document.getElementById('minimap-person-circle');

  function togglePersonSheet(e) {
    if (e) e.stopPropagation();
    const isHidden = personSheet.style.display === 'none' || !personSheet.style.display;
    if (isHidden) {
      personSheet.style.display = 'flex';
      personSheet.style.zIndex = allocateSheetZIndex();
      document.querySelectorAll('.letter-paper-sheet').forEach(s => s.classList.remove('is-selected'));
      personSheet.classList.add('is-selected');
      renderFolderTabs();
      if (window.refreshMinimap) window.refreshMinimap();
    } else {
      personSheet.style.display = 'none';
      if (window.refreshMinimap) window.refreshMinimap();
    }
    scheduleAutoSave();
  }

  if (userAvatarCircle && personSheet) {
    userAvatarCircle.addEventListener('click', togglePersonSheet);
  }
  if (minimapPersonCircle && personSheet) {
    minimapPersonCircle.addEventListener('click', togglePersonSheet);
  }

  const personHandleInput = document.getElementById('person-handle-input');
  const personTitlePlate = document.getElementById('person-sheet-title-plate');
  const personNotesInput = document.getElementById('person-notes-input');
  const personAvatarPreview = document.getElementById('person-avatar-preview');
  const btnPersonAvatarUpload = document.getElementById('btn-person-avatar-upload');
  const btnPersonAvatarClear = document.getElementById('btn-person-avatar-clear');
  const personAvatarInput = document.getElementById('person-avatar-input');
  var DEFAULT_AVATAR_SVG = '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 8a3 3 0 100-6 3 3 0 000 6zm2 2H6a4 4 0 00-4 4v1h12v-1a4 4 0 00-4-4z"/></svg>';
  const DEFAULT_AVATAR_STORAGE_KEY = 'dankelf_default_avatar_v1';
  let localUserAvatar = '';
  try {
    const savedDefaultAv = localStorage.getItem(DEFAULT_AVATAR_STORAGE_KEY) || '';
    if (isSafeAvatarDataUrl(savedDefaultAv)) localUserAvatar = savedDefaultAv;
  } catch (_) {}

  function isSafeAvatarDataUrl(val) {
    return typeof val === 'string' && /^data:image\/(webp|png|jpeg|jpg|gif);base64,/i.test(val) && val.length <= 140000;
  }

  function renderAvatarElement(el, dataUrl) {
    if (!el) return;
    if (isSafeAvatarDataUrl(dataUrl)) {
      el.innerHTML = '';
      const img = document.createElement('img');
      img.src = dataUrl;
      img.alt = 'Player portrait';
      img.width = 128;
      img.height = 128;
      el.appendChild(img);
    } else {
      el.innerHTML = DEFAULT_AVATAR_SVG;
    }
  }

  function updateLocalAvatarVisuals() {
    renderAvatarElement(personAvatarPreview, localUserAvatar);
    renderAvatarElement(userAvatarCircle, localUserAvatar);
    renderAvatarElement(minimapPersonCircle, localUserAvatar);
    if (btnPersonAvatarClear) btnPersonAvatarClear.hidden = !isSafeAvatarDataUrl(localUserAvatar);
  }

  function resizeImageFileTo128(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file'));
        img.onload = () => {
          const size = 128;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) return reject(new Error('Canvas unavailable'));
          const sw = img.naturalWidth || img.width;
          const sh = img.naturalHeight || img.height;
          const side = Math.min(sw, sh);
          const sx = (sw - side) / 2;
          const sy = (sh - side) / 2;
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
          let dataUrl = canvas.toDataURL('image/webp', 0.85);
          if (!dataUrl || !dataUrl.startsWith('data:image/webp')) {
            dataUrl = canvas.toDataURL('image/png');
          }
          resolve(dataUrl);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  if (btnPersonAvatarUpload && personAvatarInput) {
    btnPersonAvatarUpload.addEventListener('click', (e) => {
      e.stopPropagation();
      personAvatarInput.value = '';
      personAvatarInput.click();
    });
    personAvatarInput.addEventListener('change', async () => {
      const file = personAvatarInput.files && personAvatarInput.files[0];
      if (!file) return;
      try {
        const dataUrl = await resizeImageFileTo128(file);
        if (!isSafeAvatarDataUrl(dataUrl)) return;
        localUserAvatar = dataUrl;
        try { localStorage.setItem(DEFAULT_AVATAR_STORAGE_KEY, dataUrl); } catch (_) {}
        updateLocalAvatarVisuals();
        scheduleAutoSave();
        if (window.broadcastP2PPresence) window.broadcastP2PPresence();
      } catch (err) {
        console.warn('Avatar upload failed:', err);
      }
    });
  }
  if (btnPersonAvatarClear) {
    btnPersonAvatarClear.addEventListener('click', (e) => {
      e.stopPropagation();
      localUserAvatar = '';
      try { localStorage.removeItem(DEFAULT_AVATAR_STORAGE_KEY); } catch (_) {}
      updateLocalAvatarVisuals();
      scheduleAutoSave();
      if (window.broadcastP2PPresence) window.broadcastP2PPresence();
    });
  }
  updateLocalAvatarVisuals();
  if (personHandleInput && personTitlePlate) {
    personHandleInput.addEventListener('input', (e) => {
      const val = e.target.value.trim() || 'Player';
      personTitlePlate.innerText = `${val} — Person Sheet`;
      if (window.refreshCharacterAssignments) window.refreshCharacterAssignments();
      scheduleAutoSave();
    });
  }
  if (personNotesInput) {
    personNotesInput.addEventListener('input', () => {
      scheduleAutoSave();
    });
  }

  const roleObserverBtn = document.getElementById('person-role-observer');
  const rolePlayerBtn = document.getElementById('person-role-player');
  const roleGmBtn = document.getElementById('person-role-gm');
  const personSeatSelect = document.getElementById('person-seat-select');
  if (roleObserverBtn) {
    roleObserverBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setRole('observer');
    });
  }
  if (rolePlayerBtn) {
    rolePlayerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setRole('player');
    });
  }
  if (roleGmBtn) {
    roleGmBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setRole('gm');
    });
  }
  if (personSeatSelect) {
    personSeatSelect.addEventListener('change', (e) => {
      e.stopPropagation();
      setPlayerSeat(e.target.value, false);
    });
  }
  updateLocalSeatVisuals();

  // Sheets Engine (loaded from js/sheets.js)
  ({ updatePersonSheetControlled, saveAndSyncTemplate, renderCharacterSheet, createNewCharacter, spawnNoteSheet } = window.DarkElf.initSheets({
    tableWorld, tabletop, btnCreateCharacter, btnCreatePaper, btnCreateDrawing,
    btnCreateHandout, btnPersonAddChar, getLocalDisplayName, syncSheetVisibility,
    permanentlyDeleteSheet, rotatePointCW, scheduleAutoSave, getSheetLookupKey,
    wireSheet, getRandomOldTimeyName, renderInitiativeBoardClocks, getCharacterOwnerLabel,
    isCharacterAssignedToLocal, buildCharOwnerSelect, openCharacterSheetById,
    focusStandeeForCharacter, transferCharacterOwnership, syncSheetAssignControl,
    assignSheetToPlayer, resolveIconId, getGameIconSvg, getIconsMatchingTags,
    entityPopupTitle, openIconChooserModal, getLocalOwnerColor, getActorColorById,
    getCharacterOwnerColor, resolveStandeeAppearance, renderTableStandees,
    renderTableTokens, createTableToken, createStandeeForCharacter,
    get paperCount() { return paperCount; }, set paperCount(v) { paperCount = v; },
    get topZIndex() { return topZIndex; }, set topZIndex(v) { topZIndex = v; },
    get currentUserRole() { return currentUserRole; },
    get currentViewRotation() { return currentViewRotation; },
    get localOwnerId() { return localOwnerId; },
    get clocks() { return clocks; },
    get characters() { return characters; },
    get activeEntityPopup() { return activeEntityPopup; },
    get standees() { return standees; },
    get tableTokens() { return tableTokens; }
  }));
  updatePersonSheetControlled();

  // Unified Paper & Map Engine (loaded from js/map-engine.js)
  const { spawnMapSheet } = window.DarkElf.initMapEngine({
    tableWorld, btnCreateMap, btnCreateLetter, btnCreateTabloid, btnCreateCard, btnCreateSticky,
    rotatePointCW, getSheetBaseDimensions, scheduleAutoSave,
    wireSheet, syncSheetAssignControl, assignSheetToPlayer, resolveIconId, getGameIconDef,
    getGameIconSvg, closeEntityActionPopup, openEntityActionPopup, openIconChooserModal, getLocalOwnerColor,
    screenClientToCanonicalWorld, createStandeeForCharacter, createTableToken, renderTableTokens,
    get mapCount() { return mapCount; },
    set mapCount(v) { mapCount = v; },
    get topZIndex() { return topZIndex; },
    set topZIndex(v) { topZIndex = v; },
    get currentViewRotation() { return currentViewRotation; },
    get standees() { return standees; },
    get tableTokens() { return tableTokens; }
  });

  // 4. Local-First Persistence & JSON Export/Import (loaded from js/persistence.js)
  ({ getStorageKey, serializeCampaignState, saveLocalFeedSnapshot, saveCampaignNow, applyCampaignState } = window.DarkElf.initPersistence({
    tabletop, isAssigneeMatchLocal, syncSheetVisibility, renderFolderTabs, closeFolderDrawer,
    ALL_SEATS_MAP, setRole, getSheetLookupKey, findSheetByLookupKey, SYSTEM_TEMPLATES,
    teamGoalsBodyEl, clocksBodyEl, renderTeamGoals, renderClocks, calModal, renderCalendarGrid,
    isCharacterAssignedToLocal, renderSettingsRoster, resolveIconId, renderTableStandees,
    renderTableTokens, updatePersonSheetControlled, saveAndSyncTemplate, renderCharacterSheet,
    createNewCharacter, personSheet, personHandleInput, personTitlePlate, personNotesInput,
    DEFAULT_AVATAR_STORAGE_KEY, isSafeAvatarDataUrl, updateLocalAvatarVisuals, spawnNoteSheet,
    spawnMapSheet,
    get paperCount() { return paperCount; }, set paperCount(v) { paperCount = v; },
    get mapCount() { return mapCount; }, set mapCount(v) { mapCount = v; },
    get topZIndex() { return topZIndex; }, set topZIndex(v) { topZIndex = v; },
    get currentUserRole() { return currentUserRole; },
    get currentPlayerSeatId() { return currentPlayerSeatId; }, set currentPlayerSeatId(v) { currentPlayerSeatId = v; },
    get currentSeatId() { return currentSeatId; },
    get isHydratingState() { return isHydratingState; }, set isHydratingState(v) { isHydratingState = v; },
    get localOwnerId() { return localOwnerId; },
    get localAssignedColor() { return localAssignedColor; }, set localAssignedColor(v) { localAssignedColor = v; },
    get promotedPeers() { return promotedPeers; }, set promotedPeers(v) { promotedPeers = v; },
    get rosterPlayers() { return rosterPlayers; }, set rosterPlayers(v) { rosterPlayers = v; },
    get gmCustomFolders() { return gmCustomFolders; }, set gmCustomFolders(v) { gmCustomFolders = v; },
    get systemTemplate() { return systemTemplate; }, set systemTemplate(v) { systemTemplate = v; },
    get teamGoals() { return teamGoals; }, set teamGoals(v) { teamGoals = v; },
    get clocks() { return clocks; }, set clocks(v) { clocks = v; },
    get calendarCurrentDate() { return calendarCurrentDate; }, set calendarCurrentDate(v) { calendarCurrentDate = v; },
    get characters() { return characters; }, set characters(v) { characters = v; },
    get activeEditingSecId() { return activeEditingSecId; }, set activeEditingSecId(v) { activeEditingSecId = v; },
    get selectedFieldId() { return selectedFieldId; }, set selectedFieldId(v) { selectedFieldId = v; },
    get selectedSecId() { return selectedSecId; }, set selectedSecId(v) { selectedSecId = v; },
    get standees() { return standees; }, set standees(v) { standees = v; },
    get tableTokens() { return tableTokens; }, set tableTokens(v) { tableTokens = v; },
    get localUserAvatar() { return localUserAvatar; }, set localUserAvatar(v) { localUserAvatar = v; },
    get pendingLockedDice() { return pendingLockedDice; }, set pendingLockedDice(v) { pendingLockedDice = v; },
    get isApplyingRemoteState() { return isApplyingRemoteState; }, set isApplyingRemoteState(v) { isApplyingRemoteState = v; }
  }));

  // 5. WebRTC P2P DataChannel + BroadcastChannel Transport (loaded from js/p2p.js)
  if (window.DarkElf && window.DarkElf.initP2P) {
    window.DarkElf.initP2P({
      tableWorld, tabletop, loadLocalPlayerFolders, isAssigneeMatchLocal, renderFolderTabs,
      GM_SEAT, PLAYER_SEATS, ALL_SEATS_MAP, rotatePointCW, getSheetBaseDimensions,
      worldToViewRect, positionCircleForSeat, scheduleAutoSave, setRole, setPlayerSeat,
      getSheetLookupKey, findSheetByLookupKey, renderSettingsRoster, getLocalOwnerColor,
      screenClientToCanonicalWorld, updateStandeeMapAnchor, isBoardAnchorSheet,
      syncStandeeMapScaleForEl, syncTokenZIndex, personSheet, togglePersonSheet,
      personHandleInput, isSafeAvatarDataUrl, renderAvatarElement, getStorageKey,
      serializeCampaignState, applyCampaignState,
      get currentUserRole() { return currentUserRole; },
      get currentSeatId() { return currentSeatId; },
      get currentViewRotation() { return currentViewRotation; },
      get localOwnerId() { return localOwnerId; },
      set localOwnerId(v) { localOwnerId = v; },
      get localAssignedColor() { return localAssignedColor; },
      set localAssignedColor(v) { localAssignedColor = v; },
      get promotedPeers() { return promotedPeers; },
      get rosterPlayers() { return rosterPlayers; },
      get standees() { return standees; },
      get tableTokens() { return tableTokens; },
      get localUserAvatar() { return localUserAvatar; },
      get isApplyingRemoteState() { return isApplyingRemoteState; },
      set isApplyingRemoteState(v) { isApplyingRemoteState = v; }
    });
  }

  // 6. 3D Polyhedral Dice Engine (loaded from js/dice.js)
  if (window.DarkElf && window.DarkElf.initDice) {
    window.DarkElf.initDice({
      tabletop,
      PLAYER_SEATS,
      ALL_SEATS_MAP,
      rotatePointCW,
      scheduleAutoSave,
      personHandleInput,
      saveLocalFeedSnapshot,
      getCurrentUserRole: () => currentUserRole,
      getCurrentSeatId: () => currentSeatId,
      getCurrentViewRotation: () => currentViewRotation,
      getPendingLockedDice: () => pendingLockedDice,
      setPendingLockedDice: (v) => { pendingLockedDice = v; }
    });
  }
  // 7. System-Specific Tool Registry (loaded from js/systems/*.js)
  if (window.DarkElf && typeof window.DarkElf.initSystems === 'function') {
    window.DarkElf.initSystems({
      createNewCharacter: (...args) => createNewCharacter(...args),
      spawnMapSheet: (...args) => spawnMapSheet(...args),
      createStandeeForCharacter: (...args) => createStandeeForCharacter(...args),
      get standees() { return standees; },
      get characters() { return characters; },
      get currentUserRole() { return currentUserRole; },
      get localOwnerId() { return localOwnerId; },
      getLocalOwnerColor,
      getActiveFolders,
      createCustomFolderForCurrentRole,
      moveSheetToFolder,
      renderFolderTabs,
      renderTableStandees,
      syncSheetVisibility,
      scheduleAutoSave,
      resolveIconId,
      getIconsMatchingTags,
      rotatePointCW,
      get currentViewRotation() { return currentViewRotation; }
    });
  }
})();
