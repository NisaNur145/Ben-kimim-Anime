// Oyunun kuralları: sıra kimde, hakem kim, puan kaç, hangi karakter seçilebilir.
// Saf fonksiyonlar: Firebase'i de arayüzü de bilmez, kolayca test edilir.
// Aynı kurallar sunucuda database.rules.json ile de zorunlu tutulur.
import { JUDGE_MODES, SCORING, TURN } from "./constants.js";
import { randomInt } from "./random.js";

export function isInRoom(room, uid) {
  return room.players.some((p) => p.id === uid);
}

export function playerName(room, uid) {
  return room.players.find((p) => p.id === uid)?.name ?? "?";
}

export function totalTurns(room) {
  return room.order.length * room.settings.roundsPerPlayer;
}

/** Sıra listesi tekrar tekrar dönülür: [A,B,C] → A,B,C,A,B,C,... */
export function playerAtTurn(room, turnIndex) {
  return room.order[turnIndex % room.order.length];
}

/** from'dan başlayarak hâlâ odada olan ilk oyuncunun turu. Kalmadıysa -1. */
export function nextTurnIndex(room, from) {
  for (let i = from; i < totalTurns(room); i++) {
    if (isInRoom(room, playerAtTurn(room, i))) return i;
  }
  return -1;
}

/**
 * "Sadece hakem" modunda hakem: host. Host tahmin ediyorsa sırada ondan önceki oyuncu.
 * "Herkes" modunda tek bir hakem yok → null.
 */
export function judgeFor(room, guesserId) {
  if (room.settings.judgeMode === JUDGE_MODES.EVERYONE) return null;
  if (guesserId !== room.hostId && isInRoom(room, room.hostId)) return room.hostId;

  const order = room.order;
  const i = order.indexOf(guesserId);
  for (let k = 1; k < order.length; k++) {
    const candidate = order[(i - k + order.length) % order.length];
    if (candidate !== guesserId && isInRoom(room, candidate)) return candidate;
  }
  return room.players.find((p) => p.id !== guesserId)?.id ?? null;
}

/** Bu kullanıcı "Bildi / Bildim / Bilemedim" tuşlarına basabilir mi? */
export function canJudge(room, uid) {
  const { player, judge } = room.state;
  if (!uid || uid === player || !isInRoom(room, uid)) return false;
  if (room.settings.judgeMode === JUDGE_MODES.EVERYONE) return true;
  return uid === judge;
}

/** Turun zaman çizelgesi (sunucu saatine göre ms). */
export function turnTimeline(room) {
  const playStart = room.state.startedAt + TURN.COUNTDOWN_MS;
  return { playStart, endAt: playStart + room.settings.duration * 1000 };
}

/** Süre içinde bilince: taban puan + kalan saniye (yukarı yuvarlanır). */
export function guessPoints(remainingMs, durationSec) {
  const seconds = Math.min(durationSec, Math.max(0, Math.ceil(remainingMs / 1000)));
  return SCORING.BASE + seconds;
}

/** Filtreye uyan ve bu oyunda henüz çıkmamış karakterler. */
export function eligibleCharacters(characters, animeFilter, usedIds) {
  return characters.filter(
    (c) => (animeFilter.length === 0 || animeFilter.includes(c.anime)) && !usedIds.has(c.id)
  );
}

export function pickRandom(items) {
  return items.length ? items[randomInt(0, items.length - 1)] : null;
}

/** Puan tablosu: yüksekten düşüğe, eşitlikte odaya önce giren önde. */
export function ranking(room) {
  return [...room.players].sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
}

/**
 * Derece ekler: eşit puanlılar aynı dereceyi paylaşır (100, 80, 80, 50 → 1, 2, 2, 4).
 * @param {Array<{score:number}>} sorted ranking() çıktısı
 */
export function withPlaces(sorted) {
  let place = 0;
  return sorted.map((p, i) => {
    if (i === 0 || sorted[i - 1].score !== p.score) place = i + 1;
    return { ...p, place };
  });
}
