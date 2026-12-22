/**
 * Runs the SDK on Bun, from source and as a compiled executable, against the test server.
 *
 * These tests fail when the SDK imports `ws` by that name; `rex-control.ts` says why.
 */
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { Effect } from "effect";
import { describe, expect, test } from "vite-plus/test";
import { runRexSdkTest } from "./testing/rex-test-runtime.ts";

const run = promisify(execFile);
const bun = join(import.meta.dirname, "../node_modules/.bin/bun");
const program = join(import.meta.dirname, "testing/rex-bun-program.ts");
const sessionId = "session:01a1aaaa-0000-0000-0000-000000000001";
const blockId = "block:01a1bbbb-0000-0000-0000-000000000001";

const expectRexTraffic = (command: string, args: ReadonlyArray<string>) =>
  runRexSdkTest((server) =>
    Effect.gen(function* () {
      server.handle("session.list", () =>
        Effect.succeed({ sessions: [{ session_id: sessionId, label: "bun" }] }),
      );
      server.handle("session.attach", () =>
        Effect.succeed({
          client_id: "client:test-1",
          view: { revision: 1, session_id: sessionId, windows: [] },
        }),
      );
      server.serveData({
        sessionId,
        blockId,
        nonce: 1n,
        chunks: [new TextEncoder().encode("hello from the terminal")],
        closeWith: { code: 1000, reason: "" },
      });
      const { stdout } = yield* Effect.promise(() =>
        run(command, [...args, sessionId, blockId], {
          env: { ...process.env, REX_SERVER: server.socketPath },
          timeout: 10_000,
        }),
      );
      expect(JSON.parse(stdout)).toEqual({
        bun: expect.any(String),
        sessionIds: [sessionId],
        output: "hello from the terminal",
      });
    }),
  );

describe("on Bun", () => {
  test("requests and terminal streams work from source", () => expectRexTraffic(bun, [program]));

  test("requests and terminal streams work in a compiled executable", async () => {
    const directory = mkdtempSync(join(tmpdir(), "rex-sdk-bun-"));
    try {
      const executable = join(directory, "rex-bun-program");
      await run(bun, ["build", "--compile", program, "--outfile", executable]);
      await expectRexTraffic(executable, []);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
