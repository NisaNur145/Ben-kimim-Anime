// Oyun içi ekranlar: sıra sende, geri sayım, tahmin/izleme, süre doldu, tur sonucu, oyun sonu.
// Sadece gösterir; neyin ne zaman gösterileceğine TurnController karar verir.
import { h, show, setSafeImage } from "../ui/dom.js";
import { isSafeImageDataUrl } from "../core/validators.js";

const MEDALS = ["🥇", "🥈", "🥉"];

function formatTime(sec) {
  const s = Math.max(0, sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export class TurnView {
  #root;
  #els;
  #images = new Map(); // characterId → data URL (yüklenenler)

  /**
   * @param {HTMLElement} root
   * @param {{onBegin, onGuessed, onPass, onLate, onMissed, onNext, onSkip, onEnd, onLeave, onPlayAgain}} handlers
   */
  constructor(root, handlers) {
    this.#root = root;
    const q = (sel) => root.querySelector(sel);
    this.#els = {
      panels: [...root.querySelectorAll("[data-panel]")],
      turnLabel: q("[data-turn-label]"),
      myScore: q("[data-my-score]"),
      introEmoji: q("[data-intro-emoji]"),
      introTitle: q("[data-intro-title]"),
      introSub: q("[data-intro-sub]"),
      begin: q("[data-begin]"),
      countdown: q("[data-countdown]"),
      countdownSub: q("[data-countdown-sub]"),
      guessTimer: q("[data-guess-timer]"),
      guessStats: q("[data-guess-stats]"),
      guessLast: q("[data-guess-last]"),
      pass: q("[data-pass]"),
      watchStats: q("[data-watch-stats]"),
      watchLast: q("[data-watch-last]"),
      watchTimer: q("[data-watch-timer]"),
      watchGuesser: q("[data-watch-guesser]"),
      watchCharacter: q("[data-watch-character]"),
      bildi: q("[data-bildi]"),
      watchHint: q("[data-watch-hint]"),
      promptReveal: q("[data-prompt-reveal]"),
      promptQuestion: q("[data-prompt-question]"),
      promptSummary: q("[data-prompt-summary]"),
      promptActions: q("[data-prompt-actions]"),
      promptWait: q("[data-prompt-wait]"),
      late: q("[data-late]"),
      missed: q("[data-missed]"),
      resultEmoji: q("[data-result-emoji]"),
      resultTitle: q("[data-result-title]"),
      resultPoints: q("[data-result-points]"),
      resultList: q("[data-result-list]"),
      resultBy: q("[data-result-by]"),
      scores: q("[data-scores]"),
      next: q("[data-next]"),
      nextWait: q("[data-next-wait]"),
      podium: q("[data-podium]"),
      finalScores: q("[data-final-scores]"),
      playAgain: q("[data-play-again]"),
      playAgainWait: q("[data-play-again-wait]"),
      hostTools: q("[data-host-tools]"),
      skip: q("[data-skip]"),
      end: q("[data-end]"),
      leave: q("[data-game-leave]"),
    };

    const on = (el, fn) => el.addEventListener("click", () => fn());
    on(this.#els.begin, handlers.onBegin);
    on(this.#els.bildi, handlers.onGuessed);
    on(this.#els.pass, handlers.onPass);
    on(this.#els.late, handlers.onLate);
    on(this.#els.missed, handlers.onMissed);
    on(this.#els.next, handlers.onNext);
    on(this.#els.skip, handlers.onSkip);
    on(this.#els.end, handlers.onEnd);
    on(this.#els.leave, handlers.onLeave);
    on(this.#els.playAgain, handlers.onPlayAgain);
  }

  // ---- Ortak ----

  setHeader({ turnLabel, myScore }) {
    this.#els.turnLabel.textContent = turnLabel;
    this.#els.myScore.textContent = `Puanın: ${myScore}`;
  }

  setHostTools({ visible, canSkip, canEnd }) {
    show(this.#els.hostTools, visible);
    show(this.#els.skip, canSkip);
    show(this.#els.end, canEnd);
  }

  /** Aksiyon tuşlarını kilitler (çift basmayı önler). */
  setBusy(busy) {
    for (const b of [this.#els.begin, this.#els.bildi, this.#els.pass, this.#els.late, this.#els.missed, this.#els.next, this.#els.playAgain]) {
      b.disabled = busy || b.dataset.locked === "true";
    }
  }

  /** Resim yüklenince ekrandaki ilgili tüm <img>'lere uygular. */
  setCharacterImage(characterId, dataUrl) {
    if (!isSafeImageDataUrl(dataUrl)) return;
    this.#images.set(characterId, dataUrl);
    for (const img of this.#root.querySelectorAll("img[data-char-id]")) {
      if (img.dataset.charId === characterId) setSafeImage(img, dataUrl, isSafeImageDataUrl);
    }
  }

  #panel(name) {
    for (const p of this.#els.panels) show(p, p.dataset.panel === name);
    // Önceki turlardan kalan karakter kartlarını temizle: tahmin edenin sayfasında
    // gizli bile olsa başka bir karakter durmasın.
    if (name !== "watching") this.#els.watchCharacter.replaceChildren();
    if (name !== "prompt") this.#els.promptReveal.replaceChildren();
    if (name !== "result") this.#els.resultList.replaceChildren();
  }

  #characterCard(character) {
    const img = h("img", { alt: character?.name ?? "", dataset: { charId: character?.id ?? "" } });
    const cached = this.#images.get(character?.id);
    if (cached) setSafeImage(img, cached, isSafeImageDataUrl);
    return h(
      "figure",
      { class: "character" },
      h("div", { class: "character__img" }, img),
      h(
        "figcaption",
        {},
        h("strong", { class: "character__name", text: character?.name ?? "?" }),
        h("span", { class: "character__anime", text: character?.anime ?? "" })
      )
    );
  }

  #scoreList(target, rows) {
    target.replaceChildren(
      ...rows.map((r) =>
        h(
          "li",
          { class: `score${r.isMe ? " score--me" : ""}` },
          h("span", { class: "score__rank", text: MEDALS[r.place - 1] ?? `${r.place}.` }),
          h("span", { class: "score__name", text: r.name }),
          h("strong", { class: "score__points", text: String(r.score) })
        )
      )
    );
  }

  // ---- Paneller ----

  showIntro({ isMe, guesserName, subtitle }) {
    this.#panel("intro");
    this.#els.introEmoji.textContent = isMe ? "🫵" : "⏳";
    this.#els.introTitle.textContent = isMe ? "Sıra sende!" : `Sıra: ${guesserName}`;
    this.#els.introSub.textContent = subtitle;
    show(this.#els.begin, isMe);
  }

  showCountdown({ isGuesser }) {
    this.#panel("countdown");
    this.#els.countdownSub.textContent = isGuesser
      ? "Ekrana bakma, arkadaşların sana ipucu verecek!"
      : "Karakter geliyor. Ekranını tahmin edene gösterme! 🙈";
  }

  setCountdown(n) {
    this.#els.countdown.textContent = String(n);
  }

  /** Tahmin edenin ekranı: karakter YOK; sayaç, bildiği sayı ve Pas tuşu. */
  showGuessing({ guessed, turnPoints, nextPoints, passesText, last, canPass, passLabel }) {
    this.#panel("guessing");
    this.#renderStats(this.#els.guessStats, { guessed, turnPoints, nextPoints, passesText });
    this.#flash(this.#els.guessLast, last);
    this.#els.pass.textContent = passLabel;
    this.#els.pass.dataset.locked = String(!canPass); // hak bitince setBusy de açmasın
    this.#els.pass.disabled = !canPass;
  }

  /** Diğerlerinin ekranı: karakter + (hakemse) Bildi tuşu. */
  showWatching({ character, guesserName, canJudge, hint, guessed, turnPoints, nextPoints, passesText, last }) {
    this.#panel("watching");
    this.#els.watchGuesser.textContent = `Tahmin eden: ${guesserName}`;
    this.#els.watchCharacter.replaceChildren(this.#characterCard(character));
    this.#renderStats(this.#els.watchStats, { guessed, turnPoints, nextPoints, passesText });
    this.#flash(this.#els.watchLast, last);
    this.#els.bildi.textContent = `Bildi! ✓  +${nextPoints}`;
    show(this.#els.bildi, canJudge);
    this.#els.watchHint.textContent = hint;
  }

  #renderStats(target, { guessed, turnPoints, nextPoints, passesText }) {
    target.replaceChildren(
      h("span", { class: "stat", text: `✓ ${guessed}` }),
      h("span", { class: "stat", text: `${turnPoints} puan` }),
      h("span", { class: "stat stat--next", text: `Sıradaki +${nextPoints}` }),
      h("span", { class: "stat", text: passesText })
    );
  }

  /** Son bilinen / pas geçilen karakteri kısa bir animasyonla gösterir. */
  #flash(target, last) {
    show(target, Boolean(last));
    if (!last) return;
    target.textContent = last.text;
    target.className = `last last--${last.kind}`;
    void target.offsetWidth; // animasyonu yeniden başlat
    target.classList.add("last--animate");
  }

  setTimer(seconds) {
    const text = formatTime(seconds);
    this.#els.guessTimer.textContent = text;
    this.#els.watchTimer.textContent = text;
    const urgent = seconds <= 10;
    this.#els.guessTimer.classList.toggle("timer--urgent", urgent);
    this.#els.watchTimer.classList.toggle("timer--urgent", urgent);
  }

  showPrompt({ character, canJudge, guesserName, lateLabel, summary }) {
    this.#panel("prompt");
    this.#els.promptReveal.replaceChildren(this.#characterCard(character));
    this.#els.promptSummary.textContent = summary;
    this.#els.late.textContent = lateLabel;
    this.#els.promptQuestion.textContent = canJudge ? `${guesserName} son anda bildi mi?` : "";
    show(this.#els.promptQuestion, canJudge);
    show(this.#els.promptActions, canJudge);
    show(this.#els.promptWait, !canJudge);
  }

  showResult({ emoji, title, pointsText, entries, byText, scores, isHost, nextLabel }) {
    this.#panel("result");
    this.#els.resultEmoji.textContent = emoji;
    this.#els.resultTitle.textContent = title;
    this.#els.resultPoints.textContent = pointsText;
    show(this.#els.resultPoints, Boolean(pointsText));
    this.#els.resultList.replaceChildren(...entries.map((e) => this.#resultEntry(e)));
    show(this.#els.resultList, entries.length > 0);
    this.#els.resultBy.textContent = byText;
    this.#scoreList(this.#els.scores, scores);
    show(this.#els.next, isHost);
    show(this.#els.nextWait, !isHost);
    this.#els.next.textContent = nextLabel;
  }

  #resultEntry(e) {
    const icon = { g: "✓", l: "✓", p: "⏭️", m: "✗" }[e.mark] ?? "•";
    const note = e.mark === "l" ? " (son anda)" : e.mark === "p" ? " (pas)" : "";
    return h(
      "li",
      { class: `entry entry--${e.mark}` },
      h("span", { class: "entry__icon", text: icon }),
      h("span", { class: "entry__name" },
        h("strong", { text: e.name }),
        h("span", { class: "muted small", text: ` ${e.anime}${note}` })
      ),
      h("strong", { class: "entry__points", text: e.points ? `+${e.points}` : "" })
    );
  }

  /** İlk üç basamakta (2-1-3 dizilişi), kalanlar altta liste. */
  showPodium({ rows, isHost }) {
    this.#panel("podium");
    const top = rows.slice(0, 3);
    const layout = [top[1], top[0], top[2]].filter(Boolean); // ortada birinci
    this.#els.podium.replaceChildren(
      ...layout.map((r) =>
        h(
          "div",
          { class: `step step--${Math.min(r.place, 3)}${r.isMe ? " step--me" : ""}` },
          h("span", { class: "step__medal", text: MEDALS[r.place - 1] ?? `${r.place}.` }),
          h("span", { class: "step__name", text: r.name }),
          h("span", { class: "step__score", text: `${r.score} puan` }),
          h("div", { class: "step__block", text: String(r.place) })
        )
      )
    );
    this.#scoreList(this.#els.finalScores, rows.slice(3));
    show(this.#els.finalScores, rows.length > 3);
    show(this.#els.playAgain, isHost);
    show(this.#els.playAgainWait, !isHost);
  }
}
