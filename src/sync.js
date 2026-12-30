// Einziges Modul, das Firebase kennt: anmelden, Raum anlegen, beitreten, beobachten, schreiben.
// Wer was darf, entscheiden die Sicherheitsregeln in database.rules.json. Vorlage: imposter-game.
import { firebaseConfig } from "./firebase-config.js";
import { HIGHEST_NUMBER, MAX_PLAYERS } from "./game.js";
import { randomRoomCode } from "./invite.js";
import {
  entryKey, numberKey, packEntry, packGame, roundKey, unpackDrawn, unpackMarks, unpackRoom,
} from "./pack.js";
import { DEFAULT_SETTINGS, playerList, ROOM_VERSION, validateName } from "./room.js";

const SDK_URL = "https://www.gstatic.com/firebasejs/13.5.1";
const TIMEOUT_MS = 10_000;
const ROOM_LIFETIME_MS = 24 * 60 * 60 * 1000; // Wie in den Sicherheitsregeln.
const MAX_CODE_ATTEMPTS = 20;

/** code: unavailable, not-found, full, name-taken, version oder denied. */
export class SyncError extends Error {
  constructor(code, cause) {
    super(code, { cause });
    this.name = "SyncError";
    this.code = code;
  }
}

function toSyncError(error) {
  if (error instanceof SyncError) return error;
  const denied = /permission[_ ]denied/i.test(`${error?.code} ${error?.message}`);
  return new SyncError(denied ? "denied" : "unavailable", error);
}

/** Ohne Netz wartet Firebase endlos. Hier gibt es nach zehn Sekunden einen Fehler. */
async function withTimeout(promise) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new SyncError("unavailable")), TIMEOUT_MS);
  });
  try {
    return await Promise.race([promise, timeout]);
  } catch (error) {
    throw toSyncError(error);
  } finally {
    clearTimeout(timer);
  }
}

async function loadSdk() {
  const [app, auth, database] = await Promise.all(
    ["app", "auth", "database"].map((name) => import(`${SDK_URL}/firebase-${name}.js`)),
  );
  return { ...app, ...auth, ...database };
}

/**
 * Laedt das Firebase-SDK und meldet dieses Handy anonym an.
 * temporary: eigener Wegwerf-Nutzer nur fuer diese Seite. So koennen die Tests mehrere
 * Handys auf einer Seite simulieren.
 */
export async function createSync({ temporary = false } = {}) {
  const connecting = (async () => {
    const sdk = await loadSdk();
    const app = temporary
      ? sdk.initializeApp(firebaseConfig, `test-${Math.random()}`)
      : sdk.initializeApp(firebaseConfig);
    const auth = temporary
      ? sdk.initializeAuth(app, { persistence: sdk.inMemoryPersistence })
      : sdk.getAuth(app);
    const { user } = await sdk.signInAnonymously(auth);
    return { sdk, app, user };
  })();
  const { sdk, app, user } = await withTimeout(connecting);
  const { uid } = user;
  const db = sdk.getDatabase(app);
  const now = sdk.serverTimestamp;

  const at = (...parts) => sdk.ref(db, parts.join("/"));
  const update = (changes) => withTimeout(sdk.update(sdk.ref(db), changes));
  /** Schreibt Werte unter rooms/{code} und haelt den Raum damit weitere 24 Stunden am Leben. Nur fuer den Host. */
  const updateRoom = (code, changes) => update(Object.fromEntries(
    Object.entries({ ...changes, updatedAt: now() }).map(([path, value]) => [`rooms/${code}/${path}`, value]),
  ));
  const readRoom = async (code) => (await withTimeout(sdk.get(at("rooms", code)))).val();
  const gameChanges = ({ game, entries, logSize }) => ({
    game: packGame(game),
    ...Object.fromEntries(entries.map((entry, i) => [`log/${entryKey(logSize + i)}`, packEntry(entry)])),
  });
  const isExpired = (room) => room.updatedAt < Date.now() - ROOM_LIFETIME_MS;

  return {
    uid,

    /** Legt einen Raum mit freiem Code an und liefert den Code. */
    async createRoom({ name }) {
      for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
        const code = randomRoomCode();
        const existing = await readRoom(code);
        if (existing && !isExpired(existing)) continue;
        try {
          await update({
            [`rooms/${code}`]: {
              hostUid: uid,
              updatedAt: now(),
              version: ROOM_VERSION,
              settings: DEFAULT_SETTINGS,
              players: { [uid]: { name, joinedAt: now(), online: true } },
              game: { phase: "lobby", round: 0 },
            },
            [`drawn/${code}`]: null,
            [`marks/${code}`]: null,
          });
          return code;
        } catch (error) {
          // Jemand war beim selben Code schneller: neuer Versuch mit anderem Code.
          if (error.code !== "denied") throw error;
        }
      }
      throw new SyncError("unavailable");
    },

    /** Tritt bei oder kommt zurueck. Wer schon im Raum ist, behaelt seinen Platz in der Reihe. */
    async joinRoom(code, name) {
      const room = await readRoom(code);
      if (!room || isExpired(room)) throw new SyncError("not-found");
      if (room.version !== ROOM_VERSION) throw new SyncError("version");
      const others = playerList(room.players).filter((player) => player.uid !== uid);
      if (others.length >= MAX_PLAYERS) throw new SyncError("full");
      if (validateName(name, others.map((player) => player.name))) throw new SyncError("name-taken");
      const joinedAt = room.players?.[uid]?.joinedAt ?? now();
      await update({ [`rooms/${code}/players/${uid}`]: { name, joinedAt, online: true } });
    },

    /**
     * Meldet jeden neuen Stand des Raums (null: Raum ist geschlossen) und haelt den eigenen
     * Online-Status aktuell. Erst nach dem Beitreten aufrufen.
     */
    watchRoom(code, onRoom, onConnection) {
      const online = at("rooms", code, "players", uid, "online");
      const ignore = () => {}; // Raum zu oder Spieler entfernt: Dann gibt es keinen Status mehr.
      let connected = false;

      const stopConnection = sdk.onValue(sdk.ref(db, ".info/connected"), (snapshot) => {
        connected = snapshot.val() === true;
        onConnection(connected);
        if (!connected) return;
        // Erst das Abmelden hinterlegen, dann anmelden, falls die Verbindung dazwischen abreisst.
        sdk.onDisconnect(online).set(false).then(() => sdk.set(online, true)).catch(ignore);
      });

      const stopRoom = sdk.onValue(at("rooms", code), (snapshot) => {
        const room = unpackRoom(snapshot.val());
        // Nach einem Neuladen meldet die alte Verbindung dieses Handy manchmal verspaetet ab.
        if (connected && room?.players?.[uid]?.online === false) sdk.set(online, true).catch(ignore);
        onRoom(room);
      }, () => onRoom(null));

      return () => {
        stopConnection();
        stopRoom();
        sdk.onDisconnect(online).cancel().catch(ignore);
      };
    },

    /** changes: nur die geaenderten Einstellungen, zum Beispiel { stake: 20 }. */
    setSettings(code, changes) {
      return updateRoom(code, Object.fromEntries(
        Object.entries(changes).map(([key, value]) => [`settings/${key}`, value]),
      ));
    },

    /** Eigene Kartenzahl fuer eine Person. null: wie alle anderen. */
    setCards(code, playerUid, cards) {
      return updateRoom(code, { [`cards/${playerUid}`]: cards });
    },

    removePlayer(code, playerUid) {
      return updateRoom(code, { [`players/${playerUid}`]: null, [`cards/${playerUid}`]: null });
    },

    leaveRoom(code) {
      return update({ [`rooms/${code}/players/${uid}`]: null });
    },

    closeRoom(code) {
      return update({ [`rooms/${code}`]: null, [`drawn/${code}`]: null, [`marks/${code}`]: null });
    },

    /**
     * Meldet gerufene Zahlen und Kreuze einer Runde: { drawn: [zahl], marks: { uid: [zahl] } }.
     * all: Kreuze von allen (fuer den Host, der auswertet), sonst nur die eigenen.
     */
    watchRound(code, round, { all }, onChange) {
      const path = [code, roundKey(round)];
      let drawn = null;
      let marks = null;
      const report = () => { if (drawn && marks) onChange({ drawn, marks }); };
      const stops = [
        sdk.onValue(at("drawn", ...path), (snapshot) => {
          drawn = unpackDrawn(snapshot.val());
          report();
        }, () => {}),
        sdk.onValue(at("marks", ...path, ...(all ? [] : [uid])), (snapshot) => {
          const byUid = all ? snapshot.val() ?? {} : { [uid]: snapshot.val() };
          marks = Object.fromEntries(Object.entries(byUid).map(([key, value]) => [key, unpackMarks(value)]));
          report();
        }, () => {}),
      ];
      return () => stops.forEach((stop) => stop());
    },

    /** Neue Runde fuer alle. Zahlen und Kreuze der letzten Runde werden geloescht. Nur fuer den Host. */
    startRound(code, changes) {
      const room = { ...gameChanges(changes), "settings/nextCaller": null, updatedAt: now() };
      return update({
        ...Object.fromEntries(Object.entries(room).map(([path, value]) => [`rooms/${code}/${path}`, value])),
        [`drawn/${code}`]: null,
        [`marks/${code}`]: null,
      });
    },

    /** Neuer Stand von Topf, Staenden und Protokoll. nextCaller nur, wenn jemand das Rufen uebernimmt. */
    saveGame(code, { nextCaller, ...changes }) {
      return updateRoom(code, {
        ...gameChanges(changes), ...(nextCaller && { "settings/nextCaller": nextCaller }),
      });
    },

    /** Zurueck zu den Einstellungen, nach einer Runde oder nach dem Beenden. Topf und Staende bleiben. */
    openLobby(code) {
      return updateRoom(code, { "game/phase": "lobby" });
    },

    /** Abend beenden. Der Topf bleibt gespeichert, verteilt wird er erst in der Anzeige. So geht Weiterspielen. */
    endEvening(code) {
      return updateRoom(code, { "game/phase": "done" });
    },

    /** Nur wer ruft. position: die wievielte Zahl der Runde. */
    callNumber(code, round, number, position) {
      return update({ [`drawn/${code}/${roundKey(round)}/${numberKey(number)}`]: position });
    },

    /**
     * Echte Steine: Niemand gibt die gezogene Zahl ein, darum sind gleich alle 90 zum Abdecken frei.
     * Nur wer ruft. So reichen dieselben Sicherheitsregeln wie beim Ziehen durch die App.
     */
    releaseNumbers(code, round) {
      const numbers = Array.from({ length: HIGHEST_NUMBER }, (_, i) => i + 1);
      return update(Object.fromEntries(
        numbers.map((number) => [`drawn/${code}/${roundKey(round)}/${numberKey(number)}`, number]),
      ));
    },

    /** Deckt eine Zahl auf den eigenen Karten ab. covered false nimmt das wieder zurueck. */
    coverNumber(code, round, number, covered = true) {
      return update({ [`marks/${code}/${roundKey(round)}/${uid}/${numberKey(number)}`]: covered || null });
    },

    /** Nur fuer Wegwerf-Nutzer aus den Tests: loescht den Nutzer und trennt die Verbindung. */
    async dispose() {
      if (!temporary) return;
      sdk.goOffline(db); // Zuerst trennen: Ein geloeschter Nutzer duerfte sich nicht mehr als offline melden.
      await sdk.deleteUser(user);
      await sdk.deleteApp(app);
    },
  };
}
