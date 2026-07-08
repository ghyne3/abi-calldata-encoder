import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { encodeCalldata, findFunction, parseAbi } from "./abi.ts";

export interface CliOptions {
  abiPath: string;
  fnName: string;
  args: string[];
}

const USAGE = [
  "usage: abienc <abi.json> <function> [--args a,b,c]",
  "",
  "  --args  comma separated arguments, in abi order",
].join("\n");

export function parseArgv(argv: string[]): CliOptions {
  if (argv.length < 2) throw new Error(USAGE);
  const [abiPath, fnName] = argv;
  const options: CliOptions = { abiPath, fnName, args: [] };
  for (let index = 2; index < argv.length; index += 1) {
    const flag = argv[index];
    if (flag !== "--args") throw new Error(`unknown flag ${flag}\n\n${USAGE}`);
    const raw = argv[index + 1];
    if (raw === undefined) throw new Error("--args needs a value");
    options.args = raw === "" ? [] : raw.split(",");
    index += 1;
  }
  return options;
}

export function encodeFromFile(options: CliOptions): string {
  const abi = parseAbi(readFileSync(options.abiPath, "utf8"));
  const fn = findFunction(abi, options.fnName);
  return encodeCalldata(fn, options.args);
}

export function run(argv: string[]): string {
  return encodeFromFile(parseArgv(argv));
}

function main(): void {
  try {
    console.log(run(process.argv.slice(2)));
  } catch (error) {
    console.error(`abienc: ${(error as Error).message}`);
    process.exitCode = 1;
  }
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  main();
}
