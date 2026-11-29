// Seçilen resmi küçültüp base64 WebP'ye (desteklenmiyorsa JPEG'e) çevirir.
// Canvas'tan yeniden çizildiği için EXIF/konum bilgisi ve gömülü veriler de silinir.
import { ALLOWED_IMAGE_TYPES } from "../core/constants.js";
import { UserError } from "../core/errors.js";

const QUALITY_STEPS = [0.8, 0.7, 0.6, 0.5, 0.4];

export class ImageProcessor {
  #maxDim;
  #maxChars;
  #maxInputBytes;

  constructor({ IMAGE_MAX_DIM, IMAGE_MAX_CHARS, INPUT_FILE_MAX_BYTES }) {
    this.#maxDim = IMAGE_MAX_DIM;
    this.#maxChars = IMAGE_MAX_CHARS;
    this.#maxInputBytes = INPUT_FILE_MAX_BYTES;
  }

  /** @param {File} file @returns {Promise<string>} data URL */
  async toDataUrl(file) {
    this.#assertFile(file);
    const bitmap = await this.#decode(file);
    try {
      const canvas = this.#draw(bitmap);
      return this.#encode(canvas);
    } finally {
      bitmap.close();
    }
  }

  #assertFile(file) {
    if (!file) throw new UserError("Dosya seçilmedi.");
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      throw new UserError("Sadece JPG, PNG, WebP veya GIF yükleyebilirsin.");
    }
    if (file.size > this.#maxInputBytes) {
      throw new UserError("Dosya çok büyük (en fazla 10MB).");
    }
  }

  async #decode(file) {
    try {
      return await createImageBitmap(file);
    } catch {
      throw new UserError("Resim okunamadı, başka bir dosya dene.");
    }
  }

  #draw(bitmap) {
    const scale = Math.min(1, this.#maxDim / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    // Şeffaf PNG'ler JPEG'e düşerse siyah olmasın
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  #encode(canvas) {
    for (const q of QUALITY_STEPS) {
      let url = canvas.toDataURL("image/webp", q);
      // Eski Safari WebP üretemez, PNG döndürür → JPEG'e düş
      if (!url.startsWith("data:image/webp")) url = canvas.toDataURL("image/jpeg", q);
      if (url.length <= this.#maxChars) return url;
    }
    throw new UserError("Resim sıkıştırılamadı, daha sade bir resim dene.");
  }
}
