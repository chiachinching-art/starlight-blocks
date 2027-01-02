/* js/net.js — Zero-Backend 4-Character Room Code P2P Multiplayer (PeerJS + Mock Transport) */
(function (root, factory) {
  const C = typeof module === 'object' && module.exports
    ? require('./constants.js')
    : root.StarlightBlocksConstants;
  const api = factory(C);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.StarlightBlocksNet = api;
})(typeof window !== 'undefined' ? window : globalThis, function (C) {
  'use strict';

  const MAX_PLAYERS = 4;
  const PEER_PREFIX = 'starlight-blocks-';
  const CODE_ALPHABET = C.ROOM_CODE_ALPHABET || 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const PEERJS_URLS = [
    'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
    'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
  ];
  const ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];

  let peerJsPromise = null;

  function safe(fn) {
    try { fn(); } catch (_) {}
  }

  function generateRoomCode(rngFn) {
    const rng = typeof rngFn === 'function' ? rngFn : Math.random;
    let out = '';
    for (let i = 0; i < 4; i++) {
      const idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * CODE_ALPHABET.length);
      out += CODE_ALPHABET[idx];
    }
    return out;
  }

  function extractToken(raw) {
    const s = String(raw == null ? '' : raw).trim();
    const m = s.match(/[?&]room=([^&#]+)/i);
    return m ? decodeURIComponent(m[1]).trim() : s;
  }

  function normalizeRoomCode(input) {
    const t = extractToken(input).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!t) return { ok: false, code: '', error: 'Pop in a 4-letter Room Code to join your family!' };
    if (t.length !== 4) return { ok: false, code: t.slice(0, 4), error: 'Room Codes are 4 characters long (like K7M9) — have another look!' };
    for (let i = 0; i < 4; i++) {
      if (CODE_ALPHABET.indexOf(t[i]) === -1) {
        return { ok: false, code: t, error: `Letter "${t[i]}" isn’t used in Room Codes (we skip I, O, 0 and 1 so they’re easy to read!).` };
      }
    }
    return { ok: true, code: t, error: '' };
  }

  function parseRoomCodeFromSearch(searchStr) {
    const raw = searchStr != null
      ? String(searchStr)
      : (typeof window !== 'undefined' && window.location ? String(window.location.search || '') : '');
    if (!raw || raw.indexOf('room=') === -1) return null;
    const n = normalizeRoomCode(extractToken(raw));
    return n.ok ? n.code : null;
  }

  function buildJoinLink(code, baseHref) {
    const n = normalizeRoomCode(code);
    if (!n.ok) return '';
    const href = baseHref || (typeof window !== 'undefined' && window.location ? window.location.href : 'https://example.com/');
    try {
      const u = new URL(href);
      u.search = `?room=${n.code}`;
      u.hash = '';
      return u.toString();
    } catch (_) {
      return `${String(href).split(/[?#]/)[0]}?room=${n.code}`;
    }
  }

  function sanitizeProfile(raw, fallbackId) {
    const p = raw && typeof raw === 'object' ? raw : {};
    return {
      id: String(p.id || fallbackId || 'p1').slice(0, 32),
      name: String(p.name || 'Star Player').trim().slice(0, 18) || 'Star Player',
      petId: C.PETS[p.petId] ? p.petId : 'sparky',
      difficulty: C.DIFFICULTIES[p.difficulty] ? p.difficulty : 'family',
      skills: Array.isArray(p.skills) && p.skills.length === 2 ? p.skills.slice() : C.DEFAULT_SKILLS.slice(),
      teamId: p.teamId === 'moon' ? 'moon' : (p.teamId === 'sun' ? 'sun' : null),
      isBot: !!p.isBot,
      isBotTakeover: !!p.isBotTakeover,
    };
  }

  function loadScriptUrl(url) {
    return new Promise((resolve, reject) => {
      if (typeof document === 'undefined') return reject(new Error('No document available.'));
      const sc = document.createElement('script');
      sc.src = url;
      sc.async = true;
      sc.onload = () => resolve();
      sc.onerror = () => reject(new Error(`Failed to load ${url}`));
      document.head.appendChild(sc);
    });
  }

  function ensurePeerJs() {
    if (typeof window !== 'undefined' && typeof window.Peer === 'function') {
      return Promise.resolve(window.Peer);
    }
    if (peerJsPromise) return peerJsPromise;
    peerJsPromise = (async () => {
      for (let i = 0; i < PEERJS_URLS.length; i++) {
        try {
          await loadScriptUrl(PEERJS_URLS[i]);
          if (typeof window !== 'undefined' && typeof window.Peer === 'function') {
            return window.Peer;
          }
        } catch (_) {}
      }
      peerJsPromise = null;
      throw new Error('Could not reach multiplayer relay right now.');
    })();
    return peerJsPromise;
  }

  // Deterministic in-memory mock transport mirroring PeerJS for offline/unit tests
  function createMockHub() {
    const peers = new Map();
    let seq = 0;

    function createPeer(id) {
      const peerId = id || `mock-peer-${++seq}`;
      const listeners = {};
      const peer = {
        id: peerId,
        destroyed: false,
        on(ev, fn) {
          if (!listeners[ev]) listeners[ev] = [];
          listeners[ev].push(fn);
        },
        emit(ev, a, b) {
          const list = listeners[ev] || [];
          for (let i = 0; i < list.length; i++) safe(() => list[i](a, b));
        },
        connect(targetId) {
          const remote = peers.get(targetId);
          const localL = {};
          const remoteL = {};
          const connA = {
            peer: targetId,
            open: true,
            on(ev, fn) { if (!localL[ev]) localL[ev] = []; localL[ev].push(fn); },
            send(pkt) {
              if (!connA.open || !connB.open) return;
              const copy = JSON.parse(JSON.stringify(pkt));
              (remoteL.data || []).forEach((fn) => safe(() => fn(copy)));
            },
            close() {
              if (!connA.open) return;
              connA.open = false;
              connB.open = false;
              (localL.close || []).forEach((fn) => safe(() => fn()));
              (remoteL.close || []).forEach((fn) => safe(() => fn()));
            },
          };
          const connB = {
            peer: peerId,
            open: true,
            on(ev, fn) { if (!remoteL[ev]) remoteL[ev] = []; remoteL[ev].push(fn); },
            send(pkt) {
              if (!connA.open || !connB.open) return;
              const copy = JSON.parse(JSON.stringify(pkt));
              (localL.data || []).forEach((fn) => safe(() => fn(copy)));
            },
            close() { connA.close(); },
          };
          if (!remote || remote.destroyed) {
            setTimeout(() => peer.emit('error', { type: 'peer-unavailable', message: 'We couldn’t find that Room Code — check the 4 letters and try again!' }), 0);
            return connA;
          }
          remote.emit('connection', connB);
          (localL.open || []).forEach((fn) => safe(() => fn()));
          return connA;
        },
        destroy() {
          peer.destroyed = true;
          peers.delete(peerId);
        },
      };
      peers.set(peerId, peer);
      // Synchronous open in mock mode so tests run deterministically
      return peer;
    }

    return { createPeer, isMock: true };
  }

  function createRoomHost(opts) {
    const o = opts || {};
    const code = o.code ? normalizeRoomCode(o.code).code : generateRoomCode(o.rng);
    const hostPeerId = PEER_PREFIX + code;
    const hostSeatId = 'host';
    let botSeq = 0;

    const state = {
      code,
      phase: 'lobby', // 'lobby' | 'match' | 'summary'
      gameMode: o.gameMode === 'coop_boss' ? 'coop_boss' : (o.gameMode === 'versus_teams' ? 'versus_teams' : 'versus'),
      arena: C.ARENAS && C.ARENAS[o.arena] ? o.arena : 'windmill_meadow',
      partyEventsEnabled: !!o.partyEventsEnabled,
      pureClassic: !!o.pureClassic,
      seed: Math.floor(Math.random() * 1e9),
      seats: [sanitizeProfile(o.profile, hostSeatId)],
      lastSummary: null,
    };
    state.seats[0].id = hostSeatId;
    state.seats[0].isHost = true;

    const guestConns = new Map(); // seatId -> conn
    let peer = null;
    let closed = false;

    function cloneState() {
      return JSON.parse(JSON.stringify(state));
    }

    function broadcast(pkt) {
      guestConns.forEach((conn) => safe(() => conn.send(pkt)));
    }

    function emitState() {
      const snap = cloneState();
      if (typeof o.onState === 'function') safe(() => o.onState(snap));
      broadcast({ type: 'room_state', state: snap });
    }

    function emitLocalEvent(ev) {
      if (typeof o.onEvent === 'function') safe(() => o.onEvent(ev));
    }

    function handleConnection(conn) {
      let boundSeatId = null;

      conn.on('data', (pkt) => {
        if (!pkt || typeof pkt !== 'object') return;
        if (pkt.type === 'join_req') {
          if (state.phase === 'match') {
            safe(() => conn.send({ type: 'error', message: 'Match in progress — join once this round finishes!' }));
            safe(() => conn.close());
            return;
          }
          if (state.seats.length >= MAX_PLAYERS) {
            safe(() => conn.send({ type: 'error', message: 'Room is full (4/4)!' }));
            safe(() => conn.close());
            return;
          }
          boundSeatId = `g_${conn.peer || Math.random().toString(36).slice(2, 8)}`;
          const seat = sanitizeProfile(pkt.profile, boundSeatId);
          seat.id = boundSeatId;
          seat.isHost = false;
          seat.isBot = false;
          seat.isBotTakeover = false;
          state.seats.push(seat);
          guestConns.set(boundSeatId, conn);
          safe(() => conn.send({ type: 'join_ack', seatId: boundSeatId, state: cloneState() }));
          emitState();
          return;
        }

        if (!boundSeatId) return;
        if (pkt.type === 'profile_update') {
          const seat = state.seats.find((s) => s.id === boundSeatId);
          if (seat && state.phase !== 'match') {
            const next = sanitizeProfile(pkt.profile, boundSeatId);
            seat.name = next.name;
            seat.petId = next.petId;
            seat.difficulty = next.difficulty;
            seat.skills = next.skills;
            emitState();
          }
        } else if (pkt.type === 'snapshot') {
          const ev = { type: 'snapshot', fromId: boundSeatId, snap: pkt.snap };
          emitLocalEvent(ev);
          broadcast(ev);
        } else if (pkt.type === 'action_event') {
          const ev = { type: 'action_event', fromId: boundSeatId, payload: pkt.payload };
          emitLocalEvent(ev);
          broadcast(ev);
        } else if (pkt.type === 'sticker') {
          const ev = { type: 'sticker', fromId: boundSeatId, stickerId: pkt.stickerId };
          emitLocalEvent(ev);
          broadcast(ev);
        }
      });

      conn.on('close', () => {
        if (!boundSeatId || closed) return;
        guestConns.delete(boundSeatId);
        const idx = state.seats.findIndex((s) => s.id === boundSeatId);
        if (idx === -1) return;
        if (state.phase === 'match') {
          // Smoothly convert disconnected guest to Friendly Bot takeover so match finishes cleanly!
          state.seats[idx].isBot = true;
          state.seats[idx].isBotTakeover = true;
          const ev = { type: 'bot_takeover', seatId: boundSeatId, name: state.seats[idx].name };
          emitLocalEvent(ev);
          broadcast(ev);
          emitState();
        } else {
          state.seats.splice(idx, 1);
          emitState();
        }
      });
    }

    if (o.transport && o.transport.isMock) {
      peer = o.transport.createPeer(hostPeerId);
      peer.on('connection', handleConnection);
      emitState();
    } else {
      ensurePeerJs()
        .then((PeerCtor) => {
          if (closed) return;
          peer = new PeerCtor(hostPeerId, { config: { iceServers: ICE_SERVERS } });
          peer.on('open', () => emitState());
          peer.on('connection', handleConnection);
          peer.on('error', (err) => {
            if (typeof o.onError === 'function') o.onError((err && err.message) || 'Room connection error.');
          });
        })
        .catch((err) => {
          if (typeof o.onError === 'function') o.onError(err.message);
        });
    }

    return {
      code,
      role: 'host',
      isHost: true,
      seatId: hostSeatId,
      getState: cloneState,
      setProfile(p) {
        const next = sanitizeProfile(p, hostSeatId);
        state.seats[0].name = next.name;
        state.seats[0].petId = next.petId;
        state.seats[0].difficulty = next.difficulty;
        state.seats[0].skills = next.skills;
        emitState();
      },
      setPureClassic(flag) {
        state.pureClassic = !!flag;
        emitState();
      },
      setGameMode(mode) {
        state.gameMode = mode === 'coop_boss' ? 'coop_boss' : (mode === 'versus_teams' ? 'versus_teams' : 'versus');
        emitState();
      },
      setArena(arenaId) {
        state.arena = C.ARENAS && C.ARENAS[arenaId] ? arenaId : 'windmill_meadow';
        emitState();
      },
      setPartyEventsEnabled(flag) {
        state.partyEventsEnabled = !!flag;
        emitState();
      },
      addBot(difficulty, petId) {
        if (state.seats.length >= MAX_PLAYERS || state.phase === 'match') return false;
        const pets = Object.keys(C.PETS);
        const id = `bot_${++botSeq}`;
        const botApi = typeof window !== 'undefined'
          ? window.StarlightBlocksBot
          : (typeof require === 'function' ? require('./bot.js') : null);
        const pickedSkills = botApi && typeof botApi.pickBotSkills === 'function'
          ? botApi.pickBotSkills(difficulty || 'family', state.seats.length, Math.random)
          : C.DEFAULT_SKILLS.slice();
        const seat = sanitizeProfile({
          id,
          name: C.BOT_NAMES[(botSeq - 1) % C.BOT_NAMES.length],
          petId: petId || pets[state.seats.length % pets.length],
          difficulty: difficulty || 'family',
          skills: pickedSkills,
          isBot: true,
        }, id);
        state.seats.push(seat);
        emitState();
        return true;
      },
      removeBot(id) {
        if (state.phase === 'match') return false;
        const idx = state.seats.findIndex((s) => s.id === id && s.isBot);
        if (idx === -1) return false;
        state.seats.splice(idx, 1);
        emitState();
        return true;
      },
      startMatch() {
        if (state.seats.length < 2) return false;
        state.phase = 'match';
        state.seed = (state.seed + 7919) >>> 0;
        state.lastSummary = null;
        emitState();
        const ev = { type: 'match_start', state: cloneState() };
        emitLocalEvent(ev);
        broadcast(ev);
        return true;
      },
      markMatchFinished(summary) {
        state.phase = 'summary';
        state.lastSummary = summary || {};
        emitState();
        broadcast({ type: 'match_summary', summary: state.lastSummary });
      },
      triggerRematch() {
        // Strip any disconnected takeover bots if desired? Keep bots or let host adjust in lobby; start fresh match!
        state.phase = 'match';
        state.seed = (state.seed + 104729) >>> 0;
        state.lastSummary = null;
        emitState();
        const ev = { type: 'rematch', state: cloneState() };
        emitLocalEvent(ev);
        broadcast(ev);
        return true;
      },
      returnToLobby() {
        // Remove disconnected takeover seats when returning to lobby so players can rejoin cleanly
        state.seats = state.seats.filter((s) => !s.isBotTakeover);
        state.phase = 'lobby';
        state.lastSummary = null;
        emitState();
      },
      sendSnapshot(snap) {
        broadcast({ type: 'snapshot', fromId: hostSeatId, snap });
      },
      sendActionEvent(payload) {
        broadcast({ type: 'action_event', fromId: hostSeatId, payload });
      },
      sendSticker(stickerId) {
        broadcast({ type: 'sticker', fromId: hostSeatId, stickerId });
      },
      leave() {
        if (closed) return;
        closed = true;
        broadcast({ type: 'host_ended', message: 'Host ended the room — returning to the Lobby.' });
        guestConns.forEach((conn) => safe(() => conn.close()));
        guestConns.clear();
        if (peer) safe(() => peer.destroy());
      },
    };
  }

  function joinRoomGuest(opts) {
    const o = opts || {};
    const norm = normalizeRoomCode(o.code);
    if (!norm.ok) {
      if (typeof o.onError === 'function') o.onError(norm.error);
      return null;
    }
    const code = norm.code;
    const hostPeerId = PEER_PREFIX + code;
    let peer = null;
    let conn = null;
    let seatId = null;
    let latestState = null;
    let closed = false;

    function wireConn(c) {
      conn = c;
      c.on('data', (pkt) => {
        if (!pkt || typeof pkt !== 'object') return;
        if (pkt.type === 'error') {
          if (typeof o.onError === 'function') o.onError(pkt.message || 'Could not join room.');
          return;
        }
        if (pkt.type === 'join_ack') {
          seatId = pkt.seatId;
          latestState = pkt.state;
          if (typeof o.onState === 'function') safe(() => o.onState(latestState));
          return;
        }
        if (pkt.type === 'room_state') {
          latestState = pkt.state;
          if (typeof o.onState === 'function') safe(() => o.onState(latestState));
          return;
        }
        if (typeof o.onEvent === 'function') safe(() => o.onEvent(pkt));
      });
      c.on('close', () => {
        if (!closed && typeof o.onEvent === 'function') {
          safe(() => o.onEvent({ type: 'disconnected' }));
        }
      });
      safe(() => c.send({ type: 'join_req', profile: sanitizeProfile(o.profile, 'guest') }));
    }

    if (o.transport && o.transport.isMock) {
      peer = o.transport.createPeer();
      const c = peer.connect(hostPeerId);
      wireConn(c);
    } else {
      ensurePeerJs()
        .then((PeerCtor) => {
          if (closed) return;
          peer = new PeerCtor(undefined, { config: { iceServers: ICE_SERVERS } });
          peer.on('open', () => {
            const c = peer.connect(hostPeerId, { reliable: true });
            c.on('open', () => wireConn(c));
            c.on('error', () => {
              if (typeof o.onError === 'function') o.onError('We couldn’t reach that Room Code — check the 4 letters and try again!');
            });
          });
          peer.on('error', () => {
            if (typeof o.onError === 'function') o.onError('We couldn’t find that Room Code — check the 4 letters and try again!');
          });
        })
        .catch((err) => {
          if (typeof o.onError === 'function') o.onError(err.message);
        });
    }

    return {
      code,
      role: 'guest',
      isHost: false,
      get seatId() { return seatId; },
      getState() { return latestState; },
      setProfile(p) {
        if (conn) safe(() => conn.send({ type: 'profile_update', profile: sanitizeProfile(p, seatId) }));
      },
      sendSnapshot(snap) {
        if (conn) safe(() => conn.send({ type: 'snapshot', snap }));
      },
      sendActionEvent(payload) {
        if (conn) safe(() => conn.send({ type: 'action_event', payload }));
      },
      sendSticker(stickerId) {
        if (conn) safe(() => conn.send({ type: 'sticker', stickerId }));
      },
      leave() {
        if (closed) return;
        closed = true;
        if (conn) safe(() => conn.close());
        if (peer) safe(() => peer.destroy());
      },
    };
  }

  return {
    MAX_PLAYERS,
    PEER_PREFIX,
    generateRoomCode,
    normalizeRoomCode,
    parseRoomCodeFromSearch,
    buildJoinLink,
    createMockHub,
    createRoomHost,
    joinRoomGuest,
  };
});
