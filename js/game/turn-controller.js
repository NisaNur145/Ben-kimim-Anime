// Oyun içi akış: oda verisine bakıp hangi ekranın gösterileceğine karar verir,
// sayacı işletir ve oyuncunun tuşlarını doğru yazma işlemine çevirir.
import { MARKS, PHASES, RECENT_ANIME_WINDOW, RESULTS, ROOM } from "../core/constants.js";
import { toUserMessage } from "../core/errors.js";
import { shuffle } from "../core/random.js";
import {
  canJudge, guessPoints, isUnlimitedPasses, judgeFor, latePoints,
  nextTurnIndex, passesLeft, pickNextCharacter, playerAtTurn, playerName, ranking,
  scoreLog, targetDifficulty, totalTurns, turnTimeline, withPlaces,
} from "../core/turn-rules.js";

const TIME_UP_RETRY_MS = 1000;

export class TurnController {
  #turns;
  #characters;
  #clock;
  #view;
  #toast;
  #confirm;
  #tickMs;

  #uid = null;
  #code = null;
  #room = null;
  #summaries = new Map();      // id → {id, name, anime}
  #summariesLoaded = false;
  #imageRequests = new Map();  // id → Promise
  #ticker = null;
  #panelKey = "";
  #busy = false;
  #timeUpSentFor = null;

  constructor({ turnRepository, characterRepository, clock, view, toast, confirmDialog, tickMs }) {
    this.#turns = turnRepository;
    this.#characters = characterRepository;
    this.#clock = clock;
    this.#view = view;
    this.#toast = toast;
    this.#confirm = confirmDialog;
    this.#tickMs = tickMs;
  }

  enter(uid, code) {
    this.stop();
    this.#uid = uid;
    this.#code = code;
    this.#summaries = new Map();
    this.#summariesLoaded = false;
    this.#imageRequests = new Map();
  }

  stop() {
    clearInterval(this.#ticker);
    this.#ticker = null;
    this.#room = null;
    this.#panelKey = "";
    this.#busy = false;
    this.#timeUpSentFor = null;
  }

  /** (Host, lobiden) Oyunu başlatır. */
  async startGame(room) {
    const order = shuffle(room.players.filter((p) => p.connected).map((p) => p.id));
    if (order.length < ROOM.MIN_PLAYERS) {
      this.#toast.error(`En az ${ROOM.MIN_PLAYERS} bağlı oyuncu gerekli.`);
      return;
    }
    const withOrder = { ...room, order };
    const player = playerAtTurn(withOrder, 0);
    try {
      await this.#turns.startGame(room.code, order, { player, judge: judgeFor(withOrder, player) });
    } catch (err) {
      this.#toast.error(toUserMessage(err, "Oyun başlatılamadı."));
    }
  }

  /** Oda her değiştiğinde çağrılır. */
  async onRoom(room) {
    this.#room = room;
    await this.#ensureSummaries();
    if (this.#room !== room) return; // bu arada yeni veri geldiyse onu çiz
    this.#render();
  }

  // ---- Tuşlar ----

  /** (Tahmin eden) Turu başlatır, ilk karakter seçilir. */
  begin = async () => {
    const room = this.#room;
    if (this.#busy || room?.state.phase !== PHASES.TURN_INTRO || room.state.player !== this.#uid) return;
    const pick = this.#pickNext(room, targetDifficulty(0)); // ilk karakter hep kolay
    if (!pick) {
      this.#toast.error("Seçili animelerde karakter yok. Host turu atlayabilir.");
      return;
    }
    await this.#run(() => this.#turns.beginTurn(this.#code, room.state, pick));
  };

  /** (Hakem) Doğru bildi → puan + sıradaki karakter. */
  guessed = async () => {
    const room = this.#room;
    if (this.#busy || room?.state.phase !== PHASES.PLAYING || !canJudge(room, this.#uid)) return;
    if (!this.#inPlayTime(room)) return;
    const points = guessPoints(room.state.guessed + 1);
    await this.#run(() =>
      this.#turns.guessed(this.#code, room.state, {
        points,
        nextCharacterId: this.#pickNext(room, targetDifficulty(room.state.guessed + 1)),
      })
    );
  };

  /** (Tahmin eden) Pas → sıradaki karakter, puan yok. */
  pass = async () => {
    const room = this.#room;
    if (this.#busy || room?.state.phase !== PHASES.PLAYING || room.state.player !== this.#uid) return;
    if (!this.#inPlayTime(room) || passesLeft(room) <= 0) return;
    // Pas zorluk sırasını ilerletmez: aynı seviyeden yeni karakter gelir
    const nextCharacterId = this.#pickNext(room, targetDifficulty(room.state.guessed));
    await this.#run(() => this.#turns.pass(this.#code, room.state, { nextCharacterId }));
  };

  /** (Hakem) Süre doldu, son karakteri son anda bildi. */
  late = async () => {
    const room = this.#room;
    if (!this.#canDecideAfterTimeUp(room)) return;
    const points = latePoints(room.state.guessed + 1);
    await this.#run(() => this.#turns.late(this.#code, room.state, { points, by: this.#uid }));
  };

  /** (Hakem) Süre doldu, son karakteri bilemedi. */
  missed = async () => {
    const room = this.#room;
    if (!this.#canDecideAfterTimeUp(room)) return;
    await this.#run(() => this.#turns.missed(this.#code, room.state, { by: this.#uid }));
  };

  next = async () => {
    const room = this.#room;
    if (this.#busy || !this.#isHost() || room.state.phase !== PHASES.TURN_RESULT) return;
    const idx = nextTurnIndex(room, room.state.turnIndex + 1);
    if (idx === -1) {
      await this.#run(() => this.#turns.finish(this.#code, room.state));
      return;
    }
    const player = playerAtTurn(room, idx);
    await this.#run(() =>
      this.#turns.nextTurn(this.#code, { turnIndex: idx, player, judge: judgeFor(room, player) })
    );
  };

  skip = async () => {
    const room = this.#room;
    if (!this.#isHost() || ![PHASES.TURN_INTRO, PHASES.PLAYING, PHASES.RESULT_PROMPT].includes(room.state.phase)) return;
    const ok = await this.#confirm.ask(
      `${playerName(room, room.state.player)} için bu tur bitirilsin mi? Şu ana kadar kazandığı puanlar kalır.`,
      "Turu Bitir"
    );
    if (!ok || this.#room?.state.turnIndex !== room.state.turnIndex) return;
    await this.#run(() => this.#turns.skip(this.#code, this.#room.state, this.#uid));
  };

  end = async () => {
    const room = this.#room;
    if (!this.#isHost() || room.state.phase === PHASES.PODIUM) return;
    const ok = await this.#confirm.ask("Oyun şimdi bitirilsin mi? Mevcut puanlarla sonuçlar gösterilir.", "Bitir");
    if (!ok) return;
    await this.#run(() => this.#turns.finish(this.#code, this.#room.state));
  };

  playAgain = async () => {
    const room = this.#room;
    if (this.#busy || !this.#isHost() || room.state.phase !== PHASES.PODIUM) return;
    await this.#run(() => this.#turns.backToLobby(this.#code, room.players.map((p) => p.id)));
  };

  // ---- İç işleyiş ----

  #canDecideAfterTimeUp(room) {
    return !this.#busy && room?.state.phase === PHASES.RESULT_PROMPT && canJudge(room, this.#uid);
  }

  #inPlayTime(room) {
    const now = this.#clock.now();
    const { playStart, endAt } = turnTimeline(room);
    return now >= playStart && now < endAt;
  }

  /** Sıradaki karakterin id'si: istenen zorlukta, son karakterlerden farklı animeden, mümkünse yeni. */
  #pickNext(room, difficulty) {
    const s = room.state;
    const turnIds = [...s.log.map((e) => e.c), ...(s.characterId ? [s.characterId] : [])];
    const recentAnimes = new Set(
      turnIds.slice(-RECENT_ANIME_WINDOW).map((id) => this.#summaries.get(id)?.anime).filter(Boolean)
    );
    const pick = pickNextCharacter({
      characters: [...this.#summaries.values()],
      animeFilter: room.settings.animeFilter,
      difficulty,
      recentAnimes,
      usedInGame: room.usedCharacters,
      seenInTurn: new Set(turnIds),
      currentId: s.characterId,
    });
    return pick?.id ?? s.characterId; // havuzda tek karakter varsa aynısı kalır
  }

  /** Tuşları kilitleyip yazmayı yapar. Yarışı kaybettiyse (başkası önce bastıysa) sessiz kalır. */
  async #run(action) {
    this.#busy = true;
    this.#view.setBusy(true);
    try {
      await action();
    } catch (err) {
      this.#toast.error(toUserMessage(err));
    } finally {
      this.#busy = false;
      this.#view.setBusy(false);
    }
  }

  #isHost() {
    return Boolean(this.#room && this.#room.hostId === this.#uid);
  }

  async #ensureSummaries() {
    if (this.#summariesLoaded) return;
    this.#summariesLoaded = true;
    try {
      const list = await this.#characters.getSummaries();
      this.#summaries = new Map(list.map((c) => [c.id, c]));
    } catch (err) {
      this.#summariesLoaded = false;
      this.#toast.error(toUserMessage(err, "Karakter havuzu yüklenemedi."));
    }
  }

  #character(id) {
    if (!id) return null;
    this.#loadImage(id);
    return this.#summary(id);
  }

  #summary(id) {
    return this.#summaries.get(id) ?? { id, name: "?", anime: "" };
  }

  #loadImage(id) {
    if (this.#imageRequests.has(id)) return;
    const request = this.#characters
      .getImage(id)
      .then((url) => this.#view.setCharacterImage(id, url))
      .catch((err) => {
        console.warn(err);
        this.#imageRequests.delete(id); // sonra tekrar denensin
      });
    this.#imageRequests.set(id, request);
  }

  /** Panel değiştiyse çizer; aynı paneldeyse (force değilse) dokunmaz. */
  #show(key, draw, { force = false } = {}) {
    if (this.#panelKey === key && !force) return;
    this.#panelKey = key;
    draw();
    this.#view.setBusy(this.#busy);
  }

  #render() {
    const room = this.#room;
    const s = room.state;
    const me = room.players.find((p) => p.id === this.#uid);
    const isHost = this.#isHost();
    const inTurn = [PHASES.TURN_INTRO, PHASES.PLAYING, PHASES.RESULT_PROMPT].includes(s.phase);

    this.#view.setHeader({
      turnLabel: s.phase === PHASES.PODIUM ? "Oyun bitti" : `Tur ${s.turnIndex + 1} / ${totalTurns(room)}`,
      myScore: me?.score ?? 0,
    });
    this.#view.setHostTools({ visible: isHost && s.phase !== PHASES.PODIUM, canSkip: inTurn, canEnd: true });

    if (s.phase === PHASES.PLAYING) {
      this.#startTicker();
      this.#tick();
      return;
    }
    this.#stopTicker();

    const key = `${s.phase}:${s.turnIndex}`;
    const guesserName = playerName(room, s.player);

    switch (s.phase) {
      case PHASES.TURN_INTRO:
        this.#show(key, () => this.#view.showIntro({
          isMe: s.player === this.#uid,
          guesserName,
          subtitle: this.#introSubtitle(room),
        }), { force: true });
        break;

      case PHASES.RESULT_PROMPT:
        this.#show(key, () => this.#view.showPrompt({
          character: this.#character(s.characterId),
          canJudge: canJudge(room, this.#uid),
          guesserName,
          lateLabel: `Son anda bildi (+${latePoints(s.guessed + 1)})`,
          summary: `Şu ana kadar ${s.guessed} karakter, +${s.turnPoints} puan`,
        }));
        break;

      case PHASES.TURN_RESULT:
        this.#show(key, () => this.#view.showResult({
          ...this.#resultText(room),
          entries: scoreLog(s.log).map((e) => ({ ...this.#summary(e.c), mark: e.r, points: e.points })),
          scores: this.#scoreRows(room),
          isHost,
          nextLabel: nextTurnIndex(room, s.turnIndex + 1) === -1 ? "Sonuçları Gör" : "Sonraki Tur",
        }), { force: true });
        break;

      case PHASES.PODIUM:
        this.#show(key, () => this.#view.showPodium({ rows: this.#scoreRows(room), isHost }), { force: true });
        break;

      default:
        break;
    }
  }

  #introSubtitle(room) {
    const s = room.state;
    const guesser = room.players.find((p) => p.id === s.player);
    const limit = room.settings.passLimit;
    if (s.player === this.#uid) {
      const passText = isUnlimitedPasses(limit) ? "sınırsız pas hakkın var" : `${limit} pas hakkın var`;
      return `Hazır olunca Başla'ya bas. Karakterleri sen göremeyeceksin, arkadaşların ipucu verecek. Süre bitene kadar bildiğin kadar puan: 1. karakter +100, 2. karakter +200… (${passText})`;
    }
    const parts = [];
    if (guesser && !guesser.connected) parts.push(`${guesser.name} şu an bağlı değil.`);
    parts.push(s.judge ? `Hakem: ${playerName(room, s.judge)}` : "Bilince herkes 'Bildi'ye basabilir.");
    return parts.join(" ");
  }

  #resultText(room) {
    const s = room.state;
    const name = playerName(room, s.player);
    const count = s.guessed;
    const emoji = s.result === RESULTS.SKIPPED && count === 0 ? "⏭️" : count === 0 ? "😢" : count >= 5 ? "🔥" : count >= 3 ? "🎉" : "🙂";
    const title = s.result === RESULTS.SKIPPED && s.log.length === 0
      ? "Tur atlandı"
      : count === 0 ? `${name} hiç bilemedi` : `${name} ${count} karakter bildi!`;
    const byText = s.result === RESULTS.SKIPPED
      ? "Tur host tarafından bitirildi."
      : s.by ? `Son karakter için karar veren: ${playerName(room, s.by)}` : "";
    return { emoji, title, pointsText: `+${s.turnPoints}`, byText };
  }

  #scoreRows(room) {
    return withPlaces(ranking(room)).map((p) => ({ name: p.name, score: p.score, place: p.place, isMe: p.id === this.#uid }));
  }

  #lastEvent(room) {
    const scored = scoreLog(room.state.log);
    const last = scored[scored.length - 1];
    if (!last) return null;
    const c = this.#summary(last.c);
    return last.r === MARKS.PASSED
      ? { kind: "pass", text: `⏭️ Pas: ${c.name}` }
      : { kind: "guess", text: `✓ ${c.name} +${last.points}` };
  }

  #startTicker() {
    if (!this.#ticker) this.#ticker = setInterval(() => this.#tick(), this.#tickMs);
  }

  #stopTicker() {
    clearInterval(this.#ticker);
    this.#ticker = null;
  }

  #tick() {
    const room = this.#room;
    if (!room || room.state.phase !== PHASES.PLAYING || room.state.startedAt === null) return;
    const s = room.state;
    const now = this.#clock.now();
    const { playStart, endAt } = turnTimeline(room);
    const isGuesser = s.player === this.#uid;

    if (now < playStart) {
      this.#show(`countdown:${s.turnIndex}`, () => this.#view.showCountdown({ isGuesser }));
      this.#view.setCountdown(Math.ceil((playStart - now) / 1000));
      return;
    }

    // Her bildi / pas sonrası adım değişir → ekran yeni karakterle yeniden çizilir
    const step = s.guessed + s.passes;
    const left = passesLeft(room);
    const stats = {
      guessed: s.guessed,
      turnPoints: s.turnPoints,
      nextPoints: guessPoints(s.guessed + 1),
      passesText: left === Infinity ? "Pas: sınırsız" : `Pas: ${left} hak`,
      last: this.#lastEvent(room),
    };

    if (isGuesser) {
      this.#show(`guessing:${s.turnIndex}:${step}`, () => this.#view.showGuessing({
        ...stats,
        canPass: left > 0,
        passLabel: left === Infinity ? "Pas" : `Pas (${left})`,
      }));
    } else {
      const judge = canJudge(room, this.#uid);
      this.#show(`watching:${s.turnIndex}:${step}`, () => this.#view.showWatching({
        ...stats,
        character: this.#character(s.characterId),
        guesserName: playerName(room, s.player),
        canJudge: judge,
        hint: judge ? "Doğru bilince bas!" : s.judge ? `Hakem: ${playerName(room, s.judge)}` : "",
      }));
    }

    const remaining = endAt - now;
    this.#view.setTimer(Math.ceil(Math.max(0, remaining) / 1000));
    if (remaining <= 0) this.#sendTimeUp(room);
  }

  /** Süre dolunca herkes dener, ilk yazan kazanır. Saat farkından reddedilirse kısa süre sonra tekrar dener. */
  async #sendTimeUp(room) {
    const idx = room.state.turnIndex;
    if (this.#timeUpSentFor === idx) return;
    this.#timeUpSentFor = idx;
    try {
      const won = await this.#turns.timeUp(this.#code, room.state);
      if (!won) {
        setTimeout(() => {
          if (this.#timeUpSentFor === idx && this.#room?.state.phase === PHASES.PLAYING) this.#timeUpSentFor = null;
        }, TIME_UP_RETRY_MS);
      }
    } catch (err) {
      console.warn(err);
      this.#timeUpSentFor = null;
    }
  }
}
