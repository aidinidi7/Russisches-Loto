# Russisches Loto: Bauplan

Stand: 25.12.2026. Status: freigegeben, alle Fragen entschieden.

## Worum es geht

Die Familie spielt Russisches Loto um kleine Einsätze, aber Kleingeld und Material zum Abdecken fehlen. Künftig hat jeder seine Karten auf dem eigenen Handy, die App führt Topf und Kasse, und am Ende zeigt sie, wer wem was überweist. Gespielt wird zusammen an einem Tisch.

**Ziele**

- Beitreten wie beim Imposter: Link öffnen, Namen eintippen, fertig.
- Der Host stellt Einsatz, Modus und Karten ein, die App rechnet auf den Cent genau.
- Wer ruft, spielt bequem gleichzeitig mit.
- Keine Kosten, kein eigener Server.

**Nicht dabei**

- Bezahlen in der App. Überwiesen wird privat.
- Spielen über Entfernung mit Ton oder Bild
- App im Store (vorbereitet, aber nicht gebaut)
- Mitspieler ohne eigenes Handy

**Darf nicht passieren**

- Geld verschwindet oder entsteht durch Rundung.
- Ein Neuladen oder ein gesperrtes Handy verliert Karten, Kreuze oder den Kassenstand.
- Es entstehen Kosten.

## Regeln

Vom Nutzer entschieden. Oben, Mitte und unten meinen immer den **Platz auf der Karte**, nicht die Anzahl voller Reihen:

- Zu Rundenbeginn zahlen alle den Einsatz pro Karte, auch wer ruft.
- **Oben voll:** Alle anderen legen den Einsatz pro Karte nach. Das kann in einer Runde beliebig oft passieren.
- **Mitte voll:** halber Topf, die Runde ist vorbei. Der Rest bleibt für die nächste Runde liegen.
- **Unten voll:** ganzer Topf, die Runde ist vorbei.
- **Modus "Ganze Karte":** Wer zuerst eine Karte komplett voll hat, gewinnt den ganzen Topf. Dafür gibt es einen eigenen, höheren Einsatz.
- Karten werden zufällig verteilt, keine kommt doppelt vor. Mehrere Karten pro Person sind möglich.
- Jeder deckt selbst ab. Wer eine Zahl übersieht, hat Pech, bis er sie antippt.
- Pro Runde ruft eine Person. Die Zahlen zieht die App, oder jemand zieht echte Steine. Dann gibt niemand etwas ein: Jeder tippt die Zahl auf den eigenen Karten an, auch wer zieht (Entscheidung des Nutzers vom 30.12.2026).

Claudes Annahmen, dem Nutzer vorgelegt und ohne Einwand:

- Jede Runde gibt es neue, zufällige Karten.
- Pro Karte lässt die obere Reihe nur einmal nachlegen.
- Werden zwei Personen mit derselben Zahl fertig, zählt das als gleichzeitig: Gewinne werden geteilt, und beide sind vom Nachlegen befreit. Nicht teilbare Cents bleiben im Topf. Das gilt auch, wenn jemand die gerade gerufene Zahl hat, aber eine Sekunde langsamer tippt, auch bei verschiedenen Reihen: Wer mit derselben Zahl die Mitte voll hat, bekommt den halben Topf, bevor der Rest an unten geht.
- Bringt eine Zahl mehrere Reihen gleichzeitig, gilt die Reihenfolge oben, Mitte, unten: erst nachlegen, dann der halbe Topf, dann der Rest.
- Gerufen wird reihum, der Host kann jemanden festlegen.
- Bei der Person, die ruft, deckt die App die Karten selbst ab.
- Hört ihr auf, wird der Rest im Topf gleichmäßig verteilt.
- Euro oder Spielgeld wird vor der ersten Runde festgelegt und gilt dann für den ganzen Abend.
- Der eigene Stand darf ins Minus gehen, abgerechnet wird erst am Ende.
- Sind alle 90 Zahlen gerufen und niemand hat gewonnen, geht es weiter, bis jemand seine übersehene Zahl antippt.

## Ansätze

1. **Host-Handy ist die Kasse (gewählt).** Alle schreiben ihren Teil nach Firebase, das Handy des Hosts wertet aus und schreibt Topf und Kasse. Einfach und kostenlos. Nachteil: Ist das Host-Handy weg, wartet das Spiel.
2. **Jedes Handy rechnet selbst.** So macht es Imposter. Beim Loto hängt das Ergebnis aber davon ab, wer wann getippt hat. Kommen die Tipps in anderer Reihenfolge an, hätten zwei Handys verschiedene Kassenstände.
3. **Ein Server-Programm rechnet.** Am sichersten, braucht aber den Firebase-Tarif mit Abrechnung nach Verbrauch. Erst nötig, wenn Fremde mitspielen.

Der Nutzer hat "Firebase-Webseite wie unser Imposter" entschieden. Ansatz 1 innerhalb davon ist Claudes Wahl.

## Ablauf

- **Start:** Raum hosten oder per Link beziehungsweise vierstelligem Code beitreten. Die App merkt sich den Namen.
- **Lobby:** Spielerliste. Der Host sieht Einsatz, Modus, Ziehart, Karten pro Person, Euro oder Spielgeld. 2 bis 10 Personen, höchstens 6 Karten pro Person und nie mehr, als es Karten gibt.
- **Runde:** Topf, eigener Stand, letzte Zahl groß, eigene Karten untereinander. Einmal tippen deckt die Zahl auf allen eigenen Karten ab. Wer eine nicht gerufene Zahl antippt, bekommt einen Hinweis.
- **Letzte Zahl** (Wunsch des Nutzers vom 31.12.2026): Fehlt für eine Reihe, die zählt, nur noch eine Zahl, pocht ihr Feld wie ein Herz. Oben ruhig, Mitte stärker, unten und bei ganzer Karte am schnellsten, dann leuchtet die Karte mit und die gerufene Zahl wackelt. Ist die Reihe voll, hüpfen die Felder nacheinander. Das sieht nur, wem die Karte gehört. Kein Text dazu.
- **Rufen:** Knopf "Nächste Zahl", darunter die eigenen Karten.
- **Nur hören** (Wunsch des Nutzers vom 31.12.2026, Schalter "Gerufene Zahlen" in der Lobby, Standard ist "Anzeigen"): Nur wer ruft, sieht die Zahlen. Bei allen anderen steht "Lena ruft. 7 von 90", ohne Zahl, ohne die letzten Zahlen und ohne Liste. Tippen deckt immer ab, noch einmal tippen nimmt zurück, die App sagt nichts dazu. Erst wenn eine Reihe voll wird, die zählt, sieht die App nach wie am Tisch: Wurde eine Zahl darin noch nicht gerufen, nennt sie die Zahl und nimmt sie weg. Geld gibt es nur für gerufene Zahlen. Nach der Runde sind alle Zahlen zu sehen.
- **Echte Steine:** Oben steht nur, wer zieht. Noch einmal tippen nimmt eine Zahl zurück. Die App kennt die gezogene Zahl nicht und kann nicht prüfen, ob ein Tipp stimmt. Darum fragt sie bei der letzten Zahl einer Reihe kurz nach ("Mitte voll?"), bevor Geld fließt. Wem dann nur noch dieselbe Zahl fehlt, der zählt mit.
- **Regeln:** nur hinter dem "?" oben rechts, in Lobby und Runde. Antippen zeigt drei kurze Zeilen.
- **Rundenende:** nur wer wie viel gewonnen hat und womit ("Mitte voll"). Der Host startet die nächste Runde.
- **Kasse:** ab der ersten Runde oben rechts neben dem "?", in Lobby und Runde. Zeigt alle Stände und den Topf, der Verlauf ist eingeklappt.
- **Abend beenden:** Der Host beendet zwischen zwei Runden, auf dem Gewinn-Bildschirm oder in der Kasse. Alle sehen den eigenen Stand, wer wem was überweist (möglichst wenige Überweisungen, die eigenen zuerst) und alle Stände. "Teilen" schickt das als Text in die Familiengruppe. Bei Spielgeld gibt es nur die Stände.
- Der Topf wird nur für die Anzeige verteilt. Darum kann der Host mit "Doch weiterspielen" zurück. Schließt der Host den Raum, bleibt die Abrechnung bei den anderen stehen, bis sie selbst gehen oder neu laden.

**Kommen, gehen, Verbindung weg**

- Teilnehmer, Karten und Einsatz stehen ab Rundenbeginn fest. Wer später kommt, spielt ab der nächsten Runde mit.
- Wer geht, bleibt mit seinem Stand in der Kasse.
- Fällt das Handy der rufenden Person aus, kann der Host das Rufen übernehmen.
- Nach dem Neuladen geht es an derselben Stelle weiter, auch beim Host.
- Der Bildschirm bleibt während der Runde an.

## Technik

Wie Imposter: JavaScript-Module ohne Framework und ohne Build-Schritt, GitHub Pages, Firebase Realtime Database in Europa, anonyme Anmeldung, Spark-Tarif ohne Zahlungskonto. Loto bekommt ein **eigenes Firebase-Projekt**, damit sich Regeln und Limits nicht in die Quere kommen. Das Repo wird erst am Ende öffentlich, denn GitHub Pages braucht das im Gratis-Tarif. Bis dahin wird lokal und im Heimnetz getestet.

```
rooms/{code}
  hostUid, updatedAt, version
  settings: { mode, stake, fullStake, draw, numbers?, currency, cards, nextCaller? }
  players/{uid}: { name, joinedAt, online }
  cards/{uid}: Kartenzahl, falls anders als settings.cards
  game: { phase, round, mode, stake, callerUid, autoCover, pot, balances, names, hands, tops, settledAt, result }
  log/{schluessel}: { type, round, uids, each, pot }
drawn/{code}/r{round}/n{zahl}: Position in der Reihenfolge (bei echten Steinen gleich am Anfang alle 90, damit jede Zahl abgedeckt werden kann)
marks/{code}/r{round}/{uid}/n{zahl}: true
```

- Phasen: `lobby`, `playing`, `over`, `done`.
- `names` hält die Namen für die Kasse fest, auch wenn jemand den Raum verlässt.
- Runden und Zahlen haben einen Buchstaben davor, weil Firebase Objekte mit reinen Zahlen als Schlüssel in Listen verwandelt.
- Nur der Host schreibt `rooms` (jeder nur seinen eigenen Spielereintrag), nur wer ruft schreibt `drawn`, jeder nur seine eigenen `marks`. Die Regeln lassen nur gerufene Zahlen als Markierung zu.
- `numbers` ist `show` oder `listen` und fehlt, solange niemand umstellt. Zu früh getippte Zahlen bleiben bei `listen` auf dem eigenen Handy und werden abgeschickt, sobald sie gerufen sind.
- Beträge sind ganze Zahlen (Cent oder Taler). Summe aller Stände plus Topf ist immer null. Diese Prüfung läuft bei jeder Auswertung mit.
- Ein Raum gilt 24 Stunden nach der letzten Aktivität als frei.
- Restrisiko wie bei Imposter: Wer sich technisch auskennt, könnte schummeln, und vierstellige Codes sind erratbar.

| Datei | Aufgabe |
|---|---|
| `src/rng.js` | Zufall und Mischen (Vorlage: Imposter) |
| `src/cards.js` | Die Karten, abgetippt von den Fotos |
| `src/game.js` | Verteilen, Reihen, Topf und Gewinne, ohne Oberfläche und ohne Firebase |
| `src/money.js` | Prüfsumme, Abrechnung und Anzeige in Euro oder Spielgeld |
| `src/room.js` | Namen, Teilnehmer, erlaubte Phasenwechsel (Vorlage: Imposter) |
| `src/round.js`, `src/texts.js` | Runde starten und auswerten, Ansagen dazu |
| `src/cash.js` | Stände, Verlauf und Abrechnung zum Anzeigen und Teilen |
| `src/pack.js` | Übersetzt zwischen App und Firebase-Form |
| `src/sync.js` | Einziges Modul, das Firebase kennt (Vorlage: Imposter) |
| `src/online.js`, `src/play.js` | Verbinden Logik, Firebase und Oberfläche (Raum und laufende Runde) |
| `src/*-ui.js` | Start und Lobby, Runde, Kasse, Einstellungen |
| `theme.css` | Matrjoschka und Gschel, komplett austauschbar |
| `database.rules.json` | Sicherheitsregeln, von Hand in die Konsole kopiert |

**Vorbereitet für den Store:** Spiellogik, Firebase und Geldanzeige sind getrennt, alle Pfade sind relativ. So lässt sich die Seite später mit Capacitor verpacken. Eine Store-Version läuft nur mit Spielgeld, das man weder kaufen noch auszahlen kann.

## Design

Das Spiel bekommt **von Anfang an ein russisches Aussehen**. Der Nutzer hat aus sechs Entwürfen gewählt:

- **Matrjoschka** ist der Standard: Die gerufene Zahl steht auf der Schürze der Puppe, abgedeckt wird mit kleinen Püppchen. Der Hintergrund ist Mint (das erste, grelle Gelb gefiel nicht).
- **Gschel** bleibt als zweites Design: blau-weißes Porzellan mit Pinselblumen. Jeder stellt das Design auf seinem Handy selbst um, mit den zwei Bildern auf der Startseite und in der Lobby (`src/theme.js`). Die Wahl bleibt auf dem Handy gespeichert.

Vorlage für beide ist `vorschau/index.html`. Alle Farben, Schriften, Rahmen und Zierbilder stehen nur in `theme.css`, der Name des Spiels an einer einzigen Stelle. So lässt sich das Aussehen später ohne Umbau tauschen.

**Bedienung auf dem Handy** (Empfehlungen aus den Skills `mobile-native` und `emil-design-eng` von Emil Kowalski, auf Hinweis des Nutzers): Knöpfe reagieren sofort beim Berühren, kein grauer Blitz beim Antippen, Beträge springen beim Ändern nicht, Eingabefelder ab 16px Schrift, Rand für Kamera-Aussparung und Home-Balken, Animationen unter 300 ms und abschaltbar über die Handy-Einstellung.

**So wenig Text wie möglich** (Feedback des Nutzers vom 30.12.2026: "die Leute sind ja nicht dumm"): keine Erklärungen auf dem Bildschirm, nichts doppelt sagen, was schon zu sehen ist. Erklärt wird nur hinter dem "?".

Es gelten die Imposter-Regeln: mobil zuerst, große Tippflächen, keine Emojis, keine Gedankenstriche, Texte auf Deutsch, Code auf Englisch, Schriften lokal.

## Karten

23 von 24 Karten sind abgetippt und geprüft: Über den ganzen Satz kommt jede Zahl genau viermal vor. Karte 22 fehlt auf den Fotos. Ihre Zahlen stehen rechnerisch fest (6, 8, 10, 17, 24, 32, 35, 43, 52, 55, 61, 68, 70, 83, 86), die Aufteilung auf die Reihen nicht. Bis ein Foto da ist, wird mit 23 Karten gespielt.

## Test

- `game.js` und `money.js`: simulierte Runden mit Prüfung, dass das Geld immer aufgeht, dazu gezielte Fälle (Gleichstand, mehrere Reihen auf einmal, übersehene Zahl, ungerade Cents).
- Testseiten im Browser wie bei Imposter, Regeltest gegen das echte Firebase-Projekt.
- Durchlauf mit drei getrennten Browser-Profilen, danach ein Probeabend auf echten Handys.

## Reihenfolge

Nach jedem Schritt gibt es Feedback vom Nutzer.

1. Spiellogik mit Tests (fertig)
2. Firebase-Projekt einrichten, Regeln einspielen (fertig)
3. Beitreten und Lobby (fertig)
4. Runde: rufen, abdecken, Topf (fertig)
5. Kasse, Abend beenden (fertig). Die Einstellungen des Hosts gab es schon in der Lobby, die Wahl des Designs kam mit Schritt 6.
6. Design einbauen, Schriften lokal ablegen, App-Symbol für den Startbildschirm, Repo öffentlich machen (fertig), Probeabend
