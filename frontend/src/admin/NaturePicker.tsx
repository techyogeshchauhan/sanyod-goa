import { DOSHAS, GUNAS } from '@shared/constants';
import type { Nature } from '@shared/types/course';
import { Field } from './form';

export const NATURE_LABEL: Record<Nature, string> = { vata: 'Vata', pitta: 'Pitta', kapha: 'Kapha', sattva: 'Sattva', rajas: 'Rajas', tamas: 'Tamas' };
const TESTS = [
  { label: 'Physical Test', natures: DOSHAS },
  { label: 'Emotional Test', natures: GUNAS },
] as const;

/** Results of the personality test that suggest a course or a lesson. */
export function NaturePicker({ value, onChange, what, error }: { value: Nature[]; onChange: (v: Nature[]) => void; what: 'course' | 'lesson'; error?: string }) {
  return (
    <Field
      className="col-12"
      group
      label="Recommended for"
      hint={`Visitors with one of these results in the Personality Test see this ${what} below their result. Nothing ticked: it is not suggested.`}
      error={error}
    >
      {TESTS.map((test) => (
        <div key={test.label} className="nature-row" role="group" aria-label={test.label}>
          <span className="text-muted small">{test.label}</span>
          {test.natures.map((n) => (
            <label key={n} className="form-check mb-0">
              <input
                className="form-check-input"
                type="checkbox"
                checked={value.includes(n)}
                onChange={(e) => onChange(e.target.checked ? [...value, n] : value.filter((x) => x !== n))}
              />
              {NATURE_LABEL[n]}
            </label>
          ))}
        </div>
      ))}
    </Field>
  );
}
