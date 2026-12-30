/**
 * Teilt einen Link ueber das Teilen-Menue des Handys, sonst ueber die Zwischenablage.
 * Liefert einen Hinweistext zum Anzeigen oder null, wenn keiner noetig ist.
 */
export async function shareLink(url) {
  if (navigator.share) {
    try {
      await navigator.share({ title: document.title, text: "Komm in unsere Loto-Runde:", url });
      return null;
    } catch (error) {
      if (error.name === "AbortError") return null; // Teilen-Menue wieder geschlossen
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return "Link kopiert. Einfach in die Gruppe einfügen.";
  } catch {
    return `Schick diesen Link in die Gruppe: ${url}`;
  }
}
