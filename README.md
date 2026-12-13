# Minik Rota

İstanbul'daki çocuk etkinliklerini ilçe, tarih, yaş ve kategoriye göre listeleyen site. Slogan: "Küçük keşifler, güzel anılar."

**Siteye uydurma ya da örnek etkinlik konmaz.** Her etkinlik resmî bir kaynaktan doğrulanarak eklenir ve o kaynağın etkinlik sayfasına bağlanır.

## Mimari

| Katman | Nerede | Not |
|---|---|---|
| Site (statik) | `public/` | Derleme yok. `index`, `etkinlikler`, `ucretsiz`, `etkinlik`, `kesfet`, `admin` |
| Genel API | `api/events.js` | Yalnızca yayınlanmış ve bitmemiş etkinlikler |
| Yönetim API'si | `api/admin/*` | Şifre + imzalı oturum çerezi, CSRF başlığı, deneme sınırı |
| Zamanlanmış alım | `api/cron/import.js` | `CRON_SECRET` ister; şu an bağdaştırıcı yok |
| Alan mantığı | `lib/` | Doğrulama, tekrar önleme, saat dilimi, alım altyapısı |
| Veritabanı | Postgres (Neon) | Şema ilk istekte kendiliğinden kurulur |

## Kurulum (bir kez)

1. **Veritabanı:** Vercel → proje → *Storage* → **Neon (Postgres)** bağla. `DATABASE_URL` otomatik eklenir.
2. **Ortam değişkenleri** (Vercel → *Settings → Environment Variables*):
   - `ADMIN_PASSWORD` — yönetim şifresi, en az 8 karakter (uzun bir parola önerilir)
   - `SESSION_SECRET` — en az 32 rastgele karakter (`openssl rand -hex 32`)
   - `CRON_SECRET` — yalnızca zamanlanmış alım kullanılacaksa, en az 16 karakter
3. Yeniden dağıt. `https://<site>/admin` adresinden giriş yap.

Veritabanı bağlanana kadar site hata vermez; "henüz yayınlanmış etkinlik yok" boş durumunu gösterir.

## Etkinlik ekleme (yönetim paneli)

`/admin` → **+ Yeni etkinlik**. Zorunlu alanlar: başlık, başlangıç tarih/saat, ilçe, mekân, adres, yaş aralığı, kategori, ücret durumu, kaynak ve **resmî etkinlik sayfası bağlantısı**. İsteğe bağlı: bitiş, bilet/rezervasyon bağlantısı, görsel.

- Yeni kayıt varsayılan olarak **taslaktır**; sitede görünmez. Kontrol edip **Yayınla** deyin.
- **Kontrol ettim** düğmesi son kontrol tarihini günceller; ayrıntı sayfasında "Son kontrol" olarak görünür.
- Tekrar önleme: aynı başlık + aynı İstanbul günü + aynı mekân (kaynak fark etmez) reddedilir. Çok benzer bir kayıt varsa uyarı çıkar, farklı bir etkinlikse "Yine de ekle" ile onaylanır.
- Tarih ve saatler **Europe/Istanbul** olarak girilir ve saklanır. Etkinlik, bitiş zamanı (bitiş yoksa başlangıç gününün sonu) geçince yaklaşan listelerden **otomatik** çıkar.

### Görsel politikası

Görsel yalnızca izin türü belirtilirse gösterilir: *bana ait*, *lisanslı* veya *kaynak kullanıma izin veriyor*. İzin türü "yok" iken görsel kaydedilemez (hem uygulama hem veritabanı bunu zorlar). Lisanslı/kaynak izinli görsellerde görsel sahibi yazılmalıdır. Afiş ve fotoğrafları izinsiz kopyalamayın; emin değilseniz görsel eklemeyin.

## Kaynaklar

Panelde *Kaynaklar* sekmesinde on kaynak tanımlıdır (Kültür.İstanbul, AKM İstanbul, İDEA Çocuk, İBB Yuvamız İstanbul, Biletinial, Biletix, Bubilet, Passo, ilçe belediyeleri, kültür kurumları). Hepsi şu an **Elle** moddadır.

## Otomatik alım (ileride)

Altyapı hazır, **ama hiçbir kaynakla otomatik alım yapılmıyor**: bunun için kaynaktan yazılı izin ya da resmî API/veri akışı gerekir. Hazır olduğunda:

1. `ingest/adapters/<kaynak>.js` içinde `lib/ingest.js` başındaki sözleşmeye uygun bir bağdaştırıcı yaz (`fetchItems`, `toEvent`).
2. `ingest/index.js` içindeki listeye ekle.
3. Panelde ilgili kaynağı **İzinli API/akış** olarak işaretle (yalnızca yazılı izin varsa).
4. İstenirse `vercel.json`'a `crons` ekle (`/api/cron/import`, `CRON_SECRET` ile).

Güvenceler: izinli işaretlenmemiş kaynak çalışmaz; içe aktarılanlar **taslak** gelir; panelden düzenlenen kayıtlar içe aktarma tarafından ezilmez; kopya oluşmaz.

## Yerel çalışma

```sh
npm install
npm test        # 30 test, bellek içi Postgres (PGlite) üzerinde
ADMIN_PASSWORD=deneme-sifre-1 SESSION_SECRET=$(openssl rand -hex 24) DEV_INSECURE_COOKIE=1 npm run dev
```

`DATABASE_URL` yoksa geliştirme sunucusu bellek içi veritabanı kullanır (kapanınca silinir) ve hiçbir etkinlik eklemez.

## Güvenlik notları

Yönetim girişi: sabit süreli şifre karşılaştırması, 12 saatlik HMAC imzalı `HttpOnly; Secure; SameSite=Strict` çerez, IP başına 15 dakikada 5 hatalı deneme sınırı, değiştiren isteklerde `X-Requested-With` zorunluluğu. Tüm SQL parametrelidir; ekrana basılan metinler kaçırılır; `vercel.json` içinde CSP ve temel güvenlik başlıkları tanımlıdır.
