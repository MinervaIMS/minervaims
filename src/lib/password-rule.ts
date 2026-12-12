// =====================================================================
// password-rule.ts: the shortest password a new account may choose.
// ---------------------------------------------------------------------
// Step 128 (the security review's S-09): twelve characters, on the
// sign-in page, the application form and the new-password page alike.
// Signing in is never checked against it, so a password chosen under the
// earlier rule of eight keeps working until its owner changes it. Lovable
// Cloud's Auth settings set the same minimum on the server.
// =====================================================================

export const PASSWORD_MIN = 12;

export const PASSWORD_HINT = `At least ${PASSWORD_MIN} characters`;

export const PASSWORD_TOO_SHORT = `Use at least ${PASSWORD_MIN} characters.`;
