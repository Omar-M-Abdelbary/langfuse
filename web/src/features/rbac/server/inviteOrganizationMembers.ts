import { LangfuseConflictError } from "@langfuse/shared";
import { logger } from "@langfuse/shared/src/server";
import { z } from "zod";

import {
  getSfdcService,
  type SetUserRoleInput,
} from "@/src/ee/features/sfdc-sync/server/sfdcService";
import { EntitlementLimitExceededError } from "@/src/features/entitlements/server/hasEntitlementLimit";
import {
  authorizeMemberInvite,
  inviteMember,
  MemberInviteError,
} from "@/src/features/rbac/server/inviteOrganizationMember";

type MemberInviteFailureReason =
  | "already_member"
  | "pending_invite"
  | "seat_limit"
  | "invalid"
  | "other";

type MemberInviteOutcome =
  | { email: string; status: "invited" | "added" | "added_to_project" }
  | { email: string; status: "failed"; reason: MemberInviteFailureReason };

type InviteMemberParams = Parameters<typeof inviteMember>[0];

/** Trims, lower-cases and dedupes addresses, as invitations store them. */
export function normalizeInviteEmails(emails: string[]) {
  const normalized = emails.map((email) => email.trim().toLowerCase());
  return [...new Set(normalized)].filter((email) => email.length > 0);
}

/**
 * Invites several emails with one set of roles. The request is authorized
 * once; each email then succeeds or fails on its own, in order, so earlier
 * invitations stay when a later one hits the seat limit.
 */
export async function inviteOrganizationMembers({
  ctx,
  input: { emails, ...roles },
  sendInvitationEmail,
}: {
  ctx: InviteMemberParams["ctx"];
  input: Omit<InviteMemberParams["input"], "email"> & { emails: string[] };
  sendInvitationEmail: InviteMemberParams["sendInvitationEmail"];
}) {
  const target = await authorizeMemberInvite({ ctx, input: roles });
  const sfdcUserRoles: SetUserRoleInput[] = [];
  const invited: string[] = [];
  const added: string[] = [];
  // Existing members who only gained a project role: no email goes to them.
  const addedToProject: string[] = [];
  const failed: Array<{ email: string; reason: MemberInviteFailureReason }> =
    [];
  for (const email of emails) {
    const outcome = await inviteOneMember({
      ctx,
      target,
      input: { ...roles, email },
      source: "members",
      sendInvitationEmail,
      syncSfdcUserRole: async (input) => {
        sfdcUserRoles.push(input);
      },
    });
    if (outcome.status === "failed")
      failed.push({ email, reason: outcome.reason });
    else if (outcome.status === "invited") invited.push(email);
    else if (outcome.status === "added") added.push(email);
    else addedToProject.push(email);
  }
  syncSfdcUserRolesInBackground(sfdcUserRoles);

  return { invited, added, addedToProject, failed };
}

async function inviteOneMember(
  params: InviteMemberParams,
): Promise<MemberInviteOutcome> {
  const { email } = params.input;
  if (!z.email().safeParse(email).success) {
    return { email, status: "failed", reason: "invalid" };
  }
  try {
    const { kind, isEmailed } = await inviteMember(params);
    if (kind === "invitation") return { email, status: "invited" };
    return { email, status: isEmailed ? "added" : "added_to_project" };
  } catch (error) {
    const reason = getFailureReason(error);
    if (reason === "other") {
      logger.error("Failed to invite an organization member", {
        orgId: params.input.orgId,
        error,
      });
    }
    return { email, status: "failed", reason };
  }
}

function getFailureReason(error: unknown): MemberInviteFailureReason {
  if (error instanceof MemberInviteError) return error.reason;
  if (error instanceof LangfuseConflictError) return "already_member";
  if (error instanceof EntitlementLimitExceededError) return "seat_limit";
  return "other";
}

/**
 * Each sync is a Mulesoft round trip of seconds, so a long list would hold
 * the response for minutes. They run in the background instead; each sync
 * logs its own delivery failures.
 */
function syncSfdcUserRolesInBackground(inputs: SetUserRoleInput[]) {
  const sfdc = getSfdcService();
  if (!sfdc || inputs.length === 0) return;
  Promise.all(inputs.map((input) => sfdc.setUserRole(input))).catch((error) => {
    logger.error("Failed to sync invited members to SFDC", { error });
  });
}
