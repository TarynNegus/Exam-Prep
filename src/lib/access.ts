import type { User } from "@prisma/client";
import { isFamilyMember } from "./family";

/** Full access: a family member in family-only mode, or an active or trialling subscription. */
export function hasSubscription(user: Pick<User, "email" | "subscriptionStatus" | "currentPeriodEnd">): boolean {
  if (isFamilyMember(user.email)) return true;
  if (user.subscriptionStatus !== "ACTIVE" && user.subscriptionStatus !== "TRIALING") return false;
  return !user.currentPeriodEnd || user.currentPeriodEnd.getTime() > Date.now();
}
