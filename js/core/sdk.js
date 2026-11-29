// Firebase SDK'nın TEK giriş noktası.
// Sürüm sadece burada yazar; güncellemek için yalnızca bu dosyayı değiştir.
export { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";

export {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInAnonymously,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

export {
  getDatabase,
  ref,
  get,
  set,
  update,
  push,
  onValue,
  serverTimestamp,
  runTransaction,
  onDisconnect,
  query,
  orderByValue,
  endAt,
  limitToFirst,
  increment,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
