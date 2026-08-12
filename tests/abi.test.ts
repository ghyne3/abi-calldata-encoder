import assert from "node:assert/strict";
import { test } from "node:test";

import {
  encodeCalldata,
  encodeValue,
  findFunction,
  parseAbi,
  selector,
  signature,
} from "../src/abi.ts";

const TO = "0x1111111111111111111111111111111111111111";

const ERC20 = JSON.stringify([
  {
    type: "function",
    name: "transfer",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
  },
  {
    type: "function",
    name: "setName",
    stateMutability: "nonpayable",
    inputs: [{ name: "value", type: "string" }],
  },
  {
    type: "function",
    name: "flag",
    stateMutability: "nonpayable",
    inputs: [{ name: "on", type: "bool" }],
  },
]);

const abi = parseAbi(ERC20);

test("parses the abi and keeps the signature", () => {
  assert.equal(abi.length, 3);
  assert.equal(signature(abi[0]), "transfer(address,uint256)");
});

test("builds a four byte selector", () => {
  assert.match(selector(abi[0]), /^[0-9a-f]{8}$/);
});

test("encodes static arguments back to back", () => {
  const fn = findFunction(abi, "transfer");
  const data = encodeCalldata(fn, [TO, "100"], "0xa9059cbb");
  const expected = "0xa9059cbb" + "0".repeat(24) + "1".repeat(40) + "0".repeat(62) + "64";
  assert.equal(data, expected);
});

test("moves strings into the tail", () => {
  const fn = findFunction(abi, "setName");
  const data = encodeCalldata(fn, ["hi"], "0x11111111");
  const offset = "0".repeat(62) + "20";
  const length = "0".repeat(63) + "2";
  const body = "6869" + "0".repeat(60);
  assert.equal(data, "0x11111111" + offset + length + body);
});

test("encodes booleans as a single word", () => {
  assert.equal(encodeValue("bool", "true").data, "0".repeat(63) + "1");
  assert.equal(encodeValue("bool", "false").data, "0".repeat(64));
});

test("writes negative ints in two's complement", () => {
  assert.equal(encodeValue("int256", "-1").data, "f".repeat(64));
});

test("rejects a wrong argument count", () => {
  const fn = findFunction(abi, "transfer");
  assert.throws(() => encodeCalldata(fn, [TO]), /expected 2 arguments/);
});

test("rejects values that do not fit", () => {
  assert.throws(() => encodeValue("uint8", "256"), /does not fit/);
  assert.throws(() => encodeValue("address", "0x1234"), /20 byte/);
  assert.throws(() => encodeValue("bytes4", "0x12"), /4 bytes/);
  assert.throws(() => encodeCalldata(findFunction(abi, "transfer"), [TO, "1"], "0x12"), /four bytes/);
});

test("rejects unknown functions", () => {
  assert.throws(() => findFunction(abi, "mint"), /no function named mint/);
});
