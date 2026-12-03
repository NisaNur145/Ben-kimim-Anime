// Karakter ekleme / düzenleme formu.
// Resmi işlemek için dışarıdan verilen imageProcessor'ı kullanır (soyutlamaya bağımlı).
import { h, setSafeImage, show } from "../ui/dom.js";
import { isSafeImageDataUrl } from "../core/validators.js";
import { toUserMessage } from "../core/errors.js";

export class CharacterFormView {
  #els;
  #images;
  #toast;
  #onSubmit;
  #editing = null;      // düzenlenen karakter ya da null
  #pendingImage = null; // yeni seçilen resmin data URL'si

  /**
   * @param {HTMLFormElement} form
   * @param {{imageProcessor:{toDataUrl:(f:File)=>Promise<string>}, toast, onSubmit:(input, editing)=>Promise<boolean>}} deps
   */
  constructor(form, { imageProcessor, toast, onSubmit }) {
    this.#images = imageProcessor;
    this.#toast = toast;
    this.#onSubmit = onSubmit;
    this.#els = {
      form,
      title: form.querySelector("[data-title]"),
      name: form.elements.namedItem("name"),
      anime: form.elements.namedItem("anime"),
      difficulty: form.elements.namedItem("difficulty"),
      file: form.elements.namedItem("image"),
      preview: form.querySelector("[data-preview]"),
      previewInfo: form.querySelector("[data-preview-info]"),
      animeList: form.querySelector("datalist"),
      submit: form.querySelector("button[type=submit]"),
      cancel: form.querySelector("[data-cancel]"),
    };

    this.#els.file.addEventListener("change", () => this.#handleFile());
    this.#els.cancel.addEventListener("click", () => this.reset());
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      this.#submit();
    });
    this.reset();
  }

  /** Anime adı için öneri listesi (yazım birliği sağlar: "Naruto" / "naruto" karışmasın). */
  setAnimeSuggestions(animes) {
    this.#els.animeList.replaceChildren(...animes.map((a) => h("option", { value: a })));
  }

  startEdit(character) {
    this.#editing = character;
    this.#pendingImage = null;
    this.#els.name.value = character.name;
    this.#els.anime.value = character.anime;
    this.#els.difficulty.value = character.difficulty ?? ""; // etiketsizse "Zorluk seç" görünür
    this.#els.file.value = "";
    this.#els.title.textContent = "Karakteri Düzenle";
    this.#els.submit.textContent = "Değişiklikleri Kaydet";
    show(this.#els.cancel, true);
    this.#setPreview(character.image, "Mevcut resim (değiştirmek için yeni dosya seç)");
    this.#els.form.scrollIntoView({ behavior: "smooth", block: "start" });
    this.#els.name.focus();
  }

  /** Düzenlenen karakter başka biri tarafından silindiyse formu kapat. */
  syncWith(characters) {
    if (this.#editing && !characters.some((c) => c.id === this.#editing.id)) {
      this.#toast.show("Düzenlediğin karakter silindi.");
      this.reset();
    }
  }

  reset() {
    this.#editing = null;
    this.#pendingImage = null;
    this.#els.form.reset();
    this.#els.difficulty.value = "";
    this.#els.title.textContent = "Yeni Karakter Ekle";
    this.#els.submit.textContent = "Havuza Ekle";
    show(this.#els.cancel, false);
    this.#setPreview(null, "");
  }

  async #handleFile() {
    const file = this.#els.file.files?.[0];
    if (!file) return;
    this.#setPreview(null, "Resim hazırlanıyor...");
    try {
      const url = await this.#images.toDataUrl(file);
      this.#pendingImage = url;
      const kb = Math.round((url.length * 3) / 4 / 1024);
      this.#setPreview(url, `Hazır • yaklaşık ${kb} KB`);
    } catch (err) {
      this.#pendingImage = null;
      this.#els.file.value = "";
      this.#setPreview(this.#editing?.image ?? null, "");
      this.#toast.error(toUserMessage(err));
    }
  }

  #setPreview(dataUrl, info) {
    const img = this.#els.preview;
    setSafeImage(img, dataUrl, isSafeImageDataUrl);
    show(img, Boolean(dataUrl) && isSafeImageDataUrl(dataUrl));
    this.#els.previewInfo.textContent = info;
  }

  async #submit() {
    const input = {
      name: this.#els.name.value,
      anime: this.#els.anime.value,
      difficulty: this.#els.difficulty.value,
      image: this.#pendingImage,
    };
    this.#els.submit.disabled = true;
    try {
      const saved = await this.#onSubmit(input, this.#editing);
      if (saved) this.reset();
    } finally {
      this.#els.submit.disabled = false;
    }
  }
}
