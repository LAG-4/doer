import { assert, it } from "@effect/vitest";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Effect from "effect/Effect";
import * as SqlClient from "effect/unstable/sql/SqlClient";

import { runMigrations } from "../Migrations.ts";
import repairAutomations from "./058_RepairDoerAutomations.ts";

it.layer(NodeSqliteClient.layer({ filename: ":memory:" }))(
  "Doer schedule migration repair",
  (it) => {
    it.effect("repairs a database whose recorded IDs skipped Doer's schedule schema", () =>
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient;
        yield* runMigrations({ toMigrationInclusive: 57 });
        // An upstream database has these migration IDs but no Doer tables.
        yield* sql`DROP TABLE projection_automation_runs`;
        yield* sql`DROP TABLE projection_automations`;
        yield* runMigrations();
        const columns = yield* sql<{ name: string }>`PRAGMA table_info(projection_automations)`;
        assert.isTrue(columns.some((column) => column.name === "dedicated_thread"));
        const runs = yield* sql`SELECT * FROM projection_automation_runs`;
        assert.deepEqual(runs, []);
        const pending = yield* runMigrations();
        assert.deepEqual(pending, []);
      }),
    );

    it.effect("preserves existing schedules and occurrence records when replayed", () =>
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient;
        yield* runMigrations();
        yield* sql`
        INSERT INTO projection_automations (
          automation_id, project_id, thread_id, title, prompt, schedule_json,
          state, runs_json, created_at, updated_at, dedicated_thread
        ) VALUES ('saved', 'space', 'task', 'Daily brief', 'Summarize', '{}',
          'paused', '[]', '2026-10-12', '2026-10-12', 0)
      `;
        yield* sql`
        INSERT INTO projection_automation_runs VALUES ('saved', 'first', 'task', '2026-10-12', 'ran')
      `;
        const before = yield* sql`SELECT * FROM projection_automations`;
        const runsBefore = yield* sql`SELECT * FROM projection_automation_runs`;
        yield* repairAutomations;
        yield* repairAutomations;
        assert.deepEqual(yield* sql`SELECT * FROM projection_automations`, before);
        assert.deepEqual(yield* sql`SELECT * FROM projection_automation_runs`, runsBefore);
      }),
    );
  },
);
