// Die laufende Runde: Zahlen und Kreuze beobachten, rufen, abdecken. Auf dem Handy des Hosts
// wird hier auch ausgewertet. Was angezeigt wird, baut play-ui.js.
import { coveredNumbers, drawNumber } from "./game.js";
import { canUncover, finishedBy, judge, nearMiss, takeOver, tapOrder } from "./round.js";
import { createPlayUi } from "./play-ui.js";
import { topText, winList } from "./texts.js";
import { confirm } from "./ui.js";
import { keepAwake } from "./wakelock.js";

/** Nach jeder Zahl ist der Knopf kurz gesperrt, damit ein Doppeltipp nicht zwei Zahlen ruft. */
const CALL_PAUSE_MS = 1000;
/** Echte Steine: Noch einmal tippen nimmt zurueck. Ein Doppeltipp soll das nicht. */
const DOUBLE_TAP_MS = 700;

const GOALS = { 0: "Oben voll?", 1: "Mitte voll?", 2: "Unten voll?", full: "Ganze Karte voll?" };

/** write(send) schickt eine Aenderung ab und kuemmert sich um Fehler. */
export function createPlay({ write, onLeave, onStartRound, onOpenLobby }) {
  // Die Runde, die gerade zu sehen ist: { key, session, drawn, marks, taps, lastTap, loaded, released, paused, stop }
  // taps: bei echten Steinen die getippten Zahlen aller Personen, nur auf dem Handy des Hosts vollstaendig.
  let live = null;

  const ui = createPlayUi({
    onLeave,
    onStartRound,
    onOpenLobby,
    onNext: () => call(drawNumber(live.drawn)),
    onTakeOver: takeOverCall,
    onTap: tap,
  });

  function start(session, key) {
    stop();
    const { sync, code, room } = session;
    const current = {
      key, session, drawn: [], marks: {}, taps: [], lastTap: null, loaded: false, released: false, paused: false, stop: null,
    };
    live = current;
    current.stop = sync.watchRound(code, room.game.round, { all: room.hostUid === sync.uid }, (data) => {
      if (live !== current) return;
      Object.assign(current, data, { taps: tapOrder(current.taps, current.marks, data.marks), loaded: true });
      release();
      settle();
      render();
    });
  }

  function stop() {
    live?.stop?.();
    live = null;
    keepAwake(false);
  }

  const withStones = () => live.session.room.settings.draw === "stones";

  /** Echte Steine: Das Handy, das dran ist, gibt am Anfang alle Zahlen zum Abdecken frei. */
  function release() {
    const { session: { sync, room: { game } }, drawn, loaded, released } = live;
    const isMine = withStones() && game.phase === "playing" && game.callerUid === sync.uid;
    if (!isMine || !loaded || released || drawn.length) return;
    live.released = true; // Nur einmal versuchen: Nach einer Ablehnung kaeme sonst sofort der naechste Versuch.
    write((_, code) => sync.releaseNumbers(code, game.round));
  }

  /** Nur auf dem Handy des Hosts: Hat jemand eine Reihe voll? Dann Topf und Staende aendern. */
  function settle() {
    const { session: { sync, room }, drawn, marks, taps } = live;
    if (room.hostUid !== sync.uid) return;
    const verdict = judge(room.game, withStones() ? taps : drawn, marks, withStones());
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

  function takeOverCall() {
    const { room, sync } = live.session;
    write((_, code) => sync.saveGame(code, { ...takeOver(room, sync.uid), entries: [], logSize: room.log.length }));
    release();
    // Wer ruft, deckt automatisch ab. Das kann eine Reihe vollmachen.
    settle();
    render();
  }

  function tap(number) {
    const { drawn, marks, loaded, session: { sync, room: { game } } } = live;
    if (!loaded || game.phase !== "playing") return;
    const covered = coveredNumbers(game, sync.uid, drawn, marks, withStones());
    if (withStones()) {
      tapStone(number, covered);
    } else if (!covered.has(number)) {
      if (drawn.includes(number)) cover(number);
      else ui.flash(`Die ${number} wurde noch nicht gerufen.`, number);
    }
  }

  function cover(number, covered = true) {
    const { round } = live.session.room.game;
    write((sync, code) => sync.coverNumber(code, round, number, covered));
  }

  /** Echte Steine: Ob die Zahl gezogen wurde, weiss nur der Tisch. Bevor ein Tipp Geld bewegt, wird gefragt. */
  async function tapStone(number, covered) {
    const current = live;
    const { drawn, lastTap, session: { sync, room: { game } } } = current;
    if (!drawn.length) return;
    const isDouble = lastTap?.number === number && Date.now() - lastTap.at < DOUBLE_TAP_MS;
    current.lastTap = { number, at: Date.now() };
    if (isDouble) return;
    if (covered.has(number)) {
      if (canUncover(game, sync.uid, number)) cover(number, false);
      return;
    }
    const goal = finishedBy(game, sync.uid, covered, number);
    if (goal === null) {
      cover(number);
      return;
    }
    // Ohne den Host wertet niemand aus. Spaeter waere nicht mehr klar, wer zuerst voll hatte.
    if (blocker()) {
      ui.flash(blocker());
      return;
    }
    const confirmed = await confirm({ title: GOALS[goal], confirmLabel: "Ja", cancelLabel: "Vertippt" });
    if (confirmed && live === current && current.session.room.game.phase === "playing") cover(number);
  }

  function render() {
    const { key, drawn, marks, session: { sync, room, problem, startProblem } } = live;
    const { game, settings, players, log } = room;
    const { uid } = sync;
    const isHost = room.hostUid === uid;
    const isCaller = game.callerUid === uid;
    const playing = game.phase === "playing";
    const hand = game.hands[uid] ?? [];
    const stones = withStones();
    const covered = coveredNumbers(game, uid, drawn, marks, stones);
    const context = {
      me: uid,
      currency: settings.currency,
      myCards: hand.length,
      names: Object.fromEntries(Object.keys(game.hands).map((id) => [id, game.names[id]])),
    };
    const entries = log.filter(({ round }) => round === game.round);
    const tops = entries.filter(({ type }) => type === "top");
    const blocked = playing ? blocker() : null;
    // Bei echten Steinen wird das Handy, das dran ist, nur ganz am Anfang gebraucht.
    const callerNeeded = playing && !isCaller && !(stones && drawn.length);
    const callerAway = callerNeeded && !players[game.callerUid]?.online;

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
      drawn: stones ? [] : drawn,
      callerName: game.names[game.callerUid],
      stones,
      canCall: playing && isCaller && canCall(),
      canTakeOver: isHost && callerAway && !blocked,
      news: tops.length ? topText(tops.at(-1), context) : null,
      newsCount: tops.length,
      near: playing ? nearMiss(game, uid, covered) : null,
      wins: winList(entries, context),
      startProblem,
      notice: problem ?? blocked
        ?? (callerAway ? `${game.names[game.callerUid]} ist gerade nicht verbunden.` : null),
    });
  }

  return {
    /** Zeigt den aktuellen Stand. session.startProblem: warum keine naechste Runde losgehen kann. */
    show(session) {
      const key = `${session.code}/${session.room.game.round}`;
      if (live?.key !== key || live.session !== session) start(session, key);
      render();
    },
    stop,
  };
}
