import { closing, history, shareText, standings, transferText } from "../src/cash.js";
import { equal, test } from "./harness.js";

const NAMES = { a: "Lena", b: "Viktor", c: "Oma" };
const plain = (text) => text.replaceAll("\u00a0", " ");

test("Kasse: wer vorn liegt, steht oben, bei Gleichstand nach Namen", () => {
  equal(standings({ a: -175, b: -175, c: 350 }, NAMES, "b"), [
    { name: "Oma", amount: 350, isMe: false },
    { name: "Lena", amount: -175, isMe: false },
    { name: "Viktor", amount: -175, isMe: true },
  ]);
});
test("Kasse: Verlauf, neueste Runde zuerst, Runden ohne Ereignis fehlen", () => {
  const log = [
    { type: "start", round: 1, uids: ["a"], each: 50, pot: 300 },
    { type: "top", round: 1, uids: ["b"], each: 50, pot: 500 },
    { type: "middle", round: 1, uids: ["a", "c"], each: 125, pot: 250 },
    { type: "start", round: 2, uids: ["b"], each: 50, pot: 550 },
    { type: "bottom", round: 2, uids: ["c"], each: 550, pot: 0 },
    { type: "start", round: 3, uids: ["c"], each: 50, pot: 300 },
  ];
  const lines = history(log, NAMES, "euro").map(({ round, entries }) => [round, ...entries.map(({ text, amount }) => [text, amount && plain(amount)])]);
  equal(lines, [
    [2, ["Oma, unten", "5,50 €"]],
    [1, ["Viktor, oben", null], ["Lena und Oma, Mitte", "je 1,25 €"]],
  ]);
});

test("Abend beenden: Rest im Topf ist verteilt, eigene Überweisungen stehen zuerst", () => {
  const result = closing({ pot: 300, balances: { a: -350, b: -250, c: 300 }, names: NAMES }, "b");
  equal(result.standings.map(({ name, amount }) => [name, amount]), [["Oma", 400], ["Viktor", -150], ["Lena", -250]]);
  equal(result.transfers, [{ from: "b", to: "c", amount: 150 }, { from: "a", to: "c", amount: 250 }]);
});
test("Abend beenden: wer schon weg ist, steht mit drin", () => {
  const result = closing({ pot: 0, balances: { a: -100, weg: 100 }, names: { ...NAMES, weg: "Papa" } }, "c");
  equal(result.standings.map(({ name }) => name), ["Papa", "Lena"]);
  equal(result.transfers, [{ from: "a", to: "weg", amount: 100 }]);
});
test("Überweisung aus eigener Sicht", () => {
  const transfer = { from: "a", to: "c", amount: 100 };
  equal(["a", "c", "b", null].map((me) => transferText(transfer, NAMES, me)), ["Du an Oma", "Lena an dich", "Lena an Oma", "Lena an Oma"]);
});

const GAME = { pot: 0, balances: { a: -175, b: -200, c: 375 }, names: NAMES };
test("Teilen: Überweisungen und Stände mit Namen, ohne Du", () => {
  equal(plain(shareText({ title: "Russisches Loto", date: "30.12.2026", game: GAME, currency: "euro" })), [
    "Russisches Loto, 30.12.2026", "", "Viktor an Oma: 2,00 €", "Lena an Oma: 1,75 €", "",
    "Oma: +3,75 €", "Lena: -1,75 €", "Viktor: -2,00 €",
  ].join("\n"));
});
test("Teilen: bei Spielgeld nur die Stände", () => {
  equal(plain(shareText({ title: "Russisches Loto", date: "30.12.2026", game: GAME, currency: "play" })), [
    "Russisches Loto, 30.12.2026", "", "Oma: +375 Taler", "Lena: -175 Taler", "Viktor: -200 Taler",
  ].join("\n"));
});
