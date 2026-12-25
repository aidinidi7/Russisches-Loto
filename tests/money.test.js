import { formatAmount, settle } from "../src/money.js";
import { equal, ok, test, throws } from "./harness.js";

/** Nach allen Ueberweisungen muss jeder bei 0 stehen. */
function afterTransfers({ balances, transfers }) {
  const left = { ...balances };
  for (const { from, to, amount } of transfers) {
    left[from] += amount;
    left[to] -= amount;
  }
  return Object.values(left);
}

test("Abrechnung: einer zahlt an zwei", () => {
  equal(settle(0, { a: -300, b: 200, c: 100 }).transfers, [
    { from: "a", to: "b", amount: 200 }, { from: "a", to: "c", amount: 100 },
  ]);
});
test("Abrechnung: Rest im Topf wird gleich verteilt, übrige Cents an die Ersten", () => {
  equal(settle(5, { a: -5, b: 0, c: 0 }).balances, { a: -3, b: 2, c: 1 });
});
test("Abrechnung: alle gleichauf, niemand überweist", () => {
  equal(settle(300, { a: -100, b: -100, c: -100 }), { balances: { a: 0, b: 0, c: 0 }, transfers: [] });
});
test("Abrechnung: geht auf, höchstens eine Überweisung weniger als Personen", () => {
  const result = settle(250, { a: -700, b: 325, c: -150, d: 400, e: -125 });
  equal(afterTransfers(result), [0, 0, 0, 0, 0]);
  ok(result.transfers.length <= 4 && result.transfers.every(({ amount }) => amount > 0));
});
test("Abrechnung: eine Kasse, die nicht aufgeht, fällt auf statt endlos zu rechnen", () => {
  throws(() => settle(10, { a: 0, b: 0 }), "money");
});
test("Abrechnung: ohne Runde ist nichts zu tun", () => equal(settle(0, {}), { balances: {}, transfers: [] }));

const plain = (text) => text.replaceAll("\u00a0", " ");
test("Beträge in Euro", () => {
  equal([1150, -300, 0, 5, 123456].map((n) => plain(formatAmount(n, "euro"))), ["11,50 €", "-3,00 €", "0,00 €", "0,05 €", "1.234,56 €"]);
});
test("Beträge in Spielgeld", () => {
  equal([50, -3, 1, 1500].map((n) => plain(formatAmount(n, "play"))), ["50 Taler", "-3 Taler", "1 Taler", "1.500 Taler"]);
});
test("Beträge mit Vorzeichen", () => {
  equal([100, -100, 0].map((n) => plain(formatAmount(n, "euro", { sign: true }))), ["+1,00 €", "-1,00 €", "0,00 €"]);
});
