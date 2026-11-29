// Firebase proje ayarları.
// Firebase Console → Proje Ayarları → "Uygulamalarınız" → Web uygulaması → config.
// Not: apiKey gizli bir şifre DEĞİLDİR; asıl güvenliği database.rules.json sağlar.
export const firebaseConfig = Object.freeze({
  apiKey: "AIzaSyA1U_no7QjW-RnAknEsORjfjOgVTmQgH6c",
  authDomain: "anime-ben-kimim.firebaseapp.com",
  // Realtime Database URL'si (Realtime Database sayfasının üstünde yazar)
  databaseURL: "https://anime-ben-kimim-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "anime-ben-kimim",
  appId:  "anime-ben-kimim.firebasestorage.app",
});
