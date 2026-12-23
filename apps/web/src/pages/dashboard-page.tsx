import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Circle,
  CircleAlert,
  ListChecks,
  Mail,
  Palette,
  Send,
  Server,
  TriangleAlert,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";

import { useHasRole } from "@/components/auth-provider";
import { DateTime } from "@/components/date-time";
import { SendRunHistoryList } from "@/components/send-run-history";
import { SecurityUpdateBanner } from "@/components/update-notice";
import { Badge } from "@/components/ui/badge";
import { LoadingPlaceholder, Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import {
  ApiError,
  getNotificationSettings,
  listGroups,
  listNewsletters,
  listRecipients,
  listSendRuns,
  listSmtpProfiles,
  listSources,
  listTemplates,
  listUsers,
  type Newsletter,
  type Recipient,
  type RecipientGroup,
  type SendRun,
  type SmtpProfile,
  type SourceConnection,
  type Template,
} from "@/lib/api";
import { listProblems, newsletterProblems } from "@/lib/newsletter-readiness";
import { cn } from "@/lib/utils";
import { NewsletterPreviewDialog } from "@/pages/newsletters-page";

interface ChecklistItem {
  key: string;
  label: string;
  description: string;
  href: string;
  done: boolean;
  optional?: boolean;
}

function ChecklistRow({ item }: { item: ChecklistItem }) {
  return (
    <Link
      to={item.href}
      className="-mx-2 flex items-start gap-3 rounded-md px-2 py-3 transition-colors first:pt-0 last:pb-0 hover:bg-accent/50"
    >
      {item.done ? (
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
      ) : (
        <Circle className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
      )}
      <div className="flex flex-col gap-0.5">
        <span className="flex items-center gap-2 text-sm font-medium">
          {item.done ? <span className="sr-only">Done: </span> : null}
          {item.label}
          {item.optional ? <Badge variant="accent">Optional</Badge> : null}
        </span>
        <span className="text-sm text-muted-foreground">{item.description}</span>
      </div>
    </Link>
  );
}

// Every icon chip on this page (the stat tiles and each card's header) is
// one pattern: a rose icon on a neutral circle. Colour is kept for meaning
// (#332), so only "Nothing needs attention" is green.
const CARD_ICON_ACCENTS = {
  neutral: "bg-muted text-primary",
  emerald: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
} as const;

function CardIconChip({
  icon: Icon,
  accent,
  size = "size-9",
  iconSize = "size-4",
}: {
  icon: LucideIcon;
  accent: keyof typeof CARD_ICON_ACCENTS;
  size?: string;
  iconSize?: string;
}) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full",
        size,
        CARD_ICON_ACCENTS[accent],
      )}
    >
      <Icon className={iconSize} aria-hidden="true" />
    </span>
  );
}

// The dashboard as it is once set up: Coming up, the tiles and Recent
// sends. A first run shows the checklist instead, and settles when it loads.
function DashboardSkeleton({ tiles }: { tiles: number }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Dashboard" description={<Skeleton className="my-0.5 h-4 w-72 max-w-full" />} />
      <LoadingPlaceholder label="Loading dashboard..." className="flex flex-col gap-6">
        <Card>
          <CardHeader className="flex flex-row items-center gap-3 space-y-0">
            <Skeleton className="size-9 rounded-lg" />
            <Skeleton className="h-4 w-28" />
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </CardContent>
        </Card>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: tiles }, (_, i) => (
            <Card key={i}>
              <CardContent className="flex items-center gap-4 p-4">
                <Skeleton className="size-11 shrink-0 rounded-lg" />
                <div className="flex flex-col gap-1.5">
                  <Skeleton className="h-7 w-10" />
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
        <Card>
          <CardHeader className="flex flex-row items-center gap-3 space-y-0">
            <Skeleton className="size-9 rounded-lg" />
            <Skeleton className="h-4 w-32" />
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-3/5" />
          </CardContent>
        </Card>
      </LoadingPlaceholder>
    </div>
  );
}

function StatCard({
  label,
  value,
  secondary,
  href,
  icon,
}: {
  label: string;
  value: number;
  secondary?: string;
  href: string;
  icon: LucideIcon;
}) {
  return (
    <Link to={href} className="group block">
      <Card className="h-full transition-all hover:-translate-y-0.5 hover:shadow-elevated group-hover:border-primary/40">
        <CardContent className="flex items-center gap-4 p-4">
          <CardIconChip icon={icon} accent="neutral" size="size-11" iconSize="size-5" />
          <div className="min-w-0">
            <p className="text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
            <p className="truncate text-sm text-muted-foreground">{label}</p>
            {secondary ? (
              <p className="truncate text-xs text-muted-foreground">{secondary}</p>
            ) : null}
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

type RecentRun = SendRun & { newsletterName: string };

function CardHeading({ icon, accent = "neutral", children }: { icon: LucideIcon; accent?: keyof typeof CARD_ICON_ACCENTS; children: string }) {
  return (
    <CardHeader className="flex flex-row items-center gap-3 space-y-0">
      <CardIconChip icon={icon} accent={accent} />
      <CardTitle>{children}</CardTitle>
    </CardHeader>
  );
}

// What goes out next (#512): every scheduled newsletter by its next send,
// who it reaches, and a Preview of what it would send now.
function ComingUp({ newsletters }: { newsletters: Newsletter[] }) {
  const scheduled = newsletters
    .filter((n) => n.isEnabled && n.summary?.nextSendAt)
    .sort((a, b) => new Date(a.summary!.nextSendAt!).getTime() - new Date(b.summary!.nextSendAt!).getTime());
  const paused = newsletters.filter((n) => !n.isEnabled).length;

  return (
    <Card>
      <CardHeading icon={CalendarClock}>Coming up</CardHeading>
      <CardContent className="flex flex-col gap-3">
        {scheduled.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {newsletters.length === 0 ? "No newsletters yet. " : "Nothing is scheduled to send. "}
            <Link to="/newsletters" className="text-foreground underline underline-offset-2">
              {newsletters.length === 0 ? "Add one" : "Schedule one"}
            </Link>{" "}
            on Newsletters.
          </p>
        ) : (
          <ul aria-label="Next sends" className="flex flex-col divide-y divide-border">
            {scheduled.map((newsletter) => {
              const problems = newsletterProblems(newsletter);
              const recipients = newsletter.summary!.recipientCount;
              return (
                <li key={newsletter.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <Link to="/newsletters" className="truncate font-medium hover:underline">
                      {newsletter.name}
                    </Link>
                    <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                      <DateTime value={newsletter.summary!.nextSendAt!} className="text-foreground" />
                      {problems.length > 0 ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                          <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />
                          Won&apos;t send: {listProblems(problems)}
                        </span>
                      ) : (
                        <span>
                          To {recipients} {recipients === 1 ? "person" : "people"}
                        </span>
                      )}
                    </p>
                  </div>
                  <NewsletterPreviewDialog newsletter={newsletter} />
                </li>
              );
            })}
          </ul>
        )}
        {paused > 0 && scheduled.length > 0 ? (
          <p className="text-xs text-muted-foreground">
            {paused} paused {paused === 1 ? "newsletter isn't" : "newsletters aren't"} shown.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

interface AttentionItem {
  key: string;
  tone: "failed" | "warning";
  title: string;
  detail?: ReactNode;
  href: string;
  action: string;
}

// What's gone wrong or will stop a send (#512), most serious first.
function attentionItems(newsletters: Newsletter[], sources: SourceConnection[]): AttentionItem[] {
  const items: AttentionItem[] = [];
  for (const newsletter of newsletters) {
    const lastRun = newsletter.summary?.lastRun;
    if (lastRun && (lastRun.status === "failed" || lastRun.status === "partial_failure")) {
      const at = lastRun.startedAt ?? lastRun.finishedAt;
      items.push({
        key: `run-${newsletter.id}`,
        tone: lastRun.status === "failed" ? "failed" : "warning",
        title: `${newsletter.name}: the last send ${lastRun.status === "failed" ? "failed" : "only partly sent"}`,
        detail: at ? <DateTime value={at} /> : undefined,
        href: "/newsletters",
        action: "See its history",
      });
    }
  }
  for (const source of sources) {
    if (source.status !== "error") continue;
    items.push({
      key: `source-${source.id}`,
      tone: "failed",
      title: `${source.name} can't be read`,
      detail: source.lastError ?? undefined,
      href: "/sources",
      action: "Open Sources",
    });
  }
  for (const newsletter of newsletters) {
    const problems = newsletterProblems(newsletter);
    if (!newsletter.isEnabled || problems.length === 0) continue;
    items.push({
      key: `ready-${newsletter.id}`,
      tone: "warning",
      title: `${newsletter.name} won't send: ${listProblems(problems)}`,
      href: "/newsletters",
      action: "Open Newsletters",
    });
  }
  return items.sort((a, b) => (a.tone === b.tone ? 0 : a.tone === "failed" ? -1 : 1));
}

function NeedsAttention({ items }: { items: AttentionItem[] }) {
  if (items.length === 0) {
    return (
      <Card>
        <CardHeading icon={CheckCircle2} accent="emerald">
          Nothing needs attention
        </CardHeading>
      </Card>
    );
  }
  return (
    <Card>
      <CardHeading icon={CircleAlert}>Needs attention</CardHeading>
      <CardContent>
        <ul aria-label="Needs attention" className="flex flex-col divide-y divide-border">
          {items.map((item) => {
            const Icon = item.tone === "failed" ? CircleAlert : TriangleAlert;
            return (
              <li key={item.key} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-3 first:pt-0 last:pb-0">
                <Icon
                  className={cn(
                    "mt-0.5 size-4 shrink-0",
                    item.tone === "failed" ? "text-destructive" : "text-amber-700 dark:text-amber-400",
                  )}
                  aria-hidden="true"
                />
                <div className="flex min-w-[min(16rem,70%)] flex-1 flex-col gap-0.5">
                  <span className="text-sm font-medium">{item.title}</span>
                  {item.detail ? (
                    <span className="break-words text-sm text-muted-foreground">{item.detail}</span>
                  ) : null}
                </div>
                <Link to={item.href} className="ml-7 shrink-0 text-sm text-tertiary underline-offset-2 hover:underline sm:ml-0">
                  {item.action}
                </Link>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

export function DashboardPage() {
  const isAdmin = useHasRole("admin");
  const canEdit = useHasRole("editor");
  const [sources, setSources] = useState<SourceConnection[] | null>(null);
  const [recipients, setRecipients] = useState<Recipient[] | null>(null);
  const [groups, setGroups] = useState<RecipientGroup[] | null>(null);
  const [smtpProfiles, setSmtpProfiles] = useState<SmtpProfile[] | null>(null);
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [newsletters, setNewsletters] = useState<Newsletter[] | null>(null);
  const [recentRuns, setRecentRuns] = useState<RecentRun[] | null>(null);
  // Only feed the optional checklist items, so a failure just leaves them unticked.
  const [alertsOn, setAlertsOn] = useState(false);
  const [userCount, setUserCount] = useState(1);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    function fail(err: unknown) {
      setLoadError(
        (prev) => prev ?? (err instanceof ApiError ? err.message : "Failed to load dashboard data."),
      );
    }
    listSources().then(({ sources }) => setSources(sources)).catch(fail);
    // Each role loads only what it can see; the rest stays empty.
    if (canEdit) {
      listRecipients().then(({ recipients }) => setRecipients(recipients)).catch(fail);
      listGroups().then(({ groups }) => setGroups(groups)).catch(fail);
      listSmtpProfiles().then(({ smtpProfiles }) => setSmtpProfiles(smtpProfiles)).catch(fail);
    } else {
      setRecipients([]);
      setGroups([]);
      setSmtpProfiles([]);
    }
    listTemplates().then(({ templates }) => setTemplates(templates)).catch(fail);
    listNewsletters().then(({ newsletters }) => setNewsletters(newsletters)).catch(fail);
    if (isAdmin) {
      getNotificationSettings()
        .then(({ settings }) =>
          setAlertsOn((settings.onFailure || settings.onPartialFailure) && (settings.email.enabled || settings.webhook.enabled)),
        )
        .catch(() => undefined);
      listUsers()
        .then(({ users }) => setUserCount(users.length))
        .catch(() => undefined);
    }
  }, [canEdit, isAdmin]);

  useEffect(() => {
    if (newsletters === null) return;
    if (newsletters.length === 0) {
      setRecentRuns([]);
      return;
    }
    Promise.all(
      newsletters.map((newsletter) =>
        listSendRuns(newsletter.id)
          .then(({ sendRuns }) =>
            sendRuns.slice(0, 3).map((run) => ({ ...run, newsletterName: newsletter.name })),
          )
          .catch(() => [] as RecentRun[]),
      ),
    ).then((groupedRuns) => {
      const merged = groupedRuns.flat().sort((a, b) => {
        const aTime = a.startedAt ? new Date(a.startedAt).getTime() : 0;
        const bTime = b.startedAt ? new Date(b.startedAt).getTime() : 0;
        return bTime - aTime;
      });
      setRecentRuns(merged.slice(0, 5));
    });
  }, [newsletters]);

  if (loadError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {loadError}
      </p>
    );
  }

  const loading = [sources, recipients, groups, smtpProfiles, templates, newsletters].some(
    (value) => value === null,
  );

  if (loading) {
    return (
      <DashboardSkeleton tiles={canEdit ? 4 : 3} />
    );
  }

  const hasRecipientsAndGroups = (recipients?.length ?? 0) > 0 && (groups?.length ?? 0) > 0;

  const checklist: ChecklistItem[] = [
    {
      key: "source",
      label: "Connect a source",
      description: "Plex/Tautulli, a book library, Audiobookshelf, or RomM.",
      href: "/sources",
      done: (sources?.length ?? 0) > 0,
    },
    {
      key: "recipients",
      label: "Add recipients and a group",
      description: "Add at least one recipient, then add them to a group.",
      href: "/recipients",
      done: hasRecipientsAndGroups,
    },
    {
      key: "smtp",
      label: "Add an email server",
      description: "The SMTP server LatestArr should send through.",
      href: "/smtp",
      done: (smtpProfiles?.length ?? 0) > 0,
    },
    {
      key: "template",
      label: "Choose a design",
      description: "Optional — newsletters use the Default design until you make your own.",
      href: "/designs",
      done: (templates?.length ?? 0) > 0,
      optional: true,
    },
    {
      key: "newsletter",
      label: "Create a newsletter",
      description: "Link a source, a recipient group, and a schedule.",
      href: "/newsletters",
      done: (newsletters?.length ?? 0) > 0,
    },
    {
      key: "alerts",
      label: "Get failure alerts",
      description: "Hear by email or webhook when a newsletter fails to send.",
      href: "/settings#alerts",
      done: alertsOn,
      optional: true,
    },
    {
      key: "users",
      label: "Add another admin",
      description: "A second account means you're never locked out if one is lost.",
      href: "/users",
      done: userCount > 1,
      optional: true,
    },
  ];

  // Setting up is an admin's job, so editors and viewers skip the
  // checklist and go straight to what's running. Once the required steps
  // are done the checklist goes (#512); any optional step left is listed
  // at the foot of the page instead.
  const requiredDone = !isAdmin || checklist.filter((item) => !item.optional).every((item) => item.done);
  const optionalLeft = isAdmin ? checklist.filter((item) => item.optional && !item.done) : [];

  const sourcesWithErrors = sources?.filter((s) => s.status === "error").length ?? 0;
  // "unconfigured" is a source nobody has tested yet (the Sources page's
  // "Not yet tested"), which isn't the same as connected.
  const sourcesUntested = sources?.filter((s) => s.status === "unconfigured").length ?? 0;
  const sourcesSummary =
    sourcesWithErrors > 0
      ? `${sourcesWithErrors} need${sourcesWithErrors === 1 ? "s" : ""} attention`
      : sourcesUntested > 0
        ? `${sourcesUntested} not yet tested`
        : "All connected";
  const enabledNewsletters = newsletters?.filter((n) => n.isEnabled).length ?? 0;

  const checklistSection = (
    <Card>
      <CardHeading icon={ListChecks}>Getting started</CardHeading>
      <CardContent className="flex flex-col divide-y divide-border">
        {checklist.map((item) => (
          <ChecklistRow key={item.key} item={item} />
        ))}
      </CardContent>
    </Card>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Dashboard"
        description={
          requiredDone
            ? "What's going out next, and anything that needs you."
            : "Finish setting up LatestArr to send your first newsletter."
        }
      />

      <SecurityUpdateBanner />

      {requiredDone ? null : checklistSection}

      {requiredDone ? (
        <>
          <ComingUp newsletters={newsletters ?? []} />
          <NeedsAttention items={attentionItems(newsletters ?? [], sources ?? [])} />
        </>
      ) : null}

      {requiredDone ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Sources"
            value={sources?.length ?? 0}
            secondary={sources?.length ? sourcesSummary : undefined}
            href="/sources"
            icon={Server}
          />
          {canEdit ? (
            <StatCard
              label="Recipients"
              value={recipients?.length ?? 0}
              secondary={`${groups?.length ?? 0} group${groups?.length === 1 ? "" : "s"}`}
              href="/recipients"
              icon={Users}
            />
          ) : null}
          {isAdmin ? (
            <StatCard label="Email servers" value={smtpProfiles?.length ?? 0} href="/smtp" icon={Mail} />
          ) : null}
          {!isAdmin ? (
            <StatCard
              label="Designs"
              value={(templates?.length ?? 0) + 1}
              secondary="Including Default"
              href="/designs"
              icon={Palette}
            />
          ) : null}

          <StatCard
            label="Newsletters"
            value={newsletters?.length ?? 0}
            secondary={`${enabledNewsletters} active`}
            href="/newsletters"
            icon={Send}
          />
        </div>
      ) : null}

      {requiredDone ? (
        <Card>
          <CardHeading icon={Send}>Recent sends</CardHeading>
          <CardContent>
            <SendRunHistoryList runs={recentRuns} error={null} />
          </CardContent>
        </Card>
      ) : null}

      {requiredDone && optionalLeft.length > 0 ? (
        <Card>
          <CardHeading icon={ListChecks}>Worth doing</CardHeading>
          <CardContent className="flex flex-col divide-y divide-border">
            {optionalLeft.map((item) => (
              <ChecklistRow key={item.key} item={item} />
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
