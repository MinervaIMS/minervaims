import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';
import { Check } from 'lucide-react';

// =====================================================================
// THE ANSWERS AS CARDS (Step 118). Each option is one light card, the
// whole card the radio button: tap it, click it, or press its number.
// The chosen card takes the accent and its round tick fills in. The cards rise
// in one after another when a question appears, and only transform and
// opacity move, so a phone keeps up.
// =====================================================================

export interface FitCardOption { id: string; text: string }

interface Props {
  options: FitCardOption[];
  value: string;
  onChange: (id: string) => void;
  labelledBy: string;
  disabled?: boolean;
}

export function FitOptions({ options, value, onChange, labelledBy, disabled }: Props) {
  return (
    <RadioGroupPrimitive.Root
      value={value}
      onValueChange={onChange}
      aria-labelledby={labelledBy}
      disabled={disabled}
      className="grid gap-2.5"
      data-fit-options
    >
      {options.map((o, i) => {
        const on = value === o.id;
        return (
          <RadioGroupPrimitive.Item
            key={o.id}
            value={o.id}
            data-fit-option={i + 1}
            style={{ animationDelay: `${40 + i * 45}ms` }}
            className={`df-option df-rise group flex w-full items-center gap-3.5 border px-4 py-3.5 text-left font-body text-[15px] leading-snug text-foreground outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:cursor-wait sm:gap-4 sm:px-5 sm:py-4 sm:text-base ${
              on ? 'border-accent bg-accent/[0.045]' : 'border-separator/80 bg-background'
            }`}
          >
            <span
              aria-hidden="true"
              className={`w-4 flex-none text-center font-body text-sm tabular-nums transition-colors duration-150 ${on ? 'text-accent' : 'text-muted-foreground/70 group-hover:text-accent/70'}`}
            >
              {i + 1}
            </span>
            <span className="min-w-0 flex-1">{o.text}</span>
            <span
              aria-hidden="true"
              className={`flex h-5 w-5 flex-none items-center justify-center rounded-full transition-colors duration-150 ${on ? 'bg-accent text-accent-foreground' : 'border border-separator'}`}
            >
              {on && <Check key={o.id} className="df-pop h-3 w-3" strokeWidth={3} />}
            </span>
          </RadioGroupPrimitive.Item>
        );
      })}
    </RadioGroupPrimitive.Root>
  );
}
