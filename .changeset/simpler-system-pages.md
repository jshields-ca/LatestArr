---
"@latestarr/server": patch
"@latestarr/web": minor
---

**Improved:** the pages under **System** are easier to scan, and there's one fewer of them.

- **Settings** and **Your account** share one layout: what each group is for on the left, its settings on the right, and one **Save changes** for the page.
- **Backups:** the schedule reads as a sentence, with **Change** beside it. Each backup has its own **Restore steps**, with its file name already in the commands.
- **Users:** what each role can do is above the list, before you choose one.

<details><summary>Technical details</summary>

- `/notifications` redirects to `/settings#alerts`. The API is unchanged: Settings still saves through `PATCH /api/settings/app`, `PUT /api/notifications` and `PUT /api/settings/system-mail`, and sends only the parts that changed. If one is refused, the others stay saved and the page says which wasn't.
- Your account saves everything in one `PATCH /api/auth/me`. The password fields only appear after **Change password**, so a browser's saved password can't leave unsaved changes behind.
- Dropdowns now pass on `aria-describedby`, so a screen reader reads the hint beside **Clock** and the others that have one.
- After linking SSO, the callback returns to `/account` rather than `/`.

</details>
