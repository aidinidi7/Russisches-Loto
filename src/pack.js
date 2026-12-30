// Uebersetzt zwischen der App (Listen) und Firebase (kurze Texte und { uid: true }).
// Firebase kennt keine leeren Listen und kein null, solche Felder fehlen dort einfach.

const joinIds = (ids) => ids.join(".");
const splitIds = (text) => (text ? String(text).split(".").map(Number) : []);
const toFlags = (uids) => Object.fromEntries(uids.map((uid) => [uid, true]));
const fromFlags = (flags) => Object.keys(flags ?? {});
const mapValues = (object, change) => Object.fromEntries(
  Object.entries(object ?? {}).map(([key, value]) => [key, change(value)]),
);
const numbersOf = (data) => Object.keys(data ?? {}).map((key) => Number(key.slice(1)));

/** Schluessel in Firebase. Der Buchstabe davor verhindert, dass Firebase daraus Listen macht. */
export const roundKey = (round) => `r${round}`;
export const numberKey = (number) => `n${number}`;
export const entryKey = (index) => `e${String(index).padStart(4, "0")}`;

export function packGame({ hands, tops, autoCover, result, ...rest }) {
  return {
    ...rest,
    hands: mapValues(hands, joinIds),
    ...(tops?.length && { tops: joinIds(tops) }),
    ...(autoCover?.length && { autoCover: toFlags(autoCover) }),
    ...(result && { result: { ...result, winners: toFlags(result.winners) } }),
  };
}

function unpackGame({ hands, tops, autoCover, result, ...rest }) {
  return {
    ...rest,
    hands: mapValues(hands, splitIds),
    tops: splitIds(tops),
    autoCover: fromFlags(autoCover),
    result: result ? { ...result, winners: fromFlags(result.winners) } : null,
  };
}

export function packEntry({ uids, ...rest }) {
  return { ...rest, uids: toFlags(uids) };
}

/** Raum aus Firebase in der Form, mit der die App rechnet. null bleibt null (Raum geschlossen). */
export function unpackRoom(data) {
  if (!data) return null;
  const log = Object.entries(data.log ?? {})
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([, { uids, ...rest }]) => ({ ...rest, uids: fromFlags(uids) }));
  return { ...data, game: unpackGame(data.game), log };
}

/** Gerufene Zahlen in der Reihenfolge, in der sie gerufen wurden. */
export function unpackDrawn(data) {
  return numbersOf(data).sort((a, b) => data[numberKey(a)] - data[numberKey(b)]);
}

export function unpackMarks(data) {
  return numbersOf(data).sort((a, b) => a - b);
}
