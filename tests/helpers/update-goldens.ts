// Rewrites tests/fixtures/<name>.golden.json from the current engine.
// Run only on purpose: `bun run golden:update [name…]` (all fixtures when no
// names are given). Review the diff as values: in a neutral slice there should
// be none; in a shape change every number should only have moved.
import { projectPortfolio } from "@/index";
import { fixtureNames, goldenPath, loadInput } from "./golden";

const names = Bun.argv.slice(2);
for (const name of names.length ? names : fixtureNames()) {
    const result = projectPortfolio(await loadInput(name));
    await Bun.write(goldenPath(name), JSON.stringify(result, null, 2) + "\n");
    console.log(`wrote ${name}.golden.json (${result.years.length} years)`);
}
