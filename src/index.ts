import { z } from "zod";

export const BASE_MAINNET_CHAIN_ID = 8453;

export interface SicConfig {
  chainId: number;
  mainnetOptIn: boolean;
  writesEnabled: boolean;
}

export function configFromEnv(env: Record<string, string | undefined> = process.env): SicConfig {
  return {
    chainId: Number(env.SIC_CHAIN_ID ?? 31337),
    mainnetOptIn: env.SIC_MAINNET === "true",
    writesEnabled: env.SIC_WRITES === "true",
  };
}

export function assertSafeConfig(cfg: SicConfig): void {
  if (cfg.chainId === BASE_MAINNET_CHAIN_ID && !cfg.mainnetOptIn) {
    throw new Error("Refusing Base mainnet (8453) unless SIC_MAINNET=true");
  }
}

/** Redact anything that looks like a private key from logs/errors. */
export function redactSecrets(text: string): string {
  return text.replace(/0x[0-9a-fA-F]{64}/g, "0x[redacted]");
}

export interface SicClient {
  quote(amountUsdc: string): Promise<unknown>;
  listTasks(limit: number): Promise<unknown>;
  readTask(taskId: string): Promise<unknown>;
  postTask?(input: unknown): Promise<unknown>;
  claimTask?(taskId: string): Promise<unknown>;
  submitResult?(taskId: string, result: string): Promise<unknown>;
  acceptTask?(taskId: string): Promise<unknown>;
  refundTask?(taskId: string): Promise<unknown>;
}

export const quoteInput = z.object({ amountUsdc: z.string().regex(/^\d+(\.\d{1,6})?$/, "USDC amount") });
export const listInput = z.object({ limit: z.number().int().min(1).max(100).default(20) });
export const taskIdInput = z.object({ taskId: z.string().min(1) });

export interface ToolDef {
  name: string;
  description: string;
  schema: z.ZodTypeAny;
  execute: (input: unknown) => Promise<unknown>;
}

function wrap(name: string, description: string, schema: z.ZodTypeAny, fn: (i: never) => Promise<unknown>): ToolDef {
  return {
    name, description, schema,
    execute: async (input: unknown) => {
      const parsed = schema.parse(input);
      try { return await fn(parsed as never); }
      catch (e) { throw new Error(redactSecrets(e instanceof Error ? e.message : String(e))); }
    },
  };
}

/**
 * Read tools are always registered. Write tools are registered only when
 * writes are explicitly enabled AND the client implements them.
 * Dry-run/read-only is the default.
 */
export function createSicTools(client: SicClient, cfg: SicConfig = configFromEnv()): ToolDef[] {
  assertSafeConfig(cfg);
  const tools: ToolDef[] = [
    wrap("sic_quote", "Quote fee/net for a USDC amount", quoteInput, (i: z.infer<typeof quoteInput>) => client.quote(i.amountUsdc)),
    wrap("sic_list_tasks", "List SIC tasks", listInput, (i: z.infer<typeof listInput>) => client.listTasks(i.limit)),
    wrap("sic_read_task", "Read one SIC task", taskIdInput, (i: z.infer<typeof taskIdInput>) => client.readTask(i.taskId)),
  ];
  if (cfg.writesEnabled) {
    if (client.postTask) tools.push(wrap("sic_post_task", "Post a task", z.object({ title: z.string().min(1), amountUsdc: quoteInput.shape.amountUsdc }), (i: never) => client.postTask!(i)));
    if (client.claimTask) tools.push(wrap("sic_claim_task", "Claim a task", taskIdInput, (i: z.infer<typeof taskIdInput>) => client.claimTask!(i.taskId)));
    if (client.submitResult) tools.push(wrap("sic_submit_result", "Submit result", z.object({ taskId: z.string().min(1), result: z.string().min(1) }), (i: { taskId: string; result: string }) => client.submitResult!(i.taskId, i.result)));
    if (client.acceptTask) tools.push(wrap("sic_accept_task", "Accept task", taskIdInput, (i: z.infer<typeof taskIdInput>) => client.acceptTask!(i.taskId)));
    if (client.refundTask) tools.push(wrap("sic_refund_task", "Refund task", taskIdInput, (i: z.infer<typeof taskIdInput>) => client.refundTask!(i.taskId)));
  }
  return tools;
}
