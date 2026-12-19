import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateText } from "ai";
import { REQUEST_TIMEOUT_MS, createModel } from "./providers";

type Provider = Parameters<typeof createModel>[0]["provider"];

const PROVIDERS_UNDER_TEST: Provider[] = ["google", "openai", "anthropic"];

const calls: RequestInit[] = [];

/** A fetch that never answers unless the request's signal aborts. */
const hangingFetch = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
  calls.push(init ?? {});
  return new Promise<Response>((_resolve, reject) => {
    const signal = init?.signal;
    if (signal?.aborted) reject(signal.reason);
    signal?.addEventListener("abort", () => reject(signal.reason));
  });
});

// AbortSignal.timeout is not driven by Vitest's fake timers, so the test owns the
// timeout signal and checks that the code asked for REQUEST_TIMEOUT_MS.
let timeoutController: AbortController;
let timeoutSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  calls.length = 0;
  timeoutController = new AbortController();
  timeoutSpy = vi.spyOn(AbortSignal, "timeout").mockReturnValue(timeoutController.signal);
  vi.stubGlobal("fetch", hangingFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const settle = <T>(promise: Promise<T>) =>
  promise.then(
    () => null,
    (error: unknown) => error ?? new Error("rejected"),
  );

const waitForRequest = async () => {
  await vi.waitFor(() => expect(calls).toHaveLength(1));
  return calls[0].signal!;
};

const run = (provider: Provider, abortSignal?: AbortSignal) =>
  settle(
    generateText({
      model: createModel({ provider, model: "test-model", apiKey: "test-key" }),
      prompt: "hi",
      maxRetries: 0,
      abortSignal,
    }),
  );

describe.each(PROVIDERS_UNDER_TEST)("createModel(%s)", (provider) => {
  it("gives up with a TimeoutError when the provider does not answer in time", async () => {
    const outcome = run(provider);
    const signal = await waitForRequest();

    expect(timeoutSpy).toHaveBeenCalledWith(REQUEST_TIMEOUT_MS);
    expect(signal.aborted).toBe(false);

    timeoutController.abort(new DOMException("The operation timed out.", "TimeoutError"));

    expect(await outcome).toBeTruthy();
    expect(signal.aborted).toBe(true);
    expect((signal.reason as DOMException).name).toBe("TimeoutError");
  });

  it("keeps the caller's abort signal, so Stop still cancels the request", async () => {
    const caller = new AbortController();
    const outcome = run(provider, caller.signal);
    const signal = await waitForRequest();

    expect(signal).not.toBe(caller.signal);
    expect(signal.aborted).toBe(false);

    const reason = new Error("user stopped");
    caller.abort(reason);

    expect(await outcome).toBeTruthy();
    expect(signal.aborted).toBe(true);
    expect(signal.reason).toBe(reason);
  });

  it("does not abort early when neither the timeout nor the caller fires", async () => {
    const caller = new AbortController();
    const outcome = run(provider, caller.signal);
    const signal = await waitForRequest();

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(signal.aborted).toBe(false);

    caller.abort();
    await outcome;
  });
});

const headersOf = (init: RequestInit) => new Headers(init.headers);

describe("createModel headers", () => {
  it("opts Anthropic in to direct browser access with the user's key", async () => {
    const outcome = run("anthropic");
    await waitForRequest();
    const headers = headersOf(calls[0]);

    expect(headers.get("anthropic-dangerous-direct-browser-access")).toBe("true");
    expect(headers.get("x-api-key")).toBe("test-key");

    timeoutController.abort(new DOMException("timed out", "TimeoutError"));
    await outcome;
  });

  it.each<Provider>(["google", "openai"])(
    "does not send the Anthropic browser header to %s",
    async (provider) => {
      const outcome = run(provider);
      await waitForRequest();

      expect(headersOf(calls[0]).get("anthropic-dangerous-direct-browser-access")).toBeNull();

      timeoutController.abort(new DOMException("timed out", "TimeoutError"));
      await outcome;
    },
  );
});
