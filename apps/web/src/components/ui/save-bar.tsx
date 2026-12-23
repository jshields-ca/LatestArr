import { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Discard can start a form again by remounting it, which takes this bar
// with it; the new bar picks focus up from here.
let focusAfterDiscard = false;

function focusForm(form: HTMLFormElement | null | undefined) {
  if (!form) return;
  if (!form.hasAttribute("tabindex")) {
    form.setAttribute("tabindex", "-1");
    form.style.outline = "none";
  }
  form.focus({ preventScroll: true });
}

// The Save row of a form on a page (#512). It appears once something has
// changed and sticks to the bottom of the screen while the form is in
// view, so Save is never scrolled away from the change it saves, and it
// says plainly what's waiting. Dialogs keep SaveActions in their footer,
// which is always in view. See "Saving" in CONTRIBUTING.md.
export function SaveBar({
  dirty,
  saving,
  label = "Save changes",
  disabled = false,
  errors = [],
  onDiscard,
  className,
}: {
  dirty: boolean;
  saving: boolean;
  label?: string;
  /** Held back for another reason, such as a field that isn't valid yet. */
  disabled?: boolean;
  /** What couldn't be saved and why. Shown in the bar, for a form long
   *  enough that a message at its end could be out of sight. */
  errors?: string[];
  /** Puts the form back as it was last saved. */
  onDiscard: () => void;
  className?: string;
}) {
  const shown = dirty || saving;
  const barRef = useRef<HTMLDivElement>(null);
  const hadFocus = useRef(false);

  // Saving or discarding hides the bar under whoever pressed its button.
  // Put their focus back at the start of the form rather than losing it
  // to the page.
  useEffect(() => {
    if (shown || !hadFocus.current) return;
    hadFocus.current = false;
    focusAfterDiscard = false;
    focusForm(barRef.current?.closest("form"));
  }, [shown]);
  useEffect(() => {
    if (!focusAfterDiscard) return;
    focusAfterDiscard = false;
    focusForm(barRef.current?.closest("form"));
  }, []);

  function discard() {
    focusAfterDiscard = hadFocus.current;
    onDiscard();
    // Nothing remounted (the form reset itself): the effect above handled it.
    setTimeout(() => (focusAfterDiscard = false), 0);
  }

  return (
    <div
      ref={barRef}
      onFocus={() => (hadFocus.current = true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) hadFocus.current = false;
      }}
      className={cn(
        shown
          ? "sticky bottom-0 z-20 -mx-1 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-primary/40 bg-background/95 px-3 py-2.5 shadow-[0_-10px_24px_-16px_rgb(0_0_0/0.5)] backdrop-blur-md"
          : "contents",
        className,
      )}
    >
      {shown ? (
        <>
          {errors.length > 0 ? (
            <div role="alert" className="flex basis-full flex-col gap-1 text-sm text-destructive">
              {errors.map((error) => (
                <p key={error}>{error}</p>
              ))}
            </div>
          ) : null}
          <span role="status" className="basis-full text-sm font-medium sm:mr-auto sm:basis-auto">
            Unsaved changes
          </span>
          <Button type="button" variant="outline" onClick={discard} disabled={saving} className="flex-1 sm:flex-none">
            Discard
          </Button>
          <Button type="submit" disabled={saving || disabled} className="flex-1 sm:flex-none">
            {saving ? <Loader2 className="animate-spin" /> : null}
            {label}
          </Button>
        </>
      ) : null}
    </div>
  );
}
