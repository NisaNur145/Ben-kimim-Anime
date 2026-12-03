// Admin panelinin "composition root"u: bütün parçalar sadece burada birbirine bağlanır.
import { auth, db } from "../core/firebase.js";
import { LIMITS } from "../core/constants.js";
import { AuthService } from "../services/auth-service.js";
import { ImageProcessor } from "../services/image-processor.js";
import { CharacterRepository } from "../repositories/character-repository.js";
import { byId, show } from "../ui/dom.js";
import { Toast } from "../ui/toast.js";
import { ConfirmDialog } from "../ui/confirm-dialog.js";
import { LoginView } from "./login-view.js";
import { CharacterFormView } from "./character-form-view.js";
import { CharacterGridView } from "./character-grid-view.js";
import { AdminController } from "./admin-controller.js";

const toast = new Toast(byId("toasts"));

const sections = {
  loading: byId("screen-loading"),
  login: byId("screen-login"),
  notAdmin: byId("screen-not-admin"),
  panel: byId("screen-panel"),
};

function only(name) {
  for (const [key, el] of Object.entries(sections)) show(el, key === name);
}

const screens = {
  showLogin: () => {
    only("login");
    show(byId("logout"), false);
  },
  showNotAdmin: (email) => {
    byId("not-admin-email").textContent = email;
    only("notAdmin");
    show(byId("logout"), true);
  },
  showPanel: (email) => {
    byId("admin-email").textContent = email;
    only("panel");
    show(byId("logout"), true);
  },
};

const controller = new AdminController({
  authService: new AuthService(auth, db),
  characterRepository: new CharacterRepository(db),
  screens,
  toast,
  confirmDialog: new ConfirmDialog(byId("confirm-dialog")),
});

new LoginView(byId("login-form"), { onSubmit: controller.login });

controller.attachViews({
  form: new CharacterFormView(byId("character-form"), {
    imageProcessor: new ImageProcessor(LIMITS),
    toast,
    onSubmit: controller.save,
  }),
  grid: new CharacterGridView(
    {
      grid: byId("character-grid"),
      search: byId("search"),
      filter: byId("anime-filter"),
      difficultyFilter: byId("difficulty-filter"),
      count: byId("character-count"),
    },
    { onEdit: controller.edit, onDelete: controller.remove }
  ),
});

byId("logout").addEventListener("click", controller.logout);
byId("not-admin-logout").addEventListener("click", controller.logout);

only("loading");
controller.start();
