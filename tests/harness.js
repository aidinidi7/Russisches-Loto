// Winziger Testrahmen, laeuft im Browser und mit Node. Vorlage: imposter-game.
const tests = [];

/** run darf auch async sein. Die Tests laufen nacheinander, sobald report() aufgerufen wird. */
export function test(name, run) {
  tests.push({ name, run });
}

/** JSON mit sortierten Feldern, weil Firebase Objekte alphabetisch zurueckgibt. */
function toComparable(value) {
  return JSON.stringify(value, (_, v) => (
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => (x < y ? -1 : 1)))
      : v
  ));
}

export function equal(actual, expected) {
  const [a, b] = [toComparable(actual), toComparable(expected)];
  if (a !== b) throw new Error(`erwartet ${b}, bekommen ${a}`);
}

export function ok(value) {
  if (!value) throw new Error(`erwartet einen Wert, bekommen ${JSON.stringify(value)}`);
}

/** Erwartet, dass run mit diesem Fehlercode scheitert. */
export function throws(run, code) {
  let result;
  try {
    result = run();
  } catch (error) {
    equal(error.code, code);
    return;
  }
  throw new Error(`erwartet Fehler "${code}", bekommen ${JSON.stringify(result)}`);
}

/** Wie throws, fuer ein Promise. */
export async function rejects(promise, code) {
  let result;
  try {
    result = await promise;
  } catch (error) {
    equal(error.code, code);
    return;
  }
  throw new Error(`erwartet Fehler "${code}", bekommen ${JSON.stringify(result)}`);
}

/** Fuehrt alle Tests aus und zeigt die Ergebnisse. Wird von run.js einmal aufgerufen. */
export async function report() {
  const results = [];
  for (const { name, run } of tests) {
    try {
      await run();
      results.push({ name });
    } catch (error) {
      results.push({ name, error: error.message });
    }
  }
  const failed = results.filter((r) => r.error).length;
  const summary = `${results.length - failed} ok, ${failed} Fehler`;
  if (typeof document === "undefined") showInTerminal(results, summary, failed);
  else showInPage(results, summary);
}

function showInTerminal(results, summary, failed) {
  for (const { name, error } of results) console.log(error ? `FEHLER ${name}: ${error}` : `ok     ${name}`);
  console.log(summary);
  if (failed) process.exitCode = 1;
}

function showInPage(results, summary) {
  document.getElementById("summary").textContent = summary;
  document.getElementById("results").replaceChildren(...results.map(({ name, error }) => {
    const item = document.createElement("li");
    item.textContent = error ? `${name}: ${error}` : name;
    if (error) item.className = "failed";
    return item;
  }));
}
