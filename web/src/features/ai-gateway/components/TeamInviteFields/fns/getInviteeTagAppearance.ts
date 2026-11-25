import { Mail } from "@langfuse/icons";

import type { EmailTagAppearance } from "@/src/components/EmailTagInput/EmailTagInput";
import { getInviteeKind } from "@/src/features/ai-gateway/fns/getInviteeKind";
import type { TeamInviteMembers } from "@/src/features/ai-gateway/types/teamInviteMembers";

type InviteeKind = ReturnType<typeof getInviteeKind>;

/** Why an address gets no email, shown after its name. */
const NOT_NOTIFIED_REASON: Partial<Record<InviteeKind, string>> = {
  self: "(you)",
  memberWithoutAccess: "(role can't use the gateway)",
};

/** Invalid addresses never get here: the input shows them as chips to edit. */
function getTagStatus(kind: InviteeKind) {
  if (kind === "memberWithoutAccess") return "warning";
  return "default";
}

/** An invitee chip: the member's name when known, and whether they get an email. */
export function getInviteeTagAppearance(
  email: string,
  members: TeamInviteMembers,
): EmailTagAppearance {
  const kind = getInviteeKind(email, members);
  return {
    text: members.get(email)?.name ?? email,
    secondaryText: NOT_NOTIFIED_REASON[kind],
    icon: kind === "external" ? Mail : undefined,
    status: getTagStatus(kind),
  };
}
