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

/** Ansage, waehrend die Runde laeuft: wer ruft, oder wer oben voll hat. */
export function eventText({ type, uids, each, pot }, context) {
  const { me, names, currency, myCards } = context;
  if (type === "start") {
    return `${people(uids, context)} ${verb(uids, context, ["rufst", "ruft"])}. Im Topf liegen ${formatAmount(pot, currency)}.`;
  }
  const who = `${people(uids, context)} ${verb(uids, context, ["hast", "hat", "habt", "haben"])} oben voll.`;
  if (uids.length === Object.keys(names).length) return `${who} Niemand muss nachlegen.`;
  if (!uids.includes(me) && myCards) return `${who} Du legst ${formatAmount(each * myCards, currency)} nach.`;
  return `${who} Alle anderen legen ${formatAmount(each, currency)} je Karte nach.`;
}

/** "Du und Lena gewinnt je 2,25 €" */
export function winText({ uids, each }, context) {
  const wins = verb(uids, context, ["gewinnst", "gewinnt", "gewinnt", "gewinnen"]);
  return `${people(uids, context)} ${wins} ${uids.length > 1 ? "je " : ""}${formatAmount(each, context.currency)}`;
}

const WIN_REASONS = {
  middle: "Die Mitte ist voll: halber Topf.",
  bottom: "Unten ist voll: ganzer Topf.",
  full: "Eine ganze Karte ist voll: ganzer Topf.",
};

/** Alle Gewinne einer Runde. Kommen Mitte und unten mit derselben Zahl, sind es zwei. */
export function winList(entries, context) {
  const wins = entries.filter(({ type }) => type in WIN_REASONS);
  return wins.map((entry, i) => ({
    title: winText(entry, context),
    reason: i ? "Unten ist auch voll: der Rest im Topf." : WIN_REASONS[entry.type],
  }));
}
