// Aynı anda tek bir ekranın (section) görünmesini sağlar.
import { show } from "./dom.js";

export class ScreenSwitcher {
  #screens;
  #current = null;

  /** @param {Record<string, HTMLElement>} screens */
  constructor(screens) {
    this.#screens = screens;
  }

  show(name) {
    if (!(name in this.#screens)) throw new Error(`Bilinmeyen ekran: ${name}`);
    for (const [key, el] of Object.entries(this.#screens)) show(el, key === name);
    this.#current = name;
    window.scrollTo({ top: 0 });
  }

  get current() {
    return this.#current;
  }
}
