// Prints a ProjectionResult as a table, for experimentation only.
// Not part of the library: it imports only the public API.
//
// Usage: bun cli/show.ts <input.json> [--real] [--flows]
//   --real   add the End (real) column
//   --flows  add one column per flow, keyed by id

import {
  projectPortfolio,
  type ProjectionInput,
  type ProjectionResult,
  type ProjectionYear,
} from "../src/index.ts";

const USAGE = "usage: bun cli/show.ts <input.json> [--real] [--flows]";

interface Column {
  header: string;
  value: (y: ProjectionYear) => number;
  money: boolean; // format as dollars; otherwise print as a whole number
}

const money = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const columnsFor = (result: ProjectionResult, flags: string[]): Column[] => {
  const m = (header: string, value: Column["value"]): Column => ({
    header,
    value,
    money: true,
  });
  const columns: Column[] = [
    { header: "Year", value: (y) => y.year, money: false },
    { header: "Calendar", value: (y) => y.calendarYear, money: false },
    m("Start", (y) => y.startBalance),
    m("Contributions", (y) => y.contributions),
    m("Spending", (y) => y.spending),
    m("Income", (y) => y.income),
    m("Withdrawal", (y) => y.withdrawal),
    m("Shortfall", (y) => y.shortfall),
    m("Surplus", (y) => y.surplus),
    m("Growth", (y) => y.growth),
    m("End", (y) => y.endBalance),
  ];
  if (flags.includes("--real")) {
    columns.push(m("End (real)", (y) => y.endBalanceReal));
  }
  if (flags.includes("--flows")) {
    for (const id of Object.keys(result.years[0]?.flows ?? {})) {
      columns.push(m(id, (y) => y.flows[id] ?? 0));
    }
  }
  return columns;
};

const formatTable = (result: ProjectionResult, columns: Column[]): string => {
  const rows = result.years.map((y) =>
    columns.map((c) =>
      c.money ? money.format(c.value(y)) : String(c.value(y)),
    ),
  );
  const widths = columns.map((c, i) =>
    Math.max(c.header.length, ...rows.map((r) => r[i]!.length)),
  );
  const line = (cells: string[]) =>
    cells.map((cell, i) => cell.padStart(widths[i]!)).join("  ");

  return [
    line(columns.map((c) => c.header)),
    widths.map((w) => "─".repeat(w)).join("  "),
    ...rows.map(line),
  ].join("\n");
};

const formatSummary = (result: ProjectionResult): string => {
  const s = result.summary;
  return [
    `End balance          ${money.format(s.endBalance)}`,
    `End balance (real)   ${money.format(s.endBalanceReal)}`,
    `Total withdrawn      ${money.format(s.totalWithdrawn)}`,
    `Total income         ${money.format(s.totalIncome)}`,
    `Total contributions  ${money.format(s.totalContributions)}`,
    `Total shortfall      ${money.format(s.totalShortfall)}`,
    `First shortfall year ${s.firstShortfallYear ?? "none"}`,
  ].join("\n");
};

const main = async (): Promise<void> => {
  const args = Bun.argv.slice(2);
  const path = args.find((a) => !a.startsWith("--"));
  const flags = args.filter((a) => a.startsWith("--"));
  if (!path) {
    console.error(USAGE);
    process.exit(1);
  }

  let result: ProjectionResult;
  try {
    const input = (await Bun.file(path).json()) as ProjectionInput;
    result = projectPortfolio(input);
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  }

  console.log(formatTable(result, columnsFor(result, flags)));
  console.log();
  console.log(formatSummary(result));
};

await main();
