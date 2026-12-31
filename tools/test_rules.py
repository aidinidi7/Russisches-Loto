"""Prueft die Sicherheitsregeln (database.rules.json) gegen das echte Firebase-Projekt.

Start:  python tools/test_rules.py

Legt kurz fuenf anonyme Testnutzer und einen Testraum an und loescht am Ende alles wieder.
Die Regeln muessen vorher in der Firebase-Konsole veroeffentlicht sein.
"""
import json
import pathlib
import random
import re
import sys
import urllib.error
import urllib.request

CONFIG = (pathlib.Path(__file__).resolve().parent.parent / "src" / "firebase-config.js").read_text("utf-8")
API_KEY = re.search(r'apiKey: "([^"]+)"', CONFIG).group(1)
DATABASE_URL = re.search(r'databaseURL: "([^"]+)"', CONFIG).group(1)
NOW = {".sv": "timestamp"}


def request(method, url, body=None):
    """Liefert (Status, Antwort). Fehlerantworten sind hier ein normales Ergebnis."""
    data = None if body is None else json.dumps(body).encode()
    headers = {"Content-Type": "application/json", "Referer": "http://localhost:8080/"}
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            return response.status, json.loads(response.read() or "null")
    except urllib.error.HTTPError as error:
        text = error.read().decode("utf-8", "replace")
        try:
            return error.code, json.loads(text)
        except json.JSONDecodeError:
            return error.code, {"error": text}


def account(action, body):
    url = f"https://identitytoolkit.googleapis.com/v1/accounts:{action}?key={API_KEY}"
    return request("POST", url, body)


class User:
    def __init__(self):
        status, body = account("signUp", {"returnSecureToken": True})
        if status != 200:
            raise SystemExit(f"Anonyme Anmeldung klappt nicht: {body.get('error')}")
        self.uid, self.token = body["localId"], body["idToken"]

    def call(self, method, path, body=None):
        return request(method, f"{DATABASE_URL}/{path}.json?auth={self.token}", body)

    def get(self, path):
        return self.call("GET", path)

    def put(self, path, value):
        # null ueber PUT loescht. json.dumps(None) waere sonst nicht von "kein Body" zu unterscheiden.
        return self.call("DELETE", path) if value is None else self.call("PUT", path, value)

    def patch(self, changes):
        """Mehrere Pfade in einem Schreibvorgang, wie update() im SDK."""
        return self.call("PATCH", "", changes)

    def delete_account(self):
        return account("delete", {"idToken": self.token})[0] == 200


class Checks:
    def __init__(self):
        self.failed = 0

    def _record(self, name, result, wanted):
        status, body = result
        denied = status in (401, 403) and "ermission denied" in str(body)
        actual = "erlaubt" if status in (200, 204) else "abgelehnt" if denied else f"Fehler {status}: {body}"
        if actual != wanted:
            self.failed += 1
        print(f"{'ok    ' if actual == wanted else 'FEHLER'} {name}: {actual}")

    def record(self, name, actual, wanted):
        """Vergleicht einen gelesenen Wert."""
        if actual != wanted:
            self.failed += 1
        print(f"{'ok    ' if actual == wanted else 'FEHLER'} {name}: {actual}")

    def allowed(self, name, result):
        self._record(name, result, "erlaubt")

    def denied(self, name, result):
        self._record(name, result, "abgelehnt")


def player(name):
    return {"name": name, "joinedAt": NOW, "online": True}


def find_free_code(user):
    for _ in range(50):
        code = str(random.randint(1000, 9999))
        status, body = user.get(f"rooms/{code}")
        if status != 200 or body is None:  # Bei gesperrter Datenbank zeigt der erste Test den Fehler.
            return code
    raise SystemExit("Kein freier Raumcode gefunden.")


def run(checks, code, host, a, b, late, stranger):
    room = f"rooms/{code}"
    settings = {"mode": "rows", "stake": 50, "fullStake": 100, "draw": "app", "currency": "euro", "cards": 2}
    clear = {f"drawn/{code}": None, f"marks/{code}": None}

    def new_room(owner):
        return {
            room: {
                "hostUid": owner.uid, "updatedAt": NOW, "version": 1, "settings": settings,
                "players": {owner.uid: player("Host")}, "game": {"phase": "lobby", "round": 0},
            },
            **clear,
        }

    def game(round_number=1, phase="playing", caller=a, **extra):
        return {
            "phase": phase, "round": round_number, "mode": "rows", "stake": 50, "callerUid": caller.uid,
            "pot": 300, "balances": {u.uid: -100 for u in (host, a, b)}, "settledAt": 0,
            "names": {host.uid: "Host", a.uid: "A", b.uid: "B"},
            "hands": {host.uid: "4.17", a.uid: "1.24", b.uid: "9.18"}, **extra,
        }

    def start_round(number):
        entry = {"type": "start", "round": number, "uids": {a.uid: True}, "each": 50, "pot": 300}
        return host.patch({f"{room}/game": game(number), f"{room}/updatedAt": NOW, f"{room}/log/e{number}": entry, **clear})

    def set_game(value):
        return host.patch({f"{room}/game": value, f"{room}/updatedAt": NOW})

    def draw(user, number, position, round_key="r1"):
        return user.put(f"drawn/{code}/{round_key}/n{number}", position)

    def mark(user, number, round_key="r1", owner=None):
        return user.put(f"marks/{code}/{round_key}/{(owner or user).uid}/n{number}", True)

    # Raum anlegen und beitreten
    checks.denied("Beitreten, bevor es den Raum gibt", a.put(f"{room}/players/{a.uid}", player("A")))
    checks.allowed("Host legt Raum an", host.patch(new_room(host)))
    checks.denied("Lesen ohne Anmeldung", request("GET", f"{DATABASE_URL}/{room}.json"))
    checks.denied("Alle Raeume auflisten", a.get("rooms"))
    checks.allowed("Raum mit Code lesen", a.get(room))
    checks.denied("Fremder uebernimmt den Raum", stranger.patch(new_room(stranger)))
    checks.denied("Fremder macht sich zum Host", stranger.put(f"{room}/hostUid", stranger.uid))
    checks.denied("Fremder loescht den Raum", stranger.put(room, None))
    for user, name in [(a, "A"), (b, "B")]:
        checks.allowed(f"{name} tritt bei", user.put(f"{room}/players/{user.uid}", player(name)))
    checks.denied("Name mit 17 Zeichen", a.put(f"{room}/players/{a.uid}/name", "x" * 17))
    checks.denied("Leerer Name", a.put(f"{room}/players/{a.uid}/name", ""))
    checks.denied("Zusatzfeld beim Spieler", a.put(f"{room}/players/{a.uid}/admin", True))
    checks.denied("A aendert den Namen von B", a.put(f"{room}/players/{b.uid}/name", "Doof"))
    checks.denied("A entfernt B", a.put(f"{room}/players/{b.uid}", None))

    # Einstellungen
    checks.denied("A aendert den Einsatz", a.put(f"{room}/settings/stake", 1))
    checks.denied("A gibt sich mehr Karten", a.put(f"{room}/cards/{a.uid}", 6))
    checks.allowed("Host aendert den Einsatz", host.put(f"{room}/settings/stake", 20))
    checks.allowed("Host stellt auf Spielgeld", host.put(f"{room}/settings/currency", "play"))
    checks.allowed("Host stellt zurueck auf Euro", host.put(f"{room}/settings", settings))
    checks.allowed("Host stellt auf Nur hoeren", host.put(f"{room}/settings/numbers", "listen"))
    checks.denied("Unbekannter Wert fuer die Zahlen", host.put(f"{room}/settings/numbers", "quatsch"))
    checks.denied("A stellt die Zahlen um", a.put(f"{room}/settings/numbers", "show"))
    checks.allowed("Host gibt B drei Karten", host.put(f"{room}/cards/{b.uid}", 3))
    checks.denied("Sieben Karten", host.put(f"{room}/cards/{b.uid}", 7))
    checks.denied("Einsatz mit halben Cents", host.put(f"{room}/settings/stake", 0.5))
    checks.denied("Einsatz null", host.put(f"{room}/settings/stake", 0))
    checks.denied("Unbekannter Modus", host.put(f"{room}/settings/mode", "quatsch"))
    checks.denied("Unbekanntes Feld im Raum", host.put(f"{room}/extra", "x"))

    # Rufen und markieren
    checks.denied("Rufen in der Lobby", draw(a, 7, 1))
    checks.denied("Runde ohne Karten starten", set_game({"phase": "playing", "round": 1}))
    checks.denied("Rufer spielt nicht mit", set_game(game(caller=stranger)))
    checks.allowed("Host startet die Runde", start_round(1))
    checks.denied("A aendert den Topf", a.put(f"{room}/game/pot", 0))
    checks.denied("A aendert den eigenen Stand", a.put(f"{room}/game/balances/{a.uid}", 9999))
    checks.denied("A schreibt ins Protokoll", a.put(f"{room}/log/e9", {"type": "top", "round": 1}))
    checks.denied("Euro oder Spielgeld nach der ersten Runde aendern", host.put(f"{room}/settings/currency", "play"))
    checks.allowed("Einsatz fuer die naechste Runde aendern", host.put(f"{room}/settings/stake", 100))
    checks.allowed("A ruft die 7", draw(a, 7, 1))
    checks.allowed("A ruft die 90", draw(a, 90, 2))
    checks.denied("B ruft, ohne dran zu sein", draw(b, 8, 3))
    checks.denied("Host ruft, ohne dran zu sein", draw(host, 8, 3))
    checks.denied("Zahl 0", draw(a, 0, 3))
    checks.denied("Zahl 91", draw(a, 91, 3))
    checks.denied("Dieselbe Zahl noch einmal", draw(a, 7, 3))
    checks.denied("Rufen fuer eine andere Runde", draw(a, 8, 1, "r2"))
    checks.allowed("Gerufene Zahlen lesen", b.get(f"drawn/{code}/r1"))
    checks.denied("Gerufene Zahlen ohne Anmeldung lesen", request("GET", f"{DATABASE_URL}/drawn/{code}/r1.json"))
    checks.allowed("B deckt die 7 ab", mark(b, 7))
    checks.denied("B deckt eine nicht gerufene Zahl ab", mark(b, 8))
    checks.denied("A deckt fuer B ab", mark(a, 90, owner=b))
    checks.denied("Etwas anderes als ein Kreuz", b.put(f"marks/{code}/r1/{b.uid}/n90", "x"))
    checks.allowed("B nimmt die 7 wieder weg", b.put(f"marks/{code}/r1/{b.uid}/n7", None))
    checks.allowed("Host liest alle Markierungen", host.get(f"marks/{code}/r1"))
    checks.allowed("A nimmt die 90 zurueck", a.put(f"drawn/{code}/r1/n90", None))
    checks.denied("B loescht eine gerufene Zahl", b.put(f"drawn/{code}/r1/n7", None))
    checks.denied("B loescht alle gerufenen Zahlen", b.put(f"drawn/{code}", None))
    checks.allowed("Nachzuegler tritt in der Runde bei", late.put(f"{room}/players/{late.uid}", player("N")))
    checks.denied("Nachzuegler deckt ab", mark(late, 7))

    # Rufen uebernehmen, Ende, naechste Runde
    checks.allowed("Host uebernimmt das Rufen", set_game(game(caller=host, autoCover={a.uid: True})))
    checks.allowed("Host ruft", draw(host, 8, 2))
    checks.denied("A ruft nicht mehr", draw(a, 9, 3))
    result = {"type": "middle", "winners": {b.uid: True}, "each": 150}
    checks.denied("Unbekannter Gewinn", set_game(game(phase="over", result={**result, "type": "quatsch"})))
    checks.allowed("Host beendet die Runde", set_game(game(phase="over", result=result, tops="9", pot=150, settledAt=2)))
    checks.denied("Rufen nach dem Ende", draw(a, 9, 3))
    checks.denied("Abdecken nach dem Ende", mark(b, 8))
    checks.allowed("Host startet die naechste Runde", start_round(2))
    checks.record("Alte Zahlen sind weg", a.get(f"drawn/{code}/r1")[1], None)
    checks.record("Alte Markierungen sind weg", a.get(f"marks/{code}/r1")[1], None)
    checks.denied("Verspaetetes Kreuz aus Runde 1", mark(b, 7, "r1"))
    checks.allowed("A ruft in Runde 2", draw(a, 7, 1, "r2"))

    # Verlassen
    checks.allowed("Host entfernt den Nachzuegler", host.put(f"{room}/players/{late.uid}", None))
    checks.denied("Entfernter meldet sich als offline", late.put(f"{room}/players/{late.uid}/online", False))
    checks.allowed("B verlaesst den Raum", b.put(f"{room}/players/{b.uid}", None))
    checks.allowed("Host beendet den Abend", set_game(game(2, phase="done")))


def main():
    users = []
    checks = Checks()
    code = None
    try:
        users.extend(User() for _ in range(5))
        host = users[0]
        code = find_free_code(host)
        run(checks, code, *users)
    finally:
        if code:
            result = users[0].patch({f"rooms/{code}": None, f"drawn/{code}": None, f"marks/{code}": None})
            checks.allowed("Host schliesst den Raum", result)
        deleted = sum(user.delete_account() for user in users)
        print(f"Aufgeraeumt: {deleted} von {len(users)} Testnutzern geloescht")
    print("Alles ok" if not checks.failed else f"{checks.failed} Pruefungen fehlgeschlagen")
    return 1 if checks.failed else 0


if __name__ == "__main__":
    sys.exit(main())
