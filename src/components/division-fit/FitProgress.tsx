// =====================================================================
// THE PROGRESS BAR (Step 118): one segment for each question, filled as
// the reader answers, with "Question 3 of 7" under it. The segment being
// answered is part filled; when the test needs one question fewer, the
// bar simply has one segment fewer and jumps ahead. Only transform moves.
// =====================================================================

interface Props {
  /** The question on screen, from 1; past the last when the test is over. */
  index: number;
  total: number;
}

export function FitProgress({ index, total }: Props) {
  const done = index > total;
  return (
    <div data-fit-progress={`${Math.min(index, total)}/${total}`}>
      <div
        role="progressbar"
        aria-label="Your progress"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done ? total : index - 1}
        aria-valuetext={done ? 'All questions answered' : `Question ${index} of ${total}`}
        className="flex gap-1.5"
      >
        {Array.from({ length: total }, (_, i) => {
          const fill = i < index - 1 ? 1 : i === index - 1 ? 0.35 : 0;
          return (
            <span key={i} className="h-1.5 flex-1 overflow-hidden bg-separator/70">
              <span className="df-fill block h-full w-full bg-accent" style={{ transform: `scaleX(${fill})` }} />
            </span>
          );
        })}
      </div>
      <p className="mt-2.5 font-body text-xs text-accent" aria-hidden="true">
        {done ? 'All done, thank you' : `Question ${index} of ${total}`}
      </p>
    </div>
  );
}
