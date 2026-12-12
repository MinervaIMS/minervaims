import { Link } from 'react-router-dom';
import ScrollStack, { ScrollStackItem } from './ScrollStack';
import { Division, divisionLabels } from '@/lib/types';
import equityBgAsset from '@/assets/MIMS_Equity_Research.webp.asset.json';
import investmentBgAsset from '@/assets/mims-investment-research.webp.asset.json';
import macroBgAsset from '@/assets/MIMS_Macro_Research.webp.asset.json';
import portfolioBgAsset from '@/assets/MIMS_Portfolio_Management.webp.asset.json';
import quantBgAsset from '@/assets/mims-quant-research.webp.asset.json';
import { assetSrcSet, sizedAsset } from '@/lib/asset-image';
import { HOME, HOME_DIVISIONS } from '@/lib/pages-content/home';

interface DivisionCard {
  division: Division;
  background: string;
  description: string;
}

// What each card says is in src/lib/pages-content/home.ts (Step 133), which the
// copy of the homepage for readers without JavaScript reads as well.
const BACKGROUNDS: Record<Division, string> = {
  equity: equityBgAsset.url,
  investment: investmentBgAsset.url,
  macro: macroBgAsset.url,
  portfolio: portfolioBgAsset.url,
  quant: quantBgAsset.url,
} as Record<Division, string>;

const cards: DivisionCard[] = HOME_DIVISIONS.map((c) => ({
  division: c.division as Division,
  background: BACKGROUNDS[c.division as Division],
  description: c.description,
}));

const DivisionScrollStack = () => {
  return (
    <ScrollStack title="Our Divisions">
      {cards.map(({ division, background, description }) => (
        <ScrollStackItem key={division}>
          <article className="relative h-full w-full">
            {/* THE SAME PHOTOGRAPH, AT THE SAME RESOLUTION, IN AVIF OR WEBP
                (Step 102). The originals are 1920x900 PNGs of 0.5 to 3 MB;
                the host serves them in a modern format at a fraction of the
                weight (lib/asset-image.ts). A computer at 1x gets the 1280px
                one, the card being 1232px wide there; everything else, and a
                phone's portrait card in particular, which `object-cover`
                fills by its height and so draws the picture some 1130px
                wide, gets the full 1920. */}
            <img
              src={sizedAsset(background, 1920)}
              srcSet={assetSrcSet(background, [1280, 1920])}
              sizes="(min-width: 768px) 1232px, 1130px"
              width={1920}
              height={900}
              alt={`${divisionLabels[division]} background`}
              className="absolute inset-0 h-full w-full object-cover"
              loading="lazy"
              decoding="async"
            />
            {/* THE SHADE IS DRAWN FOR THE SHAPE IT SITS ON, and the two
                shapes are different. A wide card puts the title and the
                description in the top-left corner, so the shade runs on the
                diagonal; a phone's card is a portrait with the text across
                its whole upper half, so the shade runs top to bottom and
                keeps far more density where the words are. Both are a good
                deal darker than they were: at these text sizes over a
                photograph, legibility is worth more than the last of the
                image. */}
            <div
              aria-hidden="true"
              className="absolute inset-0 md:hidden"
              style={{
                background:
                  'linear-gradient(168deg, rgba(0,0,0,0.94) 0%, rgba(0,0,0,0.86) 32%, rgba(0,0,0,0.62) 58%, rgba(0,0,0,0.34) 80%, rgba(0,0,0,0.2) 100%)',
              }}
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 hidden md:block"
              style={{
                background:
                  'linear-gradient(135deg, rgba(0,0,0,0.94) 0%, rgba(0,0,0,0.82) 35%, rgba(0,0,0,0.54) 65%, rgba(0,0,0,0.24) 88%, rgba(0,0,0,0.06) 100%)',
              }}
            />
            <div className="relative z-10 flex h-full flex-col justify-between p-6 pr-10 md:p-14 md:pr-14">
              <div className="max-w-xl">
                <h3 className="font-serif text-2xl sm:text-3xl md:text-5xl text-white mb-3 md:mb-6 drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]">
                  {divisionLabels[division]}
                </h3>
                <p className="font-body text-body md:text-body-lg text-white/90 leading-relaxed max-w-lg drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)]">
                  {description}
                </p>
              </div>
              <div className="flex justify-end">
                <Link
                  to={`/divisions/${division}`}
                  className="inline-block bg-background text-foreground font-serif text-base md:text-lg px-6 py-3 md:px-10 md:py-4 hover:opacity-90 transition-opacity"
                >
                  {HOME.divisionLink}
                </Link>
              </div>
            </div>

          </article>
        </ScrollStackItem>
      ))}
    </ScrollStack>
  );
};

export default DivisionScrollStack;
