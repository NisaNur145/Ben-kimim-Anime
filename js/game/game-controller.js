// Oyun sayfasının akışını yönetir: ana sayfa ↔ lobi ↔ oyun.
// Oyun içindeki turları TurnController yönetir; bu sınıf sadece hangi bölümde olunduğuna karar verir.
// Tüm bağımlılıklar dışarıdan verilir; bu sınıf Firebase'i doğrudan tanımaz.
import { ROOM, DEFAULT_SETTINGS, PHASES } from "../core/constants.js";

const MIN_POOL = 2; // pas geçince gelecek en az bir karakter daha olsun
import { toUserMessage } from "../core/errors.js";
import { isValidRoomCode, validatePlayerName, validateSettings } from "../core/validators.js";

export class GameController {
  #auth;
  #rooms;
  #characters;
  #presence;
  #session;
  #screens;
  #toast;
  #confirm;
  #turnController;
  #views = null;

  #uid = null;
  #room = null;
  #roomCode = null;
  #stopWatching = null;
  #animesLoaded = false;

  constructor({ authService, roomRepository, characterRepository, presence, session, screens, toast, confirmDialog, turnController }) {
    this.#auth = authService;
    this.#rooms = roomRepository;
    this.#characters = characterRepository;
    this.#presence = presence;
    this.#session = session;
    this.#screens = screens;
    this.#toast = toast;
    this.#confirm = confirmDialog;
    this.#turnController = turnController;
  }

  /** @param {{home, lobby, settings}} views */
  attachViews(views) {
    this.#views = views;
  }

  async start({ codeFromUrl }) {
    this.#screens.show("loading");
    try {
      const user = await this.#auth.ensurePlayer();
      this.#uid = user.uid;
    } catch (err) {
      this.#screens.show("home");
      this.#toast.error(toUserMessage(err));
      return;
    }

    this.#views.home.setName(this.#session.getName());
    if (isValidRoomCode(codeFromUrl)) this.#views.home.setCode(codeFromUrl);

    // Sayfa yenilendiyse ve hâlâ odadaysa doğrudan odaya (lobi ya da oyun) dön
    const saved = this.#session.getRoomCode();
    if (saved) {
      try {
        const room = await this.#rooms.get(saved);
        if (room?.players.some((p) => p.id === this.#uid)) {
          this.#enterRoom(saved);
          return;
        }
      } catch (err) {
        console.warn(err);
      }
      this.#session.clearRoom();
    }
    this.#screens.show("home");
  }

  // ---- Handler'lar (view'lara verilir) ----

  createRoom = async (rawName) => {
    const name = this.#checkName(rawName);
    if (!name) return;
    try {
      const code = await this.#rooms.create(this.#uid, name, { ...DEFAULT_SETTINGS, animeFilter: [] });
      this.#session.saveRoom(code, name);
      this.#enterRoom(code);
    } catch (err) {
      this.#toast.error(toUserMessage(err));
    }
  };

  joinRoom = async (rawCode, rawName) => {
    const code = String(rawCode ?? "").trim();
    if (!isValidRoomCode(code)) {
      this.#toast.error("Oda kodu 4 haneli olmalı.");
      return;
    }
    const name = this.#checkName(rawName);
    if (!name) return;
    try {
      await this.#rooms.join(code, this.#uid, name);
      this.#session.saveRoom(code, name);
      this.#enterRoom(code);
    } catch (err) {
      this.#toast.error(toUserMessage(err));
    }
  };

  leave = async () => {
    const code = this.#roomCode;
    if (!code) return;
    const isHost = this.#isHost();
    const ok = await this.#confirm.ask(
      isHost ? "Odayı kapatırsan herkes odadan çıkar. Emin misin?" : "Odadan ayrılmak istiyor musun?",
      isHost ? "Odayı Kapat" : "Ayrıl"
    );
    if (!ok) return;

    await this.#exitRoom(); // önce dinlemeyi bırak ki "çıkarıldın" mesajı çıkmasın
    try {
      if (isHost) await this.#rooms.close(code);
      else await this.#rooms.leave(code, this.#uid);
    } catch (err) {
      this.#toast.error(toUserMessage(err));
    }
  };

  kick = async (player) => {
    if (!this.#isHost()) return;
    const ok = await this.#confirm.ask(`${player.name} odadan çıkarılsın mı?`, "Çıkar");
    if (!ok) return;
    try {
      await this.#rooms.kick(this.#roomCode, player.id);
    } catch (err) {
      this.#toast.error(toUserMessage(err));
    }
  };

  changeSettings = async (raw) => {
    if (!this.#isHost()) return;
    const result = validateSettings(raw);
    if (!result.ok) {
      this.#toast.error(result.errors.join(" "));
      return;
    }
    try {
      await this.#rooms.updateSettings(this.#roomCode, result.value);
    } catch (err) {
      this.#toast.error(toUserMessage(err, "Ayarlar kaydedilemedi."));
    }
  };

  copyLink = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      this.#toast.success("Davet linki kopyalandı!");
    } catch {
      this.#toast.show(`Link: ${url}`, "info", 6000);
    }
  };

  startGame = async () => {
    const room = this.#room;
    if (!room || !this.#isHost() || room.state.phase !== PHASES.LOBBY) return;
    const { canStart, startHint } = this.#startState(room);
    if (!canStart) {
      this.#toast.error(startHint);
      return;
    }
    await this.#turnController.startGame(room);
  };

  // ---- İç akış ----

  #checkName(rawName) {
    const result = validatePlayerName(rawName);
    if (!result.ok) {
      this.#toast.error(result.errors.join(" "));
      return null;
    }
    return result.value;
  }

  #isHost() {
    return Boolean(this.#room && this.#room.hostId === this.#uid);
  }

  #enterRoom(code) {
    this.#roomCode = code;
    this.#animesLoaded = false;
    this.#turnController.enter(this.#uid, code);
    this.#presence.track(code, this.#uid);
    this.#stopWatching = this.#rooms.watch(
      code,
      (room) => this.#onRoom(room),
      (err) => {
        this.#toast.error(toUserMessage(err, "Odaya bağlanılamadı."));
        this.#exitRoom();
      }
    );
  }

  async #exitRoom(message) {
    this.#stopWatching?.();
    this.#stopWatching = null;
    this.#turnController.stop();
    await this.#presence.stop();
    this.#room = null;
    this.#roomCode = null;
    this.#session.clearRoom();
    this.#screens.show("home");
    if (message) this.#toast.show(message);
  }

  async #onRoom(room) {
    if (!room) {
      await this.#exitRoom("Oda kapandı.");
      return;
    }
    if (!room.players.some((p) => p.id === this.#uid)) {
      await this.#exitRoom("Odadan çıkarıldın.");
      return;
    }

    this.#room = room;

    if (room.state.phase !== PHASES.LOBBY) {
      if (this.#screens.current !== "game") this.#screens.show("game");
      await this.#turnController.onRoom(room);
      return;
    }

    this.#turnController.stop();
    const isHost = this.#isHost();
    if (isHost && !this.#animesLoaded) await this.#loadAnimes();
    if (this.#room !== room) return; // bu arada yeni veri geldiyse eskisini çizme

    this.#views.settings.render(room.settings, { editable: isHost });
    this.#views.lobby.render(room, { myId: this.#uid, isHost, ...this.#startState(room) });
    if (this.#screens.current !== "lobby") this.#screens.show("lobby");
  }

  async #loadAnimes() {
    this.#animesLoaded = true;
    try {
      this.#views.settings.setAnimes(await this.#characters.getSummaries());
    } catch (err) {
      this.#animesLoaded = false;
      this.#toast.error(toUserMessage(err, "Karakter havuzu yüklenemedi."));
    }
  }

  #startState(room) {
    const connected = room.players.filter((p) => p.connected).length;
    const turns = room.players.length * room.settings.roundsPerPlayer;
    const pool = this.#views.settings.poolSize(room.settings.animeFilter);

    if (connected < ROOM.MIN_PLAYERS) {
      return { canStart: false, startHint: `Başlamak için en az ${ROOM.MIN_PLAYERS} oyuncu gerekli.` };
    }
    if (pool < MIN_POOL) {
      return { canStart: false, startHint: `Seçili animelerde en az ${MIN_POOL} karakter olmalı (şu an ${pool}).` };
    }
    // Bir turda ortalama ~5 karakter çıktığını varsayarak uyarı (havuz biterse karakterler tekrar gelir)
    const repeatNote = pool < turns * 5 ? " Havuz küçük, bazı karakterler tekrar gelebilir." : "";
    return { canStart: true, startHint: `${turns} tur oynanacak, havuzda ${pool} karakter var.${repeatNote}` };
  }
}
