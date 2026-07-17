const env = require("../config/env");

function resolvePanelApiKey(app) {
  const fromApp = app?.panelApiKey?.trim();
  if (fromApp) return fromApp;

  if (app?.panelSlug === "friendify" && env.friendifyPanelApiKey) {
    return env.friendifyPanelApiKey;
  }

  if (app?.panelSlug === "mindcoach" && env.mindcoachPanelApiKey) {
    return env.mindcoachPanelApiKey;
  }

  if (app?.panelSlug === "chatface" && env.chatfacePanelApiKey) {
    return env.chatfacePanelApiKey;
  }

  if (app?.panelSlug === "slim30" && env.slim30PanelApiKey) {
    return env.slim30PanelApiKey;
  }

  if (app?.panelSlug === "sixpack30" && env.sixpack30PanelApiKey) {
    return env.sixpack30PanelApiKey;
  }

  if (app?.panelSlug === "breathpath" && env.breathpathPanelApiKey) {
    return env.breathpathPanelApiKey;
  }

  if (app?.panelSlug === "yogiface" && env.yogifacePanelApiKey) {
    return env.yogifacePanelApiKey;
  }

  if (app?.panelSlug === "lingolabuddy" && env.lingolabuddyPanelApiKey) {
    return env.lingolabuddyPanelApiKey;
  }

  if (app?.panelSlug === "live-lingola" && env.liveLingolaPanelApiKey) {
    return env.liveLingolaPanelApiKey;
  }

  if (app?.panelSlug === "homeworksnap" && env.homeworksnapPanelApiKey) {
    return env.homeworksnapPanelApiKey;
  }

  if (app?.panelSlug === "aulix" && env.aulixPanelApiKey) {
    return env.aulixPanelApiKey;
  }

  if (app?.panelSlug === "nightflow" && env.nightflowPanelApiKey) {
    return env.nightflowPanelApiKey;
  }

  return null;
}

function buildPanelHeaders(app) {
  const key = resolvePanelApiKey(app);
  if (!key) return {};

  if (app?.panelSlug === "chatface" || app?.panelSlug === "slim30") {
    return { "X-Panel-Key": key };
  }

  const headers = { "x-panel-api-key": key };
  if (
    app?.panelSlug === "mindcoach" ||
    app?.panelSlug === "sixpack30" ||
    app?.panelSlug === "breathpath" ||
    app?.panelSlug === "yogiface" ||
    app?.panelSlug === "lingolabuddy" ||
    app?.panelSlug === "live-lingola" ||
    app?.panelSlug === "homeworksnap" ||
    app?.panelSlug === "aulix" ||
    app?.panelSlug === "nightflow"
  ) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

module.exports = {
  resolvePanelApiKey,
  buildPanelHeaders
};
