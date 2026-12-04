import { useState } from "react";
import { Check, Copy } from "lucide-react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/use-toast";
import { copyText } from "@/lib/clipboard";

/** A shell command with a copy button (Backups' restore steps, the update dialog). */
export function CommandBox({ command }: { command: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await copyText(command);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({
        variant: "destructive",
        title: "Couldn't copy",
        description: "Select the command and copy it instead.",
      });
    }
  }
  return (
    <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 py-1 pl-3 pr-1">
      <code className="min-w-0 flex-1 break-all py-1 font-mono text-xs">{command}</code>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-7 shrink-0"
        onClick={() => void copy()}
        aria-label={`Copy: ${command}`}
        title="Copy"
      >
        {copied ? <Check /> : <Copy />}
      </Button>
    </div>
  );
}
