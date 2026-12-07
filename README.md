> Cari transaction düzəlişi və quraşdırma: `TRANSACTION_FIX_NOTES.md`. IAM BeginTransaction/Rollback çağırışları yoxdur; bookingDays server revision-u legacy query-ni koordinasiya edir.

# Tirmo — AI Studio Starter Tier backend

Bu, təqdim edilən orijinal Tirmo-nun davamıdır. Dizayn və salon sənədindəki arrays saxlanılır. Cloud Functions və yeni Firebase layihəsi tələb olunmur.

Başlamaq üçün `FREE_SETUP_AZ.md` faylını oxuyun. Hazırkı paketdə Firebase Auth + Firestore Lite SDK transaction istifadə edən Node/Express backend var. Canlı bağlantı və AI Studio nəşri hələ sizin hesabınızda yoxlanmalıdır.

```sh
npm ci
npm run check
npm run test:secure
```

Node.js 22, Java 21 tələb olunur. `test:secure` yalnız `demo-salonbook-security` Emulator layihəsini istifadə edir. Canlı baza yazılmır. Emulator üçün production serverin qorumasını söndürməyin; test serveri ayrıca start edilir.

Server hesabı qurulduqdan sonra `npm run booking:check` canlı bazada yalnız oxuma icazəsini yoxlayır. Lokal tətbiq: `npm run dev`. Production: `npm run build`, sonra `npm start`.

Firebase Console-da yeni `firestore.rules` faylı tətbiq edilməli, `bookingBackends/<texniki UID>` sənədində `enabled: true` qurulmalıdır. Markerə brauzerdən və backend-dən yazmaq qadağandır.

Default `firebase.json` yalnız Firestore Rules və Auth/Firestore Emulator-u konfiqurasiya edir. Cloud Functions/Firebase Hosting üçün deploy əmri işlətməyin. AI Studio-nun orijinal tətbiqində native Publish axını istifadə olunur.

Köhnə `canonical`, migration və `tests/firestore.rules.test.ts` sınaqları təqdim edilən arxivin tarixi fayllarıdır. Onların birbaşa müştəri booking yazısı gözləntiləri yeni server modelinə uyğun deyil; cari təhlükəsizlik suite-i `npm run test:secure`-dir. Heç bir migration funksiyası aktiv edilməyib.

## Brend

Görünən ad `src/config/brand.ts` faylındakı `BRAND_NAME` sabitindən gəlir. Mövcud layihə qovluğunun adını, Firebase ID-lərini və env adlarını dəyişmək lazım deyil. Köhnə brauzer seçimləri yeni `tirmo-` açarlarına ilk oxunmada köçürülür.
