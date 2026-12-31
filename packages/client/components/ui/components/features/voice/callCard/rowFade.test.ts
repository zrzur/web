import { createRoot, createSignal } from "solid-js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ROW_IDLE, createRowFade } from "./rowFade";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("shows the row while the pointer moves and hides it when it rests", () =>
  createRoot((dispose) => {
    const fade = createRowFade(() => true);
    expect(fade.shown()).toBe(false);
    fade.touch();
    expect(fade.shown()).toBe(true);
    vi.advanceTimersByTime(ROW_IDLE - 100);
    fade.touch();
    vi.advanceTimersByTime(ROW_IDLE - 100);
    expect(fade.shown()).toBe(true);
    vi.advanceTimersByTime(200);
    expect(fade.shown()).toBe(false);
    dispose();
  }));

it("always shows the row without a shared screen in focus", () =>
  createRoot((dispose) => {
    const [active] = createSignal(false);
    const fade = createRowFade(active);
    fade.touch();
    vi.advanceTimersByTime(ROW_IDLE * 2);
    expect(fade.shown()).toBe(true);
    dispose();
  }));
