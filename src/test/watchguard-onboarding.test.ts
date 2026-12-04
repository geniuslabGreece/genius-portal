import { describe, expect, it } from "vitest";
import { consumeWatchguardOnboarding, requestWatchguardOnboarding, WATCHGUARD_ONBOARDING_KEY } from "@/lib/watchguard-onboarding";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
}

describe("WatchGuard post-login request", () => {
  it("opens only after an explicit login", () => {
    const storage = memoryStorage();
    expect(consumeWatchguardOnboarding(storage)).toBe(false);
  });

  it("keeps the request across the OAuth redirect until it is consumed", () => {
    const storage = memoryStorage();
    requestWatchguardOnboarding(storage);
    expect(storage.getItem(WATCHGUARD_ONBOARDING_KEY)).toBe("1");
    expect(consumeWatchguardOnboarding(storage)).toBe(true);
  });

  it("does not reopen during later portal navigation", () => {
    const storage = memoryStorage();
    requestWatchguardOnboarding(storage);
    expect(consumeWatchguardOnboarding(storage)).toBe(true);
    expect(consumeWatchguardOnboarding(storage)).toBe(false);
  });
});
