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

| Metot  | Yol              | Açıklama |
|--------|------------------|----------|
| GET    | `/health`        | `{ok, service, app, contractVersion}` |
| GET    | `/analyse`       | `summary` (totalUsers, activeUsers, activeUsers7d, activeUsersToday, loginsToday, newUsersToday, pushDevices), `daily` (30 gün: logins, newUsers), `platforms`, `versions`, `minVersion` |
| GET    | `/users`         | `page`, `limit`, `search` (ad / e-posta / id), `status=active\|inactive` → `data` + `pagination` |
| GET    | `/users/:id`     | Kullanıcı + `extras.sessions` (oturumlar) + `extras.devices` (push belirteci dönmez) |
| GET    | `/modules`       | Uygulamanın menü öğeleri + özelleştirmeler (`mobile_module_overrides`) |
| PATCH  | `/modules/:key`  | `{enabled?, sortOrder?, title?, render?: "native"\|"webview", minAppVersion?}` — `null`/boş = varsayılana dön |
| DELETE | `/modules/:key`  | Öğedeki tüm özelleştirmeleri sil |

Veri kaynakları: `api_tokens` (uygulama oturumları, `app` = `club`/`arconnect`), `api_devices` (push cihazları),
`mobile_module_overrides`. Kullanıcı = o uygulamaya en az bir kez giriş yapmış ARCON kullanıcısı.
Modül değişiklikleri mobil `api/v1/modules` yanıtına doğrudan yansır (uygulama ~5 dk önbellekler).

Panel tarafında modül yazma işlemleri yalnızca `SUPER_ADMIN` / `ADMIN` içindir.

## Kurulum

1. ARCON sunucusuna yükle: `api/panel/index.php`, `api/panel/.htaccess`, `arcon_mobile_lib.php`, `config.php`.
2. ARCON `config.secrets.php` içine `ARCON_PANEL_API_KEY` ekle (uzun rastgele değer).
3. Panel `.env` içine aynı değeri `ARCON_PANEL_API_KEY=` olarak ekle, paneli yeniden başlat.
4. Uygulama kayıtları: `database/migrations/008_arcon_club_arconnect_apps.sql` (ya da panelden "Uygulama ekle",
   panel tipi ARCON Club / ARCONNECT).

Yerel deneme: ARCON'da `start-local.sh` (router-local.php `/api/panel/v1/...` yolunu tanır).
