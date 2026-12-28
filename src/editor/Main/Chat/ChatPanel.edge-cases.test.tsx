import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ChatPanel from "./ChatPanel";
import { runAgent, type RunAgentParams } from "../../../ai/agent";
import { createEditorTools, type EditorToolsOptions } from "../../../ai/tools";
import { clearApiKey, loadAiSettings, saveAiSettings, saveApiKey } from "../../../ai/keyStore";
import { PROVIDERS, REQUEST_TIMEOUT_MS } from "../../../ai/providers";

vi.mock("../../../ai/agent", () => ({ runAgent: vi.fn(), MAX_STEPS: 12 }));
// Capture the callbacks ChatPanel hands to the tools, so tests can drive confirm/tool events
// without executing a tool. Nothing reaches the network.
vi.mock("../../../ai/tools", () => ({ createEditorTools: vi.fn(() => ({})) }));
vi.mock("../../../api/main", () => ({}));

const toolOptions = (): EditorToolsOptions => {
  const calls = vi.mocked(createEditorTools).mock.calls;
  return calls[calls.length - 1][0];
};

const agentParams = (index = 0): RunAgentParams => vi.mocked(runAgent).mock.calls[index][0];

/** A runAgent implementation that stays pending until its abort signal fires. */
const pendingUntilAborted = () =>
  vi.mocked(runAgent).mockImplementation(
    ({ abortSignal }) =>
      new Promise((_resolve, reject) => {
        abortSignal?.addEventListener("abort", () =>
          reject(Object.assign(new Error("The operation was aborted."), { name: "AbortError" })),
        );
      }),
  );

const sendMessage = async (text: string) => {
  await userEvent.type(screen.getByLabelText("Message"), text);
  await userEvent.click(screen.getByRole("button", { name: "Send" }));
};

beforeEach(() => {
  vi.mocked(runAgent).mockReset();
  vi.mocked(createEditorTools).mockClear();
});

afterEach(() => {
  clearApiKey("google");
  clearApiKey("openai");
  clearApiKey("anthropic");
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.restoreAllMocks();
});

describe("ChatPanel settings", () => {
  it("falls back to the default provider and model when the saved settings are invalid", async () => {
    window.localStorage.setItem(
      "llazyemail.ai.settings",
      JSON.stringify({ provider: "retired-provider", model: "" }),
    );

    render(<ChatPanel templateId="t1" onChange={vi.fn()} />);

    expect(
      await screen.findByText(`Google Gemini · ${PROVIDERS.google.defaultModel}`),
    ).toBeInTheDocument();
  });

  it("opens the settings from the missing-key alert and from the Settings button", async () => {
    const user = userEvent.setup();
    render(<ChatPanel templateId="t1" onChange={vi.fn()} />);

    await user.click(await screen.findByRole("button", { name: "Add key" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    // Closing is covered by AiSettingsModal's own tests; jsdom keeps the closed modal mounted.

    await user.click(screen.getByRole("button", { name: "Settings" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("opens the settings instead of sending when no key is saved", async () => {
    render(<ChatPanel templateId="t1" onChange={vi.fn()} />);
    await screen.findByText("Add your API key to start");

    await sendMessage("hello");

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(runAgent).not.toHaveBeenCalled();
    // The unsent message stays in the input so the user can send it after adding a key.
    expect(screen.getByLabelText("Message")).toHaveValue("hello");
  });

  it("applies and saves a provider, model and key chosen in the settings", async () => {
    const user = userEvent.setup();
    render(<ChatPanel templateId="t1" onChange={vi.fn()} />);
    await screen.findByText("Add your API key to start");

    await user.click(screen.getByRole("button", { name: "Settings" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getAllByRole("combobox")[0]);
    await user.click(await screen.findByTitle(PROVIDERS.anthropic.label));
    await waitFor(() =>
      expect(within(dialog).getByLabelText("Model")).toHaveValue(PROVIDERS.anthropic.defaultModel),
    );
    await user.type(within(dialog).getByLabelText("API key"), "sk-ant-test");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(
      await screen.findByText(`${PROVIDERS.anthropic.label} · ${PROVIDERS.anthropic.defaultModel}`),
    ).toBeInTheDocument();
    expect(screen.queryByText("Add your API key to start")).not.toBeInTheDocument();
    expect(loadAiSettings()).toEqual({
      provider: "anthropic",
      model: PROVIDERS.anthropic.defaultModel,
    });
  });

  it("shows the missing-key alert again after the key is removed in the settings", async () => {
    saveApiKey("google", "key", "memory");
    const user = userEvent.setup();
    render(<ChatPanel templateId="t1" onChange={vi.fn()} />);
    await waitFor(() =>
      expect(screen.queryByText("Add your API key to start")).not.toBeInTheDocument(),
    );

    await user.click(screen.getByRole("button", { name: "Settings" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Remove key" }));

    expect(await screen.findByText("Add your API key to start")).toBeInTheDocument();
  });
});

describe("ChatPanel sending", () => {
  beforeEach(() => {
    saveApiKey("google", "key", "memory");
  });

  it("sends on Enter and keeps Shift+Enter for a new line", async () => {
    vi.mocked(runAgent).mockResolvedValue({
      text: "done",
      hitStepLimit: false,
      responseMessages: [],
    });
    const user = userEvent.setup();
    render(<ChatPanel templateId="t1" onChange={vi.fn()} />);

    const box = screen.getByLabelText("Message");
    await user.type(box, "line one{Shift>}{Enter}{/Shift}line two");
    expect(box).toHaveValue("line one\nline two");
    expect(runAgent).not.toHaveBeenCalled();

    await user.type(box, "{Enter}");

    expect(await screen.findByText("done")).toBeInTheDocument();
    expect(runAgent).toHaveBeenCalledTimes(1);
    expect(agentParams().messages).toEqual([{ role: "user", content: "line one\nline two" }]);
  });

  it("ignores Enter when the message is only whitespace", async () => {
    const user = userEvent.setup();
    render(<ChatPanel templateId="t1" onChange={vi.fn()} />);

    await user.type(screen.getByLabelText("Message"), "   {Enter}");

    expect(runAgent).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("remembers the conversation for the next message", async () => {
    const reply = { role: "assistant", content: "first reply" } as const;
    vi.mocked(runAgent)
      .mockResolvedValueOnce({
        text: "first reply",
        hitStepLimit: false,
        responseMessages: [reply],
      })
      .mockResolvedValueOnce({ text: "second reply", hitStepLimit: false, responseMessages: [] });
    render(<ChatPanel templateId="t1" onChange={vi.fn()} />);

    await sendMessage("first");
    await screen.findByText("first reply");
    await sendMessage("second");
    await screen.findByText("second reply");

    expect(agentParams(1).messages).toEqual([
      { role: "user", content: "first" },
      reply,
      { role: "user", content: "second" },
    ]);
  });

  it("shows status updates and tool results while the assistant works", async () => {
    let finish: (value: Awaited<ReturnType<typeof runAgent>>) => void = () => {};
    vi.mocked(runAgent).mockImplementation(({ onStatus }) => {
      onStatus?.({ kind: "model" });
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    const onChange = vi.fn();
    render(<ChatPanel templateId="t1" onChange={onChange} />);

    await sendMessage("add a heading");
    expect(await screen.findByText("Waiting for Google Gemini…")).toBeInTheDocument();

    act(() => agentParams().onStatus?.({ kind: "tool", toolName: "add_node" }));
    expect(await screen.findByText("Running add_node…")).toBeInTheDocument();

    act(() => {
      toolOptions().onToolEvent?.({
        toolName: "add_node",
        input: {},
        summary: "Added heading",
        ok: true,
      });
      toolOptions().onToolEvent?.({
        toolName: "add_node",
        input: {},
        summary: "Node not found",
        ok: false,
      });
      toolOptions().onChange("tree");
    });
    expect(await screen.findByText("✓ Added heading")).toBeInTheDocument();
    expect(screen.getByText("✗ Node not found")).toBeInTheDocument();
    expect(onChange).toHaveBeenCalledWith("tree");
    expect(toolOptions().templateId).toBe("t1");

    await act(async () => {
      finish({ text: "all set", hitStepLimit: false, responseMessages: [] });
    });
    expect(await screen.findByText("all set")).toBeInTheDocument();
    expect(screen.queryByText("Running add_node…")).not.toBeInTheDocument();
  });

  it("stops a running request and says it was stopped", async () => {
    pendingUntilAborted();
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<ChatPanel templateId="t1" onChange={vi.fn()} />);

    await sendMessage("slow request");
    expect(await screen.findByText("Working…")).toBeInTheDocument();
    expect(screen.getByLabelText("Message")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Clear" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Stop" }));

    expect(await screen.findByText("Stopped.")).toBeInTheDocument();
    expect(agentParams().abortSignal?.aborted).toBe(true);
    expect(screen.queryByRole("button", { name: "Stop" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Message")).toBeEnabled();
  });

  it("clears the chat and the remembered conversation", async () => {
    vi.mocked(runAgent).mockResolvedValue({
      text: "reply",
      hitStepLimit: false,
      responseMessages: [{ role: "assistant", content: "reply" }],
    });
    render(<ChatPanel templateId="t1" onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Clear" })).toBeDisabled();

    await sendMessage("first");
    await screen.findByText("reply");
    await userEvent.click(screen.getByRole("button", { name: "Clear" }));

    expect(screen.queryByText("reply")).not.toBeInTheDocument();
    expect(screen.queryByText("first")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear" })).toBeDisabled();

    await sendMessage("after clear");
    await screen.findByText("reply");
    expect(agentParams(1).messages).toEqual([{ role: "user", content: "after clear" }]);
  });
});

describe("ChatPanel tool confirmation", () => {
  beforeEach(() => {
    saveApiKey("google", "key", "memory");
  });

  /** runAgent that asks the user to confirm a deletion, then reports the answer. */
  const asksToConfirm = () =>
    vi.mocked(runAgent).mockImplementation(async () => {
      const approved = await toolOptions().confirm('Delete node "Hero"?');
      return {
        text: approved ? "Deleted the node." : "Kept the node.",
        hitStepLimit: false,
        responseMessages: [],
      };
    });

  it("approves a tool action with Delete", async () => {
    asksToConfirm();
    render(<ChatPanel templateId="t1" onChange={vi.fn()} />);

    await sendMessage("delete the hero");
    expect(await screen.findByText('Delete node "Hero"?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(await screen.findByText("Deleted the node.")).toBeInTheDocument();
    expect(screen.queryByText('Delete node "Hero"?')).not.toBeInTheDocument();
  });

  it("declines a tool action with Cancel", async () => {
    asksToConfirm();
    render(<ChatPanel templateId="t1" onChange={vi.fn()} />);

    await sendMessage("delete the hero");
    await screen.findByText('Delete node "Hero"?');
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(await screen.findByText("Kept the node.")).toBeInTheDocument();
    expect(screen.queryByText('Delete node "Hero"?')).not.toBeInTheDocument();
  });

  it("declines the pending confirmation when Stop is pressed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(runAgent).mockImplementation(async ({ abortSignal }) => {
      const approved = await toolOptions().confirm('Delete node "Hero"?');
      if (abortSignal?.aborted) {
        throw Object.assign(new Error("The operation was aborted."), { name: "AbortError" });
      }
      return { text: String(approved), hitStepLimit: false, responseMessages: [] };
    });
    render(<ChatPanel templateId="t1" onChange={vi.fn()} />);

    await sendMessage("delete the hero");
    await screen.findByText('Delete node "Hero"?');
    await userEvent.click(screen.getByRole("button", { name: "Stop" }));

    expect(await screen.findByText("Stopped.")).toBeInTheDocument();
    expect(screen.queryByText('Delete node "Hero"?')).not.toBeInTheDocument();
  });

  it("declines at once when the request was already stopped", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let lateAnswer: boolean | undefined;
    vi.mocked(runAgent).mockImplementation(
      ({ abortSignal }) =>
        new Promise((_resolve, reject) => {
          abortSignal?.addEventListener("abort", async () => {
            // A tool that asks for confirmation after the user pressed Stop.
            lateAnswer = await toolOptions().confirm("Delete anyway?");
            reject(Object.assign(new Error("The operation was aborted."), { name: "AbortError" }));
          });
        }),
    );
    render(<ChatPanel templateId="t1" onChange={vi.fn()} />);

    await sendMessage("delete the hero");
    await userEvent.click(await screen.findByRole("button", { name: "Stop" }));

    expect(await screen.findByText("Stopped.")).toBeInTheDocument();
    expect(lateAnswer).toBe(false);
    expect(screen.queryByText("Delete anyway?")).not.toBeInTheDocument();
  });
});

describe("ChatPanel errors", () => {
  beforeEach(() => {
    saveApiKey("google", "key", "memory");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("explains a timeout that is wrapped in a cause chain", async () => {
    const timeout = Object.assign(new Error("The operation timed out."), { name: "TimeoutError" });
    vi.mocked(runAgent).mockRejectedValue(
      Object.assign(new Error("fetch failed"), { cause: new Error("wrapper", { cause: timeout }) }),
    );
    render(<ChatPanel templateId="t1" onChange={vi.fn()} />);

    await sendMessage("hello");

    expect(
      await screen.findByText(
        `Google Gemini did not respond within ${REQUEST_TIMEOUT_MS / 1000} s. Check your connection, VPN or proxy: the API may be unreachable from your network.`,
      ),
    ).toBeInTheDocument();
  });

  it("suggests another model when the provider rate-limits the request", async () => {
    saveAiSettings({ provider: "openai", model: "gpt-6.1-terra" });
    saveApiKey("openai", "key", "memory");
    vi.mocked(runAgent).mockRejectedValue(
      Object.assign(new Error("Rate limit reached"), { statusCode: 429 }),
    );
    render(<ChatPanel templateId="t1" onChange={vi.fn()} />);

    await sendMessage("hello");

    expect(
      await screen.findByText(
        "Rate limit reached You can also pick another model in Settings (now: gpt-6.1-terra).",
      ),
    ).toBeInTheDocument();
  });

  it("shows the last provider error of a retried request", async () => {
    vi.mocked(runAgent).mockRejectedValue(
      Object.assign(new Error("Failed after 2 attempts."), {
        lastError: new Error("Model not found"),
      }),
    );
    render(<ChatPanel templateId="t1" onChange={vi.fn()} />);

    await sendMessage("hello");

    expect(await screen.findByText("Model not found")).toBeInTheDocument();
  });

  it("does not mistake deeply wrapped or non-object errors for a timeout or busy model", async () => {
    const timeout = Object.assign(new Error("The operation timed out."), { name: "TimeoutError" });
    let wrapped: unknown = timeout;
    for (let i = 0; i < 7; i++) wrapped = { cause: wrapped };
    vi.mocked(runAgent)
      .mockRejectedValueOnce(wrapped)
      .mockRejectedValueOnce("plain string failure")
      .mockRejectedValueOnce(Object.assign(new Error("bad gateway"), { errors: ["x", null] }));
    render(<ChatPanel templateId="t1" onChange={vi.fn()} />);

    for (const message of ["one", "two", "three"]) {
      await sendMessage(message);
      await waitFor(() => expect(screen.getByLabelText("Message")).toBeEnabled());
    }

    expect(screen.queryByText(/did not respond within/)).not.toBeInTheDocument();
    expect(screen.queryByText(/pick another model/)).not.toBeInTheDocument();
    expect(screen.getAllByRole("alert").length).toBeGreaterThanOrEqual(3);
  });
});
