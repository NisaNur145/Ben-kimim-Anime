# Geliştirici Notları

Anime Ben Kimim? oyununun kurulumu, kod yapısı ve güvenlik notları.
Oyunun tanıtımı için [README.md](README.md) dosyasına bak.

## Yol haritası
- [x] **Adım 1:** Proje iskeleti, Firebase katmanı, güvenlik kuralları, admin paneli (karakter havuzu)
- [x] **Adım 2:** Oda oluşturma, katılma, lobi, host ayarları
- [x] **Adım 3:** Tur akışı (sıra sende → geri sayım → oyun → bildi / süre doldu) + puanlama
- [x] **Adım 4:** Podyum ekranı ve "Tekrar Oyna"
- [x] **Ek:** Heads Up modu (bir turda art arda karakter, pas hakkı, artan puan)
- [x] **Ek:** Karakter zorlukları (kolay → orta → zor döngüsü), aynı animeden art arda gelmeme, 30 oyuncu
- [ ] **Adım 5:** Cilalama (wake lock, sesler, kopma yönetimi, konfeti)

## Klasör yapısı
```
index.html                  Oyun (ana sayfa, lobi, tur ekranları, podyum)
admin.html                  Admin paneli (karakter havuzu)
css/base.css                Ortak tema
css/game.css                Oyun stilleri
css/admin.css               Admin stilleri
database.rules.json         Firebase güvenlik kuralları (yedek kopya; asıl hali Firebase'de)
js/config/                  Firebase config
js/core/                    SDK, sabitler, doğrulama, oyun kuralları, rastgelelik (UI'dan bağımsız, saf fonksiyonlar)
js/services/                AuthService, ImageProcessor, ServerClock, PresenceService, SessionStore
js/repositories/            CharacterRepository, RoomRepository, TurnRepository (veri erişimi)
js/ui/                      Güvenli DOM yardımcıları, toast, onay kutusu, ekran geçişi
js/admin/                   Admin ekranları + controller + main (composition root)
js/game/                    Oyun ekranları + controller'lar + main (composition root)
```

**Katmanlar:** `view → controller → service/repository → Firebase SDK`.
Her sınıf tek bir işi yapar, bağımlılıklarını constructor'dan alır ve hepsi yalnızca `main.js` içinde birbirine bağlanır.

## Kurulum

### 1. Firebase projesi
Bu oyun için **ayrı bir Firebase projesi** kullan (örn. `anime-ben-kimim`).
> ⚠️ Anime Tabu'nun projesini kullanırsan buradaki kurallar `cards` düğümünü kapatır ve Tabu çalışmaz.

### 2. Servisleri aç
- **Realtime Database → Create database** (konum: `europe-west1`, *locked mode*)
- **Authentication → Sign-in method:** `Email/Password` ve `Anonymous` aç
  (Anonymous için "automatic clean-up" açık olabilir: 30 günden eski anonim hesapları siler.)

### 3. Admin hesabı oluştur
1. **Authentication → Users → Add user** ile e-posta ve şifre gir (güçlü bir şifre seç)
2. Oluşan kullanıcının **User UID** değerini kopyala
3. **Realtime Database → Data** sekmesinde köke şu kaydı elle ekle (değer tırnaksız `true` olmalı):
   ```
   admins
     └── <UID>: true
   ```
   Admin yetkisi **sadece buradan** verilir. Kurallar bu düğüme yazmayı tamamen kapatır, yani uygulamadan kimse kendini admin yapamaz.

### 4. Kuralları yükle
`database.rules.json` dosyasının içeriğini **Realtime Database → Rules** sekmesine yapıştırıp **Publish**'e bas.
Kurallar her değiştiğinde bu adım tekrarlanmalı (GitHub'a göndermek Firebase'i güncellemez).

### 5. Config'i doldur
**Proje Ayarları → Uygulamalarınız → Web uygulaması ekle**, ardından çıkan değerleri `js/config/firebase-config.js` dosyasına yaz. `databaseURL` değeri Realtime Database sayfasının en üstünde yazar.

### 6. Yerelde çalıştır
ES module kullanıldığı için dosyayı çift tıklayarak açamazsın, bir sunucu gerekir:
- VS Code → **Live Server** eklentisi → `index.html` (oyun) ya da `admin.html` (admin paneli) → *Open with Live Server*

### 7. Yayınla (GitHub Pages)
Repo'yu GitHub'a gönder, **Settings → Pages → Deploy from a branch → `main` / `(root)`**.
Sonraki güncellemelerde commit + push yeterli; site 1-2 dakikada güncellenir.

## Veri yapısı
```
admins/{uid}: true                       → sadece Console'dan elle
characters/{id}: {name, anime, difficulty?, key, ...} → hafif liste (herkes okur); difficulty: easy | medium | hard
characterImages/{id}: "data:image/webp…" → resimler tek tek okunur
characterIndex/{key}: id                 → aynı karakter iki kez eklenemez
rooms/{kod}: {hostId, settings, state, order, usedCharacters, players/{uid}}
roomIndex/{kod}: oluşturulma zamanı      → 2 saatten eski odalar silinir
```

## Tur akışı
```
lobby → turnIntro → playing (ilk 5 sn geri sayım) → resultPrompt (süre doldu) → turnResult → turnIntro … → podium → (Tekrar Oyna) lobby
```
Bir turda tahmin eden süre bitene kadar art arda karakter bilmeye çalışır (Heads Up tarzı):
bildikçe ya da pas geçtikçe yeni karakter gelir.

| Geçiş | Kim yapabilir |
|---|---|
| Oyunu başlat, sonraki tur, turu bitir, oyunu bitir, tekrar oyna | Host |
| Başla (ilk karakter gelir, süre başlar) | Sadece sırası gelen oyuncu |
| Pas (sıradaki karakter, puan yok, tur başına sınırlı) | Sadece sırası gelen oyuncu |
| Bildi! (puan + sıradaki karakter) | Hakem ya da "Herkes" modunda tahmin eden hariç herkes |
| Süre doldu | Odadaki herkes (ilk yazan kazanır) |
| Son anda bildi / Bilemedi (son karakter için) | Hakem ya da "Herkes" modunda tahmin eden hariç herkes |

**Puan:** Turda 1. bilinen karakter +100, 2. +200, 3. +300 … Pas zinciri bozmaz.
"Son anda bildi" sıradaki puanın yarısını verir. Eşit puanlılar aynı dereceyi paylaşır.
**Karakter seçimi** (`pickNextCharacter`, önemliden önemsize):
1. Aynı turda tekrar etmez (havuz tamamen bitmedikçe).
2. Zorluk sırasına uyar: turda bilinen sayısına göre kolay → orta → zor → kolay … Pas sırayı ilerletmez.
   İstenen zorlukta karakter kalmadıysa en yakın zorluk kullanılır. Etiketsiz (eski) karakterler orta sayılır.
3. Son 2 karakterin animesinden kaçınır.
4. Oyunda henüz çıkmamış karakterleri tercih eder; havuz biterse önceki turlardakiler tekrar gelebilir.
"Tekrar Oyna": herkes lobiye döner, puanlar ve kullanılan karakterler sıfırlanır; ayarlar değiştirilebilir, yeni oyuncular katılabilir.

## Güvenlik notları
- `apiKey` gizli değildir, her Firebase web uygulamasında görünür. Asıl koruma **kurallardadır**.
  GitHub'ın secret scanning uyarısı bu yüzden "Won't fix" olarak kapatıldı.
- Uygulama arayüzde kayıt ekranı sunmasa da Firebase'in API'si üzerinden biri e-posta ile hesap açabilir. Bu bir sorun değildir, çünkü yazma yetkisi `admins/{uid}` kaydına bağlıdır ve hesap açmak tek başına yetki vermez.
- Kurallar sunucu tarafında şunları zorunlu tutar:
  - Karakterleri sadece adminler ekler, düzenler ve siler (zorluk alanı sadece easy / medium / hard olabilir)
  - Alan tipleri ve uzunlukları kontrol edilir, beklenmeyen alanlar reddedilir
  - Resim yalnızca ≤120KB boyutunda base64 WebP veya JPEG olabilir (SVG ve `javascript:` gibi tehlikeli içerikler giremez)
  - Aynı karakter iki kez eklenemez (`characterIndex` ile, atomik olarak)
  - `createdAt` ve `createdBy` sonradan değiştirilemez
- Odalar: odayı sadece oluşturan host açar, ayarları sadece host ve sadece lobide değiştirir. Oyuncu yalnızca kendi kaydını oluşturabilir, oyun başladıktan sonra yeni oyuncu katılamaz. Puanı kimse elle değiştiremez: bir oyuncunun puanı yalnızca kendi turunun puanı arttığı kadar, aynı işlemde artar; tur puanı da kurallarca sadece 100 × (bilinen sayısı) ya da son anda 50 × (bilinen sayısı) kadar artabilir. "Bildi" ve "Pas" sadece süre içinde (sunucu saatine göre) kabul edilir, pas hakkı aşılamaz. Tahmin edenin telefonu karakterin resmini hiç indirmez. Host oyuncu çıkarabilir, odayı kapatabilir. 2 saati geçen odaları herhangi bir oturum temizleyebilir.
- Oda kodları `crypto.getRandomValues` ile üretilir (tahmin edilemez).
- Arayüz kullanıcı verisini **asla `innerHTML` ile basmaz**, her yerde `textContent` kullanılır (XSS koruması). `<img src>` ataması da yalnızca doğrulayıcıdan geçen data URL'ler için yapılır.
- Resimler canvas'ta yeniden çizildiği için EXIF ve konum bilgileri silinir.
- Sayfada Content-Security-Policy tanımlıdır: yalnızca kendi dosyalarımız ve Firebase alan adları çalışabilir.
- İsteğe bağlı ek koruma olarak Firebase **App Check** (reCAPTCHA v3) açılabilir.
