(function () {
  "use strict";

  const locale = window.PDFFunLocale;
  const toolName = tool => locale.toolName(tool);
  let category = "all";

  const searchText = text => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

  function render() {
    const query = searchText(document.getElementById("searchInput").value.trim());
    const grid = document.getElementById("toolsGrid");
    const tools = window.PDFFun.TOOLS.filter(tool =>
      (category === "all" || tool.cat === category) &&
      (!query || [tool.name, toolName(tool), tool.desc, locale.toolDescription(tool).text, tool.id].some(text => searchText(text).includes(query)))
    );
    const cards = tools.map(tool => {
      const link = document.createElement("a");
      link.href = `/?tool=${tool.id}`;
      link.className = "tool-card";
      link.dataset.toolId = tool.id;
      link.dataset.category = tool.cat;
      const icon = document.createElement("span");
      icon.className = "tool-card-icon";
      icon.innerHTML = window.hybridIcon(tool.id);
      const heading = document.createElement("h3");
      heading.textContent = toolName(tool);
      const description = document.createElement("p");
      const { text, lang } = locale.toolDescription(tool);
      description.textContent = text;
      description.lang = lang;
      const tag = document.createElement("span");
      tag.className = "tool-card-category";
      tag.textContent = locale.get(tool.cat);
      link.append(icon, tag, heading, description);
      link.addEventListener("click", event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        window.selectTool(tool.id);
      });
      return link;
    });
    if (!cards.length) {
      const empty = document.createElement("p");
      empty.className = "empty-tools";
      empty.textContent = locale.get("noResults");
      cards.push(empty);
    }
    grid.replaceChildren(...cards);
    document.getElementById("toolCount").textContent = String(tools.length);
  }

  function filter(next) {
    category = next;
    for (const button of document.querySelectorAll(".cat-pill")) {
      button.setAttribute("aria-pressed", String(button.dataset.filter === category));
    }
    render();
  }

  document.addEventListener("DOMContentLoaded", () => {
    const search = document.getElementById("searchInput");
    search.addEventListener("input", () => filter("all"));
    search.addEventListener("keydown", event => {
      if (event.key === "Enter") document.querySelector(".tool-card")?.focus();
    });
    for (const button of document.querySelectorAll("[data-filter]")) {
      button.addEventListener("click", () => {
        search.value = "";
        filter(button.dataset.filter);
        if (button.closest(".quick-studios")) document.getElementById("tool-library").scrollIntoView({ block: "start" });
      });
    }
    document.getElementById("processBtn").onclick = window.runActiveTool;
    document.getElementById("sampleBtn").onclick = window.loadSampleForActiveTool;
    document.getElementById("downloadBtn").onclick = window.triggerDownload;
    document.getElementById("previewPrev").onclick = () => window.changePreviewPage(-1);
    document.getElementById("previewNext").onclick = () => window.changePreviewPage(1);
    document.getElementById("installButton").onclick = window.installPwaApp;
    document.getElementById("dismissInstall").onclick = () => { document.getElementById("pwaInstallBanner").classList.add("hidden"); };
    window.addEventListener("pdffun:locale", render);
    filter("all");
  });
})();
