---
"@latestarr/web": patch
---

**Improved:** Signing in now takes you to a page you can open. Signing out keeps the page you were on, so an editor or viewer signing in after an admin signed out of, say, **Users** used to land on "No access". They now go to the dashboard instead.

<details>
<summary>Technical details</summary>

- `landingPath(from, role)` (`apps/web/src/lib/nav-items.ts`) checks the page the sign-in screen was sent from against `navItems`' `minRole`, and falls back to `/`. The login page uses it both after submitting and when already signed in; `login()` in the auth provider now returns the signed-in user.

</details>
