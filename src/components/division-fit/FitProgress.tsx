// =====================================================================
// THE PROGRESS BAR (Step 119): one continuous bar across all the
// questions, filling smoothly as the reader answers, with "Question 3 of
// 7" under it. The question being answered counts as half done, so the
// bar always shows a little of the way ahead; when the test needs one
// question fewer, it simply glides further. A soft light passes along the
// filled part now and then. Only transform moves (index.css, Step 119
// block), and nothing moves under reduced motion.
// =====================================================================

interface Props {
  /** The question on screen, from 1; past the last when the test is over. */
  index: number;
  total: number;
}

/** How much of the bar is filled, from 0 to 1. */
export function fitProgressFill(index: number, total: number): number {
  if (total <= 0) return 0;
  if (index > total) return 1;
  return Math.min(1, Math.max(0, (index - 0.5) / total));
}

export function FitProgress({ index, total }: Props) {
  const done = index > total;
  const fill = fitProgressFill(index, total);
  return (
    <div data-fit-progress={`${Math.min(index, total)}/${total}`}>
      <div
        role="progressbar"
        aria-label="Your progress"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done ? total : index - 1}
        aria-valuetext={done ? 'All questions answered' : `Question ${index} of ${total}`}
        className="df-track"
      >
        <span className="df-track__fill" style={{ transform: `translate3d(${((fill - 1) * 100).toFixed(2)}%, 0, 0)` }}>
          <span className="df-track__sheen" aria-hidden="true" />
        </span>
      </div>
      {!done && (
        <p className="mt-2.5 font-body text-xs text-accent" aria-hidden="true">
          Question {index} of {total}
        </p>
      )}
    </div>
  );
}
