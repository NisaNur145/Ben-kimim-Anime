// Tur durumunu değiştiren yazmalar. Her geçiş TEK bir update ile yapılır (atomik).
// Aynı anda iki kişi aynı geçişi denerse (örn. iki kişi "Bildi"ye basarsa)
// kurallar sadece ilkini kabul eder, ikincisi PERMISSION_DENIED alır → ignoreIfLost ile yutulur.
import { ref, update, serverTimestamp, increment } from "../core/sdk.js";
import { DB_PATHS, PHASES, RESULTS } from "../core/constants.js";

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

/** Bir turun değişmeyen alanları. */
function turnBase(state) {
  return {
    turnIndex: state.turnIndex,
    player: state.player,
    judge: state.judge,
    characterId: state.characterId,
    startedAt: state.startedAt,
  };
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

  /** (Tahmin eden) "Başla": karakteri seçer, geri sayım + süre başlar. */
  beginTurn(code, state, characterId) {
    return ignoreIfLost(
      this.#update(code, {
        state: compact({ ...turnBase(state), phase: PHASES.PLAYING, characterId, startedAt: serverTimestamp() }),
        [`usedCharacters/${characterId}`]: true,
      })
    );
  }

  /** (Herkes) Süre doldu → hakem kararı bekleniyor. İlk yazan kazanır. */
  timeUp(code, state) {
    return ignoreIfLost(
      this.#update(code, { state: compact({ ...turnBase(state), phase: PHASES.RESULT_PROMPT }) })
    );
  }

  /** (Hakem) Tur sonucunu yazar ve puanı aynı anda ekler. İlk basan kazanır. */
  submitResult(code, state, { result, points, by }) {
    const changes = {
      state: compact({
        ...turnBase(state),
        phase: PHASES.TURN_RESULT,
        result,
        points,
        by,
        resultAt: serverTimestamp(),
      }),
    };
    if (points > 0) changes[`players/${state.player}/score`] = increment(points);
    return ignoreIfLost(this.#update(code, changes));
  }

  /** (Host) Turu 0 puanla atlar (örn. sırası gelen oyuncunun bağlantısı koptu). */
  skip(code, state, by) {
    return ignoreIfLost(
      this.#update(code, {
        state: compact({
          ...turnBase(state),
          phase: PHASES.TURN_RESULT,
          result: RESULTS.SKIPPED,
          points: 0,
          by,
          resultAt: serverTimestamp(),
        }),
      })
    );
  }

  /** (Host) Sonraki tura geçer. */
  nextTurn(code, { turnIndex, player, judge }) {
    return ignoreIfLost(
      this.#update(code, { state: compact({ phase: PHASES.TURN_INTRO, turnIndex, player, judge }) })
    );
  }

  /** (Host) Oyun sonunda lobiye döner: puanları ve kullanılan karakterleri sıfırlar. */
  backToLobby(code, playerIds) {
    const changes = { state: { phase: PHASES.LOBBY }, usedCharacters: null };
    for (const id of playerIds) changes[`players/${id}/score`] = 0;
    return ignoreIfLost(this.#update(code, changes));
  }

  /** (Host) Oyunu bitirir. */
  finish(code, state) {
    return ignoreIfLost(
      this.#update(code, { state: { phase: PHASES.PODIUM, turnIndex: state.turnIndex } })
    );
  }
}
