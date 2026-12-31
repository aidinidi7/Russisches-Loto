// Merkt sich im Browser den Namen, den Raum, in dem dieses Handy gerade ist (code: null = keiner),
// und im Modus "Nur hören" die getippten Zahlen, die noch nicht gerufen wurden.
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

const GUESSES_KEY = "loto.guesses.v1";

/** round: Kennung der Runde. Zahlen aus einer anderen Runde zaehlen nicht mehr. */
export function loadGuesses(round) {
  try {
    const saved = JSON.parse(localStorage.getItem(GUESSES_KEY));
    return saved?.round === round ? saved.numbers : [];
  } catch {
    return [];
  }
}

export function saveGuesses(round, numbers) {
  try {
    localStorage.setItem(GUESSES_KEY, JSON.stringify({ round, numbers }));
  } catch {
    // Ohne Speicher sind sie nur nach einem Neuladen weg.
  }
}
