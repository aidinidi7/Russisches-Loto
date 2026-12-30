// Verbindet Firebase (sync.js), Raum-Logik (room.js) und Screens. Vorlage: imposter-game.
import { closing, history, shareText, standings, transferText } from "./cash.js";
import { createCashUi } from "./cash-ui.js";
import { buildRoomUrl, isRoomCode } from "./invite.js";
import { MAX_CARDS, MIN_PLAYERS } from "./game.js";
import { formatAmount } from "./money.js";
import {
  lobbyState, maxCardsFor, maxDefaultCards, normalizeName, stepStake, validateName,
} from "./room.js";
import { startRound } from "./round.js";
import { shareLink, shareSummary } from "./share.js";
import { loadOnline, saveOnline } from "./storage.js";
import { createSync } from "./sync.js";
import { joinNames } from "./texts.js";
import { createLobbyUi } from "./lobby-ui.js";
import { createPlay } from "./play.js";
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
  // Der Raum, in dem dieses Handy gerade ist: { sync, code, room, connected, problem, startProblem, stop }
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
    onStart: beginRound,
    onSetting: (changes) => write((sync, code) => sync.setSettings(code, changes)),
    onStepStake: changeStake,
    onStepCards: changeDefaultCards,
    onStepPlayer: changePlayerCards,
    onCaller: (uid) => write((sync, code) => sync.setSettings(code, { nextCaller: uid })),
    onRemove: removePlayer,
  });

  const play = createPlay({
    write,
    onLeave: leave,
    onStartRound: beginRound,
    onOpenLobby: () => write((sync, code) => sync.openLobby(code)),
  });

  const cash = createCashUi({
    onLeave: leave,
    onEnd: endEvening,
    onResume: () => write((sync, code) => sync.openLobby(code)),
    onShare: shareClosing,
  });
  let lastClosing = null; // Text der Abrechnung, die gerade zu sehen ist.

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
      enter(sync, joined, name);
      if (previous && previous !== joined) sync.leaveRoom(previous).catch(() => {});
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
      play.stop();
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
    if (!room && session.room?.game.phase === "done") {
      // Die Abrechnung bleibt stehen, auch wenn der Host den Raum schon geschlossen hat.
      session.stop();
      session = null;
      saveOnline({ ...loadOnline(), code: null });
    } else if (!room) {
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
    const isHost = room.hostUid === sync.uid;
    if (game.phase === "done") {
      play.stop();
      renderClosing(room, sync.uid);
      return;
    }
    cash.update({
      standings: game.round ? standings(game.balances, game.names, sync.uid) : [],
      pot: game.pot,
      currency: settings.currency,
      rounds: game.round ? history(room.log, game.names, settings.currency) : null,
      canEnd: isHost && game.round > 0 && game.phase !== "playing",
    });
    const state = lobbyState(room);
    if (game.phase === "playing" || game.phase === "over") {
      session.startProblem = problemText(state);
      play.show(session);
      return;
    }
    play.stop();
    lobby.show({
      ...state,
      code,
      settings,
      isHost,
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

  function renderClosing({ hostUid, game, settings: { currency } }, me) {
    const { standings: people, transfers } = closing(game, me);
    const date = new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
    lastClosing = shareText({ title: document.title, date, game, currency });
    cash.showDone({
      standings: people,
      mine: people.find(({ isMe }) => isMe)?.amount ?? null,
      // Spielgeld wird nicht ueberwiesen.
      transfers: currency === "euro" ? transfers.map((transfer) => ({
        text: transferText(transfer, game.names, me),
        amount: transfer.amount,
        isMine: transfer.from === me || transfer.to === me,
      })) : [],
      currency,
      isHost: hostUid === me,
    });
  }

  async function shareClosing() {
    cash.showShareInfo(await shareSummary(lastClosing));
  }

  async function endEvening() {
    const { code, room: { game: { pot }, settings: { currency } } } = session;
    const confirmed = await confirm({
      title: "Abend beenden?",
      text: pot ? `Die ${formatAmount(pot, currency)} im Topf werden gleich verteilt.` : null,
      confirmLabel: "Beenden",
    });
    // Waehrend der Rueckfrage kann eine neue Runde begonnen haben, zum Beispiel in einem zweiten Tab.
    if (confirmed && session?.code === code && session.room.game.phase !== "playing") write((sync) => sync.endEvening(code));
  }

  /** Warum gerade keine Runde losgehen kann, oder null. */
  function problemText({ cardCount, cardsLeft, problem }) {
    if (problem === "players") return `Ihr braucht mindestens ${MIN_PLAYERS} Leute.`;
    if (problem === "cards") return `Es gibt nur ${cardCount + cardsLeft} Karten. Jemand muss weniger nehmen.`;
    return null;
  }

  function statusText(state) {
    const { connected, room: { settings } } = session;
    if (!connected) return "Verbindung weg, ich versuche es weiter.";
    const { cardCount, pot } = state;
    return session.problem ?? problemText(state) ?? `${cardCount} Karten, im Topf ${formatAmount(pot, settings.currency)}`;
  }

  /** Schickt eine Aenderung ab. Das eigene Handy zeigt sie sofort, bei einem Fehler springt sie zurueck. */
  function write(send) {
    const current = session;
    current.problem = null;
    send(current.sync, current.code).catch((error) => {
      if (session !== current) return;
      current.problem = errorText(error);
      render();
    });
  }

  /** Runde starten, aus der Lobby oder direkt nach der letzten Runde. */
  async function beginRound() {
    const current = session;
    const { sync, code } = current;
    const joined = () => lobbyState(current.room).players;
    const isHere = (player) => player.online || player.uid === sync.uid;

    const away = joined().filter((player) => !isHere(player)).map(({ name }) => name);
    if (joined().filter(isHere).length < MIN_PLAYERS) {
      current.problem = `${joinNames(away)} ${away.length > 1 ? "sind" : "ist"} gerade nicht verbunden. Ihr braucht mindestens ${MIN_PLAYERS} Leute.`;
      render();
      return;
    }
    if (away.length) {
      const confirmed = await confirm({
        title: `Ohne ${joinNames(away)} starten?`,
        text: "Wer gerade nicht verbunden ist, spielt erst in der nächsten Runde mit.",
        confirmLabel: "Starten",
      });
      if (!confirmed || session !== current) return;
    }
    // Waehrend der Rueckfrage kann sich etwas geaendert haben, darum erst jetzt verteilen.
    const { room } = current;
    const uids = joined().filter(isHere).map(({ uid }) => uid);
    if (room.game.phase === "playing" || uids.length < MIN_PLAYERS) return;
    write(() => sync.startRound(code, { ...startRound(room, uids), logSize: room.log.length }));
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
    if (!session) {
      openHome(); // Die Abrechnung war noch zu sehen, der Raum ist schon zu.
      return;
    }
    const { sync, code, room } = session;
    const { game } = room;
    const isHost = room.hostUid === sync.uid;
    const playsNow = game.phase === "playing" && sync.uid in game.hands;
    if (isHost || playsNow) {
      const confirmed = await confirm(isHost ? {
        title: "Raum schließen?",
        text: game.phase === "done" ? null : game.round ? "Dann ist der Raum für alle zu, Topf und Stände sind weg." : "Dann ist der Raum für alle zu.",
        confirmLabel: "Schließen",
      } : {
        title: "Mitten in der Runde gehen?",
        text: "Dein Einsatz bleibt im Topf. Mit dem Raumcode kommst du zu deinen Karten zurück.",
        confirmLabel: "Verlassen",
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
