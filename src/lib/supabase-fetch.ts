import { Agent, fetch as undiciFetch } from "undici";

/**
 * Supabase calls share one long-lived connection per server instance.
 * - HTTP/2: a screen's 20-odd parallel queries ride one connection, so a burst pays for one TLS handshake, not twenty.
 * - Long keep-alive: Node's default drops idle connections after 4 s, so every tap after a short pause
 *   used to reconnect. Now the connection stays open between taps.
 */
const g = globalThis as { __wosSupabaseAgent?: Agent };
const agent = (g.__wosSupabaseAgent ??= new Agent({
  allowH2: true,
  keepAliveTimeout: 60_000,
  keepAliveMaxTimeout: 10 * 60_000,
  connect: { timeout: 10_000 },
}));

export const supabaseFetch = ((input: Parameters<typeof fetch>[0], init?: RequestInit) =>
  undiciFetch(input as Parameters<typeof undiciFetch>[0], { ...(init as Parameters<typeof undiciFetch>[1]), dispatcher: agent })) as unknown as typeof fetch;
