import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { encodeCalldata, findFunction, parseAbi } from "./abi.ts";

export interface CliOptions {
  abiPath: string;
  fnName: string;
  args: string[];
  selector?: string;
}

const USAGE = [
  "usage: abienc <abi.json> <function> [--args a,b,c] [--selector 0x12345678]",
  "",
  "  --args      comma separated arguments, in abi order",
  "  --selector  override the four byte selector",
].join("\n");

export function parseArgv(argv: string[]): CliOptions {
  if (argv.length < 2) throw new Error(USAGE);
  const [abiPath, fnName] = argv;
  const options: CliOptions = { abiPath, fnName, args: [] };
  for (let index = 2; index < argv.length; index += 1) {
    const flag = argv[index];
    if (flag === "--args") {
      const raw = argv[index + 1];
      if (raw === undefined) throw new Error("--args needs a value");
      options.args = raw === "" ? [] : raw.split(",");
      index += 1;
    } else if (flag === "--selector") {
      const raw = argv[index + 1];
      if (raw === undefined) throw new Error("--selector needs a value");
      options.selector = raw;
      index += 1;
    } else {
      throw new Error(`unknown flag ${flag}\n\n${USAGE}`);
    }
  }
  return options;
}

export function encodeFromFile(options: CliOptions): string {
  const abi = parseAbi(readFileSync(options.abiPath, "utf8"));
  const fn = findFunction(abi, options.fnName);
  return encodeCalldata(fn, options.args, options.selector);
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
