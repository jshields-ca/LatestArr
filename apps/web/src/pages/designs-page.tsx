import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Copy, Eye, Loader2, Pencil, Plus } from "lucide-react";

import { useHasRole } from "@/components/auth-provider";
import { DesignThumbnail } from "@/components/design-thumbnail";
import { RowMoreMenu } from "@/components/list-row";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ListSkeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { toast } from "@/components/ui/use-toast";
import {
  ApiError,
  createTemplate,
  deleteTemplate,
  listNewsletters,
  listTemplates,
  type Newsletter,
  type Template,
} from "@/lib/api";
import { DEFAULT_DESIGN_SETTINGS, type DesignSettings, withDesignDefaults } from "@/lib/design";

function NewDesignDialog() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const { template } = await createTemplate({ name, settings: DEFAULT_DESIGN_SETTINGS });
      navigate(`/designs/${template.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't create the design.");
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setName("");
        setError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus />
          New design
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New design</DialogTitle>
          <DialogDescription>It starts as a copy of the Default design, ready to change.</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="new-design-name">Name</Label>
            <Input
              id="new-design-name"
              placeholder="Plex dark"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={submitting}
            />
          </div>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="submit" disabled={submitting || !name.trim()}>
              {submitting ? <Loader2 className="animate-spin" /> : null}
              Create and edit
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// A design on the Designs page (#498): a drawing of its email's top, who
// uses it, and one main action, with the rest under More.
function DesignCard({
  name,
  badge,
  thumbnail,
  usedBy,
  usedByNote,
  main,
  more,
}: {
  name: string;
  badge?: string;
  thumbnail: ReactNode;
  usedBy: string[];
  usedByNote?: string;
  main: ReactNode;
  more?: ReactNode;
}) {
  const count = usedBy.length;
  return (
    <li className="flex flex-col overflow-hidden rounded-lg border border-border bg-card">
      {thumbnail}
      <div className="flex flex-1 flex-col gap-1 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-medium">{name}</p>
          {badge ? <Badge variant="neutral">{badge}</Badge> : null}
        </div>
        <p className="text-sm text-muted-foreground" title={count > 0 ? usedBy.join(", ") : undefined}>
          {count === 0 ? "Not used by any newsletter" : `Used by ${count === 1 ? usedBy[0] : `${count} newsletters`}`}
          {usedByNote ? `. ${usedByNote}` : ""}
        </p>
        <div className="mt-auto flex items-center gap-1 pt-3">
          {main}
          <span className="ml-auto">{more}</span>
        </div>
      </div>
    </li>
  );
}

export function DesignsPage() {
  const navigate = useNavigate();
  // Viewers can open and preview designs, but not add, copy, or delete them.
  const canEdit = useHasRole("editor");
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [duplicating, setDuplicating] = useState<string | null>(null);
  const [newsletters, setNewsletters] = useState<Newsletter[]>([]);

  useEffect(() => {
    listTemplates()
      .then(({ templates: loaded }) => setTemplates(loaded))
      .catch((err) => setLoadError(err instanceof ApiError ? err.message : "Couldn't load designs."));
    // Only for showing which newsletters use each design; the list still
    // works without it.
    listNewsletters()
      .then(({ newsletters: loaded }) => setNewsletters(loaded))
      .catch(() => setNewsletters([]));
  }, []);

  function usersOf(template: Template): string[] {
    return newsletters.filter((n) => n.templateId === template.id).map((n) => n.name);
  }

  async function duplicate(key: string, name: string, settings: DesignSettings, source?: Template) {
    setDuplicating(key);
    try {
      const { template } = await createTemplate(
        source?.mode === "code"
          ? { name, mode: "code", settings, compiledMjml: source.compiledMjml ?? "" }
          : { name, settings },
      );
      navigate(`/designs/${template.id}`);
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Couldn't duplicate the design",
        description: err instanceof ApiError ? err.message : undefined,
      });
      setDuplicating(null);
    }
  }

  function remove(template: Template) {
    return deleteTemplate(template.id)
      .then(() => {
        setTemplates((prev) => (prev ?? []).filter((t) => t.id !== template.id));
        toast({ variant: "success", title: "Design deleted", description: template.name });
      })
      .catch((err) => {
        toast({
          variant: "destructive",
          title: "Couldn't delete the design",
          description: err instanceof ApiError ? err.message : undefined,
        });
        throw err;
      });
  }

  const designs = templates ?? [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Designs"
        description="How your newsletters look and read: colours, font, layout, the intro and buttons, and how items are grouped. Newsletters use the Default design until you pick another."
        actions={templates && canEdit ? <NewDesignDialog /> : null}
      />

      {loadError ? (
        <p role="alert" className="text-sm text-destructive">
          {loadError}
        </p>
      ) : null}

      {templates === null && !loadError ? (
        <ListSkeleton label="Loading designs..." />
      ) : null}

      {templates ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Designs">
          <DesignCard
            name="Default"
            badge="Built in"
            thumbnail={<DesignThumbnail settings={DEFAULT_DESIGN_SETTINGS} />}
            usedBy={newsletters.filter((n) => !n.templateId).map((n) => n.name)}
            usedByNote="Any newsletter without its own design uses it."
            main={
              !canEdit ? null : (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={duplicating !== null}
                  onClick={() => void duplicate("default", "My design", DEFAULT_DESIGN_SETTINGS)}
                  aria-label="Duplicate Default to edit"
                >
                  {duplicating === "default" ? <Loader2 className="animate-spin" /> : <Copy />}
                  Duplicate to edit
                </Button>
              )
            }
          />
          {designs.map((template) => {
            const settings = withDesignDefaults(template.settings);
            const usedBy = usersOf(template);
            return (
              <DesignCard
                key={template.id}
                name={template.name}
                badge={template.mode === "code" ? "Code" : undefined}
                thumbnail={<DesignThumbnail settings={settings} code={template.mode === "code"} />}
                usedBy={usedBy}
                main={
                  <Button variant="outline" size="sm" asChild>
                    <Link to={`/designs/${template.id}`} aria-label={`${canEdit ? "Edit" : "View"} ${template.name}`}>
                      {canEdit ? <Pencil /> : <Eye />}
                      {canEdit ? "Edit" : "View"}
                    </Link>
                  </Button>
                }
                more={
                  !canEdit ? null : (
                    <RowMoreMenu
                      name={template.name}
                      actions={[
                        {
                          label: "Duplicate",
                          icon: Copy,
                          disabled: duplicating !== null,
                          onSelect: () => void duplicate(template.id, `${template.name} (copy)`, settings, template),
                        },
                      ]}
                      remove={{
                        label: `Delete ${template.name}`,
                        noun: "design",
                        consequence:
                          usedBy.length > 0
                            ? `${usedBy.length === 1 ? `${usedBy[0]} will use Default.` : `Its ${usedBy.length} newsletters (${usedBy.join(", ")}) will use Default.`}`
                            : undefined,
                        onConfirm: () => remove(template),
                      }}
                    />
                  )
                }
              />
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
