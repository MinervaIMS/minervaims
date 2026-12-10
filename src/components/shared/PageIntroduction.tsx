import type React from 'react';
interface PageIntroductionProps {
  title: string;
  description?: string;
  backgroundImage?: string;
  transparentBackground?: boolean;
  /**
   * 'light' for a hero on a light ground (a report's page, Step 105): the
   * title in the accent colour, with no shadow. 'dark', the default, is
   * the white title over a picture that every other page uses.
   */
  tone?: 'dark' | 'light';
  /** Drawn to the right of the title on a computer (a report's seal, Step 110). */
  aside?: React.ReactNode;
  /** A shorter band (a report's page, Step 127): less height above and below the title. */
  compact?: boolean;
}

export function PageIntroduction({
  title,
  description,
  backgroundImage,
  transparentBackground = false,
  tone = 'dark',
  aside,
  compact = false,
}: PageIntroductionProps) {
  const light = tone === 'light';
  return (
    <section className={`relative flex items-center ${compact ? 'min-h-[180px] md:min-h-[260px]' : 'min-h-[320px] md:min-h-[380px]'}`}>
      {!transparentBackground && (
        <>
          {backgroundImage ? (
            <>
              <div
                className="absolute inset-0 bg-cover bg-center"
                style={{ backgroundImage: `url(${backgroundImage})` }}
              />
              <div className="absolute inset-0 page-intro-overlay" />
            </>
          ) : (
            <div className="absolute inset-0 bg-muted" />
          )}
        </>
      )}

      <div className={`container relative z-10 ${compact ? 'pt-6 pb-8 md:pt-8 md:pb-12' : 'py-12 md:py-16'} ${aside ? 'lg:flex lg:items-center lg:justify-between lg:gap-14' : ''}`}>
        <div className={aside ? 'min-w-0 lg:flex-1' : undefined}>
          <h1 className={`font-serif text-[2.5rem] sm:text-hero md:text-[4.5rem] mb-4 text-balance ${light ? 'text-accent' : 'text-background drop-shadow-[0_6px_16px_rgba(0,0,0,1)]'}`}>{title}</h1>
          {description && <p className={`font-body text-body-lg md:text-xl max-w-2xl ${light ? 'text-muted-foreground' : 'text-background/90 drop-shadow-[0_4px_12px_rgba(0,0,0,1)]'}`}>{description}</p>}
        </div>
        {aside}
      </div>
    </section>
  );
}
