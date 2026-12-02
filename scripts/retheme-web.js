const fs = require("fs");
const path = require("path");

function walk(d, acc = []) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (/\.(tsx|ts|css)$/.test(e.name)) acc.push(p);
  }
  return acc;
}

const files = walk(path.join("apps", "web", "src"));
const reps = [
  [/border-white\/10/g, "border-[var(--color-border)]"],
  [/border-white\/15/g, "border-[var(--color-border)]"],
  [/bg-navy-900\/50/g, "bg-[var(--color-input)]"],
  [/bg-navy-900\/60/g, "bg-[var(--color-input)]"],
  [/hover:bg-white\/5/g, "hover:bg-[var(--color-surface-soft)]"],
  [/hover:bg-white\/\[0\.02\]/g, "hover:bg-[var(--color-surface-soft)]"],
  [/hover:bg-white\/10/g, "hover:bg-[var(--color-accent-soft)]"],
  [/bg-white\/5/g, "bg-[var(--color-surface-soft)]"],
  [/bg-white\/10/g, "bg-[var(--color-accent-soft)]"],
  [/divide-white\/5/g, "divide-[var(--color-border)]"],
  [/text-slate-200/g, "text-[var(--color-text)]"],
  [/text-slate-300/g, "text-[var(--color-muted)]"],
  [/text-slate-400/g, "text-[var(--color-muted)]"],
  [/text-slate-500/g, "text-[var(--color-muted)]"],
  [/shadow-lg shadow-black\/10/g, "shadow-panel"],
  [/backdrop-blur-sm/g, ""],
  [/font-semibold text-white/g, "font-semibold text-[var(--color-text)]"],
  [/font-medium text-white/g, "font-medium text-[var(--color-text)]"],
  [/tracking-tight text-white/g, "tracking-tight text-[var(--color-text)]"],
  [/text-white outline-none/g, "text-[var(--color-text)] outline-none"],
  [/text-sm text-white /g, "text-sm text-[var(--color-text)] "],
  [/file:text-white/g, "file:text-[var(--color-text)]"],
  [/file:bg-\[var\(--color-accent-soft\)\]/g, "file:bg-[var(--color-accent-soft)]"],
  [/file:bg-white\/10/g, "file:bg-[var(--color-accent-soft)]"],
  [/hover:text-slate-300/g, "hover:text-[var(--color-text)]"],
  [/hover:text-slate-200/g, "hover:text-[var(--color-text)]"],
  [
    /border-red-400\/30 bg-red-950\/40 px-4 py-3 text-sm text-red-200/g,
    "border-[color-mix(in_srgb,var(--color-danger)_35%,transparent)] bg-[var(--color-danger-soft)] px-4 py-3 text-sm text-[var(--color-danger)]",
  ],
  [
    /border-red-400\/30 bg-red-950\/30 px-5 py-4 text-red-200/g,
    "border-[color-mix(in_srgb,var(--color-danger)_35%,transparent)] bg-[var(--color-danger-soft)] px-5 py-4 text-[var(--color-danger)]",
  ],
  [/text-red-300/g, "text-[var(--color-danger)]"],
  [
    /animate-pulse rounded-lg bg-\[var\(--color-accent-soft\)\]/g,
    "animate-pulse rounded-lg bg-[var(--color-accent-soft)]",
  ],
  [
    /animate-pulse rounded-lg bg-white\/10/g,
    "animate-pulse rounded-lg bg-[var(--color-accent-soft)]",
  ],
  [/text-amber-400\/90/g, "text-[var(--color-danger)]"],
];

let changed = 0;
for (const f of files) {
  let s = fs.readFileSync(f, "utf8");
  const orig = s;
  for (const [a, b] of reps) s = s.replace(a, b);
  // Primary buttons should keep white text on accent background
  s = s.replace(
    /bg-\[var\(--color-accent\)\]([^"'`]*?)text-\[var\(--color-text\)\]/g,
    "bg-[var(--color-accent)]$1text-white",
  );
  if (s !== orig) {
    fs.writeFileSync(f, s);
    changed += 1;
    console.log("updated", f);
  }
}
console.log("files changed", changed);
