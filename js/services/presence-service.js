// Oyuncunun bağlı olup olmadığını odaya yazar.
// Bağlantı koparsa sunucu "connected:false" yazar; geri gelince tekrar true olur.
import { ref, set, onValue, onDisconnect } from "../core/sdk.js";
import { DB_PATHS } from "../core/constants.js";

export class PresenceService {
  #db;
  #stopListening = null;
  #connectedRef = null;

  constructor(db) {
    this.#db = db;
  }

  track(roomCode, uid) {
    this.stop();
    const connectedRef = ref(this.#db, `${DB_PATHS.ROOMS}/${roomCode}/players/${uid}/connected`);
    this.#connectedRef = connectedRef;

    this.#stopListening = onValue(ref(this.#db, ".info/connected"), async (snap) => {
      if (snap.val() !== true) return;
      try {
        await onDisconnect(connectedRef).set(false);
        await set(connectedRef, true);
      } catch (err) {
        // Oyuncu odadan çıkarıldıysa yazma kurallarca reddedilir; bu beklenen bir durum.
        console.warn("presence:", err?.message ?? err);
      }
    });
  }

  /** Odadan bilerek çıkarken çağrılır: bekleyen onDisconnect yazmasını iptal eder. */
  async stop() {
    this.#stopListening?.();
    this.#stopListening = null;
    if (this.#connectedRef) {
      const r = this.#connectedRef;
      this.#connectedRef = null;
      try { await onDisconnect(r).cancel(); } catch { /* bağlantı yoksa önemli değil */ }
    }
  }
}
