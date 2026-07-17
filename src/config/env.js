const dotenv = require("dotenv");

dotenv.config();

const env = {
  port: Number(process.env.PORT || 4000),
  host: process.env.HOST || "0.0.0.0",
  publicUrl: (process.env.APP_URL || "").replace(/\/$/, ""),
  nodeEnv: process.env.NODE_ENV || "development",
  db: {
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    name: process.env.DB_NAME || "app_panel"
  },
  jwt: {
    secret: process.env.JWT_SECRET || "change_this_secret",
    expiresIn: process.env.JWT_EXPIRES_IN || "1d"
  },
  superAdmin: {
    name: process.env.SUPER_ADMIN_NAME || "Super Admin",
    email: process.env.SUPER_ADMIN_EMAIL || "superadmin@app-panel.local",
    password: process.env.SUPER_ADMIN_PASSWORD || "Admin123!"
  },
  /** Friendify /panel/v1 — uygulama kaydinda panel_api_key yoksa kullanilir */
  friendifyPanelApiKey: process.env.FRIENDIFY_PANEL_API_KEY || "",
  mindcoachPanelApiKey: process.env.MINDCOACH_PANEL_API_KEY || "",
  chatfacePanelApiKey: process.env.CHATFACE_PANEL_API_KEY || "",
  slim30PanelApiKey: process.env.SLIM30_PANEL_API_KEY || "",
  sixpack30PanelApiKey: process.env.SIXPACK30_PANEL_API_KEY || "",
  breathpathPanelApiKey: process.env.BREATHPATH_PANEL_API_KEY || "",
  yogifacePanelApiKey: process.env.YOGIFACE_PANEL_API_KEY || "",
  lingolabuddyPanelApiKey: process.env.LINGOLABUDDY_PANEL_API_KEY || "",
  liveLingolaPanelApiKey: process.env.LIVE_LINGOLA_PANEL_API_KEY || "",
  homeworksnapPanelApiKey: process.env.HOMEWORKSNAP_PANEL_API_KEY || "",
  aulixPanelApiKey: process.env.AULIX_PANEL_API_KEY || "",
  nightflowPanelApiKey: process.env.NIGHTFLOW_PANEL_API_KEY || "",
  /** RevenueCat REST API v2 — app bazli key, yoksa global key fallback */
  friendifyRevenuecatApiKey: process.env.FRIENDIFY_REVENUECAT_API_KEY || "",
  mindcoachRevenuecatApiKey: process.env.MINDCOACH_REVENUECAT_API_KEY || "",
  chatfaceRevenuecatApiKey: process.env.CHATFACE_REVENUECAT_API_KEY || "",
  slim30RevenuecatApiKey: process.env.SLIM30_REVENUECAT_API_KEY || "",
  sixpack30RevenuecatApiKey: process.env.SIXPACK30_REVENUECAT_API_KEY || "",
  breathpathRevenuecatApiKey: process.env.BREATHPATH_REVENUECAT_API_KEY || "",
  yogifaceRevenuecatApiKey: process.env.YOGIFACE_REVENUECAT_API_KEY || "",
  lingolabuddyRevenuecatApiKey: process.env.LINGOLABUDDY_REVENUECAT_API_KEY || "",
  liveLingolaRevenuecatApiKey: process.env.LIVE_LINGOLA_REVENUECAT_API_KEY || "",
  homeworksnapRevenuecatApiKey: process.env.HOMEWORKSNAP_REVENUECAT_API_KEY || "",
  aulixRevenuecatApiKey: process.env.AULIX_REVENUECAT_API_KEY || "",
  nightflowRevenuecatApiKey: process.env.NIGHTFLOW_REVENUECAT_API_KEY || "",
  revenuecatApiKey: process.env.REVENUECAT_API_KEY || "",
  revenuecatDefaultCurrency: process.env.REVENUECAT_CURRENCY || "USD",
  friendifyRevenuecatProjectId: process.env.FRIENDIFY_REVENUECAT_PROJECT_ID || "",
  mindcoachRevenuecatProjectId: process.env.MINDCOACH_REVENUECAT_PROJECT_ID || "",
  chatfaceRevenuecatProjectId: process.env.CHATFACE_REVENUECAT_PROJECT_ID || "",
  slim30RevenuecatProjectId: process.env.SLIM30_REVENUECAT_PROJECT_ID || "",
  sixpack30RevenuecatProjectId: process.env.SIXPACK30_REVENUECAT_PROJECT_ID || "",
  breathpathRevenuecatProjectId: process.env.BREATHPATH_REVENUECAT_PROJECT_ID || "",
  yogifaceRevenuecatProjectId: process.env.YOGIFACE_REVENUECAT_PROJECT_ID || "",
  lingolabuddyRevenuecatProjectId: process.env.LINGOLABUDDY_REVENUECAT_PROJECT_ID || "",
  liveLingolaRevenuecatProjectId: process.env.LIVE_LINGOLA_REVENUECAT_PROJECT_ID || "",
  homeworksnapRevenuecatProjectId: process.env.HOMEWORKSNAP_REVENUECAT_PROJECT_ID || "",
  aulixRevenuecatProjectId: process.env.AULIX_REVENUECAT_PROJECT_ID || "",
  nightflowRevenuecatProjectId: process.env.NIGHTFLOW_REVENUECAT_PROJECT_ID || "",
  /** true iken RC istekleri ve satın alım feed detayli loglanir */
  revenuecatDebug:
    process.env.REVENUECAT_DEBUG === "true" || process.env.REVENUECAT_DEBUG === "1",
  /** false iken giris dogrudan tamamlanir (test icin) */
  loginEmailVerification:
    process.env.LOGIN_EMAIL_VERIFICATION !== "false" &&
    process.env.LOGIN_EMAIL_VERIFICATION !== "0",
  smtp: {
    host: process.env.SMTP_HOST || "",
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
    from: process.env.SMTP_FROM || process.env.SMTP_USER || "noreply@app-panel.local",
    fromName: process.env.SMTP_FROM_NAME || "App Panel"
  }
};

module.exports = env;
