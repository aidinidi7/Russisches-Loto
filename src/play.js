// Die laufende Runde: Zahlen und Kreuze beobachten, rufen, abdecken. Auf dem Handy des Hosts
// wird hier auch ausgewertet. Was angezeigt wird, baut play-ui.js.
import { canUndo, coveredNumbers, drawNumber, HIGHEST_NUMBER, isValidStone } from "./game.js";
import { judge, nearMiss, takeOver } from "./round.js";
import { createPlayUi } from "./play-ui.js";
import { eventText, winList } from "./texts.js";
import { keepAwake } from "./wakelock.js";

/** Nach jeder Zahl ist der Knopf kurz gesperrt, damit ein Doppeltipp nicht zwei Zahlen ruft. */
const CALL_PAUSE_MS = 1000;

/** write(send) schickt eine Aenderung ab und kuemmert sich um Fehler. */
export function createPlay({ write, onLeave, onStartRound, onOpenLobby }) {
  // Die Runde, die gerade zu sehen ist: { key, session, drawn, marks, loaded, paused, stop }
  let live = null;

  const ui = createPlayUi({
    onLeave,
    onStartRound,
    onOpenLobby,
    onNext: () => call(drawNumber(live.drawn)),
    onStone: callStone,
    onUndo: undo,
    onTakeOver: takeOverCall,
    onTap: tap,
  });

  function start(session, key) {
    stop();
    const { sync, code, room } = session;
    const current = { key, session, drawn: [], marks: {}, loaded: false, paused: false, stop: null };
    live = current;
    current.stop = sync.watchRound(code, room.game.round, { all: room.hostUid === sync.uid }, (data) => {
      if (live !== current) return;
      Object.assign(current, data, { loaded: true });
      settle();
      render();
    });
  }

  function stop() {
    live?.stop?.();
    live = null;
    keepAwake(false);
  }

  /** Nur auf dem Handy des Hosts: Hat jemand eine Reihe voll? Dann Topf und Staende aendern. */
  function settle() {
    const { session: { sync, room }, drawn, marks } = live;
    if (room.hostUid !== sync.uid) return;
    const verdict = judge(room.game, drawn, marks);
    if (verdict) write((_, code) => sync.saveGame(code, { ...verdict, logSize: room.log.length }));
  }

  /** Vor dem Laden waere jede Zahl "noch nicht gerufen", und eine Zahl koennte doppelt kommen. */
  const canCall = () => live.loaded && !live.paused && !blocker();

  /** Warum gerade nicht gerufen werden kann. Ohne das Handy des Hosts wertet niemand aus. */
  function blocker() {
    const { connected, sync, room } = live.session;
    if (!connected) return "Verbindung weg, ich versuche es weiter.";
    const host = room.players[room.hostUid];
    if (room.hostUid !== sync.uid && !host?.online) return `${host?.name ?? "Der Host"} ist gerade nicht verbunden. Kurz warten.`;
    return null;
  }

  function call(number) {
    if (!number || !canCall()) return;
    const current = live;
    const { round } = current.session.room.game;
    const position = current.drawn.length + 1;
    current.paused = true;
    setTimeout(() => {
      current.paused = false;
      if (live === current) render();
    }, CALL_PAUSE_MS);
    write((sync, code) => sync.callNumber(code, round, number, position));
  }

  function callStone(number) {
    if (!canCall()) return;
    if (!isValidStone(number, live.drawn)) {
      ui.flash(live.drawn.includes(number)
        ? `Die ${number} war schon dran.`
        : `Tippe eine Zahl von 1 bis ${HIGHEST_NUMBER}.`);
      return;
    }
    call(number);
  }

  function undo() {
    const { drawn, session: { room: { game } } } = live;
    if (canUndo(game, drawn)) write((sync, code) => sync.undoNumber(code, game.round, drawn.at(-1)));
  }

  function takeOverCall() {
    const { room, sync } = live.session;
    write((_, code) => sync.saveGame(code, { ...takeOver(room, sync.uid), entries: [], logSize: room.log.length }));
    // Wer ruft, deckt automatisch ab. Das kann eine Reihe vollmachen.
    settle();
    render();
  }

  function tap(number) {
    const { drawn, marks, loaded, session: { sync, room: { game } } } = live;
    if (!loaded || game.phase !== "playing" || coveredNumbers(game, sync.uid, drawn, marks).has(number)) return;
    if (!drawn.includes(number)) {
      ui.flash(`Die ${number} wurde noch nicht gerufen.`, number);
      return;
    }
    write((_, code) => sync.coverNumber(code, game.round, number));
  }

  function render() {
    const { key, drawn, marks, session: { sync, room, problem, next } } = live;
    const { game, settings, players, log } = room;
    const { uid } = sync;
    const isHost = room.hostUid === uid;
    const isCaller = game.callerUid === uid;
    const playing = game.phase === "playing";
    const hand = game.hands[uid] ?? [];
    const covered = coveredNumbers(game, uid, drawn, marks);
    const context = {
      me: uid,
      currency: settings.currency,
      myCards: hand.length,
      names: Object.fromEntries(Object.keys(game.hands).map((id) => [id, game.names[id]])),
    };
    const entries = log.filter(({ round }) => round === game.round);
    const calls = entries.filter(({ type }) => type === "start" || type === "top");
    const blocked = playing ? blocker() : null;
    const callerAway = playing && !isCaller && !players[game.callerUid]?.online;

    keepAwake(true);
    ui.show({
      key,
      isHost,
      isCaller,
      playing,
      round: game.round,
      mode: game.mode,
      pot: game.pot,
      balance: game.balances[uid] ?? 0,
      currency: settings.currency,
      hand,
      covered,
      drawn,
      callerName: game.names[game.callerUid],
      stones: settings.draw === "stones",
      canCall: playing && isCaller && canCall(),
      canUndo: isCaller && settings.draw === "stones" && canUndo(game, drawn),
      canTakeOver: isHost && callerAway && !blocked,
      news: calls.length ? eventText(calls.at(-1), context) : null,
      newsCount: calls.length,
      near: playing ? nearMiss(game, uid, covered) : null,
      wins: winList(entries, context),
      next,
      notice: problem ?? blocked
        ?? (callerAway ? `${game.names[game.callerUid]} ist gerade nicht verbunden.` : null),
    });
  }

  return {
    /** Zeigt den aktuellen Stand. session.next: { hostName, callerName (null: man selbst), problem }. */
    show(session) {
      const key = `${session.code}/${session.room.game.round}`;
      if (live?.key !== key || live.session !== session) start(session, key);
      render();
    },
    stop,
  };
}
