import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";

const migrations = ["0001_identity.sql", "0002_usage.sql"];
const schemas = await Promise.all(migrations.map(file =>
  readFile(new URL("../../server/migrations/" + file, import.meta.url), "utf8")));

export function createTestDatabase({ analytics = true } = {}) {
  const sql = new DatabaseSync(":memory:");
  sql.exec(schemas[0]);
  if (analytics) sql.exec(schemas[1]);
  const binding = {
    prepare(query) {
      return {
        bind(...args) {
          const statement = sql.prepare(query);
          return {
            all: async () => ({ results: statement.all(...args) }),
            first: async () => statement.get(...args),
            run: async () => ({ meta: statement.run(...args) }),
          };
        },
        all: async () => ({ results: sql.prepare(query).all() }),
      };
    },
    async batch(statements) {
      sql.exec("BEGIN TRANSACTION");
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.run());
        sql.exec("COMMIT");
        return results;
      } catch (error) {
        sql.exec("ROLLBACK");
        throw error;
      }
    },
  };

  return { binding, applyUsageMigration: () => sql.exec(schemas[1]), close: () => sql.close() };
}
