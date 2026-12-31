// Lobby: Raumcode, Spielerliste, Einstellungen. Kennt weder Firebase noch Spielregeln, zeigt
// nur an, was online.js liefert, und meldet Eingaben per Callback.
import { formatAmount } from "./money.js";
import { createStepper, setRules, setText, showScreen } from "./ui.js";

const $ = (id) => document.getElementById(id);
const TONES = 3; // So viele Puppenfarben gibt es in theme.css.

const cardsText = (count) => (count === 1 ? "1 Karte" : `${count} Karten`);

export function createLobbyUi({
  onLeave, onShare, onStart, onSetting, onStepStake, onStepCards, onStepPlayer, onCaller, onRemove,
}) {
  const settings = $("lobby-settings");
  const playerDialog = $("player-dialog");
  const stake = createStepper($("step-stake"), onStepStake);
  const cards = createStepper($("step-cards"), onStepCards);
  const playerCards = createStepper($("step-player"), (direction) => onStepPlayer(openUid, direction));
  let openUid = null; // Wessen Karten der Host gerade aendert.
  let shownPlayers = "";

  $("btn-leave").addEventListener("click", onLeave);
  $("btn-share").addEventListener("click", onShare);
  $("btn-start").addEventListener("click", onStart);
  settings.addEventListener("submit", (event) => event.preventDefault());
  settings.addEventListener("change", ({ target }) => onSetting({ [target.name]: target.value }));
  $("btn-caller").addEventListener("click", () => onCaller(openUid));
  $("btn-remove").addEventListener("click", () => {
    const uid = openUid;
    playerDialog.close();
    onRemove(uid);
  });
  playerDialog.addEventListener("close", () => { openUid = null; });

  function createPlayer({ uid, name, online, isHost, isCaller, cards: count }, index, canEdit) {
    const doll = document.createElement("span");
    doll.className = "emblem";
    doll.dataset.tone = index % TONES;
    doll.setAttribute("aria-hidden", "true");

    const label = document.createElement("span");
    label.className = "player-name";
    const strong = document.createElement("b");
    strong.textContent = name;
    const small = document.createElement("small");
    small.textContent = [isHost && "Host", isCaller && "ruft die Zahlen", !online && "offline"]
      .filter(Boolean).join(", ");
    label.append(strong, small);

    const amount = document.createElement("span");
    amount.className = "player-cards";
    amount.textContent = cardsText(count);

    const row = document.createElement("li");
    row.className = online ? "player" : "player is-offline";
    if (canEdit) {
      const button = document.createElement("button");
      button.type = "button";
      button.append(doll, label, amount);
      button.addEventListener("click", () => openPlayer(uid));
      row.append(button);
    } else {
      row.append(doll, label, amount);
    }
    return row;
  }

  let state = null;

  function openPlayer(uid) {
    openUid = uid;
    renderPlayerDialog();
    playerDialog.showModal();
  }

  function renderPlayerDialog() {
    const player = state.players.find(({ uid }) => uid === openUid);
    if (!player) {
      if (playerDialog.open) playerDialog.close();
      return;
    }
    $("player-title").textContent = player.name;
    playerCards.set({
      text: String(player.cards), canLess: player.cards > 1, canMore: player.cards < player.maxCards,
    });
    $("btn-caller").disabled = player.isCaller;
    $("btn-caller").textContent = player.isCaller ? "Ruft die Zahlen" : "Soll die Zahlen rufen";
    $("btn-remove").hidden = player.isMe;
  }

  function renderSettings({ settings: values, stakeSteps, cardSteps, stake: amount, currencyFixed }) {
    for (const key of ["mode", "draw", "currency"]) settings.elements[key].value = values[key];
    settings.elements.numbers.value = values.numbers ?? "show";
    settings.querySelector("[data-key=numbers]").hidden = values.draw !== "app"; // Echte Steine zeigt die App nie.
    settings.querySelector("[data-key=currency]").disabled = currencyFixed;
    stake.set({ text: formatAmount(amount, values.currency), ...stakeSteps });
    cards.set({ text: String(values.cards), ...cardSteps });
  }

  function renderSummary({ settings: values, stake: amount }) {
    const rows = [
      ["Gewonnen wird mit", values.mode === "full" ? "Ganze Karte" : "Reihen"],
      ["Einsatz je Karte", formatAmount(amount, values.currency)],
      ["Zahlen ziehen", values.draw === "app" ? "Die App" : "Echte Steine"],
      ...(values.draw === "app" && values.numbers === "listen" ? [["Gerufene Zahlen", "Nur hören"]] : []),
    ];
    $("lobby-summary").replaceChildren(...rows.map(([term, value]) => {
      const row = document.createElement("div");
      row.className = "setting";
      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      dt.textContent = term;
      dd.textContent = value;
      row.append(dt, dd);
      return row;
    }));
  }

  return {
    /** entered: gerade erst in diesen Raum gekommen. */
    show(next, { entered }) {
      state = next;
      const { code, players, isHost, status, problem } = state;
      if (entered) setText($("share-info"), null);
      $("btn-leave").textContent = isHost ? "Raum schließen" : "Raum verlassen";
      setRules(state.settings.mode);
      $("lobby-code").textContent = code;
      $("lobby-count").textContent = players.length === 1 ? "1 Person" : `${players.length} Personen`;

      // Nur bei Aenderungen neu aufbauen, sonst geht ein Tippen im selben Moment verloren.
      const key = JSON.stringify([isHost, players]);
      if (key !== shownPlayers) {
        shownPlayers = key;
        $("lobby-players").replaceChildren(...players.map((player, i) => createPlayer(player, i, isHost)));
      }
      $("lobby-tip").hidden = !isHost;
      settings.hidden = !isHost;
      $("lobby-summary").hidden = isHost;
      if (isHost) renderSettings(state);
      else renderSummary(state);
      if (openUid) renderPlayerDialog();
      $("lobby-status").textContent = status;
      $("btn-start").hidden = !isHost;
      $("btn-start").disabled = Boolean(problem);
      const host = players.find((player) => player.isHost);
      setText($("lobby-wait"), isHost ? null : `${host?.name ?? "Der Host"} startet die Runde.`);
      showScreen("lobby");
    },

    showShareInfo(text) {
      setText($("share-info"), text);
    },
  };
}
