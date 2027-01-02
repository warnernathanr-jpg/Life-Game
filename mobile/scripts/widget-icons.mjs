// Makes the widgets' icons (ios/App/Widgets/Assets.xcassets) from the Lucide icons the website uses for tasks and goals
// (src/lib/task-icons.ts). Run after adding an icon there, from the repo root: node mobile/scripts/widget-icons.mjs
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const out = join(root, "mobile/ios/App/Widgets/Assets.xcassets");
const list = readFileSync(join(root, "src/lib/task-icons.ts"), "utf8").match(/ICON_GROUPS = \[([\s\S]*?)\] as const/)[1];
const names = [...list.matchAll(/icons: \[(.*?)\]/g)].flatMap((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]));
const json = (file, data) => writeFileSync(file, JSON.stringify({ ...data, info: { author: "xcode", version: 1 } }, null, 2) + "\n");

function iconSource(name) {
  const source = readFileSync(join(root, `node_modules/lucide-react/dist/esm/icons/${name}.js`), "utf8");
  const alias = source.match(/export \{ default \} from '\.\/(.+)\.js'/); // renamed icons point to their new name
  return alias ? iconSource(alias[1]) : source;
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
json(join(out, "Contents.json"), {});
for (const name of new Set([...names, "coins"])) {
  // lucide-react keeps each icon as a list of [tag, attributes].
  const nodes = new Function(`return ${iconSource(name).match(/const __iconNode = (\[[\s\S]*?\]);\n/)[1]}`)();
  const shapes = nodes.map(([tag, { key: _, ...attrs }]) => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(" ")}/>`).join("");
  const dir = join(out, `${name}.imageset`);
  mkdirSync(dir);
  writeFileSync(
    join(dir, "icon.svg"),
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${shapes}</svg>\n`,
  );
  json(join(dir, "Contents.json"), {
    images: [{ filename: "icon.svg", idiom: "universal" }],
    properties: { "preserves-vector-representation": true, "template-rendering-intent": "template" },
  });
}
console.log(`${names.length + 1} icons`);
