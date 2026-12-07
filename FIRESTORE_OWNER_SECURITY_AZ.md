# Sahib və müştəri səlahiyyətləri

Bu yeniləmə yalnız menyunu gizlətmir. `firestore.rules` cari `users/{uid}` sənədindən sahib rolunu yoxlayır; backend API də eyni rolu əməliyyatın transaction-ında oxuyur. Rol üçün localStorage, göndərilən JSON və ya istifadəçinin iddia etdiyi custom claim əsas götürülmür.

## İcazələr

| Məlumat | Müştəri | Salon sahibi |
|---|---|---|
| Təsdiqlənmiş salonun açıq kataloqu, xidmət və qiymətləri | Oxuya bilər | Oxuya bilər |
| Öz salon qeydiyyat müraciəti | Öz müraciətini oxuya bilər | Öz salonunu oxuya bilər |
| Salon/xidmət/usta/qrafik redaktəsi | İcazə verilmir | Cari rol `salon_owner` + öz `ownerUid`-si + mövcud sahə/validasiya qaydaları |
| Randevu və içindəki müştəri/gəlir məlumatı | Yalnız `customerUid == auth.uid` | Yalnız `salonOwnerId == auth.uid` və cari sahib rolu |
| Randevunu birbaşa Firestore-dan yaratmaq/dəyişmək/silmək | Bağlıdır | Bağlıdır; mövcud qorunan backend API işlədilir |
| Ümumi müştəri hesabı `users/{uid}` | Öz profilinin icazəli sahələri | Öz profili; müştərilərin ümumi hesabına giriş verilmir |
| Öz rolunu dəyişmək, özünü admin/sahib etmək | Bağlıdır | Bağlıdır |
| Abunə metadata oxunuşu | Bağlıdır | Yalnız öz salonu və cari sahib rolu |
| Ödəniş/billing yazıları | Bağlıdır | Birbaşa yazı bağlıdır; müvafiq API öz salonunu və rolu yoxlayır |

Platformanın mövcud, email-i təsdiqlənmiş `admins/{uid}.active == true` administratoru və ayrıca provision olunmuş backend kimliyi xüsusi səlahiyyətlər olaraq saxlanılır. Admin/backend reyestrini klient dəyişə bilməz. Backend user profillərini yalnız cari rolu yoxlamaq üçün oxuya bilir; profildə rol yazmaq icazəsi verilmir.

Müştəri profilləri salon sahibinə açılmır. Paneldəki müştəri siyahısı onun öz randevularındakı ad/telefon snapshot-larından yaranır. Mövcud randevu dəyişiklikləri API-dən keçir; sahibə bütün `users` kolleksiyasında redaktə hüququ verilmir.

Maliyyə mövcud qorunan randevulardan hesablanır. Yeni sərbəst yazılan `finance` və ya `customers` kolleksiyası yaradılmayıb. Tanınmayan yollar default-deny ilə bağlıdır.

## Açıq kataloq və boş saatlar

Firestore Rules sənədin içindən bəzi sahələri gizlədib qalanını qaytara bilmir. Buna görə təsdiqlənmiş salonların əvvəlki açıq biznes məlumatı, xidmət və qiymətləri kataloq üçün açıq qalır. Müştəri telefonu, şəxsi hesab və gəlir məlumatını bu açıq sənədlərdə saxlamayın.

Boş saat hesablanması üçün təsdiqlənmiş salonların yalnız müəyyən edilmiş metadata sahələrindən ibarət `slotLocks` sənədlərinə signed-in istifadəçinin tək-tək `get` sorğusu qalır. Bunlarda müştəri adı/telefonu/qiymət yoxdur. Əlavə şəxsi sahə olan lock-un ictimai oxunuşu rədd edilir. Mövcud olmayan lock-u yoxlamaq sərbəstdir; şəxsi pending-salon lock-u və kolleksiyanın siyahılanması ayrıca qorunur. Bütün lock yazıları backend-only qalır.

## Rolu əvvəl yoxlayın

Yeni hesablar əvvəlki kimi `customer` rolu ilə yaradılır. Salon qeydiyyatı avtomatik səlahiyyət artırmır.

Təsdiqlənmiş sahib üçün layihə administratoru düzgün Firestore bazasında mövcud `users/{FirebaseAuthUID}` sənədində bunları yoxlamalıdır:

- `uid` Firebase Authentication UID-si ilə eyni olmalıdır.
- `role` dəqiq `salon_owner` olmalıdır.
- Salonun `ownerUid` dəyəri həmin UID olmalıdır.
- Sahib hesabının email-i təsdiqlənmiş olmalıdır.

Yalnız real, təsdiqlənmiş sahibə etibarlı Firebase Console/Admin SDK prosesi ilə rol verin. Digər profil sahələrini silməyin. İstifadəçiyə özünə rol yazdıran düymə və ya sərbəst Rules əlavə etməyin. Sahib hesabına `bookingBackends` marker-i verməyin: o, yalnız ayrıca server Auth kimliyi üçündür.

## Lokal test

Tələblər: Node.js 22, JDK 21 və mövcud npm asılılıqları. Layihə qovluğunda:

```bash
node -v
java -version
npm run lint:rules
npm run check
npm run test:roles
```

`npm run test:roles` yalnız `demo-salonbook-security` layihəsində lokal Auth/Firestore emulatorlarını işə salır. Test runner emulator host-ları və demo project yoxdursa dayanır. Canlı layihəyə Rules yayımlamır, məlumat yazmır və real Epoint ödənişi yaratmır.

14 Rules testi aşağıdakıları yoxlayır: sahib/müştəri izolyasiyası, özünə rol vermə, saxta admin claim-i, başqa salonun xidmətinə yazı, məxfi profil və billing oxunuşu, rolun eyni sessiyada ləğvi, 20 xidmət + 20 usta + 7 günlük qrafik yeniləməsi, 50 randevulu owner sorğusu, server-only yazılar və ictimai availability uyğunluğu.

Ardınca 28 mövcud/yeni API testi işləyir: paralel randevu və lock-lar, qiymət doğruluğu, cancellation/no-show/reschedule, manual randevu, abunə və saxta provider ilə billing, həmçinin eyni token saxlanmaqla sahib rolunun ləğvi. Sahib rolu silinəndə manual/status/reschedule/billing API yolu da bağlanmalıdır; müştəri öz randevusunu icazəli qaydada idarə etməyə davam etməlidir.

Rules filtr deyil. Normal sorğular müvafiq şərti daşımalıdır:

```js
// Salon sahibi, cari Firestore rolu da təsdiqlənməlidir:
query(collection(db, 'bookings'), where('salonOwnerId', '==', user.uid));
// Müştərinin öz randevuları:
query(collection(db, 'bookings'), where('customerUid', '==', user.uid));
```

Şərtsiz bütün randevular sorğusu adi hesab üçün rədd edilməlidir. Mövcud servislər bu scope-ları saxlayır. Availability klienti sahib query-sini yalnız profil roluna görə seçir; saxta klient flag-ı Rules-u keçmir.

## Canlı bazaya tətbiq

**Tək Rules faylını dəyişmək API üçün kifayət deyil.** Backend Firestore-a ayrıca server kimliyi ilə yazır. Bu paketdəki `server/ownerAuthorization.ts`, booking/subscription/payment yoxlamaları və klient dəyişiklikləri də tətbiq olunmalıdır.

1. Hazırkı canlı Rules-u Firebase Console-dan ehtiyatlayın. Mövcud sahiblərin rol/UID-lərini yoxlayın.
2. Köhnə backend-i dayandırın (lokal serverdə Ctrl+C). Paketi `QURASDIR.cmd` ilə layihəyə tətbiq edin.
3. Yuxarıdakı lokal yoxlamaları işlədin. Uğursuz test varsa canlıya keçməyin.
4. Firebase Console → Firestore Database → tətbiqin istifadə etdiyi **adlı bazanı** seçin. `firebase.json` hazırda `ai-studio-salonbook-8d8e4fef-e69e-4b4b-af28-ef8650a9b76c` bazasını göstərir.
5. Rules bölməsində **tam** `firestore.rules` məzmununu yerləşdirib Publish edin. ZIP-də `FIRESTORE_RULES_TAM.txt` eyni tam koddur; yalnız bir parçanı yapışdırmayın.
6. Yenilənmiş backend-i başladın: lokalda `npm run dev`; production üçün `npm run build`, sonra `npm start`. Köhnə backend-in xidmət göstərməsinə davam etməyin. Backend-in artıq provision edilmiş kimliyi və Secrets adları dəyişmir.
7. Müştəri A/B və sahib A/B hesabları ilə öz/başqa qeyd oxunuşunu yoxlayın. Tək brauzerdə düyməni gizlətməyin yox, SDK/API nəticəsinin də `permission-denied` verdiyini yoxlayın.

CLI ilə publish alternativi mövcud `firebase.json` adlı baza konfiqurasiyasından istifadə edir:

```bash
npx firebase deploy --only firestore:rules --project top-sentry-wd997
```

Bu publish əmri emulator testindən ayrıdır və canlı layihəni dəyişir. Bu tapşırıq zamanı canlı deploy edilməyib.

## Ölçü və büdcə

Hazır mətn 18 255 baytdır, 256 KiB Rules mətn limitindən xeyli aşağıdır. Uzun validasiyalar silinməyib. Təkrar owner/admin/backend yoxlamaları birləşdirilib və adi sahib yolu əvvəl yoxlanır. Maksimum xidmət/usta/qrafik nümunəsi və scoped sorğu emulatorun 1000 ifadə/doc-access limitini aşmadan testdən keçir. Deploy zamanı Firebase-in öz compiler yoxlaması da tətbiq olunur.
