> **Cari transaction düzəlişi:** `TRANSACTION_FIX_NOTES.md` faylını da oxuyun. Booking backend artıq Firestore Lite SDK transaction-ı və server-only bookingDays revision-larını istifadə edir; köhnə REST BeginTransaction adapteri çıxarılıb.

# Tirmo — kart bağlamadan quraşdırma

## Nə dəyişib?

- Orijinal React dizaynı, qeydiyyat/sahib/admin panelləri və məlumat formatı saxlanılıb.
- Rezervasiya və status/ləğvetmə əməliyyatları tətbiqin öz Node.js backend-inə keçib: `/api/booking/create`, `/api/booking/status`.
- Server müştərini Firebase tokeni ilə yoxlayır. Qiymət, müddət, aktiv xidmət, usta, uyğunluq, növbə/fasilə, salonun icazə siyasəti və Bakı vaxtı mövcud salon arrays-dən yoxlanır.
- Backend ayrıca Firebase Authentication texniki hesabı ilə Firestore Lite SDK vasitəsilə qoşulur. Service account JSON-u, IAM dəyişikliyi və Admin SDK runtime-ı tələb olunmur. Firebase Admin SDK yalnız izolyasiya olunmuş test fixture-lərində istifadə edilir.
- Bir SDK transaction-ında rezervasiya və bütün slot kilidləri yaradılır; kilidsiz köhnə aktiv rezervasiyalar server query-si ilə oxunur və bookingDays revision-u paralel dəyişiklikdə həmin query-nin yenidən işləməsini təmin edir. `ABORTED` / `ALREADY_EXISTS` konflikti məhdud sayda yenidən sınanır.
- Rules adi istifadəçilərə booking/slotLocks yazısını qadağan edir. Yalnız xüsusi backend UID-nin əl ilə yaradılmış, aktiv marker sənədi icazə verir. Markerə müştəri, sahib, tətbiq admini və backend özü yaza bilməz.
- Bütün yeni sorğuların idempotency ID-si var. Köhnə sənədlərin dəyişdirilməsi və JSON miqrasiyası yoxdur.
- `bookingBackends/<UID>` adlı bir texniki icazə sənədi əlavə olunur; mövcud salon sənədlərinə toxunulmur.

## 1. Windows-da lokal yoxlama

Yeni ZIP-i ayrıca qovluğa çıxarın. Əvvəlki qovluğun üzərinə yazmayın; bu, əvvəlki nüsxəni ehtiyatda saxlayır. Bu paketdə root `package.json` olan `Tirmo` qovluğunda terminal açın:

```bat
npm ci
npm run check
npm run test:secure
```

Node.js 22 və Java 21 əvvəl quraşdırdığınız versiyalarla uyğundur. Artıq `npm --prefix functions ci` yoxdur. Testlərin qadağan olunmuş yazılarda `PERMISSION_DENIED` göstərməsi gözləniləndir; yekunda 0 failed olmalıdır.

## 2. Mövcud Firebase layihəsində texniki hesab

Layihə: `top-sentry-wd997`. Yeni Firebase layihəsi açmayın, billing qoşmayın.

Firebase Console → Authentication → Sign-in method → Email/Password provayderinin yalnız Email/Password seçimini aktiv edin. Google provayderini saxlayın. Texniki hesab üçün ayrıca, özünüzün idarə etdiyiniz email ünvanı istifadə edin; gündəlik sahib/admin giriş hesabınızı seçməyin. Email link sign-in tələb olunmur.

Terminalda:

```bat
npm run booking:setup
```

Skript layihə ID-sini göstərir, texniki emaili soruşur və hesab yaratmazdan əvvəl `YES` təsdiqi istəyir. Güclü təsadüfi parol yaradır; bunu çap etmir. Üç server dəyişəni yalnız kompüterinizdə `.env.local` faylına yazılır:

- `BOOKING_BACKEND_EMAIL`
- `BOOKING_BACKEND_PASSWORD`
- `BOOKING_BACKEND_UID`

Bu faylı, parolu, tokeni və digər gizli dəyərləri söhbətə/GitHub-a göndərməyin. AI Studio-ya `.env.local` faylını yükləməyin. Backend-in emaili təsdiqlənməsə də texniki hesab kimi işləyir; adi müştərilər üçün verified email tələbi qalır.

Setup skripti tamamlanıb fayl yazılması mümkün olmayıbsa, hesab artıq yarana bilər. Yenidən təkrar yeni hesablar yaratmaq əvəzinə Firebase Authentication siyahısında həmin emaili yoxlayın; texniki hesabı özünüz idarə edin. Skript mövcud `BOOKING_BACKEND_UID` varsa təkrar hesab yaratmır.

## 3. Düzgün adlı bazada icazə markerini yaratmaq

Firebase Console → Firestore Database bölməsində **(default) bazasını yox**, mövcud bu bazanı seçin:

`ai-studio-salonbook-8d8e4fef-e69e-4b4b-af28-ef8650a9b76c`

Yeni collection: `bookingBackends`.
Document ID: setup skriptinin göstərdiyi **texniki hesabın UID-si**.
Sahə: `enabled`; tipi **boolean**; dəyəri **true**.

Bu, JSON importu deyil. Mövcud `salons`, `bookings`, `slotLocks`, `users`, `admins` sənədlərini silməyin və köçürməyin.

## 4. Rules və read-only bağlantı yoxlaması

Canlı tətbiq hələ yayımlanmayıbsa, mövcud Rules-un mətnini özünüzdə ehtiyat kimi saxlayın. Əvvəlki AI Studio Preview bu köhnə müştəri yazı kodu ilə açıqdırsa, yeni Rules-dan sonra köhnə rezervasiya yazısı rədd olunacaq; təhlükəsizlik üçün nəzərdə tutulan davranış budur.

Firebase Console-da yuxarıdakı adlı bazanın Rules bölməsində paketdəki **bütün `firestore.rules` mətnini** yerləşdirib Publish edin. Deploy/API enable tələb edən Cloud Functions əmri işlətməyin. Marker sənədini Firebase Console-dan yaratmaq mümkündür; tətbiqdə bunun düyməsi yoxdur.

Terminalda:

```bat
npm run booking:check
```

Bu yoxlama real backend Auth hesabı ilə SDK-nın oxuma, query, gün revision-u və versiya precondition-larını yoxlayır; sənəd yaratmır və dəyişdirmir. `OK` alınmayınca tətbiqi nəşr etməyin. API/Provider/Rules Console icazəsi yoxdursa, Starter Tier məhdudiyyətini bypass etməyin və uğurlu saymayın; yalnız xəta mətnini paylaşın, məxfi dəyərləri yox.

## 5. Lokal tam tətbiq

```bat
npm run dev
```

Terminalda göstərilən `http://localhost:3000` ünvanını açın. Google login üçün localhost-un Firebase Authentication Authorized domains siyahısında icazəli olduğuna əmin olun. Bu mərhələdə tətbiq real bazaya qoşulur: yeni qeydiyyat/randevu/ləğvetmə həqiqi yazı yaradır, ona görə yalnız öz test salonunuzla yoxlayın. `booking:check`-dən fərqli olaraq tətbiqdə düymələrə basmaq məlumat yaza bilər.

## 6. Orijinal AI Studio layihəsini yeniləmək

Yeni AI Studio layihəsi/remix yaratmayın. Orijinal Tirmo-nun Code bölməsində bu paketdəki mənbə dəyişikliklərini tətbiq etmək lazımdır. ZIP-i sadəcə prompta əlavə etmək onun fayllarının avtomatik kod bazasına tətbiq olunmasına zəmanət deyil. `CHANGED_FILES.json` yoxlama siyahısıdır; serverin yeni faylları da kod bazasında olmalıdır. Paketdə Firebase public config və frontend komponentləri orijinal saxlanılıb.

AI Studio Settings/Secrets bölməsinə `.env.local` faylındakı üç **BOOKING_BACKEND_** dəyərini **server secret** kimi əlavə edin. `VITE_` ilə başlayan ad verməyin. `.env.local` faylını proyektə/public qovluğa əlavə etməyin. Emulator dəyişənlərini AI Studio-da aktiv etməyin.

Start əmrləri:

- Lokal development: `npm run dev` — Vite və API eyni Node prosesindədir.
- Production build: `npm run build`.
- Production start: `npm start` — `PORT` dəyişənini dəstəkləyir, `dist` və API-ni birlikdə verir.

Orijinal AI Studio Preview-də `/api/health` endpoint-i `bookingConfigured: true` göstərməlidir. Bu yalnız Secret-lərin mövcudluğunu bildirir, Firebase girişinin işlədiyini sübut etmir. Real rezervasiya/ləğvetmə yoxlaması da lazımdır. Hər hansı backend Secret çatmırsa, API xəta verir; müştəri yazısına geri keçid yoxdur.

Sonra yalnız AI Studio-nun öz **Publish → Starter Tier → free URL** axınını istifadə edin. Mövcud iki pulsuz tətbiq limiti dolubsa və ya hesab uyğun deyilsə, pulsuz yayım mümkün olmaya bilər. Ödəniş/Upgrade səhifəsi çıxarsa, ödəniş etmədən dayanın; hesab uyğunluğunu yoxlamaq lazımdır.

Yeni domeni Firebase Authentication Authorized domains-ə əlavə edin. Google login, salon qeydiyyatı, admin təsdiqi, xidmət/usta/saat redaktəsi, iki hesabla eyni slot rezervasiyası və ləğvetməni yeni domen üzərində yoxlayın. Bunlar canlıda hələ sınaqdan keçirilməyib.

## Limitlər və təcili dayandırma

- Bu yol limitsiz pulsuzluq demək deyil; Starter Tier kvotaları qüvvədədir. Gələcək provayder dəyişiklikləri pulsuzluğu dəyişə bilər.
- `bookingBackends/<UID>.enabled = false` backend DB icazəsini dayandırır. Yenidən aktivləşdirməni yalnız Firebase Console-dan edin.
- Texniki hesab bütün rezervasiyaları oxuya/yaza bilir; səlahiyyətin qorunması onun giriş məlumatlarının yalnız serverdə saxlanmasına əsaslanır.
- REST transaction, Rules və frontend dəyişiklikləri birlikdə tətbiq edilməlidir. Köhnə Cloud Functions ZIP-ini bununla qarışdırmayın.
- Kod/testlər bu mühitdə yoxlanıb; sizin canlı Starter Tier provayder/icazə/Secrets və AI Studio runtime-ına çıxış yoxdur. `booking:check` uğuru həmin fərqi yoxlamaq üçün vacibdir.
