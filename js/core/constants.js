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
  MAX_PLAYERS: 30,
  CREATE_ATTEMPTS: 8,
  CLEANUP_BATCH: 10,
});

export const SETTINGS_OPTIONS = Object.freeze({
  DURATIONS: Object.freeze([60, 90, 120, 180]),
  ROUNDS: Object.freeze([1, 2, 3]),
  PASS_LIMITS: Object.freeze([1, 3, 5, 99]), // 99 = sınırsız
  ANIME_FILTER_MAX: 50,
});

export const UNLIMITED_PASSES = 99;

// Karakter zorlukları. Etiketsiz (eski) karakterler orta sayılır.
export const DIFFICULTIES = Object.freeze({
  EASY: "easy",
  MEDIUM: "medium",
  HARD: "hard",
});
export const DIFFICULTY_LABELS = Object.freeze({ easy: "Kolay", medium: "Orta", hard: "Zor" });
export const DEFAULT_DIFFICULTY = DIFFICULTIES.MEDIUM;
// Turda bilinen karakter sayısına göre sıradaki zorluk: kolay → orta → zor → kolay → ...
// (Pas sırayı ilerletmez: aynı seviyeden yeni karakter gelir.)
export const DIFFICULTY_CYCLE = Object.freeze([DIFFICULTIES.EASY, DIFFICULTIES.MEDIUM, DIFFICULTIES.HARD]);
// Sıradaki karakter, son kaç karakterin animesinden kaçınsın
export const RECENT_ANIME_WINDOW = 2;

// Bir turda n. bilinen karakter STEP * n puan verir (100, 200, 300, ...).
// "Son anda bildi" sıradaki puanın yarısını verir. NOT: rules'ta da aynı sayılar yazıyor.
export const SCORING = Object.freeze({
  STEP: 100,
  LATE_STEP: 50,
});

export const PHASES = Object.freeze({
  LOBBY: "lobby",
  TURN_INTRO: "turnIntro",       // "Sıra sende" — tahmin eden Başla'ya basacak
  PLAYING: "playing",            // ilk 5 sn geri sayım, sonra süre işler; bildikçe / pas geçtikçe yeni karakter
  RESULT_PROMPT: "resultPrompt", // süre doldu, hakem "Bildim / Bilemedim" seçecek
  TURN_RESULT: "turnResult",     // tur sonucu gösteriliyor
  PODIUM: "podium",
});

// Turun nasıl bittiği
export const RESULTS = Object.freeze({
  LATE: "late",        // süre doldu, son karakteri son anda bildi
  MISSED: "missed",    // süre doldu, son karakteri bilemedi
  SKIPPED: "skipped",  // host turu atladı
});

// Tur içindeki her karakterin sonucu (tur günlüğü)
export const MARKS = Object.freeze({
  GUESSED: "g",
  PASSED: "p",
  LATE: "l",
  MISSED: "m",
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
  passLimit: 3,
  animeFilter: Object.freeze([]),
});
