// Einstiegspunkt: Einladung, letzter Raum oder Startseite.
import { parseRoomLink } from "./invite.js";
import { createOnline } from "./online.js";

const online = createOnline();
const roomLink = parseRoomLink(window.location.hash);
// Code aus der Adresse nehmen, damit ein Neuladen nicht erneut die Einladung auswertet.
if (window.location.hash) history.replaceState(null, "", window.location.pathname);

if (roomLink) online.openLink(roomLink);
else if (!online.resume()) online.openHome();

// Einladung angetippt, waehrend die Seite in diesem Tab schon offen ist.
window.addEventListener("hashchange", () => window.location.reload());
