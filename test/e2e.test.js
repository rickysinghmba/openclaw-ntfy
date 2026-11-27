// End-to-end test in a real OpenClaw, using openclaw-plugin-testkit. It runs
// when OPENCLAW_BIN points at an OpenClaw and is skipped otherwise.
import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createSandbox, startStubModel } from "openclaw-plugin-testkit";

const pluginDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const skip = process.env.OPENCLAW_BIN ? false : "set OPENCLAW_BIN to run the end-to-end test";

test("an agent turn calls ntfy_notify and the notification reaches the ntfy server", { skip, timeout: 900_000 }, async (t) => {
  const published = [];
  const ntfy = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    published.push({ auth: req.headers.authorization, body: JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") });
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ id: "e2e-1", event: "message" }));
  });
  ntfy.listen(0, "127.0.0.1");
  await once(ntfy, "listening");

  // OpenClaw does not hand plugin tools to the model directly: the model finds
  // them with tool_search and calls them with dispatch_action. The stub follows
  // that flow: search, call, then answer.
  const stub = await startStubModel({
    reply: (request) => {
      if (request.toolResults.length === 0) {
        return { toolCalls: [{ name: "tool_search", arguments: { query: "send push notification to phone" } }] };
      }
      if (request.toolResults.length === 1) {
        return {
          toolCalls: [
            {
              name: "dispatch_action",
              arguments: { id: "ntfy_notify", args: { message: "The build finished.", title: "Build", priority: "high" } },
            },
          ],
        };
      }
      return "I sent the notification.";
    },
  });
  const sandbox = await createSandbox();
  t.after(async () => {
    await stub.close();
    await sandbox.cleanup();
    ntfy.closeAllConnections();
    ntfy.close();
  });

  const { id } = await sandbox.installPlugin(pluginDir);
  assert.equal(id, "ntfy");
  await sandbox.assertPluginLoaded("ntfy");
  await sandbox.setConfig("plugins.entries.ntfy.config", {
    server: `http://127.0.0.1:${ntfy.address().port}`,
    topic: "e2e-alerts",
    token: "tk_e2e",
  });
  await sandbox.useStubModel(stub);

  const turn = await sandbox.agentTurn("Notify me when the build finishes.");

  const lastRequest = stub.requests.at(-1);
  assert.match(lastRequest.toolResults[0], /ntfy_notify/, "tool_search finds the tool from a plain-English query");
  assert.equal(published.length, 1, "exactly one notification was published");
  assert.deepEqual(published[0].body, { topic: "e2e-alerts", message: "The build finished.", priority: 4, title: "Build" });
  assert.equal(published[0].auth, "Bearer tk_e2e");
  assert.match(lastRequest.toolResults[1], /sent\W{1,6}true/, "the tool result reports success to the model");
  assert.equal(turn.text, "I sent the notification.");
});
