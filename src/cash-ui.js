// Kasse als Blatt von unten und die Abrechnung am Ende des Abends. Zeigt nur an, was online.js liefert.
import { formatAmount } from "./money.js";
import { element, setText, showScreen } from "./ui.js";

const $ = (id) => document.getElementById(id);

const line = (text, amount, className) => element(
  "li", className, element("span", null, text), element("strong", null, amount ?? ""),
);

export function createCashUi({ onLeave, onEnd, onResume, onShare }) {
  const dialog = $("cash-dialog");
  document.querySelectorAll(".cash").forEach((button) => {
    button.addEventListener("click", () => dialog.showModal());
  });
  $("btn-end").addEventListener("click", () => {
    dialog.close();
    onEnd();
  });
  $("result-end").addEventListener("click", onEnd);
  $("done-leave").addEventListener("click", onLeave);
  $("done-resume").addEventListener("click", onResume);
  $("done-share").addEventListener("click", onShare);

  const people = (list, currency) => list.map(({ name, amount, isMe }) => (
    line(name, formatAmount(amount, currency, { sign: true }), isMe ? "is-me" : null)
  ));

  return {
    /** Laufender Stand. rounds null: Es wurde noch keine Runde gespielt, dann gibt es keine Kasse. */
    update({ standings, pot, currency, rounds, canEnd }) {
      document.querySelectorAll(".cash").forEach((button) => { button.hidden = !rounds; });
      $("btn-end").hidden = !canEnd;
      $("result-end").hidden = !canEnd;
      if (!rounds) return;
      $("cash-list").replaceChildren(
        ...people(standings, currency),
        line("Im Topf", formatAmount(pot, currency), "is-pot"),
      );
      $("cash-history").hidden = !rounds.length;
      $("cash-rounds").replaceChildren(...rounds.flatMap(({ round, entries }) => [
        element("li", "ledger-head", `Runde ${round}`),
        ...entries.map(({ text, amount }) => line(text, amount)),
      ]));
    },

    /** Der Abend ist vorbei. mine: eigener Endstand, null fuer Leute, die nie mitgespielt haben. */
    showDone({ standings, transfers, mine, currency, isHost }) {
      $("done-leave").textContent = isHost ? "Raum schließen" : "Raum verlassen";
      $("done-mine").hidden = mine === null;
      if (mine !== null) $("done-balance").textContent = formatAmount(mine, currency, { sign: true });
      $("done-pay").hidden = !transfers.length;
      $("done-transfers").replaceChildren(...transfers.map(({ text, amount, isMine }) => (
        line(text, formatAmount(amount, currency), isMine ? "is-me" : null)
      )));
      $("done-list").replaceChildren(...people(standings, currency));
      $("done-resume").hidden = !isHost;
      if ($("screen-done").hidden) setText($("done-info"), null);
      showScreen("done");
    },

    showShareInfo(text) {
      setText($("done-info"), text);
    },
  };
}
