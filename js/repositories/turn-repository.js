// Tur durumunu değiştiren yazmalar. Her geçiş TEK bir update ile yapılır (atomik).
// Aynı anda iki kişi aynı geçişi denerse (örn. iki kişi "Bildi"ye basarsa ya da biri "Bildi"ye
// basarken tahmin eden "Pas"a basarsa) kurallar sadece ilkini kabul eder; ikincisi
// PERMISSION_DENIED alır → ignoreIfLost ile sessizce yutulur.
import { ref, update, serverTimestamp, increment } from "../core/sdk.js";
import { DB_PATHS, MARKS, PHASES, RESULTS } from "../core/constants.js";

const R = DB_PATHS.ROOMS;

function isPermissionDenied(err) {
  return err?.code === "PERMISSION_DENIED" || /permission/i.test(err?.message ?? "");
}

/** Yarışı kaybeden yazmayı sessizce yok sayar; diğer hataları fırlatır. @returns {Promise<boolean>} kazandıysa true */
async function ignoreIfLost(promise) {
  try {
    await promise;
    return true;
  } catch (err) {
    if (isPermissionDenied(err)) return false;
    throw err;
  }
}

/** Değeri null/undefined olan alanları atar (Firebase undefined kabul etmez). */
function compact(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== null && v !== undefined));
}

/** Günlük dizisini Firebase'e yazılacak {0: {...}, 1: {...}} biçimine çevirir. */
function logToDb(log) {
  return log.length ? Object.fromEntries(log.map((e, i) => [i, { c: e.c, r: e.r }])) : null;
}

/** Oynanan turun (playing / resultPrompt) değişmeyen ve sayaç alanları. */
function turnState(state, overrides = {}) {
  const merged = {
    turnIndex: state.turnIndex,
    player: state.player,
    judge: state.judge,
    startedAt: state.startedAt,
    characterId: state.characterId,
    guessed: state.guessed,
    passes: state.passes,
    turnPoints: state.turnPoints,
    log: state.log,
    ...overrides,
  };
  return compact({ ...merged, log: logToDb(merged.log) });
}

export class TurnRepository {
  #db;

  constructor(db) {
    this.#db = db;
  }

  #update(code, changes) {
    const prefixed = {};
    for (const [path, value] of Object.entries(changes)) prefixed[`${R}/${code}/${path}`] = value;
    return update(ref(this.#db), prefixed);
  }

  /** (Host) Oyunu başlatır: sırayı yazar, kullanılan karakterleri sıfırlar, ilk turu açar. */
  startGame(code, order, { player, judge }) {
    return this.#update(code, {
      order,
      usedCharacters: null,
      state: compact({ phase: PHASES.TURN_INTRO, turnIndex: 0, player, judge }),
    });
  }

  /** (Tahmin eden) "Başla": ilk karakter seçilir, geri sayım + süre başlar. */
  beginTurn(code, state, characterId) {
    return ignoreIfLost(
      this.#update(code, {
        state: compact({
          phase: PHASES.PLAYING,
          turnIndex: state.turnIndex,
          player: state.player,
          judge: state.judge,
          startedAt: serverTimestamp(),
          characterId,
          guessed: 0,
          passes: 0,
          turnPoints: 0,
        }),
        [`usedCharacters/${characterId}`]: true,
      })
    );
  }

  /** (Hakem) "Bildi!": puan eklenir, sıradaki karakter gelir. */
  guessed(code, state, { points, nextCharacterId }) {
    return ignoreIfLost(
      this.#update(code, {
        state: turnState(state, {
          phase: PHASES.PLAYING,
          characterId: nextCharacterId,
          guessed: state.guessed + 1,
          turnPoints: state.turnPoints + points,
          log: [...state.log, { c: state.characterId, r: MARKS.GUESSED }],
        }),
        [`players/${state.player}/score`]: increment(points),
        [`usedCharacters/${nextCharacterId}`]: true,
      })
    );
  }

  /** (Tahmin eden) "Pas": puan yok, sıradaki karakter gelir. */
  pass(code, state, { nextCharacterId }) {
    return ignoreIfLost(
      this.#update(code, {
        state: turnState(state, {
          phase: PHASES.PLAYING,
          characterId: nextCharacterId,
          passes: state.passes + 1,
          log: [...state.log, { c: state.characterId, r: MARKS.PASSED }],
        }),
        [`usedCharacters/${nextCharacterId}`]: true,
      })
    );
  }

  /** (Herkes) Süre doldu → hakem son karakter için karar verecek. İlk yazan kazanır. */
  timeUp(code, state) {
    return ignoreIfLost(this.#update(code, { state: turnState(state, { phase: PHASES.RESULT_PROMPT }) }));
  }

  /** (Hakem) Son karakteri son anda bildi: yarım puan. */
  late(code, state, { points, by }) {
    return ignoreIfLost(
      this.#update(code, {
        state: turnState(state, {
          phase: PHASES.TURN_RESULT,
          guessed: state.guessed + 1,
          turnPoints: state.turnPoints + points,
          log: [...state.log, { c: state.characterId, r: MARKS.LATE }],
          result: RESULTS.LATE,
          by,
          resultAt: serverTimestamp(),
        }),
        [`players/${state.player}/score`]: increment(points),
      })
    );
  }

  /** (Hakem) Son karakteri bilemedi. */
  missed(code, state, { by }) {
    return ignoreIfLost(
      this.#update(code, {
        state: turnState(state, {
          phase: PHASES.TURN_RESULT,
          log: [...state.log, { c: state.characterId, r: MARKS.MISSED }],
          result: RESULTS.MISSED,
          by,
          resultAt: serverTimestamp(),
        }),
      })
    );
  }

  /** (Host) Turu bitirir (örn. sırası gelen oyuncunun bağlantısı koptu). O ana kadarki puanlar kalır. */
  skip(code, state, by) {
    const ending = { phase: PHASES.TURN_RESULT, result: RESULTS.SKIPPED, by, resultAt: serverTimestamp() };
    // Tur hiç başlamadıysa (Başla'ya basılmadıysa) sayaç alanları yazılmaz
    const next = state.phase === PHASES.TURN_INTRO
      ? compact({ turnIndex: state.turnIndex, player: state.player, judge: state.judge, ...ending })
      : turnState(state, ending);
    return ignoreIfLost(this.#update(code, { state: next }));
  }

  /** (Host) Sonraki tura geçer. */
  nextTurn(code, { turnIndex, player, judge }) {
    return ignoreIfLost(
      this.#update(code, { state: compact({ phase: PHASES.TURN_INTRO, turnIndex, player, judge }) })
    );
  }

  /** (Host) Oyunu bitirir. */
  finish(code, state) {
    return ignoreIfLost(
      this.#update(code, { state: { phase: PHASES.PODIUM, turnIndex: state.turnIndex } })
    );
  }

  /** (Host) Oyun sonunda lobiye döner: puanları ve kullanılan karakterleri sıfırlar. */
  backToLobby(code, playerIds) {
    const changes = { state: { phase: PHASES.LOBBY }, usedCharacters: null };
    for (const id of playerIds) changes[`players/${id}/score`] = 0;
    return ignoreIfLost(this.#update(code, changes));
  }
}
