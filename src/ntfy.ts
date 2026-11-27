import { isIP } from "node:net";

/** Plugin settings, from `plugins.entries.ntfy.config`. All are optional except a topic. */
export type NtfyConfig = {
  server?: string;
  topic?: string;
  allowedTopics?: string[];
  token?: string;
  defaultPriority?: string;
  defaultTags?: string[];
  allowInsecureHttp?: boolean;
  timeoutSeconds?: number;
};

export type NtfyNotifyInput = {
  message: string;
  title?: string;
  priority?: string;
  tags?: string[];
  click?: string;
  topic?: string;
};

export type NtfyNotifyResult = {
  sent: true;
  topic: string;
  server: string;
  /** Message id assigned by the ntfy server, when it returns one. */
  id?: string;
  priority: string;
  /** True when the message was cut to fit ntfy's size limit. */
  truncated: boolean;
};

export const DEFAULT_SERVER = "https://ntfy.sh";
/** ntfy turns messages over 4096 bytes into attachments; stay under that. */
export const MAX_MESSAGE_BYTES = 4000;
export const MAX_TITLE_CHARS = 250;

const PRIORITIES: Record<string, number> = { min: 1, low: 2, default: 3, high: 4, urgent: 5, max: 5 };
const TOPIC_PATTERN = /^[-_A-Za-z0-9]{1,64}$/;

/** An error whose message is safe and useful to show to the agent and the user. */
export class NtfyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NtfyError";
  }
}

export function isLoopbackHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host === "::1") {
    return true;
  }
  return isIP(host) === 4 && host.startsWith("127.");
}

/** Validates the server address. Plain http is only accepted for this machine unless allowed. */
export function resolveServer(config: NtfyConfig): URL {
  const raw = (config.server ?? "").trim() || DEFAULT_SERVER;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new NtfyError(`ntfy server "${raw}" is not a valid URL. Use something like https://ntfy.example.org.`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new NtfyError(`ntfy server must start with https:// (got "${url.protocol}//").`);
  }
  if (url.username || url.password) {
    throw new NtfyError("Put the ntfy access token in the token setting, not in the server URL.");
  }
  if (url.protocol === "http:" && !isLoopbackHost(url.hostname) && !config.allowInsecureHttp) {
    throw new NtfyError(
      "ntfy server uses plain http, so notifications and the access token would travel unencrypted. Use https, or set allowInsecureHttp to true for a server on a network you trust.",
    );
  }
  url.hash = "";
  url.search = "";
  return url;
}

/** The topics the agent may publish to: the default topic plus allowedTopics. */
export function allowedTopics(config: NtfyConfig): string[] {
  const topics = [config.topic, ...(config.allowedTopics ?? [])]
    .map((topic) => (typeof topic === "string" ? topic.trim() : ""))
    .filter(Boolean);
  for (const topic of topics) {
    if (!TOPIC_PATTERN.test(topic)) {
      throw new NtfyError(`ntfy topic "${topic}" is not valid. Topics use letters, numbers, "-" and "_", up to 64 characters.`);
    }
  }
  return [...new Set(topics)];
}

export function resolveTopic(config: NtfyConfig, requested: string | undefined): string {
  const topics = allowedTopics(config);
  if (topics.length === 0) {
    throw new NtfyError(
      "No ntfy topic is configured. Set plugins.entries.ntfy.config.topic to the topic your phone is subscribed to.",
    );
  }
  const wanted = requested?.trim();
  if (!wanted) {
    return topics[0]!;
  }
  if (!topics.includes(wanted)) {
    throw new NtfyError(`ntfy topic "${wanted}" is not allowed. Configured topics: ${topics.join(", ")}.`);
  }
  return wanted;
}

export function resolvePriority(value: string | undefined, fallback: string | undefined): { name: string; level: number } {
  const name = (value ?? fallback ?? "default").trim().toLowerCase() || "default";
  const level = PRIORITIES[name];
  if (!level) {
    throw new NtfyError(`ntfy priority "${name}" is not valid. Use min, low, default, high or urgent.`);
  }
  return { name: name === "max" ? "urgent" : name, level };
}

/** Cuts text to a byte budget without splitting a character. */
export function truncateUtf8(text: string, maxBytes: number): { text: string; truncated: boolean } {
  if (Buffer.byteLength(text, "utf8") <= maxBytes) {
    return { text, truncated: false };
  }
  const suffix = "\n[truncated]";
  const budget = maxBytes - Buffer.byteLength(suffix, "utf8");
  let out = "";
  let used = 0;
  for (const char of text) {
    const size = Buffer.byteLength(char, "utf8");
    if (used + size > budget) {
      break;
    }
    out += char;
    used += size;
  }
  return { text: out + suffix, truncated: true };
}

function resolveClick(click: string | undefined): string | undefined {
  const value = click?.trim();
  if (!value) {
    return undefined;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new NtfyError(`click link "${value}" is not a valid URL.`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new NtfyError("click link must be an http or https URL.");
  }
  return url.toString();
}

function cleanTags(tags: readonly string[] | undefined): string[] {
  return [...new Set((tags ?? []).map((tag) => tag.trim()).filter((tag) => /^[-_+A-Za-z0-9]{1,40}$/.test(tag)))].slice(0, 8);
}

/** Builds the JSON body for ntfy's publish endpoint. Pure, so it is easy to test. */
export function buildPublishBody(config: NtfyConfig, input: NtfyNotifyInput) {
  const message = (input.message ?? "").trim();
  if (!message) {
    throw new NtfyError("The notification message is empty.");
  }
  const topic = resolveTopic(config, input.topic);
  const priority = resolvePriority(input.priority, config.defaultPriority);
  const { text, truncated } = truncateUtf8(message, MAX_MESSAGE_BYTES);
  const title = input.title?.replace(/\s+/g, " ").trim().slice(0, MAX_TITLE_CHARS);
  const tags = cleanTags([...(config.defaultTags ?? []), ...(input.tags ?? [])]);
  const click = resolveClick(input.click);
  const body: Record<string, unknown> = { topic, message: text, priority: priority.level };
  if (title) {
    body.title = title;
  }
  if (tags.length > 0) {
    body.tags = tags;
  }
  if (click) {
    body.click = click;
  }
  return { body, topic, priority: priority.name, truncated };
}

export type SendOptions = {
  fetchFn?: typeof fetch;
  signal?: AbortSignal;
  /** Access token; defaults to config.token, then the NTFY_TOKEN environment variable. */
  token?: string;
};

/** Publishes one notification. Throws NtfyError with a message the agent can act on. */
export async function sendNotification(
  config: NtfyConfig,
  input: NtfyNotifyInput,
  options: SendOptions = {},
): Promise<NtfyNotifyResult> {
  const server = resolveServer(config);
  const { body, topic, priority, truncated } = buildPublishBody(config, input);
  const token = (options.token ?? config.token ?? process.env.NTFY_TOKEN ?? "").trim();
  const timeoutMs = Math.min(Math.max(config.timeoutSeconds ?? 15, 1), 120) * 1000;
  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;

  let response: Response;
  try {
    response = await (options.fetchFn ?? fetch)(server, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      signal,
      // Never follow a redirect: it could carry the access token to another host.
      redirect: "error",
    });
  } catch (error) {
    if (options.signal?.aborted) {
      throw error;
    }
    if (timeout.aborted) {
      throw new NtfyError(`ntfy server ${server.origin} did not answer within ${timeoutMs / 1000} seconds.`);
    }
    const cause = error instanceof Error ? (error.cause as { code?: string } | undefined)?.code ?? error.message : String(error);
    throw new NtfyError(`Could not reach ntfy server ${server.origin}: ${cause}.`);
  }

  if (!response.ok) {
    // Text from the server is never passed on: the result goes into the agent's
    // context, and a hostile or compromised server could use it to plant
    // instructions. Only ntfy's numeric error code is kept.
    let detail = "";
    try {
      const data = (await response.json()) as { code?: unknown };
      detail = Number.isInteger(data.code) && (data.code as number) >= 0 && (data.code as number) < 1_000_000 ? `, ntfy code ${data.code as number}` : "";
    } catch {
      // The server did not send JSON; the status code is enough.
    }
    if (response.status === 401 || response.status === 403) {
      throw new NtfyError(
        `ntfy server refused the notification (${response.status}${detail}). Check the access token and that it may publish to "${topic}".`,
      );
    }
    if (response.status === 429) {
      throw new NtfyError(`ntfy server is rate limiting notifications (429${detail}). Try again later.`);
    }
    throw new NtfyError(`ntfy server answered ${response.status}${detail}.`);
  }

  let id: string | undefined;
  try {
    const data = (await response.json()) as { id?: unknown };
    // Accept only something shaped like an ntfy message id, for the same reason.
    id = typeof data.id === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(data.id) ? data.id : undefined;
  } catch {
    // A 2xx without JSON still means the message was accepted.
  }
  return { sent: true, topic, server: server.origin, ...(id ? { id } : {}), priority, truncated };
}
