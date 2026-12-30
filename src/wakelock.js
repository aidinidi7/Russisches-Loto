// Laesst den Bildschirm waehrend der Runde an. Geht nur ueber https, sonst passiert einfach nichts.
let wanted = false;
let lock = null;

async function update() {
  if (!wanted) {
    lock?.release().catch(() => {});
    lock = null;
  } else if (!lock && document.visibilityState === "visible") {
    try {
      const fresh = await navigator.wakeLock.request("screen");
      // Der Browser gibt die Sperre selbst frei, sobald die Seite in den Hintergrund geht.
      fresh.addEventListener("release", () => { if (lock === fresh) lock = null; });
      lock = fresh;
      if (!wanted) update();
    } catch {
      // Nicht erlaubt, zum Beispiel im Stromsparmodus.
    }
  }
}

export function keepAwake(on) {
  if (wanted === on) return;
  wanted = on;
  update();
}

document.addEventListener("visibilitychange", update);
