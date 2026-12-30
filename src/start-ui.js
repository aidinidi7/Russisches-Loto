// Startseite und Beitreten. Zeigt nur an und meldet Eingaben per Callback.
import { setText, showScreen } from "./ui.js";

const $ = (id) => document.getElementById(id);

export function createStartUi({ onHost, onJoin, onBack, onSubmit }) {
  const code = $("join-code");
  const name = $("join-name");
  const submit = $("join-submit");
  let submitLabel = "";

  $("home-title").textContent = document.title;
  $("btn-host").addEventListener("click", onHost);
  $("btn-join").addEventListener("click", onJoin);
  $("btn-join-back").addEventListener("click", onBack);
  $("join-form").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!submit.disabled) onSubmit({ code: code.value.trim(), name: name.value });
  });

  function showError(text) {
    setText($("join-error"), text);
  }

  function setBusy(busy) {
    submit.disabled = busy;
    submit.textContent = busy ? "Einen Moment ..." : submitLabel;
  }

  return {
    showHome({ notice }) {
      setText($("home-notice"), notice);
      showScreen("home");
    },

    /** mode: "host", "join" (Code eintippen) oder "link" (Code kommt aus der Einladung). */
    showJoin({ mode, code: roomCode, name: lastName }) {
      $("join-title").textContent = {
        host: "Raum hosten", join: "Raum beitreten", link: `Raum ${roomCode} beitreten`,
      }[mode];
      submitLabel = mode === "host" ? "Raum aufmachen" : "Beitreten";
      code.value = roomCode ?? "";
      name.value = lastName;
      $("join-code-field").hidden = mode !== "join";
      showError(null);
      setBusy(false);
      showScreen("join");
      (mode === "join" ? code : name).focus();
    },

    showError,
    setBusy,
  };
}
