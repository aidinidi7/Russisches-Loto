// Verbindet Firebase (sync.js), Raum-Logik (room.js) und Screens. Vorlage: imposter-game.
import { buildRoomUrl, isRoomCode } from "./invite.js";
import { MAX_CARDS, MIN_PLAYERS } from "./game.js";
import { formatAmount } from "./money.js";
import {
  lobbyState, maxCardsFor, maxDefaultCards, normalizeName, stepStake, validateName,
} from "./room.js";
import { shareLink } from "./share.js";
import { loadOnline, saveOnline } from "./storage.js";
import { createSync } from "./sync.js";
import { createLobbyUi } from "./lobby-ui.js";
import { createStartUi } from "./start-ui.js";
import { confirm } from "./ui.js";

const ERROR_TEXTS = {
  "not-found": "Diesen Raum gibt es nicht.",
  full: "Der Raum ist voll.",
  "name-taken": "Diesen Namen gibt es hier schon.",
  version: "Es gibt eine neue Version. Bitte lade die Seite neu.",
  unavailable: "Keine Verbindung. Schau, ob du Internet hast, und versuch es noch einmal.",
  denied: "Das hat nicht geklappt. Bitte versuch es noch einmal.",
};
const errorText = (error) => ERROR_TEXTS[error.code] ?? ERROR_TEXTS.unavailable;

/** So lange darf die Verbindung weg sein, bevor ein Hinweis kommt. Kurze Aussetzer sind normal. */
const DISCONNECT_NOTICE_MS = 2500;

export function createOnline() {
  let syncPromise = null;
  // Der Raum, in dem dieses Handy gerade ist: { sync, code, room, connected, problem, stop }
  let session = null;
  let joinMode = "join";
  // Zaehlt Wechsel zwischen den Screens. Eine Verbindung, die erst fertig wird, wenn man
  // schon woanders ist, darf einen nicht zurueckholen.
  let step = 0;

  const start = createStartUi({
    onHost: () => openJoin("host"),
    onJoin: () => openJoin("join"),
    onBack: () => openHome(),
    onSubmit: submitJoin,
  });

  const lobby = createLobbyUi({
    onLeave: leave,
    onShare: async () => lobby.showShareInfo(await shareLink(buildRoomUrl(session.code))),
    onSetting: (changes) => write((sync, code) => sync.setSettings(code, changes)),
    onStepStake: changeStake,
    onStepCards: changeDefaultCards,
    onStepPlayer: changePlayerCards,
    onCaller: (uid) => write((sync, code) => sync.setSettings(code, { nextCaller: uid })),
    onRemove: removePlayer,
  });

  /** Firebase wird erst hier geladen, die Startseite ist also auch ohne Netz sofort da. */
  function connect() {
    syncPromise ??= createSync().catch((error) => {
      syncPromise = null;
      throw error;
    });
    return syncPromise;
  }

  function openHome(notice) {
    step += 1;
    start.showHome({ notice });
  }

  function openJoin(mode, code) {
    step += 1;
    joinMode = mode;
    start.showJoin({ mode, code, name: loadOnline().name });
  }

  async function submitJoin({ code, name: rawName }) {
    const mode = joinMode;
    const name = normalizeName(rawName);
    const problem = mode !== "host" && !isRoomCode(code)
      ? "Der Raumcode hat vier Ziffern."
      : validateName(name, []);
    start.showError(problem);
    if (problem) return;

    const mine = ++step;
    start.setBusy(true);
    try {
      const sync = await connect();
      if (mine !== step) return;
      const joined = mode === "host" ? await sync.createRoom({ name }) : code;
      if (mode !== "host") await sync.joinRoom(code, name);
      if (mine !== step) {
        // Schon wieder zurueckgegangen, bevor der Raum fertig war.
        (mode === "host" ? sync.closeRoom(joined) : sync.leaveRoom(joined)).catch(() => {});
        return;
      }
      const previous = loadOnline().code;
      if (previous && previous !== joined) sync.leaveRoom(previous).catch(() => {});
      enter(sync, joined, name);
    } catch (error) {
      if (mine === step) start.showError(errorText(error));
    } finally {
      if (mine === step) start.setBusy(false);
    }
  }

  function enter(sync, code, name) {
    session?.stop();
    saveOnline({ name, code });
    const current = { sync, code, room: null, connected: true, problem: null, stop: null };
    session = current;
    let noticeTimer = null;
    const stopWatching = sync.watchRoom(code, (room) => {
      if (session === current) handleRoom(room);
    }, (connected) => {
      clearTimeout(noticeTimer);
      const apply = () => {
        current.connected = connected;
        if (session === current && current.room) render();
      };
      if (connected) apply();
      else noticeTimer = setTimeout(apply, DISCONNECT_NOTICE_MS);
    });
    current.stop = () => {
      clearTimeout(noticeTimer);
      stopWatching();
    };
  }

  function exit(notice) {
    session?.stop();
    session = null;
    saveOnline({ ...loadOnline(), code: null });
    openHome(notice);
  }

  function handleRoom(room) {
    if (!room) {
      exit("Der Host hat den Raum geschlossen.");
    } else if (!room.players?.[session.sync.uid]) {
      exit("Der Host hat dich entfernt.");
    } else {
      const entered = !session.room;
      session.room = room;
      render(entered);
    }
  }

  function render(entered = false) {
    const { sync, code, room } = session;
    const { settings, game } = room;
    const state = lobbyState(room);
    lobby.show({
      ...state,
      code,
      settings,
      isHost: room.hostUid === sync.uid,
      players: state.players.map((player) => ({
        ...player, isMe: player.uid === sync.uid, maxCards: maxCardsFor(room, player.uid),
      })),
      stakeSteps: {
        canLess: stepStake(state.stake, -1) < state.stake,
        canMore: stepStake(state.stake, 1) > state.stake,
      },
      cardSteps: { canLess: settings.cards > 1, canMore: settings.cards < maxDefaultCards(room) },
      currencyFixed: game.round > 0,
      status: statusText(state),
    }, { entered });
  }

  function statusText({ cardCount, cardsLeft, pot, problem }) {
    const { connected, room: { settings } } = session;
    if (!connected) return "Verbindung weg, ich versuche es weiter.";
    if (session.problem) return session.problem;
    if (problem === "players") return `Ihr braucht mindestens ${MIN_PLAYERS} Leute.`;
    if (problem === "cards") return `Es gibt nur ${cardCount + cardsLeft} Karten. Jemand muss weniger nehmen.`;
    return `${cardCount} Karten, im Topf ${formatAmount(pot, settings.currency)}`;
  }

  /** Aenderung des Hosts. Das eigene Handy zeigt sie sofort, bei einem Fehler springt sie zurueck. */
  function write(send) {
    const current = session;
    current.problem = null;
    send(current.sync, current.code).catch((error) => {
      if (session !== current) return;
      current.problem = errorText(error);
      render();
    });
  }

  function changeStake(direction) {
    const { settings } = session.room;
    const key = settings.mode === "full" ? "fullStake" : "stake";
    write((sync, code) => sync.setSettings(code, { [key]: stepStake(settings[key], direction) }));
  }

  function changeDefaultCards(direction) {
    const { room } = session;
    const cards = Math.min(room.settings.cards + direction, maxDefaultCards(room), MAX_CARDS);
    if (cards >= 1) write((sync, code) => sync.setSettings(code, { cards }));
  }

  function changePlayerCards(uid, direction) {
    const { room } = session;
    const current = room.cards?.[uid] ?? room.settings.cards;
    const cards = Math.min(current + direction, maxCardsFor(room, uid));
    if (cards < 1) return;
    write((sync, code) => sync.setCards(code, uid, cards === room.settings.cards ? null : cards));
  }

  async function removePlayer(uid) {
    const { sync, code, room } = session;
    const confirmed = await confirm({
      title: `${room.players[uid].name} entfernen?`,
      text: "Mit dem Raumcode kann man wieder beitreten.",
      confirmLabel: "Entfernen",
    });
    if (confirmed && session?.code === code) write(() => sync.removePlayer(code, uid));
  }

  async function leave() {
    const { sync, code, room } = session;
    const isHost = room.hostUid === sync.uid;
    if (isHost) {
      const confirmed = await confirm({
        title: "Raum schließen?", text: "Dann ist der Raum für alle zu.", confirmLabel: "Schließen",
      });
      if (!confirmed || session?.code !== code) return;
    }
    exit();
    (isHost ? sync.closeRoom(code) : sync.leaveRoom(code)).catch(() => {});
  }

  /** Zurueck in den Raum, in dem dieses Handy zuletzt war. Liefert false, wenn es keinen gibt. */
  function resume() {
    const { name, code } = loadOnline();
    if (!code || !name) return false;
    openHome(`Verbinde mit Raum ${code} ...`);
    const mine = step;
    connect()
      .then(async (sync) => {
        await sync.joinRoom(code, name);
        if (mine === step) enter(sync, code, name);
      })
      .catch((error) => {
        if (mine !== step) return;
        // Ohne Netz den Raum merken, ein Neuladen fuehrt dann wieder hinein.
        if (error.code === "not-found") saveOnline({ name, code: null });
        openHome(errorText(error));
      });
    return true;
  }

  /** Einladungslink geoeffnet: Wer schon in diesem Raum ist, kommt ohne Namenseingabe zurueck. */
  function openLink(code) {
    if (loadOnline().code === code && resume()) return;
    openJoin("link", code);
  }

  return { openHome, openLink, resume };
}
