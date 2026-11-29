// Sayfa yenilenince odaya geri dönebilmek için son oda kodunu ve ismi hatırlar.
// localStorage bazı tarayıcılarda (gizli mod vb.) hata fırlatabilir; o yüzden hep try/catch.
import { isValidRoomCode } from "../core/validators.js";
import { ROOM } from "../core/constants.js";

const KEY = "benKimim.session.v1";

export class SessionStore {
  #read() {
    try {
      const data = JSON.parse(localStorage.getItem(KEY) ?? "{}");
      return data && typeof data === "object" ? data : {};
    } catch {
      return {};
    }
  }

  #write(data) {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* yoksay */ }
  }

  getRoomCode() {
    const code = this.#read().roomCode;
    return isValidRoomCode(code) ? code : null;
  }

  getName() {
    const name = this.#read().name;
    return typeof name === "string" ? name.slice(0, ROOM.PLAYER_NAME_MAX) : "";
  }

  saveRoom(roomCode, name) {
    this.#write({ ...this.#read(), roomCode, name });
  }

  clearRoom() {
    const { name } = this.#read();
    this.#write({ name });
  }
}
