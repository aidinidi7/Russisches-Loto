import { buildRoomUrl, isRoomCode, parseRoomLink, randomRoomCode } from "../src/invite.js";
import {
  DEFAULT_SETTINGS, lobbyState, maxCardsFor, maxDefaultCards, normalizeName, playerList, stepStake, validateName,
} from "../src/room.js";
import { equal, ok, test } from "./harness.js";

/** Raum mit count Personen a, b, c ... in Beitrittsreihenfolge. a ist Host. */
function room(count, { settings = {}, cards, game = {} } = {}) {
  const uids = [..."abcdefghij"].slice(0, count);
  return {
    hostUid: "a",
    settings: { ...DEFAULT_SETTINGS, ...settings },
    players: Object.fromEntries(uids.map((uid, i) => [uid, { name: uid.toUpperCase(), joinedAt: i, online: true }])),
    ...(cards && { cards }),
    game: { phase: "lobby", round: 0, ...game },
  };
}
const caller = (state) => state.players.filter((p) => p.isCaller).map((p) => p.uid);

test("Name: Leerzeichen werden aufgeräumt", () => equal(normalizeName("  Oma   Lena "), "Oma Lena"));
test("Name: leer oder nur Leerzeichen geht nicht", () => ok(validateName(normalizeName("   "), [])));
test("Name: 16 Zeichen gehen, 17 nicht", () => {
  equal(validateName("a".repeat(16), []), null);
  ok(validateName("a".repeat(17), []));
});
test("Name: doppelt geht nicht, egal wie geschrieben", () => ok(validateName("lena", ["Lena"])));

test("Spieler stehen in Beitrittsreihenfolge", () => {
  const players = { x: { name: "X", joinedAt: 5, online: true }, y: { name: "Y", joinedAt: 2, online: false } };
  equal(playerList(players).map((p) => p.uid), ["y", "x"]);
  equal(playerList(undefined), []);
});

test("Lobby: Karten, Topf und Host", () => {
  const state = lobbyState(room(3, { cards: { b: 4 } }));
  equal(state.players.map((p) => [p.uid, p.cards, p.isHost]), [["a", 2, true], ["b", 4, false], ["c", 2, false]]);
  equal([state.cardCount, state.cardsLeft, state.stake, state.pot, state.problem], [8, 15, 50, 400, null]);
});
test("Lobby: Ganze Karte nimmt den höheren Einsatz", () => {
  const state = lobbyState(room(2, { settings: { mode: "full" } }));
  equal([state.stake, state.pot], [100, 400]);
});
test("Lobby: Rest aus der letzten Runde liegt schon im Topf", () => {
  equal(lobbyState(room(2, { game: { pot: 70 } })).pot, 270);
});
test("Lobby: allein geht es nicht los", () => equal(lobbyState(room(1)).problem, "players"));
test("Lobby: eine Person mehr und die Karten reichen nicht", () => {
  const settings = { cards: 5 };
  equal(lobbyState(room(4, { settings })).problem, null);
  const state = lobbyState(room(5, { settings }));
  equal([state.problem, state.cardsLeft], ["cards", -2]);
});
test("Lobby: Kartenzahl von Leuten, die weg sind, zählt nicht", () => {
  equal(lobbyState(room(2, { cards: { z: 6 } })).cardCount, 4);
});

test("höchste Kartenzahl für alle", () => {
  equal([2, 3, 4, 5, 10].map((n) => maxDefaultCards(room(n))), [6, 6, 5, 4, 2]);
  equal(maxDefaultCards(room(4, { cards: { a: 1, b: 1 } })), 6);
});
test("höchste Kartenzahl für eine Person", () => {
  equal(maxCardsFor(room(3), "a"), 6);
  equal(maxCardsFor(room(10), "a"), 5);
  equal(maxCardsFor(room(5, { settings: { cards: 5 } }), "a"), 3);
  equal(maxCardsFor(room(10, { settings: { cards: 6 } }), "a"), 1);
});

test("am Anfang ruft der Host", () => equal(caller(lobbyState(room(3))), ["a"]));
test("der Host legt fest, wer ruft", () => {
  equal(caller(lobbyState(room(3, { settings: { nextCaller: "c" } }))), ["c"]);
});
test("wer rufen sollte, ist gegangen: reihum weiter", () => {
  equal(caller(lobbyState(room(3, { settings: { nextCaller: "z" }, game: { callerUid: "a" } }))), ["b"]);
});
test("nach der letzten Person ruft wieder die erste", () => {
  equal(caller(lobbyState(room(3, { game: { callerUid: "c" } }))), ["a"]);
});

test("Einsatz in festen Schritten", () => {
  equal([stepStake(50, 1), stepStake(50, -1), stepStake(5, -1), stepStake(1000, 1)], [100, 30, 5, 1000]);
  equal([stepStake(70, 1), stepStake(70, -1)], [100, 50]);
});

test("Einladungslink hin und zurück", () => {
  const url = buildRoomUrl("4827", { origin: "https://loto.test", pathname: "/spiel/" });
  equal(url, "https://loto.test/spiel/#o=4827");
  equal(parseRoomLink(new URL(url).hash), "4827");
  equal(["", "#o=", "#o=12", "#o=48271", "#o=abcd", "#x=4827"].map(parseRoomLink), Array(6).fill(null));
});
test("zufällige Codes haben vier Ziffern", () => ok(Array.from({ length: 200 }, randomRoomCode).every(isRoomCode)));
