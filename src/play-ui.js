// Spielbildschirm: Topf, letzte Zahl, Rufen, eigene Karten, Ergebnis. Zeigt nur an, was
// play.js liefert, und meldet Eingaben per Callback.
import { CARDS } from "./cards.js";
import { HIGHEST_NUMBER } from "./game.js";
import { formatAmount } from "./money.js";
import { setText, showScreen } from "./ui.js";

const $ = (id) => document.getElementById(id);
const FLASH_MS = 2500;
const NEWS_MS = 5000;
const SHOWN_LAST = 4; // So viele Zahlen vor der aktuellen stehen daneben.
const ROW_NAMES = ["Oben", "In der Mitte", "Unten"];

function element(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

/** Startet eine CSS-Animation neu, auch wenn sie gerade erst lief. */
function animate(node, className) {
  node.classList.remove(className);
  void node.offsetWidth;
  node.classList.add(className);
}

export function createPlayUi({
  onLeave, onStartRound, onOpenLobby, onNext, onStone, onUndo, onTakeOver, onTap,
}) {
  let shown = {}; // Was zuletzt zu sehen war: { key, playing, count, newsCount, last }
  let cells = []; // Alle Felder mit Zahl: { button, number }
  let rows = []; // Alle Reihen: { nodes, numbers }
  let typed = "";
  let notice = null;
  let flashTimer = null;

  $("play-leave").addEventListener("click", onLeave);
  $("btn-again").addEventListener("click", onStartRound);
  $("btn-lobby").addEventListener("click", onOpenLobby);
  $("btn-next").addEventListener("click", onNext);
  $("btn-undo").addEventListener("click", onUndo);
  $("btn-takeover").addEventListener("click", onTakeOver);
  $("play-cards").addEventListener("click", ({ target }) => {
    const button = target.closest("button");
    if (button) onTap(Number(button.textContent));
  });
  $("stone-keys").addEventListener("click", ({ target }) => {
    const { digit } = target.closest("button")?.dataset ?? {};
    if (digit) type(`${typed.length < 2 ? typed : ""}${digit}`);
  });
  $("btn-stone").addEventListener("click", () => {
    const number = Number(typed);
    type("");
    onStone(number);
  });
  $("btn-stone-clear").addEventListener("click", () => type(""));

  function type(text) {
    typed = text.replace(/^0/, "");
    renderNumber(shown.last);
  }

  /** Auf der Puppe steht die letzte Zahl, beim Eintippen eines Steins das Getippte. */
  function renderNumber(last) {
    const number = $("play-number");
    number.textContent = typed || (last ?? "");
    number.classList.toggle("is-typed", Boolean(typed));
    number.setAttribute("aria-label", typed ? `Eingetippt: ${typed}` : last ? `Gerufen: ${last}` : "Noch keine Zahl");
  }

  function buildCards(hand) {
    cells = [];
    rows = [];
    $("play-cards").replaceChildren(...hand.map((cardId) => {
      const grid = element("div", "grid");
      for (const row of CARDS[cardId]) {
        const nodes = row.map((number) => {
          if (!number) return element("div");
          const button = element("button", null, String(number));
          button.type = "button";
          cells.push({ button, number });
          return button;
        });
        rows.push({ nodes, numbers: row.filter((number) => number !== 0) });
        grid.append(...nodes);
      }
      return element("div", "card", grid, element("span", "card-id", `Karte ${cardId}`));
    }));
  }

  function renderCards({ hand, covered }) {
    for (const { button, number } of cells) button.setAttribute("aria-pressed", covered.has(number));
    for (const { nodes, numbers } of rows) {
      const full = numbers.every((number) => covered.has(number));
      nodes.forEach((node) => node.classList.toggle("is-full", full));
    }
    $("play-watching").hidden = hand.length > 0;
  }

  function renderGoals({ mode, pot, currency }) {
    const goals = mode === "full"
      ? [["Ganze Karte voll", `ganzer Topf ${formatAmount(pot, currency)}`]]
      : [
        ["Oben", "alle anderen legen nach"],
        ["Mitte", `halber Topf ${formatAmount(Math.floor(pot / 2), currency)}`],
        ["Unten", `ganzer Topf ${formatAmount(pot, currency)}`],
      ];
    $("play-goals").replaceChildren(...goals.map(([title, text]) => (
      element("li", null, element("b", null, title), text)
    )));
  }

  function renderCall({
    playing, isCaller, stones, drawn, callerName, canCall, canUndo, canTakeOver,
  }) {
    const typing = playing && isCaller && stones;
    const last = drawn.at(-1);
    $("play-call").hidden = !playing;
    $("play-call").classList.toggle("is-typing", typing);
    renderNumber(last);
    if (shown.count < drawn.length) animate($("play-number"), "is-new");

    $("btn-next").hidden = !isCaller || stones;
    $("btn-next").disabled = !canCall || drawn.length === HIGHEST_NUMBER;
    $("stone-keys").hidden = !typing;
    $("btn-stone").disabled = !canCall;
    $("call-text").hidden = isCaller;
    $("call-text").replaceChildren(element("b", null, `${callerName} ruft.`), ` ${drawn.length} von ${HIGHEST_NUMBER}`);
    $("play-last").replaceChildren(
      ...drawn.slice(-1 - SHOWN_LAST, -1).reverse().map((number) => element("li", null, String(number))),
    );
    $("play-last").hidden = typing || drawn.length < 2;

    const allCalled = drawn.length === HIGHEST_NUMBER;
    setText($("call-tip"), !playing ? null
      : allCalled ? "Alle Zahlen sind gerufen. Schaut noch einmal auf eure Karten."
        : !isCaller || drawn.length ? null
          : `${stones ? "Stein ziehen, Zahl eintippen, laut rufen." : "Lies die Zahl laut vor."} Deine Karten deckt die App ab.`);
    $("btn-undo").hidden = !canUndo;
    $("btn-undo").textContent = `Vertippt? ${last} zurücknehmen`;
    $("btn-takeover").hidden = !canTakeOver;
    $("btn-takeover").textContent = `Für ${callerName} weiterrufen`;
  }

  function renderResult({ playing, wins, pot, currency, isHost, round, next }) {
    $("play-result").hidden = playing;
    if (playing) return;
    $("result-wins").replaceChildren(...wins.flatMap(({ title, reason }) => (
      [element("h2", null, title), element("p", null, reason)]
    )));
    setText($("result-pot"), pot ? `Im Topf bleiben ${formatAmount(pot, currency)} für die nächste Runde.` : null);
    const nextCall = next.callerName ? `ruft ${next.callerName}` : "rufst du";
    $("result-next").textContent = isHost
      ? next.problem ?? `Als Nächstes ${nextCall}.`
      : `${next.hostName} startet die nächste Runde. Dann ${nextCall}.`;
    $("btn-again").hidden = !isHost;
    $("btn-again").disabled = Boolean(next.problem);
    $("btn-again").textContent = `Runde ${round + 1} starten`;
    $("btn-lobby").hidden = !isHost;
  }

  /** Kurzer Hinweis unten. Danach steht dort wieder, was dauerhaft gilt, zum Beispiel "Verbindung weg". */
  function flash(text, duration = FLASH_MS) {
    clearTimeout(flashTimer);
    setText($("play-toast"), text);
    animate($("play-toast"), "is-new");
    flashTimer = setTimeout(() => {
      flashTimer = null;
      setText($("play-toast"), notice);
    }, duration);
  }

  return {
    show(state) {
      const { key, playing, round, pot, balance, currency, hand, near, news, newsCount, drawn, isHost } = state;
      if (shown.key !== key) {
        shown = { key, playing, count: drawn.length, newsCount, last: drawn.at(-1) };
        type("");
        buildCards(hand);
        window.scrollTo(0, 0);
      }
      $("play-leave").textContent = isHost ? "Raum schließen" : "Raum verlassen";
      $("play-round").textContent = `Runde ${round}, im Topf`;
      $("play-pot").textContent = formatAmount(pot, currency);
      $("play-balance").textContent = formatAmount(balance, currency, { sign: true });
      setText($("play-news"), playing ? news : null);
      renderGoals(state);
      $("play-goals").hidden = !playing;
      renderCall(state);
      renderResult(state);
      renderCards(state);
      setText($("play-near"), near && (near.row === null
        ? `Karte ${near.cardId}: Es fehlt nur noch die ${near.number}.`
        : `Karte ${near.cardId}: ${ROW_NAMES[near.row]} fehlt nur noch die ${near.number}.`));
      $("play-all-title").textContent = `Alle gerufenen Zahlen (${drawn.length})`;
      $("play-all").textContent = [...drawn].sort((a, b) => a - b).join(" ");

      notice = state.notice;
      if (playing && shown.newsCount < newsCount) flash(news, NEWS_MS);
      else if (!flashTimer) setText($("play-toast"), notice);
      if (shown.playing && !playing) window.scrollTo(0, 0);
      shown = { key, playing, count: drawn.length, newsCount, last: drawn.at(-1) };
      showScreen("play");
    },

    /** number: Dieses Feld wackelt kurz, weil die Zahl noch nicht dran war. */
    flash(text, number) {
      flash(text);
      cells.filter((cell) => cell.number === number).forEach(({ button }) => animate(button, "is-wrong"));
    },
  };
}
