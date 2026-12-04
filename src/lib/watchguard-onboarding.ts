export const WATCHGUARD_ONBOARDING_KEY = "watchguard_onboarding_pending";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Remember an explicit login across email navigation or the OAuth redirect. */
export function requestWatchguardOnboarding(storage: StorageLike = window.sessionStorage) {
  storage.setItem(WATCHGUARD_ONBOARDING_KEY, "1");
}

/** Consume the request once, so normal portal navigation does not reopen it. */
export function consumeWatchguardOnboarding(storage: StorageLike = window.sessionStorage) {
  if (storage.getItem(WATCHGUARD_ONBOARDING_KEY) !== "1") return false;
  storage.removeItem(WATCHGUARD_ONBOARDING_KEY);
  return true;
}
