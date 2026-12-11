-- ARCON Club ve ARCONNECT uygulamalarını panele ekler (ikisi de ARCON sunucusunu kullanır).
-- API anahtarı burada tutulmaz: .env → ARCON_PANEL_API_KEY (ARCON config.secrets.php ile aynı değer).
-- Zaten varsa (aynı bundle_id) dokunmaz.
USE app_panel;

INSERT IGNORE INTO applications
  (app_name, bundle_id, icon_url, api_base_url, panel_slug, latest_version, status)
VALUES
  ('ARCON Club', 'com.arcon.arconclub', '/assets/app-icons/arconclub.png',
   'https://arconai.net/app/api/panel/v1/club', 'arconclub', '1.0.5', 'READY'),
  ('ARCONNECT', 'com.arcon.arconnect', '/assets/app-icons/arconnect.png',
   'https://arconai.net/app/api/panel/v1/arconnect', 'arconnect', '1.0.13', 'READY');
