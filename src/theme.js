// Design waehlen, jeder fuer sein eigenes Handy. Kein Modul: Es laeuft, bevor die Seite zu sehen
// ist, sonst blitzt kurz das andere Design auf. Wie die Designs aussehen, steht in theme.css.
(() => {
  const KEY = "loto.theme.v1";
  const THEMES = [
    { id: "matrjoschka", label: "Matrjoschka", image: "theme/doll-1.svg" },
    { id: "gschel", label: "Gschel", image: "theme/plate-1.svg" },
  ];
  const root = document.documentElement;

  function load() {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  }

  function apply(id) {
    root.dataset.theme = id;
    // Die Leiste des Browsers bekommt dieselbe Farbe wie der Kopf der Seite.
    const color = getComputedStyle(root).getPropertyValue("--bg").trim();
    if (color) document.querySelector("meta[name=theme-color]").content = color;
    document.querySelectorAll(".themes button").forEach((button) => {
      button.setAttribute("aria-pressed", button.dataset.id === id);
    });
  }

  function choose(id) {
    apply(id);
    try {
      localStorage.setItem(KEY, id);
    } catch {
      // Ohne Speicher gilt die Wahl nur, bis die Seite neu geladen wird.
    }
  }

  const saved = load();
  if (THEMES.some(({ id }) => id === saved)) root.dataset.theme = saved;

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(".themes").forEach((group) => {
      group.append(...THEMES.map(({ id, label, image }) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.id = id;
        button.setAttribute("aria-label", label);
        const picture = document.createElement("img");
        picture.src = image;
        picture.alt = "";
        button.append(picture);
        button.addEventListener("click", () => choose(id));
        return button;
      }));
    });
    apply(root.dataset.theme);
  });
})();
