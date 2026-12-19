const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const from = path.join(root, "node_modules", "@ibm", "plex-sans", "fonts", "complete", "woff2");
const to = path.join(root, "build", "fonts");

if (!fs.existsSync(from)) {
  console.error("missing", from);
  process.exit(1);
}

fs.mkdirSync(to, { recursive: true });

const wanted = [
  "IBMPlexSans-Regular",
  "IBMPlexSans-Italic",
  "IBMPlexSans-Medium",
  "IBMPlexSans-SemiBold",
  "IBMPlexSans-Bold",
  "IBMPlexSans-Light",
];

for (const name of wanted) {
  const src = path.join(from, `${name}.woff2`);
  if (!fs.existsSync(src)) continue;
  fs.copyFileSync(src, path.join(to, `${name}.woff2`));
}

console.log("fonts copied");
