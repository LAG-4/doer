import * as Effect from "effect/Effect";
import * as Migrator from "effect/sql/Migrator";
import * as SqlClient from "effect/sql/SqlClient";

import DoerLegacySchedules from "./DoerLegacySchedules.ts";

// Fork-local imports live outside the canonical effect_sql_migrations ids so a
// future upstream migration can never collide with them. They run after the
// canonical migrations and track themselves in doer_schema_migrations.
export const DOER_LEGACY_SCHEDULES_ID = 1;
export const DOER_LEGACY_SCHEDULES_NAME = "LegacySchedules";
const NATIVE_ONE_TIME_SCHEDULES_ID = 2;
const NATIVE_ONE_TIME_SCHEDULES_NAME = "NativeOneTimeSchedules";

export const ensureDoerSchemaMigrations = Effect.fn("ensureDoerSchemaMigrations")(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`
    CREATE TABLE IF NOT EXISTS doer_schema_migrations (
      migration_id INTEGER PRIMARY KEY,
      name TEXT NOT NULL
    )
  `;
});

const readDoerMigrationState = Effect.fn("readDoerMigrationState")(function* () {
  const sql = yield* SqlClient.SqlClient;
  const recorded = yield* sql<{
    readonly migration_id: number;
    readonly name: string;
  }>`SELECT migration_id, name FROM doer_schema_migrations`;
  const first = recorded.find((row) => row.migration_id === DOER_LEGACY_SCHEDULES_ID);
  const second = recorded.find((row) => row.migration_id === NATIVE_ONE_TIME_SCHEDULES_ID);
  if (
    (first && first.name !== DOER_LEGACY_SCHEDULES_NAME) ||
    (second && (second.name !== NATIVE_ONE_TIME_SCHEDULES_NAME || !first)) ||
    recorded.length !== Number(first !== undefined) + Number(second !== undefined)
  ) {
    return yield* new Migrator.MigrationError({
      kind: "BadState",
      message: "Cannot upgrade Doer with unexpected migration history.",
    });
  }
  return { first, second };
});

/**
 * Run the fork-local Doer import once. Idempotent (the import uses
 * IF NOT EXISTS / OR IGNORE) and transactional, so an interrupted run can be
 * retried safely. Fails closed on an unexpected fork ledger instead of
 * skipping it. Returns true when the import ran.
 */
export const runDoerMigrations = Effect.fn("runDoerMigrations")(function* () {
  const sql = yield* SqlClient.SqlClient;
  // Completed Doer databases can start even when another process owns the write lock.
  const ledger = yield* sql`SELECT name FROM sqlite_master
    WHERE type = 'table' AND name = 'doer_schema_migrations'`;
  if (ledger.length > 0 && (yield* readDoerMigrationState()).second) return false;

  return yield* sql.withTransaction(
    Effect.gen(function* () {
      yield* ensureDoerSchemaMigrations();
      const { first, second } = yield* readDoerMigrationState();
      if (second) return false;
      if (!first) {
        yield* DoerLegacySchedules.pipe(
          Effect.catchTags({
            SchemaError: (cause) =>
              new Migrator.MigrationError({
                kind: "Failed",
                message: "Could not import Doer schedules from the legacy database.",
                cause,
              }),
          }),
        );
        yield* sql`UPDATE scheduled_tasks SET thread_mode = 'continue'
          WHERE thread_id IS NOT NULL AND thread_mode = 'new_thread'
            AND task_id IN (SELECT automation_id FROM projection_automations)`.pipe(
          Effect.when(
            Effect.map(
              sql`SELECT name FROM sqlite_master WHERE name = 'projection_automations'`,
              (tables) => tables.length > 0,
            ),
          ),
        );
        yield* sql`INSERT INTO doer_schema_migrations (migration_id, name) VALUES (${DOER_LEGACY_SCHEDULES_ID}, ${DOER_LEGACY_SCHEDULES_NAME})`;
      }
      yield* sql`
        UPDATE scheduled_tasks
        SET schedule_json = json_object('type', 'once', 'runAt', json_extract(schedule_json, '$.onceAt'))
        WHERE json_valid(schedule_json)
          AND json_extract(schedule_json, '$.type') = 'interval'
          AND json_type(schedule_json, '$.onceAt') = 'text'
      `;
      yield* sql`INSERT INTO doer_schema_migrations (migration_id, name) VALUES (${NATIVE_ONE_TIME_SCHEDULES_ID}, ${NATIVE_ONE_TIME_SCHEDULES_NAME})`;
      return true;
    }),
  );
});
