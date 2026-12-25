# Spiellogik Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Die komplette Spiellogik des Familien-Lotos als geprüfte Module, ohne Oberfläche und ohne Firebase.

**Architecture:** Reine Funktionen. Das Host-Handy hält den Spielstand (`game`), bekommt gerufene Zahlen und Markierungen herein und berechnet daraus den nächsten Stand. Wiederholtes Auswerten mit denselben Daten ändert nichts, denn Firebase meldet Änderungen auch doppelt.

**Tech Stack:** JavaScript-Module ohne Abhängigkeiten. Die Tests laufen mit `node` und im Browser.

**Stand:** umgesetzt am 25.12.2026, 48 Tests, 0 Fehler.

**Spec:** `docs/superpowers/specs/2026-12-25-familien-loto-design.md`

Dieser Plan deckt Schritt 1 der Reihenfolge im Bauplan ab. Die Schritte 2 bis 6 bekommen eigene Pläne, weil nach jedem Schritt Feedback kommt.

## Global Constraints

- Kein Framework, kein Build-Schritt, kein npm.
- Beträge sind ganze Zahlen (Cent oder Taler). Summe aller Stände plus Topf ist immer 0.
- 2 bis 10 Personen, höchstens 6 Karten pro Person, nie mehr Karten als vorhanden (23).
- Texte auf Deutsch, Bezeichner auf Englisch, Kommentare ohne Umlaute.
- `game.js` und `money.js` kennen weder DOM noch Firebase.

## Review Focus

1. Firebase meldet dieselbe Änderung zweimal: Es wird nur einmal nachgelegt und nur einmal ausgezahlt.
2. Jemand markiert eine Zahl, die nicht gerufen (oder zurückgenommen) wurde: Sie zählt nicht.
3. Jemand hat die aktuelle Zahl, tippt aber eine Sekunde später: Gewinn wird geteilt, kein Nachlegen.
4. Jemand tippt eine übersehene Zahl erst Runden später im selben Spiel an: Die Reihe zählt ab dann.
5. Der Topf ist nicht glatt teilbar (ungerade Cents, mehrere Gewinner): Der Rest bleibt im Topf.
6. Firebase lässt leere Listen weg (`tops` fehlt): Die Auswertung läuft trotzdem.

Alle sechs stehen als Tests in Task 2.

---

### Task 1: Karten und Zufall

**Files:** Create `src/rng.js`, `src/cards.js`, `tests/harness.js`, `tests/run.js`, `tests/cards.test.js`

**Interfaces, Produces:**
- `createRng(seed: number): () => number`, `randomInt(rand, max): number`, `shuffle(items, rand): array` (Kopie)
- `CARDS: { [id: string]: number[][] }`, 3 Reihen mit 9 Feldern, 0 = leer. `CARD_IDS: string[]`
- `test(name, run)`, `equal(actual, expected)`, `ok(value)`, `throws(run, code)`, `report()`. `report()` zeigt im Browser eine Liste, in Node Text und Exit-Code 1 bei Fehlern. `tests/run.js` lädt alle Testdateien und ruft `report()` einmal auf.

- [x] **Tests schreiben:** 23 Karten, Nummern 1 bis 24 ohne 22. Jede Reihe hat 5 Zahlen. Jede Zahl steht in ihrer Zehnerspalte (`Math.min(8, Math.floor(n / 10))`). Zusammen mit den Zahlen der fehlenden Karte 22 kommt jede Zahl genau 4-mal vor. `shuffle` lässt das Original unverändert und behält alle Einträge.
- [x] **Fehlschlag ansehen:** `node tests/run.js`, Modul nicht gefunden.
- [x] **Umsetzen:** `rng.js` aus dem Imposter-Projekt übernehmen, `cards.js` aus den Daten der Vorschau erzeugen.
- [x] **Prüfen:** `node tests/run.js` meldet 0 Fehler. Committen.

### Task 2: Runde, Reihen, Topf

**Files:** Create `src/game.js`, `tests/game.test.js`

**Interfaces, Consumes:** `CARDS`, `CARD_IDS`, `randomInt`, `shuffle`

**Interfaces, Produces:**
- `MIN_PLAYERS = 2`, `MAX_PLAYERS = 10`, `MAX_CARDS = 6`, `maxCardsEach(playerCount): number`
- `nextCaller(uids: string[], lastCaller?: string): string`, reihum in Beitrittsreihenfolge, Unbekannte beginnen vorn
- `createGame({ round, roster: [{ uid, cards }], callerUid, mode: "rows" | "full", stake, pot, balances }, rand): Game`
- `Game = { round, mode, stake, callerUid, hands: { [uid]: id[] }, tops: id[], pot, balances: { [uid]: number }, settledAt: number, result: Event | null, autoCover?: uid[] }`
- `Event = { type: "top" | "middle" | "bottom" | "full", winners: uid[], each: number }`, bei `top` ist `each` der Einsatz pro Karte
- `evaluate(game, drawn: number[], marks: { [uid]: number[] }): { game, events: Event[] }`, ohne Änderung kommt dasselbe `game`-Objekt zurück
- `drawNumber(drawn, rand): number | null`, `isValidStone(n, drawn): boolean`, `canUndo(game, drawn): boolean`
- `coveredNumbers(game, uid, drawn, marks): Set<number>`, wer ruft hat alle gerufenen Zahlen abgedeckt
- `takeOverCalling(game, uid): Game`, wer vorher gerufen hat, bleibt in `autoCover`: Das Handy ist ausgefallen, also deckt die App dort weiter ab
- `missingInRow(id, row, covered): number[]`
- Fehler haben `code`: `players`, `cards`, `money`

Reihenfolge je Auswertung: oben (nachlegen), Mitte (`Math.floor(pot / 2)`), unten (Rest). Mitte oder unten setzt `result`, danach ändert `evaluate` nichts mehr. Wer zu einem Ziel nur noch die zuletzt gerufene Zahl antippen müsste, zählt mit, sobald jemand anderes dieses Ziel erreicht. `settledAt` ist `drawn.length` beim letzten Ereignis, `canUndo` ist nur wahr, wenn seitdem gerufen wurde und die Runde läuft.

- [x] **Tests schreiben**, feste Hände statt Zufall, Einsatz 50 Cent:
  - Rundenbeginn: Jeder zahlt pro Karte, auch wer ruft. Keine Karte doppelt. 24 Karten ergeben Fehler `cards`, 1 oder 11 Personen Fehler `players`.
  - Oben voll: Die anderen legen pro Karte nach, man selbst nicht. Nochmal auswerten ändert nichts. Eine zweite Karte lässt wieder nachlegen.
  - Mitte voll: halber Topf, Rest bleibt, `result` gesetzt. Unten voll: ganzer Topf.
  - Modus `full`: volle Reihen bewirken nichts, die volle Karte gewinnt alles.
  - Die sechs Fälle aus Review Focus.
  - Mitte und unten bei zwei Personen mit derselben Zahl: erst die Hälfte, dann der Rest.
  - `canUndo`, `isValidStone` (0, 91, 1.5, doppelt), `drawNumber` nach 90 Zahlen `null`, `nextCaller`, `maxCardsEach(2) = 6`, `(5) = 4`, `(10) = 2`.
- [x] **Fehlschlag ansehen:** `node tests/run.js`
- [x] **Umsetzen und prüfen:** 0 Fehler. Committen.

### Task 3: Abrechnung und Dauertest

**Files:** Create `src/money.js`, `tests/money.test.js`, `tests/evening.test.js`, `tests/index.html`

**Interfaces, Consumes:** alles aus Task 2

**Interfaces, Produces:**
- `assertBalanced(pot, balances)`, wirft `money`, wenn Stände plus Topf nicht 0 ergeben. Auch `game.js` nutzt das.
- `settle(pot, balances): { balances, transfers: [{ from, to, amount }] }`, Rest im Topf gleichmäßig verteilt, überzählige Cents an die Ersten
- `formatAmount(amount, currency: "euro" | "play", { sign }?): string`, zum Beispiel `11,50 €`, `-3,00 €`, `50 Taler`, mit `sign` auch `+1,00 €`

- [x] **Tests schreiben:** Danach sind alle Stände ausgeglichen, höchstens `n - 1` Überweisungen, nur positive Beträge, Topf 5 Cent bei 3 Personen ergibt 2, 2, 1. Beträge wie oben.
- [x] **Dauertest schreiben:** 60 Abende mit Zufallswerten, einmalig zusätzlich 400 weitere (Personen, Karten, Modus, Einsatz), Personen übersehen Zahlen und tippen sie später an. Nach jedem Schritt ist die Summe 0, jede Runde endet, die Abrechnung geht auf.
- [x] **Fehlschlag ansehen, umsetzen, prüfen:** `node tests/run.js` und `tests/index.html` im Browser, beide mit 0 Fehlern. Committen.
