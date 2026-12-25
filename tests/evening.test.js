// Dauertest: viele ganze Spielabende mit Zufallswerten. Geld darf nie entstehen oder verschwinden.
import { createGame, drawNumber, evaluate, maxCardsEach, nextCaller } from "../src/game.js";
import { settle } from "../src/money.js";
import { createRng, randomInt, shuffle } from "../src/rng.js";
import { equal, ok, test } from "./harness.js";

const [EVENINGS, ROUNDS] = [60, 6];
const sum = ({ pot, balances }) => pot + Object.values(balances).reduce((a, b) => a + b, 0);

/** Spielt eine Runde. Jeder uebersieht ab und zu eine Zahl und tippt sie spaeter an. */
function playRound(game, rand) {
  const drawn = [];
  const marks = Object.fromEntries(Object.keys(game.hands).map((uid) => [uid, []]));
  for (let step = 0; !game.result; step++) {
    ok(step < 300);
    const number = drawNumber(drawn, rand);
    if (number !== null) drawn.push(number);
    // Erst tippt ein Teil der Runde, dann der Rest, dazwischen wird ausgewertet
    const uids = shuffle(Object.keys(marks), rand);
    const half = randomInt(rand, uids.length + 1);
    for (const group of [uids.slice(0, half), uids.slice(half)]) {
      for (const uid of group) marks[uid].push(...drawn.filter((n) => !marks[uid].includes(n) && rand() < 0.8));
      const { game: next, events } = evaluate(game, drawn, marks);
      equal(sum(next), 0);
      ok(next.pot >= 0);
      if (events.length) ok(evaluate(next, drawn, marks).game === next);
      else ok(next === game);
      game = next;
    }
  }
  return game;
}

test(`${EVENINGS} Abende mit je ${ROUNDS} Runden: Geld geht immer auf`, () => {
  for (let seed = 1; seed <= EVENINGS; seed++) {
    const rand = createRng(seed);
    const uids = Array.from({ length: 2 + randomInt(rand, 9) }, (_, i) => `p${i}`);
    const stake = 1 + randomInt(rand, 200);
    let [state, callerUid] = [{ pot: 0, balances: {} }, undefined];
    for (let round = 1; round <= ROUNDS; round++) {
      callerUid = nextCaller(uids, callerUid);
      const roster = uids.map((uid) => ({ uid, cards: 1 + randomInt(rand, maxCardsEach(uids.length)) }));
      const mode = rand() < 0.3 ? "full" : "rows";
      const { pot, balances } = state;
      state = playRound(createGame({ round, roster, callerUid, mode, stake, pot, balances }, rand), rand);
      if (state.result.type !== "middle") ok(state.pot < uids.length);
    }
    const { balances, transfers } = settle(state.pot, state.balances);
    for (const { from, to, amount } of transfers) {
      balances[from] += amount;
      balances[to] -= amount;
    }
    ok(Object.values(balances).every((value) => value === 0));
    ok(transfers.length < uids.length);
  }
});
