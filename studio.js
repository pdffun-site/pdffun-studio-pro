(function () {
  "use strict";

  const keys = { favorites: "pdffun-favorites-v1", recent: "pdffun-recent-v1" };
  const tools = () => window.PDFFun.TOOLS;
  const t = (key, fallback) => window.PDFFunLocale?.get(key) || fallback;

  function read(key) {
    try {
      const result = JSON.parse(localStorage.getItem(keys[key]) || "[]");
      return Array.isArray(result) ? result.filter(id => tools().some(tool => tool.id === id)) : [];
    } catch {
      return [];
    }
  }

  function write(key, data) {
    try {
      localStorage.setItem(keys[key], JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }

  function draw() {
    const sections = { favorites: "studioFavorites", recent: "studioRecent" };
    for (const [key, id] of Object.entries(sections)) {
      const list = document.getElementById(id);
      if (!list) continue;
      const entries = read(key);
      const items = entries.map(entry => {
        const tool = tools().find(item => item.id === entry);
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = "/?tool=" + encodeURIComponent(entry);
        link.textContent = window.PDFFunLocale?.toolName(tool) || tool.name;
        item.append(link);
        if (key === "favorites") {
          const remove = document.createElement("button");
          remove.type = "button";
          remove.className = "utility-link";
          remove.textContent = t("remove", "Remove");
          remove.setAttribute("aria-label", `${remove.textContent} ${link.textContent}`);
          remove.onclick = () => { toggle(entry); draw(); };
          item.append(remove);
        }
        return item;
      });
      if (!items.length) {
        const empty = document.createElement("li");
        empty.className = "studio-empty";
        empty.textContent = key === "favorites" ? t("emptyFavorites", "Save a tool here for quick access.") : t("emptyRecent", "Completed tools will appear here.");
        items.push(empty);
      }
      list.replaceChildren(...items);
    }
    const clear = document.getElementById("studioClear");
    if (clear) clear.disabled = !read("recent").length;
  }

  function toggle(id) {
    const previous = read("favorites");
    const next = previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id];
    return write("favorites", next) ? next.includes(id) : null;
  }

  async function loadAccount() {
    const account = document.getElementById("studioAccount");
    if (!account || !document.querySelector('meta[name="pdffun-identity"]')) return;
    const status = document.getElementById("studioAuthStatus");
    try {
      account.hidden = false;
      const config = await fetch("/api/auth-config", { cache: "no-store" });
      if (!config.ok) throw Error("Account configuration unavailable");
      if (!(await config.json()).google) {
        status.textContent = "Google sign-in is awaiting private preview configuration.";
        return;
      }
      const response = await fetch("/api/me", { cache: "no-store" });
      if (response.status === 401) {
        const failed = new URLSearchParams(location.search).get("login") === "failed";
        status.textContent = failed ? "Google sign-in failed. Try again." : "Sign in or create an account with Google.";
        document.getElementById("studioLogin").hidden = false;
        return;
      }
      if (!response.ok) throw Error("Account unavailable");
      const profile = await response.json();
      status.textContent = profile.name ? `${profile.name} · ${profile.email}` : profile.email;
      document.getElementById("studioAdmin").hidden = !profile.isAdmin;
      document.getElementById("studioLogout").hidden = false;
    } catch {
      status.textContent = "Account information is unavailable.";
    }
  }

  window.PDFFunHistory = {
    record(id) { write("recent", [id, ...read("recent").filter(item => item !== id)].slice(0, 15)); },
    isFavorite(id) { return read("favorites").includes(id); },
    toggle,
  };

  document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("studioClear")?.addEventListener("click", () => { write("recent", []); draw(); });
    draw();
    void loadAccount();
  });
  window.addEventListener("pdffun:locale", draw);
  window.addEventListener("storage", draw);
})();
