// Oyunun kuralları: sıra kimde, hakem kim, puan kaç, hangi karakter seçilebilir.
// Saf fonksiyonlar: Firebase'i de arayüzü de bilmez, kolayca test edilir.
// Aynı kurallar sunucuda database.rules.json ile de zorunlu tutulur.
import {
  DEFAULT_DIFFICULTY, DIFFICULTIES, DIFFICULTY_CYCLE, JUDGE_MODES, MARKS, SCORING, TURN, UNLIMITED_PASSES,
} from "./constants.js";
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

/** Turda n. bilinen karakterin puanı: 100, 200, 300, ... */
export function guessPoints(n) {
  return SCORING.STEP * n;
}

/** Süre dolduktan sonra "son anda bildi": sıradaki puanın yarısı. */
export function latePoints(n) {
  return SCORING.LATE_STEP * n;
}

/**
 * Tur günlüğüne her karakterin kazandırdığı puanı ekler.
 * [{c, r:"g"}, {c, r:"p"}, {c, r:"g"}] → puanlar 100, 0, 200
 */
export function scoreLog(log) {
  let n = 0;
  return log.map((e) => {
    if (e.r === MARKS.GUESSED) return { ...e, points: guessPoints(++n) };
    if (e.r === MARKS.LATE) return { ...e, points: latePoints(++n) };
    return { ...e, points: 0 };
  });
}

export function isUnlimitedPasses(passLimit) {
  return passLimit >= UNLIMITED_PASSES;
}

export function passesLeft(room) {
  const limit = room.settings.passLimit;
  return isUnlimitedPasses(limit) ? Infinity : Math.max(0, limit - room.state.passes);
}

/** Filtreye (anime seçimi) uyan karakterler. */
export function filteredCharacters(characters, animeFilter) {
  return characters.filter((c) => animeFilter.length === 0 || animeFilter.includes(c.anime));
}

/** Etiketsiz karakterler orta sayılır. */
export function difficultyOf(character) {
  return Object.values(DIFFICULTIES).includes(character.difficulty) ? character.difficulty : DEFAULT_DIFFICULTY;
}

/** Turda `guessed` karakter bilindiyse sıradaki karakterin zorluğu (kolay → orta → zor → kolay ...). */
export function targetDifficulty(guessed) {
  return DIFFICULTY_CYCLE[guessed % DIFFICULTY_CYCLE.length];
}

/** İstenen zorluk yoksa önce en yakın zorluk denenir: kolay → orta → zor, orta → kolay → zor, zor → orta → kolay. */
function difficultyPreference(target) {
  const order = DIFFICULTY_CYCLE;
  const i = order.indexOf(target);
  return [...order].sort((a, b) => Math.abs(order.indexOf(a) - i) - Math.abs(order.indexOf(b) - i));
}

/**
 * Sıradaki karakteri seçer. Şartlar (önemliden önemsize):
 *   - aynı turda tekrar etmesin (havuz tamamen bitmedikçe)
 *   - istenen zorlukta olsun (yoksa en yakın zorluk)
 *   - son karakterlerle aynı animeden olmasın
 *   - bu oyunda daha önce çıkmamış olsun
 * Hepsine uyan yoksa şartlar bu sıranın tersinden gevşetilir.
 * @param {{characters, animeFilter, difficulty, recentAnimes:Set, usedInGame:Set, seenInTurn:Set, currentId:string|null}} p
 */
export function pickNextCharacter({ characters, animeFilter, difficulty, recentAnimes, usedInGame, seenInTurn, currentId }) {
  const pool = filteredCharacters(characters, animeFilter).filter((c) => c.id !== currentId);
  const fresh = (c) => !usedInGame.has(c.id);
  const unseen = (c) => !seenInTurn.has(c.id);
  const varied = (c) => !recentAnimes.has(c.anime);

  for (const level of difficultyPreference(difficulty)) {
    const atLevel = pool.filter((c) => difficultyOf(c) === level);
    const pick =
      pickRandom(atLevel.filter((c) => varied(c) && fresh(c))) ??
      pickRandom(atLevel.filter((c) => varied(c) && unseen(c))) ??
      pickRandom(atLevel.filter(fresh)) ??
      pickRandom(atLevel.filter(unseen));
    if (pick) return pick;
  }
  return pickRandom(pool); // havuz bu turda tamamen tükendiyse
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
