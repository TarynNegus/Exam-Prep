// Family-only mode. When FAMILY_EMAILS is set (a comma-separated list of email
// addresses), only those people can create an account or log in, they get full
// access without paying, pricing is hidden and search engines are asked not to
// index the site. Leave it unset for a public site with subscriptions.

function parseEmails(raw: string | undefined): Set<string> | null {
  const emails = (raw ?? "")
    .split(/[,;\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return emails.length ? new Set(emails) : null;
}

/** True when the site is limited to the people listed in FAMILY_EMAILS. */
export function familyMode(env: Record<string, string | undefined> = process.env): boolean {
  return parseEmails(env.FAMILY_EMAILS) !== null;
}

/** True when this address is on the family list. Always false outside family mode. */
export function isFamilyMember(email: string, env: Record<string, string | undefined> = process.env): boolean {
  return parseEmails(env.FAMILY_EMAILS)?.has(email.trim().toLowerCase()) ?? false;
}

/** Whether this address may sign up or log in: anyone on a public site, family only in family mode. */
export function mayUseSite(email: string, env: Record<string, string | undefined> = process.env): boolean {
  return !familyMode(env) || isFamilyMember(email, env);
}
