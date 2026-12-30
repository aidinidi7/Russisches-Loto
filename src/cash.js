// Kasse: Staende, Verlauf und Abrechnung in der Form, in der sie angezeigt und geteilt werden.
// Gerechnet wird in money.js.
import { formatAmount, settle } from "./money.js";
import { joinNames } from "./texts.js";

const GOALS = { top: "oben", middle: "Mitte", bottom: "unten", full: "ganze Karte" };

/** Alle, die heute mitgespielt haben. Wer vorn liegt, steht oben. */
export function standings(balances, names, me) {
  return Object.entries(balances)
    .map(([uid, amount]) => ({ name: names[uid], amount, isMe: uid === me }))
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, "de"));
}

/** Wer in welcher Runde was voll hatte, die neueste Runde zuerst. amount ist null, wenn nur nachgelegt wurde. */
export function history(log, names, currency) {
  const rounds = new Map();
  for (const { type, round, uids, each } of log) {
    if (!(type in GOALS)) continue;
    if (!rounds.has(round)) rounds.set(round, []);
    rounds.get(round).push({
      text: `${joinNames(uids.map((uid) => names[uid]))}, ${GOALS[type]}`,
      amount: type === "top" ? null : `${uids.length > 1 ? "je " : ""}${formatAmount(each, currency)}`,
    });
  }
  return [...rounds].map(([round, entries]) => ({ round, entries })).reverse();
}

/** Abrechnung am Ende: Der Rest im Topf ist verteilt, die eigenen Ueberweisungen stehen zuerst. */
export function closing({ pot, balances, names }, me) {
  const { balances: final, transfers } = settle(pot, balances);
  const isMine = ({ from, to }) => from === me || to === me;
  return {
    standings: standings(final, names, me),
    transfers: [...transfers.filter(isMine), ...transfers.filter((transfer) => !isMine(transfer))],
  };
}

/** "Lena an Oma", aus eigener Sicht "Du an Oma" oder "Lena an dich". */
export function transferText({ from, to }, names, me = null) {
  return `${from === me ? "Du" : names[from]} an ${to === me ? "dich" : names[to]}`;
}

/** Abrechnung als Text fuer die Familiengruppe. Bei Spielgeld wird nichts ueberwiesen. */
export function shareText({ title, date, game, currency }) {
  const { standings: people, transfers } = closing(game, null);
  const pay = currency === "euro"
    ? transfers.map((transfer) => `${transferText(transfer, game.names)}: ${formatAmount(transfer.amount, currency)}`)
    : [];
  return [
    `${title}, ${date}`,
    ...(pay.length ? ["", ...pay] : []),
    "",
    ...people.map(({ name, amount }) => `${name}: ${formatAmount(amount, currency, { sign: true })}`),
  ].join("\n");
}
