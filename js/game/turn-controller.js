// Oyun içi akış: oda verisine bakıp hangi ekranın gösterileceğine karar verir,
// sayacı işletir ve oyuncunun tuşlarını doğru yazma işlemine çevirir.
import { PHASES, RESULTS, ROOM, SCORING } from "../core/constants.js";
import { toUserMessage } from "../core/errors.js";
import { shuffle } from "../core/random.js";
import {
  canJudge, eligibleCharacters, guessPoints, judgeFor, nextTurnIndex, pickRandom,
  playerAtTurn, playerName, ranking, totalTurns, turnTimeline, withPlaces,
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

  begin = async () => {
    const room = this.#room;
    if (this.#busy || room?.state.phase !== PHASES.TURN_INTRO || room.state.player !== this.#uid) return;

    const pool = eligibleCharacters([...this.#summaries.values()], room.settings.animeFilter, room.usedCharacters);
    const pick = pickRandom(pool);
    if (!pick) {
      this.#toast.error("Havuzda karakter kalmadı. Host turu atlayabilir.");
      return;
    }
    await this.#run(() => this.#turns.beginTurn(this.#code, room.state, pick.id));
  };

  guessed = async () => {
    const room = this.#room;
    if (this.#busy || room?.state.phase !== PHASES.PLAYING || !canJudge(room, this.#uid)) return;
    const now = this.#clock.now();
    const { playStart, endAt } = turnTimeline(room);
    if (now < playStart || now >= endAt) return;
    const points = guessPoints(endAt - now, room.settings.duration);
    await this.#run(() =>
      this.#turns.submitResult(this.#code, room.state, { result: RESULTS.GUESSED, points, by: this.#uid })
    );
  };

  late = () => this.#decideAfterTimeUp(RESULTS.LATE);
  missed = () => this.#decideAfterTimeUp(RESULTS.MISSED);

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
    const ok = await this.#confirm.ask(`${playerName(room, room.state.player)} için bu tur 0 puanla atlansın mı?`, "Atla");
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

  async #decideAfterTimeUp(result) {
    const room = this.#room;
    if (this.#busy || room?.state.phase !== PHASES.RESULT_PROMPT || !canJudge(room, this.#uid)) return;
    const points = result === RESULTS.LATE ? SCORING.LATE_GUESS : SCORING.MISSED;
    await this.#run(() => this.#turns.submitResult(this.#code, room.state, { result, points, by: this.#uid }));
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
        }));
        break;

      case PHASES.TURN_RESULT:
        this.#show(key, () => this.#view.showResult({
          ...this.#resultText(room),
          character: this.#character(s.characterId),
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
    if (s.player === this.#uid) {
      return "Hazır olunca Başla'ya bas. Karakteri sen göremeyeceksin, arkadaşların ipucu verecek.";
    }
    const parts = [];
    if (guesser && !guesser.connected) parts.push(`${guesser.name} şu an bağlı değil.`);
    parts.push(s.judge ? `Hakem: ${playerName(room, s.judge)}` : "Bilince herkes 'Bildi'ye basabilir.");
    return parts.join(" ");
  }

  #resultText(room) {
    const s = room.state;
    const name = playerName(room, s.player);
    const byText = s.by ? `Karar veren: ${playerName(room, s.by)}` : "";
    switch (s.result) {
      case RESULTS.GUESSED: return { emoji: "🎉", title: `${name} bildi!`, pointsText: `+${s.points}`, byText };
      case RESULTS.LATE: return { emoji: "😅", title: `${name} son anda bildi!`, pointsText: `+${s.points}`, byText };
      case RESULTS.MISSED: return { emoji: "😢", title: `${name} bilemedi`, pointsText: "0", byText };
      default: return { emoji: "⏭️", title: "Tur atlandı", pointsText: "", byText: "" };
    }
  }

  #scoreRows(room) {
    return withPlaces(ranking(room)).map((p) => ({ name: p.name, score: p.score, place: p.place, isMe: p.id === this.#uid }));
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

    if (isGuesser) {
      this.#show(`guessing:${s.turnIndex}`, () => this.#view.showGuessing());
    } else {
      const judge = canJudge(room, this.#uid);
      this.#show(`watching:${s.turnIndex}`, () => this.#view.showWatching({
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
