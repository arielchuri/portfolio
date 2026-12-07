(function initSessionLobby() {
  const modal = document.getElementById('session-lobby-modal');
  if (!modal) return;
  const nameInput = document.getElementById('lobby-name-input');
  const roleTabs = document.getElementById('lobby-role-tabs');
  const inviteBanner = document.getElementById('lobby-invite-banner');
  const inviteRoomLabel = document.getElementById('lobby-invite-room-label');
  const roomGroup = document.getElementById('lobby-room-group');
  const tabHost = document.getElementById('lobby-tab-host');
  const tabJoin = document.getElementById('lobby-tab-join');
  const hostPanel = document.getElementById('lobby-host-panel');
  const worldSelect = document.getElementById('lobby-world-select');
  const judgePassInput = document.getElementById('lobby-judge-pass-input');
  const judgePassStatus = document.getElementById('lobby-judge-pass-status');
  const judgePassErr = document.getElementById('lobby-judge-pass-err');
  const newWorldBtn = document.getElementById('lobby-new-world');

  async function hashJudgePassword(raw) {
    const text = String(raw || '');
    if (!text) return '';
    try {
      if (window.crypto && window.crypto.subtle && window.TextEncoder) {
        const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(`dankelf-judge:${text}`));
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (_) {}
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 'fnv-' + (h >>> 0).toString(16);
  }

  function refreshJudgePasswordUI() {
    if (!judgePassInput || !judgePassStatus) return;
    const worlds = getWorlds();
    const chosen = worlds.find(w => w.id === (worldSelect ? worldSelect.value : ''));
    const hasPass = !!(chosen && chosen.judgePassHash);
    judgePassInput.value = '';
    if (judgePassErr) { judgePassErr.style.display = 'none'; judgePassErr.textContent = ''; }
    judgePassStatus.textContent = hasPass ? 'Password required' : 'Optional (unprotected)';
    judgePassInput.placeholder = hasPass ? 'Enter Judge password for this world...' : 'Optional — type to protect this world';
  }
  const importWorldBtn = document.getElementById('lobby-import-world');
  const roomInput = document.getElementById('lobby-room-input');
  const copyInviteBtn = document.getElementById('lobby-copy-invite');
  const enterBtn = document.getElementById('lobby-enter-btn');
  const badge = document.getElementById('lobby-conn-badge');

  const WORLDS_KEY = 'dankelf_worlds_v1';
  let loadedWorldId = localStorage.getItem('dankelf_active_world') || 'default';
  let selectedRole = 'gm';
  const params = new URLSearchParams(window.location.search);
  const urlRoom = (params.get('room') || '').trim();
  const isInviteJoin = !!urlRoom;
  const isDemoMode = !isInviteJoin && (
    params.get('demo') === '1' ||
    params.get('demo') === 'true' ||
    document.body.dataset.demoMode === 'true'
  );

  // Pre-fill display name with last name entered in this browser
  nameInput.value = (localStorage.getItem('dankelf_display_name') || '').trim();

  // Load or seed worlds list
  function getWorlds() {
    try {
      const raw = JSON.parse(localStorage.getItem(WORLDS_KEY) || '[]');
      if (Array.isArray(raw) && raw.length) return raw;
    } catch (_) {}
    const def = [{ id: 'default', name: 'Default Campaign', updatedAt: new Date().toISOString() }];
    localStorage.setItem(WORLDS_KEY, JSON.stringify(def));
    return def;
  }

  function renderWorlds(selectId) {
    const worlds = getWorlds();
    const activeId = selectId || localStorage.getItem('dankelf_active_world') || worlds[0].id;
    worldSelect.innerHTML = '';
    worlds.forEach(w => {
      const opt = document.createElement('option');
      opt.value = w.id;
      opt.textContent = w.name;
      if (w.id === activeId) opt.selected = true;
      worldSelect.appendChild(opt);
    });
  }
  renderWorlds();
  refreshJudgePasswordUI();

  function setRole(role) {
    selectedRole = (!isInviteJoin && role === 'gm') ? 'gm' : 'observer';
    const isGm = selectedRole === 'gm';
    hostPanel.style.display = isGm ? 'block' : 'none';
    tabHost.style.background = isGm ? 'var(--mimeo-violet, #38145c)' : 'transparent';
    tabHost.style.color = isGm ? 'var(--cream-paper, #f6efdc)' : 'var(--mimeo-violet, #38145c)';
    tabJoin.style.background = !isGm ? 'var(--mimeo-violet, #38145c)' : 'transparent';
    tabJoin.style.color = !isGm ? 'var(--cream-paper, #f6efdc)' : 'var(--mimeo-violet, #38145c)';
  }

  if (isInviteJoin) {
    roomInput.value = urlRoom;
    if (roleTabs) roleTabs.style.display = 'none';
    if (roomGroup) roomGroup.style.display = 'none';
    if (inviteBanner) inviteBanner.style.display = 'block';
    if (inviteRoomLabel) inviteRoomLabel.textContent = urlRoom;
    setRole('observer');
  } else {
    const savedRoom = localStorage.getItem('dankelf_room_code');
    if (savedRoom) roomInput.value = savedRoom;
    setRole('observer');
  }

  tabHost.addEventListener('click', () => { if (!isInviteJoin) { setRole('gm'); refreshJudgePasswordUI(); } });
  tabJoin.addEventListener('click', () => setRole('observer'));

  function slugifyWorldRoomCode(worldName) {
    return String(worldName || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'taverna-1';
  }

  newWorldBtn.addEventListener('click', async () => {
    const name = prompt('New World Name:', 'New Campaign');
    if (!name || !name.trim()) return;
    const passPrompt = prompt('Optional Judge Password for this world (leave blank for none):', '');
    const judgePassHash = (passPrompt && passPrompt.trim()) ? await hashJudgePassword(passPrompt.trim()) : '';
    const cleanName = name.trim();
    const slug = slugifyWorldRoomCode(cleanName);
    const worlds = getWorlds();
    const id = 'world-' + Date.now().toString(36);
    worlds.push({ id, name: cleanName, roomCode: slug, judgePassHash, updatedAt: new Date().toISOString() });
    localStorage.setItem(WORLDS_KEY, JSON.stringify(worlds));
    renderWorlds(id);
    refreshJudgePasswordUI();
    if (roomInput && !isInviteJoin) {
      roomInput.value = slug;
      localStorage.setItem('dankelf_room_code', slug);
    }
  });

  if (worldSelect) {
    worldSelect.addEventListener('change', () => {
      if (isInviteJoin || !roomInput) return;
      const worlds = getWorlds();
      const chosen = worlds.find(w => w.id === worldSelect.value);
      if (chosen) {
        const code = chosen.roomCode || slugifyWorldRoomCode(chosen.name);
        roomInput.value = code;
        localStorage.setItem('dankelf_room_code', code);
      }
      refreshJudgePasswordUI();
    });
  }

  importWorldBtn.addEventListener('click', () => {
    const fileIn = document.getElementById('file-input-campaign');
    if (fileIn) fileIn.click();
  });

  if (roomInput) {
    roomInput.addEventListener('input', () => {
      if (!isInviteJoin) {
        const code = (roomInput.value || '').trim();
        if (code) localStorage.setItem('dankelf_room_code', code);
      }
    });
  }

  copyInviteBtn.addEventListener('click', () => {
    const code = (roomInput.value || 'taverna-1').trim();
    if (!isInviteJoin && code) localStorage.setItem('dankelf_room_code', code);
    const url = new URL(window.location.href);
    url.searchParams.set('room', code);
    navigator.clipboard?.writeText(url.toString()).then(() => {
      badge.textContent = 'Invite copied';
      setTimeout(() => { badge.textContent = 'Ready'; }, 1800);
    });
  });

  enterBtn.addEventListener('click', async () => {
    const typedName = (nameInput.value || '').trim();
    const displayName = typedName || (selectedRole === 'gm' ? 'Judge' : 'Observer');
    if (typedName) {
      localStorage.setItem('dankelf_display_name', typedName);
    } else {
      localStorage.removeItem('dankelf_display_name');
    }

    if (selectedRole === 'gm' && worldSelect.value) {
      const worlds = getWorlds();
      const chosenWorld = worlds.find(w => w.id === worldSelect.value);
      const enteredPass = judgePassInput ? judgePassInput.value.trim() : '';
      if (chosenWorld && chosenWorld.judgePassHash) {
        const enteredHash = enteredPass ? await hashJudgePassword(enteredPass) : '';
        if (enteredHash !== chosenWorld.judgePassHash) {
          if (judgePassErr) {
            judgePassErr.textContent = 'Incorrect Judge password for this world.';
            judgePassErr.style.display = 'block';
          }
          if (judgePassInput) judgePassInput.focus();
          return;
        }
      } else if (chosenWorld && enteredPass) {
        chosenWorld.judgePassHash = await hashJudgePassword(enteredPass);
        localStorage.setItem(WORLDS_KEY, JSON.stringify(worlds));
      }
      const targetWorld = worldSelect.value;
      localStorage.setItem('dankelf_active_world', targetWorld);
      if (targetWorld !== loadedWorldId && window.loadActiveWorldCampaign) {
        loadedWorldId = targetWorld;
        await window.loadActiveWorldCampaign('dcc');
      }
    }

    if (window.setUserRole) {
      window.setUserRole(selectedRole === 'gm' ? 'gm' : 'observer', true);
    } else {
      const roleBtn = document.getElementById(selectedRole === 'gm' ? 'person-role-gm' : 'person-role-observer');
      if (roleBtn) roleBtn.click();
    }

    const handleEl = document.getElementById('person-handle-input');
    if (handleEl) {
      handleEl.value = displayName;
      handleEl.dispatchEvent(new Event('input', { bubbles: true }));
    }

    const code = (roomInput.value || 'taverna-1').trim();
    if (window.joinP2PRoom) window.joinP2PRoom(code);
    modal.style.display = 'none';
  });

  // Portfolio / Sample Demo Mode (?demo=1 or <body data-demo-mode="true">): skip lobby and seed a clickable tabletop
  if (isDemoMode) {
    modal.style.display = 'none';
    if (window.setUserRole) {
      window.setUserRole('gm', true);
    }
    const handleEl = document.getElementById('person-handle-input');
    if (handleEl) {
      handleEl.value = 'Guest';
      handleEl.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const demoRoom = `demo-${Math.random().toString(36).slice(2, 8)}`;
    if (window.joinP2PRoom) window.joinP2PRoom(demoRoom);

    setTimeout(() => {
      const existingSheets = document.querySelectorAll('.letter-paper-sheet:not(#person-sheet):not(.gm-player-sheet)');
      if (existingSheets.length > 0) return;

      // 1. Starter Tabloid Map with an anchored Post-it note & explorer standee
      let mapEl = null;
      const btnTabloid = document.getElementById('btn-create-tabloid');
      if (btnTabloid) {
        btnTabloid.click();
        mapEl = document.querySelector('.paper-format-tabloid');
        if (mapEl) {
          mapEl.style.left = '1120px';
          mapEl.style.top = '2060px';
          const plate = mapEl.querySelector('.bar-title-plate');
          if (plate) plate.textContent = 'Crypt of the Slime King';
          const shapes = mapEl.querySelector('.map-shapes-group');
          if (shapes) {
            shapes.innerHTML =
              '<rect x="110" y="90" width="260" height="190" fill="rgba(111,169,222,0.16)" stroke="#6fa9de" stroke-width="4" stroke-linejoin="round"/>' +
              '<rect x="370" y="155" width="110" height="60" fill="rgba(111,169,222,0.16)" stroke="#6fa9de" stroke-width="4" stroke-linejoin="round"/>' +
              '<circle cx="575" cy="185" r="95" fill="rgba(111,169,222,0.16)" stroke="#6fa9de" stroke-width="4"/>';
          }
          if (window.syncSheetZGroup) window.syncSheetZGroup(mapEl);
        }
      }

      // 2. Anchored Sticky Note on the Map explaining quick interactions
      const btnSticky = document.getElementById('btn-create-sticky');
      if (btnSticky && mapEl) {
        btnSticky.click();
        const stickies = document.querySelectorAll('.paper-format-sticky');
        const sticky = stickies[stickies.length - 1];
        if (sticky) {
          const ta = sticky.querySelector('.sticky-note-textarea');
          if (ta) {
            ta.value = 'Welcome to Dark Elf VTT!\n\n- Click any paper to maximize & edit\n- Roll 3D dice (d20 button)\n- Try DCC menu for 0-level peasants & Beast-o-Matic monsters\n- Space + drag to pan, Alt + drag to orbit 3D';
            ta.dispatchEvent(new Event('input', { bubbles: true }));
          }
          sticky.dataset.anchorSheetKey = `map:${mapEl.dataset.mapId}`;
          sticky.dataset.anchorU = '580';
          sticky.dataset.anchorV = '24';
          if (window.syncAnchoredStickiesForSheet) window.syncAnchoredStickiesForSheet(mapEl);
        }
      }

      // 3. Pre-filled DCC 0-Level Character Sheet + linked Standee
      const btnZero = document.getElementById('btn-sys-dcc-zero-filled');
      if (btnZero) {
        btnZero.click();
        const zeroEl = document.querySelector('.character-sheet.is-zero-level');
        if (zeroEl) {
          zeroEl.style.left = '800px';
          zeroEl.style.top = '2200px';
          zeroEl.querySelector('.btn-create-standee')?.click();
        }
      }

      // 4. Beast-o-Matic Monster Index Card + Creature Standee on top
      if (window.DarkElf && typeof window.DarkElf.spawnBeastomaticMonster === 'function') {
        const res = window.DarkElf.spawnBeastomaticMonster(1);
        if (res && res.cardEl) {
          res.cardEl.style.left = '1620px';
          res.cardEl.style.top = '2470px';
          if (window.syncAnchoredStandeesForMap) window.syncAnchoredStandeesForMap(res.cardEl, 1);
          if (window.syncSheetZGroup) window.syncSheetZGroup(res.cardEl);
        }
      }

      document.getElementById('btn-zoom-reset')?.click();
    }, 100);
  }
})();
