(function () {
  "use strict";

  const root = document.documentElement;
  const preference = matchMedia("(prefers-color-scheme: dark)");
  let chosen = null;
  try { chosen = localStorage.getItem("pdffun-theme"); } catch {}
  root.dataset.theme = chosen === "dark" || chosen === "light" ? chosen : preference.matches ? "dark" : "light";

  document.addEventListener("DOMContentLoaded", () => {
    const locale = window.PDFFunLocale;
    const bar = document.createElement("header");
    bar.className = "premium-nav";
    bar.innerHTML = `
      <a class="premium-brand" href="/" aria-label="PDFFun Ultimate">
        <span class="brand-mark"><svg viewBox="0 0 28 28" width="27" height="27" fill="none" aria-hidden="true">
          <path d="M7.5 4.5h8l4.5 4.5v14H7.5z M15.5 4.5V9H20 M11 13h6m-6 4h4" stroke="white" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M21 14v6m-3-3h6" stroke="#bef4d7" stroke-width="1.8" stroke-linecap="round"/>
        </svg></span><span>PDF<span>fun</span><small>ULTIMATE STUDIO</small></span>
      </a>
      <nav aria-label="Main navigation">
        <a href="/#tool-library" data-i18n="all">All tools</a>
        <a href="/studio" data-i18n="workspace">My workspace</a>
        <a href="/legal" data-i18n="privacy">Privacy</a>
      </nav>
      <div class="nav-actions">
        <select id="pdffunLocale" data-i18n-label="language" aria-label="Language">
          <option value="en">English</option><option value="es">Español</option><option value="fr">Français</option><option value="ar">العربية</option><option value="ur">اردو</option><option value="de">Deutsch</option><option value="pt">Português</option><option value="it">Italiano</option><option value="id">Bahasa Indonesia</option><option value="hi">हिन्दी</option><option value="nl">Nederlands</option><option value="pl">Polski</option><option value="vi">Tiếng Việt</option><option value="ja">日本語</option><option value="ko">한국어</option><option value="zh-Hans">简体中文</option><option value="tr">Türkçe</option><option value="ru">Русский</option><option value="uk">Українська</option><option value="sv">Svenska</option><option value="bn">বাংলা</option>
        </select>
        <button type="button" id="v6-theme" aria-label="Dark mode">
          <svg viewBox="0 0 24 24" aria-hidden="true" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 15.2A8.7 8.7 0 0 1 8.8 3.5 8.8 8.8 0 1 0 20.5 15.2Z"/></svg>
        </button>
      </div>`;
    const main = document.querySelector("main");
    if (main) {
      main.id ||= "pdffun-main";
      const skip = document.createElement("a");
      skip.href = "#" + main.id;
      skip.className = "skip-content";
      skip.dataset.i18n = "skipContent";
      skip.textContent = "Skip to content";
      skip.addEventListener("click", event => {
        event.preventDefault();
        main.tabIndex = -1;
        main.focus();
      });
      document.body.prepend(skip, bar);
    } else {
      document.body.prepend(bar);
    }
    if (location.pathname === "/studio" || location.pathname === "/legal") {
      bar.querySelector(`nav [href="${location.pathname}"]`)?.setAttribute("aria-current", "page");
    }
    const selector = bar.querySelector("select");
    if (locale) {
      selector.value = locale.current();
      selector.addEventListener("change", () => locale.change(selector.value));
      locale.render();
    } else {
      selector.hidden = true;
    }
    const button = bar.querySelector("button");
    const update = () => {
      const isDark = root.dataset.theme === "dark";
      button.setAttribute("aria-pressed", String(isDark));
      button.setAttribute("aria-label", locale?.get("dark") || "Dark mode");
      button.title = locale?.get(isDark ? "light" : "dark") || (isDark ? "Light mode" : "Dark mode");
    };
    button.addEventListener("click", () => {
      chosen = root.dataset.theme === "dark" ? "light" : "dark";
      root.dataset.theme = chosen;
      try { localStorage.setItem("pdffun-theme", chosen); } catch {}
      update();
    });
    preference.addEventListener("change", () => {
      if (chosen) return;
      root.dataset.theme = preference.matches ? "dark" : "light";
      update();
    });
    window.addEventListener("pdffun:locale", update);
    update();
  });
})();
