// Girdi doğrulama (saf fonksiyonlar). Aynı kurallar sunucuda database.rules.json ile de uygulanır;
// buradaki kontrol sadece kullanıcıya hızlı ve anlaşılır geri bildirim içindir.
import { LIMITS, ROOM, SETTINGS_OPTIONS, JUDGE_MODES, DIFFICULTIES } from "./constants.js";
import { cleanText } from "./text.js";

// Sadece base64 webp/jpeg data URL. (src'ye "javascript:" vb. girmesini engeller.)
const SAFE_IMAGE_RE = /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/]+=?=?$/;
// Kontrol karakterleri (görünmez/bozucu karakterler)
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/;
const ROOM_CODE_RE = /^[0-9]{4}$/;

export function isSafeImageDataUrl(value) {
  return (
    typeof value === "string" &&
    value.length <= LIMITS.IMAGE_MAX_CHARS &&
    SAFE_IMAGE_RE.test(value)
  );
}

export function isValidRoomCode(value) {
  return typeof value === "string" && ROOM_CODE_RE.test(value);
}

function validateText(label, value, max, errors) {
  const v = cleanText(value);
  if (v.length === 0) errors.push(`${label} boş olamaz.`);
  else if (v.length > max) errors.push(`${label} en fazla ${max} karakter olabilir.`);
  else if (CONTROL_CHARS_RE.test(v)) errors.push(`${label} geçersiz karakter içeriyor.`);
  return v;
}

export function isValidDifficulty(value) {
  return Object.values(DIFFICULTIES).includes(value);
}

/**
 * @param {{name:string, anime:string, difficulty:string, image?:string|null}} input
 * @param {{requireImage:boolean}} options
 * @returns {{ok:boolean, errors:string[], value:{name:string, anime:string, difficulty:string, image:string|null}}}
 */
export function validateCharacterInput(input, { requireImage }) {
  const errors = [];
  const name = validateText("Karakter adı", input.name, LIMITS.NAME_MAX, errors);
  const anime = validateText("Anime adı", input.anime, LIMITS.ANIME_MAX, errors);
  const difficulty = input.difficulty;
  if (!isValidDifficulty(difficulty)) errors.push("Zorluk seçmelisin.");

  const image = input.image ?? null;
  if (image === null) {
    if (requireImage) errors.push("Bir resim seçmelisin.");
  } else if (!isSafeImageDataUrl(image)) {
    errors.push("Resim geçersiz ya da çok büyük.");
  }

  return { ok: errors.length === 0, errors, value: { name, anime, difficulty, image } };
}

/** @returns {{ok:boolean, errors:string[], value:string}} */
export function validatePlayerName(input) {
  const errors = [];
  const value = validateText("İsim", input, ROOM.PLAYER_NAME_MAX, errors);
  return { ok: errors.length === 0, errors, value };
}

/** @returns {{ok:boolean, errors:string[], value:object}} */
export function validateSettings(s) {
  const errors = [];
  const duration = Number(s?.duration);
  const roundsPerPlayer = Number(s?.roundsPerPlayer);
  const judgeMode = s?.judgeMode;
  const passLimit = Number(s?.passLimit);
  const animeFilter = Array.isArray(s?.animeFilter) ? s.animeFilter.map(cleanText).filter(Boolean) : [];

  if (!SETTINGS_OPTIONS.DURATIONS.includes(duration)) errors.push("Geçersiz süre.");
  if (!SETTINGS_OPTIONS.ROUNDS.includes(roundsPerPlayer)) errors.push("Geçersiz tur sayısı.");
  if (!Object.values(JUDGE_MODES).includes(judgeMode)) errors.push("Geçersiz 'Bildi' modu.");
  if (!SETTINGS_OPTIONS.PASS_LIMITS.includes(passLimit)) errors.push("Geçersiz pas sınırı.");
  if (animeFilter.length > SETTINGS_OPTIONS.ANIME_FILTER_MAX) errors.push("Çok fazla anime seçildi.");
  if (animeFilter.some((a) => a.length > LIMITS.ANIME_MAX)) errors.push("Geçersiz anime adı.");

  return {
    ok: errors.length === 0,
    errors,
    value: { duration, roundsPerPlayer, judgeMode, passLimit, animeFilter: [...new Set(animeFilter)] },
  };
}
