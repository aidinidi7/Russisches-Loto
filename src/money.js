// Kasse: Pruefsumme, Abrechnung am Ende des Abends und Anzeige von Betraegen.
// Alle Betraege sind ganze Zahlen (Cent oder Taler).

/** Geld darf nie entstehen oder verschwinden: Alle Staende plus Topf ergeben immer 0. */
export function assertBalanced(pot, balances) {
  const sum = Object.values(balances).reduce((a, b) => a + b, pot);
  if (sum !== 0) throw Object.assign(new Error("money"), { code: "money" });
}

/**
 * Verteilt den Rest im Topf gleichmaessig und gleicht danach alle Staende aus.
 * Es zahlt immer, wer am weitesten hinten liegt, an den, der am weitesten vorn liegt. So bleiben es wenige Ueberweisungen.
 */
export function settle(pot, balances) {
  assertBalanced(pot, balances);
  const uids = Object.keys(balances);
  const share = uids.length ? Math.floor(pot / uids.length) : 0;
  const extra = pot - share * uids.length;
  const shared = Object.fromEntries(uids.map((uid, i) => [uid, balances[uid] + share + (i < extra ? 1 : 0)]));

  const left = { ...shared };
  const transfers = [];
  while (uids.some((uid) => left[uid] > 0)) {
    const from = uids.reduce((a, b) => (left[b] < left[a] ? b : a));
    const to = uids.reduce((a, b) => (left[b] > left[a] ? b : a));
    const amount = Math.min(-left[from], left[to]);
    left[from] += amount;
    left[to] -= amount;
    transfers.push({ from, to, amount });
  }
  return { balances: shared, transfers };
}

/** currency: "euro" (amount in Cent) oder "play" (amount in Taler). sign zeigt bei Gewinnen ein Plus. */
export function formatAmount(amount, currency, { sign = false } = {}) {
  const text = currency === "play"
    ? `${amount.toLocaleString("de-DE")} Taler`
    : (amount / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
  return sign && amount > 0 ? `+${text}` : text;
}
