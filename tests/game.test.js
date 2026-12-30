import {
  coveredNumbers, createGame, drawNumber, evaluate, maxCardsEach, missingInRow, nextCaller, takeOverCalling,
} from "../src/game.js";
import { CARDS } from "../src/cards.js";
import { createRng } from "../src/rng.js";
import { equal, ok, test, throws } from "./harness.js";

const row = (id, r) => CARDS[id][r].filter(Boolean);
const [TOP, MIDDLE, BOTTOM] = [0, 1, 2];

/** Laufende Runde mit festen Karten. c ruft, alle Einsaetze sind schon bezahlt. */
function running(hands, overrides = {}) {
  const stake = overrides.stake ?? 50;
  const balances = Object.fromEntries(Object.entries(hands).map(([uid, ids]) => [uid, -ids.length * stake]));
  const pot = -Object.values(balances).reduce((a, b) => a + b, 0);
  return {
    round: 1, mode: "rows", stake, callerUid: "c", hands, tops: [], pot, balances, result: null, ...overrides,
  };
}
const HANDS = { a: ["18"], b: ["9"], c: ["3"] };
const sum = (game) => game.pot + Object.values(game.balances).reduce((x, y) => x + y, 0);

// ---------- Rundenbeginn ----------
const roster = (count, cards = 2) => Array.from({ length: count }, (_, i) => ({ uid: `p${i}`, cards }));
const start = (options) => createGame({
  round: 1, roster: roster(3), callerUid: "p0", mode: "rows", stake: 50, pot: 0, balances: {}, ...options,
}, createRng(1));

test("Beginn: alle zahlen pro Karte, auch wer ruft", () => {
  const game = start({ roster: [{ uid: "p0", cards: 1 }, { uid: "p1", cards: 3 }] });
  equal([game.balances, game.pot], [{ p0: -50, p1: -150 }, 200]);
});
test("Beginn: Topf und Stände aus der letzten Runde bleiben, auch von Gegangenen", () => {
  const game = start({ pot: 70, balances: { p0: 30, weg: -100 } });
  equal([game.balances, game.pot], [{ p0: -70, p1: -100, p2: -100, weg: -100 }, 370]);
});
test("Beginn: keine Karte doppelt", () => {
  const dealt = Object.values(start({ roster: roster(10, 2) }).hands).flat();
  equal([dealt.length, new Set(dealt).size], [20, 20]);
});
test("Beginn: mehr Karten als vorhanden geht nicht", () => throws(() => start({ roster: roster(4, 6) }), "cards"));
test("Beginn: 0 oder 7 Karten gehen nicht", () => {
  throws(() => start({ roster: roster(2, 0) }), "cards");
  throws(() => start({ roster: roster(2, 7) }), "cards");
});
test("Beginn: 1 oder 11 Personen gehen nicht", () => {
  throws(() => start({ roster: roster(1) }), "players");
  throws(() => start({ roster: roster(11, 1) }), "players");
});
test("Beginn: wer ruft, muss mitspielen", () => throws(() => start({ callerUid: "fremd" }), "players"));
test("Beginn: eine Kasse, die nicht aufgeht, fällt auf", () => throws(() => start({ pot: 10 }), "money"));

// ---------- Obere Reihe ----------
test("Oben voll: die anderen legen pro Karte nach, man selbst nicht", () => {
  const { game, events } = evaluate(running({ a: ["18"], b: ["9", "15"], c: ["3"] }), row("18", TOP), { a: row("18", TOP) });
  equal(game.balances, { a: -50, b: -200, c: -100 });
  equal([game.pot, events], [350, [{ type: "top", winners: ["a"], each: 50 }]]);
  equal(game.result, null);
});
test("Oben voll: nochmal auswerten ändert nichts", () => {
  const args = [row("18", TOP), { a: row("18", TOP) }];
  const first = evaluate(running(HANDS), ...args).game;
  const second = evaluate(first, ...args);
  ok(second.game === first);
  equal(second.events, []);
});
test("Oben voll: die nächste Karte lässt wieder nachlegen", () => {
  const first = evaluate(running(HANDS), row("18", TOP), { a: row("18", TOP) }).game;
  const drawn = [...row("18", TOP), ...row("9", TOP)];
  const { game } = evaluate(first, drawn, { a: row("18", TOP), b: row("9", TOP) });
  equal(game.balances, { a: -100, b: -100, c: -150 });
});
test("Wer ruft, muss nicht tippen", () => {
  equal(evaluate(running(HANDS), row("3", TOP), {}).events, [{ type: "top", winners: ["c"], each: 50 }]);
});

// ---------- Mitte, unten, ganze Karte ----------
test("Mitte voll: halber Topf, Rest bleibt, Runde vorbei", () => {
  const { game } = evaluate(running(HANDS), row("18", MIDDLE), { a: row("18", MIDDLE) });
  equal([game.pot, game.balances.a, game.result], [75, 25, { type: "middle", winners: ["a"], each: 75 }]);
});
test("Unten voll: ganzer Topf", () => {
  const { game } = evaluate(running(HANDS), row("18", BOTTOM), { a: row("18", BOTTOM) });
  equal([game.pot, game.balances.a, game.result.type], [0, 100, "bottom"]);
});
test("Nach dem Ende ändert sich nichts mehr", () => {
  const over = evaluate(running(HANDS), row("18", BOTTOM), { a: row("18", BOTTOM) }).game;
  const drawn = [...row("18", BOTTOM), ...row("9", BOTTOM)];
  const later = evaluate(over, drawn, { b: row("9", BOTTOM) });
  ok(later.game === over);
});
test("Ganze Karte: Reihen zählen nicht, die volle Karte gewinnt alles", () => {
  const twoRows = [...row("18", TOP), ...row("18", MIDDLE)];
  const halfway = evaluate(running(HANDS, { mode: "full" }), twoRows, { a: twoRows });
  equal([halfway.events, halfway.game.result], [[], null]);
  const all = [...twoRows, ...row("18", BOTTOM)];
  equal(evaluate(halfway.game, all, { a: all }).game.result, { type: "full", winners: ["a"], each: 150 });
});

// ---------- Gleichzeitig und uebersehen ----------
test("Gleiche Zahl, einer tippt später: Gewinn wird geteilt", () => {
  // 37 steht in der Mitte von Karte 9 und Karte 15
  const drawn = [...row("9", MIDDLE), ...row("15", MIDDLE)].filter((n) => n !== 37).concat(37);
  const marks = { a: row("9", MIDDLE), b: row("15", MIDDLE).filter((n) => n !== 37) };
  const { game } = evaluate(running({ a: ["9"], b: ["15"], c: ["18"] }), drawn, marks);
  equal(game.result, { type: "middle", winners: ["a", "b"], each: 37 });
  equal([game.pot, sum(game)], [76, 0]);
});
test("Gleiche Zahl oben: beide müssen nicht nachlegen, auch nicht später", () => {
  // 24 steht oben auf Karte 3 und Karte 15
  const drawn = [...row("3", TOP), ...row("15", TOP)].filter((n) => n !== 24).concat(24);
  const early = { a: row("3", TOP), b: row("15", TOP).filter((n) => n !== 24) };
  const first = evaluate(running({ a: ["3"], b: ["15"], c: ["18"] }), drawn, early).game;
  equal(first.balances, { a: -50, b: -50, c: -100 });
  const second = evaluate(first, drawn, { ...early, b: row("15", TOP) });
  ok(second.game === first);
});
test("Übersehene ältere Zahl zählt nicht als gleichzeitig, aber sobald sie getippt ist", () => {
  const drawn = [...row("9", TOP), 1];
  const missed = row("9", TOP).slice(1);
  const before = evaluate(running(HANDS), drawn, { b: missed });
  equal(before.events, []);
  equal(evaluate(before.game, drawn, { b: row("9", TOP) }).events, [{ type: "top", winners: ["b"], each: 50 }]);
});
test("Markierte Zahlen, die nicht gerufen sind, zählen nicht", () => {
  equal(evaluate(running(HANDS), row("18", TOP).slice(1), { a: row("18", TOP) }).events, []);
});
test("Mitte und unten mit derselben Zahl: erst die Hälfte, dann der Rest", () => {
  // 42 steht unten auf Karte 18 und in der Mitte von Karte 15
  const drawn = [...row("18", BOTTOM), ...row("15", MIDDLE)].filter((n) => n !== 42).concat(42);
  const { game, events } = evaluate(running({ a: ["18"], b: ["15"], c: ["3"] }), drawn, { a: drawn, b: drawn });
  equal(events, [{ type: "middle", winners: ["b"], each: 75 }, { type: "bottom", winners: ["a"], each: 75 }]);
  equal([game.pot, game.balances], [0, { a: 25, b: 25, c: -50 }]);
});
test("Mitte und unten mit derselben Zahl: zählt auch, wenn die Mitte noch nicht getippt ist", () => {
  // Wer ruft, hat unten sofort voll. Das darf der anderen Person den halben Topf nicht wegnehmen.
  const drawn = [...row("18", BOTTOM), ...row("15", MIDDLE)].filter((n) => n !== 42).concat(42);
  const game = running({ a: ["18"], b: ["15"] }, { callerUid: "a" });
  const { events, game: next } = evaluate(game, drawn, { b: row("15", MIDDLE).filter((n) => n !== 42) });
  equal(events.map(({ type, winners }) => [type, winners]), [["middle", ["b"]], ["bottom", ["a"]]]);
  equal([next.pot, sum(next)], [0, 0]);
});
test("Runde endet: oben mit derselben Zahl lässt vorher noch nachlegen", () => {
  // 42 steht unten auf Karte 18, oben auf der gesuchten Karte
  const id = Object.keys(CARDS).find((key) => key !== "18" && row(key, TOP).some((n) => row("18", BOTTOM).includes(n)));
  const last = row(id, TOP).find((n) => row("18", BOTTOM).includes(n));
  const drawn = [...new Set([...row("18", BOTTOM), ...row(id, TOP)])].filter((n) => n !== last).concat(last);
  const game = running({ a: ["18"], b: [id] }, { callerUid: "a" });
  const { events } = evaluate(game, drawn, { b: drawn.slice(0, -1) });
  equal(events.map(({ type, winners }) => [type, winners]), [["top", ["b"]], ["bottom", ["a"]]]);
});
test("Ungerade Cents bleiben im Topf", () => {
  const drawn = [...row("9", MIDDLE), ...row("15", MIDDLE)].filter((n) => n !== 37).concat(37);
  const game = running({ a: ["9"], b: ["15"], c: ["18"] }, { pot: 7, balances: { a: -7, b: 0, c: 0 } });
  const after = evaluate(game, drawn, { a: drawn, b: drawn }).game;
  equal([after.pot, after.balances], [5, { a: -6, b: 1, c: 0 }]);
});
test("Firebase lässt leere Listen weg: Auswertung läuft trotzdem", () => {
  const { tops, result, ...stored } = running(HANDS);
  equal(evaluate(stored, undefined, undefined).events, []);
  equal(evaluate(stored, row("18", TOP), { a: row("18", TOP) }).game.tops, ["18"]);
});
test("Auswerten verändert den alten Stand nicht", () => {
  const before = running(HANDS);
  const copy = structuredClone(before);
  evaluate(before, row("18", TOP), { a: row("18", TOP) });
  equal(before, copy);
});

// ---------- Echte Steine ----------
test("Echte Steine: auch wer zieht, deckt selbst ab", () => {
  const game = running(HANDS);
  equal([...coveredNumbers(game, "c", [5, 6], { c: [6] }, true)], [6]);
  equal([...coveredNumbers({ ...game, autoCover: ["b"] }, "b", [5, 6], {}, true)], []);
  equal(evaluate(game, row("3", BOTTOM), { a: row("3", BOTTOM) }, true).events, []);
  equal(evaluate(game, row("3", BOTTOM), { c: row("3", BOTTOM) }, true).game.result, { type: "bottom", winners: ["c"], each: 150 });
});
test("Echte Steine: wem nur noch der Tipp auf dieselbe Zahl fehlt, der gewinnt mit", () => {
  // Karte 9 und 15 haben in der Mitte beide die 37.
  const taps = [...row("9", MIDDLE), ...row("15", MIDDLE)].filter((n) => n !== 37).concat(37);
  const game = running({ a: ["9"], b: ["15"], c: ["18"] });
  equal(evaluate(game, taps, { a: taps, b: taps.slice(0, -1) }, true).game.result.winners, ["a", "b"]);
});

// ---------- Rufen ----------
test("Ziehen: 90 verschiedene Zahlen, danach keine mehr", () => {
  const [rand, drawn] = [createRng(3), []];
  for (let i = 0; i < 90; i++) drawn.push(drawNumber(drawn, rand));
  equal([...drawn].sort((a, b) => a - b), Array.from({ length: 90 }, (_, i) => i + 1));
  equal(drawNumber(drawn, rand), null);
});
test("Rufen geht reihum", () => {
  const uids = ["a", "b", "c"];
  equal([undefined, "a", "c", "weg"].map((last) => nextCaller(uids, last)), ["a", "b", "a", "a"]);
});

test("Rufen übernehmen: Karten der ausgefallenen Person decken sich weiter selbst ab", () => {
  const game = takeOverCalling(running(HANDS), "a");
  equal(game.callerUid, "a");
  equal(["a", "b", "c"].map((uid) => coveredNumbers(game, uid, [5, 6], {}).size), [2, 0, 2]);
  equal(evaluate(game, row("3", TOP), {}).events, [{ type: "top", winners: ["c"], each: 50 }]);
});
test("Rufen übernehmen: nur wer mitspielt", () => throws(() => takeOverCalling(running(HANDS), "fremd"), "players"));

// ---------- Hilfen fuer die Anzeige ----------
test("Karten pro Person: höchstens 6 und nie mehr als vorhanden", () => {
  equal([2, 3, 5, 10].map(maxCardsEach), [6, 6, 4, 2]);
});
test("Abgedeckt: wer ruft hat alles, andere nur Getipptes", () => {
  const game = running(HANDS);
  equal([...coveredNumbers(game, "c", [5, 6], {})], [5, 6]);
  equal([...coveredNumbers(game, "a", [5, 6], { a: [6, 80] })], [6]);
});
test("Was in einer Reihe noch fehlt", () => equal(missingInRow("18", TOP, new Set([7, 30, 56])), [79, 83]));
