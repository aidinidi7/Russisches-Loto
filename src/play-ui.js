// Spielbildschirm: Topf, letzte Zahl, Rufen, eigene Karten, Ergebnis. Zeigt nur an, was
// play.js liefert, und meldet Eingaben per Callback.
import { CARDS } from "./cards.js";
import { HIGHEST_NUMBER } from "./game.js";
import { formatAmount } from "./money.js";
import { closeDialogs, element, setRules, setText, showScreen } from "./ui.js";

const $ = (id) => document.getElementById(id);
const FLASH_MS = 2500;
const NEWS_MS = 5000;
const SHOWN_LAST = 4; // So viele Zahlen vor der aktuellen stehen daneben.

/** Startet eine CSS-Animation neu, auch wenn sie gerade erst lief. */
function animate(node, className) {
  node.classList.remove(className);
  void node.offsetWidth;
  node.classList.add(className);
}

export function createPlayUi({
  onLeave, onStartRound, onOpenLobby, onNext, onTakeOver, onTap,
}) {
  let shown = {}; // Was zuletzt zu sehen war: { key, playing, count, newsCount }
  let cells = []; // Alle Felder mit Zahl: { button, number }
  let rows = []; // Alle Reihen: { nodes, numbers }
  let notice = null;
  let flashTimer = null;

  $("play-leave").addEventListener("click", onLeave);
  $("btn-again").addEventListener("click", onStartRound);
  $("btn-lobby").addEventListener("click", onOpenLobby);
  $("btn-next").addEventListener("click", onNext);
  $("btn-takeover").addEventListener("click", onTakeOver);
  $("play-cards").addEventListener("click", ({ target }) => {
    const button = target.closest("button");
    if (button) onTap(Number(button.textContent));
  });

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
      const card = element("div", "card", grid, element("span", "card-id", String(cardId)));
      card.setAttribute("role", "group");
      card.setAttribute("aria-label", `Karte ${cardId}`);
      return card;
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

  function renderCall({
    playing, isCaller, stones, listens, drawn, callerName, canCall, canTakeOver,
  }) {
    const last = listens ? null : drawn.at(-1);
    $("play-call").hidden = !playing;
    $("play-call").classList.toggle("is-quiet", stones || listens);
    $("play-number").hidden = stones || listens;
    $("play-number").textContent = last ?? "";
    $("play-number").setAttribute("aria-label", last ? `Gerufen: ${last}` : "Noch keine Zahl");
    if (shown.count < drawn.length) animate($(listens ? "call-text" : "play-number"), "is-new");

    $("btn-next").hidden = !isCaller || stones;
    $("btn-next").disabled = !canCall || drawn.length === HIGHEST_NUMBER;
    $("call-text").hidden = isCaller && !stones;
    $("call-text").replaceChildren(...stones
      ? [element("b", null, isCaller ? "Du ziehst" : `${callerName} zieht`)]
      : [element("b", null, `${callerName} ruft.`), ` ${drawn.length} von ${HIGHEST_NUMBER}`]);
    $("play-last").replaceChildren(
      ...(listens ? [] : drawn).slice(-1 - SHOWN_LAST, -1).reverse().map((number) => element("li", null, String(number))),
    );
    $("play-last").hidden = listens || drawn.length < 2;

    setText($("call-tip"), playing && drawn.length === HIGHEST_NUMBER
      ? "Alles gerufen. Schaut noch mal auf eure Karten." : null);
    $("btn-takeover").hidden = !canTakeOver;
    $("btn-takeover").textContent = `Für ${callerName} weiterrufen`;
  }

  function renderResult({ playing, wins, isHost, round, startProblem }) {
    $("play-result").hidden = playing;
    if (playing) return;
    $("result-wins").replaceChildren(...wins.flatMap(({ title, reason }) => (
      [element("h2", null, title), element("p", null, reason)]
    )));
    setText($("result-problem"), isHost ? startProblem : null);
    $("btn-again").hidden = !isHost;
    $("btn-again").disabled = Boolean(startProblem);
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
        shown = { key, playing, count: drawn.length, newsCount };
        buildCards(hand);
        window.scrollTo(0, 0);
      }
      $("play-leave").textContent = isHost ? "Raum schließen" : "Raum verlassen";
      $("play-round").textContent = `Runde ${round}, im Topf`;
      $("play-pot").textContent = formatAmount(pot, currency);
      $("play-balance").textContent = formatAmount(balance, currency, { sign: true });
      setRules(state.mode);
      renderCall(state);
      renderResult(state);
      renderCards(state);
      setText($("play-near"), near && `Karte ${near.cardId}: nur noch die ${near.number}`);
      $("play-all-box").hidden = state.stones || state.listens;
      $("play-all-title").textContent = `Alle gerufenen Zahlen (${drawn.length})`;
      $("play-all").textContent = state.listens ? "" : [...drawn].sort((a, b) => a - b).join(" ");

      notice = state.notice;
      if (playing && shown.newsCount < newsCount) flash(news, NEWS_MS);
      else if (!flashTimer) setText($("play-toast"), notice);
      if (shown.playing && !playing) {
        window.scrollTo(0, 0);
        closeDialogs(); // Eine offene Frage wie "Mitte voll?" hat sich erledigt.
      }
      shown = { key, playing, count: drawn.length, newsCount };
      showScreen("play");
    },

    /** numbers: Diese Felder wackeln kurz, weil die Zahlen noch nicht dran waren. */
    flash(text, numbers = []) {
      flash(text);
      cells.filter((cell) => numbers.includes(cell.number)).forEach(({ button }) => animate(button, "is-wrong"));
    },
  };
}
