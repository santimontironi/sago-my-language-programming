#!/usr/bin/env node
import { readFileSync } from "node:fs";

function readVersion(): string {
  const packageFile = new URL("../../package.json", import.meta.url);
  return JSON.parse(readFileSync(packageFile, "utf8")).version;
}

if (process.argv[2] === "--version") {
  console.log(readVersion());
}
