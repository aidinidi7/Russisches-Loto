// Spiellogik: verteilen, Reihen erkennen, Topf und Staende fuehren. Kennt weder Oberflaeche noch Firebase.
import { CARD_IDS, CARDS } from "./cards.js";
import { assertBalanced } from "./money.js";
import { randomInt, shuffle } from "./rng.js";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 10;
export const MAX_CARDS = 6;
export const HIGHEST_NUMBER = 90;

const [TOP, MIDDLE, BOTTOM] = [0, 1, 2];

function fail(code) {
  throw Object.assign(new Error(code), { code });
}

const total = (values) => values.reduce((sum, value) => sum + value, 0);

/** So viele Karten kann jeder hoechstens bekommen, wenn alle gleich viele nehmen. */
export function maxCardsEach(playerCount) {
  return Math.min(MAX_CARDS, Math.floor(CARD_IDS.length / playerCount));
}

/** Gerufen wird reihum. Wer nicht mehr dabei ist, wird uebergangen und es beginnt vorn. */
export function nextCaller(uids, lastCaller) {
  return uids[(uids.indexOf(lastCaller) + 1) % uids.length];
}

/** Faellt das Handy der rufenden Person aus, ruft uid weiter. Die Karten der Person decken sich weiter selbst ab. */
export function takeOverCalling(game, uid) {
  if (!game.hands[uid]) fail("players");
  return { ...game, callerUid: uid, autoCover: [...(game.autoCover ?? []), game.callerUid] };
}

/** Neue Runde: Karten verteilen und Einsatz einsammeln. roster = [{ uid, cards }] */
export function createGame({ round, roster, callerUid, mode, stake, pot, balances }, rand = Math.random) {
  if (roster.length < MIN_PLAYERS || roster.length > MAX_PLAYERS) fail("players");
  if (!roster.some(({ uid }) => uid === callerUid)) fail("players");
  if (roster.some(({ cards }) => !Number.isInteger(cards) || cards < 1 || cards > MAX_CARDS)) fail("cards");
  if (total(roster.map(({ cards }) => cards)) > CARD_IDS.length) fail("cards");
  assertBalanced(pot, balances);

  const deck = shuffle(CARD_IDS, rand);
  const hands = Object.fromEntries(roster.map(({ uid, cards }) => [uid, deck.splice(0, cards).sort((a, b) => a - b)]));
  const game = { round, mode, stake, callerUid, hands, tops: [], pot, balances: { ...balances }, settledAt: 0, result: null };
  collectStakes(game, Object.keys(hands));
  return game;
}

/** Die genannten Personen zahlen den Einsatz fuer jede ihrer Karten in den Topf. */
function collectStakes(game, uids) {
  for (const uid of uids) {
    const amount = game.hands[uid].length * game.stake;
    game.balances[uid] = (game.balances[uid] ?? 0) - amount;
    game.pot += amount;
  }
}

/** Zahlt jedem Gewinner gleich viel. Was sich nicht teilen laesst, bleibt im Topf. */
function payOut(game, winners, amount) {
  const each = Math.floor(amount / winners.length);
  for (const uid of winners) game.balances[uid] += each;
  game.pot -= each * winners.length;
  return each;
}

/** Abgedeckte Zahlen einer Person. Wer ruft, muss nicht tippen. Nicht gerufene Zahlen zaehlen nie. */
export function coveredNumbers(game, uid, drawn, marks) {
  if (uid === game.callerUid || game.autoCover?.includes(uid)) return new Set(drawn);
  const own = new Set(marks?.[uid] ?? []);
  return new Set(drawn.filter((n) => own.has(n)));
}

export function missingInRow(cardId, row, covered) {
  return CARDS[cardId][row].filter((n) => n !== 0 && !covered.has(n));
}

const isRowFull = (cardId, row, covered) => CARDS[cardId][row].every((n) => n === 0 || covered.has(n));
const isCardFull = (cardId, covered) => [TOP, MIDDLE, BOTTOM].every((row) => isRowFull(cardId, row, covered));

/**
 * Berechnet aus gerufenen Zahlen und Markierungen den naechsten Stand.
 * Mehrfaches Auswerten mit denselben Daten aendert nichts, dann kommt dasselbe game-Objekt zurueck.
 */
export function evaluate(game, drawn = [], marks = {}) {
  if (game.result) return { game, events: [] };

  const uids = Object.keys(game.hands);
  const next = { ...game, balances: { ...game.balances }, tops: [...(game.tops ?? [])], result: null };
  const events = [];
  const covered = Object.fromEntries(uids.map((uid) => [uid, coveredNumbers(game, uid, drawn, marks)]));
  const withCurrent = (uid) => new Set([...covered[uid], ...drawn.slice(-1)]);

  const reached = (uid, numbers, isDone) => game.hands[uid].some((id) => isDone(id, numbers));
  const anyone = (isDone) => uids.some((uid) => reached(uid, covered[uid], isDone));

  // Endet die Runde, zaehlen alle Reihen, denen nur noch der Tipp auf die aktuelle Zahl fehlt. Wer ruft
  // oder schneller tippt, nimmt den anderen mit derselben Zahl also nichts weg.
  const ends = game.mode !== "full" && [MIDDLE, BOTTOM].some((row) => anyone((id, numbers) => isRowFull(id, row, numbers)));

  /** Wer das Ziel erreicht hat. Wem dann nur noch der Tipp auf die aktuelle Zahl fehlt, der zaehlt mit. */
  const finishers = (isDone) => (
    ends || anyone(isDone) ? uids.filter((uid) => reached(uid, withCurrent(uid), isDone)) : []
  );
  const finish = (type, winners, amount) => {
    next.result = { type, winners, each: payOut(next, winners, amount) };
    events.push(next.result);
  };

  if (game.mode === "full") {
    const winners = finishers(isCardFull);
    if (winners.length) finish("full", winners, next.pot);
  } else {
    const isNewTop = (id, numbers) => !next.tops.includes(id) && isRowFull(id, TOP, numbers);
    const onTop = finishers(isNewTop);
    if (onTop.length) {
      next.tops.push(...onTop.flatMap((uid) => {
        const numbers = withCurrent(uid);
        return game.hands[uid].filter((id) => isNewTop(id, numbers));
      }));
      collectStakes(next, uids.filter((uid) => !onTop.includes(uid)));
      events.push({ type: "top", winners: onTop, each: game.stake });
    }
    const inMiddle = finishers((id, numbers) => isRowFull(id, MIDDLE, numbers));
    if (inMiddle.length) finish("middle", inMiddle, Math.floor(next.pot / 2));
    const atBottom = finishers((id, numbers) => isRowFull(id, BOTTOM, numbers));
    if (atBottom.length) finish("bottom", atBottom, next.pot);
  }

  if (!events.length) return { game, events };
  next.settledAt = drawn.length;
  assertBalanced(next.pot, next.balances);
  return { game: next, events };
}

/** Zufaellige Zahl, die noch nicht gerufen wurde. null, wenn alle 90 gerufen sind. */
export function drawNumber(drawn, rand = Math.random) {
  const left = Array.from({ length: HIGHEST_NUMBER }, (_, i) => i + 1).filter((n) => !drawn.includes(n));
  return left.length ? left[randomInt(rand, left.length)] : null;
}

/** Darf diese Zahl als echter Stein eingetippt werden? */
export function isValidStone(n, drawn) {
  return Number.isInteger(n) && n >= 1 && n <= HIGHEST_NUMBER && !drawn.includes(n);
}

/** Die letzte Zahl laesst sich zuruecknehmen, solange sie kein Geld bewegt hat. */
export function canUndo(game, drawn) {
  return !game.result && drawn.length > (game.settledAt ?? 0);
}
