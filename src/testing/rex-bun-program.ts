/**
 * The program that `rex-bun.test.ts` runs on Bun: it opens a control connection and a data
 * connection to the server in `REX_SERVER`, then prints what each one carried as JSON.
 *
 * @since 0.1.0
 */
import { Console, Effect, Stream } from "effect";
import { BlockId, SessionId } from "../rex-domain.ts";
import { RexSdk, rexSdkLayer } from "../rex-sdk.ts";

const [sessionId = "", blockId = ""] = process.argv.slice(2);
const target = { sessionId: SessionId.make(sessionId), blockId: BlockId.make(blockId) };

const program = Effect.gen(function* () {
  const rex = yield* RexSdk;
  const { sessions } = yield* rex.sessions.list();
  const items = yield* Stream.runCollect(rex.terminals.stream(target));
  const decoder = new TextDecoder();
  yield* Console.log(
    JSON.stringify({
      bun: process.versions["bun"],
      sessionIds: sessions.map((session) => session.sessionId),
      output: items
        .map((item) => (item._tag === "Output" ? decoder.decode(item.bytes) : ""))
        .join(""),
    }),
  );
});

await Effect.runPromise(program.pipe(Effect.provide(rexSdkLayer)));
