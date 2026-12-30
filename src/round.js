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
export function judge(game, drawn, marks) {
  if (game.phase !== "playing") return null;
  const { game: next, events } = evaluate(game, drawn, marks);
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
 * Welche eine Zahl fehlt am ehesten zum Gewinn? row ist null, wenn die ganze Karte gemeint ist.
 * Rechnet nur mit den eigenen Kreuzen, verraet also nicht, dass eine Zahl uebersehen wurde.
 */
export function nearMiss(game, uid, covered) {
  const found = [];
  for (const cardId of game.hands[uid] ?? []) {
    const missing = CARDS[cardId].map((_, row) => missingInRow(cardId, row, covered));
    if (game.mode === "full") {
      const all = missing.flat();
      if (all.length === 1) found.push({ cardId, row: null, number: all[0] });
    } else {
      missing.forEach((numbers, row) => {
        const counted = row === 0 && game.tops.includes(cardId);
        if (numbers.length === 1 && !counted) found.push({ cardId, row, number: numbers[0] });
      });
    }
  }
  return found.sort((a, b) => b.row - a.row)[0] ?? null;
}
