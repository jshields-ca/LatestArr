import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

/** Opens a row's More menu (#512) and picks an item from it. */
export async function chooseFromMore(user: UserEvent, rowName: string, item: string | RegExp) {
  await user.click(screen.getByRole("button", { name: `More actions for ${rowName}` }));
  await user.click(await screen.findByRole("menuitem", { name: item }));
}
