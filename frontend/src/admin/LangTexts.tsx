import { useState, type ReactNode } from 'react';
import { joinLanguages, LANGS, splitLanguages, type Lang, type Translations } from '@shared/utils/i18n';

const NAME: Record<Lang, string> = { hi: 'हिन्दी', en: 'English' };

/**
 * Hindi and English texts of an admin form. `base` holds the record's plain fields; the first one is
 * the title, which must be filled in at least one language.
 */
export function useLangTexts<F extends string>(base: Record<F, string>, saved?: Translations | null, startLang?: Lang) {
  const [texts, setTexts] = useState(() => splitLanguages(base, saved as Translations<F> | null | undefined));
  const title = Object.keys(base)[0] as F;
  const [lang, setLang] = useState<Lang>(() => startLang ?? (texts.hi[title] && !texts.en[title] ? 'hi' : 'en'));
  const other: Lang = lang === 'hi' ? 'en' : 'hi';
  const joined = joinLanguages(texts);
  return {
    lang,
    setLang: (l: Lang) => setLang(l),
    /** Plain title, for messages. */
    title: joined.base[title],
    missingTitle: (l: Lang) => !texts[l][title].trim(),
    /** Props of the input for a field, in the language of the open tab. */
    input: (field: F, example?: string) => ({
      lang,
      value: texts[lang][field],
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { value } = e.target;
        setTexts((s) => ({ ...s, [lang]: { ...s[lang], [field]: value } }));
      },
      // What visitors see while this language is empty.
      placeholder: texts[other][field].trim().slice(0, 200) || example,
    }),
    /** Form fields to send: the plain fields and `i18n`. */
    base: joined.base,
    i18n: joined.i18n,
  };
}

/** Switches a form between its Hindi and English texts. The other fields are shared by both. */
export function LangTabs({ texts }: { texts: Pick<ReturnType<typeof useLangTexts<string>>, 'lang' | 'setLang' | 'missingTitle'> }): ReactNode {
  return (
    <div className="lang-tabs mb-3">
      <div className="btn-group" role="tablist" aria-label="Language of the texts">
        {LANGS.map((l) => (
          <button key={l} type="button" role="tab" aria-selected={texts.lang === l} className={`btn btn-sm ${texts.lang === l ? 'btn-admin' : 'btn-outline-secondary'}`} onClick={() => texts.setLang(l)}>
            {NAME[l]}
            {texts.missingTitle(l) && <span className="badge bg-warning text-dark ms-2">missing</span>}
          </button>
        ))}
      </div>
      <span className="small text-muted ms-3">
        Fields marked <i className="fas fa-language"></i> have a Hindi and an English text. If one is empty, visitors see the other.
      </span>
    </div>
  );
}

/** Marks a label whose field has two languages. */
export function LangMark() {
  return <i className="fas fa-language text-muted ms-1" title="Hindi and English" aria-label="Hindi and English"></i>;
}
