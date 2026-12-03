# Anime Ben Kimim? 🎭

Arkadaşlarınla telefondan oynayabileceğin, Kahoot tarzı çok oyunculu bir anime tahmin oyunu.
Sırası gelen oyuncu ekranındaki karakteri göremez; diğerleri ipucu verir, o da süre bitmeden
olabildiğince çok karakteri bilmeye çalışır.

**▶️ Hemen oyna:** https://nisanur145.github.io/Ben-kimim-Anime/

İÜC Anime Kulübü için yapıldı.

---

## Nasıl oynanır?

1. **Oda kur.** Biri ismini yazıp **Oda Oluştur**'a basar ve host olur. Ekranda 4 haneli bir oda kodu çıkar.
2. **Odaya katıl.** Diğerleri kendi telefonlarından kodu girer ya da hostun paylaştığı davet linkine tıklar.
3. **Ayarları seç.** Host tur süresini, herkesin kaç kez oynayacağını, pas hakkını ve hangi animelerden karakter çıkacağını belirler.
4. **Sıra sende!** Sırası gelen oyuncu **Başla**'ya basar, 5'ten geriye sayılır ve karakterler gelmeye başlar.
   - Tahmin edenin ekranında **sadece sayaç** vardır, karakteri göremez.
   - Diğer herkes karakterin resmini ve adını görür, ipucu verir.
5. **Bildikçe hızlan.** Doğru bilince hakem **Bildi!**'ye basar ve hemen yeni karakter gelir. Bilemeyeceğin karakteri **Pas** geçebilirsin.
   Karakterler zorluk sırasıyla gelir: **kolay → orta → zor → kolay …** Pas geçersen aynı seviyeden yeni bir karakter gelir.
6. **Süre dolunca** ekranda kalan son karakter için hakem karar verir: son anda bildi mi, bilemedi mi?
7. Herkes oynadıktan sonra **podyum** 🥇🥈🥉 çıkar. İstersen **Tekrar Oyna** ile aynı odada yeni bir oyun başlatırsın.

## Puanlama

| | Puan |
|---|---|
| Turda bilinen 1. karakter | +100 |
| 2. karakter | +200 |
| 3. karakter | +300 |
| … | her seferinde +100 daha fazla |
| Süre dolduktan sonra "son anda bildi" | sıradaki puanın yarısı |
| Pas / bilemedi | 0 |

Ne kadar hızlı bilirsen puanın o kadar katlanır. Pas geçmek seriyi bozmaz ama pas hakkın sınırlı!

## Özellikler

- 📱 **Uygulama yüklemek yok:** Tarayıcıdan açılır, her telefonda çalışır.
- 👥 **2-30 oyuncu**, oda koduyla ya da davet linkiyle katılım.
- 🎚️ **Zorluk sırası:** Her turda karakterler kolaydan zora sırayla gelir, art arda aynı animeden gelmemeye çalışır.
- ⚙️ **Ayarlanabilir oyun:** Tur süresi 1-3 dk, herkes 1-3 kez oynar, pas hakkı 1 / 3 / 5 / sınırsız, istenen animeler seçilebilir.
- ⚖️ **İki hakem modu:** "Bildi" tuşu sadece hakemde ya da tahmin eden hariç herkeste olabilir.
- 🔄 **Kopma derdi yok:** Sayfa yenilense de oyuncu kaldığı odaya geri döner.
- 🖼️ **Sürekli büyüyen karakter havuzu:** Kulüp yöneticileri admin panelinden yeni karakter ekler.
- 🔒 **Hile koruması:** Puanlar ve oyun kuralları sunucu tarafında kontrol edilir.

## Teknik

Vanilla JavaScript (ES modules) · Firebase Realtime Database · Firebase Authentication · GitHub Pages

Kurulum, kod yapısı, veri modeli ve güvenlik kuralları için: **[GELISTIRICI.md](GELISTIRICI.md)**
