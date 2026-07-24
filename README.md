# abi-calldata-encoder

A tiny calldata encoder I built while working through how Ethereum ABI encoding actually works. You hand it an ABI file, a function name, and the arguments, and it prints the `0x...` payload you would put on the wire.

No dependencies, no build step, just Node 22 with type stripping.

## What it does

- Reads an ABI file: either a bare array or an artifact with an `abi` key.
- Looks up the function by name and refuses to guess when a name is overloaded.
- Encodes `address`, `bool`, `uint<M>`, `int<M>`, `bytes<M>`, `bytes` and `string`.
- Builds the head/tail layout so dynamic values (`bytes`, `string`) get correct offsets.
- Prints one hex line, ready for `eth_call`, a block explorer, or a test fixture.

## Usage

```sh
node --experimental-strip-types src/cli.ts examples/erc20.json transfer \
  --args 0x1111111111111111111111111111111111111111,100 \
  --selector 0xa9059cbb
```

The output is the selector followed by the two 32 byte words:

```
0xa9059cbb00000000000000000000000011111111111111111111111111111111111111110000000000000000000000000000000000000000000000000000000000000064
```

## Edge cases

- The argument count must match the ABI, otherwise the tool exits 1 with a message.
- Integers are range checked against their declared width; negative `int` values are written in two's complement.
- `bytes` must be even length hex, `string` is UTF-8 encoded before padding.
- Arrays, tuples and overloaded names are not supported; the tool says so instead of guessing.

## Caveat

`node:crypto` only ships `sha3-256`, which is not the `keccak-256` Ethereum uses for selectors. Pass `--selector` with a value you already trust when it matters.

## Tests

```sh
node --experimental-strip-types --test tests/
```
