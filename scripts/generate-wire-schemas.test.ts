/**
 * Runs the generator as a command, on a copy of the snapshots that a test may change.
 */
import { execFile } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect, test } from "vite-plus/test";

const run = promisify(execFile);
const root = join(import.meta.dirname, "..");

/** Runs `--check` on snapshots in which the label of `session.create` also has `keywords`. */
async function checkWithLabel(keywords: string) {
  const directory = mkdtempSync(join(tmpdir(), "rex-sdk-generate-"));
  try {
    for (const path of ["scripts", "schema", "src/generated", "package.json"]) {
      cpSync(join(root, path), join(directory, path), { recursive: true });
    }
    symlinkSync(join(root, "node_modules"), join(directory, "node_modules"));
    const api = join(directory, "schema/rex-api.json");
    const snapshot = readFileSync(api, "utf8");
    const label = '"label": {';
    const at = snapshot.indexOf(label, snapshot.indexOf('"name": "session.create"'));
    const end = at + label.length;
    writeFileSync(api, `${snapshot.slice(0, end)} ${keywords},${snapshot.slice(end)}`);
    const script = join(directory, "scripts/generate-wire-schemas.ts");
    return (await run(process.execPath, [script, "--check"], { timeout: 10_000 })).stdout;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

test("fails on a schema keyword it does not know, and names it", () =>
  expect(checkWithLabel('"pattern": "^[a-z]+$"')).rejects.toMatchObject({
    code: 1,
    stdout: expect.stringMatching(/keyword "pattern"/),
  }));

test("takes `default` and `format`, which change no codec", async () =>
  expect(await checkWithLabel('"default": "work", "format": "hostname"')).toMatch(/up to date/));
