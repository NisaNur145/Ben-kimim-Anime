// Firebase uygulamasını bir kez başlatır ve servisleri dışa aktarır.
// Diğer modüller auth/db nesnelerini buradan değil, kendilerine
// parametre olarak verilmiş halde kullanır (bağımlılık enjeksiyonu).
import { initializeApp, getAuth, getDatabase } from "./sdk.js";
import { firebaseConfig } from "../config/firebase-config.js";

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getDatabase(app);
