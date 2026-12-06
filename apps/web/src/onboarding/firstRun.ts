import { ensureClientSettingsHydrated, persistClientSettingsUpdate } from "../hooks/useSettings";

export async function completeOnboarding(): Promise<void> {
  await ensureClientSettingsHydrated();
  const onboardingCompletedAt = new Date().toISOString();
  await persistClientSettingsUpdate((current) => ({ ...current, onboardingCompletedAt }));
}

/** Doer's welcome only sets the initial chat preference on first completion. */
export function useCompleteOnboarding(): () => Promise<void> {
  return completeSimpleOnboarding;
}

async function completeSimpleOnboarding(): Promise<void> {
  await ensureClientSettingsHydrated();
  await persistClientSettingsUpdate((current) => {
    if (current.onboardingCompletedAt !== null) return current;
    return {
      ...current,
      onboardingCompletedAt: new Date().toISOString(),
      toolCallVisibility: current.toolCallVisibility === "showAll" ? "hideSuccessful" : current.toolCallVisibility,
    };
  });
}
