// Logik fuer Raum und Lobby. Kennt weder Oberflaeche noch Firebase.
import { CARD_IDS } from "./cards.js";
import { MAX_CARDS, MIN_PLAYERS, nextCaller } from "./game.js";

/** Aendert sich die Datenform, steigt die Nummer. Handys mit alter Seite werden dann zum Neuladen aufgefordert. */
export const ROOM_VERSION = 1;
export const MAX_NAME_LENGTH = 16;

/**
 * Betraege in Cent oder Talern. fullStake gilt im Modus "Ganze Karte".
 * Dazu kommt numbers: "listen", wenn nur sieht, wer ruft, und alle anderen hinhoeren. Fehlt es, sehen alle die Zahlen.
 */
export const DEFAULT_SETTINGS = {
  mode: "rows", stake: 50, fullStake: 100, draw: "app", currency: "euro", cards: 2,
};

const STAKES = [5, 10, 20, 30, 50, 100, 150, 200, 300, 500, 1000];

/** Einheitliche Form, damit "Oma " und "Oma" derselbe Name sind. */
export function normalizeName(input) {
  return String(input ?? "").normalize("NFC").trim().replace(/\s+/g, " ");
}

/** Prueft einen bereits normalisierten Namen. Fehlermeldung oder null. */
export function validateName(name, takenNames) {
  if (!name) return "Bitte gib deinen Namen ein.";
  if (name.length > MAX_NAME_LENGTH) return `Der Name darf höchstens ${MAX_NAME_LENGTH} Zeichen haben.`;
  const wanted = name.toLowerCase();
  if (takenNames.some((taken) => taken.toLowerCase() === wanted)) return "Diesen Namen gibt es hier schon.";
  return null;
}

/** Spieler im Raum in Beitrittsreihenfolge. */
export function playerList(players) {
  return Object.entries(players ?? {})
    .sort(([uidA, a], [uidB, b]) => a.joinedAt - b.joinedAt || (uidA < uidB ? -1 : 1))
    .map(([uid, { name, online }]) => ({ uid, name, online }));
}

export const cardsOf = (room, uid) => room.cards?.[uid] ?? room.settings.cards;

function countCards(room, uids) {
  return uids.reduce((sum, uid) => sum + cardsOf(room, uid), 0);
}

/** Einsatz je Karte im gewaehlten Modus. */
export const activeStake = ({ mode, stake, fullStake }) => (mode === "full" ? fullStake : stake);

/** Wer in der naechsten Runde ruft: vom Host festgelegt, sonst reihum unter den genannten Personen. */
export function callerFor(room, uids) {
  const { settings: { nextCaller: chosen }, game: { callerUid: last } } = room;
  if (uids.includes(chosen)) return chosen;
  // Wer zuletzt gerufen hat, bleibt in der Reihe stehen, auch wenn die Person diesmal fehlt.
  const order = playerList(room.players).map(({ uid }) => uid).filter((uid) => uids.includes(uid) || uid === last);
  return nextCaller(order, last);
}

/** Alles, was die Lobby zeigt. problem sagt, warum noch keine Runde losgehen kann. */
export function lobbyState(room) {
  const { settings, game } = room;
  const joined = playerList(room.players);
  const uids = joined.map(({ uid }) => uid);
  const callerUid = callerFor(room, uids);
  const cardCount = countCards(room, uids);
  const cardsLeft = CARD_IDS.length - cardCount;
  const stake = activeStake(settings);
  return {
    players: joined.map((player) => ({
      ...player,
      isHost: player.uid === room.hostUid,
      isCaller: player.uid === callerUid,
      cards: cardsOf(room, player.uid),
    })),
    stake,
    cardCount,
    cardsLeft,
    pot: (game.pot ?? 0) + cardCount * stake,
    problem: joined.length < MIN_PLAYERS ? "players" : cardsLeft < 0 ? "cards" : null,
  };
}

/** Hoechster Wert fuer "Karten pro Person", bei dem noch jede Karte nur einmal vergeben wird. */
export function maxDefaultCards(room) {
  const uids = Object.keys(room.players ?? {});
  const fits = (cards) => (
    countCards({ ...room, settings: { ...room.settings, cards } }, uids) <= CARD_IDS.length
  );
  let cards = MAX_CARDS;
  while (cards > 1 && !fits(cards)) cards -= 1;
  return cards;
}

/** So viele Karten kann diese eine Person hoechstens bekommen. */
export function maxCardsFor(room, uid) {
  const others = Object.keys(room.players ?? {}).filter((other) => other !== uid);
  return Math.max(1, Math.min(MAX_CARDS, CARD_IDS.length - countCards(room, others)));
}

/** Naechsthoeherer (1) oder naechstniedrigerer (-1) Einsatz. */
export function stepStake(stake, direction) {
  return direction > 0
    ? STAKES.find((value) => value > stake) ?? STAKES.at(-1)
    : STAKES.findLast((value) => value < stake) ?? STAKES[0];
}
