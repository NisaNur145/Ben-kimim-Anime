// Havuzdaki karakterlerin arama + filtreli listesi.
import { h, setSafeImage } from "../ui/dom.js";
import { isSafeImageDataUrl } from "../core/validators.js";
import { lowerTr } from "../core/text.js";

export class CharacterGridView {
  #els;
  #handlers;
  #characters = [];

  /**
   * @param {{grid:HTMLElement, search:HTMLInputElement, filter:HTMLSelectElement, count:HTMLElement}} els
   * @param {{onEdit:(c)=>void, onDelete:(c)=>void}} handlers
   */
  constructor(els, handlers) {
    this.#els = els;
    this.#handlers = handlers;
    els.search.addEventListener("input", () => this.#render());
    els.filter.addEventListener("change", () => this.#render());
  }

  setCharacters(characters) {
    this.#characters = characters;
    this.#renderFilterOptions();
    this.#render();
  }

  #renderFilterOptions() {
    const select = this.#els.filter;
    const current = select.value;
    const animes = uniqueAnimes(this.#characters);
    select.replaceChildren(
      h("option", { value: "", text: `Tüm animeler (${animes.length})` }),
      ...animes.map((a) => h("option", { value: a, text: a }))
    );
    select.value = animes.includes(current) ? current : "";
  }

  #filtered() {
    const q = lowerTr(this.#els.search.value);
    const anime = this.#els.filter.value;
    return this.#characters.filter(
      (c) =>
        (!anime || c.anime === anime) &&
        (!q || lowerTr(c.name).includes(q) || lowerTr(c.anime).includes(q))
    );
  }

  #render() {
    const list = this.#filtered();
    this.#els.count.textContent =
      list.length === this.#characters.length
        ? `${this.#characters.length} karakter`
        : `${list.length} / ${this.#characters.length} karakter`;

    if (list.length === 0) {
      this.#els.grid.replaceChildren(
        h("p", { class: "empty", text: this.#characters.length ? "Eşleşen karakter yok." : "Havuz boş. İlk karakteri ekle!" })
      );
      return;
    }
    this.#els.grid.replaceChildren(...list.map((c) => this.#card(c)));
  }

  #card(c) {
    const img = h("img", { alt: c.name, loading: "lazy", decoding: "async" });
    setSafeImage(img, c.image, isSafeImageDataUrl);

    return h(
      "article",
      { class: "char-card" },
      h("div", { class: "char-card__img" }, img),
      h(
        "div",
        { class: "char-card__body" },
        h("h3", { class: "char-card__name", text: c.name }),
        h("p", { class: "char-card__anime", text: c.anime })
      ),
      h(
        "div",
        { class: "char-card__actions" },
        h("button", { type: "button", class: "btn btn--ghost btn--sm", text: "Düzenle", onClick: () => this.#handlers.onEdit(c) }),
        h("button", { type: "button", class: "btn btn--danger btn--sm", text: "Sil", onClick: () => this.#handlers.onDelete(c) })
      )
    );
  }
}

export function uniqueAnimes(characters) {
  return [...new Set(characters.map((c) => c.anime))].sort((a, b) => a.localeCompare(b, "tr"));
}
