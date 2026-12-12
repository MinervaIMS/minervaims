import { useMemo, useState } from 'react';
import { Seo } from '@/components/shared/Seo';
import { LegalLayout, LegalSectionBlock, type LegalSection } from '@/components/shared';
import { STATUTE_ARTICLES, STATUTE_COPY, STATUTE_HERO, type StatuteBlock } from '@/lib/statute-content';

type Lang = 'it' | 'en';

const pad = (n: number) => String(n).padStart(2, '0');

// The preamble, the note on the binding language and the page's heading are
// beside the articles in src/lib/statute-content.ts (moved there in Step 133,
// word for word), so the copy of the page the build writes for readers
// without JavaScript reads the same text.
const COPY = STATUTE_COPY;
const HERO = STATUTE_HERO;

function renderBlock(block: StatuteBlock, i: number) {
  if (typeof block === 'string') {
    return <p key={i}>{block}</p>;
  }
  return (
    <div key={i} className="lp-table-scroll">
      <table>
        <thead>
          <tr>
            <th>{block.header[0]}</th>
            <th>{block.header[1]}</th>
          </tr>
        </thead>
        <tbody>
          {block.rows.map(([a, b], r) => (
            <tr key={r}>
              <td>{a}</td>
              <td>{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const Statute = () => {
  const [lang, setLang] = useState<Lang>('en');
  const copy = COPY[lang];

  const sections: LegalSection[] = useMemo(
    () => STATUTE_ARTICLES.map((a) => ({
      id: `art-${a.n}`,
      title: lang === 'it' ? a.titleIt : a.titleEn,
    })),
    [lang],
  );

  return (
    <>
      <Seo page="/statute" />
      <LegalLayout
        title={HERO.title}
        description={HERO.description}
        lastUpdated={copy.lastUpdated}
        currentId="statute"
        sections={sections}
        languageToggle={
          <>
            <span className="lp-lang-label">{copy.langLabel}</span>
            <div className="lp-lang-seg" role="group" aria-label="Statute language">
              <button
                type="button"
                className={lang === 'it' ? 'active' : ''}
                aria-pressed={lang === 'it'}
                onClick={() => setLang('it')}
              >
                Italiano
              </button>
              <button
                type="button"
                className={lang === 'en' ? 'active' : ''}
                aria-pressed={lang === 'en'}
                onClick={() => setLang('en')}
              >
                English
              </button>
            </div>
          </>
        }
      >
        {/* Preamble + binding-language notice (not numbered as an article). */}
        <div className="lp-preamble" id="preamble" lang={lang}>
          <p className="lead">{copy.preamble}</p>
          <aside className="lp-notice" aria-label={copy.noticeLabel}>
            <span className="label">{copy.noticeLabel}</span>
            <p>{copy.bindingNote}</p>
          </aside>
        </div>

        {STATUTE_ARTICLES.map((a) => {
          const title = lang === 'it' ? a.titleIt : a.titleEn;
          const body = lang === 'it' ? a.bodyIt : a.bodyEn;
          return (
            <LegalSectionBlock
              key={a.n}
              id={`art-${a.n}`}
              number={pad(a.n)}
              title={`Art. ${a.n}. ${title}`}
              wide={a.n === 14}
              lang={lang}
            >
              {body.map((block, i) => renderBlock(block, i))}
            </LegalSectionBlock>
          );
        })}
      </LegalLayout>
    </>
  );
};

export default Statute;
