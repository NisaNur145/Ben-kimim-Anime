// Metin temizleme ve anahtar üretme yardımcıları (saf fonksiyonlar).

/** Baştaki/sondaki boşlukları siler, arka arkaya boşlukları teke indirir. */
export function cleanText(value) {
  return String(value ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
}

/**
 * Karşılaştırma için katlanmış metin: Türkçe küçük harf + "ı" → "i".
 * Böylece "Itachi", "itachi" ve "İtachi" aynı sayılır (anime adları genelde Latin harfli).
 */
export function lowerTr(value) {
  return cleanText(value).toLocaleLowerCase("tr-TR").replace(/ı/g, "i");
}

/**
 * Aynı karakterin iki kez eklenmesini engelleyen benzersiz anahtar.
 * Firebase anahtarlarında . # $ [ ] / kullanılamaz, bunlar "_" olur.
 */
export function characterKey(name, anime) {
  return `${lowerTr(anime)}__${lowerTr(name)}`.replace(/[.#$[\]/]/g, "_");
}
