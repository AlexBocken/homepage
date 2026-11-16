// Predefined users configuration for Cospend
// When this array has exactly 2 users, the system will always split between them
// For more users, manual selection is allowed

export const PREDEFINED_USERS = [
  'alexander',
  'anna'
];

export function isPredefinedUsersMode(): boolean {
  return PREDEFINED_USERS.length === 2;
}

export function getAvailableUsers(): string[] {
  return [...PREDEFINED_USERS];
}
/** Authentik nickname (lowercase) of the one person the private /finances area
 *  and the /admin tools belong to. Compare against `nickname.toLowerCase()`. */
export const FINANCE_OWNER = 'alexander';

/** Authentik nicknames (lowercase) allowed into the private mindfulness
 *  recordings at /achtsamkeit · /mindfulness. Only barbara gets the homepage
 *  button; alexander can reach the page to look after it. */
export const MINDFULNESS_USERS = ['alexander', 'barbara'];
