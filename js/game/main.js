// Oyun sayfasının "composition root"u: bütün parçalar sadece burada birbirine bağlanır.
import { auth, db } from "../core/firebase.js";
import { TURN } from "../core/constants.js";
import { AuthService } from "../services/auth-service.js";
import { ServerClock } from "../services/server-clock.js";
import { PresenceService } from "../services/presence-service.js";
import { SessionStore } from "../services/session-store.js";
import { RoomRepository } from "../repositories/room-repository.js";
import { TurnRepository } from "../repositories/turn-repository.js";
import { CharacterRepository } from "../repositories/character-repository.js";
import { byId } from "../ui/dom.js";
import { Toast } from "../ui/toast.js";
import { ConfirmDialog } from "../ui/confirm-dialog.js";
import { ScreenSwitcher } from "../ui/screen-switcher.js";
import { HomeView } from "./home-view.js";
import { LobbyView } from "./lobby-view.js";
import { SettingsView } from "./settings-view.js";
import { TurnView } from "./turn-view.js";
import { TurnController } from "./turn-controller.js";
import { GameController } from "./game-controller.js";

const clock = new ServerClock(db);
const toast = new Toast(byId("toasts"));
const confirmDialog = new ConfirmDialog(byId("confirm-dialog"));
const characterRepository = new CharacterRepository(db);

// View controller'dan önce oluşur; tuşlara basıldığında (o ana kadar oluşmuş olan) controller çağrılır.
let turnController = null;
const turnView = new TurnView(byId("screen-game"), {
  onBegin: () => turnController.begin(),
  onGuessed: () => turnController.guessed(),
  onPass: () => turnController.pass(),
  onLate: () => turnController.late(),
  onMissed: () => turnController.missed(),
  onNext: () => turnController.next(),
  onSkip: () => turnController.skip(),
  onEnd: () => turnController.end(),
  onLeave: () => controller.leave(),
  onPlayAgain: () => turnController.playAgain(),
});
turnController = new TurnController({
  turnRepository: new TurnRepository(db),
  characterRepository,
  clock,
  view: turnView,
  toast,
  confirmDialog,
  tickMs: TURN.TICK_MS,
});

const controller = new GameController({
  authService: new AuthService(auth, db),
  roomRepository: new RoomRepository(db, clock),
  characterRepository,
  presence: new PresenceService(db),
  session: new SessionStore(),
  screens: new ScreenSwitcher({
    loading: byId("screen-loading"),
    home: byId("screen-home"),
    lobby: byId("screen-lobby"),
    game: byId("screen-game"),
  }),
  toast,
  confirmDialog,
  turnController,
});

controller.attachViews({
  home: new HomeView(byId("screen-home"), {
    onCreate: controller.createRoom,
    onJoin: controller.joinRoom,
  }),
  lobby: new LobbyView(byId("screen-lobby"), {
    onLeave: controller.leave,
    onKick: controller.kick,
    onStart: controller.startGame,
    onCopyLink: controller.copyLink,
  }),
  settings: new SettingsView(byId("settings"), {
    onChange: controller.changeSettings,
  }),
});

const codeFromUrl = new URLSearchParams(window.location.search).get("oda");
controller.start({ codeFromUrl });
