// Admin giriş formu. Sadece formu yönetir; girişin nasıl yapıldığını bilmez.
export class LoginView {
  #form;
  #button;

  /** @param {HTMLFormElement} form  @param {{onSubmit:(email:string, password:string)=>Promise<void>}} handlers */
  constructor(form, { onSubmit }) {
    this.#form = form;
    this.#button = form.querySelector("button[type=submit]");

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const data = new FormData(form);
      this.#setBusy(true);
      try {
        await onSubmit(String(data.get("email") ?? ""), String(data.get("password") ?? ""));
        form.reset();
      } finally {
        this.#setBusy(false);
      }
    });
  }

  #setBusy(busy) {
    this.#button.disabled = busy;
    this.#button.textContent = busy ? "Giriş yapılıyor..." : "Giriş Yap";
  }
}
