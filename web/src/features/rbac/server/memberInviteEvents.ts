import type { Role } from "@langfuse/shared";

import { getServerPosthog } from "@/src/features/posthog-analytics/ServerPosthog";
import { isProductionCloudRegion } from "@/src/features/auth/lib/isProductionCloudRegion";

/** The feature an invitation was sent from. */
export type MemberInviteSource = "members" | "ai_gateway";

/** A pending invitation for a new address, or a membership for an existing account. */
export type MemberInviteKind = "invitation" | "direct_membership";

// Server events, named apart from every client event. Metadata only: never
// emails, email domains or user ids as properties.
type MemberInviteEventProperties = {
  "members:invite_created": {
    kind: MemberInviteKind;
    orgRole: Role;
    hasProjectRole: boolean;
    source: MemberInviteSource;
  };
};

function captureMemberInviteEvent<
  Event extends keyof MemberInviteEventProperties,
>(
  distinctId: string,
  event: Event,
  properties: MemberInviteEventProperties[Event],
) {
  if (!isProductionCloudRegion()) return;
  // Analytics never fails an invite.
  try {
    getServerPosthog().capture({ distinctId, event, properties });
  } catch {}
}

/**
 * Records an invitation or membership created by `inviterUserId`, in
 * production Cloud regions. Never throws or waits.
 */
export function captureInviteCreated(
  inviterUserId: string,
  properties: MemberInviteEventProperties["members:invite_created"],
) {
  captureMemberInviteEvent(inviterUserId, "members:invite_created", properties);
}
