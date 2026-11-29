// Odaların veri erişim katmanı.
//   rooms/{code}     → oda (host, ayarlar, durum, oyuncular)
//   roomIndex/{code} → oluşturulma zamanı (süresi dolan odaları bulup silmek için)
import {
  ref, get, set, update, onValue, serverTimestamp,
  query, orderByValue, endAt, limitToFirst,
} from "../core/sdk.js";
import { DB_PATHS, DEFAULT_SETTINGS, PHASES, ROOM } from "../core/constants.js";
import { UserError } from "../core/errors.js";
import { generateRoomCode } from "../core/random.js";
import { lowerTr } from "../core/text.js";

const R = DB_PATHS.ROOMS;
const RI = DB_PATHS.ROOM_INDEX;

function isPermissionDenied(err) {
  return err?.code === "PERMISSION_DENIED" || /permission/i.test(err?.message ?? "");
}

function newPlayer(name) {
  return { name, score: 0, joinedAt: serverTimestamp(), connected: true };
}

function toList(value) {
  if (Array.isArray(value)) return value.filter((v) => typeof v === "string");
  if (value && typeof value === "object") return Object.values(value).filter((v) => typeof v === "string");
  return [];
}

/** Veritabanından gelen ham veriyi uygulamanın kullandığı düzgün nesneye çevirir. */
function toRoom(code, raw) {
  const players = Object.entries(raw.players ?? {})
    .map(([id, p]) => ({
      id,
      name: String(p?.name ?? "?"),
      score: Number(p?.score ?? 0),
      connected: p?.connected !== false,
      joinedAt: Number(p?.joinedAt ?? 0),
    }))
    .sort((a, b) => a.joinedAt - b.joinedAt);

  return {
    code,
    hostId: String(raw.hostId ?? ""),
    createdAt: Number(raw.createdAt ?? 0),
    settings: {
      ...DEFAULT_SETTINGS,
      ...(raw.settings ?? {}),
      animeFilter: toList(raw.settings?.animeFilter),
    },
    state: toState(raw.state),
    order: toList(raw.order),
    usedCharacters: new Set(Object.keys(raw.usedCharacters ?? {})),
    players,
  };
}

function toState(raw) {
  const s = raw ?? {};
  const str = (v) => (typeof v === "string" ? v : null);
  const num = (v) => (typeof v === "number" ? v : null);
  return {
    phase: str(s.phase) ?? PHASES.LOBBY,
    turnIndex: num(s.turnIndex) ?? 0,
    player: str(s.player),
    judge: str(s.judge),
    characterId: str(s.characterId),
    startedAt: num(s.startedAt),
    guessed: num(s.guessed) ?? 0,
    passes: num(s.passes) ?? 0,
    turnPoints: num(s.turnPoints) ?? 0,
    log: toLog(s.log),
    result: str(s.result),
    by: str(s.by),
    resultAt: num(s.resultAt),
  };
}

/** Tur günlüğü: [{c: karakterId, r: "g"|"p"|"l"|"m"}, ...] sırayla. */
function toLog(raw) {
  const entries = Array.isArray(raw) ? raw.map((v, i) => [i, v]) : Object.entries(raw ?? {});
  return entries
    .map(([i, v]) => ({ i: Number(i), c: typeof v?.c === "string" ? v.c : "", r: typeof v?.r === "string" ? v.r : "" }))
    .filter((e) => Number.isInteger(e.i) && e.c)
    .sort((a, b) => a.i - b.i)
    .map(({ c, r }) => ({ c, r }));
}

export class RoomRepository {
  #db;
  #clock;

  constructor(db, clock) {
    this.#db = db;
    this.#clock = clock;
  }

  /** @returns {Promise<string>} oda kodu */
  async create(hostUid, hostName, settings) {
    await this.#cleanupExpired().catch((e) => console.warn("cleanup:", e?.message ?? e));

    for (let i = 0; i < ROOM.CREATE_ATTEMPTS; i++) {
      const code = generateRoomCode();
      const existing = await get(ref(this.#db, `${R}/${code}/createdAt`));
      if (existing.exists() && Number(existing.val()) > this.#clock.now() - ROOM.TTL_MS) continue;

      try {
        await update(ref(this.#db), {
          [`${R}/${code}`]: {
            hostId: hostUid,
            createdAt: serverTimestamp(),
            settings,
            state: { phase: PHASES.LOBBY },
            players: { [hostUid]: newPlayer(hostName) },
          },
          [`${RI}/${code}`]: serverTimestamp(),
        });
        return code;
      } catch (err) {
        // Aynı anda başka biri aynı kodu aldıysa kurallar reddeder → başka kod dene
        if (!isPermissionDenied(err)) throw err;
      }
    }
    throw new UserError("Oda oluşturulamadı, tekrar dene.");
  }

  /** @returns {Promise<object|null>} */
  async get(code) {
    const snap = await get(ref(this.#db, `${R}/${code}`));
    return snap.exists() ? toRoom(code, snap.val()) : null;
  }

  /** Odayı canlı dinler. Oda silinirse callback null alır. @returns {() => void} */
  watch(code, onRoom, onError) {
    return onValue(
      ref(this.#db, `${R}/${code}`),
      (snap) => onRoom(snap.exists() ? toRoom(code, snap.val()) : null),
      onError
    );
  }

  /** Odaya katılır. Zaten odadaysa (yenileme) hiçbir şey yapmaz. */
  async join(code, uid, name) {
    const room = await this.get(code);
    if (!room) throw new UserError("Bu kodla bir oda bulunamadı.");
    if (room.players.some((p) => p.id === uid)) return room;
    if (room.state.phase !== PHASES.LOBBY) throw new UserError("Bu odada oyun başlamış, katılamazsın.");
    if (room.players.length >= ROOM.MAX_PLAYERS) throw new UserError("Oda dolu.");
    if (room.players.some((p) => lowerTr(p.name) === lowerTr(name))) {
      throw new UserError("Bu isim odada kullanılıyor, başka bir isim seç.");
    }
    try {
      await set(ref(this.#db, `${R}/${code}/players/${uid}`), newPlayer(name));
    } catch (err) {
      if (isPermissionDenied(err)) throw new UserError("Odaya katılınamadı.");
      throw err;
    }
    return room;
  }

  leave(code, uid) {
    return set(ref(this.#db, `${R}/${code}/players/${uid}`), null);
  }

  /** (Host) Oyuncuyu odadan çıkarır. */
  kick(code, uid) {
    return set(ref(this.#db, `${R}/${code}/players/${uid}`), null);
  }

  /** (Host) Odayı tamamen kapatır. */
  close(code) {
    return update(ref(this.#db), { [`${R}/${code}`]: null, [`${RI}/${code}`]: null });
  }

  /** (Host) Ayarları günceller. settings önceden doğrulanmış olmalı. */
  updateSettings(code, settings) {
    return set(ref(this.#db, `${R}/${code}/settings`), settings);
  }

  /** Süresi dolmuş odaları siler (en fazla CLEANUP_BATCH tane). Hata olursa sessizce geçer. */
  async #cleanupExpired() {
    const q = query(
      ref(this.#db, RI),
      orderByValue(),
      endAt(this.#clock.now() - ROOM.TTL_MS),
      limitToFirst(ROOM.CLEANUP_BATCH)
    );
    const snap = await get(q);
    const codes = [];
    snap.forEach((child) => { codes.push(child.key); });
    await Promise.allSettled(codes.map((code) => this.close(code)));
  }
}
