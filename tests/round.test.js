import { CARDS } from "../src/cards.js";
import { packEntry, packGame, unpackDrawn, unpackMarks, unpackRoom } from "../src/pack.js";
import { createRng } from "../src/rng.js";
import { DEFAULT_SETTINGS, lobbyState } from "../src/room.js";
import { almostDone, canUncover, finishedBy, judge, misheard, startRound, takeOver, tapOrder } from "../src/round.js";
import { topText, winList, winText } from "../src/texts.js";
import { equal, ok, test } from "./harness.js";

const NAMES = { a: "Lena", b: "Viktor", c: "Oma" };
const row = (cardId, index) => CARDS[cardId][index].filter((n) => n !== 0);
const sum = ({ pot, balances }) => pot + Object.values(balances).reduce((x, y) => x + y, 0);

function room({ settings = {}, cards, game = {} } = {}) {
  return {
    hostUid: "a",
    settings: { ...DEFAULT_SETTINGS, ...settings },
    players: Object.fromEntries(Object.entries(NAMES).map(([uid, name], i) => [uid, { name, joinedAt: i, online: true }])),
    ...(cards && { cards }),
    game: { phase: "lobby", round: 0, ...game },
  };
}
/** Laufende Runde mit festen Karten: a ruft, b hat Karte 1, c hat Karte 2. */
const playing = (extra = {}) => ({
  phase: "playing", round: 3, mode: "rows", stake: 50, callerUid: "a", hands: { a: [4], b: [1], c: [2] },
  tops: [], pot: 150, balances: { a: -50, b: -50, c: -50 }, names: NAMES, result: null, ...extra,
});

test("Runde starten: Karten, Einsatz, Namen und Protokoll", () => {
  const { game, entries } = startRound(room({ cards: { c: 1 } }), ["a", "b", "c"], createRng(1));
  equal([game.phase, game.round, game.callerUid, game.pot], ["playing", 1, "a", 250]);
  equal(game.balances, { a: -100, b: -100, c: -50 });
  equal([game.names, game.hands.c.length], [NAMES, 1]);
  equal(entries, [{ type: "start", round: 1, uids: ["a"], each: 50, pot: 250 }]);
});
test("Runde starten: Rest im Topf und alte Stände bleiben, auch von Leuten, die weg sind", () => {
  const game = { round: 1, callerUid: "a", pot: 60, balances: { a: 40, z: -100 }, names: { z: "Papa" } };
  const next = startRound(room({ settings: { mode: "full" }, game }), ["a", "b", "c"], createRng(1)).game;
  equal([next.pot, next.balances.z, next.names.z, next.stake, next.callerUid], [660, -100, "Papa", 100, "b"]);
  equal(sum(next), 0);
});
test("Runde starten: wer fehlt, bekommt keine Karten und ruft nicht", () => {
  const { game } = startRound(room({ settings: { nextCaller: "b" } }), ["a", "c"], createRng(1));
  equal([Object.keys(game.hands), game.callerUid], [["a", "c"], "a"]);
});
test("Runde starten: fehlt, wer zuletzt gerufen hat, geht es trotzdem dahinter weiter", () => {
  const game = { round: 1, callerUid: "b", pot: 0, balances: {} };
  equal(startRound(room({ game }), ["a", "c"], createRng(1)).game.callerUid, "c");
});

test("Auswerten: ohne volle Reihe passiert nichts", () => equal(judge(playing(), [5, 6], { b: [5] }), null));
test("Auswerten: nach dem Ende passiert nichts mehr", () => {
  equal(judge(playing({ phase: "over" }), row(1, 2), { b: row(1, 2) }), null);
});
test("Auswerten: oben voll, die Runde läuft weiter", () => {
  const { game, entries } = judge(playing(), row(1, 0), { b: row(1, 0) });
  equal([game.phase, game.pot, game.balances], ["playing", 250, { a: -100, b: -50, c: -100 }]);
  equal(entries, [{ type: "top", round: 3, uids: ["b"], each: 50, pot: 250 }]);
});
test("Auswerten: noch einmal mit denselben Zahlen zahlt nichts doppelt", () => {
  const { game } = judge(playing(), row(1, 0), { b: row(1, 0) });
  const again = unpackRoom({ ...room(), game: JSON.parse(JSON.stringify(packGame(game))) }).game;
  equal(judge(again, row(1, 0), { b: row(1, 0) }), null);
});
test("Auswerten: unten voll beendet die Runde", () => {
  const { game, entries } = judge(playing(), row(1, 2), { b: row(1, 2) });
  equal([game.phase, game.pot, game.balances.b, game.result.type], ["over", 0, 100, "bottom"]);
  equal([entries.length, sum(game)], [1, 0]);
});
test("Auswerten: Mitte und unten mit derselben Zahl stehen beide im Protokoll", () => {
  const drawn = [...row(1, 1), ...row(1, 2)];
  const { game, entries } = judge(playing(), drawn, { b: drawn });
  equal(entries.map(({ type, each }) => [type, each]), [["middle", 75], ["bottom", 75]]);
  equal([game.phase, sum(game)], ["over", 0]);
});

test("Auswerten: oben und Mitte mit derselben Zahl, der Topf stimmt nach jedem Schritt", () => {
  const drawn = [...row(1, 0), ...row(1, 1)];
  const { game, entries } = judge(playing(), drawn, { b: drawn });
  equal(entries.map(({ type, pot }) => [type, pot]), [["top", 250], ["middle", 125]]);
  equal([game.pot, sum(game)], [125, 0]);
});

test("Rufen übernehmen: danach geht es nach der ersten Person weiter", () => {
  const before = room({ game: playing({ callerUid: "b", autoCover: [] }) });
  const { game, nextCaller } = takeOver(before, "a");
  equal([game.callerUid, game.autoCover, nextCaller], ["a", ["b"], "c"]);
});
test("Rufen übernehmen: eine Wahl des Hosts bleibt", () => {
  const before = room({ settings: { nextCaller: "b" }, game: playing({ callerUid: "b" }) });
  equal(takeOver(before, "a").nextCaller, "b");
});

test("Fast voll: nur nach eigenen Kreuzen, Mitte und unten zuerst", () => {
  const [last, ...rest] = row(1, 1);
  equal(almostDone(playing(), "b", new Set(rest)), [{ cardId: 1, row: 1, number: last }]);
  const [top, ...others] = row(1, 0);
  equal(almostDone(playing(), "b", new Set(others)), [{ cardId: 1, row: 0, number: top }]);
  equal(almostDone(playing(), "b", new Set([...others, ...rest])).map((goal) => goal.row), [1, 0]);
  equal(almostDone(playing(), "b", new Set()), []);
  equal(almostDone(playing(), "fremd", new Set()), []);
});
test("Fast voll: obere Reihe, die schon gezählt hat, wird nicht noch einmal gemeldet", () => {
  equal(almostDone(playing({ tops: [1] }), "b", new Set(row(1, 0).slice(1))), []);
});
test("Echte Steine: zuletzt getippte Zahl steht hinten", () => {
  equal(tapOrder([], {}, { a: [3, 8] }), [3, 8]);
  equal(tapOrder([3, 8], { a: [3, 8] }, { a: [3, 8], b: [3] }), [8, 3]);
  equal(tapOrder([8, 3], { a: [3, 8], b: [3] }, { a: [3], b: [3] }), [3]);
  equal(tapOrder([3], { a: [3] }, { b: [3] }), [3]);
  equal(tapOrder([3], { a: [3] }, {}), []);
});
test("Echte Steine: auswerten, auch die Person, die zieht, muss tippen", () => {
  equal(judge(playing(), row(4, 2), { b: [5] }, true), null);
  equal(judge(playing(), row(4, 2), { a: row(4, 2) }, true).game.result.winners, ["a"]);
});
test("Echte Steine: Welche Reihe macht dieser Tipp voll?", () => {
  const [last, ...rest] = row(1, 1);
  equal(finishedBy(playing(), "b", new Set(rest), last), 1);
  equal(finishedBy(playing(), "b", new Set(rest), rest[0]), null);
  equal(finishedBy(playing(), "b", new Set(rest.slice(1)), last), null);
  const all = [0, 1, 2].flatMap((index) => row(1, index));
  equal(finishedBy(playing({ mode: "full" }), "b", new Set(all.slice(1)), all[0]), "full");
  equal(finishedBy(playing({ tops: [1] }), "b", new Set(row(1, 0).slice(1)), row(1, 0)[0]), null);
});
test("Echte Steine: zurücknehmen geht, außer die obere Reihe hat schon gezählt", () => {
  const [number] = row(1, 0);
  equal([canUncover(playing(), "b", number), canUncover(playing({ tops: [1] }), "b", number)], [true, false]);
  equal(canUncover(playing({ tops: [1] }), "b", row(1, 1)[0]), true);
});
test("Fast voll: bei ganzer Karte zählt nur die ganze Karte", () => {
  const all = [0, 1, 2].flatMap((index) => row(1, index));
  equal(almostDone(playing({ mode: "full" }), "b", new Set(row(1, 1).slice(1))), []);
  equal(almostDone(playing({ mode: "full" }), "b", new Set(all.slice(1))), [{ cardId: 1, row: "full", number: all[0] }]);
});

test("Firebase-Form hin und zurück", () => {
  const game = playing({
    tops: [1, 17], autoCover: ["b"], hands: { a: [4, 5], b: [1, 17], c: [2] }, phase: "over",
    result: { type: "middle", winners: ["b", "c"], each: 37 },
  });
  const packed = packGame(game);
  equal([packed.hands.a, packed.tops, packed.autoCover], ["4.5", "1.17", { b: true }]);
  equal(packed.result.winners, { b: true, c: true });
  equal(unpackRoom({ ...room(), game: packed }).game, game);
});
test("Firebase-Form: leere Listen und null fallen weg und kommen als leer zurück", () => {
  const packed = packGame(playing());
  ok(!("tops" in packed) && !("result" in packed) && !("autoCover" in packed));
  const { game } = unpackRoom({ ...room(), game: packed });
  equal([game.tops, game.autoCover, game.result], [[], [], null]);
});
test("Firebase-Form: Raum ohne Runde bleibt nutzbar", () => {
  const fresh = unpackRoom(room());
  equal([fresh.log, lobbyState(fresh).pot, unpackRoom(null)], [[], 300, null]);
});
test("Firebase-Form: Protokoll in Reihenfolge", () => {
  const entry = { type: "top", round: 1, uids: ["b"], each: 50, pot: 90 };
  const log = { e0010: packEntry({ ...entry, round: 2 }), e0002: packEntry(entry) };
  equal(unpackRoom({ ...room(), log }).log, [entry, { ...entry, round: 2 }]);
});
test("Firebase-Form: gerufene Zahlen nach Position, Kreuze als Liste", () => {
  equal([unpackDrawn({ n7: 2, n90: 1, n12: 3 }), unpackDrawn(null)], [[90, 7, 12], []]);
  equal([unpackMarks({ n7: true, n90: true }), unpackMarks(null)], [[7, 90], []]);
});

const say = (entry, me, extra) => topText({ type: "top", round: 3, each: 50, pot: 300, ...entry }, {
  me, names: NAMES, currency: "euro", myCards: 2, ...extra,
}).replaceAll("\u00a0", " ");
const win = (entry, me) => winText({ each: 225, ...entry }, { me, names: NAMES, currency: "euro" }).replaceAll("\u00a0", " ");
test("Texte: oben voll", () => {
  equal(say({ uids: ["b"] }, "a"), "Viktor hat oben voll. Du legst 1,00 € nach.");
  equal(say({ uids: ["b"] }, "b"), "Du hast oben voll.");
  equal(say({ uids: ["b", "c"] }, "z", { myCards: 0 }), "Viktor und Oma haben oben voll.");
  equal(say({ uids: ["a", "c"] }, "c"), "Du und Lena habt oben voll.");
  equal(say({ uids: ["a", "b", "c"] }, "a"), "Du, Viktor und Oma habt oben voll.");
});
test("Texte: Mitte und unten mit derselben Zahl", () => {
  const [start, middle, bottom] = [["start", "a"], ["middle", "b"], ["bottom", "a"]]
    .map(([type, uid]) => ({ type, uids: [uid], each: 325 }));
  const wins = winList([start, middle, bottom], { me: "a", names: NAMES, currency: "euro" });
  equal(wins.map(({ title, reason }) => [title.replaceAll("\u00a0", " "), reason]), [
    ["Viktor gewinnt 3,25 €", "Mitte voll"], ["Du gewinnst 3,25 €", "Unten voll"],
  ]);
});
test("Texte: Gewinn", () => {
  equal(win({ type: "bottom", uids: ["b"] }, "b"), "Du gewinnst 2,25 €");
  equal(win({ type: "bottom", uids: ["b"] }, "a"), "Viktor gewinnt 2,25 €");
  equal(win({ type: "bottom", uids: ["a", "b"] }, "b"), "Du und Lena gewinnt je 2,25 €");
  equal(win({ type: "bottom", uids: ["a", "b"] }, "c"), "Lena und Viktor gewinnen je 2,25 €");
});

test("Nur hören: vorher falsch getippte Zahlen fallen auf, sobald eine Reihe voll wird", () => {
  const [first, second, ...rest] = row(1, 1);
  const last = rest.pop();
  const covered = new Set([first, second, ...rest]);
  equal(misheard(playing(), "b", covered, last, [first, second, ...rest, last]), []);
  equal(misheard(playing(), "b", covered, last, [first, ...rest, last]), [second]);
  equal(misheard(playing(), "b", covered, last, [second, ...rest]), [first, last].sort((a, b) => a - b));
});
test("Nur hören: wird nichts voll, verrät die App nichts", () => {
  const [first, second, ...rest] = row(1, 1);
  equal(misheard(playing(), "b", new Set(rest), first, []), []);
  equal(misheard(playing({ mode: "full" }), "b", new Set([second, ...rest]), first, []), []);
});
test("Nur hören: bei ganzer Karte wird die ganze Karte nachgesehen", () => {
  const [first, ...rest] = CARDS[1].flat().filter((n) => n !== 0);
  const game = playing({ mode: "full" });
  equal(misheard(game, "b", new Set(rest), first, [first, ...rest]), []);
  equal(misheard(game, "b", new Set(rest), first, [first, ...rest.slice(1)]), [rest[0]]);
});
