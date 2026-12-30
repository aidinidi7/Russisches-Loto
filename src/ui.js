// Gemeinsames fuer die Screens: Screen wechseln, Dialoge, Plus-Minus-Regler.
const $ = (id) => document.getElementById(id);

export function element(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

/** Zeigt genau einen Screen: "home", "join", "lobby", "play" oder "done". */
export function showScreen(name) {
  const changed = $(`screen-${name}`).hidden;
  document.querySelectorAll(".screen").forEach((screen) => {
    screen.hidden = screen.id !== `screen-${name}`;
  });
  document.body.dataset.screen = name;
  if (!changed) return;
  window.scrollTo(0, 0);
  closeDialogs();
}

export function closeDialogs() {
  document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
}

export function setText(element, text) {
  element.textContent = text ?? "";
  element.hidden = !text;
}

document.querySelectorAll("dialog").forEach((dialog) => {
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close(""); // Daneben getippt
  });
});

document.querySelectorAll(".help").forEach((button) => {
  button.addEventListener("click", () => $("rules-dialog").showModal());
});
$("rules-dialog").addEventListener("click", () => $("rules-dialog").close());

/** Was hinter dem Fragezeichen steht. mode: "rows" oder "full". */
export function setRules(mode) {
  $("rules-dialog").querySelectorAll("dl").forEach((list) => { list.hidden = list.dataset.mode !== mode; });
}

/** So lange nimmt eine Rueckfrage noch nichts an. Der zweite Tipp eines Doppeltipps wuerde sie sonst beantworten. */
const CONFIRM_GUARD_MS = 400;
let confirmOpenedAt = 0;
$("confirm-dialog").addEventListener("click", (event) => {
  if (event.timeStamp - confirmOpenedAt > CONFIRM_GUARD_MS) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);

/** Rueckfrage. Liefert true, wenn bestaetigt wurde. */
export function confirm({ title, text, confirmLabel, cancelLabel = "Abbrechen" }) {
  const dialog = $("confirm-dialog");
  $("confirm-title").textContent = title;
  setText($("confirm-text"), text);
  $("confirm-ok").textContent = confirmLabel;
  $("confirm-cancel").textContent = cancelLabel;
  dialog.returnValue = "";
  confirmOpenedAt = performance.now();
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "ok"), { once: true });
  });
}

/** Regler mit Minus und Plus. onStep bekommt -1 oder 1. */
export function createStepper(root, onStep) {
  const [less, more] = root.querySelectorAll("button");
  const output = root.querySelector("output");
  less.addEventListener("click", () => onStep(-1));
  more.addEventListener("click", () => onStep(1));
  return {
    set({ text, canLess, canMore }) {
      output.textContent = text;
      less.disabled = !canLess;
      more.disabled = !canMore;
    },
  };
}
