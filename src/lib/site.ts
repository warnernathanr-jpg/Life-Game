// The app's public address (invite links use it, whichever address the player opened the app on).
export const SITE_HOST = "www.lifecity.app";

/** The origin for links to share: lifecity.app in production, the local server when running locally. */
export function shareOrigin(requestHost: string | null, proto: string | null): string {
  if (requestHost && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(requestHost)) return `${proto ?? "http"}://${requestHost}`;
  return `https://${SITE_HOST}`;
}

// Shown on the privacy, terms and support pages. CONFIRM BOTH WITH THE OWNER BEFORE THIS GOES LIVE: the exact registered
// company name, and an address somebody reads (Apple and players use it).
export const COMPANY_NAME = "Nacho Enterprises LLC";
export const CONTACT_EMAIL = "support@nachoenterprisesllc.com";
