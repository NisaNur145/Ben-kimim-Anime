// Admin panelinin akışını yönetir: oturum durumu → hangi ekran, form → kayıt, silme onayı.
// Tüm bağımlılıklar dışarıdan verilir; bu sınıf Firebase'i doğrudan tanımaz.
import { validateCharacterInput } from "../core/validators.js";
import { toUserMessage } from "../core/errors.js";
import { uniqueAnimes } from "./character-grid-view.js";

export class AdminController {
  #auth;
  #repo;
  #screens;
  #toast;
  #confirm;
  #form = null;
  #grid = null;
  #user = null;
  #stopWatching = () => {};

  /**
   * @param {{authService, characterRepository, screens, toast, confirmDialog}} deps
   * screens: { showLogin(), showNotAdmin(email), showPanel(email) }
   */
  constructor({ authService, characterRepository, screens, toast, confirmDialog }) {
    this.#auth = authService;
    this.#repo = characterRepository;
    this.#screens = screens;
    this.#toast = toast;
    this.#confirm = confirmDialog;
  }

  /** Form ve liste görünümleri, controller'ın handler'larıyla birlikte dışarıda kurulur. */
  attachViews({ form, grid }) {
    this.#form = form;
    this.#grid = grid;
  }

  start() {
    this.#auth.onChange((user) => this.#handleUser(user));
  }

  // ---- Handler'lar (view'lara verilir) ----

  login = async (email, password) => {
    try {
      await this.#auth.signInAdmin(email, password);
    } catch (err) {
      this.#toast.error(toUserMessage(err));
    }
  };

  logout = async () => {
    await this.#auth.signOut();
  };

  /** @returns {Promise<boolean>} kaydedildiyse true */
  save = async (input, editing) => {
    const result = validateCharacterInput(input, { requireImage: !editing });
    if (!result.ok) {
      this.#toast.error(result.errors.join(" "));
      return false;
    }
    try {
      if (editing) {
        await this.#repo.update(editing, result.value);
        this.#toast.success(`"${result.value.name}" güncellendi.`);
      } else {
        await this.#repo.add(result.value, this.#user.uid);
        this.#toast.success(`"${result.value.name}" havuza eklendi.`);
      }
      return true;
    } catch (err) {
      this.#toast.error(toUserMessage(err));
      return false;
    }
  };

  edit = (character) => {
    this.#form.startEdit(character);
  };

  remove = async (character) => {
    const ok = await this.#confirm.ask(`"${character.name}" (${character.anime}) silinsin mi? Bu işlem geri alınamaz.`);
    if (!ok) return;
    try {
      await this.#repo.remove(character);
      this.#toast.success("Karakter silindi.");
    } catch (err) {
      this.#toast.error(toUserMessage(err));
    }
  };

  // ---- İç akış ----

  async #handleUser(user) {
    this.#stopWatching();
    this.#stopWatching = () => {};
    this.#user = null;

    // Oyun tarafındaki anonim oturumlar admin sayılmaz
    if (!user || user.isAnonymous) {
      this.#screens.showLogin();
      return;
    }

    let isAdmin = false;
    try {
      isAdmin = await this.#auth.isAdmin(user.uid);
    } catch (err) {
      console.error(err);
    }
    if (!isAdmin) {
      this.#screens.showNotAdmin(user.email ?? "");
      return;
    }

    this.#user = user;
    this.#screens.showPanel(user.email ?? "");
    this.#form.reset();
    this.#stopWatching = this.#repo.watchAll(
      (characters) => {
        this.#grid.setCharacters(characters);
        this.#form.setAnimeSuggestions(uniqueAnimes(characters));
        this.#form.syncWith(characters);
      },
      (err) => this.#toast.error(toUserMessage(err, "Havuz yüklenemedi."))
    );
  }
}
