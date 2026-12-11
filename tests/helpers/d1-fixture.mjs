import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";

const schema = await readFile(new URL("../../server/migrations/0001_identity.sql", import.meta.url), "utf8");

export function createTestDatabase() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(schema);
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

  return { binding, close: () => sql.close() };
}
