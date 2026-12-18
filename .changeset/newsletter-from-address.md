---
"@latestarr/db": minor
"@latestarr/server": minor
"@latestarr/web": minor
---

**New:** a newsletter can have its own **From address** (#491), next to its From name and Reply-to under **Delivery**. Only admins can change it. It has to be at the email server's domain, so it stays covered by your SPF, DKIM and DMARC setup. To send from another domain, turn on **Allow any From address** under the email server's **Sender identity**. Leave it off unless that server is set up to send for that domain. The field warns you when an address will land in spam or be refused.

**Updated:** a send that the mail server refused because of its From address now says so, and points to the newsletter's From address.

<details><summary>Technical details</summary>

- New `smtp_profiles.allow_any_from` column (migration 0017, default off), set through `POST`/`PATCH /api/smtp-profiles` as `allowAnyFrom`.
- `senderIdentity.fromEmail` is checked on `POST /api/newsletters` and `PATCH /api/newsletters/:id` only when it changes. It needs the admin role (otherwise 403), a chosen email server, and the email server's domain unless that server has `allowAnyFrom` (otherwise 400, with what to do). An address saved before this release keeps sending and saving other fields doesn't touch it, though the web app shows a deliverability warning. Anyone who can edit the newsletter can clear it, which goes back to the email server's address.
- Domains are compared case-insensitively on the part after the last `@`. Subdomains count as different domains.

</details>
