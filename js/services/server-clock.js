// Sunucu saatine göre "şimdi". Telefonların saatleri farklı olabileceği için
// süre hesaplarında Date.now() yerine bu kullanılır.
import { ref, onValue } from "../core/sdk.js";

export class ServerClock {
  #offset = 0;

  constructor(db) {
    onValue(ref(db, ".info/serverTimeOffset"), (snap) => {
      this.#offset = Number(snap.val()) || 0;
    });
  }

  now() {
    return Date.now() + this.#offset;
  }
}
