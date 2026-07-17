function trimTrailingSlash(value) {
  return String(value).replace(/\/+$/, "");
}

function normalizeApiBaseUrl(value) {
  if (value == null) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    if (!["http:", "https:"].includes(u.protocol)) {
      return null;
    }
    return trimTrailingSlash(u.toString());
  } catch {
    return null;
  }
}

function joinApiPath(baseUrl, path) {
  const base = trimTrailingSlash(baseUrl);
  const segment = path.startsWith("/") ? path : `/${path}`;
  return `${base}${segment}`;
}

function deriveBaseFromLegacyUrl(fullUrl) {
  if (!fullUrl) return null;
  try {
    const u = new URL(fullUrl);
    const stripped = u.pathname
      .replace(/\/(health|analyse|users)\/?$/i, "")
      .replace(/\/$/, "");
    u.pathname = stripped || "";
    u.search = "";
    u.hash = "";
    const normalized = trimTrailingSlash(u.toString());
    return normalized.endsWith("/") ? normalized.slice(0, -1) : normalized;
  } catch {
    return null;
  }
}

function resolveApiBaseUrl(app) {
  const direct = normalizeApiBaseUrl(app?.apiBaseUrl);
  if (direct) return direct;

  return (
    deriveBaseFromLegacyUrl(app?.healthApiUrl) ||
    deriveBaseFromLegacyUrl(app?.analyseApiUrl) ||
    deriveBaseFromLegacyUrl(app?.usersApiUrl) ||
    null
  );
}

function buildAppApiEndpoints(app) {
  const base = resolveApiBaseUrl(app);
  if (!base) {
    return {
      base: null,
      health: null,
      analyse: null,
      users: null,
      agents: null,
      agentsOptions: null,
      personas: null,
      personasOptions: null,
      purchases: null,
      workouts: null,
      userWorkouts: null,
      metadataCategories: null,
      tutors: null,
      homeworkImages: null,
      chats: null,
      translations: null,
      logs: null,
      subscriptions: null,
      tracks: null,
      artists: null,
      sleepSessions: null,
      premiumUserIds: null
    };
  }

  return {
    base,
    health: joinApiPath(base, "/health"),
    analyse: joinApiPath(base, "/analyse"),
    users: joinApiPath(base, "/users"),
    premiumUserIds: joinApiPath(base, "/users/premium-ids"),
    homeworkImages: joinApiPath(base, "/homework-images"),
    chats: joinApiPath(base, "/chats"),
    translations: joinApiPath(base, "/translations"),
    logs: joinApiPath(base, "/logs"),
    subscriptions: joinApiPath(base, "/subscriptions"),
    tracks: joinApiPath(base, "/tracks"),
    artists: joinApiPath(base, "/artists"),
    sleepSessions: joinApiPath(base, "/sleep-sessions"),
    tutors: joinApiPath(base, "/tutors"),
    agents: joinApiPath(base, "/agents"),
    agentsOptions: joinApiPath(base, "/agents/options"),
    personas: joinApiPath(base, "/personas"),
    personasOptions: joinApiPath(base, "/personas/options"),
    purchases: joinApiPath(base, "/purchases"),
    workouts: joinApiPath(base, "/workouts"),
    userWorkouts: joinApiPath(base, "/user-workouts"),
    metadataCategories: joinApiPath(base, "/metadata/categories")
  };
}

module.exports = {
  normalizeApiBaseUrl,
  joinApiPath,
  resolveApiBaseUrl,
  buildAppApiEndpoints
};
