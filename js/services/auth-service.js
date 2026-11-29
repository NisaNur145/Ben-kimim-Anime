// Kimlik doğrulama işlemleri. Arayüz Firebase'i doğrudan bilmez, bu sınıfı kullanır.
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInAnonymously,
  signOut,
  ref,
  get,
} from "../core/sdk.js";
import { DB_PATHS } from "../core/constants.js";
import { UserError } from "../core/errors.js";

export class AuthService {
  #auth;
  #db;

  constructor(auth, db) {
    this.#auth = auth;
    this.#db = db;
  }

  /** @returns {() => void} aboneliği bitiren fonksiyon */
  onChange(callback) {
    return onAuthStateChanged(this.#auth, callback);
  }

  async signInAdmin(email, password) {
    try {
      const cred = await signInWithEmailAndPassword(this.#auth, email.trim(), password);
      return cred.user;
    } catch (err) {
      // Hangi alanın yanlış olduğunu söylemiyoruz (hesap tahmini yapılmasın).
      if (err?.code === "auth/too-many-requests") {
        throw new UserError("Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.");
      }
      if (err?.code === "auth/network-request-failed") {
        throw new UserError("İnternet bağlantını kontrol et.");
      }
      throw new UserError("E-posta veya şifre hatalı.");
    }
  }

  /**
   * Oyuncu için oturum: zaten bir oturum varsa (sayfa yenilense de korunur) onu kullanır,
   * yoksa anonim giriş yapar. Böylece oyuncunun kimliği (uid) yenilemede değişmez.
   */
  async ensurePlayer() {
    await this.#auth.authStateReady();
    if (this.#auth.currentUser) return this.#auth.currentUser;
    try {
      const cred = await signInAnonymously(this.#auth);
      return cred.user;
    } catch (err) {
      console.error(err);
      throw new UserError("Sunucuya bağlanılamadı. İnternetini kontrol edip sayfayı yenile.");
    }
  }

  signOut() {
    return signOut(this.#auth);
  }

  /** Yetki istemcide sadece arayüz için kontrol edilir; asıl kontrol rules'tadır. */
  async isAdmin(uid) {
    const snap = await get(ref(this.#db, `${DB_PATHS.ADMINS}/${uid}`));
    return snap.val() === true;
  }
}
