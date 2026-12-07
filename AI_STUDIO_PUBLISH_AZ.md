# Orijinal AI Studio tətbiqini yeniləmək

Bu ZIP mövcud Tirmo üçün tam kod paketidir. Fayllar ZIP-in kökündədir; əlavə Tirmo/ qovluğu yoxdur. Orijinal komponentlər, CSS, şəkillər, Firebase public config və booking engine bayt səviyyəsində saxlanılıb. Yalnız backend/servis/qaydalar və yoxlama/quraşdırma faylları yenilənib.

Mövcud, işləyən Windows .env.local faylını yükləməyin. Bu ZIP-də real backend giriş məlumatları yoxdur. Başqa Firebase layihəsi və ya AI Studio remix/app yaratmaq lazım deyil.

1. Orijinal AI Studio Tirmo tətbiqinin Settings → Secrets bölməsinə yerli .env.local faylından aşağıdakı adları ayrı-ayrılıqda server Secret kimi əlavə edin:
   BOOKING_BACKEND_EMAIL
   BOOKING_BACKEND_PASSWORD
   BOOKING_BACKEND_UID
   Value xanalarına yalnız dəyərləri dırnaqsız yazın. VITE_ prefiksi və emulator dəyişənləri əlavə etməyin. Mövcud digər Secrets-ləri saxlayın.
2. Orijinal tətbiqin Code → fayl siyahısı → + → Upload ZIP menyusundan bu ZIP-i seçin. Eyni adlı fayllar üçün əvəz etmə təsdiqi çıxarsa, yenilənmiş fayllarla əvəz edin. Mövcud tətbiqi silməyin və bütün faylları əvvəlcədən silmək üçün agentə göstəriş verməyin.
3. Fayl siyahısında server.ts, server/firestoreClient.ts, scripts/start.mjs və src/services/bookingApi.ts görünməlidir. Bunlar əlavə Tirmo/ alt qovluğunda yox, layihənin kökündə uyğun yollarla olmalıdır.
4. Preview-də Google giriş, test rezervasiyası, bərbər/sahib panelində görünmə, ləğv və eyni vaxta təkrar rezervasiyanı yoxlayın. Bu əməliyyatlar real bazaya yazır; yalnız öz test rezervasiyanızdan istifadə edin. Lokal test artıq keçib, AI Studio runtime/Secrets hələ ayrıca yoxlanmalıdır.
5. Preview-də köhnə backend prosesi qalarsa, kodu dəyişdirmədən server prosesini yeni Secrets ilə restart etmək lazımdır. Sadəcə brauzer səhifəsini refresh etmək server prosesini yenidən başlatmaya bilər.
6. Preview uğurlu olduqdan sonra AI Studio Publish → Starter Tier → free URL seçin. Billing/Upgrade tələb edilərsə ödəniş etmədən hesab/iki tətbiq limiti və uyğunluğu yoxlanmalıdır. Öz xüsusi domain-i tələb edilmir.
7. Nəşr URL-nin host adını (https:// və yol olmadan) Firebase Authentication → Settings → Authorized domains siyahısında yoxlayın/əlavə edin. Son Google giriş və test booking/ləğv yoxlamasını nəşr URL-də edin.

Bu paket Cloud Functions/Firebase Hosting deploy-u tələb etmir. Mövcud adlı Firestore bazası, aktiv bookingBackends markeri və artıq Publish etdiyiniz bookingDays daxil olan Rules istifadə olunur. Yeni texniki hesab və ya marker yaratmayın.

NPM lock faylı test edilmiş nüsxədir. Köhnə bun.lock yenilənmiş package-lock.json-dan yenidən yaradılıb; frozen lockfile yoxlaması keçib. dist/build/node_modules və .aistudio müvəqqəti ekran şəkilləri bu paketə daxil deyil. npm run build production artefaktlarını yaradır; npm start serveri PORT üzərindən işə salır.
