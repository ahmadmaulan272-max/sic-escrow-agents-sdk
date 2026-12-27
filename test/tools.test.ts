import { test } from "node:test";
import assert from "node:assert/strict";
import { createSicTools, assertSafeConfig, redactSecrets, configFromEnv } from "../src/index.js";

const client = {
  quote: async (a: string) => ({ amountUsdc: a, feeUsdc: "0.125", netUsdc: "24.875" }),
  listTasks: async (limit: number) => ({ limit, tasks: [] }),
  readTask: async (taskId: string) => ({ taskId, state: "open" }),
  postTask: async () => ({ taskId: "1" }),
  claimTask: async () => ({}), submitResult: async () => ({}),
  acceptTask: async () => ({}), refundTask: async () => ({}),
};
const local = { chainId: 31337, mainnetOptIn: false, writesEnabled: false };

test("read-only by default: only 3 read tools", () => {
  assert.deepEqual(createSicTools(client, local).map(t => t.name),
    ["sic_quote", "sic_list_tasks", "sic_read_task"]);
});
test("writes registered only when explicitly enabled", () => {
  const names = createSicTools(client, { ...local, writesEnabled: true }).map(t => t.name);
  assert.equal(names.length, 8);
  assert.ok(names.includes("sic_post_task"));
});
test("mainnet refused without SIC_MAINNET=true", () => {
  assert.throws(() => assertSafeConfig({ chainId: 8453, mainnetOptIn: false, writesEnabled: false }), /Refusing Base mainnet/);
  assert.doesNotThrow(() => assertSafeConfig({ chainId: 8453, mainnetOptIn: true, writesEnabled: false }));
});
test("config defaults are safe", () => {
  assert.deepEqual(configFromEnv({}), local);
});
test("quote schema validates amount and returns structured JSON", async () => {
  const [quote] = createSicTools(client, local);
  assert.deepEqual(await quote.execute({ amountUsdc: "25" }), { amountUsdc: "25", feeUsdc: "0.125", netUsdc: "24.875" });
  await assert.rejects(() => quote.execute({ amountUsdc: "-5" }));
  await assert.rejects(() => quote.execute({ amountUsdc: "abc" }));
});
test("list limit bounds", async () => {
  const tools = createSicTools(client, local);
  await assert.rejects(() => tools[1].execute({ limit: 0 }));
  await assert.rejects(() => tools[1].execute({ limit: 101 }));
});
test("no key material in errors", async () => {
  const bad = { ...client, readTask: async () => { throw new Error("key 0x" + "a".repeat(64) + " leaked"); } };
  const tools = createSicTools(bad, local);
  await assert.rejects(() => tools[2].execute({ taskId: "1" }), (e: Error) => !e.message.includes("a".repeat(64)));
  assert.equal(redactSecrets("0x" + "b".repeat(64)), "0x[redacted]");
});
