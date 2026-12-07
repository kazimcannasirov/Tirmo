# Starter Tier transaction düzəlişi

Canlı diaqnostika göstərdi: booking read və query HTTP 200, BeginTransaction HTTP 403 PERMISSION_DENIED. İlk REST transaction adapteri bu səbəbdən canlı layihədə işləmir, halbuki Emulator həmin endpoint-i qəbul edirdi.

Bu düzəliş Firebase-in rəsmi Firestore Lite client transaction SDK-sını backend-də texniki Auth hesabı ilə işlədir. SDK sənəd versiyalarını yoxlayan atomik Commit istifadə edir. IAM ilə məhdud BeginTransaction/Rollback endpoint-ləri çağırılmır. Service account, billing, yeni Firebase layihəsi və Auth hesabı tələb olunmur. Mövcud BOOKING_BACKEND_ Secrets istifadə edilir.

## Gün üzrə koordinasiya sənədi niyə var?

Client SDK transaction-ında query snapshot-u olmadığı üçün mövcud, kilidsiz köhnə rezervasiyalar ayrıca server query-si ilə yoxlanır. Hər booking create/status/cancel eyni salon/gün üçün `bookingDays/<sha256>` sənədini oxuyub dəyişir. Query-dən əvvəl həmin sənədin versiyası oxunur. Arada başqa booking əməliyyatı olarsa commit-in versiya yoxlaması uğursuz olur və bütün callback, o cümlədən legacy query, yenidən işləyir. Salonun qiymət/cədvəl dəyişiklikləri də SDK-nın oxunan salon sənədinə verdiyi versiya precondition-u ilə nəzərə alınır.

`bookingDays` sənədləri ilk uğurlu yazıda avtomatik yaranır. Əl ilə JSON importu, əvvəlki booking/salon məlumatlarının köçürülməsi yoxdur. Bütün tətbiq booking yazıları yalnız bu backend-dən edilməlidir. Firebase Console/admin tərəfindən backend-dən kənar əl ilə booking yazısı bu koordinasiya mexanizmini keçə bilər; belə əl əməliyyatları paralel canlı rezervasiya axını ilə edilməməlidir.

## Windows-da tətbiq

1. İşləyən `npm run dev` terminalını Ctrl+C ilə dayandırın.
2. ZIP-dəki `apply-salonbook-tx-fix.cjs` faylını mövcud Tirmo qovluğuna yerləşdirin.
3. Həmin qovluqda `node apply-salonbook-tx-fix.cjs` işlədin. Quraşdırıcı gözlənilən faylların hash-lərini yoxlayır və dəyişən faylların ehtiyat nüsxəsini layihənin yanında saxlayır. `.env.local`, Firebase konfiqurasiyası və tətbiq komponentlərini oxumur/dəyişdirmir.
4. Firebase Console-da mövcud adlı bazanın Rules bölməsinə yenilənmiş yerli `firestore.rules` faylının bütün mətnini yerləşdirib Publish edin. `bookingBackends` markerini mövcud saxlayın.
5. `npm run booking:check` işlədin. Bu dəfə probe SDK ilə day guard, salon/booking/slot/admin oxumasını, query-ni və versiya yoxlamalı commit-i test edir. Sənəd yaratmır/dəyişdirmir. `OK` almadan rezervasiya sınağına keçməyin.
6. `npm run dev` işlədib öz test salonunuzda rezervasiya/ləğvetməni sınayın. Tətbiqdə bu əməliyyatlar real məlumat yazır.

Yeni `.env.local` və ya yeni texniki hesab yaratmaq lazım deyil. Yeni node/npm paketi əlavə edilmir; mövcud Firebase SDK istifadə edilir. Burada canlı Starter Tier hesabınıza çıxış yoxdur; son canlı nəticə yoxlanmalıdır.

## Yoxlama

- Node.js 22: frontend/server TypeScript və build yoxlamaları; 77 unit test.
- Auth + Firestore Emulator üzərində 7 test qrupu.
- API testləri IAM transaction endpoint-lərini qəsdən 403 ilə bloklayan proxy üzərindən keçir. Normal booking/status/cancel zamanı həmin endpoint-lərə müraciət yoxdur.
- Yeni rəqabət testi: ilk query-dən sonra kilidsiz legacy formalı booking əlavə olunur; guard versiyası dəyişdiyi üçün ilk transaction təkrar işləyir və ikinci booking yaranmır.
- Yenilənmiş `booking:check` qeydlərin sayını dəyişmədən uğurla tamamlanır.
- Müştərinin booking/slotLocks/bookingDays yazısı qadağandır. Backend markerinin aktivliyi yenə server icazəsini idarə edir.

Rules-a əlavə edilən yeganə yeni collection icazəsi:

```
match /bookingDays/{dayId} {
  allow read, write: if isBookingBackend();
}
```

Bu icazə yalnız texniki backend hesabına aiddir, adi müştəriyə yox.
