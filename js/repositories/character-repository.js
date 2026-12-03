// Karakter havuzunun veri erişim katmanı.
// Yapı:
//   characters/{id}      → hafif bilgi (isim, anime, key)  — herkes okuyabilir
//   characterImages/{id} → resim (base64)                  — tek tek okunur, toplu okuma sadece admin
//   characterIndex/{key} → id (aynı karakter iki kez eklenmesin)
// Hepsi her zaman TEK bir çoklu-yol update ile yazılır (atomik).
import { ref, get, update, push, onValue, serverTimestamp } from "../core/sdk.js";
import { DB_PATHS } from "../core/constants.js";
import { UserError } from "../core/errors.js";
import { characterKey } from "../core/text.js";

const C = DB_PATHS.CHARACTERS;
const IMG = DB_PATHS.CHARACTER_IMAGES;
const IDX = DB_PATHS.CHARACTER_INDEX;

function toCharacter(id, raw, image = "") {
  return {
    id,
    name: String(raw?.name ?? ""),
    anime: String(raw?.anime ?? ""),
    key: String(raw?.key ?? ""),
    difficulty: typeof raw?.difficulty === "string" ? raw.difficulty : null, // null = etiketsiz
    createdAt: Number(raw?.createdAt ?? 0),
    image: typeof image === "string" ? image : "",
  };
}

function mapWriteError(err) {
  if (err instanceof UserError) return err;
  if (err?.code === "PERMISSION_DENIED" || /permission/i.test(err?.message ?? "")) {
    return new UserError("İşlem reddedildi: yetkin yok ya da bu karakter zaten havuzda.");
  }
  return err;
}

export class CharacterRepository {
  #db;

  constructor(db) {
    this.#db = db;
  }

  /**
   * (Admin) Havuzu resimleriyle birlikte canlı dinler.
   * @returns {() => void} aboneliği bitirir
   */
  watchAll(onData, onError) {
    let chars = null;
    let images = null;
    const emit = () => {
      if (chars === null || images === null) return;
      const list = Object.entries(chars).map(([id, raw]) => toCharacter(id, raw, images[id]));
      list.sort((a, b) => b.createdAt - a.createdAt);
      onData(list);
    };
    const stopChars = onValue(ref(this.#db, C), (s) => { chars = s.val() ?? {}; emit(); }, onError);
    const stopImages = onValue(ref(this.#db, IMG), (s) => { images = s.val() ?? {}; emit(); }, onError);
    return () => { stopChars(); stopImages(); };
  }

  /** (Oyun) Resimsiz hafif liste: anime filtresi ve karakter seçimi için. */
  async getSummaries() {
    const snap = await get(ref(this.#db, C));
    const list = [];
    snap.forEach((child) => { list.push(toCharacter(child.key, child.val())); });
    return list;
  }

  /** (Oyun) Tek bir karakterin resmi. */
  async getImage(id) {
    const snap = await get(ref(this.#db, `${IMG}/${id}`));
    return typeof snap.val() === "string" ? snap.val() : "";
  }

  async #assertKeyFree(key) {
    const snap = await get(ref(this.#db, `${IDX}/${key}`));
    if (snap.exists()) throw new UserError("Bu karakter zaten havuzda.");
  }

  /** @param {{name, anime, image}} data doğrulanmış veri */
  async add(data, uid) {
    const key = characterKey(data.name, data.anime);
    try {
      await this.#assertKeyFree(key);
      const id = push(ref(this.#db, C)).key;
      await update(ref(this.#db), {
        [`${C}/${id}`]: {
          name: data.name,
          anime: data.anime,
          difficulty: data.difficulty,
          key,
          createdAt: serverTimestamp(),
          createdBy: uid,
        },
        [`${IMG}/${id}`]: data.image,
        [`${IDX}/${key}`]: id,
      });
      return id;
    } catch (err) {
      throw mapWriteError(err);
    }
  }

  /**
   * @param {{id, key}} existing mevcut karakter
   * @param {{name, anime, image|null}} data image null ise resim değişmez
   */
  async update(existing, data) {
    const newKey = characterKey(data.name, data.anime);
    const updates = {
      [`${C}/${existing.id}/name`]: data.name,
      [`${C}/${existing.id}/anime`]: data.anime,
      [`${C}/${existing.id}/difficulty`]: data.difficulty,
    };
    if (data.image) updates[`${IMG}/${existing.id}`] = data.image;

    try {
      if (newKey !== existing.key) {
        await this.#assertKeyFree(newKey);
        updates[`${C}/${existing.id}/key`] = newKey;
        updates[`${IDX}/${newKey}`] = existing.id;
        updates[`${IDX}/${existing.key}`] = null;
      }
      await update(ref(this.#db), updates);
    } catch (err) {
      throw mapWriteError(err);
    }
  }

  async remove(character) {
    try {
      await update(ref(this.#db), {
        [`${C}/${character.id}`]: null,
        [`${IMG}/${character.id}`]: null,
        [`${IDX}/${character.key}`]: null,
      });
    } catch (err) {
      throw mapWriteError(err);
    }
  }
}
