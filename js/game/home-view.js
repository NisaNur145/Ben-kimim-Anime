// Ana sayfa: isim + "Oda Oluştur" veya oda kodu + "Katıl".
import { ROOM } from "../core/constants.js";

export class HomeView {
  #els;

  /**
   * @param {HTMLElement} root
   * @param {{onCreate:(name:string)=>Promise<void>, onJoin:(code:string, name:string)=>Promise<void>}} handlers
   */
  constructor(root, { onCreate, onJoin }) {
    this.#els = {
      name: root.querySelector("[data-name]"),
      code: root.querySelector("[data-code]"),
      create: root.querySelector("[data-create]"),
      joinForm: root.querySelector("[data-join-form]"),
      join: root.querySelector("[data-join]"),
    };
    this.#els.name.maxLength = ROOM.PLAYER_NAME_MAX;

    // Oda koduna sadece rakam girilsin
    this.#els.code.addEventListener("input", () => {
      this.#els.code.value = this.#els.code.value.replace(/\D/g, "").slice(0, 4);
    });

    this.#els.create.addEventListener("click", () =>
      this.#busy(this.#els.create, "Oluşturuluyor...", () => onCreate(this.#els.name.value))
    );

    this.#els.joinForm.addEventListener("submit", (e) => {
      e.preventDefault();
      this.#busy(this.#els.join, "Katılınıyor...", () => onJoin(this.#els.code.value, this.#els.name.value));
    });
  }

  setName(name) {
    if (name && !this.#els.name.value) this.#els.name.value = name;
  }

  setCode(code) {
    if (code) this.#els.code.value = code;
  }

  async #busy(button, label, action) {
    const original = button.textContent;
    this.#els.create.disabled = true;
    this.#els.join.disabled = true;
    button.textContent = label;
    try {
      await action();
    } finally {
      this.#els.create.disabled = false;
      this.#els.join.disabled = false;
      button.textContent = original;
    }
  }
}
