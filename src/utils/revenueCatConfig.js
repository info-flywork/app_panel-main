const env = require("../config/env");

function normalizeProjectId(value) {
  if (value == null) return null;
  const trimmed = String(value).trim();
  return trimmed.length ? trimmed : null;
}

function resolveRevenueCatProjectId(app) {
  const fromApp = normalizeProjectId(app?.revenuecatProjectId);
  if (fromApp) return fromApp;

  const slug = app?.panelSlug;
  if (slug === "friendify" && env.friendifyRevenuecatProjectId) {
    return env.friendifyRevenuecatProjectId;
  }
  if (slug === "mindcoach" && env.mindcoachRevenuecatProjectId) {
    return env.mindcoachRevenuecatProjectId;
  }
  if (slug === "chatface" && env.chatfaceRevenuecatProjectId) {
    return env.chatfaceRevenuecatProjectId;
  }
  if (slug === "slim30" && env.slim30RevenuecatProjectId) {
    return env.slim30RevenuecatProjectId;
  }
  if (slug === "sixpack30" && env.sixpack30RevenuecatProjectId) {
    return env.sixpack30RevenuecatProjectId;
  }
  if (slug === "breathpath" && env.breathpathRevenuecatProjectId) {
    return env.breathpathRevenuecatProjectId;
  }
  if (slug === "yogiface" && env.yogifaceRevenuecatProjectId) {
    return env.yogifaceRevenuecatProjectId;
  }
  if (slug === "lingolabuddy" && env.lingolabuddyRevenuecatProjectId) {
    return env.lingolabuddyRevenuecatProjectId;
  }
  if (slug === "live-lingola" && env.liveLingolaRevenuecatProjectId) {
    return env.liveLingolaRevenuecatProjectId;
  }
  if (slug === "homeworksnap" && env.homeworksnapRevenuecatProjectId) {
    return env.homeworksnapRevenuecatProjectId;
  }
  if (slug === "aulix" && env.aulixRevenuecatProjectId) {
    return env.aulixRevenuecatProjectId;
  }
  if (slug === "nightflow" && env.nightflowRevenuecatProjectId) {
    return env.nightflowRevenuecatProjectId;
  }

  return null;
}

function resolveRevenueCatApiKey(app) {
  const slug = app?.panelSlug;
  if (slug === "friendify" && env.friendifyRevenuecatApiKey) {
    return env.friendifyRevenuecatApiKey;
  }
  if (slug === "mindcoach" && env.mindcoachRevenuecatApiKey) {
    return env.mindcoachRevenuecatApiKey;
  }
  if (slug === "chatface" && env.chatfaceRevenuecatApiKey) {
    return env.chatfaceRevenuecatApiKey;
  }
  if (slug === "slim30" && env.slim30RevenuecatApiKey) {
    return env.slim30RevenuecatApiKey;
  }
  if (slug === "sixpack30" && env.sixpack30RevenuecatApiKey) {
    return env.sixpack30RevenuecatApiKey;
  }
  if (slug === "breathpath" && env.breathpathRevenuecatApiKey) {
    return env.breathpathRevenuecatApiKey;
  }
  if (slug === "yogiface" && env.yogifaceRevenuecatApiKey) {
    return env.yogifaceRevenuecatApiKey;
  }
  if (slug === "lingolabuddy" && env.lingolabuddyRevenuecatApiKey) {
    return env.lingolabuddyRevenuecatApiKey;
  }
  if (slug === "live-lingola" && env.liveLingolaRevenuecatApiKey) {
    return env.liveLingolaRevenuecatApiKey;
  }
  if (slug === "homeworksnap" && env.homeworksnapRevenuecatApiKey) {
    return env.homeworksnapRevenuecatApiKey;
  }
  if (slug === "aulix" && env.aulixRevenuecatApiKey) {
    return env.aulixRevenuecatApiKey;
  }
  if (slug === "nightflow" && env.nightflowRevenuecatApiKey) {
    return env.nightflowRevenuecatApiKey;
  }

  const key = env.revenuecatApiKey?.trim();
  return key || null;
}

function hasRevenueCatConfig(app) {
  return Boolean(resolveRevenueCatApiKey(app) && resolveRevenueCatProjectId(app));
}

module.exports = {
  resolveRevenueCatProjectId,
  resolveRevenueCatApiKey,
  hasRevenueCatConfig
};
