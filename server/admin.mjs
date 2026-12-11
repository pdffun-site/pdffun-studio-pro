import { usageEnabled, usageReport } from "./usage.mjs";

const escapeHTML = value => String(value).replace(/[&<>"']/g, character =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);

const pageSize = 25;

function layout(title, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${title} | PDFFun</title><link rel="stylesheet" href="/admin-ui.css"></head><body><header><div class="shell nav"><a class="brand" href="/">PDFFun</a><a href="/studio">My workspace</a></div></header><main class="shell">${body}</main></body></html>`;
}

export function accessPage(status) {
  const signedOut = status === 401;
  const title = signedOut ? "Sign in required" : "Administrator access required";
  const message = signedOut ? "Sign in with your administrator account to open Super Admin."
    : "Your account does not have permission to open Super Admin.";
  const action = signedOut ? '<a class="primary" href="/auth/google">Continue with Google</a>' :
    '<a class="primary" href="/studio">Return to workspace</a>';
  return layout(title, `<section class="notice"><h1>${title}</h1><p>${message}</p><div class="actions">${action}<a href="/tools">Browse PDF tools</a></div></section>`);
}

function memberActivity(entry) {
  if (!entry) return "0";
  const tools = entry.tools.map(tool => `<li>${escapeHTML(tool.name)} · ${tool.runs}</li>`).join("");
  return `<details><summary>${entry.total}</summary><ul class="member-tools">${tools}</ul></details>`;
}

function accountRow(account, allowedAdmins, usage) {
  const { subject, display_name: name, email, disabled, sessions } = account;
  const subjectValue = escapeHTML(subject);
  const identity = allowedAdmins.has(subject) ? "Super Admin" : disabled ? "Disabled" : "Enabled";
  const toggle = disabled ? "enable" : "disable";
  const forms = allowedAdmins.has(subject) ? '<span class="quiet">Managed in settings</span>' :
    `<form class="actions" method="post" action="/api/admin/access"><input type="hidden" name="subject" value="${subjectValue}"><button name="action" value="${toggle}">${disabled ? "Enable account" : "Disable account"}</button>${sessions ? '<button name="action" value="revoke">Revoke sessions</button>' : ""}</form>`;
  return `<tr><th scope="row"><strong>${escapeHTML(name || email)}</strong><span class="quiet">${escapeHTML(email)}</span></th><td><span class="status">${identity}</span></td><td>${sessions}</td>${usage ? `<td>${memberActivity(usage.members.get(subject))}</td>` : ""}<td>${forms}</td></tr>`;
}

function analyticsPanel(usage) {
  if (!usage) return '<section class="panel"><h2>Usage analytics</h2><p>Usage analytics are temporarily unavailable.</p></section>';
  const peak = Math.max(1, ...usage.tools.map(row => row.guests + row.members));
  const ranking = usage.tools.map(row => `<tr><th scope="row">${escapeHTML(row.name)}</th><td><meter min="0" max="${peak}" value="${row.guests + row.members}" aria-label="Total completed runs"></meter></td><td>${row.guests}</td><td>${row.members}</td></tr>`).join("");
  return `<section class="panel usage-panel"><h2>Usage analytics</h2><p>Opt-in completed runs over the last 30 UTC days.</p>
    <dl class="metrics"><div><dt>Guest runs</dt><dd>${usage.totals.guests}</dd></div><div><dt>Signed-in runs</dt><dd>${usage.totals.members}</dd></div></dl>
    ${ranking ? `<div class="table-wrap"><table><caption>Most-used tools</caption><thead><tr><th scope="col">Tool</th><th scope="col">Activity</th><th scope="col">Guest runs</th><th scope="col">Signed-in runs</th></tr></thead><tbody>${ranking}</tbody></table></div>` : "<p>No shared tool runs in this period.</p>"}</section>`;
}

export async function adminDashboard(env, allowedAdmins, url, now) {
  const db = env.DB;
  const query = (url.searchParams.get("q") || "").trim().slice(0, 160);
  const filter = url.searchParams.get("status");
  const status = ["enabled", "disabled"].includes(filter) ? filter : "all";
  const requested = Number(url.searchParams.get("page"));
  const page = Number.isInteger(requested) && requested >= 1 && requested <= 10000 ? requested : 1;
  const flag = status === "all" ? -1 : Number(status === "disabled");
  const [totals, accounts, latest] = await Promise.all([
    db.prepare(`SELECT (SELECT COUNT(*) FROM users) AS accounts,
      (SELECT COUNT(*) FROM users WHERE disabled = 1) AS disabled,
      (SELECT COUNT(*) FROM sessions WHERE expires_at > ?) AS sessions`).bind(now).first(),
    db.prepare(`SELECT u.subject, u.display_name, u.email, u.disabled,
        (SELECT COUNT(*) FROM sessions s WHERE s.subject = u.subject AND s.expires_at > ?) AS sessions
      FROM users u
      WHERE (? = -1 OR u.disabled = ?) AND (
        instr(lower(u.email), lower(?)) > 0 OR instr(lower(u.display_name), lower(?)) > 0)
      ORDER BY u.created_at DESC, u.subject
      LIMIT ? OFFSET ?`).bind(now, flag, flag, query, query, pageSize + 1, (page - 1) * pageSize).all(),
    db.prepare(`SELECT e.action, e.target, e.created_at, u.email FROM admin_events e
      LEFT JOIN users u ON u.subject = e.target ORDER BY e.id DESC LIMIT 20`).all(),
  ]);
  const shownAccounts = accounts.results.slice(0, pageSize);
  const analytics = usageEnabled(env);
  const usage = analytics ? await usageReport(env, shownAccounts.map(account => account.subject)).catch(() => null) : null;
  const rows = shownAccounts.map(account => accountRow(account, allowedAdmins, usage)).join("");
  const events = latest.results.map(event => {
    const date = new Date(event.created_at * 1000).toISOString();
    return `<li><strong>${escapeHTML(event.action)} · ${escapeHTML(event.email || "Unavailable account")}</strong><time datetime="${date}">${date.replace("T", " ").slice(0, 16)} UTC</time></li>`;
  }).join("");
  const link = (number, label) => `<a href="/admin?${escapeHTML(new URLSearchParams({ q: query, status, page: number }))}">${label}</a>`;
  const pagination = `${page > 1 ? link(page - 1, "Previous page") : ""}${accounts.results.length > pageSize && page < 10000 ? link(page + 1, "Next page") : ""}`;
  return layout("Super Admin", `<section class="intro"><h1>Super Admin</h1><p>Manage accounts and review recent access changes.</p></section>
    <dl class="metrics"><div><dt>Registered accounts</dt><dd>${totals.accounts}</dd></div><div><dt>Disabled accounts</dt><dd>${totals.disabled}</dd></div><div><dt>Active sessions</dt><dd>${totals.sessions}</dd></div></dl>
    ${analytics ? analyticsPanel(usage) : ""}
    <section class="panel"><h2>Accounts</h2><form class="filters" method="get" action="/admin"><label>Search by name or email<input type="search" name="q" value="${escapeHTML(query)}" maxlength="160"></label><label>Account status<select name="status">${["all", "enabled", "disabled"].map(item => `<option${status === item ? " selected" : ""} value="${item}">${item === "all" ? "All accounts" : item === "enabled" ? "Enabled" : "Disabled"}</option>`).join("")}</select></label><button class="primary">Apply filters</button></form>
    ${rows ? `<div class="table-wrap"><table><thead><tr><th scope="col">Account</th><th scope="col">Status</th><th scope="col">Active sessions</th>${usage ? '<th scope="col">Runs in 30 days</th>' : ""}<th scope="col">Actions</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="quiet">No accounts match your filters.</p>'}
    ${pagination ? `<nav class="actions" aria-label="Account pages">${pagination}</nav>` : ""}</section>
    <section class="panel"><h2>Recent admin actions</h2>${events ? `<ul class="audit">${events}</ul>` : "<p>No recent actions.</p>"}</section>`);
}
