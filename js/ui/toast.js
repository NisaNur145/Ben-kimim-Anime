// Ekranın altında kısa süreli bildirim.
import { h } from "./dom.js";

export class Toast {
  #root;

  constructor(root) {
    this.#root = root;
  }

  show(message, type = "info", ms = 3000) {
    const el = h("div", { class: `toast toast--${type}`, role: "status", text: message });
    this.#root.append(el);
    requestAnimationFrame(() => el.classList.add("toast--visible"));
    setTimeout(() => {
      el.classList.remove("toast--visible");
      el.addEventListener("transitionend", () => el.remove(), { once: true });
      setTimeout(() => el.remove(), 500); // transition çalışmazsa yine de sil
    }, ms);
  }

  success(msg) { this.show(msg, "success"); }
  error(msg) { this.show(msg, "error", 4500); }
}
