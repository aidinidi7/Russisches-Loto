// Eine Runde im Raum: starten, auswerten, Rufen uebernehmen. Kennt weder Oberflaeche noch Firebase.
// Das Protokoll (entries) haelt fest, was fuer die Kasse und die Ansage wichtig ist.
import { CARDS } from "./cards.js";
import { createGame, evaluate, missingInRow, takeOverCalling } from "./game.js";
import { activeStake, callerFor, cardsOf, playerList } from "./room.js";

/** Neue Runde fuer die genannten Personen. Topf und Staende gehen aus der letzten Runde weiter. */
export function startRound(room, uids, rand = Math.random) {
  const { settings, players, game: last } = room;
  const round = last.round + 1;
  const callerUid = callerFor(room, uids);
  const stake = activeStake(settings);
  const names = Object.fromEntries(uids.map((uid) => [uid, players[uid].name]));
  const game = createGame({
    round,
    roster: uids.map((uid) => ({ uid, cards: cardsOf(room, uid) })),
    callerUid,
    mode: settings.mode,
    stake,
    pot: last.pot ?? 0,
    balances: last.balances ?? {},
  }, rand);
  return {
    game: { ...game, phase: "playing", names: { ...last.names, ...names } },
    entries: [{ type: "start", round, uids: [callerUid], each: stake, pot: game.pot }],
  };
}

/** Wertet Zahlen und Kreuze aus. null, wenn sich an Topf und Staenden nichts aendert. */
export function judge(game, drawn, marks, stones = false) {
  if (game.phase !== "playing") return null;
  const { game: next, events } = evaluate(game, drawn, marks, stones);
  if (!events.length) return null;

  let { pot } = game;
  const entries = events.map(({ type, winners, each }) => {
    if (type === "top") {
      const others = Object.keys(game.hands).filter((uid) => !winners.includes(uid));
      pot += each * others.reduce((sum, uid) => sum + game.hands[uid].length, 0);
    } else {
      pot -= each * winners.length;
    }
    return { type, round: game.round, uids: winners, each, pot };
  });
  return { game: { ...next, phase: next.result ? "over" : "playing" }, entries };
}

/** uid ruft weiter. Danach ist dran, wer ohne den Ausfall dran gewesen waere. */
export function takeOver(room, uid) {
  return {
    game: takeOverCalling(room.game, uid),
    nextCaller: callerFor(room, playerList(room.players).map((player) => player.uid)),
  };
}

/**
 * Echte Steine: alle getippten Zahlen, die zuletzt getippte hinten. Das ist die aktuelle Zahl.
 * order: letzte Reihenfolge. before und after: Kreuze aller Personen vor und nach dem Tipp.
 */
export function tapOrder(order, before, after) {
  const all = new Set(Object.values(after).flat());
  const fresh = new Set(Object.entries(after).flatMap(([uid, numbers]) => numbers.filter((n) => !before[uid]?.includes(n))));
  return [...order.filter((n) => all.has(n) && !fresh.has(n)), ...fresh];
}

/** Alles, wozu genau eine Zahl fehlt, das Wertvollste zuerst. row ist "full", wenn die ganze Karte gemeint ist. */
function almostDone(game, uid, covered) {
  const found = [];
  for (const cardId of game.hands[uid] ?? []) {
    const missing = CARDS[cardId].map((_, row) => missingInRow(cardId, row, covered));
    if (game.mode === "full") {
      const all = missing.flat();
      if (all.length === 1) found.push({ cardId, row: "full", number: all[0] });
    } else {
      missing.forEach((numbers, row) => {
        const counted = row === 0 && game.tops.includes(cardId);
        if (numbers.length === 1 && !counted) found.push({ cardId, row, number: numbers[0] });
      });
    }
  }
  return found.sort((a, b) => b.row - a.row);
}

/**
 * Welche eine Zahl fehlt am ehesten zum Gewinn? Rechnet nur mit den eigenen Kreuzen, verraet
 * also nicht, dass eine Zahl uebersehen wurde.
 */
export function nearMiss(game, uid, covered) {
  return almostDone(game, uid, covered)[0] ?? null;
}

/** Was macht der Tipp auf diese Zahl voll? 0 bis 2 fuer die Reihe, "full" fuer die ganze Karte, sonst null. */
export function finishedBy(game, uid, covered, number) {
  return almostDone(game, uid, covered).find((goal) => goal.number === number)?.row ?? null;
}

/**
 * Nur hoeren: Macht der Tipp auf number etwas voll, wird nachgesehen wie am Tisch. Liefert die Zahlen
 * darin, die noch gar nicht gerufen wurden. Leer, wenn alles stimmt oder nichts voll wird.
 */
export function misheard(game, uid, covered, number, drawn) {
  const numbers = almostDone(game, uid, covered)
    .filter((goal) => goal.number === number)
    .flatMap(({ cardId, row }) => (row === "full" ? CARDS[cardId].flat() : CARDS[cardId][row]));
  return [...new Set(numbers)].filter((n) => n !== 0 && !drawn.includes(n)).sort((a, b) => a - b);
}

/** Ein Kreuz laesst sich zuruecknehmen, solange es zu keiner oberen Reihe gehoert, die schon gezaehlt hat. */
export function canUncover(game, uid, number) {
  return !game.hands[uid].some((cardId) => game.tops.includes(cardId) && CARDS[cardId][0].includes(number));
}
