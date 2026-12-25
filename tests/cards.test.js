import { CARD_IDS, CARDS } from "../src/cards.js";
import { createRng, shuffle } from "../src/rng.js";
import { equal, ok, test } from "./harness.js";

const numbersOf = (rows) => rows.flat().filter(Boolean);

/** Karte 22 fehlt auf den Fotos, ihre Zahlen stehen rechnerisch fest. */
const MISSING_CARD_22 = [6, 8, 10, 17, 24, 32, 35, 43, 52, 55, 61, 68, 70, 83, 86];

test("Karten: 1 bis 24 ohne die fehlende 22", () => {
  const expected = Array.from({ length: 24 }, (_, i) => String(i + 1)).filter((id) => id !== "22");
  equal([...CARD_IDS].sort((a, b) => a - b), expected);
});

test("Karten: 3 Reihen, 9 Felder, 5 Zahlen pro Reihe", () => {
  for (const id of CARD_IDS) {
    equal(CARDS[id].map((row) => [row.length, row.filter(Boolean).length]), [[9, 5], [9, 5], [9, 5]]);
  }
});

test("Karten: jede Zahl steht in ihrer Zehnerspalte", () => {
  for (const id of CARD_IDS) {
    for (const row of CARDS[id]) {
      row.forEach((n, column) => ok(n === 0 || Math.min(8, Math.floor(n / 10)) === column));
    }
  }
});

test("Karten: im ganzen Satz kommt jede Zahl genau viermal vor", () => {
  const all = [...CARD_IDS.flatMap((id) => numbersOf(CARDS[id])), ...MISSING_CARD_22];
  for (let n = 1; n <= 90; n++) equal([n, all.filter((x) => x === n).length], [n, 4]);
});

test("Mischen: Original bleibt, nichts geht verloren, gleicher Seed gleiche Folge", () => {
  const original = [1, 2, 3, 4, 5, 6, 7, 8];
  const mixed = shuffle(original, createRng(7));
  equal(original, [1, 2, 3, 4, 5, 6, 7, 8]);
  equal([...mixed].sort(), original);
  equal(shuffle(original, createRng(7)), mixed);
});
