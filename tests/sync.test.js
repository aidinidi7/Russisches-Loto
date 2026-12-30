// Mehrere simulierte Handys gegen das echte Firebase-Projekt, laeuft ueber tests/online.html.
// Braucht Internet und veroeffentlichte Regeln. Raeumt Raum und Testnutzer am Ende wieder auf.
import { DEFAULT_SETTINGS, lobbyState, playerList } from "../src/room.js";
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
  equal([seen.host.game, seen.host.hostUid], [{ phase: "lobby", round: 0 }, host.uid]);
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
