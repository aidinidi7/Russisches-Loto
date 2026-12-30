// Alle Tests: "node tests/run.js" oder tests/index.html im Browser oeffnen.
import "./cards.test.js";
import "./game.test.js";
import "./money.test.js";
import "./evening.test.js";
import "./room.test.js";
import "./round.test.js";
import "./cash.test.js";
import { report } from "./harness.js";

await report();
