# ARCON Club + ARCONNECT — Panel API

İki mobil uygulama (Flutter: `arcon-club`, `original-arconnect`) aynı ARCON web sunucusunu kullanır
(`arconai.net/app`, repo: `arcon-ai-last-version`). Panel API'si orada `api/panel/index.php` dosyasındadır.

| Panel slug  | Uygulama   | Bundle / paket         | Taban URL |
|-------------|------------|------------------------|-----------|
| `arconclub` | ARCON Club | `com.arcon.arconclub`  | `https://arconai.net/app/api/panel/v1/club` |
| `arconnect` | ARCONNECT  | `com.arcon.arconnect`  | `https://arconai.net/app/api/panel/v1/arconnect` |

Panel sayfası ikisi için ortak: `src/public/apps-arcon.html` + `src/public/js/arcon-panel.js`
(`/apps/:id/arconclub`, `/apps/:id/arconnect`).

## Kimlik doğrulama

`X-Panel-Api-Key` (panel ayrıca `Authorization: Bearer` da gönderir). Değer iki tarafta aynıdır:

- ARCON sunucusu: `config.secrets.php` → `'const' => ['ARCON_PANEL_API_KEY' => '...']`
  (boşsa API `503 PANEL_DISABLED` döner)
- Panel: `.env` → `ARCON_PANEL_API_KEY=...` (ya da uygulamaya özel `ARCONCLUB_PANEL_API_KEY` / `ARCONNECT_PANEL_API_KEY`,
  ya da uygulama kaydındaki `panel_api_key`)

## Uçlar (sözleşme v2)

Panel tarafında hepsi `/api/apps/:id/arcon/<yol>` üzerinden geçer (izin listesi `apps.routes.js` → `ARCON_PATH_RE`).
Okuma herkes; yazma (POST/PUT/PATCH/DELETE) yalnızca `SUPER_ADMIN` / `ADMIN`. İstisna: `POST /push` + `dryRun:true` (yalnız sayım).

| Metot  | Yol                    | Açıklama |
|--------|------------------------|----------|
| GET    | `/health`              | `{ok, service, app, contractVersion}` |
| GET    | `/analyse`             | `summary` (DAU/7g/30g, yapışkanlık, giriş, yeni, push, başarısız giriş, benimseme), `daily` 30 gün, `weekly` 12 hafta, `heatmap` (gün×saat), `platforms`, `versions`, `roles`, `topModules`, `minVersion` |
| GET    | `/users`               | `page`, `limit`, `search`, `status=active\|inactive`, `role=<id>`, `platform=ios\|android`, `sort=first\|name\|sessions` |
| GET    | `/users/:id`           | Tam profil: rol, maskeli telefon, oturumlar, cihazlar, 30 gün aktiflik, modül kullanımı, Talk/To-Do/Destek/MAG sayıları, başarısız giriş |
| POST   | `/users/:id/revoke`    | `{sessionId?}` — bu uygulamadaki oturum(lar)ı kapatır |
| GET    | `/roles`               | `[{id, name, appUsers, users}]` |
| GET/PUT| `/version`             | Zorunlu güncelleme (`mobile_app_versions`): `minVersion, minBuild, force, iosStoreUrl, androidStoreUrl, message` |
| GET    | `/external-apps`       | Ayrı mağaza uygulaması olarak açılan modüller (`mobile_external_apps`) |
| PUT    | `/external-apps/:key`  | `{enabled, name, iosScheme, iosBundleId, iosAppId, iosStoreUrl, androidScheme, androidPackage, androidStoreUrl}` |
| GET    | `/push`                | Gönderim geçmişi (`mobile_panel_push_log`) + ulaşılabilir kişi/cihaz |
| POST   | `/push`                | `{target: all\|active7d\|role\|users, roleId?, userIds?, title, body, dryRun?}` — eşzamanlı gönderir (FCM; ARCONNECT iOS'ta APNs) |
| GET    | `/talk`                | ARCONNECT istatistikleri (mesaj içeriği yok, birebir sohbet adı gizli) |
| GET    | `/todo`                | To-Do istatistikleri + ekip görevleri (kişisel görev başlığı yok) |
| GET    | `/helpdesk`            | `status=open\|in_progress\|closed\|active`, `search`, `page` |
| GET/PATCH | `/helpdesk/:id`     | Talep + mesajlar / `{status}` (e-posta gönderilmez) |
| GET    | `/mag`                 | MAG haberleri + okunma / beğeni / kaydetme |
| GET    | `/modules`             | Menü öğeleri + özelleştirmeler (`mobile_module_overrides`) |
| PATCH  | `/modules/:key`        | `{enabled?, sortOrder?, title?, render?, minAppVersion?}` |
| DELETE | `/modules/:key`        | Özelleştirmeleri sil |

Veri: `api_tokens`, `api_devices`, `mobile_activity` (günlük aktiflik; uygulama her açıldığında saatte bir satır,
bu sürümle birikmeye başlar), `module_visits`, `talk_*`, `todo_tasks`, `tickets`, `ak_mag_*`.
Kullanıcı = o uygulamaya en az bir kez giriş yapmış ARCON kullanıcısı. Talk / To-Do / Destek / MAG ARCON genelidir.

## Kurulum

1. ARCON sunucusuna yükle: `api/panel/` klasörünün tamamı (`index.php`, `_*.php`, `.htaccess`), `arcon_mobile_lib.php`, `config.php`.
2. ARCON `config.secrets.php` içine `ARCON_PANEL_API_KEY` ekle (uzun rastgele değer).
3. Panel `.env` içine aynı değeri `ARCON_PANEL_API_KEY=` olarak ekle, paneli yeniden başlat.
4. Uygulama kayıtları: `database/migrations/008_arcon_club_arconnect_apps.sql` (ya da panelden "Uygulama ekle",
   panel tipi ARCON Club / ARCONNECT).

Yerel deneme: ARCON'da `start-local.sh` (router-local.php `/api/panel/v1/...` yolunu tanır).
