import * as Effect from "effect/Effect";

import createAutomations from "./051_ProjectionAutomations.ts";
import addDedicatedThread from "./052_ProjectionAutomationsDedicatedThread.ts";

// Upstream databases can already record IDs 51/52 for different migrations.
// Replay Doer's idempotent schema additions at a fresh ID without changing
// migration history or overwriting existing schedules.
export default Effect.gen(function* () {
  yield* createAutomations;
  yield* addDedicatedThread;
});
