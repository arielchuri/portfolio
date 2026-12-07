// 4. Local-First Persistence (localStorage + IndexedDB) & JSON Export/Import Engine
window.DarkElf = window.DarkElf || { state: {}, dom: {}, fn: {} };
window.DarkElf.initPersistence = function(host) {
  const S = host;
  const {
    tabletop, isAssigneeMatchLocal, syncSheetVisibility, renderFolderTabs, closeFolderDrawer,
    ALL_SEATS_MAP, setRole, getSheetLookupKey, findSheetByLookupKey, SYSTEM_TEMPLATES,
    teamGoalsBodyEl, clocksBodyEl, renderTeamGoals, renderClocks, calModal, renderCalendarGrid,
    isCharacterAssignedToLocal, renderSettingsRoster, resolveIconId, renderTableStandees,
    renderTableTokens, updatePersonSheetControlled, saveAndSyncTemplate, renderCharacterSheet,
    createNewCharacter, personSheet, personHandleInput, personTitlePlate, personNotesInput,
    DEFAULT_AVATAR_STORAGE_KEY, isSafeAvatarDataUrl, updateLocalAvatarVisuals, spawnNoteSheet,
    spawnMapSheet
  } = host;

  // 4. Local-First Persistence (localStorage + IndexedDB) & JSON Export/Import Engine
  const IDB_NAME = 'dankelf_db';
  const IDB_STORE = 'campaigns';

  const isDemoModeSession = (() => {
    const p = new URLSearchParams(window.location.search);
    if ((p.get('room') || '').trim()) return false;
    return p.get('demo') === '1' || p.get('demo') === 'true' || (document.body && document.body.dataset && document.body.dataset.demoMode === 'true');
  })();

  function getActiveWorldId() {
    return localStorage.getItem('dankelf_active_world') || 'default';
  }

  function getStorageKey() {
    const w = getActiveWorldId();
    return w === 'default' ? 'dankelf_campaign_v1' : `dankelf_campaign_${w}`;
  }

  function getIDBKey() {
    const w = getActiveWorldId();
    return w === 'default' ? 'active' : `world_${w}`;
  }

  function openCampaignDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB unavailable'));
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror = (e) => reject(e.target.error);
    });
  }

  function saveToIndexedDB(state) {
    openCampaignDB().then(db => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(state, getIDBKey());
    }).catch(() => {});
  }


  function upgradeLegacyDrawingStrokesToSvg(strokes) {
    if (!Array.isArray(strokes) || strokes.length === 0) return '';
    const parts = [];
    strokes.forEach(st => {
      if (!st || !Array.isArray(st.points) || st.points.length === 0) return;
      const pts = st.points.map(p => Array.isArray(p)
        ? { x: Number(p[0]) || 0, y: Number(p[1]) || 0 }
        : { x: Number(p && p.x) || 0, y: Number(p && p.y) || 0 }
      );
      const d = pts.length === 1
        ? `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} L ${(pts[0].x + 0.5).toFixed(1)} ${(pts[0].y + 0.5).toFixed(1)}`
        : pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
      const strokeColor = (typeof st.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(st.color)) ? st.color : 'var(--mimeo-violet)';
      const strokeW = Math.max(1, Math.min(24, Number(st.width) || 3));
      parts.push(`<path class="map-shape" d="${d}" stroke="${strokeColor}" stroke-width="${strokeW}" stroke-linecap="round" stroke-linejoin="round" fill="none"></path>`);
    });
    return parts.join('');
  }

  function upgradeLegacyNoteToPaperData(nData) {
    if (!nData || typeof nData !== 'object') return null;
    if (nData.kind === 'handout') {
      return { ...nData, paperFormat: 'handout' };
    }
    const isDrawing = nData.kind === 'drawing';
    const isCardKind = nData.kind === 'npc' || nData.kind === 'location' || nData.kind === 'item';
    const fmt = isDrawing ? 'letter' : (isCardKind ? 'card' : 'letter');
    const stock = isCardKind ? 'paleblue' : 'cream';
    const isPortrait = !isDrawing && !isCardKind;
    const textStr = typeof nData.content === 'string' ? nData.content : '';
    const dims = getPaperFormatDimensions(fmt, isPortrait);
    const textBoxes = textStr.trim().length > 0
      ? [{
          id: `tb-leg-${nData.id || Date.now()}`,
          x: 18,
          y: 18,
          w: Math.max(160, dims.w - 36),
          h: Math.max(80, dims.h - 80),
          text: textStr
        }]
      : [];
    return {
      ...nData,
      id: nData.id || `paper-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      paperFormat: fmt,
      paperStock: stock,
      isPortrait: isPortrait,
      gridMode: 'blank',
      toolsOpen: false,
      textBoxes: textBoxes,
      shapesHtml: isDrawing ? upgradeLegacyDrawingStrokesToSvg(nData.strokes) : '',
      itemIcon: nData.itemIcon || null
    };
  }
  window.DarkElf.upgradeLegacyDrawingStrokesToSvg = upgradeLegacyDrawingStrokesToSvg;
  window.DarkElf.upgradeLegacyNoteToPaperData = upgradeLegacyNoteToPaperData;

  function serializeCampaignState() {
    const serializedChars = S.characters.map(c => {
      const el = document.getElementById(c.elementId);
      const meta = (el && el._getWindowMeta) ? el._getWindowMeta() : { left: 1202, top: 2150, zIndex: 10 };
      return {
        id: c.id,
        elementId: c.elementId,
        sheetVariant: c.sheetVariant || 'dcc-1',
        assignedTo: c.assignedTo,
        assignedName: c.assignedName || '',
        iconId: c.iconId || null,
        isArchived: !!c.isArchived,
        hiddenSections: c.hiddenSections || {},
        hiddenFields: c.hiddenFields || {},
        values: c.values || {},
        wallet: c.wallet || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
        inventory: Array.isArray(c.inventory) ? c.inventory : [],
        goals: Array.isArray(c.goals) ? c.goals : [],
        deathStamps: Array.isArray(c.deathStamps) ? c.deathStamps.map(st => ({ x: st.x, y: st.y, angle: st.angle })) : [],
        ...meta
      };
    });

    const allNoteEls = document.querySelectorAll('.letter-paper-sheet.note-sheet');
    const serializedNotes = Array.from(allNoteEls).map(el => {
      const titlePlate = el.querySelector('.bar-title-plate');
      const textarea = el.querySelector('.blank-paper-area');
      const nameInput = el.querySelector('.item-name-input');
      const catSelect = el.querySelector('.item-cat-select');
      const meta = el._getWindowMeta ? el._getWindowMeta() : { left: 1202, top: 2150, zIndex: 10 };
      const hDims = el._getHandoutDims ? el._getHandoutDims() : {};
      return {
        id: el.dataset.noteId || `note-${Date.now()}`,
        kind: el.dataset.noteKind || 'note',
        itemCategory: catSelect ? catSelect.value : undefined,
        itemName: nameInput ? nameInput.value : undefined,
        itemIcon: el.dataset.itemIcon || undefined,
        title: titlePlate ? titlePlate.textContent.trim() : 'Note',
        content: textarea ? textarea.value : '',
        isPortrait: el.classList.contains('handout-sheet') ? el.classList.contains('is-portrait') : undefined,
        customWidth: hDims.customWidth || undefined,
        customHeight: hDims.customHeight || undefined,
        imageAspect: hDims.imageAspect || undefined,
        strokes: el._getDrawingStrokes ? el._getDrawingStrokes() : undefined,
        imageData: el._getHandoutImage ? el._getHandoutImage() : undefined,
        ...meta
      };
    });

    const allMapEls = document.querySelectorAll('.letter-paper-sheet.tabloid-map-sheet');
    const serializedMaps = Array.from(allMapEls).map(el => {
      return el._getMapState ? el._getMapState() : {};
    });

    const personMeta = (personSheet && personSheet._getWindowMeta) ? personSheet._getWindowMeta() : { left: 1202, top: 1550, zIndex: 10 };

    return {
      type: 'dankelf-campaign',
      version: 1,
      updatedAt: new Date().toISOString(),
      localOwnerId: S.localOwnerId,
      userProfile: {
        handle: personHandleInput ? personHandleInput.value : '',
        role: S.currentUserRole,
        seatId: S.currentSeatId,
        playerSeatId: S.currentPlayerSeatId,
        notes: personNotesInput ? personNotesInput.value : '',
        avatar: isSafeAvatarDataUrl(S.localUserAvatar) ? S.localUserAvatar : '',
        sheetVisible: personSheet ? (personSheet.style.display !== 'none' && !!personSheet.style.display) : false,
        ...personMeta
      },
      counters: {
        paperCount: S.paperCount,
        mapCount: S.mapCount,
        topZIndex: S.topZIndex
      },
      systemTemplate: JSON.parse(JSON.stringify(S.systemTemplate)),
      folders: S.gmCustomFolders.map(f => ({
        id: f.id,
        name: f.name,
        customRenamed: !!f.customRenamed
      })),
      rosterPlayers: JSON.parse(JSON.stringify(S.rosterPlayers)),
      promotedPeers: JSON.parse(JSON.stringify(S.promotedPeers)),
      characters: serializedChars,
      notes: serializedNotes,
      maps: serializedMaps,
      standees: JSON.parse(JSON.stringify(S.standees)),
      tableTokens: JSON.parse(JSON.stringify(S.tableTokens)),
      teamGoals: JSON.parse(JSON.stringify(S.teamGoals)),
      clocks: JSON.parse(JSON.stringify(S.clocks)),
      calendarCurrentDate: S.calendarCurrentDate,
      feedLog: serializeFeedLog(),
      lockedDice: window.getSerializedLockedDice
        ? window.getSerializedLockedDice()
        : (Array.isArray(S.pendingLockedDice) ? JSON.parse(JSON.stringify(S.pendingLockedDice)) : [])
    };
  }

  function serializeFeedLog() {
    const feed = document.getElementById('feed');
    if (!feed) return [];
    const entries = Array.from(feed.querySelectorAll('.feed-entry:not([data-ephemeral="true"])'));
    return entries.slice(-200).map(el => ({
      isRoll: el.classList.contains('roll-entry'),
      html: el.innerHTML
    }));
  }

  function sanitizeFeedHtml(rawHtml) {
    const tpl = document.createElement('template');
    tpl.innerHTML = String(rawHtml || '');
    const blocked = tpl.content.querySelectorAll('script, iframe, object, embed, style, link, meta');
    blocked.forEach(n => n.remove());
    tpl.content.querySelectorAll('*').forEach(el => {
      Array.from(el.attributes).forEach(attr => {
        if (attr.name.toLowerCase().startsWith('on')) el.removeAttribute(attr.name);
      });
    });
    return tpl.innerHTML;
  }

  function restoreFeedLog(entries, onlyIfEmpty = false) {
    const feed = document.getElementById('feed');
    if (!feed || !Array.isArray(entries)) return;
    const existingCount = feed.querySelectorAll('.feed-entry:not([data-ephemeral="true"])').length;
    if (onlyIfEmpty && existingCount > 0) return;
    feed.querySelectorAll('.feed-entry:not([data-ephemeral="true"])').forEach(el => el.remove());
    entries.slice(-200).forEach(item => {
      if (!item || typeof item.html !== 'string') return;
      const entry = document.createElement('div');
      entry.className = item.isRoll ? 'feed-entry roll-entry' : 'feed-entry';
      entry.innerHTML = sanitizeFeedHtml(item.html);
      feed.appendChild(entry);
    });
    feed.scrollTop = feed.scrollHeight;
  }

  let feedSaveTimer = null;
  function saveLocalFeedSnapshot() {
    if (S.isHydratingState) return;
    clearTimeout(feedSaveTimer);
    feedSaveTimer = setTimeout(() => {
      try {
        const state = serializeCampaignState();
        localStorage.setItem(getStorageKey(), JSON.stringify(state));
        saveToIndexedDB(state);
      } catch (_) {}
    }, 250);
  }
  window.saveLocalFeedSnapshot = saveLocalFeedSnapshot;

  const btnClearFeed = document.getElementById('btn-clear-feed');
  if (btnClearFeed) {
    btnClearFeed.addEventListener('click', (e) => {
      e.stopPropagation();
      const feed = document.getElementById('feed');
      if (!feed) return;
      feed.querySelectorAll('.feed-entry:not([data-ephemeral="true"])').forEach(el => el.remove());
      saveLocalFeedSnapshot();
    });
  }


  function saveCampaignNow(logToFeed = false) {
    if (S.isHydratingState || S.currentUserRole === 'observer') return;
    try {
      const state = serializeCampaignState();
      if (!isDemoModeSession) {
        localStorage.setItem(getStorageKey(), JSON.stringify(state));
        saveToIndexedDB(state);
      }

      const statusEl = document.getElementById('autosave-status');
      if (statusEl) {
        const now = new Date();
        const tStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        statusEl.innerText = `Saved ${tStr}`;
      }

      if (!S.isApplyingRemoteState && window.broadcastP2PState) {
        window.broadcastP2PState(state);
      }

      if (logToFeed) {
        const feed = document.getElementById('feed');
        if (feed) {
          const entry = document.createElement('div');
          entry.className = 'feed-entry';
          entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">Campaign state saved to local storage &amp; IndexedDB.</span>`;
          feed.appendChild(entry);
          feed.scrollTop = feed.scrollHeight;
        }
      }
    } catch (err) {
      console.error('Auto-save failed:', err);
    }
  }
  window.saveCampaignNow = saveCampaignNow;

  function applyCampaignState(state, logMessage = null, skipUserProfile = false, senderRole = null, senderId = null) {
    if (!state || typeof state !== 'object') return;
    S.isHydratingState = true;
    try {
      const tf = window.getTabletopTransform ? window.getTabletopTransform() : {};
      const prevLiftedKey = tf.activeLiftedItem ? getSheetLookupKey(tf.activeLiftedItem) : null;

      if (S.isApplyingRemoteState) {
        const isFromGm = !senderRole || senderRole === 'gm';
        // Merge remote shared or assigned items in place without wiping local user's private table
        const remoteChars = Array.isArray(state.characters)
          ? state.characters.filter(c => {
              if (!c || c.hiddenFromPlayers === true) return false;
              const assignedToLocal = isCharacterAssignedToLocal(c);
              if (S.currentUserRole === 'gm' && !isFromGm) {
                const senderPeer = window.getPlayerPeers ? window.getPlayerPeers().find(p => p.id === senderId) : null;
                const senderName = senderPeer && senderPeer.handle ? senderPeer.handle.trim().toLowerCase() : '';
                const senderMatchesAssignee = !!senderId && (
                  (c.assignedTo && c.assignedTo === senderId) ||
                  (senderName && c.assignedName && c.assignedName.trim().toLowerCase() === senderName)
                );
                return (c.ownerId && c.ownerId !== S.localOwnerId && c.sharedWithAll === true) || senderMatchesAssignee;
              }
              const alreadyExistsLocally = !!document.querySelector(`.letter-paper-sheet[data-char-id="${c.id}"]`);
              if (c.ownerId && c.ownerId === S.localOwnerId) {
                if (alreadyExistsLocally && !isFromGm) return false;
                return assignedToLocal || c.sharedWithAll === true;
              }
              return c.sharedWithAll === true || assignedToLocal;
            })
          : [];
        const remoteNotes = Array.isArray(state.notes)
          ? state.notes.filter(n => {
              if (!n || n.hiddenFromPlayers === true) return false;
              const assignedToLocal = isAssigneeMatchLocal(n.assignedTo || '', n.assignedName || '', n.ownerId || '');
              if (n.ownerId && n.ownerId === S.localOwnerId) {
                return assignedToLocal || (isFromGm && n.sharedWithAll === true);
              }
              return n.sharedWithAll === true || assignedToLocal;
            })
          : [];
        const rawRemotePapers = [
          ...(Array.isArray(state.papers) ? state.papers : []),
          ...(Array.isArray(state.maps) ? state.maps : [])
        ];
        const seenRemotePaperIds = new Set();
        const remoteMaps = rawRemotePapers.filter(m => {
          if (!m || !m.id || m.hiddenFromPlayers === true || seenRemotePaperIds.has(m.id)) return false;
          seenRemotePaperIds.add(m.id);
          const assignedToLocal = isAssigneeMatchLocal(m.assignedTo || '', m.assignedName || '', m.ownerId || '');
          if (m.ownerId && m.ownerId === S.localOwnerId) {
            return assignedToLocal || (isFromGm && m.sharedWithAll === true);
          }
          return m.sharedWithAll === true || assignedToLocal;
        });

        const incomingCharIds = new Set(remoteChars.map(c => c.id));
        const incomingNoteIds = new Set(remoteNotes.map(n => n.id));
        const incomingMapIds = new Set(remoteMaps.map(m => m.id));

        // Remove remote sheets that were unshared or deleted (authoritative GM sync only)
        if (isFromGm) {
          document.querySelectorAll('.letter-paper-sheet').forEach(el => {
            if (el.id === 'person-sheet' || !el.dataset.ownerId || el.dataset.ownerId === S.localOwnerId) return;
            const keep = (el.dataset.charId && incomingCharIds.has(el.dataset.charId))
              || (el.dataset.noteId && incomingNoteIds.has(el.dataset.noteId))
              || (el.dataset.mapId && incomingMapIds.has(el.dataset.mapId));
            if (!keep) {
              if (el.classList.contains('is-lifted') && window.restoreItemToTable) {
                window.restoreItemToTable(el, { left: 1202, top: 2150 });
              }
              if (el.dataset.charId) {
                S.characters = S.characters.filter(c => c.id !== el.dataset.charId);
              }
              el.remove();
            }
          });
        }

        function reconcileRemoteShown(el, itemData, prevShown) {
          if (!el || !itemData || !isFromGm) return;
          if (itemData.sharedWithAll === true && itemData.shownToAll === true && !prevShown) {
            if (!el.classList.contains('is-lifted')) {
              const btnM = el.querySelector('.btn-max');
              if (btnM) btnM.click();
              else if (window.liftItemToInspection) window.liftItemToInspection(el);
            }
          } else if (prevShown && !itemData.shownToAll && el.classList.contains('is-lifted')) {
            const btnM = el.querySelector('.btn-max');
            if (btnM) btnM.click();
            else if (window.restoreItemToTable) window.restoreItemToTable(el, { left: 1202, top: 2150 });
          }
        }

        if (isFromGm && state.systemTemplate && Array.isArray(state.systemTemplate.sections)) {
          S.systemTemplate = JSON.parse(JSON.stringify(state.systemTemplate));
        }
        if (isFromGm && Array.isArray(state.teamGoals)) {
          S.teamGoals = JSON.parse(JSON.stringify(state.teamGoals));
          if (!teamGoalsBodyEl || !teamGoalsBodyEl.contains(document.activeElement)) {
            renderTeamGoals();
          }
        }
        if (isFromGm && Array.isArray(state.clocks)) {
          S.clocks = JSON.parse(JSON.stringify(state.clocks));
          if (!clocksBodyEl || !clocksBodyEl.contains(document.activeElement)) {
            renderClocks();
          }
        }
        if (typeof state.calendarCurrentDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(state.calendarCurrentDate)) {
          S.calendarCurrentDate = state.calendarCurrentDate;
          if (calModal && calModal.open) renderCalendarGrid();
        }

        if (isFromGm && Array.isArray(state.rosterPlayers)) {
          state.rosterPlayers.forEach(rp => {
            if (!rp || !rp.id) return;
            const idx = S.rosterPlayers.findIndex(x => x.id === rp.id);
            if (idx >= 0) S.rosterPlayers[idx] = { ...S.rosterPlayers[idx], ...rp };
            else S.rosterPlayers.push({ ...rp });
          });
          const myRp = S.rosterPlayers.find(x => x && x.id === S.localOwnerId);
          if (myRp && myRp.color && S.currentUserRole === 'player') {
            S.localAssignedColor = myRp.color;
            sessionStorage.setItem('dankelf_assigned_player_color', myRp.color);
          }
          renderSettingsRoster();
        }
        if (isFromGm && state.promotedPeers && typeof state.promotedPeers === 'object') {
          const rawPeerId = sessionStorage.getItem('dankelf_peer_id') || '';
          const myGrant = rawPeerId ? state.promotedPeers[rawPeerId] : null;
          if (myGrant && window.applyJudgeRoleGrantLocally) {
            const needRoleChange = myGrant.role !== S.currentUserRole || (myGrant.role === 'player' && myGrant.playerId && myGrant.playerId !== S.localOwnerId);
            if (needRoleChange) {
              setTimeout(() => window.applyJudgeRoleGrantLocally(myGrant), 0);
            }
          }
        }

        remoteChars.forEach(cData => {
          const existingEl = document.querySelector(`.letter-paper-sheet[data-char-id="${cData.id}"]`);
          const existingChar = S.characters.find(c => c.id === cData.id);
          if (existingEl && existingChar) {
            const prevShown = existingEl.dataset.shownToAll === 'true';
            if (isFromGm || existingChar.assignedTo === senderId) {
              existingChar.assignedTo = cData.assignedTo || null;
              existingChar.assignedName = cData.assignedName || '';
            }
            existingChar.isArchived = !!cData.isArchived;
            if (cData.sheetVariant) existingChar.sheetVariant = cData.sheetVariant;
            if (cData.iconId) existingChar.iconId = resolveIconId(cData.iconId);
            existingChar.hiddenSections = cData.hiddenSections ? { ...cData.hiddenSections } : {};
            existingChar.hiddenFields = cData.hiddenFields ? { ...cData.hiddenFields } : {};
            existingChar.values = cData.values ? { ...cData.values } : {};
            existingChar.wallet = cData.wallet ? { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0, ...cData.wallet } : { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
            existingChar.inventory = Array.isArray(cData.inventory) ? JSON.parse(JSON.stringify(cData.inventory)) : [];
            existingChar.goals = Array.isArray(cData.goals) ? JSON.parse(JSON.stringify(cData.goals)) : [];
            existingChar.deathStamps = Array.isArray(cData.deathStamps) ? JSON.parse(JSON.stringify(cData.deathStamps)) : [];
            if (existingEl._applyWindowMeta) {
              const keepLocalFolder = S.currentUserRole === 'gm' ? (existingEl.dataset.folderId || null) : null;
              existingEl._applyWindowMeta({ ...cData, folderId: keepLocalFolder });
            }
            existingEl.dataset.assignedTo = existingChar.assignedTo || '';
            existingEl.dataset.assignedName = existingChar.assignedName || '';
            const hasFocus = existingEl.contains(document.activeElement);
            if (!hasFocus) renderCharacterSheet(existingChar);
            syncSheetVisibility(existingEl);
            reconcileRemoteShown(existingEl, cData, prevShown);
          } else {
            const spawnedChar = createNewCharacter(false, { ...cData, folderId: null });
            const spawnedEl = spawnedChar ? document.getElementById(spawnedChar.elementId) : document.querySelector(`.letter-paper-sheet[data-char-id="${cData.id}"]`);
            reconcileRemoteShown(spawnedEl, cData, false);
          }
        });
        updatePersonSheetControlled();

        remoteNotes.forEach(nData => {
          const existingEl = document.querySelector(`.letter-paper-sheet[data-note-id="${nData.id}"]`);
          if (existingEl) {
            const prevShown = existingEl.dataset.shownToAll === 'true';
            const titlePlate = existingEl.querySelector('.bar-title-plate');
            if (titlePlate && typeof nData.title === 'string') titlePlate.innerText = nData.title;
            const textarea = existingEl.querySelector('.blank-paper-area');
            if (textarea && typeof nData.content === 'string' && document.activeElement !== textarea) {
              textarea.value = nData.content;
            }
            if (existingEl._applyDrawingStrokes && Array.isArray(nData.strokes)) {
              existingEl._applyDrawingStrokes(nData.strokes);
            }
            if (existingEl._applyHandoutImage && typeof nData.imageData === 'string') {
              existingEl._applyHandoutImage(nData.imageData, false);
            }
            if (existingEl._applyHandoutDims && typeof nData.customWidth === 'number' && typeof nData.customHeight === 'number') {
              existingEl._applyHandoutDims(nData.customWidth, nData.customHeight, nData.imageAspect);
            }
            if (existingEl.classList.contains('handout-sheet') && typeof nData.isPortrait === 'boolean') {
              existingEl.classList.toggle('is-portrait', nData.isPortrait);
              const oBtn = existingEl.querySelector('.btn-handout-orient');
              if (oBtn) oBtn.textContent = nData.isPortrait ? 'Portrait' : 'Landscape';
            }
            if (existingEl._applyWindowMeta) existingEl._applyWindowMeta({ ...nData, folderId: null });
            reconcileRemoteShown(existingEl, nData, prevShown);
          } else {
            const spawnedNote = spawnNoteSheet({ ...nData, folderId: null });
            reconcileRemoteShown(spawnedNote, nData, false);
          }
        });

        remoteMaps.forEach(mData => {
          const existingEl = document.querySelector(`.letter-paper-sheet[data-map-id="${mData.id}"]`);
          if (existingEl) {
            const prevShown = existingEl.dataset.shownToAll === 'true';
            if (existingEl._applyMapState) existingEl._applyMapState(mData);
            if (existingEl._applyWindowMeta) existingEl._applyWindowMeta({ ...mData, folderId: null, onTable: true });
            reconcileRemoteShown(existingEl, mData, prevShown);
          } else {
            const shouldMax = !!(isFromGm && mData.sharedWithAll === true && mData.shownToAll === true);
            const spawnedMap = spawnMapSheet({ ...mData, folderId: null, onTable: true }, false);
            if (shouldMax) reconcileRemoteShown(spawnedMap, mData, false);
          }
        });

        if (Array.isArray(state.feedLog)) {
          restoreFeedLog(state.feedLog, true);
        }

        if (Array.isArray(state.standees)) {
          const incomingIds = new Set();
          state.standees.forEach(sData => {
            if (!sData || !sData.id) return;
            incomingIds.add(sData.id);
            const idx = S.standees.findIndex(st => st.id === sData.id);
            if (idx >= 0) {
              S.standees[idx] = { ...S.standees[idx], ...sData };
            } else {
              S.standees.push({ ...sData });
            }
          });
          if (isFromGm) {
            S.standees = S.standees.filter(st => incomingIds.has(st.id));
          }
          renderTableStandees();
        }

        if (Array.isArray(state.tableTokens)) {
          const incomingTIds = new Set();
          state.tableTokens.forEach(tData => {
            if (!tData || !tData.id) return;
            incomingTIds.add(tData.id);
            const idx = S.tableTokens.findIndex(t => t.id === tData.id);
            if (idx >= 0) S.tableTokens[idx] = { ...S.tableTokens[idx], ...tData };
            else S.tableTokens.push({ ...tData });
          });
          if (isFromGm) {
            S.tableTokens = S.tableTokens.filter(t => incomingTIds.has(t.id));
          }
          renderTableTokens();
      if (window.normalizeSheetZBands) window.normalizeSheetZBands();
      if (window.syncAllAnchoredStickies) window.syncAllAnchoredStickies();
        }

        if (isFromGm && Array.isArray(state.lockedDice)) {
          if (window.restoreLockedDice) {
            window.restoreLockedDice(state.lockedDice, true);
          } else {
            S.pendingLockedDice = JSON.parse(JSON.stringify(state.lockedDice));
          }
        }

        updatePersonSheetControlled();
        if (window.syncLocalAvatarColor) window.syncLocalAvatarColor();
        if (window.refreshMinimap) window.refreshMinimap();
        return;
      }

      if (tf.activeLiftedItem && window.restoreItemToTable) {
        window.restoreItemToTable(tf.activeLiftedItem, { left: 1202, top: 2150 });
      }

      // Remove all character, note, and map sheets from DOM (keep #person-sheet)
      document.querySelectorAll('.letter-paper-sheet').forEach(el => {
        if (el.id !== 'person-sheet') {
          el.remove();
        }
      });

      const reservedIds = new Set(['folder-characters', 'folder-all', 'folder-bin', 'folder-party', 'folder-maps', 'folder-npcs', 'folder-items', 'folder-my-chars', 'folder-my-stuff']);
      S.gmCustomFolders = Array.isArray(state.folders)
        ? state.folders
            .filter(f => f && f.id && !reservedIds.has(f.id) && !f.playerPeerId)
            .map(f => ({
              id: f.id,
              name: f.name || 'Folder',
              isCustom: true,
              customRenamed: !!f.customRenamed
            }))
        : [];
      if (Array.isArray(state.rosterPlayers)) {
        S.rosterPlayers = JSON.parse(JSON.stringify(state.rosterPlayers));
      } else {
        S.rosterPlayers = [];
      }
      if (state.promotedPeers && typeof state.promotedPeers === 'object') {
        S.promotedPeers = JSON.parse(JSON.stringify(state.promotedPeers));
      } else {
        S.promotedPeers = {};
      }
      renderSettingsRoster();
      closeFolderDrawer();

      if (state.systemTemplate && Array.isArray(state.systemTemplate.sections)) {
        S.systemTemplate = JSON.parse(JSON.stringify(state.systemTemplate));
      }

      if (!skipUserProfile && state.userProfile) {
        const up = state.userProfile;
        if (personHandleInput && typeof up.handle === 'string') {
          personHandleInput.value = up.handle;
          if (personTitlePlate) {
            personTitlePlate.innerText = `${up.handle.trim() || 'Player'} — Person Sheet`;
          }
        }
        if (personNotesInput && typeof up.notes === 'string') {
          personNotesInput.value = up.notes;
        }
        if (isSafeAvatarDataUrl(up.avatar)) {
          S.localUserAvatar = up.avatar;
        } else {
          let fallbackAv = '';
          try {
            const v = localStorage.getItem(DEFAULT_AVATAR_STORAGE_KEY) || '';
            if (isSafeAvatarDataUrl(v)) fallbackAv = v;
          } catch (_) {}
          S.localUserAvatar = fallbackAv;
        }
        updateLocalAvatarVisuals();
        if (typeof up.playerSeatId === 'string' && ALL_SEATS_MAP.has(up.playerSeatId) && up.playerSeatId !== 'gm-0') {
          S.currentPlayerSeatId = up.playerSeatId;
        } else if (typeof up.seatId === 'string' && ALL_SEATS_MAP.has(up.seatId) && up.seatId !== 'gm-0') {
          S.currentPlayerSeatId = up.seatId;
        }
        setRole(up.role === 'gm' ? 'gm' : 'player', true);
        if (personSheet) {
          if (personSheet._applyWindowMeta) personSheet._applyWindowMeta(up);
          personSheet.style.display = up.sheetVisible ? 'flex' : 'none';
        }
      }

      const reclaimOwner = (item) => {
        if (!item || typeof item !== 'object') return item;
        if (!item.ownerId || (state.localOwnerId && item.ownerId === state.localOwnerId)) {
          return { ...item, ownerId: S.localOwnerId };
        }
        return item;
      };

      S.characters = [];
      S.paperCount = 0;
      S.mapCount = 0;

      if (Array.isArray(state.characters)) {
        state.characters.forEach(cData => {
          createNewCharacter(false, reclaimOwner(cData));
        });
      }

      const combinedPapers = [
        ...(Array.isArray(state.papers) ? state.papers : []),
        ...(Array.isArray(state.maps) ? state.maps : [])
      ];
      const hydratedPaperIds = new Set();
      combinedPapers.forEach(mData => {
        if (!mData || (mData.id && hydratedPaperIds.has(mData.id))) return;
        if (mData.id) hydratedPaperIds.add(mData.id);
        spawnMapSheet(reclaimOwner(mData), false);
      });

      if (Array.isArray(state.notes)) {
        state.notes.forEach(nData => {
          if (!nData) return;
          const owned = reclaimOwner(nData);
          if (owned.kind === 'handout') {
            spawnNoteSheet(owned);
            return;
          }
          const upgraded = upgradeLegacyNoteToPaperData(owned);
          if (!upgraded || (upgraded.id && hydratedPaperIds.has(upgraded.id))) return;
          if (upgraded.id) hydratedPaperIds.add(upgraded.id);
          spawnMapSheet(upgraded, false);
        });
      }

      if (state.counters) {
        if (typeof state.counters.paperCount === 'number') S.paperCount = Math.max(S.paperCount, state.counters.paperCount);
        if (typeof state.counters.mapCount === 'number') S.mapCount = Math.max(S.mapCount, state.counters.mapCount);
        if (typeof state.counters.topZIndex === 'number') S.topZIndex = Math.max(S.topZIndex, state.counters.topZIndex);
      }

      if (prevLiftedKey && prevLiftedKey !== 'person-sheet') {
        const reLifted = findSheetByLookupKey(prevLiftedKey);
        if (reLifted && window.liftItemToInspection) {
          const btnMax = reLifted.querySelector('.btn-max');
          if (btnMax) {
            btnMax.title = 'Restore to Table';
            btnMax.innerText = '❐';
          }
          window.liftItemToInspection(reLifted);
        }
      }

      updatePersonSheetControlled();
      renderFolderTabs();
      if (window.refreshMinimap) window.refreshMinimap();

      if (Array.isArray(state.teamGoals)) {
        S.teamGoals = JSON.parse(JSON.stringify(state.teamGoals));
      } else {
        S.teamGoals = [];
      }
      renderTeamGoals();

      if (Array.isArray(state.clocks)) {
        S.clocks = JSON.parse(JSON.stringify(state.clocks));
      } else {
        S.clocks = [];
      }
      renderClocks();
      if (typeof state.calendarCurrentDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(state.calendarCurrentDate)) {
        S.calendarCurrentDate = state.calendarCurrentDate;
      }
      if (calModal && calModal.open) renderCalendarGrid();

      if (Array.isArray(state.feedLog)) {
        restoreFeedLog(state.feedLog, false);
      }

      if (Array.isArray(state.standees)) {
        S.standees = JSON.parse(JSON.stringify(state.standees));
      } else {
        S.standees = [];
      }
      renderTableStandees();

      if (Array.isArray(state.tableTokens)) {
        S.tableTokens = JSON.parse(JSON.stringify(state.tableTokens));
      } else {
        S.tableTokens = [];
      }
      renderTableTokens();
      if (window.normalizeSheetZBands) window.normalizeSheetZBands();
      if (window.syncAllAnchoredStickies) window.syncAllAnchoredStickies();

      const nextLockedDice = Array.isArray(state.lockedDice) ? state.lockedDice : [];
      if (window.restoreLockedDice) {
        window.restoreLockedDice(nextLockedDice, false);
      } else {
        S.pendingLockedDice = JSON.parse(JSON.stringify(nextLockedDice));
      }

      if (logMessage) {
        const feed = document.getElementById('feed');
        if (feed) {
          const entry = document.createElement('div');
          entry.className = 'feed-entry';
          entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">${escapeHtml(logMessage)}</span>`;
          feed.appendChild(entry);
          feed.scrollTop = feed.scrollHeight;
        }
      }
    } finally {
      S.isHydratingState = false;
    }
  }

  function downloadJsonObject(obj, filename) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportSystemJson() {
    const payload = {
      type: 'dankelf-system',
      version: 1,
      exportedAt: new Date().toISOString(),
      systemTemplate: S.systemTemplate
    };
    downloadJsonObject(payload, 'dark-elf-system.json');

    const feed = document.getElementById('feed');
    if (feed) {
      const entry = document.createElement('div');
      entry.className = 'feed-entry';
      entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">Exported system template to dark-elf-system.json.</span>`;
      feed.appendChild(entry);
      feed.scrollTop = feed.scrollHeight;
    }
  }
  window.exportSystemJson = exportSystemJson;

  function exportCampaignJson() {
    const payload = serializeCampaignState();
    downloadJsonObject(payload, 'dark-elf-campaign.json');

    const feed = document.getElementById('feed');
    if (feed) {
      const entry = document.createElement('div');
      entry.className = 'feed-entry';
      entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">Exported full campaign state to dark-elf-campaign.json.</span>`;
      feed.appendChild(entry);
      feed.scrollTop = feed.scrollHeight;
    }
  }
  window.exportCampaignJson = exportCampaignJson;

  function importSystemFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        const tpl = parsed.systemTemplate || (Array.isArray(parsed.sections) ? parsed : null);
        if (!tpl || !Array.isArray(tpl.sections)) {
          alert('Invalid system JSON: missing sections array.');
          return;
        }
        S.systemTemplate = tpl;
        S.activeEditingSecId = null;
        S.selectedFieldId = null;
        S.selectedSecId = null;
        saveAndSyncTemplate();

        const feed = document.getElementById('feed');
        if (feed) {
          const entry = document.createElement('div');
          entry.className = 'feed-entry';
          entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">Imported system template from "${escapeHtml(file.name)}".</span>`;
          feed.appendChild(entry);
          feed.scrollTop = feed.scrollHeight;
        }
      } catch (err) {
        alert('Failed to parse system JSON file.');
      }
    };
    reader.readAsText(file);
  }

  function importCampaignFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (!parsed || (!Array.isArray(parsed.characters) && !parsed.systemTemplate)) {
          alert('Invalid campaign JSON file.');
          return;
        }
        applyCampaignState(parsed, `Imported campaign from "${file.name}".`);
        saveCampaignNow(false);
      } catch (err) {
        alert('Failed to parse campaign JSON file.');
      }
    };
    reader.readAsText(file);
  }

  const btnExportSystem = document.getElementById('btn-export-system');
  const btnImportSystem = document.getElementById('btn-import-system');
  const btnExportCampaign = document.getElementById('btn-export-campaign');
  const btnImportCampaign = document.getElementById('btn-import-campaign');
  const btnResetCampaign = document.getElementById('btn-reset-campaign');
  const fileInputSystem = document.getElementById('file-input-system');
  const fileInputCampaign = document.getElementById('file-input-campaign');

  if (btnExportSystem) {
    btnExportSystem.addEventListener('click', (e) => {
      e.stopPropagation();
      exportSystemJson();
    });
  }
  if (btnImportSystem && fileInputSystem) {
    btnImportSystem.addEventListener('click', (e) => {
      e.stopPropagation();
      fileInputSystem.value = '';
      fileInputSystem.click();
    });
    fileInputSystem.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        importSystemFile(e.target.files[0]);
      }
    });
  }
  if (btnExportCampaign) {
    btnExportCampaign.addEventListener('click', (e) => {
      e.stopPropagation();
      exportCampaignJson();
    });
  }
  if (btnImportCampaign && fileInputCampaign) {
    btnImportCampaign.addEventListener('click', (e) => {
      e.stopPropagation();
      fileInputCampaign.value = '';
      fileInputCampaign.click();
    });
    fileInputCampaign.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        importCampaignFile(e.target.files[0]);
      }
    });
  }
  if (btnResetCampaign) {
    btnResetCampaign.addEventListener('click', (e) => {
      e.stopPropagation();
      if (confirm('Reset tabletop to a fresh default state and clear local auto-save?')) {
        localStorage.removeItem(getStorageKey());
        openCampaignDB().then(db => {
          const tx = db.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).delete(getIDBKey());
        }).catch(() => {});

        const defaultState = {
          systemTemplate: JSON.parse(JSON.stringify(SYSTEM_TEMPLATES.dcc)),
          userProfile: {
            handle: personHandleInput ? personHandleInput.value.trim() : '',
            role: S.currentUserRole,
            notes: '',
            avatar: isSafeAvatarDataUrl(S.localUserAvatar) ? S.localUserAvatar : '',
            sheetVisible: false,
            left: 1202,
            top: 1550,
            zIndex: 12
          },
          characters: [],
          notes: [],
          maps: [],
          standees: [],
          tableTokens: [],
          clocks: [],
          rosterPlayers: [],
          promotedPeers: {}
        };
        applyCampaignState(defaultState, 'Tabletop reset to default state.');
        saveCampaignNow(false);
      }
    });
  }

  // Load saved campaign state on startup or world switch (localStorage first, IndexedDB fallback)
  function loadCampaignFromStorage(fallbackSystemKey = null) {
    try {
      const raw = localStorage.getItem(getStorageKey());
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (Array.isArray(parsed.characters) || parsed.systemTemplate)) {
          applyCampaignState(parsed, null);
          return Promise.resolve(true);
        }
      }
    } catch (_) {}

    return openCampaignDB().then(db => new Promise(resolve => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(getIDBKey());
      req.onsuccess = () => {
        if (req.result) {
          applyCampaignState(req.result, null);
          resolve(true);
        } else {
          resolve(false);
        }
      };
      req.onerror = () => resolve(false);
    })).catch(() => false).then(loaded => {
      if (!loaded && fallbackSystemKey) {
        const tpl = SYSTEM_TEMPLATES[fallbackSystemKey] || SYSTEM_TEMPLATES.dcc;
        document.querySelectorAll('.gm-player-sheet').forEach(el => el.remove());
        applyCampaignState({
          systemTemplate: JSON.parse(JSON.stringify(tpl)),
          characters: [],
          notes: [],
          maps: [],
          standees: [],
          tableTokens: [],
          clocks: [],
          teamGoals: [],
          rosterPlayers: [],
          promotedPeers: {},
          feedLog: [],
          lockedDice: []
        }, null, true);
      } else if (!loaded && S.standees.length === 0) {
        S.standees = [];
        renderTableStandees();
      }
      return loaded;
    });
  }
  window.loadActiveWorldCampaign = loadCampaignFromStorage;
  if (!(new URLSearchParams(window.location.search).get('room') || '').trim() && !isDemoModeSession) {
    loadCampaignFromStorage();
  }

  window.serializeCampaignState = serializeCampaignState;
  window.applyCampaignState = applyCampaignState;
  return { getStorageKey, serializeCampaignState, saveLocalFeedSnapshot, saveCampaignNow, applyCampaignState };
};
