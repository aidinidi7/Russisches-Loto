// Raumcode und Einladungslink. Der Code steht hinter dem #, dieser Teil bleibt im Browser.

/** Leicht durchzusagen. Ob der Code frei ist, prueft sync.js. */
export function randomRoomCode() {
  return String(1000 + Math.floor(Math.random() * 9000));
}

export function isRoomCode(code) {
  return /^\d{4}$/.test(code ?? "");
}

export function buildRoomUrl(code, location = window.location) {
  return `${location.origin}${location.pathname}#o=${code}`;
}

/** Liest den Raumcode aus dem #-Teil oder gibt null zurueck. */
export function parseRoomLink(hash) {
  const code = new URLSearchParams(hash.replace(/^#/, "")).get("o");
  return isRoomCode(code) ? code : null;
}
