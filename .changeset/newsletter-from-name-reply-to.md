---
"@latestarr/web": minor
"@latestarr/server": minor
---

**New:** A newsletter's **From name** and **Reply-to** can be set in its **Delivery** settings, when you create it or later. Left blank, the email server's are used, as before. Until now they could only be set through the API (#489).

<details>
<summary>Technical details</summary>

- Both fields write `senderIdentity` on `POST`/`PATCH /api/newsletters`. A cleared field is left out of the object rather than sent as `""`, and a `PATCH` that leaves no fields stores `null`. A `fromEmail` set through the API is kept as it is (#491 will add a field for it).
- The From name only changes the display name, never the address: `fromHeader` passes them separately (#414). Editors could already set these through the API, so the form doesn't widen who can.
- `docs/deliverability.md` and `docs/self-hosting.md` say where to set them.
</details>
