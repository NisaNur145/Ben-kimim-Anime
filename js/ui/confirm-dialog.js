// <dialog> tabanlı onay kutusu. window.confirm yerine; sayfayı kilitlemez, temaya uyar.
export class ConfirmDialog {
  #dialog;
  #message;
  #yes;

  /** @param {HTMLDialogElement} dialog içinde [data-message], value="yes"/"no" butonları olan form */
  constructor(dialog) {
    this.#dialog = dialog;
    this.#message = dialog.querySelector("[data-message]");
    this.#yes = dialog.querySelector("button[value=yes]");
  }

  /** @returns {Promise<boolean>} */
  ask(message, confirmLabel = "Sil") {
    this.#message.textContent = message;
    this.#yes.textContent = confirmLabel;
    this.#dialog.returnValue = "";
    this.#dialog.showModal();
    return new Promise((resolve) => {
      this.#dialog.addEventListener(
        "close",
        () => resolve(this.#dialog.returnValue === "yes"),
        { once: true }
      );
    });
  }
}
