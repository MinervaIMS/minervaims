# Email sender branding: findings and plan

## What I found (checked today)
- All app and sign-in emails go through Lovable's built-in email service, from the verified sending domain `notify.minervaims.org` (status Active).
- The visible From is `Minerva IMS <noreply@minervaims.org>` (root domain), while the message is actually signed and sent from `notify.minervaims.org`.
- That mismatch is why Outlook shows `noreply=minervaims.org@notify.minervaims.org` "On behalf of minervaims": the technical sender address differs from the From address, so Outlook displays both.
- `minervaims.org` has no DMARC record and no SPF record; `notify.minervaims.org` has SPF only. No BIMI record exists.
- Display name is "Minerva IMS" in three places in code and one in the database email function. An old unused sign-in sender still points at `minervaims.com`.
- 202 older emails failed permanently and were never retried (separate issue, not touched here).

## Verdict for Bocconi Outlook (to be confirmed with current Microsoft docs in step 1)
Expected: NO automatic logo. Microsoft 365 / Exchange Online does not support BIMI for organisational inboxes; the avatar comes only from the recipient's contacts or the sender's own Microsoft account photo, which an external sender cannot set for other tenants. Bocconi IT could not change this for external senders either. Closest legitimate result: a clean sender line ("Minerva Investment Management Society", no "On behalf of") plus the logo at the top of every email.

## Plan
1. Research with cited official sources: Microsoft (Outlook Web/Desktop/Mobile, Outlook.com, 365), Gmail BIMI with VMC/CMC, Apple Branded Mail. Deliver the comparison table, costs (VMC ~1,000–1,500 USD/yr needs a registered trademark; CMC ~1,000 USD/yr needs the logo in public use 12 months; Apple Branded Mail free but needs a verified business) and eligibility for a student association. Saved as a report in your Files.
2. Fix the sender line (code only, after your approval): send From the same domain that signs, e.g. `Minerva Investment Management Society <notifications@notify.minervaims.org>`, which removes "On behalf of". Keeping `@minervaims.org` needs Lovable's root-display option with proper alignment; I will test both and pick the one Outlook shows cleanly.
3. Rename the display name everywhere (app emails, sign-in emails, database-sent emails) and remove the stale `minervaims.com` sender.
4. Add the Minerva logo at the top of the shared email layout as the in-body fallback.
5. DNS you add at your provider (I give exact values, nothing changed without you): DMARC on `minervaims.org` starting at `p=none`, later `quarantine` — required for any BIMI.
6. Optional, only if you approve the cost: BIMI record + SVG logo + VMC/CMC for Gmail and Apple; Apple Branded Mail registration.
7. Test: send real emails to a Bocconi Outlook, an Outlook.com, a Gmail and an iCloud address; check sender name/address, "On behalf of", avatar, SPF/DKIM/DMARC pass in headers, inbox placement.

## Needs from you
- Approval of the new sender address.
- Access to the DNS provider of minervaims.org (for DMARC).
- Whether "Minerva" is a registered trademark (decides VMC vs CMC).
- `minervaims.it` stays untouched.

## Technical details
- Files: `send-transactional-email/index.ts`, `auth-email-hook/index.ts` (SITE_NAME, FROM_DOMAIN), `send-auth-email/index.ts` (stale), `_shared/email-layout.ts` (logo), new migration updating the database enqueue function's From string; redeploy the three functions.
