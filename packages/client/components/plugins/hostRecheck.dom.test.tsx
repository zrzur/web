import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const installs = vi.hoisted(() => vi.fn());
vi.mock("./api", () => ({ pluginApi: { installs } }));
vi.mock("./sandbox", () => ({ PluginSandbox: class {}, SANDBOX_LIMITS: {} }));

import { PluginHost } from "./host";

function startHost() {
  const client = {
    ready: () => true,
    configuration: { features: { plugins: true } },
    api: { get: vi.fn(), put: vi.fn(), post: vi.fn() },
  };
  return new PluginHost({
    client: () => client as never,
    settings: { getValue: () => false, setValue: () => undefined },
    insertText: () => undefined,
    navigate: () => undefined,
    notify: () => undefined,
    locale: () => "en",
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  installs.mockReset();
  installs.mockResolvedValue([]);
});

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("a plugin the server revoked stops without a reload", () => {
  it("asks the server again every few minutes while the app is open", async () => {
    const host = startHost();
    await host.boot();
    expect(installs).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(6 * 60_000);
    expect(installs.mock.calls.length).toBeGreaterThan(1);

    await host.dispose();
    const after = installs.mock.calls.length;
    await vi.advanceTimersByTimeAsync(30 * 60_000);
    expect(installs.mock.calls.length).toBe(after);
  });

  it("asks again when the tab comes back to the front", async () => {
    const host = startHost();
    await host.boot();
    await vi.advanceTimersByTimeAsync(60_000);
    const before = installs.mock.calls.length;

    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(0);
    expect(installs.mock.calls.length).toBe(before + 1);

    // not again at once
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(0);
    expect(installs.mock.calls.length).toBe(before + 1);
    await host.dispose();
  });

  it("keeps going when a check fails", async () => {
    const host = startHost();
    await host.boot();
    installs.mockRejectedValueOnce(new Error("offline"));
    await vi.advanceTimersByTimeAsync(6 * 60_000);
    installs.mockResolvedValue([]);
    const before = installs.mock.calls.length;
    await vi.advanceTimersByTimeAsync(6 * 60_000);
    expect(installs.mock.calls.length).toBeGreaterThan(before);
    await host.dispose();
  });
});
