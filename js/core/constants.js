// Uygulama genelindeki sabitler. Sihirli sayılar kodun içine dağılmasın diye burada.
// NOT: LIMITS / ROOM / SETTINGS_OPTIONS değerleri database.rules.json ile AYNI olmalı.

export const LIMITS = Object.freeze({
  NAME_MAX: 60,
  ANIME_MAX: 60,
  IMAGE_MAX_DIM: 400,               // px, uzun kenar
  IMAGE_MAX_CHARS: 120_000,         // base64 data URL uzunluğu (~90KB)
  INPUT_FILE_MAX_BYTES: 10 * 1024 * 1024, // seçilen dosya en fazla 10MB
});

export const ALLOWED_IMAGE_TYPES = Object.freeze([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]); // SVG bilerek yok: içine script gömülebilir.

export const DB_PATHS = Object.freeze({
  ADMINS: "admins",
  CHARACTERS: "characters",
  CHARACTER_IMAGES: "characterImages",
  CHARACTER_INDEX: "characterIndex",
  ROOMS: "rooms",
  ROOM_INDEX: "roomIndex",
});

export const ROOM = Object.freeze({
  CODE_MIN: 1000,
  CODE_MAX: 9999,
  TTL_MS: 2 * 60 * 60 * 1000,  // 2 saat sonra oda "süresi dolmuş" sayılır
  PLAYER_NAME_MAX: 20,
  MIN_PLAYERS: 2,
  MAX_PLAYERS: 12,
  CREATE_ATTEMPTS: 8,
  CLEANUP_BATCH: 10,
});

export const SETTINGS_OPTIONS = Object.freeze({
  DURATIONS: Object.freeze([60, 90, 120, 180]),
  ROUNDS: Object.freeze([1, 2, 3]),
  ANIME_FILTER_MAX: 50,
});

// Sonraki adımlarda kullanılacak oyun sabitleri
export const SCORING = Object.freeze({
  BASE: 50,           // süre içinde bilince taban puan (+ kalan saniye)
  LATE_GUESS: 30,     // süre dolduktan sonra "Bildim"
  MISSED: 0,
});

export const PHASES = Object.freeze({
  LOBBY: "lobby",
  TURN_INTRO: "turnIntro",       // "Sıra sende" — tahmin eden Başla'ya basacak
  PLAYING: "playing",            // ilk 5 sn geri sayım, sonra süre işler
  RESULT_PROMPT: "resultPrompt", // süre doldu, hakem "Bildim / Bilemedim" seçecek
  TURN_RESULT: "turnResult",     // tur sonucu gösteriliyor
  PODIUM: "podium",
});

export const RESULTS = Object.freeze({
  GUESSED: "guessed",  // süre içinde bildi
  LATE: "late",        // süre dolduktan sonra "Bildim"
  MISSED: "missed",    // bilemedi
  SKIPPED: "skipped",  // host turu atladı
});

export const TURN = Object.freeze({
  COUNTDOWN_MS: 5000,  // NOT: rules'ta da 5000 yazıyor
  TICK_MS: 200,        // sayaç ekranı ne sıklıkla güncellensin
});

export const JUDGE_MODES = Object.freeze({
  HOST: "host",
  EVERYONE: "everyone",
});

export const DEFAULT_SETTINGS = Object.freeze({
  duration: 180,
  roundsPerPlayer: 1,
  judgeMode: JUDGE_MODES.HOST,
  animeFilter: Object.freeze([]),
});
