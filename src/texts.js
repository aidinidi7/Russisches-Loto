// Ansagen zur Runde, aus Sicht der Person, die das Handy haelt.
// context = { me, names, currency, myCards }, names enthaelt nur, wer in dieser Runde mitspielt.
import { formatAmount } from "./money.js";

/** "Lena, Viktor und Oma" */
export function joinNames(names) {
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} und ${names.at(-1)}` : names[0];
}

/** Wie joinNames, man selbst steht als "Du" vorn. */
function people(uids, { me, names }) {
  const list = uids.filter((uid) => uid !== me).map((uid) => names[uid]);
  if (uids.includes(me)) list.unshift("Du");
  return joinNames(list);
}

/** Waehlt die Verbform: du, er oder sie, ihr, sie alle. */
function verb(uids, { me }, [you, one, youAll, many]) {
  if (uids.includes(me)) return uids.length > 1 ? youAll : you;
  return uids.length > 1 ? many : one;
}

/** Ansage, wenn jemand oben voll hat. Wer nachlegen muss, sieht den eigenen Betrag. */
export function topText({ uids, each }, context) {
  const { me, currency, myCards } = context;
  const who = `${people(uids, context)} ${verb(uids, context, ["hast", "hat", "habt", "haben"])} oben voll.`;
  const pays = !uids.includes(me) && myCards;
  return pays ? `${who} Du legst ${formatAmount(each * myCards, currency)} nach.` : who;
}

/** "Du und Lena gewinnt je 2,25 €" */
export function winText({ uids, each }, context) {
  const wins = verb(uids, context, ["gewinnst", "gewinnt", "gewinnt", "gewinnen"]);
  return `${people(uids, context)} ${wins} ${uids.length > 1 ? "je " : ""}${formatAmount(each, context.currency)}`;
}

const WIN_REASONS = { middle: "Mitte voll", bottom: "Unten voll", full: "Ganze Karte voll" };

/** Alle Gewinne einer Runde. Kommen Mitte und unten mit derselben Zahl, sind es zwei. */
export function winList(entries, context) {
  return entries.filter(({ type }) => type in WIN_REASONS)
    .map((entry) => ({ title: winText(entry, context), reason: WIN_REASONS[entry.type] }));
}
