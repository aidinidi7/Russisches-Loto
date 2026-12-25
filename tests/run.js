// Alle Tests: "node tests/run.js" oder tests/index.html im Browser oeffnen.
import "./cards.test.js";
import { report } from "./harness.js";

await report();
