import { renderHook } from "@testing-library/react";
import { entitlementAccess } from "@langfuse/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

const { envState, sessionState } = vi.hoisted(() => ({
  envState: {
    NEXT_PUBLIC_LANGFUSE_CLOUD_REGION: undefined as string | undefined,
  },
  sessionState: {
    selfHostedInstancePlan: null as string | null,
  },
}));

vi.mock("@/src/env.mjs", () => ({ env: envState }));
vi.mock("next/router", () => ({
  useRouter: () => ({ query: { organizationId: "org-hobby" } }),
}));
vi.mock("next-auth/react", () => ({
  useSession: () => ({
    data: {
      environment: {
        selfHostedInstancePlan: sessionState.selfHostedInstancePlan,
      },
      user: {
        organizations: [{ id: "org-hobby", plan: "cloud:hobby", projects: [] }],
      },
    },
  }),
}));

import {
  useEntitlementLimit,
  usePlan,
} from "@/src/features/entitlements/hooks";

describe("usePlan", () => {
  afterEach(() => {
    envState.NEXT_PUBLIC_LANGFUSE_CLOUD_REGION = undefined;
    sessionState.selfHostedInstancePlan = null;
  });

  it("takes the organization's plan on a Cloud region, even with a license key set", () => {
    envState.NEXT_PUBLIC_LANGFUSE_CLOUD_REGION = "DEV";
    sessionState.selfHostedInstancePlan = "self-hosted:enterprise";

    expect(renderHook(() => usePlan()).result.current).toBe("cloud:hobby");
    expect(
      renderHook(() => useEntitlementLimit("organization-member-count")).result
        .current,
    ).toBe(
      entitlementAccess["cloud:hobby"].entitlementLimits[
        "organization-member-count"
      ],
    );
  });

  it("takes the instance's plan when self-hosted with a license", () => {
    sessionState.selfHostedInstancePlan = "self-hosted:enterprise";

    expect(renderHook(() => usePlan()).result.current).toBe(
      "self-hosted:enterprise",
    );
  });
});
