import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, CircleCheck, CircleOff, CloudOff, ShieldAlert } from "lucide-react";

import { useHasRole, useOptionalAuth } from "@/components/auth-provider";
import { CommandBox } from "@/components/command-box";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { UpdateStatus } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import {
  dismissUpdate,
  showsNotice,
  UPDATE_COMMAND,
  useDismissedUpdate,
  useUpdateStatus,
  versionLinks,
} from "@/lib/updates";

// Tells admins when a newer release is out (#495). Everyone else sees the
// version as before: whether an install is out of date is only for admins.

const linkClassName =
  "inline-flex items-center gap-1 rounded-sm text-sm text-tertiary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function OutLink({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={linkClassName}>
      {children}
      <ArrowUpRight className="size-3.5" aria-hidden="true" />
    </a>
  );
}

const CHECK_STATES = {
  current: { Icon: CircleCheck, title: "You're up to date", tone: "text-emerald-700 dark:text-emerald-400" },
  off: { Icon: CircleOff, title: "The update check is off", tone: "text-muted-foreground" },
  unknown: { Icon: CloudOff, title: "Couldn't check for updates yet", tone: "text-amber-700 dark:text-amber-400" },
};

/**
 * When there's nothing newer: the answer as the title, then the details as
 * label and value rows, so it can be read at a glance.
 */
function CheckResult({ status }: { status: UpdateStatus }) {
  const latest = status.enabled ? status.latest : null;
  const state = !status.enabled ? "off" : latest && status.checkedAt ? "current" : "unknown";
  const { Icon, title, tone } = CHECK_STATES[state];
  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Icon className={cn("size-5 shrink-0", tone)} aria-hidden="true" />
          {title}
        </DialogTitle>
        <DialogDescription>
          {state === "off" ? (
            <>
              It's turned off in{" "}
              <Link to="/settings#new-releases" className="underline underline-offset-4">
                Settings
              </Link>{" "}
              or with <code className="font-mono text-xs">LATESTARR_UPDATE_CHECK=false</code>, so
              LatestArr doesn't ask GitHub about new releases.
            </>
          ) : state === "current" ? (
            "LatestArr checks GitHub for a newer release once a day."
          ) : (
            "LatestArr tries once a day. If this doesn't change, the container may not be able to reach api.github.com."
          )}
        </DialogDescription>
      </DialogHeader>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 rounded-md border bg-muted/40 px-3 py-2.5 text-sm">
        <dt className="text-muted-foreground">Running</dt>
        <dd className="font-mono tracking-tight">{status.current}</dd>
        {latest && status.checkedAt ? (
          <>
            <dt className="text-muted-foreground">Latest release</dt>
            <dd>
              <span className="font-mono tracking-tight">{latest.version}</span>
              {latest.publishedAt ? (
                <span className="text-muted-foreground"> · {formatDate(latest.publishedAt)}</span>
              ) : null}
            </dd>
            <dt className="text-muted-foreground">Last checked</dt>
            <dd>{formatDateTime(status.checkedAt)}</dd>
          </>
        ) : null}
      </dl>
    </>
  );
}

/** What the check found, how to update, and a way to hide the notice until the next release. */
export function UpdateDialog({
  status,
  open,
  onOpenChange,
}: {
  status: UpdateStatus;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const auth = useOptionalAuth();
  const user = auth?.user ?? null;
  const dismissed = useDismissedUpdate(user);
  const latest = status.updateAvailable ? status.latest : null;

  let body;
  if (latest) {
    const links = versionLinks(latest.version);
    body = (
      <>
        <DialogHeader>
          <DialogTitle>LatestArr {latest.version} is out</DialogTitle>
          <DialogDescription>
            {latest.publishedAt ? `Released ${formatDate(latest.publishedAt)}. ` : ""}
            You're running {status.current}.
          </DialogDescription>
        </DialogHeader>
        {latest.security ? (
          <div className="flex gap-3 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
            <ShieldAlert
              className="mt-0.5 size-4 shrink-0 text-red-700 dark:text-red-300"
              aria-hidden="true"
            />
            <p>
              <span className="font-medium">This release fixes a security problem.</span> Update
              soon.{" "}
              <a href={links.security} target="_blank" rel="noreferrer" className={linkClassName}>
                What's fixed
              </a>
            </p>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <OutLink href={links.changelog}>What's new</OutLink>
          <OutLink href={links.upgrading}>Upgrade notes</OutLink>
          <OutLink href={latest.url}>Release on GitHub</OutLink>
        </div>
        <div className="flex flex-col gap-2 text-sm">
          <p>To update with Docker Compose, run this in the folder with your compose file:</p>
          <CommandBox command={UPDATE_COMMAND} />
          <p className="text-muted-foreground">
            LatestArr backs up its database before it upgrades. Keep your{" "}
            <code className="font-mono text-xs">ENCRYPTION_KEY</code> safe and unchanged: the
            passwords and API keys LatestArr has saved can only be read with it.
          </p>
        </div>
      </>
    );
  } else {
    body = <CheckResult status={status} />;
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex flex-col gap-4">
        {body}
        <DialogFooter>
          {latest && user && latest.version !== dismissed ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                dismissUpdate(user, latest.version, auth?.refresh);
                onOpenChange(false);
              }}
            >
              Hide until the next release
            </Button>
          ) : null}
          <Button type="button" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The update notice's state for the signed-in user: null for anyone but an admin. */
export function useAdminUpdate() {
  const isAdmin = useHasRole("admin");
  const user = useOptionalAuth()?.user ?? null;
  const status = useUpdateStatus(isAdmin && user !== null);
  const dismissed = useDismissedUpdate(user);
  const [open, setOpen] = useState(false);
  if (!isAdmin || !status) return null;
  const notice = showsNotice(status, dismissed, user?.preferences?.updateNotices ?? true);
  return { status, notice, security: notice && Boolean(status.latest?.security), open, setOpen };
}

/** The running version, at the foot of the sidebar. For admins it opens the update dialog. */
export function VersionLabel({ version, onOpen }: { version: string; onOpen?: () => void }) {
  if (!onOpen) {
    return (
      <span className="font-mono tracking-tight" title="The version of LatestArr that's running">
        v{version}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      title="The version of LatestArr that's running. Check for updates"
      className="-my-1 rounded-sm py-1 font-mono tracking-tight underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      v{version}
    </button>
  );
}

/** Above the sidebar's foot while a newer release is out that this admin hasn't hidden. */
export function UpdateMarker({
  version,
  security,
  onOpen,
}: {
  version: string;
  security: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-6 items-center justify-between gap-2 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Badge variant={security ? "destructive" : "accent"} className="whitespace-nowrap">
        {security ? <ShieldAlert className="size-3" aria-hidden="true" /> : null}
        {security ? "Security update" : "Update available"}
      </Badge>
      <span className="font-mono text-xs tracking-tight text-muted-foreground">v{version}</span>
    </button>
  );
}

/** On the dashboard, for admins, while a security release they haven't hidden is out. */
export function SecurityUpdateBanner() {
  const isAdmin = useHasRole("admin");
  const user = useOptionalAuth()?.user ?? null;
  const status = useUpdateStatus(isAdmin && user !== null);
  const dismissed = useDismissedUpdate(user);
  const [open, setOpen] = useState(false);

  if (!status?.latest || !showsNotice(status, dismissed) || !status.latest.security) return null;
  const { version } = status.latest;
  return (
    <section
      aria-label="Security update"
      className="flex flex-col gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 sm:flex-row sm:items-center"
    >
      <ShieldAlert
        className="hidden size-5 shrink-0 text-red-700 sm:block dark:text-red-300"
        aria-hidden="true"
      />
      <div className="flex-1 text-sm">
        <p className="font-medium">LatestArr {version} fixes a security problem</p>
        <p className="text-muted-foreground">You're running {status.current}. Update soon.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <OutLink href={versionLinks(version).security}>What's fixed</OutLink>
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
          How to update
        </Button>
      </div>
      <UpdateDialog status={status} open={open} onOpenChange={setOpen} />
    </section>
  );
}
