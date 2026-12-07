# Pulsuz backend: yoxlama nəticələri

15 noyabr 2026, Node.js 22 / Java 21.

- Frontend TypeScript yoxlaması: keçdi.
- Server strict TypeScript yoxlaması: keçdi.
- Mövcud unit suite: 77 keçdi, 0 uğursuz.
- Frontend production build + server bundle: keçdi.
- Auth + adlı Firestore Emulator üzərində yeni HTTP backend: 6 qrup keçdi, 0 uğursuz.
- Sınaqlar backend-in Firestore REST bağlantısında Firebase Auth ID tokenini istifadə edir; Admin SDK yalnız emulator fixture-lərini qurur. Bu, Admin SDK-nın bypass icazəsi ilə API yoxlaması deyil.
- Saxta qiymət/müddət/UID, keçmiş/etibarsız tarix, deaktiv xidmət/usta, qarışıq yanlış xidmətlər, fasilə/iş saatı pozuntuları rədd edildi.
- 5 paralel sorğudan yalnız 1 booking yarandı; üst-üstə düşmə bloklandı; eyni request ID təkrarı ikinci booking yaratmadı.
- Öz rezervasiyasını oxuma və ləğvetmə, sahibin təsdiq/tamamlanma əməliyyatları, sərhəddə növbəti slot və ləğvdən sonra təkrar bron keçdi.
- Kilidsiz köhnə rezervasiya nəzərə alındı; 240 dəqiqəlik rezervasiyanın 8 kilidi atomik yaradıldı/silindi.
- Salonun mövcud arrays redaktəsi, yeni pending salon, aktiv admin təsdiqi və başqa müştərinin redaktəsinin rəddi keçdi.
- Müştəri/sahib/tətbiq admini/backend özünə backend marker icazəsi yaza bilmir; marker deaktiv ediləndə yeni backend yazısı bloklandı. Server hesabının public API-ni müştəri kimi işlətməsi rədd edildi.
- Yanlış project audience tokeni, yanlış HTTP metod və böyük body rədd edildi. Emulatorda tokenlər imzasız olduğuna görə production Google imza yoxlaması burada sübut edilmiş sayılmır; canlı server Firebase Auth accounts:lookup yoxlamasına əsaslanır.
- Quraşdırma account/secret yaratma skriptinin canlı işlədilməsi, canlı booking:check və AI Studio Publish bu mühitdə aparılmayıb.
- Paket auditində 0 high, 0 critical, 17 moderate bildiriş var. @grpc/grpc-js uyğun patch yeniləməsi yüksək bildirişləri aradan qaldırıb; bütün bildirişlərin həll olunduğu iddia edilmir.

Node.js 22 uyğunluğu üçün Firebase 12.19.0, rules-unit-testing 5.0.2 və Node 20+ dəstəkləyən uyğun Firebase alt paketləri sabitlənib. Node 22.23.5 ilə təmiz npm ci EBADENGINE olmadan keçdi; 77 unit test, 6 Emulator qrupu və build-lər yenidən keçdi. Əvvəlki audit sayları həmin vaxtın snapshot-ıdır; cari audit sayı yenilənən məsləhətlərdən asılı ola bilər.

Son düzəliş: native Firestore Lite SDK transaction-ı, bookingDays guard və BeginTransaction/Rollback endpoint-lərinin 403 olduğu proxy şəraitində 7 Emulator qrupu yoxlanır. Köhnə REST transaction təsviri yalnız əvvəlki sınağın tarixçəsidir. Cari texniki izah TRANSACTION_FIX_NOTES.md faylındadır.
