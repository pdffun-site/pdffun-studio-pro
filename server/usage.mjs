const retentionDays = 30;
const catalogs = new WeakMap();
const maintenance = new WeakMap();
const schemaChecks = new WeakMap();
const dateKey = date => date.toISOString().slice(0, 10);

export const usageEnabled = env => env.USAGE_ANALYTICS_ENABLED === "true";
export const hasPrivacySignal = request => request.headers.get("Sec-GPC") === "1" || request.headers.get("DNT") === "1";

export async function usageSchemaReady(db) {
  if (schemaChecks.has(db)) return schemaChecks.get(db);
  const check = (async () => {
    try {
      await Promise.all([
        db.prepare("SELECT day, tool, runs FROM guest_tool_usage LIMIT 0").all(),
        db.prepare("SELECT subject, day, tool, runs FROM member_tool_usage LIMIT 0").all(),
      ]);
      return true;
    } catch {
      return false;
    }
  })();
  schemaChecks.set(db, check);
  if (await check) return true;
  schemaChecks.delete(db);
  return false;
}

async function getCatalog(assets, origin) {
  if (!catalogs.has(assets)) {
    const lookup = (async () => {
      const result = await assets.fetch(new Request(new URL("/usage-catalog.json", origin)));
      if (!result.ok) throw new Error("Usage catalog unavailable");
      return new Map(await result.json());
    })();
    catalogs.set(assets, lookup);
    lookup.catch(() => catalogs.delete(assets));
  }
  return catalogs.get(assets);
}

function period(now = new Date()) {
  return {
    day: dateKey(now),
    cutoff: dateKey(new Date(now.getTime() - (retentionDays - 1) * 86400000)),
  };
}

async function prune(db, { day, cutoff }) {
  const previous = maintenance.get(db);
  if (previous?.day === day) return previous.done;
  const done = db.batch([
    db.prepare("DELETE FROM guest_tool_usage WHERE day < ?").bind(cutoff),
    db.prepare("DELETE FROM member_tool_usage WHERE day < ?").bind(cutoff),
  ]);
  maintenance.set(db, { day, done });
  try {
    await done;
  } catch (error) {
    if (maintenance.get(db)?.done === done) maintenance.delete(db);
    throw error;
  }
}

export async function readTool(request) {
  if (request.headers.get("Content-Type") !== "text/plain" || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let tool = "";
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 64) {
        await reader.cancel();
        return null;
      }
      tool += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
  tool += decoder.decode();
  return /^[a-z0-9-]{1,64}$/.test(tool) ? tool : null;
}

export async function recordUsage(env, tool, user) {
  const catalog = await getCatalog(env.ASSETS, env.PUBLIC_ORIGIN);
  if (!catalog.has(tool)) return false;
  const window = period();
  await prune(env.DB, window);
  if (user) {
    await env.DB.prepare(`INSERT INTO member_tool_usage(subject, day, tool, runs) VALUES (?, ?, ?, 1)
      ON CONFLICT(subject, day, tool) DO UPDATE SET runs = runs + 1 WHERE runs < 10000`)
      .bind(user.subject, window.day, tool).run();
  } else {
    await env.DB.prepare(`INSERT INTO guest_tool_usage(day, tool, runs) VALUES (?, ?, 1)
      ON CONFLICT(day, tool) DO UPDATE SET runs = runs + 1 WHERE runs < 10000`)
      .bind(window.day, tool).run();
  }
  return true;
}

export async function usageReport(env, subjects) {
  const window = period();
  const [catalog] = await Promise.all([getCatalog(env.ASSETS, env.PUBLIC_ORIGIN), prune(env.DB, window)]);
  const db = env.DB;
  const [totals, top, members] = await Promise.all([
    db.prepare(`SELECT
      (SELECT COALESCE(SUM(runs), 0) FROM guest_tool_usage WHERE day >= ?) AS guests,
      (SELECT COALESCE(SUM(runs), 0) FROM member_tool_usage WHERE day >= ?) AS members`)
      .bind(window.cutoff, window.cutoff).first(),
    db.prepare(`SELECT tool, SUM(guests) AS guests, SUM(members) AS members FROM (
      SELECT tool, runs AS guests, 0 AS members FROM guest_tool_usage WHERE day >= ?
      UNION ALL SELECT tool, 0, runs FROM member_tool_usage WHERE day >= ?
      ) GROUP BY tool ORDER BY SUM(guests + members) DESC, tool LIMIT 10`)
      .bind(window.cutoff, window.cutoff).all(),
    subjects.length ? db.prepare(`WITH totals AS (
      SELECT subject, tool, SUM(runs) AS runs FROM member_tool_usage
      WHERE day >= ? AND subject IN (${subjects.map(() => "?").join(",")}) GROUP BY subject, tool
      ), ranked AS (
      SELECT subject, tool, runs, SUM(runs) OVER (PARTITION BY subject) AS total,
        ROW_NUMBER() OVER (PARTITION BY subject ORDER BY runs DESC, tool) AS position FROM totals
      ) SELECT subject, tool, runs, total FROM ranked WHERE position <= 5 ORDER BY subject, position`)
      .bind(window.cutoff, ...subjects).all() : { results: [] },
  ]);
  const byMember = new Map();
  for (const row of members.results) {
    if (!byMember.has(row.subject)) byMember.set(row.subject, { total: row.total, tools: [] });
    byMember.get(row.subject).tools.push({ name: catalog.get(row.tool) ?? row.tool, runs: row.runs });
  }
  return {
    totals,
    tools: top.results.map(row => ({ ...row, name: catalog.get(row.tool) ?? row.tool })),
    members: byMember,
  };
}
