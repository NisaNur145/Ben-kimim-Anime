// Lobideki oyun ayarları. Host için düzenlenebilir form, diğerleri için salt okunur özet.
import { h, show } from "../ui/dom.js";
import { SETTINGS_OPTIONS, JUDGE_MODES, UNLIMITED_PASSES } from "../core/constants.js";

const JUDGE_LABELS = Object.freeze({
  [JUDGE_MODES.HOST]: "Sadece hakem (host)",
  [JUDGE_MODES.EVERYONE]: "Herkes",
});

function formatPasses(n) {
  return n >= UNLIMITED_PASSES ? "Sınırsız" : `${n} pas`;
}

function formatDuration(sec) {
  return sec % 60 === 0 ? `${sec / 60} dk` : `${Math.floor(sec / 60)} dk ${sec % 60} sn`;
}

export class SettingsView {
  #els;
  #onChange;
  #animeKey = "";        // anime listesi değişmedikçe checkbox'lar yeniden çizilmesin
  #animeCounts = new Map();

  /** @param {HTMLElement} root  @param {{onChange:(settings)=>void}} handlers */
  constructor(root, { onChange }) {
    this.#onChange = onChange;
    this.#els = {
      form: root.querySelector("[data-settings-form]"),
      summary: root.querySelector("[data-settings-summary]"),
      duration: root.querySelector("[data-duration]"),
      rounds: root.querySelector("[data-rounds]"),
      judge: root.querySelector("[data-judge]"),
      passLimit: root.querySelector("[data-pass-limit]"),
      animes: root.querySelector("[data-animes]"),
      poolInfo: root.querySelector("[data-pool-info]"),
    };

    this.#els.duration.replaceChildren(
      ...SETTINGS_OPTIONS.DURATIONS.map((d) => h("option", { value: d, text: formatDuration(d) }))
    );
    this.#els.rounds.replaceChildren(
      ...SETTINGS_OPTIONS.ROUNDS.map((r) => h("option", { value: r, text: `${r} kez` }))
    );
    this.#els.passLimit.replaceChildren(
      ...SETTINGS_OPTIONS.PASS_LIMITS.map((n) => h("option", { value: n, text: formatPasses(n) }))
    );
    this.#els.judge.replaceChildren(
      ...Object.values(JUDGE_MODES).map((m) => h("option", { value: m, text: JUDGE_LABELS[m] }))
    );

    this.#els.form.addEventListener("change", (e) => this.#onChange(this.#read(e.target)));
  }

  /** Host'un anime filtresi için havuzdaki animeler ve karakter sayıları. */
  setAnimes(characters) {
    this.#animeCounts = new Map();
    for (const c of characters) this.#animeCounts.set(c.anime, (this.#animeCounts.get(c.anime) ?? 0) + 1);
    this.#animeKey = "";
  }

  /** Seçili filtreye göre oyunda kullanılabilecek karakter sayısı. */
  poolSize(animeFilter) {
    let total = 0;
    for (const [anime, count] of this.#animeCounts) {
      if (animeFilter.length === 0 || animeFilter.includes(anime)) total += count;
    }
    return total;
  }

  render(settings, { editable }) {
    show(this.#els.form, editable);
    show(this.#els.summary, !editable);

    if (editable) {
      this.#els.duration.value = String(settings.duration);
      this.#els.rounds.value = String(settings.roundsPerPlayer);
      this.#els.judge.value = settings.judgeMode;
      this.#els.passLimit.value = String(settings.passLimit);
      this.#renderAnimes(settings.animeFilter);
      const size = this.poolSize(settings.animeFilter);
      this.#els.poolInfo.textContent = `Oyunda kullanılacak havuz: ${size} karakter`;
    } else {
      const filter = settings.animeFilter.length ? settings.animeFilter.join(", ") : "Tüm animeler";
      this.#els.summary.replaceChildren(
        this.#row("Süre", formatDuration(settings.duration)),
        this.#row("Herkes kaç kez oynayacak", `${settings.roundsPerPlayer} kez`),
        this.#row("Bildi tuşu", JUDGE_LABELS[settings.judgeMode] ?? "-"),
        this.#row("Pas hakkı (tur başına)", formatPasses(settings.passLimit)),
        this.#row("Animeler", filter)
      );
    }
  }

  #row(label, value) {
    return h("div", { class: "kv" }, h("span", { class: "muted", text: label }), h("strong", { text: value }));
  }

  #renderAnimes(selected) {
    const animes = [...this.#animeCounts.keys()].sort((a, b) => a.localeCompare(b, "tr"));
    const key = animes.join("\u0001");
    if (key !== this.#animeKey) {
      this.#animeKey = key;
      this.#els.animes.replaceChildren(
        ...(animes.length
          ? [
              h("label", { class: "chip chip--all" },
                h("input", { type: "checkbox", dataset: { all: "" } }),
                h("span", { text: `Tüm animeler (${this.poolSize([])})` })
              ),
              ...animes.map((a) =>
                h("label", { class: "chip" },
                  h("input", { type: "checkbox", value: a }),
                  h("span", { text: `${a} (${this.#animeCounts.get(a)})` })
                )
              ),
            ]
          : [h("p", { class: "muted small", text: "Havuzda henüz karakter yok." })])
      );
    }
    for (const box of this.#animeBoxes()) box.checked = selected.includes(box.value);
    const all = this.#allBox();
    if (all) all.checked = selected.length === 0;
  }

  #allBox() {
    return this.#els.animes.querySelector("input[data-all]");
  }

  #animeBoxes() {
    return [...this.#els.animes.querySelectorAll("input[type=checkbox]:not([data-all])")];
  }

  /** @param {EventTarget} changed değişen form öğesi ("Tüm animeler"e tıklandıysa seçimler temizlenir) */
  #read(changed) {
    const all = this.#allBox();
    if (all && changed === all) {
      for (const box of this.#animeBoxes()) box.checked = false;
      all.checked = true; // "hiçbiri" diye bir durum yok: tümü seçili kalır
    }
    const animeFilter = this.#animeBoxes().filter((b) => b.checked).map((b) => b.value);
    if (all) all.checked = animeFilter.length === 0;
    return {
      duration: Number(this.#els.duration.value),
      roundsPerPlayer: Number(this.#els.rounds.value),
      judgeMode: this.#els.judge.value,
      passLimit: Number(this.#els.passLimit.value),
      animeFilter,
    };
  }
}
