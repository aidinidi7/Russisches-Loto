// Mehrere simulierte Handys gegen das echte Firebase-Projekt, laeuft ueber tests/online.html.
// Braucht Internet und veroeffentlichte Regeln. Raeumt Raum und Testnutzer am Ende wieder auf.
import { CARDS } from "../src/cards.js";
import { DEFAULT_SETTINGS, lobbyState, playerList } from "../src/room.js";
import { closing } from "../src/cash.js";
import { judge, startRound, takeOver, tapOrder } from "../src/round.js";
import { createSync } from "../src/sync.js";
import { equal, ok, rejects, report, test } from "./harness.js";

let host, ben, tom;
let code;
const seen = {}; // Was jedes Handy gerade vom Raum sieht.
const stops = {};
const names = () => playerList(seen.host.players).map((player) => player.name);

/** Wartet, bis check() etwas Wahres liefert, hoechstens 8 Sekunden. */
async function until(check, what) {
  const end = Date.now() + 8000;
  while (Date.now() < end) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Zeit abgelaufen: ${what}`);
}

function watch(name, sync) {
  stops[name] = sync.watchRoom(code, (room) => { seen[name] = room; }, () => {});
}

test("drei Handys melden sich an", async () => {
  [host, ben, tom] = await Promise.all([1, 2, 3].map(() => createSync({ temporary: true })));
  equal(new Set([host.uid, ben.uid, tom.uid]).size, 3);
});

test("Raum anlegen liefert vier Ziffern", async () => {
  code = await host.createRoom({ name: "Lena" });
  ok(/^\d{4}$/.test(code));
  watch("host", host);
  await until(() => seen.host, "Host sieht den Raum");
  equal(seen.host.settings, DEFAULT_SETTINGS);
  equal([seen.host.game.phase, seen.host.game.round, seen.host.hostUid], ["lobby", 0, host.uid]);
});

test("Beitreten wird bei allen sichtbar", async () => {
  await ben.joinRoom(code, "Ben");
  await tom.joinRoom(code, "Tom");
  watch("ben", ben);
  watch("tom", tom);
  await until(() => names().length === 3 && seen.ben && seen.tom, "drei Spieler");
  equal(names(), ["Lena", "Ben", "Tom"]);
});

test("unbekannter Raum", () => rejects(ben.joinRoom("0000", "Ben"), "not-found"));
test("doppelter Name", () => rejects(ben.joinRoom(code, "tom"), "name-taken"));

test("Wiederkommen behält den Platz in der Reihe", async () => {
  await ben.joinRoom(code, "Benni");
  await until(() => names().includes("Benni"), "neuer Name");
  equal(names(), ["Lena", "Benni", "Tom"]);
});

test("Einstellungen kommen überall an, aber nur vom Host", async () => {
  await rejects(ben.setSettings(code, { stake: 5 }), "denied");
  await rejects(ben.setCards(code, ben.uid, 6), "denied");
  await host.setSettings(code, { stake: 20, mode: "full", nextCaller: tom.uid });
  await host.setCards(code, ben.uid, 4);
  await until(() => seen.ben.cards?.[ben.uid] === 4 && seen.ben.settings.stake === 20, "neue Einstellungen");
  const { players, cardCount } = lobbyState(seen.ben);
  equal([cardCount, players.find((player) => player.isCaller).name], [8, "Tom"]);
});

test("eigene Kartenzahl wieder zurücknehmen", async () => {
  await host.setCards(code, ben.uid, null);
  await until(() => !seen.ben.cards, "wieder wie alle");
  equal(lobbyState(seen.ben).cardCount, 6);
});

// ---------- Runden ----------
const rounds = {}; // Was jedes Handy von Zahlen und Kreuzen sieht.
const stopRounds = [];
const sum = ({ pot, balances }) => pot + Object.values(balances).reduce((a, b) => a + b, 0);
const phones = () => [["host", host], ["ben", ben], ["tom", tom]];

async function begin(uids) {
  stopRounds.splice(0).forEach((stop) => stop());
  await host.startRound(code, { ...startRound(seen.host, uids), logSize: seen.host.log.length });
  const { round } = seen.host.game;
  await until(() => phones().every(([name]) => seen[name].game.round === round), `Runde ${round} bei allen`);
  for (const [name, sync] of phones()) {
    rounds[name] = null;
    stopRounds.push(sync.watchRound(code, round, { all: sync === host }, (data) => { rounds[name] = data; }));
  }
  await until(() => phones().every(([name]) => rounds[name]), "Zahlen und Kreuze geladen");
}
function save(verdict) {
  return host.saveGame(code, { ...verdict, logSize: seen.host.log.length });
}
/** Ruft Zahlen, alle decken sofort ab, der Host wertet aus. Bis die Runde vorbei ist. */
async function playToEnd(caller, numbers) {
  const { round, hands } = seen.host.game;
  for (const number of numbers) {
    if (seen.host.game.phase !== "playing") return;
    await caller.callNumber(code, round, number, rounds.host.drawn.length + 1);
    await until(() => phones().every(([name]) => rounds[name].drawn.at(-1) === number), `die ${number} bei allen`);
    const holders = phones().map(([, sync]) => sync)
      .filter((sync) => sync !== caller && hands[sync.uid].some((id) => CARDS[id].flat().includes(number)));
    await Promise.all(holders.map((sync) => sync.coverNumber(code, round, number)));
    await until(() => holders.every((sync) => rounds.host.marks[sync.uid]?.includes(number)), "Kreuze beim Host");
    const verdict = judge(seen.host.game, rounds.host.drawn, rounds.host.marks);
    if (verdict) await save(verdict);
  }
}
const rowOf = (uid, index) => CARDS[seen.host.game.hands[uid][0]][index].filter((n) => n !== 0);

test("Runde starten: alle sehen dieselben Karten, festgelegt war Tom als Rufer", async () => {
  await rejects(ben.startRound(code, { ...startRound(seen.ben, [host.uid, ben.uid, tom.uid]), logSize: 0 }), "denied");
  await begin([host.uid, ben.uid, tom.uid]);
  equal(seen.ben.game, seen.host.game);
  equal([seen.tom.game.callerUid, seen.tom.game.mode, seen.tom.game.pot], [tom.uid, "full", 600]);
  equal([seen.tom.settings.nextCaller, seen.tom.log.length], [undefined, 1]);
});

test("Rufen und Abdecken: nur wer dran ist, nur gerufene Zahlen", async () => {
  await rejects(ben.callNumber(code, 1, 5, 1), "denied");
  await rejects(ben.coverNumber(code, 1, 5), "denied");
  await tom.callNumber(code, 1, 5, 1);
  await ben.coverNumber(code, 1, 5);
  await until(() => rounds.host.marks[ben.uid]?.includes(5) && rounds.ben.marks[ben.uid].includes(5), "Kreuz");
  equal(rounds.tom.marks, { [tom.uid]: [] });
});

test("Ganze Karte: Runde bis zum Gewinn, Geld geht auf", async () => {
  // Die 5 ist seit dem letzten Test gerufen, ein zweites Mal lassen die Regeln nicht zu.
  const wanted = CARDS[seen.host.game.hands[ben.uid][0]].flat()
    .filter((n) => n !== 0 && !rounds.host.drawn.includes(n));
  await playToEnd(tom, wanted);
  await until(() => seen.tom.game.phase === "over", "Runde ist vorbei");
  const { result, pot, balances } = seen.tom.game;
  equal([result, pot], [{ type: "full", winners: [ben.uid], each: 600 }, 0]);
  equal([balances[ben.uid], sum(seen.tom.game)], [400, 0]);
  equal(seen.tom.log.map(({ type }) => type), ["start", "full"]);
});

test("Nach dem Ende geht nichts mehr", () => rejects(tom.callNumber(code, 1, 90, 60), "denied"));

test("Reihen: oben legt nach, dann übernimmt der Host, unten holt den Topf", async () => {
  await host.setSettings(code, { mode: "rows" });
  await begin([host.uid, ben.uid, tom.uid]);
  equal([seen.ben.game.round, seen.ben.game.callerUid, rounds.ben.drawn], [2, host.uid, []]);
  await playToEnd(host, rowOf(tom.uid, 0));
  if (seen.host.game.phase === "playing") {
    ok(seen.host.log.some(({ type, round }) => type === "top" && round === 2));
    equal(sum(seen.host.game), 0);
    // Zum Testen ruft kurz Ben: So laesst sich das Uebernehmen durchspielen.
    await save({ game: { ...seen.host.game, callerUid: ben.uid }, entries: [] });
    await until(() => seen.ben.game.callerUid === ben.uid, "Ben ruft");
    await save({ ...takeOver(seen.host, host.uid), entries: [] });
    await until(() => seen.ben.game.callerUid === host.uid, "Host ruft wieder");
    equal([seen.ben.game.autoCover, seen.ben.settings.nextCaller], [[ben.uid], tom.uid]);
    await rejects(ben.callNumber(code, 2, 90, 60), "denied");
    await playToEnd(host, rowOf(tom.uid, 2).filter((n) => !rounds.host.drawn.includes(n)));
  }
  await until(() => seen.tom.game.phase === "over", "Runde ist vorbei");
  equal(sum(seen.tom.game), 0);
});

test("Echte Steine: wer zieht, gibt alle Zahlen frei, dann tippt jeder selbst", async () => {
  await host.setSettings(code, { draw: "stones", nextCaller: tom.uid });
  await begin([host.uid, ben.uid, tom.uid]);
  await rejects(ben.releaseNumbers(code, 3), "denied");
  await tom.releaseNumbers(code, 3);
  await until(() => phones().every(([name]) => rounds[name].drawn.length === 90), "alle Zahlen frei");

  await ben.coverNumber(code, 3, 90);
  await until(() => rounds.host.marks[ben.uid]?.includes(90), "Kreuz");
  await ben.coverNumber(code, 3, 90, false);
  await until(() => !rounds.host.marks[ben.uid]?.includes(90), "Kreuz ist wieder weg");

  await Promise.all(rowOf(tom.uid, 2).map((number) => tom.coverNumber(code, 3, number)));
  await until(() => rounds.host.marks[tom.uid]?.length === 5, "Toms untere Reihe");
  await save(judge(seen.host.game, tapOrder([], {}, rounds.host.marks), rounds.host.marks, true));
  await until(() => seen.tom.game.phase === "over", "Runde ist vorbei");
  equal([seen.tom.game.result.winners, sum(seen.tom.game)], [[tom.uid], 0]);
  await rejects(ben.coverNumber(code, 3, 89), "denied");
});

test("Zurück zur Lobby: Topf und Stände bleiben", async () => {
  const { pot, balances } = seen.host.game;
  await host.openLobby(code);
  await until(() => seen.ben.game.phase === "lobby", "Lobby bei allen");
  equal([seen.ben.game.pot, seen.ben.game.balances], [pot, balances]);
  stopRounds.splice(0).forEach((stop) => stop());
});

test("Abend beenden: nur der Host, alle sehen denselben Stand, Weiterspielen geht", async () => {
  const { pot, balances } = seen.host.game;
  await rejects(ben.endEvening(code), "denied");
  await host.endEvening(code);
  await until(() => phones().every(([name]) => seen[name].game.phase === "done"), "Abend ist bei allen vorbei");
  const results = phones().map(([name]) => closing(seen[name].game, null));
  equal(results[1], results[0]);
  equal(results[2], results[0]);
  equal(results[0].standings.reduce((total, { amount }) => total + amount, 0), 0);
  await host.openLobby(code);
  await until(() => seen.tom.game.phase === "lobby", "wieder in der Lobby");
  equal([seen.tom.game.pot, seen.tom.game.balances], [pot, balances]);
});

test("nur der Host entfernt jemanden", async () => {
  await rejects(ben.removePlayer(code, tom.uid), "denied");
  await host.removePlayer(code, tom.uid);
  await until(() => seen.tom && !seen.tom.players[tom.uid], "Tom ist raus");
  stops.tom();
});

test("Verlassen", async () => {
  stops.ben();
  await ben.leaveRoom(code);
  await until(() => names().length === 1, "nur noch der Host");
});

test("Verbindung weg: offline für die anderen", async () => {
  const guest = await createSync({ temporary: true });
  await guest.joinRoom(code, "Gast");
  const stop = guest.watchRoom(code, () => {}, () => {});
  await until(() => names().includes("Gast"), "Gast ist da");
  await new Promise((resolve) => setTimeout(resolve, 700)); // Das Abmelden muss erst hinterlegt sein.
  await guest.dispose();
  await until(() => seen.host.players[guest.uid]?.online === false, "Gast ist offline");
  stop();
});

test("Raum schließen", async () => {
  watch("tom", tom);
  await host.closeRoom(code);
  await until(() => seen.tom === null, "Raum ist zu");
  stops.tom();
  stops.host();
});

test("Aufräumen", () => Promise.all([host, ben, tom].map((sync) => sync.dispose())));

await report();
