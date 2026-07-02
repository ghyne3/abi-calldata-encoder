import { createHash } from "node:crypto";

export interface AbiParam {
  name?: string;
  type: string;
}

export interface AbiFunction {
  type: "function";
  name: string;
  inputs: AbiParam[];
  stateMutability?: string;
}

export interface EncodedValue {
  dynamic: boolean;
  data: string;
}

const WORD_HEX = 64;

function word(value: number | bigint): string {
  return BigInt(value).toString(16).padStart(WORD_HEX, "0");
}

function padRight(hex: string): string {
  const remainder = hex.length % WORD_HEX;
  return remainder === 0 ? hex : hex + "0".repeat(WORD_HEX - remainder);
}

function strip0x(value: string): string {
  return value.startsWith("0x") || value.startsWith("0X") ? value.slice(2) : value;
}

export function parseAbi(text: string): AbiFunction[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`abi file is not valid json: ${(error as Error).message}`);
  }
  const entries = Array.isArray(parsed) ? parsed : (parsed as { abi?: unknown }).abi;
  if (!Array.isArray(entries)) {
    throw new Error("abi file must be an array or an object with an abi array");
  }
  const functions: AbiFunction[] = [];
  for (const entry of entries) {
    if (entry === null || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    if (item.type !== "function" || typeof item.name !== "string") continue;
    const rawInputs = Array.isArray(item.inputs) ? item.inputs : [];
    const inputs = rawInputs.map((input) => {
      const param = input as Record<string, unknown>;
      return {
        name: typeof param.name === "string" ? param.name : "",
        type: typeof param.type === "string" ? param.type : "",
      };
    });
    functions.push({
      type: "function",
      name: item.name,
      inputs,
      stateMutability: typeof item.stateMutability === "string" ? item.stateMutability : undefined,
    });
  }
  return functions;
}

export function findFunction(abi: AbiFunction[], name: string): AbiFunction {
  const matches = abi.filter((fn) => fn.name === name);
  if (matches.length === 0) throw new Error(`no function named ${name} in the abi`);
  if (matches.length > 1) throw new Error(`${name} is overloaded, this tool will not pick one`);
  return matches[0];
}

export function signature(fn: AbiFunction): string {
  return `${fn.name}(${fn.inputs.map((input) => input.type).join(",")})`;
}

export function selector(fn: AbiFunction): string {
  return createHash("sha3-256").update(signature(fn)).digest("hex").slice(0, 8);
}

function integerShape(type: string): { signed: boolean; bits: number } {
  const match = /^(u?)int(\d*)$/.exec(type);
  if (match === null) throw new Error(`${type} is not an integer type`);
  const bits = match[2] === "" ? 256 : Number(match[2]);
  if (bits < 8 || bits > 256 || bits % 8 !== 0) throw new Error(`${type} has an invalid width`);
  return { signed: match[1] === "", bits };
}

function parseIntegerInput(value: string): bigint {
  const trimmed = value.trim();
  if (/^-?0[xX][0-9a-fA-F]+$/.test(trimmed)) {
    return trimmed.startsWith("-") ? -BigInt(trimmed.slice(1)) : BigInt(trimmed);
  }
  if (/^-?\d+$/.test(trimmed)) return BigInt(trimmed);
  throw new Error(`${value} is not an integer`);
}

function encodeInteger(type: string, value: string): string {
  const { signed, bits } = integerShape(type);
  const limit = 1n << BigInt(bits);
  let parsed = parseIntegerInput(value);
  if (signed) {
    const half = limit / 2n;
    if (parsed < -half || parsed >= half) throw new Error(`${value} does not fit in ${type}`);
    if (parsed < 0n) parsed += limit;
  } else if (parsed < 0n || parsed >= limit) {
    throw new Error(`${value} does not fit in ${type}`);
  }
  return parsed.toString(16).padStart(WORD_HEX, "0");
}

function encodeAddress(value: string): string {
  const hex = strip0x(value.trim());
  if (!/^[0-9a-fA-F]{40}$/.test(hex)) throw new Error(`${value} is not a 20 byte hex address`);
  return hex.toLowerCase().padStart(WORD_HEX, "0");
}

function encodeBool(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (normalized === "true" || normalized === "1") return word(1);
  if (normalized === "false" || normalized === "0") return word(0);
  throw new Error(`${value} is not a boolean`);
}

function encodeFixedBytes(type: string, value: string): string {
  const size = Number(type.slice(5));
  if (!Number.isInteger(size) || size < 1 || size > 32) throw new Error(`${type} has an invalid size`);
  const hex = strip0x(value.trim());
  if (!new RegExp(`^[0-9a-fA-F]{${size * 2}}$`).test(hex)) {
    throw new Error(`${value} is not ${size} bytes of hex`);
  }
  return padRight(hex.toLowerCase());
}

export function encodeValue(type: string, value: string): EncodedValue {
  if (type === "string") {
    const bytes = Buffer.from(value, "utf8");
    return { dynamic: true, data: word(bytes.length) + padRight(bytes.toString("hex")) };
  }
  if (type === "bytes") {
    const hex = strip0x(value.trim());
    if (!/^([0-9a-fA-F]{2})*$/.test(hex)) throw new Error(`${value} is not even length hex`);
    return { dynamic: true, data: word(hex.length / 2) + padRight(hex.toLowerCase()) };
  }
  if (type === "address") return { dynamic: false, data: encodeAddress(value) };
  if (type === "bool") return { dynamic: false, data: encodeBool(value) };
  if (type.startsWith("bytes")) return { dynamic: false, data: encodeFixedBytes(type, value) };
  if (/^u?int\d*$/.test(type)) return { dynamic: false, data: encodeInteger(type, value) };
  throw new Error(`${type} is not supported yet`);
}

export function encodeArgs(inputs: AbiParam[], values: string[]): string {
  if (inputs.length !== values.length) {
    throw new Error(`expected ${inputs.length} arguments, got ${values.length}`);
  }
  const encoded = inputs.map((input, index) => encodeValue(input.type, values[index]));
  let head = "";
  let tail = "";
  let tailOffset = inputs.length * (WORD_HEX / 2);
  for (const item of encoded) {
    if (item.dynamic) {
      head += word(tailOffset);
      tail += item.data;
      tailOffset += item.data.length / 2;
    } else {
      head += item.data;
    }
  }
  return head + tail;
}

export function encodeCalldata(fn: AbiFunction, values: string[], selectorOverride?: string): string {
  const prefix = strip0x((selectorOverride ?? selector(fn)).trim()).toLowerCase();
  if (!/^[0-9a-f]{8}$/.test(prefix)) throw new Error("selector must be four bytes of hex");
  return `0x${prefix}${encodeArgs(fn.inputs, values)}`;
}
