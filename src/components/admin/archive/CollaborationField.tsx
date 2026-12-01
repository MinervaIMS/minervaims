import { useEffect, useId, useState } from 'react';
import { Handshake } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { COLLABORATION_MAX } from '@/lib/report-meta';
import { listPublishedPartners } from '@/lib/partnerships-api';

// =====================================================================
// WRITTEN WITH ANOTHER SOCIETY (Step 115), in Upload Report and in the
// archive's Edit window.
// ---------------------------------------------------------------------
// A switch, and the other society's name when it is on. The name is typed
// (the student associations on the Partnerships page are offered as you
// type, nothing more): a report is never tied to Website > Partnerships
// here. The report's page then says "In collaboration with <society>",
// and its citation names both societies. Off, the name is cleared, so a
// report of the Society alone stays exactly as it was.
// =====================================================================

interface Props {
  value: string | null;
  onChange: (next: string | null) => void;
}

export function CollaborationField({ value, onChange }: Props) {
  const id = useId();
  const [on, setOn] = useState(!!value);
  const [suggestions, setSuggestions] = useState<string[]>([]);

  // A report opened for editing turns the switch on when it has a society.
  useEffect(() => { if (value) setOn(true); }, [value]);

  useEffect(() => {
    let alive = true;
    listPublishedPartners().then((list) => {
      if (alive) setSuggestions(list.filter((p) => p.category === 'association').map((p) => p.name));
    });
    return () => { alive = false; };
  }, []);

  return (
    <div className="rounded-lg border border-separator p-4 font-body" data-collaboration-field>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <Handshake className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
          <div className="min-w-0">
            <Label htmlFor={`${id}-switch`} className="text-sm font-medium text-foreground">Written with another society</Label>
            <p className="mt-0.5 text-sm text-muted-foreground">
              For a joint report: the report&apos;s page says who it was written with, and its citation names both societies.
            </p>
          </div>
        </div>
        <Switch
          id={`${id}-switch`}
          checked={on}
          onCheckedChange={(next) => { setOn(next); if (!next) onChange(null); }}
        />
      </div>
      {on && (
        <div className="mt-3 space-y-1">
          <Label htmlFor={`${id}-name`} className="text-xs uppercase tracking-wider text-muted-foreground">The other society</Label>
          <Input
            id={`${id}-name`}
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value ? e.target.value : null)}
            placeholder="Its full name, as it should appear on the report's page"
            maxLength={COLLABORATION_MAX}
            list={suggestions.length ? `${id}-list` : undefined}
            autoComplete="off"
          />
          {suggestions.length > 0 && (
            <datalist id={`${id}-list`}>
              {suggestions.map((n) => <option key={n} value={n} />)}
            </datalist>
          )}
          <p className="text-xs text-muted-foreground">Add its members below, under Authors, with From another society.</p>
        </div>
      )}
    </div>
  );
}

export default CollaborationField;
