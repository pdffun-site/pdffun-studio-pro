(function () {
  "use strict";

  const storageKey = "pdffun-share-usage";
  const setting = document.getElementById("usagePreference");
  const control = document.getElementById("shareUsage");
  const blocked = () => navigator.globalPrivacyControl === true || navigator.doNotTrack === "1";
  const optedIn = () => {
    try { return localStorage.getItem(storageKey) === "on"; } catch { return false; }
  };

  if (setting && control && !blocked()) {
    fetch("/api/usage", { cache: "no-store" })
      .then(response => response.ok ? response.json() : null)
      .then(config => {
        if (config?.enabled !== true) return;
        control.checked = optedIn();
        setting.hidden = false;
        control.addEventListener("change", () => {
          try {
            if (control.checked) localStorage.setItem(storageKey, "on");
            else localStorage.removeItem(storageKey);
          } catch { control.checked = false; }
        });
      }).catch(() => {});
  }

  window.PDFFunUsage = {
    record(tool) {
      if (blocked() || !optedIn()) return;
      fetch("/api/usage", {
        method: "POST", body: tool, headers: { "Content-Type": "text/plain" },
        referrerPolicy: "no-referrer", keepalive: true,
      }).catch(() => {});
    },
  };
})();
