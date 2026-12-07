// 5. WebRTC P2P DataChannel + BroadcastChannel Transport & 10-Seat Rotated Perimeter
window.DarkElf = window.DarkElf || { state: {}, dom: {}, fn: {} };
window.DarkElf.initP2P = function(host) {
  const S = host;
  const {
    tableWorld,
    tabletop,
    loadLocalPlayerFolders,
    isAssigneeMatchLocal,
    renderFolderTabs,
    GM_SEAT,
    PLAYER_SEATS,
    ALL_SEATS_MAP,
    rotatePointCW,
    getSheetBaseDimensions,
    worldToViewRect,
    positionCircleForSeat,
    scheduleAutoSave,
    setRole,
    setPlayerSeat,
    getSheetLookupKey,
    findSheetByLookupKey,
    renderSettingsRoster,
    getLocalOwnerColor,
    screenClientToCanonicalWorld,
    updateStandeeMapAnchor,
    isBoardAnchorSheet,
    syncStandeeMapScaleForEl,
    syncTokenZIndex,
    personSheet,
    togglePersonSheet,
    personHandleInput,
    isSafeAvatarDataUrl,
    renderAvatarElement,
    getStorageKey,
    serializeCampaignState,
    applyCampaignState
  } = host;

  const PEER_COLORS = ['#0f5e59', '#254b8c', '#854d0e', '#5b21b6', '#166534', '#9d174d', '#1e40af', '#3f6212', '#7c2d12'];

  let localPeerId = sessionStorage.getItem('dankelf_peer_id');
  if (!localPeerId) {
    localPeerId = 'peer-' + Math.random().toString(36).slice(2, 9);
    sessionStorage.setItem('dankelf_peer_id', localPeerId);
  }

  function hashPeerColor(id) {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return PEER_COLORS[h % PEER_COLORS.length];
  }

  function getCanonicalActorColor(role, peerId, fallbackColor = null) {
    if (role === 'gm') return '#9e2a15';
    if (fallbackColor && fallbackColor !== '#9e2a15') return fallbackColor;
    return hashPeerColor(peerId || 'player');
  }
  window.getCanonicalActorColor = getCanonicalActorColor;
  window.getLocalActorColor = () => {
    if (S.currentUserRole === 'gm') return '#9e2a15';
    const rp = S.rosterPlayers.find(x => x && (x.id === S.localOwnerId || x.id === localPeerId));
    if (rp && rp.color) return rp.color;
    if (S.localAssignedColor) return S.localAssignedColor;
    return getCanonicalActorColor(S.currentUserRole, S.localOwnerId || localPeerId);
  };

  function syncLocalAvatarColor() {
    const color = window.getLocalActorColor();
    const uCircle = document.getElementById('user-avatar-circle');
    const mCircle = document.getElementById('minimap-person-circle');
    const pSheet = document.getElementById('person-sheet');
    if (uCircle) uCircle.style.background = color;
    if (mCircle) mCircle.style.background = color;
    if (pSheet) pSheet.style.setProperty('--sheet-owner-color', color);
    if (window.syncAllAssociatedColors) window.syncAllAssociatedColors();
    if (window.refreshTableStandees) window.refreshTableStandees();
    if (window.refreshTableTokens) window.refreshTableTokens();
    return color;
  }
  window.syncLocalAvatarColor = syncLocalAvatarColor;
  syncLocalAvatarColor();

  const urlParams = new URLSearchParams(window.location.search);
  const invitedRoomParam = (urlParams.get('room') || '').trim();
  const isInvitedPlayer = !!invitedRoomParam;
  let activeRoom = (invitedRoomParam || localStorage.getItem('dankelf_room_code') || 'taverna-1').trim();
  const roomInput = document.getElementById('p2p-room-input');
  const settingsRoomInput = document.getElementById('settings-room-input');
  const settingsInviteUrl = document.getElementById('settings-invite-url');
  const btnSettingsJoin = document.getElementById('btn-settings-join');
  const btnSettingsCopyInvite = document.getElementById('btn-settings-copy-invite');
  const statusBadge = document.getElementById('p2p-status');
  const peersListEl = document.getElementById('p2p-peers-list');
  const btnJoinRoom = document.getElementById('btn-p2p-join');
  const btnCopyInvite = document.getElementById('btn-p2p-copy');
  const minimapContainer = document.getElementById('minimap-container');

  if (isInvitedPlayer) {
    if (settingsRoomInput) {
      settingsRoomInput.readOnly = true;
      settingsRoomInput.title = 'Joined via invite link';
    }
    if (btnSettingsJoin) btnSettingsJoin.style.display = 'none';
    if (btnSettingsCopyInvite) btnSettingsCopyInvite.style.display = 'none';
    if (settingsInviteUrl) settingsInviteUrl.style.display = 'none';
    if (roomInput) {
      roomInput.readOnly = true;
      roomInput.title = 'Joined via invite link';
    }
    if (btnJoinRoom) btnJoinRoom.style.display = 'none';
    if (btnCopyInvite) btnCopyInvite.style.display = 'none';
  }

  function getInviteUrlForRoom(code) {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('room', code || activeRoom);
      url.hash = '';
      return url.toString();
    } catch (_) {
      return `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(code || activeRoom)}`;
    }
  }

  function syncRoomUI(code) {
    if (roomInput) roomInput.value = code;
    if (settingsRoomInput) settingsRoomInput.value = code;
    if (settingsInviteUrl) settingsInviteUrl.value = getInviteUrlForRoom(code);
  }
  syncRoomUI(activeRoom);

  // Map of peerId -> { id, handle, role, seatId, color, lastSeen, pc, dc }
  const peers = new Map();
  let bcSignal = null;
  let phpPollTimer = null;
  let lastPhpSignalTs = 0;
  let phpAvailable = window.location.protocol !== 'file:';

  const localJoinedAt = Date.now();
  function getLocalPresence() {
    const handleVal = personHandleInput ? (personHandleInput.value.trim() || (S.currentUserRole === 'gm' ? 'Judge' : S.currentUserRole === 'observer' ? 'Observer' : 'Player')) : 'Player';
    return {
      id: localPeerId,
      joinedAt: localJoinedAt,
      assignedPlayerId: S.currentUserRole === 'player' ? (S.localOwnerId || localPeerId) : null,
      handle: handleVal,
      role: S.currentUserRole,
      seatId: S.currentUserRole === 'observer' ? null : S.currentSeatId,
      color: window.getLocalActorColor ? window.getLocalActorColor() : getCanonicalActorColor(S.currentUserRole, localPeerId),
      avatar: isSafeAvatarDataUrl(S.localUserAvatar) ? S.localUserAvatar : ''
    };
  }

  function resolvePeerSeats() {
    const occupiedPlayerSeats = new Set();

    // Check if local seated player needs to yield seat to an older/lower-id player claiming the same seat
    if (S.currentUserRole === 'player') {
      let conflictWithHigherPriorityPeer = false;
      peers.forEach(peer => {
        if (peer.role === 'player' && peer.seatId === S.currentSeatId && peer.id < localPeerId) {
          conflictWithHigherPriorityPeer = true;
        }
        if (peer.role === 'player' && peer.seatId && peer.id < localPeerId) {
          occupiedPlayerSeats.add(peer.seatId);
        }
      });
      if (conflictWithHigherPriorityPeer) {
        const freeSeat = PLAYER_SEATS.find(s => !occupiedPlayerSeats.has(s.id));
        if (freeSeat && freeSeat.id !== S.currentSeatId) {
          setPlayerSeat(freeSeat.id, true);
          setTimeout(() => {
            if (window.broadcastP2PPresence) window.broadcastP2PPresence();
          }, 50);
        }
      }
      occupiedPlayerSeats.add(S.currentSeatId);
    }

    // Assign each remote peer their canonical seat (Judge alone on gm-0; Players on 9 seats; Observers unseated)
    const sortedPeers = Array.from(peers.values()).sort((a, b) => a.id.localeCompare(b.id));
    sortedPeers.forEach(peer => {
      if (peer.role === 'gm') {
        peer.resolvedSeat = GM_SEAT;
      } else if (peer.role === 'observer') {
        peer.resolvedSeat = null;
      } else {
        if (peer.seatId && ALL_SEATS_MAP.has(peer.seatId) && peer.seatId !== 'gm-0' && !occupiedPlayerSeats.has(peer.seatId)) {
          occupiedPlayerSeats.add(peer.seatId);
          peer.resolvedSeat = ALL_SEATS_MAP.get(peer.seatId);
        } else {
          const fallbackSeat = PLAYER_SEATS.find(s => !occupiedPlayerSeats.has(s.id)) || PLAYER_SEATS[0];
          occupiedPlayerSeats.add(fallbackSeat.id);
          peer.resolvedSeat = fallbackSeat;
        }
      }
    });
  }

  function applyJudgeRoleGrantLocally(grant) {
    if (!grant || S.currentUserRole === 'gm') return;
    const nextRole = grant.role === 'player' ? 'player' : 'observer';
    const prevRole = S.currentUserRole;
    const prevOwner = S.localOwnerId;
    if (nextRole === 'player') {
      const effPlayerId = grant.playerId || localPeerId;
      S.localOwnerId = effPlayerId;
      sessionStorage.setItem('dankelf_assigned_player_id', effPlayerId);
      if (grant.color) {
        S.localAssignedColor = grant.color;
        sessionStorage.setItem('dankelf_assigned_player_color', grant.color);
      }
      if (grant.name && personHandleInput && grant.playerId && grant.playerId !== localPeerId) {
        personHandleInput.value = grant.name;
      }
      loadLocalPlayerFolders();
      setRole('player', true, true);
      if (prevRole !== 'player' || prevOwner !== effPlayerId) {
        const feed = document.getElementById('feed');
        if (feed) {
          const entry = document.createElement('div');
          entry.className = 'feed-entry roll-entry';
          entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">Judge seated you as a Player${grant.name ? ` (<strong>${escapeHtml(grant.name)}</strong>)` : ''}. Your table seat and folders are now active.</span>`;
          feed.appendChild(entry);
          feed.scrollTop = feed.scrollHeight;
        }
      }
    } else {
      S.localAssignedColor = null;
      S.localOwnerId = localPeerId;
      sessionStorage.removeItem('dankelf_assigned_player_id');
      sessionStorage.removeItem('dankelf_assigned_player_color');
      loadLocalPlayerFolders();
      setRole('observer', true, true);
      if (prevRole !== 'observer') {
        const feed = document.getElementById('feed');
        if (feed) {
          const entry = document.createElement('div');
          entry.className = 'feed-entry';
          entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">Judge moved you to Observer.</span>`;
          feed.appendChild(entry);
          feed.scrollTop = feed.scrollHeight;
        }
      }
    }
    syncLocalAvatarColor();
    updatePeersUI();
    broadcastP2PPresence();
  }
  window.applyJudgeRoleGrantLocally = applyJudgeRoleGrantLocally;

  function judgeSetPeerRole(peerId, targetRole, targetRosterPlayerId = null) {
    if (S.currentUserRole !== 'gm' || !peerId) return;
    const peer = peers.get(peerId);
    if (!peer || peer.role === 'gm') return;

    if (targetRole === 'player') {
      let playerId = targetRosterPlayerId || peer.assignedPlayerId || peer.id;
      let playerName = (peer.handle && peer.handle.trim()) || 'Player';
      let playerColor = getCanonicalActorColor('player', playerId, peer.color);

      if (targetRosterPlayerId) {
        const rp = S.rosterPlayers.find(x => x.id === targetRosterPlayerId);
        if (rp) {
          playerId = rp.id;
          playerName = rp.name;
          playerColor = rp.color;
        }
      } else {
        const existingRp = S.rosterPlayers.find(x => x.id === playerId);
        if (!existingRp) {
          S.rosterPlayers.push({ id: playerId, name: playerName, color: playerColor });
        } else {
          playerColor = existingRp.color;
        }
      }

      peer.role = 'player';
      peer.assignedPlayerId = playerId;
      peer.handle = playerName;
      peer.color = playerColor;
      S.promotedPeers[peer.id] = { role: 'player', playerId, name: playerName, color: playerColor };

      broadcastP2PPayload({
        type: 'ROLE_GRANT',
        msgId: 'rg-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        targetPeerId: peer.id,
        role: 'player',
        playerId,
        name: playerName,
        color: playerColor
      });

      const feed = document.getElementById('feed');
      if (feed) {
        const entry = document.createElement('div');
        entry.className = 'feed-entry';
        entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">Seated <strong>${escapeHtml(playerName)}</strong> as a Player.</span>`;
        feed.appendChild(entry);
        feed.scrollTop = feed.scrollHeight;
      }
    } else {
      peer.role = 'observer';
      peer.assignedPlayerId = null;
      S.promotedPeers[peer.id] = { role: 'observer', playerId: null, name: peer.handle, color: null };

      broadcastP2PPayload({
        type: 'ROLE_GRANT',
        msgId: 'rg-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        targetPeerId: peer.id,
        role: 'observer'
      });

      const feed = document.getElementById('feed');
      if (feed) {
        const entry = document.createElement('div');
        entry.className = 'feed-entry';
        entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">Moved <strong>${escapeHtml(peer.handle || 'Player')}</strong> to Observer.</span>`;
        feed.appendChild(entry);
        feed.scrollTop = feed.scrollHeight;
      }
    }

    updatePeersUI();
    renderSettingsRoster();
    renderFolderTabs();
    if (window.syncAllAssociatedColors) window.syncAllAssociatedColors();
    scheduleAutoSave();
  }
  window.judgeSetPeerRole = judgeSetPeerRole;

  window.hasRemoteJudge = () => Array.from(peers.values()).some(p => p.role === 'gm');

  function updatePeersUI() {
    resolvePeerSeats();
    const remoteGmPeer = Array.from(peers.values()).find(p => p.role === 'gm');
    const gmRoleBtn = document.getElementById('person-role-gm');
    if (gmRoleBtn) {
      gmRoleBtn.style.display = (isInvitedPlayer || !!remoteGmPeer) ? 'none' : '';
    }
    const remoteIsOlderJudge = !!(remoteGmPeer && (
      (Number.isFinite(remoteGmPeer.joinedAt) && remoteGmPeer.joinedAt < localJoinedAt) ||
      (remoteGmPeer.joinedAt === localJoinedAt && remoteGmPeer.id < localPeerId)
    ));
    if (S.currentUserRole === 'gm' && remoteIsOlderJudge) {
      if (window.setUserRole) window.setUserRole('observer', true);
      const feed = document.getElementById('feed');
      if (feed) {
        const entry = document.createElement('div');
        entry.className = 'feed-entry';
        entry.innerHTML = `<span class="timestamp">[SYS]</span> <span class="content">This room already has a Judge (${escapeHtml(remoteGmPeer.handle || 'Judge')}) — switched to Observer.</span>`;
        feed.appendChild(entry);
        feed.scrollTop = feed.scrollHeight;
      }
    }
    const localColor = syncLocalAvatarColor();

    const count = peers.size;
    if (statusBadge) {
      const modeTag = phpAvailable ? '' : ' · Same-Container Local Sync';
      statusBadge.innerText = `Room: ${activeRoom} (${count} peer${count === 1 ? '' : 's'}${modeTag})`;
      statusBadge.title = phpAvailable
        ? 'Server signaling active (works across containers, browsers, and devices)'
        : 'No signal.php server detected — BroadcastChannel only works across tabs in the same browser container/origin';
    }
    if (peersListEl) {
      peersListEl.innerHTML = '';

      const localSeatObj = ALL_SEATS_MAP.get(S.currentSeatId) || PLAYER_SEATS[0];
      const selfRow = document.createElement('div');
      selfRow.className = 'p2p-peer-row';
      const selfName = personHandleInput ? (personHandleInput.value.trim() || 'Player') : 'Player';
      const selfRoleLabel = S.currentUserRole === 'gm' ? 'Judge' : S.currentUserRole === 'observer' ? 'Observer' : 'Player';
      const selfSeatText = S.currentUserRole === 'observer' ? 'Watching' : localSeatObj.label;
      selfRow.innerHTML = `
        <span><span class="p2p-peer-dot" style="background: ${S.currentUserRole === 'observer' ? '#7a6f85' : localColor};"></span><strong>${escapeHtml(selfName)}</strong> (You — ${escapeHtml(selfSeatText)})</span>
        <span style="font-weight:700; text-transform:uppercase;">${selfRoleLabel}</span>
      `;
      peersListEl.appendChild(selfRow);

      const connectedPlayerIds = new Set(Array.from(peers.values()).filter(x => x.role === 'player').map(x => x.assignedPlayerId || x.id));
      const offlineRoster = S.rosterPlayers.filter(rp => rp && rp.id && !connectedPlayerIds.has(rp.id));

      peers.forEach(peer => {
        const seat = peer.resolvedSeat;
        const rpMatch = peer.assignedPlayerId ? S.rosterPlayers.find(x => x.id === peer.assignedPlayerId) : S.rosterPlayers.find(x => x.id === peer.id);
        peer.color = (rpMatch && rpMatch.color) || getCanonicalActorColor(peer.role, peer.assignedPlayerId || peer.id, peer.color);
        const row = document.createElement('div');
        row.className = 'p2p-peer-row';
        row.style.gap = '0.3rem';
        const rtcState = (peer.dc && peer.dc.readyState === 'open') ? 'WebRTC P2P' : 'Local Sync';
        const roleLabel = peer.role === 'gm' ? 'Judge' : peer.role === 'observer' ? 'Observer' : 'Player';
        const seatLabel = seat ? seat.label : 'Observer (No Seat)';
        row.innerHTML = `
          <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"><span class="p2p-peer-dot" style="background: ${peer.role === 'observer' ? '#7a6f85' : peer.color};"></span><strong>${escapeHtml(peer.handle || 'Peer')}</strong> (${escapeHtml(seatLabel)})</span>
          <span style="font-size:0.64rem; color: var(--mimeo-violet-dim); white-space:nowrap;">${roleLabel} · ${rtcState}</span>
        `;
        if (S.currentUserRole === 'gm' && peer.role === 'observer') {
          const mkBtn = document.createElement('button');
          mkBtn.type = 'button';
          mkBtn.className = 'inv-mini-btn btn-make-player';
          mkBtn.dataset.peerId = peer.id;
          mkBtn.textContent = 'Make Player';
          mkBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            judgeSetPeerRole(peer.id, 'player', null);
          });
          row.appendChild(mkBtn);
          if (offlineRoster.length > 0) {
            const seatSel = document.createElement('select');
            seatSel.className = 'folder-card-select btn-seat-as-roster';
            seatSel.dataset.peerId = peer.id;
            seatSel.style.maxWidth = '105px';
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
              if (seatSel.value) judgeSetPeerRole(peer.id, 'player', seatSel.value);
            });
            row.appendChild(seatSel);
          }
        } else if (S.currentUserRole === 'gm' && peer.role === 'player') {
          const unBtn = document.createElement('button');
          unBtn.type = 'button';
          unBtn.className = 'inv-mini-btn btn-unseat-player';
          unBtn.dataset.peerId = peer.id;
          unBtn.textContent = 'Unseat';
          unBtn.title = 'Move player back to Observer';
          unBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            judgeSetPeerRole(peer.id, 'observer');
          });
          row.appendChild(unBtn);
        }
        peersListEl.appendChild(row);
      });
    }

    renderPerimeterPeerCircles();
    if (window.syncGMPlayerFolders) {
      window.syncGMPlayerFolders(Array.from(peers.values()).filter(p => p.role === 'player'));
    }
    if (window.refreshCharacterAssignments) {
      window.refreshCharacterAssignments();
    }
  }
  window.refreshPeersUI = updatePeersUI;
  window.getPlayerPeers = () => Array.from(peers.values()).filter(p => p.role === 'player');
  window.getObserverPeers = () => Array.from(peers.values()).filter(p => p.role === 'observer');

  function renderPerimeterPeerCircles() {
    document.querySelectorAll('.peer-avatar-circle, .minimap-peer-circle').forEach(el => el.remove());

    peers.forEach(peer => {
      if (peer.role === 'observer' || !peer.resolvedSeat) return;
      const seat = peer.resolvedSeat;
      const peerTitle = `${peer.handle || 'Peer'} (${peer.role === 'gm' ? 'Judge' : 'Player'}) — ${seat.label}`;

      // 1. Tabletop Perimeter Circle (Rotated by currentViewRotation; Zero Contact with 3000x3000 tabletop)
      const tCircle = document.createElement('div');
      tCircle.className = 'peer-avatar-circle';
      tCircle.dataset.peerId = peer.id;
      tCircle.title = peerTitle;
      tCircle.style.background = peer.color;
      renderAvatarElement(tCircle, peer.avatar);
      tCircle.addEventListener('click', (e) => {
        e.stopPropagation();
        if (personSheet && (personSheet.style.display === 'none' || !personSheet.style.display)) {
          togglePersonSheet(e);
        }
      });
      tableWorld.appendChild(tCircle);

      // 2. Outside-of-Minimap Perimeter Circle (Rotated by currentViewRotation; Zero Contact with minimap)
      let mCircle = null;
      if (minimapContainer) {
        mCircle = document.createElement('div');
        mCircle.className = 'minimap-peer-circle';
        mCircle.dataset.peerId = peer.id;
        mCircle.title = peerTitle;
        mCircle.style.background = peer.color;
        renderAvatarElement(mCircle, peer.avatar);
        mCircle.addEventListener('click', (e) => {
          e.stopPropagation();
          if (personSheet && (personSheet.style.display === 'none' || !personSheet.style.display)) {
            togglePersonSheet(e);
          }
        });
        minimapContainer.appendChild(mCircle);
      }

      positionCircleForSeat(seat, tCircle, mCircle);
    });

    if (window.updatePersonCircleScale) window.updatePersonCircleScale();
  }

  let phpSupported = window.location.protocol !== 'file:';
  const DC_CHUNK_CHARS = 12000;
  const DC_BUFFER_HIGH = 262144;
  const DC_BUFFER_LOW = 65536;
  const DC_EPHEMERAL_CAP = 65536;
  const CHUNK_TTL_MS = 30000;
  const RECONNECT_DELAYS_MS = [1500, 3000, 6000, 12000, 12000];
  let chunkTransferSeq = 0;
  const p2pStats = {
    chunksSent: 0,
    chunksReceived: 0,
    reassembledMessages: 0,
    coalescedStateSyncs: 0,
    reconnectAttempts: 0,
    reconnectRecoveries: 0,
    lastChunkTestResult: null
  };

  function clearPeerTimers(peer) {
    if (!peer) return;
    if (peer.reconnectTimer) {
      clearTimeout(peer.reconnectTimer);
      peer.reconnectTimer = null;
    }
    if (peer.disconnectGraceTimer) {
      clearTimeout(peer.disconnectGraceTimer);
      peer.disconnectGraceTimer = null;
    }
  }

  function sendSignal(msg) {
    const payload = { ...msg, sender: localPeerId, room: activeRoom };
    if (bcSignal) {
      try { bcSignal.postMessage(payload); } catch (_) {}
    }
    if (phpAvailable) {
      fetch(`signal.php?room=${encodeURIComponent(activeRoom)}&peer=${encodeURIComponent(localPeerId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }).then(r => {
        if (r.status === 404 || r.status === 405) {
          phpSupported = false;
          phpAvailable = false;
        }
      }).catch(() => {
        // Transient network error: keep phpSupported intact so recovery resumes on online
      });
    }
  }

  function drainPeerSendQueue(peer) {
    if (!peer || !peer.dc || peer.dc.readyState !== 'open' || !Array.isArray(peer.sendQueue)) return;
    const dc = peer.dc;
    while (peer.sendQueue.length > 0 && dc.readyState === 'open') {
      if (dc.bufferedAmount > DC_BUFFER_HIGH) break;
      const item = peer.sendQueue[0];
      const frame = item.frames[item.frameIdx];
      try {
        dc.send(frame);
        if (item.isChunked) p2pStats.chunksSent++;
      } catch (_) {
        peer.sendQueue.length = 0;
        if (dc.readyState !== 'open') schedulePeerReconnect(peer, 'send-error', false);
        break;
      }
      item.frameIdx++;
      if (item.frameIdx >= item.frames.length) {
        peer.sendQueue.shift();
      }
    }
  }

  function enqueueDataChannelPayload(peer, raw, msgType) {
    if (!peer || !peer.dc || peer.dc.readyState !== 'open') return false;
    if (!Array.isArray(peer.sendQueue)) peer.sendQueue = [];
    const isEphemeral = msgType === 'CURSOR_MOVE' || msgType === 'LIVE_DRAG';
    if (isEphemeral && (peer.dc.bufferedAmount > DC_EPHEMERAL_CAP || peer.sendQueue.length > 0)) {
      return false;
    }

    let frames;
    let isChunked = false;
    if (raw.length <= DC_CHUNK_CHARS) {
      frames = [raw];
    } else {
      isChunked = true;
      const xferId = `${localPeerId}-${Date.now()}-${++chunkTransferSeq}`;
      const total = Math.ceil(raw.length / DC_CHUNK_CHARS);
      frames = new Array(total);
      for (let idx = 0; idx < total; idx++) {
        frames[idx] = JSON.stringify({
          __chunk: 1,
          xferId,
          idx,
          total,
          data: raw.slice(idx * DC_CHUNK_CHARS, (idx + 1) * DC_CHUNK_CHARS)
        });
      }
    }

    if (msgType === 'STATE_SYNC') {
      for (let i = peer.sendQueue.length - 1; i >= 0; i--) {
        if (peer.sendQueue[i].isStateSync && peer.sendQueue[i].frameIdx === 0) {
          peer.sendQueue.splice(i, 1);
          p2pStats.coalescedStateSyncs++;
        }
      }
    }

    peer.sendQueue.push({
      isStateSync: msgType === 'STATE_SYNC',
      isChunked,
      frames,
      frameIdx: 0
    });
    drainPeerSendQueue(peer);
    return true;
  }

  function broadcastP2PPayload(dataObj, opts = {}) {
    const enriched = { ...dataObj, senderId: localPeerId };
    const raw = JSON.stringify(enriched);
    const msgType = enriched.type || '';
    peers.forEach(peer => {
      if (peer.dc && peer.dc.readyState === 'open') {
        enqueueDataChannelPayload(peer, raw, msgType);
      }
    });
    if (bcSignal && !opts.dcOnly) {
      try {
        bcSignal.postMessage({ type: 'P2P_DATA', sender: localPeerId, payload: enriched });
      } catch (_) {}
    }
  }

  const seenMsgIds = new Set();
  function handleIncomingP2PData(data) {
    if (!data || data.senderId === localPeerId) return;
    if (data.msgId) {
      if (seenMsgIds.has(data.msgId)) return;
      seenMsgIds.add(data.msgId);
      if (seenMsgIds.size > 200) {
        const first = seenMsgIds.values().next().value;
        seenMsgIds.delete(first);
      }
    }

    if (data.type === 'ROLE_GRANT' && data.targetPeerId === localPeerId) {
      applyJudgeRoleGrantLocally(data);
    } else if (data.type === 'PRESENCE') {
      const p = peers.get(data.senderId);
      if (p) {
        p.handle = data.handle || p.handle;
        const grant = S.currentUserRole === 'gm' ? S.promotedPeers[p.id] : null;
        if (grant && grant.role) {
          p.role = grant.role;
          p.assignedPlayerId = grant.playerId || null;
        } else {
          p.role = data.role || p.role;
          if (data.assignedPlayerId !== undefined) p.assignedPlayerId = data.assignedPlayerId;
        }
        if (data.seatId !== undefined) p.seatId = data.seatId;
        if (Number.isFinite(data.joinedAt)) p.joinedAt = data.joinedAt;
        if (data.avatar !== undefined) p.avatar = isSafeAvatarDataUrl(data.avatar) ? data.avatar : '';
        p.color = getCanonicalActorColor(p.role, p.assignedPlayerId || p.id, data.color || p.color);
        p.lastSeen = Date.now();
        updatePeersUI();
      }
    } else if (data.type === 'STATE_SYNC' && data.state) {
      S.isApplyingRemoteState = true;
      try {
        applyCampaignState(data.state, null, true, data.senderRole || null, data.senderId || null);
        localStorage.setItem(getStorageKey(), JSON.stringify(serializeCampaignState()));
      } finally {
        S.isApplyingRemoteState = false;
      }
    } else if (data.type === 'SHOW_TO_ALL' && data.sheetKey) {
      const targetSheet = findSheetByLookupKey(data.sheetKey);
      if (targetSheet) {
        if (data.isShown) {
          targetSheet.dataset.hiddenFromPlayers = 'false';
          targetSheet.dataset.sharedWithAll = 'true';
          targetSheet.dataset.onTable = 'true';
          targetSheet.dataset.shownToAll = 'true';
          if (window.syncSheetVisibility) window.syncSheetVisibility(targetSheet);
          if (window.updateBroadcastButton) window.updateBroadcastButton(targetSheet);
          if (window.liftItemToInspection) window.liftItemToInspection(targetSheet);
        } else {
          targetSheet.dataset.shownToAll = 'false';
          const tf = window.getTabletopTransform ? window.getTabletopTransform() : {};
          if (tf.activeLiftedItem === targetSheet && window.restoreItemToTable) {
            window.restoreItemToTable(targetSheet, targetSheet._preLiftPos || {
              left: parseInt(targetSheet.style.left, 10) || 1202,
              top: parseInt(targetSheet.style.top, 10) || 2150
            });
          }
        }
        const feed = document.getElementById('feed');
        if (feed) {
          const entry = document.createElement('div');
          entry.className = 'feed-entry';
          entry.innerHTML = `<span class="timestamp">[P2P]</span> <span class="content">${escapeHtml(data.userName || 'Peer')} ${data.isShown ? 'shared' : 'closed shared'} "${escapeHtml(data.sheetTitle || 'Window')}".</span>`;
          feed.appendChild(entry);
          feed.scrollTop = feed.scrollHeight;
          if (window.saveLocalFeedSnapshot) window.saveLocalFeedSnapshot();
        }
      }
    } else if (data.type === 'FEED_MSG') {
      const feed = document.getElementById('feed');
      if (feed) {
        const entry = document.createElement('div');
        entry.className = 'feed-entry';
        entry.innerHTML = `<span class="timestamp">[${escapeHtml(data.timeStr || 'P2P')}]</span> <span class="content"><strong>${escapeHtml(data.userName || 'Peer')}:</strong> ${escapeHtml(data.text || '')}</span>`;
        feed.appendChild(entry);
        feed.scrollTop = feed.scrollHeight;
        if (window.saveLocalFeedSnapshot) window.saveLocalFeedSnapshot();
      }
    } else if (data.type === 'DICE_ROLL' && data.roll) {
      if (window.receiveRemoteDiceRoll) window.receiveRemoteDiceRoll(data.roll);
    } else if (data.type === 'DICE_UPDATE' && data.update) {
      if (window.receiveRemoteDiceUpdate) window.receiveRemoteDiceUpdate(data.update);
    } else if (data.type === 'DICE_CLEAR') {
      if (window.clearTableDice) window.clearTableDice(false);
    } else if (data.type === 'CURSOR_MOVE') {
      handleRemotePeerCursor(data);
    } else if (data.type === 'LIVE_DRAG') {
      handleRemoteLiveDrag(data);
    } else if (data.type === 'CHUNK_TEST_PING' && typeof data.blob === 'string') {
      p2pStats.lastChunkTestResult = {
        tag: data.tag || '',
        length: data.blob.length,
        head: data.blob.slice(0, 16),
        tail: data.blob.slice(-16)
      };
    } else if ((data.type === 'DRAW_STROKE' || data.type === 'DRAW_UNDO' || data.type === 'DRAW_REDO' || data.type === 'DRAW_CLEAR') && data.sheetKey) {
      const targetSheet = findSheetByLookupKey(data.sheetKey);
      if (targetSheet && targetSheet._receiveDrawingEvent) {
        targetSheet._receiveDrawingEvent(data);
      }
    }
  }

  function pruneStaleChunks(chunkMap) {
    if (!chunkMap || chunkMap.size === 0) return;
    const now = Date.now();
    chunkMap.forEach((entry, key) => {
      if (!entry || (now - entry.updatedAt) > CHUNK_TTL_MS) {
        chunkMap.delete(key);
      }
    });
  }

  function handleChunkFrame(peer, parsed) {
    if (!peer || !parsed || typeof parsed.xferId !== 'string' || typeof parsed.data !== 'string') return;
    const total = parseInt(parsed.total, 10);
    const idx = parseInt(parsed.idx, 10);
    if (!Number.isFinite(total) || total < 1 || total > 2048 || !Number.isFinite(idx) || idx < 0 || idx >= total) return;
    if (!peer.incomingChunks) peer.incomingChunks = new Map();
    pruneStaleChunks(peer.incomingChunks);

    let entry = peer.incomingChunks.get(parsed.xferId);
    if (!entry) {
      entry = { parts: new Array(total), received: 0, total, updatedAt: Date.now() };
      peer.incomingChunks.set(parsed.xferId, entry);
    }
    if (entry.parts[idx] === undefined) {
      entry.parts[idx] = parsed.data;
      entry.received++;
      p2pStats.chunksReceived++;
    }
    entry.updatedAt = Date.now();

    if (entry.received === entry.total) {
      peer.incomingChunks.delete(parsed.xferId);
      try {
        const assembled = JSON.parse(entry.parts.join(''));
        p2pStats.reassembledMessages++;
        handleIncomingP2PData(assembled);
      } catch (_) {}
    }
  }

  function schedulePeerReconnect(peer, reason = 'disconnect', immediate = false) {
    if (!peer || !peers.has(peer.id)) return;
    if (peer.dc && peer.dc.readyState === 'open') return;
    if (peer.reconnectTimer) return;
    const attempt = peer.reconnectAttempts || 0;
    if (attempt >= RECONNECT_DELAYS_MS.length) return;
    const delay = immediate ? 250 : RECONNECT_DELAYS_MS[attempt];
    peer.reconnectAttempts = attempt + 1;
    peer.reconnectTimer = setTimeout(() => {
      peer.reconnectTimer = null;
      if (!peers.has(peer.id)) return;
      if (peer.dc && peer.dc.readyState === 'open') return;
      p2pStats.reconnectAttempts++;
      if (localPeerId < peer.id) {
        createPeerConnection(peer, true);
      } else {
        sendSignal({
          type: 'HELLO',
          target: peer.id,
          reconnect: true,
          presence: getLocalPresence()
        });
      }
    }, delay);
  }

  function wireDataChannel(peer, dc) {
    peer.dc = dc;
    peer.sendQueue = [];
    peer.incomingChunks = new Map();
    try { dc.bufferedAmountLowThreshold = DC_BUFFER_LOW; } catch (_) {}

    dc.onbufferedamountlow = () => {
      if (peer.dc !== dc) return;
      drainPeerSendQueue(peer);
    };
    dc.onopen = () => {
      if (peer.dc !== dc) return;
      const wasReconnecting = (peer.reconnectAttempts || 0) > 0;
      clearPeerTimers(peer);
      peer.reconnectAttempts = 0;
      if (wasReconnecting) p2pStats.reconnectRecoveries++;
      updatePeersUI();
      broadcastP2PPresence();
      if (S.currentUserRole === 'gm') {
        broadcastP2PState(serializeCampaignState());
      }
    };
    dc.onclose = () => {
      if (peer.dc !== dc) return;
      peer.sendQueue = [];
      if (peer.incomingChunks) peer.incomingChunks.clear();
      updatePeersUI();
      if (peers.has(peer.id)) {
        schedulePeerReconnect(peer, 'dc-close', true);
      }
    };
    dc.onerror = () => {
      if (peer.dc !== dc) return;
      if (dc.readyState !== 'open' && peers.has(peer.id)) {
        schedulePeerReconnect(peer, 'dc-error', false);
      }
    };
    dc.onmessage = (e) => {
      if (peer.dc !== dc) return;
      try {
        const parsed = JSON.parse(e.data);
        if (parsed && parsed.__chunk === 1) {
          handleChunkFrame(peer, parsed);
        } else {
          handleIncomingP2PData(parsed);
        }
      } catch (_) {}
    };
  }

  function ensurePeerEntry(remoteId, info = {}) {
    let peer = peers.get(remoteId);
    const isNew = !peer;
    const existingGrant = (S.currentUserRole === 'gm' && S.promotedPeers[remoteId]) ? S.promotedPeers[remoteId] : null;
    if (!peer) {
      const initRole = existingGrant ? existingGrant.role : (info.role || 'observer');
      const assignedPid = existingGrant ? (existingGrant.playerId || null) : (info.assignedPlayerId || null);
      peer = {
        id: remoteId,
        assignedPlayerId: assignedPid,
        handle: (existingGrant && existingGrant.name) || info.handle || (initRole === 'gm' ? 'Judge' : 'Observer'),
        role: initRole,
        joinedAt: Number.isFinite(info.joinedAt) ? info.joinedAt : Date.now(),
        seatId: info.seatId || null,
        color: (existingGrant && existingGrant.color) || getCanonicalActorColor(initRole, assignedPid || remoteId, info.color),
        avatar: isSafeAvatarDataUrl(info.avatar) ? info.avatar : '',
        lastSeen: Date.now(),
        pc: null,
        dc: null
      };
      peers.set(remoteId, peer);
    } else {
      if (info.handle && !(existingGrant && existingGrant.playerId && existingGrant.playerId !== remoteId)) peer.handle = info.handle;
      if (existingGrant) {
        peer.role = existingGrant.role;
        peer.assignedPlayerId = existingGrant.playerId || null;
      } else {
        if (info.role) peer.role = info.role;
        if (info.assignedPlayerId !== undefined) peer.assignedPlayerId = info.assignedPlayerId;
      }
      if (info.seatId !== undefined) peer.seatId = info.seatId;
      if (info.avatar !== undefined) peer.avatar = isSafeAvatarDataUrl(info.avatar) ? info.avatar : '';
      peer.color = (existingGrant && existingGrant.color) || getCanonicalActorColor(peer.role, peer.assignedPlayerId || remoteId, info.color || peer.color);
      peer.lastSeen = Date.now();
    }
    if (isNew) {
      const feed = document.getElementById('feed');
      if (feed) {
        const entry = document.createElement('div');
        entry.className = 'feed-entry';
        const roleTag = peer.role === 'gm' ? ' as Judge' : peer.role === 'observer' ? ' as Observer' : ' as Player';
        entry.innerHTML = `<span class="timestamp">[P2P]</span> <span class="content">${escapeHtml(peer.handle)} joined the room${roleTag}.</span>`;
        feed.appendChild(entry);
        feed.scrollTop = feed.scrollHeight;
      }
    }
    updatePeersUI();
    return peer;
  }

  function shouldInitiateConnection(peer, forceReconnect = false) {
    if (!peer || !peer.pc) return true;
    if (peer.dc && peer.dc.readyState === 'open') return false;
    const st = peer.pc.connectionState || peer.pc.iceConnectionState;
    if (forceReconnect) return st !== 'connected';
    return st === 'failed' || st === 'closed' || st === 'disconnected';
  }

  function flushPendingIce(peer) {
    if (!peer || !peer.pc || !peer.pc.remoteDescription || !Array.isArray(peer.pendingIce)) return;
    const queue = peer.pendingIce.splice(0);
    queue.forEach(cand => {
      peer.pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
    });
  }

  function createPeerConnection(peer, isInitiator) {
    clearPeerTimers(peer);
    if (peer.pc) {
      const oldPc = peer.pc;
      peer.pc = null;
      try { oldPc.close(); } catch (_) {}
    }
    peer.pendingIce = [];
    peer.sendQueue = [];
    if (peer.incomingChunks) peer.incomingChunks.clear();
    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });
    peer.pc = pc;

    const handleConnHealth = () => {
      if (peer.pc !== pc) return;
      const st = pc.connectionState || pc.iceConnectionState;
      if (st === 'connected' || st === 'completed') {
        clearPeerTimers(peer);
        peer.reconnectAttempts = 0;
        updatePeersUI();
      } else if (st === 'disconnected') {
        if (!peer.disconnectGraceTimer) {
          peer.disconnectGraceTimer = setTimeout(() => {
            peer.disconnectGraceTimer = null;
            if (peer.pc !== pc) return;
            const curSt = pc.connectionState || pc.iceConnectionState;
            if (curSt !== 'connected' && curSt !== 'completed' && (!peer.dc || peer.dc.readyState !== 'open')) {
              schedulePeerReconnect(peer, 'ice-disconnected', false);
            }
          }, 3500);
        }
      } else if (st === 'failed' || st === 'closed') {
        clearPeerTimers(peer);
        if (peers.has(peer.id)) {
          schedulePeerReconnect(peer, 'pc-' + st, false);
        }
      }
    };
    pc.onconnectionstatechange = handleConnHealth;
    pc.oniceconnectionstatechange = handleConnHealth;

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        const plainCand = typeof e.candidate.toJSON === 'function'
          ? e.candidate.toJSON()
          : { candidate: e.candidate.candidate, sdpMid: e.candidate.sdpMid, sdpMLineIndex: e.candidate.sdpMLineIndex };
        sendSignal({
          type: 'ICE',
          target: peer.id,
          candidate: plainCand
        });
      }
    };

    if (isInitiator) {
      const dc = pc.createDataChannel('dankelf-p2p');
      wireDataChannel(peer, dc);
      pc.createOffer().then(offer => pc.setLocalDescription(offer)).then(() => {
        const desc = pc.localDescription;
        const plainSdp = desc && typeof desc.toJSON === 'function' ? desc.toJSON() : (desc ? { type: desc.type, sdp: desc.sdp } : null);
        sendSignal({
          type: 'OFFER',
          target: peer.id,
          sdp: plainSdp,
          presence: getLocalPresence()
        });
      }).catch(() => {});
    } else {
      pc.ondatachannel = (e) => {
        wireDataChannel(peer, e.channel);
      };
    }

    return pc;
  }

  function handleSignalMessage(msg) {
    if (!msg || msg.sender === localPeerId) return;
    if (msg.target && msg.target !== localPeerId) return;

    if (msg.type === 'P2P_DATA' && msg.payload) {
      handleIncomingP2PData(msg.payload);
      return;
    }

    if (msg.type === 'HELLO') {
      const peer = ensurePeerEntry(msg.sender, msg.presence || {});
      sendSignal({
        type: 'WELCOME',
        target: msg.sender,
        presence: getLocalPresence()
      });
      if (localPeerId < msg.sender && shouldInitiateConnection(peer, !!msg.reconnect)) {
        createPeerConnection(peer, true);
      }
      if (S.currentUserRole === 'gm') {
        setTimeout(() => broadcastP2PState(serializeCampaignState()), 120);
      }
    } else if (msg.type === 'WELCOME') {
      const peer = ensurePeerEntry(msg.sender, msg.presence || {});
      if (localPeerId < msg.sender && shouldInitiateConnection(peer, !!msg.reconnect)) {
        createPeerConnection(peer, true);
      }
      if (S.currentUserRole === 'gm') {
        setTimeout(() => broadcastP2PState(serializeCampaignState()), 120);
      }
    } else if (msg.type === 'OFFER' && msg.sdp) {
      const peer = ensurePeerEntry(msg.sender, msg.presence || {});
      const pc = createPeerConnection(peer, false);
      pc.setRemoteDescription(new RTCSessionDescription(msg.sdp))
        .then(() => {
          flushPendingIce(peer);
          return pc.createAnswer();
        })
        .then(ans => pc.setLocalDescription(ans))
        .then(() => {
          const desc = pc.localDescription;
          const plainSdp = desc && typeof desc.toJSON === 'function' ? desc.toJSON() : (desc ? { type: desc.type, sdp: desc.sdp } : null);
          sendSignal({
            type: 'ANSWER',
            target: peer.id,
            sdp: plainSdp,
            presence: getLocalPresence()
          });
        }).catch(() => {});
    } else if (msg.type === 'ANSWER' && msg.sdp) {
      const peer = ensurePeerEntry(msg.sender, msg.presence || {});
      if (peer.pc && peer.pc.signalingState === 'have-local-offer') {
        peer.pc.setRemoteDescription(new RTCSessionDescription(msg.sdp))
          .then(() => flushPendingIce(peer))
          .catch(() => {});
      }
    } else if (msg.type === 'ICE' && msg.candidate) {
      const peer = peers.get(msg.sender);
      if (peer) {
        if (peer.pc && peer.pc.remoteDescription) {
          peer.pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
        } else {
          if (!Array.isArray(peer.pendingIce)) peer.pendingIce = [];
          peer.pendingIce.push(msg.candidate);
        }
      }
    } else if (msg.type === 'BYE') {
      const peer = peers.get(msg.sender);
      removeRemotePeerHand(msg.sender);
      if (peer) {
        clearPeerTimers(peer);
        const oldPc = peer.pc;
        peer.pc = null;
        if (oldPc) { try { oldPc.close(); } catch (_) {} }
        peers.delete(msg.sender);
        updatePeersUI();
      }
    }
  }

  function connectRoom(roomCode) {
    const targetCode = isInvitedPlayer ? invitedRoomParam : roomCode;
    activeRoom = (targetCode || 'taverna-1').trim().replace(/[^a-zA-Z0-9_-]/g, '') || 'taverna-1';
    if (!isInvitedPlayer) localStorage.setItem('dankelf_room_code', activeRoom);
    syncRoomUI(activeRoom);

    peers.forEach(p => {
      clearPeerTimers(p);
      const oldPc = p.pc;
      p.pc = null;
      if (oldPc) { try { oldPc.close(); } catch (_) {} }
    });
    peers.clear();
    clearAllRemotePeerHands();

    if (bcSignal) {
      try { bcSignal.close(); } catch (_) {}
    }
    if (typeof BroadcastChannel !== 'undefined') {
      bcSignal = new BroadcastChannel('dankelf_sig_' + activeRoom);
      bcSignal.onmessage = (e) => handleSignalMessage(e.data);
    }

    clearInterval(phpPollTimer);
    lastPhpSignalTs = 0;
    phpSupported = window.location.protocol !== 'file:';
    phpAvailable = phpSupported;
    phpPollTimer = setInterval(() => {
      if (!phpAvailable) return;
      fetch(`signal.php?room=${encodeURIComponent(activeRoom)}&peer=${encodeURIComponent(localPeerId)}&since=${lastPhpSignalTs}`)
        .then(r => {
          if (r.status === 404 || r.status === 405 || !(r.headers.get('content-type') || '').includes('application/json')) {
            phpSupported = false;
            if (phpAvailable) { phpAvailable = false; updatePeersUI(); }
            return null;
          }
          if (!r.ok) return null;
          return r.json();
        })
        .then(data => {
          if (!data || !data.ok) return;
          if (typeof data.now === 'number') lastPhpSignalTs = data.now;
          if (Array.isArray(data.messages)) {
            data.messages.forEach(m => handleSignalMessage(m));
          }
        })
        .catch(() => {
          // Transient offline/network glitch: retain phpAvailable so polling resumes automatically
        });
    }, 1000);

    updatePeersUI();
    sendSignal({
      type: 'HELLO',
      presence: getLocalPresence()
    });
  }

  function recoverRoomConnections() {
    if (phpSupported) phpAvailable = true;
    sendSignal({
      type: 'HELLO',
      reconnect: true,
      presence: getLocalPresence()
    });
    broadcastP2PPresence();
    peers.forEach(peer => {
      if (!peer.dc || peer.dc.readyState !== 'open') {
        peer.reconnectAttempts = 0;
        schedulePeerReconnect(peer, 'network-recovery', true);
      }
    });
  }
  window.addEventListener('online', recoverRoomConnections);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) recoverRoomConnections();
  });

  window.getP2PTransportDiagnostics = () => {
    let openDataChannels = 0;
    peers.forEach(p => { if (p.dc && p.dc.readyState === 'open') openDataChannels++; });
    return {
      ...p2pStats,
      openDataChannels,
      peerCount: peers.size,
      chunkChars: DC_CHUNK_CHARS
    };
  };
  window.sendDirectP2PChunkTest = (tag, sizeChars = 150000) => {
    const n = Math.max(20000, parseInt(sizeChars, 10) || 150000);
    const prefix = `HEAD:${tag}:`;
    const suffix = `:TAIL:${tag}`;
    const body = 'A'.repeat(Math.max(0, n - prefix.length - suffix.length));
    const blob = prefix + body + suffix;
    broadcastP2PPayload({
      type: 'CHUNK_TEST_PING',
      msgId: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tag,
      blob
    }, { dcOnly: true });
    return { sentLength: blob.length, head: blob.slice(0, 16), tail: blob.slice(-16) };
  };
  window.simulateP2PChannelDrop = () => {
    let closed = 0;
    peers.forEach(p => {
      if (p.dc && p.dc.readyState === 'open') {
        try { p.dc.close(); closed++; } catch (_) {}
      }
    });
    return closed;
  };

  window.addEventListener('beforeunload', () => {
    sendSignal({ type: 'BYE' });
  });

  function sanitizeStateForBroadcast(stateObj) {
    if (!stateObj || typeof stateObj !== 'object') return stateObj;
    const isShared = (item) => item && item.sharedWithAll === true && item.hiddenFromPlayers !== true;
    const shouldSyncChar = (c) => {
      if (!c || c.hiddenFromPlayers === true) return false;
      if (isShared(c)) return true;
      if (c.assignedTo && c.assignedTo !== 'gm' && c.assignedTo !== 'user-main') return true;
      if (S.currentUserRole !== 'gm' && window.isCharacterAssignedToLocal && window.isCharacterAssignedToLocal(c)) return true;
      return false;
    };
    const shouldSyncNote = (n) => {
      if (!n || n.hiddenFromPlayers === true) return false;
      if (isShared(n)) return true;
      if (n.assignedTo && n.assignedTo !== 'gm' && n.assignedTo !== 'user-main') return true;
      if (S.currentUserRole !== 'gm' && isAssigneeMatchLocal(n.assignedTo || '', n.assignedName || '', n.ownerId || '')) return true;
      return false;
    };
    return {
      type: stateObj.type,
      version: stateObj.version,
      updatedAt: stateObj.updatedAt,
      systemTemplate: S.currentUserRole === 'gm' ? stateObj.systemTemplate : undefined,
      characters: Array.isArray(stateObj.characters) ? stateObj.characters.filter(shouldSyncChar) : [],
      notes: Array.isArray(stateObj.notes) ? stateObj.notes.filter(shouldSyncNote) : [],
      maps: Array.isArray(stateObj.maps)
        ? stateObj.maps.filter(m => m && m.hiddenFromPlayers !== true && m.sharedWithAll === true && m.onTable !== false && m.folderId !== 'folder-bin')
        : [],
      standees: Array.isArray(stateObj.standees) ? stateObj.standees : undefined,
      tableTokens: Array.isArray(stateObj.tableTokens) ? stateObj.tableTokens : undefined,
      rosterPlayers: S.currentUserRole === 'gm' && Array.isArray(stateObj.rosterPlayers) ? stateObj.rosterPlayers : undefined,
      promotedPeers: S.currentUserRole === 'gm' && stateObj.promotedPeers ? stateObj.promotedPeers : undefined,
      teamGoals: S.currentUserRole === 'gm' && Array.isArray(stateObj.teamGoals) ? stateObj.teamGoals : undefined,
      clocks: S.currentUserRole === 'gm' && Array.isArray(stateObj.clocks) ? stateObj.clocks.filter(c => !c.hidden) : undefined,
      lockedDice: S.currentUserRole === 'gm' && Array.isArray(stateObj.lockedDice) ? stateObj.lockedDice : undefined,
      feedLog: S.currentUserRole === 'gm' && Array.isArray(stateObj.feedLog) ? stateObj.feedLog : undefined
    };
  }

  function broadcastP2PState(stateObj) {
    if (peers.size === 0 && !bcSignal) return;
    broadcastP2PPayload({
      type: 'STATE_SYNC',
      msgId: 'st-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      senderRole: S.currentUserRole,
      state: sanitizeStateForBroadcast(stateObj)
    });
  }
  window.broadcastP2PState = broadcastP2PState;

  function broadcastP2PPresence() {
    const pres = getLocalPresence();
    broadcastP2PPayload({
      type: 'PRESENCE',
      msgId: 'pr-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      ...pres
    });
    updatePeersUI();
  }
  window.broadcastP2PPresence = broadcastP2PPresence;

  function broadcastP2PShowToAll(sheetKey, isShown, sheetTitle, userName) {
    if (!sheetKey) return;
    broadcastP2PPayload({
      type: 'SHOW_TO_ALL',
      msgId: 'sh-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      sheetKey: sheetKey,
      isShown: isShown,
      sheetTitle: sheetTitle,
      userName: userName
    });
  }
  window.broadcastP2PShowToAll = broadcastP2PShowToAll;

  function broadcastP2PFeedMessage(userName, text, timeStr) {
    broadcastP2PPayload({
      type: 'FEED_MSG',
      msgId: 'fd-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      userName: userName,
      text: text,
      timeStr: timeStr
    });
  }
  window.broadcastP2PFeedMessage = broadcastP2PFeedMessage;

  function broadcastP2PDiceRoll(rollPayload) {
    broadcastP2PPayload({
      type: 'DICE_ROLL',
      msgId: 'dr-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      roll: rollPayload
    });
  }
  window.broadcastP2PDiceRoll = broadcastP2PDiceRoll;

  function broadcastP2PDiceClear() {
    broadcastP2PPayload({
      type: 'DICE_CLEAR',
      msgId: 'dc-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6)
    });
  }
  window.broadcastP2PDiceClear = broadcastP2PDiceClear;

  function broadcastP2PDiceUpdate(updatePayload) {
    broadcastP2PPayload({
      type: 'DICE_UPDATE',
      msgId: 'du-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      update: updatePayload
    });
  }
  window.broadcastP2PDiceUpdate = broadcastP2PDiceUpdate;

  // Remote Peer Hand Cursors & Live Item Dragging
  const remotePeerHands = new Map();
  const PEER_HAND_OPEN_SVG = `
    <svg class="hand-svg-open" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M22 33 V15 a3.5 3.5 0 0 1 7 0 V28 V11 a3.5 3.5 0 0 1 7 0 V28 V13 a3.5 3.5 0 0 1 7 0 V29 V19 a3.2 3.2 0 0 1 6.4 0 V38 c0 10-6.4 17-16.4 17 H29 c-6.5 0-11.2-3.7-14.6-9.8 l-4.2-7.5 a3.6 3.6 0 0 1 6.2-3.6 L22 40 Z"
        fill="var(--cursor-color, var(--peer-color, #4e7d47))" stroke="#38145c" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>
      <path d="M27 38 c3.5-2.2 10.5-2.2 14 0" fill="none" stroke="#38145c" stroke-width="2.4" stroke-linecap="round"/>
    </svg>
  `;
  const PEER_HAND_GRAB_SVG = `
    <svg class="hand-svg-grab" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M18 33 V23 a3.8 3.8 0 0 1 7.6 0 V27 a3.8 3.8 0 0 1 7.6-1 V26 a3.8 3.8 0 0 1 7.6 0 V28 a3.5 3.5 0 0 1 7 1 V40 c0 9.6-6.2 15.5-15.8 15.5 H27 c-7.8 0-13.5-5.2-13.5-13.2 v-3.8 a4.2 4.2 0 0 1 4.5-4.5 Z"
        fill="var(--cursor-color, var(--peer-color, #4e7d47))" stroke="#38145c" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>
      <path d="M25.6 26 v9 M33.2 25 v10 M40.8 27 v9" fill="none" stroke="#38145c" stroke-width="2.8" stroke-linecap="round"/>
      <path d="M15 38 c3.2-2.8 9.2-2.6 13.5 0.5" fill="none" stroke="#38145c" stroke-width="3" stroke-linecap="round"/>
    </svg>
  `;
  const PEER_HAND_POINT_SVG = `
    <svg class="hand-svg-point" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M12 38 L42 8 L56 22 L26 52 L6 58 Z"
        fill="var(--cursor-color, var(--peer-color, #4e7d47))" stroke="#38145c" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round"/>
      <path d="M12 38 L26 52 L6 58 Z"
        fill="#f6efdc" stroke="#38145c" stroke-width="3.4" stroke-linejoin="round"/>
      <path d="M9 48 L16 55 L6 58 Z"
        fill="var(--cursor-color, var(--peer-color, #38145c))" stroke="#38145c" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M36 14 L50 28" fill="none" stroke="#38145c" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M42 8 L48 4 a3.5 3.5 0 0 1 5 0 L60 11 a3.5 3.5 0 0 1 0 5 L56 22 Z"
        fill="#f6efdc" stroke="#38145c" stroke-width="3.4" stroke-linejoin="round"/>
    </svg>
  `;
  const CURSOR_TEXT_SVG = `
    <svg class="hand-svg-text" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M22 12 H42 M22 52 H42 M32 12 V52" fill="none" stroke="#f6efdc" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M22 12 H42 M22 52 H42 M32 12 V52" fill="none" stroke="#38145c" stroke-width="7.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M23 12 H41 M23 52 H41 M32 12 V52" fill="none" stroke="var(--cursor-color, var(--peer-color, #38145c))" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M26 32 H38" fill="none" stroke="#38145c" stroke-width="3.2" stroke-linecap="round"/>
    </svg>
  `;
  const CURSOR_BUCKET_SVG = `
    <svg class="hand-svg-bucket" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M18 32 L36 14 L54 32 L36 50 Z" fill="#f6efdc" stroke="#38145c" stroke-width="3.4" stroke-linejoin="round"/>
      <path d="M22 36 L36 22 L50 36 L36 50 Z" fill="var(--cursor-color, #6fa9de)" stroke="#38145c" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M27 23 C25 13 38 6 42 18" fill="none" stroke="#38145c" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M18 32 L11 39 C7 45 7 53 12 56 C17 59 22 54 20 47 C19 42 20 38 22 36 Z"
        fill="var(--cursor-color, #6fa9de)" stroke="#38145c" stroke-width="3.2" stroke-linejoin="round"/>
    </svg>
  `;
  const CURSOR_ERASE_SHAPE_SVG = `
    <svg class="hand-svg-erase-shape" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M12 42 L34 20 L52 38 L30 60 H18 L8 50 Z" fill="#f29cb0" stroke="#38145c" stroke-width="3.4" stroke-linejoin="round"/>
      <path d="M22 32 L34 20 L52 38 L40 50 Z" fill="#f6efdc" stroke="#38145c" stroke-width="3.4" stroke-linejoin="round"/>
      <path d="M10 60 H46" fill="none" stroke="#38145c" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M44 10 L56 22 M56 10 L44 22" fill="none" stroke="#38145c" stroke-width="3.6" stroke-linecap="round"/>
    </svg>
  `;
  const CURSOR_ERASE_AREA_SVG = `
    <svg class="hand-svg-erase-area" viewBox="0 0 64 64" aria-hidden="true">
      <rect x="34" y="6" width="24" height="20" rx="2" fill="#f6efdc" stroke="#38145c" stroke-width="2.8" stroke-dasharray="4 3"/>
      <path d="M12 42 L34 20 L52 38 L30 60 H18 L8 50 Z" fill="#f29cb0" stroke="#38145c" stroke-width="3.4" stroke-linejoin="round"/>
      <path d="M22 32 L34 20 L52 38 L40 50 Z" fill="#f6efdc" stroke="#38145c" stroke-width="3.4" stroke-linejoin="round"/>
      <path d="M10 60 H46" fill="none" stroke="#38145c" stroke-width="3.2" stroke-linecap="round"/>
    </svg>
  `;
  const CURSOR_CROSSHAIR_BASE = `
    <path d="M32 10 V24 M32 40 V54 M10 32 H24 M40 32 H54" fill="none" stroke="#f6efdc" stroke-width="7.5" stroke-linecap="round"/>
    <path d="M32 10 V24 M32 40 V54 M10 32 H24 M40 32 H54" fill="none" stroke="#38145c" stroke-width="4.4" stroke-linecap="round"/>
    <path d="M32 11 V24 M32 40 V53 M11 32 H24 M40 32 H53" fill="none" stroke="var(--cursor-color, #6fa9de)" stroke-width="2" stroke-linecap="round"/>
    <circle cx="32" cy="32" r="2.6" fill="var(--cursor-color, #6fa9de)" stroke="#38145c" stroke-width="1.6"/>
  `;
  const CURSOR_LINE_SVG = `
    <svg class="hand-svg-line" viewBox="0 0 64 64" aria-hidden="true">
      ${CURSOR_CROSSHAIR_BASE}
      <rect x="38" y="38" width="22" height="22" rx="3" fill="#f6efdc" stroke="#38145c" stroke-width="2.8"/>
      <line x1="43" y1="55" x2="55" y2="43" stroke="var(--cursor-color, #6fa9de)" stroke-width="3.8" stroke-linecap="round"/>
      <circle cx="43" cy="55" r="2.2" fill="#38145c"/><circle cx="55" cy="43" r="2.2" fill="#38145c"/>
    </svg>
  `;
  const CURSOR_RECT_SVG = `
    <svg class="hand-svg-rect" viewBox="0 0 64 64" aria-hidden="true">
      ${CURSOR_CROSSHAIR_BASE}
      <rect x="38" y="38" width="22" height="22" rx="3" fill="#f6efdc" stroke="#38145c" stroke-width="2.8"/>
      <rect x="43" y="43" width="12" height="12" fill="var(--cursor-color, #6fa9de)" stroke="#38145c" stroke-width="2.2"/>
    </svg>
  `;
  const CURSOR_CIRCLE_SVG = `
    <svg class="hand-svg-circle" viewBox="0 0 64 64" aria-hidden="true">
      ${CURSOR_CROSSHAIR_BASE}
      <rect x="38" y="38" width="22" height="22" rx="3" fill="#f6efdc" stroke="#38145c" stroke-width="2.8"/>
      <circle cx="49" cy="49" r="6.5" fill="var(--cursor-color, #6fa9de)" stroke="#38145c" stroke-width="2.2"/>
    </svg>
  `;
  const CURSOR_ARC_SVG = `
    <svg class="hand-svg-arc" viewBox="0 0 64 64" aria-hidden="true">
      ${CURSOR_CROSSHAIR_BASE}
      <rect x="38" y="38" width="22" height="22" rx="3" fill="#f6efdc" stroke="#38145c" stroke-width="2.8"/>
      <path d="M43 54 A 9 9 0 0 1 55 43" fill="none" stroke="var(--cursor-color, #6fa9de)" stroke-width="4" stroke-linecap="round"/>
      <circle cx="43" cy="54" r="2" fill="#38145c"/><circle cx="55" cy="43" r="2" fill="#38145c"/>
    </svg>
  `;
  const CURSOR_POLYGON_SVG = `
    <svg class="hand-svg-polygon" viewBox="0 0 64 64" aria-hidden="true">
      ${CURSOR_CROSSHAIR_BASE}
      <rect x="38" y="38" width="22" height="22" rx="3" fill="#f6efdc" stroke="#38145c" stroke-width="2.8"/>
      <polygon points="49,42 56,47 53,55 45,55 42,47" fill="var(--cursor-color, #6fa9de)" stroke="#38145c" stroke-width="2.2" stroke-linejoin="round"/>
    </svg>
  `;
  const CURSOR_PAN_SVG = `
    <svg class="hand-svg-pan" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M22 33 V15 a3.5 3.5 0 0 1 7 0 V28 V11 a3.5 3.5 0 0 1 7 0 V28 V13 a3.5 3.5 0 0 1 7 0 V29 V19 a3.2 3.2 0 0 1 6.4 0 V38 c0 10-6.4 17-16.4 17 H29 c-6.5 0-11.2-3.7-14.6-9.8 l-4.2-7.5 a3.6 3.6 0 0 1 6.2-3.6 L22 40 Z"
        fill="var(--cursor-color, var(--peer-color, #4e7d47))" stroke="#38145c" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="49" cy="15" r="11" fill="#f6efdc" stroke="#38145c" stroke-width="2.6"/>
      <path d="M49 8 V22 M42 15 H56 M49 8 L46 11 M49 8 L52 11 M49 22 L46 19 M49 22 L52 19 M42 15 L45 12 M42 15 L45 18 M56 15 L53 12 M56 15 L53 18"
        fill="none" stroke="#38145c" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;
  const CURSOR_FOG_COVER_SVG = `
    <svg class="hand-svg-fog-cover" viewBox="0 0 64 64" aria-hidden="true">
      ${CURSOR_CROSSHAIR_BASE}
      <rect x="37" y="38" width="23" height="22" rx="3" fill="#f6efdc" stroke="#38145c" stroke-width="2.8"/>
      <path d="M42 54 H55 a4 4 0 0 0 0-8 a5.5 5.5 0 0 0-10-1 a3.5 3.5 0 0 0-3 9 Z" fill="#38145c"/>
    </svg>
  `;
  const CURSOR_FOG_REVEAL_SVG = `
    <svg class="hand-svg-fog-reveal" viewBox="0 0 64 64" aria-hidden="true">
      ${CURSOR_CROSSHAIR_BASE}
      <rect x="37" y="38" width="23" height="22" rx="3" fill="#38145c" stroke="#38145c" stroke-width="2.8"/>
      <path d="M40 49 C43 44 54 44 57 49 C54 54 43 54 40 49 Z" fill="#f6efdc" stroke="#f6efdc" stroke-width="1.6"/>
      <circle cx="48.5" cy="49" r="3" fill="#38145c"/>
    </svg>
  `;
  const CURSOR_STAMP_SVG = `
    <svg class="hand-svg-stamp" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M24 14 C24 8 40 8 40 14 C40 19 36 22 36 27 V34 H28 V27 C28 22 24 19 24 14 Z"
        fill="#f6efdc" stroke="#38145c" stroke-width="3.4" stroke-linejoin="round"/>
      <rect x="11" y="34" width="42" height="12" rx="4" fill="#f6efdc" stroke="#38145c" stroke-width="3.4"/>
      <rect x="9" y="46" width="46" height="9" rx="2.5" fill="var(--cursor-color, #ff1a1a)" stroke="#38145c" stroke-width="3.2"/>
      <path d="M16 57 H48" fill="none" stroke="var(--cursor-color, #ff1a1a)" stroke-width="3" stroke-linecap="round"/>
    </svg>
  `;

  // Local User Custom Hand & Tool Cursors
  let localHandCursorEl = document.getElementById('local-hand-cursor');
  if (!localHandCursorEl) {
    localHandCursorEl = document.createElement('div');
    localHandCursorEl.id = 'local-hand-cursor';
    localHandCursorEl.className = 'remote-peer-hand';
    localHandCursorEl.innerHTML = `<div class="remote-peer-hand-icon">${PEER_HAND_OPEN_SVG}${PEER_HAND_GRAB_SVG}${PEER_HAND_POINT_SVG}${CURSOR_TEXT_SVG}${CURSOR_BUCKET_SVG}${CURSOR_ERASE_SHAPE_SVG}${CURSOR_ERASE_AREA_SVG}${CURSOR_LINE_SVG}${CURSOR_RECT_SVG}${CURSOR_CIRCLE_SVG}${CURSOR_ARC_SVG}${CURSOR_POLYGON_SVG}${CURSOR_PAN_SVG}${CURSOR_FOG_COVER_SVG}${CURSOR_FOG_REVEAL_SVG}${CURSOR_STAMP_SVG}</div>`;
    document.body.appendChild(localHandCursorEl);
  }

  function isPencilCursorTarget(el) {
    if (!el || !el.closest) return false;
    const liftedSheet = el.closest('.letter-paper-sheet.is-lifted');
    if (!liftedSheet) return false;
    if (el.closest('.drawing-sheet-canvas')) return true;
    if (el.closest('.paper-text-layer')) return true;
    const mapCanvas = el.closest('.map-canvas-container');
    if (mapCanvas) {
      const tool = liftedSheet.dataset ? liftedSheet.dataset.activeTool : '';
      if (tool && tool !== 'select' && tool !== 'pan') return true;
    }
    const txt = el.closest('textarea, [contenteditable="true"], input[type="text"], input[type="search"], input[type="number"], input:not([type])');
    if (txt && txt.closest('#tabletop')) return true;
    return false;
  }

  const lastLocalCursorPos = { x: null, y: null };
  const TEXT_INPUT_SELECTOR = '.paper-text-box-input, .paper-text-layer, textarea, [contenteditable="true"], input[type="text"], input[type="search"], input[type="number"], input:not([type])';
  const CHROME_UI_SELECTOR = 'button, select, a, label, input[type="checkbox"], input[type="radio"], input[type="range"], input[type="file"], input[type="button"], input[type="submit"], input[type="color"], .sheet-resize-handle, .map-toolbar, .sticky-mini-bar, .map-canvas-wrap, .sidebar-panel, .folder-tabs-bar, .folder-drawer, .tabletop-ctrl-bar, .minimap-container, .entity-action-popup, .sheet-close-menu, #death-stamp-banner, dialog, [popover]:popover-open, .lobby-overlay, .drawing-sheet-actions, .drawing-sheet-assign-wrap';
  const GRABBABLE_SELECTOR = '.paper-title-bar, .table-standee, .table-token, .map-lifted-standee, .map-lifted-token, .map-avatar-token, .map-floor-icon, .paper-text-box-bar, .paper-text-box-resize, .handout-resize-handle';

  function resolveLocalCursorState(el, isGrabbing, myColor) {
    if (document.body.classList.contains('is-death-stamp-mode')) {
      const onStampChrome = !!(el && el.closest && el.closest(
        '#death-stamp-banner, .sidebar-panel, .folder-tabs-bar, .folder-drawer, .tabletop-ctrl-bar, .minimap-container, .entity-action-popup, .sheet-close-menu, dialog, [popover]:popover-open, .lobby-overlay, .paper-title-bar button, .map-toolbar'
      ));
      if (!onStampChrome) {
        return {
          show: true,
          mode: 'stamp',
          color: document.body.dataset.stampColor || '#ff1a1a',
          grabbable: false
        };
      }
      return { show: false, mode: 'open', color: myColor, grabbable: false };
    }

    if (isGrabbing) {
      return { show: true, mode: 'grab', color: myColor, grabbable: false };
    }

    const onChromeUi = !!(el && el.closest && el.closest(CHROME_UI_SELECTOR));
    if (onChromeUi) {
      return { show: false, mode: 'open', color: myColor, grabbable: false };
    }

    const liftedSheet = el && el.closest ? el.closest('.letter-paper-sheet.is-lifted') : null;
    if (liftedSheet) {
      const sheetInk = (liftedSheet.dataset && liftedSheet.dataset.inkColor) || myColor;
      const activeTool = (liftedSheet.dataset && liftedSheet.dataset.activeTool) || '';

      if (el.closest('.drawing-sheet-canvas')) {
        return { show: true, mode: 'freehand', color: myColor, grabbable: false };
      }

      if (el.closest('.paper-text-box-resize') || el.closest('.paper-text-box-bar')) {
        if (activeTool === 'bucket') {
          return { show: true, mode: 'bucket', color: sheetInk, grabbable: false };
        }
        return { show: true, mode: 'grabbable', color: myColor, grabbable: true };
      }

      if (activeTool === 'bucket' && el.closest('.map-canvas-container')) {
        return { show: true, mode: 'bucket', color: sheetInk, grabbable: false };
      }

      const textTarget = el.closest(TEXT_INPUT_SELECTOR);
      if (textTarget) {
        let textColor = liftedSheet.classList.contains('tabloid-map-sheet') ? sheetInk : myColor;
        if (textTarget.classList && textTarget.classList.contains('paper-text-box-input') && textTarget.style.color) {
          textColor = textTarget.style.color;
        }
        return { show: true, mode: 'text', color: textColor, grabbable: false };
      }

      if (liftedSheet.classList.contains('tabloid-map-sheet') && el.closest('.map-canvas-container')) {
        if (activeTool === 'freehand' || activeTool === 'line' || activeTool === 'rect' || activeTool === 'circle' || activeTool === 'arc' || activeTool === 'polygon') {
          return { show: true, mode: activeTool, color: sheetInk, grabbable: false };
        }
        if (activeTool === 'erase-shape' || activeTool === 'erase-area') {
          return { show: true, mode: activeTool, color: '#f29cb0', grabbable: false };
        }
        if (activeTool === 'fog-cover') {
          return { show: true, mode: 'fog-cover', color: '#38145c', grabbable: false };
        }
        if (activeTool === 'fog-reveal') {
          return { show: true, mode: 'fog-reveal', color: '#f6efdc', grabbable: false };
        }
        if (activeTool === 'pan') {
          return { show: true, mode: 'pan', color: myColor, grabbable: false };
        }
        const onSelectableCanvasObj = !!(el.closest('.map-lifted-standee, .map-lifted-token, .map-floor-icon, .paper-text-box, .map-shapes-layer *'));
        if (onSelectableCanvasObj) {
          return { show: true, mode: 'grabbable', color: myColor, grabbable: true };
        }
        return { show: true, mode: 'open', color: myColor, grabbable: false };
      }

      if (el.closest(GRABBABLE_SELECTOR)) {
        return { show: true, mode: 'grabbable', color: myColor, grabbable: true };
      }
      return { show: true, mode: 'open', color: myColor, grabbable: false };
    }

    if (el && el.closest && el.closest(TEXT_INPUT_SELECTOR)) {
      return { show: true, mode: 'text', color: myColor, grabbable: false };
    }

    const onGrabbable = !!(el && el.closest && el.closest(GRABBABLE_SELECTOR));
    return {
      show: true,
      mode: onGrabbable ? 'grabbable' : 'open',
      color: myColor,
      grabbable: onGrabbable
    };
  }

  function updateLocalHandCursorVisual(clientX, clientY, targetEl) {
    if (!localHandCursorEl || !tabletop) return;
    if (Number.isFinite(clientX) && Number.isFinite(clientY)) {
      lastLocalCursorPos.x = clientX;
      lastLocalCursorPos.y = clientY;
    }
    const rect = tabletop.getBoundingClientRect();
    const insideTable = clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
    const isPanning = document.body.classList.contains('is-panning-active');
    const isGrabbing = !!window._isDraggingSheet || isPanning;
    const el = targetEl && targetEl.nodeType === 1 ? targetEl : document.elementFromPoint(clientX, clientY);
    const myColor = (typeof getLocalOwnerColor === 'function') ? getLocalOwnerColor() : '#4e7d47';
    const state = resolveLocalCursorState(el, isGrabbing, myColor);
    const shouldShow = (insideTable && state.show) || isGrabbing;
    if (!shouldShow) {
      localHandCursorEl.classList.remove('is-visible', 'is-grabbing', 'is-pointing', 'is-hover-grabbable');
      localHandCursorEl.dataset.cursorMode = 'open';
      document.body.classList.remove('use-hand-cursor');
      return;
    }
    localHandCursorEl.style.setProperty('--peer-color', myColor);
    localHandCursorEl.style.setProperty('--cursor-color', state.color || myColor);
    localHandCursorEl.dataset.cursorMode = state.mode;
    localHandCursorEl.dataset.cursorColor = state.color || myColor;
    localHandCursorEl.style.transform = `translate3d(${Math.round(clientX)}px, ${Math.round(clientY)}px, 0)`;
    localHandCursorEl.classList.add('is-visible');
    localHandCursorEl.classList.toggle('is-grabbing', state.mode === 'grab');
    localHandCursorEl.classList.toggle('is-pointing', state.mode === 'freehand');
    localHandCursorEl.classList.toggle('is-hover-grabbable', state.grabbable);
    document.body.classList.add('use-hand-cursor');
  }
  window.updateLocalHandCursorVisual = updateLocalHandCursorVisual;
  window.refreshLocalHandCursor = function() {
    if (lastLocalCursorPos.x === null || lastLocalCursorPos.y === null) return;
    updateLocalHandCursorVisual(lastLocalCursorPos.x, lastLocalCursorPos.y, null);
  };

  document.addEventListener('pointerleave', () => {
    if (localHandCursorEl) localHandCursorEl.classList.remove('is-visible');
    document.body.classList.remove('use-hand-cursor');
  });

  function removeRemotePeerHand(peerId) {
    const rec = remotePeerHands.get(peerId);
    if (!rec) return;
    clearTimeout(rec.idleTimer);
    if (rec.el && rec.el.parentNode) rec.el.parentNode.removeChild(rec.el);
    remotePeerHands.delete(peerId);
  }

  function clearAllRemotePeerHands() {
    Array.from(remotePeerHands.keys()).forEach(removeRemotePeerHand);
  }

  function handleRemotePeerCursor(data) {
    if (!tableWorld || !data || !data.senderId) return;
    if (!Number.isFinite(data.x) || !Number.isFinite(data.y)) return;
    const peer = peers.get(data.senderId);
    const color = (peer && peer.color) || data.color || '#4e7d47';
    const label = (peer && peer.handle) || data.handle || 'Player';
    let rec = remotePeerHands.get(data.senderId);
    if (!rec) {
      const el = document.createElement('div');
      el.className = 'remote-peer-hand';
      el.dataset.peerId = data.senderId;
      el.innerHTML = `<div class="remote-peer-hand-icon">${PEER_HAND_OPEN_SVG}${PEER_HAND_GRAB_SVG}${PEER_HAND_POINT_SVG}</div><div class="remote-peer-hand-label"></div>`;
      tableWorld.appendChild(el);
      rec = {
        el,
        iconEl: el.querySelector('.remote-peer-hand-icon'),
        labelEl: el.querySelector('.remote-peer-hand-label'),
        idleTimer: null
      };
      remotePeerHands.set(data.senderId, rec);
    }
    rec.el.style.setProperty('--peer-color', color);
    if (rec.labelEl && rec.labelEl.textContent !== label) rec.labelEl.textContent = label;

    let vx, vy;
    const tf = window.getTabletopTransform ? window.getTabletopTransform() : {};
    const anchoredSheet = (data.sheetKey && Number.isFinite(data.rx) && Number.isFinite(data.ry))
      ? findSheetByLookupKey(data.sheetKey)
      : null;
    if (anchoredSheet && anchoredSheet.isConnected && tf.activeLiftedItem === anchoredSheet) {
      if (rec.el.parentElement !== anchoredSheet) anchoredSheet.appendChild(rec.el);
      const dims = getSheetBaseDimensions(anchoredSheet);
      const sw = anchoredSheet.offsetWidth || dims.w;
      const sh = anchoredSheet.offsetHeight || dims.h;
      vx = data.rx * sw;
      vy = data.ry * sh;
    } else {
      if (rec.el.parentElement !== tableWorld) tableWorld.appendChild(rec.el);
      if (anchoredSheet && anchoredSheet.isConnected && anchoredSheet.dataset.onTable !== 'false') {
        const dims = getSheetBaseDimensions(anchoredSheet);
        const sw = anchoredSheet.offsetWidth || dims.w;
        const sh = anchoredSheet.offsetHeight || dims.h;
        vx = (parseFloat(anchoredSheet.style.left) || anchoredSheet.offsetLeft || 0) + data.rx * sw;
        vy = (parseFloat(anchoredSheet.style.top) || anchoredSheet.offsetTop || 0) + data.ry * sh;
      } else {
        const vp = rotatePointCW(data.x, data.y, WORLD_SIZE / 2, WORLD_SIZE / 2, S.currentViewRotation);
        vx = vp.x;
        vy = vp.y;
      }
    }
    rec.el.style.left = `${Math.round(vx)}px`;
    rec.el.style.top = `${Math.round(vy)}px`;

    const seatObj = (peer && peer.resolvedSeat)
      || (data.seatId && ALL_SEATS_MAP.get(data.seatId))
      || null;
    const seatTheta = seatObj ? seatObj.theta : 0;
    const isPointing = !!data.pointing && !data.grabbing;
    const handDeg = isPointing ? 0 : (((S.currentViewRotation - seatTheta) % 360 + 360) % 360);
    if (rec.iconEl) rec.iconEl.style.transform = `rotate(${handDeg}deg)`;

    rec.el.classList.toggle('is-grabbing', !!data.grabbing);
    rec.el.classList.toggle('is-pointing', isPointing);
    rec.el.classList.remove('is-idle');
    clearTimeout(rec.idleTimer);
    rec.idleTimer = setTimeout(() => {
      if (rec.el) rec.el.classList.add('is-idle');
    }, 3000);
  }

  function handleRemoteLiveDrag(data) {
    if (!data || !Array.isArray(data.items) || data.items.length === 0) return;
    if (data.kind === 'sheet') {
      const tf = window.getTabletopTransform ? window.getTabletopTransform() : {};
      let movedAny = false;
      data.items.forEach(item => {
        if (!item || !item.id || !Number.isFinite(item.x) || !Number.isFinite(item.y)) return;
        const targetSheet = findSheetByLookupKey(item.id);
        if (!targetSheet || !targetSheet.isConnected) return;
        if (targetSheet.dataset.sharedWithAll !== 'true' && targetSheet.dataset.ownerId !== S.localOwnerId && !targetSheet.dataset.charId) return;
        if (tf.activeLiftedItem === targetSheet) return;
        const dims = getSheetBaseDimensions(targetSheet);
        const w = targetSheet.offsetWidth || dims.w;
        const h = targetSheet.offsetHeight || dims.h;
        const vr = worldToViewRect(item.x, item.y, w, h, S.currentViewRotation);
        targetSheet.style.left = `${vr.left}px`;
        targetSheet.style.top = `${vr.top}px`;
        movedAny = true;
        if (targetSheet.classList.contains('tabloid-map-sheet') && window.syncAnchoredStandeesForMap) {
          window.syncAnchoredStandeesForMap(targetSheet, 1);
        }
        if (isBoardAnchorSheet(targetSheet) && window.syncAnchoredEntitiesForInitiativeSheet) {
          window.syncAnchoredEntitiesForInitiativeSheet(targetSheet);
        }
      });
      if (movedAny && window.refreshMinimap) window.refreshMinimap();
    } else if (data.kind === 'standee') {
      data.items.forEach(item => {
        if (!item || !item.id || !Number.isFinite(item.x) || !Number.isFinite(item.y)) return;
        const st = S.standees.find(s => s.id === item.id);
        if (!st) return;
        st.x = Math.max(40, Math.min(WORLD_SIZE - 40, item.x));
        st.y = Math.max(40, Math.min(WORLD_SIZE - 40, item.y));
        const vp = rotatePointCW(st.x, st.y, WORLD_SIZE / 2, WORLD_SIZE / 2, S.currentViewRotation);
        const el = tableWorld ? tableWorld.querySelector(`.table-standee[data-standee-id="${CSS.escape(st.id)}"]`) : null;
        if (el) {
          el.style.left = `${Math.round(vp.x)}px`;
          el.style.top = `${Math.round(vp.y)}px`;
        }
        updateStandeeMapAnchor(st, vp.x, vp.y);
        if (window.updateEntityInitiativeAnchor) window.updateEntityInitiativeAnchor(st, vp.x, vp.y);
        if (el) syncStandeeMapScaleForEl(el);
      });
    } else if (data.kind === 'token') {
      data.items.forEach(item => {
        if (!item || !item.id || !Number.isFinite(item.x) || !Number.isFinite(item.y)) return;
        const tk = S.tableTokens.find(t => t.id === item.id);
        if (!tk) return;
        tk.x = Math.max(40, Math.min(WORLD_SIZE - 40, item.x));
        tk.y = Math.max(40, Math.min(WORLD_SIZE - 40, item.y));
        const vp = rotatePointCW(tk.x, tk.y, WORLD_SIZE / 2, WORLD_SIZE / 2, S.currentViewRotation);
        const el = tableWorld ? tableWorld.querySelector(`.table-token[data-token-id="${CSS.escape(tk.id)}"]`) : null;
        if (el) {
          el.style.left = `${Math.round(vp.x)}px`;
          el.style.top = `${Math.round(vp.y)}px`;
        }
        if (window.updateEntityInitiativeAnchor) window.updateEntityInitiativeAnchor(tk, vp.x, vp.y);
        if (el) syncTokenZIndex(tk, el);
      });
    }
  }

  const lastLiveDragTs = { sheet: 0, standee: 0, token: 0 };
  function broadcastP2PLiveDrag(kind, items, force = false) {
    if (peers.size === 0 && !bcSignal) return;
    if (!kind || !Array.isArray(items) || items.length === 0) return;
    const now = performance.now();
    if (!force && now - (lastLiveDragTs[kind] || 0) < 33) return;
    lastLiveDragTs[kind] = now;
    broadcastP2PPayload({
      type: 'LIVE_DRAG',
      kind,
      items
    });
  }
  window.broadcastP2PLiveDrag = broadcastP2PLiveDrag;

  function broadcastP2PDrawEvent(payload) {
    if (peers.size === 0 && !bcSignal) return;
    if (!payload || !payload.type || !payload.sheetKey) return;
    broadcastP2PPayload(payload);
  }
  window.broadcastP2PDrawEvent = broadcastP2PDrawEvent;

  let lastCursorSentTs = 0;
  let lastCursorGrabState = false;
  let lastCursorPointState = false;
  let lastCursorWorld = null;
  function emitLocalCursorMove(clientX, clientY, force = false, targetEl = null) {
    updateLocalHandCursorVisual(clientX, clientY, targetEl);
    if (peers.size === 0 && !bcSignal) return;
    if (!tabletop) return;
    const grabbing = !!window._isDraggingSheet || document.body.classList.contains('is-panning-active');
    const el = targetEl && targetEl.nodeType === 1 ? targetEl : document.elementFromPoint(clientX, clientY);
    const pointing = !grabbing && isPencilCursorTarget(el);
    const now = performance.now();
    if (!force && grabbing === lastCursorGrabState && pointing === lastCursorPointState && now - lastCursorSentTs < 33) return;
    const rect = tabletop.getBoundingClientRect();
    const insideTable = clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
    if (!insideTable && !grabbing && !force) return;
    const wp = screenClientToCanonicalWorld(clientX, clientY);
    const wx = Math.round(Math.max(-120, Math.min(WORLD_SIZE + 120, wp.x)));
    const wy = Math.round(Math.max(-120, Math.min(WORLD_SIZE + 120, wp.y)));

    let sheetKey = null, rx = null, ry = null;
    const hitSheet = el && el.closest ? el.closest('.letter-paper-sheet') : null;
    if (hitSheet && hitSheet.id !== 'person-sheet' && (hitSheet.dataset.sharedWithAll === 'true' || hitSheet.dataset.charId)) {
      const sr = hitSheet.getBoundingClientRect();
      if (sr.width > 10 && sr.height > 10) {
        sheetKey = getSheetLookupKey(hitSheet);
        rx = Math.round(((clientX - sr.left) / sr.width) * 1000) / 1000;
        ry = Math.round(((clientY - sr.top) / sr.height) * 1000) / 1000;
      }
    }

    lastCursorSentTs = now;
    lastCursorGrabState = grabbing;
    lastCursorPointState = pointing;
    lastCursorWorld = { x: wx, y: wy };
    const pres = getLocalPresence();
    broadcastP2PPayload({
      type: 'CURSOR_MOVE',
      x: wx,
      y: wy,
      sheetKey,
      rx,
      ry,
      grabbing,
      pointing,
      handle: pres.handle,
      color: pres.color,
      seatId: pres.seatId
    });
  }

  window.addEventListener('pointermove', (e) => {
    emitLocalCursorMove(e.clientX, e.clientY, false, e.target);
  }, { capture: true, passive: true });

  window.addEventListener('pointerdown', (e) => {
    requestAnimationFrame(() => {
      const nowGrab = !!window._isDraggingSheet || document.body.classList.contains('is-panning-active');
      updateLocalHandCursorVisual(e.clientX, e.clientY, e.target);
      if (nowGrab !== lastCursorGrabState) {
        emitLocalCursorMove(e.clientX, e.clientY, true, e.target);
      }
    });
  }, { capture: true, passive: true });

  const flushCursorRelease = (e) => {
    requestAnimationFrame(() => {
      const nowGrab = !!window._isDraggingSheet || document.body.classList.contains('is-panning-active');
      if (e && Number.isFinite(e.clientX) && Number.isFinite(e.clientY)) {
        updateLocalHandCursorVisual(e.clientX, e.clientY, e.target);
      }
      if (lastCursorGrabState && !nowGrab) {
        if (e && Number.isFinite(e.clientX) && Number.isFinite(e.clientY)) {
          emitLocalCursorMove(e.clientX, e.clientY, true, e.target);
        } else if (lastCursorWorld && (peers.size > 0 || bcSignal)) {
          lastCursorGrabState = false;
          const pres = getLocalPresence();
          broadcastP2PPayload({
            type: 'CURSOR_MOVE',
            x: lastCursorWorld.x,
            y: lastCursorWorld.y,
            grabbing: false,
            handle: pres.handle,
            color: pres.color,
            seatId: pres.seatId
          });
        }
      }
    });
  };
  window.addEventListener('pointerup', flushCursorRelease, { capture: true, passive: true });
  window.addEventListener('pointercancel', flushCursorRelease, { capture: true, passive: true });

  window.joinP2PRoom = function(roomCode) {
    connectRoom(roomCode);
    const feed = document.getElementById('feed');
    if (feed) {
      const entry = document.createElement('div');
      entry.className = 'feed-entry roll-entry';
      entry.innerHTML = `<span class="timestamp">[P2P]</span> <span class="content">Connected to room "${escapeHtml(activeRoom)}".</span>`;
      feed.appendChild(entry);
      feed.scrollTop = feed.scrollHeight;
      if (window.saveLocalFeedSnapshot) window.saveLocalFeedSnapshot();
    }
  };

  window.logP2PPeers = function() {
    const feed = document.getElementById('feed');
    if (!feed) return;
    const entry = document.createElement('div');
    entry.className = 'feed-entry';
    const list = Array.from(peers.values()).map(p => `${p.handle} (${p.role.toUpperCase()})`).join(', ') || 'No remote peers connected';
    entry.innerHTML = `<span class="timestamp">[P2P]</span> <span class="content">Room "${escapeHtml(activeRoom)}" peers (${peers.size}): ${escapeHtml(list)}</span>`;
    feed.appendChild(entry);
    feed.scrollTop = feed.scrollHeight;
  };

  if (personHandleInput) {
    personHandleInput.addEventListener('change', () => {
      broadcastP2PPresence();
    });
  }

  function copyRoomInvite(feedbackBtn) {
    const inviteUrl = getInviteUrlForRoom(activeRoom);
    if (settingsInviteUrl) settingsInviteUrl.value = inviteUrl;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(inviteUrl).catch(() => {});
    }
    if (feedbackBtn) {
      const orig = feedbackBtn.innerText;
      feedbackBtn.innerText = 'Copied!';
      setTimeout(() => { feedbackBtn.innerText = orig; }, 1600);
    }
    const feed = document.getElementById('feed');
    if (feed) {
      const entry = document.createElement('div');
      entry.className = 'feed-entry';
      entry.innerHTML = `<span class="timestamp">[P2P]</span> <span class="content">Invite URL copied: ${escapeHtml(inviteUrl)}</span>`;
      feed.appendChild(entry);
      feed.scrollTop = feed.scrollHeight;
    }
  }

  if (btnJoinRoom && roomInput) {
    btnJoinRoom.addEventListener('click', (e) => {
      e.stopPropagation();
      window.joinP2PRoom(roomInput.value);
    });
  }
  if (btnSettingsJoin && settingsRoomInput) {
    btnSettingsJoin.addEventListener('click', (e) => {
      e.stopPropagation();
      window.joinP2PRoom(settingsRoomInput.value);
    });
  }
  if (btnCopyInvite) {
    btnCopyInvite.addEventListener('click', (e) => {
      e.stopPropagation();
      copyRoomInvite(btnCopyInvite);
    });
  }
  if (btnSettingsCopyInvite) {
    btnSettingsCopyInvite.addEventListener('click', (e) => {
      e.stopPropagation();
      copyRoomInvite(btnSettingsCopyInvite);
    });
  }

  const lobbyModalEl = document.getElementById('session-lobby-modal');
  if (!lobbyModalEl || lobbyModalEl.style.display === 'none') {
    connectRoom(activeRoom);
  }
};
