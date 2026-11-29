import { classify } from "./classify";

/**
 * The traffic report as markdown, from raw landing rows.
 *
 * It opens with coverage — how much of the traffic could be explained at all,
 * and how — because the question this exists to answer is "where is everyone
 * Vercel can't place coming from", and the honest answer includes a share
 * nobody can place.
 */

const SIGNALS = [
  ["referrer", "Referrer"],
  ["tag", "Tagged link"],
  ["in-app", "In-app browser"],
  ["click-id", "Meta click id"],
  ["none", "Unknown"],
];

function pct(part, whole) {
  return whole ? `${Math.round((part / whole) * 100)}%` : "0%";
}

function countBy(items, keyOf) {
  const counts = new Map();
  for (const item of items) {
    const key = keyOf(item);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
}

function table(headers, rows) {
  const line = (cells) => `| ${cells.join(" | ")} |`;
  return [line(headers), line(headers.map(() => "---")), ...rows.map(line)].join("\n");
}

export function renderReport(rows, { days, siteHost } = {}) {
  const heading = `## Traffic — last ${days} days`;
  if (!rows.length) return `${heading}\n\nNo landings recorded.\n`;

  const landings = rows.map((row) => ({ ...row, ...classify(row, { siteHost }) }));
  const total = landings.length;
  const out = [heading, "", `**${total}** landings.`, ""];

  out.push("### How much we can explain", "");
  const bySignal = new Map(countBy(landings, (l) => l.signal));
  out.push(
    table(
      ["How we know", "Landings", "Share"],
      SIGNALS.map(([key, label]) => [label, bySignal.get(key) || 0, pct(bySignal.get(key) || 0, total)])
    ),
    ""
  );

  out.push("### Sources", "");
  const sources = countBy(landings, (l) => `${l.source}\u0000${l.medium}\u0000${l.signal}`).slice(0, 25);
  out.push(
    table(
      ["Source", "Medium", "How we know", "Landings", "Share"],
      sources.map(([key, n]) => [...key.split("\u0000"), n, pct(n, total)])
    ),
    ""
  );

  const unknown = landings.filter((l) => l.signal === "none");
  if (unknown.length) {
    const home = unknown.filter((l) => l.path === "/").length;
    const deep = unknown.filter((l) => l.path !== "/");
    out.push(
      "### Unknown sources: where they land",
      "",
      `Homepage (typed, bookmarked, resume): **${home}** · Deep links (almost always shared): **${deep.length}**`,
      ""
    );
    if (deep.length) {
      out.push(
        table(
          ["Page", "Landings"],
          countBy(deep, (l) => l.path).slice(0, 10).map(([path, n]) => [path, n])
        ),
        ""
      );
    }
  }

  out.push("### Top pages by source", "");
  for (const [source] of countBy(landings, (l) => l.source).slice(0, 5)) {
    const pages = countBy(landings.filter((l) => l.source === source), (l) => l.path).slice(0, 5);
    out.push(`**${source}**: ${pages.map(([path, n]) => `${path} (${n})`).join(", ")}`, "");
  }

  const campaigns = landings.filter((l) => l.source === "newsletter");
  if (campaigns.length) {
    out.push("### Newsletter", "");
    out.push(
      table(
        ["Campaign", "Landings"],
        countBy(campaigns, (l) => l.utm_campaign || "(untagged)").map(([c, n]) => [c, n])
      ),
      ""
    );
  }

  return out.join("\n");
}
