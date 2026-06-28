# abi-calldata-encoder

Work in progress: a small encoder that turns a JSON ABI plus an argument list into Ethereum calldata.

It runs on plain Node 22 with type stripping, no dependencies.

```sh
node --experimental-strip-types src/cli.ts examples/erc20.json transfer --args 0x1111111111111111111111111111111111111111,100
```
