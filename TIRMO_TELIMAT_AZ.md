# Tirmo istifadə və idarəetmə təlimatı

## Müştəri

1. Ana səhifədə xidmət, salon və ya rayon üzrə axtar. Hesab açmadan kataloqa, qiymətlərə və salon profilinə baxmaq olar.
2. Randevu üçün hesabına daxil ol. E-poçtla yeni hesab açanda ad, soyad, Azərbaycan nömrəsi və doğum tarixini daxil et. E-poçt ünvanı Gmail, Hotmail, Mail.ru və ya Outlook ola bilər. Bu axında minimum yaş 15-dir.
3. Şifrə tələblərini tamamla. Rəngli göstərici təxmin edilə bilən şifrələri və təkrarları ayrıca qiymətləndirir. Uzun, unikal şifrə seç və paylaşılan kompüterdə «Məni xatırla» seçimini boş saxla.
4. Firebase-dən gələn təsdiq məktubundakı linki aç, sayta qayıt və «E-poçtu təsdiqlədim» düyməsini bas. Lazım olsa məktubu yenidən göndər. Google düyməsi ilə giriş ayrıca axındır.
5. Salon profilində xidmət, usta və boş saat seç, sonra randevunu təsdiq et. «Randevularım» bölməsində vəziyyəti yoxla və mövcud seçimlərdən istifadə et. Saytdaxili zəng yeni bildirişləri göstərir.

## Salon sahibi və admin

1. «Salon sahibləri» bölməsindən salon qeydiyyatını başlat. Profil, ünvan, xidmət və kateqoriya məlumatlarını doldur. Admin təsdiqindən sonra salon müştəri kataloqunda görünür.
2. Sahib panelində iş saatlarını, ustaları, xidmətləri və qiymətləri yenilə. Xaricdən gələn rezervasiya üçün vaxtı blokla. Salon və xidmət linkini müştəriyə paylaşa bilərsən.
3. Admin hesabı ilə salon müraciətlərini və icazələri idarə et. Admin hüququ Firestore-da `admins/{uid}` sənədində müəyyən edilir. Bölmədə dəyişiklik etməzdən əvvəl hesabın UID-sini yoxla.

## Yerli işə salma və yayım

```powershell
npm.cmd ci
npm.cmd run dev
```

Yerli sayt `http://localhost:3000` ünvanında açılır. Başqa proses həmin portu istifadə edirsə, yeni server üçün başqa `PORT` təyin et. İnkişafda ayrıca Firebase layihəsi və ya emulator istifadə et. Mühit dəyişənlərinin adları `.env.example`-da, emulator addımları [yerli qurulum təlimatında](FREE_SETUP_AZ.md) göstərilib.

Yayımdan əvvəl `npm.cmd run check` və `npm.cmd run test:secure` işə sal. `render-ready` branch-indəki commit Render və Northflank-ın izlədiyi mənbədir. Hər iki paneldə düzgün commit-in işlədiyini təsdiqlə. Firestore qaydaları GitHub push-u ilə yayımlanmır. Qaydaları ayrıca doğru Firebase layihəsinə `npx.cmd firebase-tools deploy --only firestore:rules --project <project-id>` əmri ilə yayımla.

Hər servis üçün `/api/health` ünvanını yoxla. `bookingConfigured: true` mühit dəyişənlərinin mövcudluğunu göstərir. Firebase girişini və icazələri təsdiqləmək üçün test salonunda boş saat və randevu axınını yoxla. Domen dəyişdikdə Firebase Authentication-da `Authorized domains` siyahısını da yoxla.

## Təhlükəsizlik və məxfilik

| Mövzu | Tətbiq və administratorun işi |
| --- | --- |
| Giriş və şifrə | Firebase Auth sessiyanı, şifrə sıfırlamasını və e-poçt təsdiqini idarə edir. Şifrə gücü göstəricisi brauzerdə hesablanır və ayrıca xarici xidmətə şifrə göndərmir. Firebase Console-da layihə üzrə şifrə siyasətini ayrıca yoxla. |
| Yaş və profil | E-poçtla müştəri qeydiyyatında doğum tarixindən yaş hesablanır və profilə yaş yazılır. Bu özü bəyan edilən məlumatdır. Google axınında bu yaş yoxlaması tətbiq edilmir. |
| Rollar | Firestore-un standart qaydası rədd etməkdir. Admin ayrıca sənədlə təyin olunur. Sahib hüquqları və bron əməliyyatları istifadəçi, salon və ya backend icazəsi əsasında yoxlanılır. Müştəri öz reputasiya balını görə bilir. Balı və rəy statistikasını yalnız bron serveri yaza bilir. |
| Məxfi dəyişənlər | `BOOKING_BACKEND_EMAIL`, `BOOKING_BACKEND_PASSWORD`, `BOOKING_BACKEND_UID` və `GEMINI_API_KEY` hostun məxfi mühit dəyişənlərində saxlanılır. `.env.local`, parol və API açarlarını GitHub-a və ekran görüntülərinə daxil etmə. |
| Açıq API | Sağlamlıq yoxlaması və kataloq məlumatları açıqdır. Randevu yaratmaq və dəyişmək üçün Firebase sessiyası və müvafiq icazə lazımdır. Çatın sorğu ölçüsü və tezliyi məhdudlaşdırılır. |
| Hadisəyə cavab | Açar və ya parol yayılsa, yeni dəyəri yarat, istifadə edən servisləri yenilə və köhnə açarı ləğv et. Canlı servis və Firebase jurnallarını yoxla. Zəifliyi [məxfi GitHub Security Advisory](https://github.com/kazimcannasirov/Tirmo/security/advisories/new) ilə bildir. |

Canlıya çıxmazdan əvvəl hər rol üçün ayrıca test hesabı ilə giriş, çıxış, randevu, sahib paneli və icazəsiz girişin rədd edilməsini yoxla. Təhlükəsizlik siyasəti və sınaq qaydaları [SECURITY.md](SECURITY.md) sənədindədir.
