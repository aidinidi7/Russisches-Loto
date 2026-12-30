/**
 * Teilt ueber das Teilen-Menue des Handys, sonst ueber die Zwischenablage.
 * Liefert einen Hinweistext zum Anzeigen oder null, wenn keiner noetig ist.
 */
async function share(data, clipboardText, copied, failed) {
  if (navigator.share) {
    try {
      await navigator.share(data);
      return null;
    } catch (error) {
      if (error.name === "AbortError") return null; // Teilen-Menue wieder geschlossen
    }
  }
  try {
    await navigator.clipboard.writeText(clipboardText);
    return copied;
  } catch {
    return failed;
  }
}

export function shareLink(url) {
  return share(
    { title: document.title, text: "Komm in unsere Loto-Runde:", url },
    url,
    "Link kopiert. Einfach in die Gruppe einfügen.",
    `Schick diesen Link in die Gruppe: ${url}`,
  );
}

export function shareSummary(text) {
  return share({ text }, text, "Kopiert. Einfach in die Gruppe einfügen.", "Teilen geht hier nicht. Mach einen Screenshot.");
}
