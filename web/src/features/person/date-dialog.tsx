import {
  CONTACT_DATE_TYPES,
  CONTACT_LIMITS,
  type ContactDate,
} from '@ismou-workspace/contacts-contracts';
import { useFormatLocale } from '@ismou-workspace/translations/react';
import { Button, Dialog, Field, Select } from '@ismou-workspace/ui';
import { type FormEvent, useId, useState } from 'react';
import { useMessages } from '../../translations';
import { dateWords } from '../contacts/contact-words';
import { kindChoices } from './list-edits';

export type DateKind = 'birthday' | ContactDate['type'];

export interface DateValue {
  /** `YYYY-MM-DD`, or `--MM-DD` without a year. */
  date: string;
  type: DateKind;
  label: string | null;
}

const two = (value: number) => String(value).padStart(2, '0');

/** A date written from its parts, or what is wrong with them. */
export function writtenDate(
  day: string,
  month: number,
  year: string,
): { date: string } | { problem: 'date' | 'year' } {
  const written = year.trim();
  if (written && !/^\d{4}$/.test(written)) return { problem: 'year' };
  const d = Number(day);
  // 2000 is a leap year: February 29th is a date without one.
  const probe = new Date(Date.UTC(written ? Number(written) : 2000, month - 1, d));
  if (!Number.isInteger(d) || d < 1 || probe.getUTCMonth() !== month - 1) {
    return { problem: 'date' };
  }
  return { date: `${written || '-'}-${two(month)}-${two(d)}` };
}

/** The birthday or another date: day, month, and the year when it is known. */
export function DateDialog({
  value,
  birthday,
  onSave,
  onRemove,
  onClose,
}: {
  /** The one being edited; none to add. */
  value?: DateValue;
  /** The person's birthday, which a new one replaces. */
  birthday: string | null;
  onSave: (value: DateValue) => void;
  onRemove?: () => void;
  onClose: () => void;
}) {
  const t = useMessages();
  const locale = useFormatLocale();
  const [type, setType] = useState<DateKind>(
    value?.type ?? (birthday ? 'anniversary' : 'birthday'),
  );
  const [label, setLabel] = useState(value?.label ?? '');
  const match = value && /^(?:(\d{4})|-)-(\d{2})-(\d{2})$/.exec(value.date);
  const [day, setDay] = useState(match ? String(Number(match[3])) : '');
  const [month, setMonth] = useState(match ? Number(match[2]) : 1);
  const [year, setYear] = useState(match?.[1] ?? '');
  const [problem, setProblem] = useState<'date' | 'year'>();
  const form = useId();
  const months = Array.from({ length: 12 }, (_, index) => ({
    value: String(index + 1),
    label: new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
      new Date(Date.UTC(2000, index, 1)),
    ),
  }));
  const replaces = type === 'birthday' && value?.type !== 'birthday' && birthday;

  function submit(event: FormEvent) {
    event.preventDefault();
    const written = writtenDate(day, month, year);
    if ('problem' in written) return setProblem(written.problem);
    onSave({ date: written.date, type, label: type === 'custom' ? label.trim() || null : null });
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={value ? t.date.edit : t.date.add}
      actions={
        <>
          {onRemove ? (
            <Button variant="danger" onClick={onRemove}>
              {t.common.remove}
            </Button>
          ) : null}
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button variant="ink" type="submit" form={form}>
            {value ? t.common.save : t.common.add}
          </Button>
        </>
      }
    >
      <form id={form} onSubmit={submit} className="grid gap-4">
        <Select
          label={t.date.type}
          help={replaces ? t.date.replaces(dateWords(replaces, locale)) : undefined}
          value={type}
          options={kindChoices(
            ['birthday', ...CONTACT_DATE_TYPES] as const,
            t.kinds.dates,
            t.kinds.custom,
          )}
          onChange={setType}
        />
        {type === 'custom' && (
          <Field
            label={t.kinds.dates.custom}
            maxLength={CONTACT_LIMITS.label}
            value={label}
            onChange={(event) => setLabel(event.target.value)}
          />
        )}
        <div className="grid grid-cols-2 gap-4">
          <Field
            label={t.date.day}
            inputMode="numeric"
            autoFocus
            value={day}
            error={problem === 'date' ? t.errors.date : undefined}
            onChange={(event) => {
              setDay(event.target.value);
              setProblem(undefined);
            }}
          />
          <Select
            label={t.date.month}
            value={String(month)}
            options={months}
            onChange={(next) => {
              setMonth(Number(next));
              setProblem(undefined);
            }}
          />
        </div>
        <Field
          label={t.date.year}
          inputMode="numeric"
          value={year}
          error={problem === 'year' ? t.errors.year : undefined}
          onChange={(event) => {
            setYear(event.target.value);
            setProblem(undefined);
          }}
        />
      </form>
    </Dialog>
  );
}
