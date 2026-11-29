// Kriptografik olarak güvenli rastgelelik (Math.random tahmin edilebilir).
import { ROOM } from "./constants.js";

/** [min, max] aralığında eşit olasılıklı tamsayı (modulo sapması yok). */
export function randomInt(min, max) {
  const range = max - min + 1;
  const limit = Math.floor(0x1_0000_0000 / range) * range;
  const buf = new Uint32Array(1);
  let x;
  do {
    crypto.getRandomValues(buf);
    x = buf[0];
  } while (x >= limit);
  return min + (x % range);
}

export function generateRoomCode() {
  return String(randomInt(ROOM.CODE_MIN, ROOM.CODE_MAX));
}

/** Fisher–Yates karıştırma; yeni dizi döndürür. */
export function shuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randomInt(0, i);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
