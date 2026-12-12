const origin = "https://pdffun.link";
const siteName = "PDFFun Studio Pro";
const image = origin + "/icon-512.png";

const htmlEntities = {
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
};

export const escapeHTML = value => value.replace(/[&<>"']/g, char => htmlEntities[char]);

function decodeHTML(value) {
  const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'" };
  return value.replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, entity) => entities[entity]);
}

function attribute(tag, name) {
  return tag.match(new RegExp(`\\s${name}="([^"]*)"`, "i"))?.[1];
}

function meta(key, value, attr = "name") {
  return `<meta ${attr}="${key}" content="${escapeHTML(value)}">`;
}

function application(name, description, url) {
  return {
    "@type": "WebApplication",
    name,
    description,
    url,
    inLanguage: "en",
    applicationCategory: "UtilitiesApplication",
    browserRequirements: "Requires JavaScript",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
  };
}

function structuredData(file, tool, title, description, canonical) {
  const graph = [];
  if (file === "index.html") {
    graph.push({ "@type": "WebSite", name: siteName, url: origin + "/", inLanguage: "en" });
    graph.push(application(siteName, description, canonical));
  }
  if (tool) graph.push(application(tool.name, description, canonical));
  if (file !== "index.html") {
    const items = [
      { name: "PDFFun", item: origin + "/" },
      ...(tool ? [{ name: "All tools", item: origin + "/tools" }] : []),
      { name: tool?.name ?? title, item: canonical },
    ];
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: items.map((item, index) => ({ "@type": "ListItem", position: index + 1, ...item })),
    });
  }
  const json = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replaceAll("<", "\\u003c");
  return `<script type="application/ld+json">${json}</script>`;
}

export function renderSeo(html, file, { privateBuild, tool }) {
  const head = html.match(/<head>[\s\S]*?<\/head>/i)?.[0];
  if (!head) throw new Error(`Missing HTML head in ${file}`);

  const tags = [...head.matchAll(/<meta\b[^>]*>/gi)].map(match => match[0]);
  const robots = tags.find(tag => attribute(tag, "name") === "robots");
  const indexable = !privateBuild && file !== "studio.html" && file !== "404.html" &&
    !/\bnoindex\b/i.test(attribute(robots ?? "", "content") ?? "");
  const kept = head
    .replace(/<meta\b[^>]*>/gi, tag => {
      const key = attribute(tag, "name") ?? attribute(tag, "property") ?? "";
      return /^(robots|keywords|og:.+|twitter:.+)$/i.test(key) ? "" : tag;
    })
    .replace(/<link\b[^>]*>/gi, tag => attribute(tag, "rel") === "canonical" ? "" : tag)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, tag =>
      attribute(tag.slice(0, tag.indexOf(">")), "type") === "application/ld+json" ? "" : tag);

  const metadata = [meta("robots", indexable ? "index,follow" : "noindex,nofollow")];
  if (!indexable) return { html: html.replace(head, () => kept.replace(/<\/head>/i, `${metadata[0]}\n</head>`)) };

  const title = decodeHTML(head.match(/<title>([^<]+)<\/title>/i)?.[1]?.trim() ?? "");
  const description = decodeHTML(attribute(tags.find(tag => attribute(tag, "name") === "description") ?? "",
    "content")?.trim() ?? "");
  if (!title || !description) throw new Error(`Indexable page ${file} needs a title and description`);
  const canonical = origin + (file === "index.html" ? "/" : `/${file.slice(0, -5)}`);

  metadata.push(
    `<link href="${escapeHTML(canonical)}" rel="canonical">`,
    meta("og:type", "website", "property"),
    meta("og:site_name", siteName, "property"),
    meta("og:url", canonical, "property"),
    meta("og:title", title, "property"),
    meta("og:description", description, "property"),
    meta("og:image", image, "property"),
    meta("og:image:alt", siteName, "property"),
    meta("og:image:type", "image/png", "property"),
    meta("og:image:width", "512", "property"),
    meta("og:image:height", "512", "property"),
    meta("twitter:card", "summary"),
    meta("twitter:title", title),
    meta("twitter:description", description),
    meta("twitter:image", image),
    meta("twitter:image:alt", siteName),
    structuredData(file, tool, title, description, canonical),
  );

  return { html: html.replace(head, () => kept.replace(/<\/head>/i, () => `${metadata.join("\n")}\n</head>`)),
    canonical, title, description };
}

export function renderSitemap(pages) {
  const fields = { canonical: new Set(), title: new Set(), description: new Set() };
  for (const page of pages) {
    for (const [field, seen] of Object.entries(fields)) {
      if (seen.has(page[field])) throw new Error(`Duplicate SEO ${field} for ${page.canonical}`);
      seen.add(page[field]);
    }
  }
  const urls = [...fields.canonical].sort();
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(url => `<url><loc>${escapeHTML(url)}</loc></url>`).join("\n")}\n</urlset>\n`;
}

export function robotsPolicy(privateBuild) {
  return privateBuild ? "User-agent: *\nDisallow: /\n" : `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`;
}
