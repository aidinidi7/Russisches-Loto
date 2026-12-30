// Merkt sich im Browser den Namen und den Raum, in dem dieses Handy gerade ist (code: null = keiner).
const KEY = "loto.online.v1";

export function loadOnline() {
  try {
    const { name = "", code = null } = JSON.parse(localStorage.getItem(KEY)) ?? {};
    return { name, code };
  } catch {
    return { name: "", code: null };
  }
}

export function saveOnline({ name, code }) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ name, code }));
  } catch {
    // Ohne Speicher muss man nach einem Neuladen eben neu beitreten.
  }
}
