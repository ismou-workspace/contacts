import {
  CONTACT_ADDRESS_TYPES,
  CONTACT_LIMITS,
  type ContactAddress,
} from '@ismou-workspace/contacts-contracts';
import { Button, Dialog, Field, More, Select } from '@ismou-workspace/ui';
import { type FormEvent, useId, useState } from 'react';
import { useMessages } from '../../translations';
import { kindChoices } from './list-edits';

const PARTS = [
  'street',
  'postalCode',
  'city',
  'region',
  'country',
  'neighborhood',
  'poBox',
] as const;
type Part = (typeof PARTS)[number];
const FOLDED: readonly Part[] = ['region', 'country', 'neighborhood', 'poBox'];

export type AddressValue = Record<Part, string> & {
  type: ContactAddress['type'];
  label: string | null;
};

export function addressValue(address?: ContactAddress): AddressValue {
  return {
    street: address?.street ?? '',
    postalCode: address?.postalCode ?? '',
    city: address?.city ?? '',
    region: address?.region ?? '',
    country: address?.country ?? '',
    neighborhood: address?.neighborhood ?? '',
    poBox: address?.poBox ?? '',
    type: address?.type ?? 'home',
    label: address?.label ?? null,
  };
}

/** One address, in its parts. */
export function AddressDialog({
  address,
  onSave,
  onRemove,
  onClose,
}: {
  /** The one being edited; none to add. */
  address?: ContactAddress;
  onSave: (address: AddressValue) => void;
  onRemove?: () => void;
  onClose: () => void;
}) {
  const t = useMessages();
  const [value, setValue] = useState(() => addressValue(address));
  const [error, setError] = useState<{ part: Part; text: string }>();
  const form = useId();

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = Object.fromEntries(PARTS.map((part) => [part, value[part].trim()])) as Record<
      Part,
      string
    >;
    for (const part of PARTS) {
      const max = CONTACT_LIMITS[part];
      if (trimmed[part].length > max) return setError({ part, text: t.errors.length(max) });
    }
    // A PO box alone is enough for one that had no city.
    const boxOnly = address && !address.city && trimmed.poBox;
    if (!trimmed.city && !boxOnly) return setError({ part: 'city', text: t.errors.city });
    onSave({ ...value, ...trimmed });
  }

  const labels: Record<Part, string> = {
    street: t.address.street,
    postalCode: t.address.postalCode,
    city: t.address.city,
    region: t.address.region,
    country: t.address.country,
    neighborhood: t.address.neighborhood,
    poBox: t.address.poBox,
  };
  const field = (part: Part, autoFocus = false) => (
    <Field
      label={labels[part]}
      value={value[part]}
      autoFocus={autoFocus}
      error={error?.part === part ? error.text : undefined}
      onChange={(event) => {
        setValue({ ...value, [part]: event.target.value });
        setError(undefined);
      }}
    />
  );

  return (
    <Dialog
      open
      onClose={onClose}
      title={address ? t.address.edit : t.address.add}
      actions={
        <>
          {onRemove ? (
            <Button variant="danger" onClick={onRemove}>
              {t.common.remove}
            </Button>
          ) : null}
          {onRemove ? null : <Button onClick={onClose}>{t.common.cancel}</Button>}
          <Button variant="ink" type="submit" form={form}>
            {address ? t.common.save : t.common.add}
          </Button>
        </>
      }
    >
      <form id={form} onSubmit={submit} className="grid gap-4">
        <Select
          label={t.address.type}
          value={value.type}
          options={kindChoices(CONTACT_ADDRESS_TYPES, t.kinds.addresses, t.kinds.custom)}
          onChange={(type) => setValue({ ...value, type })}
        />
        {value.type === 'custom' && (
          <Field
            label={t.kinds.addresses.custom}
            maxLength={CONTACT_LIMITS.label}
            value={value.label ?? ''}
            onChange={(event) => setValue({ ...value, label: event.target.value })}
          />
        )}
        {field('street', true)}
        <div className="grid grid-cols-2 gap-4 phone:grid-cols-1">
          {field('postalCode')}
          {field('city')}
        </div>
        <More
          label={t.address.more}
          open={(error && FOLDED.includes(error.part)) || FOLDED.some((part) => value[part])}
        >
          <div className="grid grid-cols-2 gap-4 phone:grid-cols-1">
            {field('region')}
            {field('country')}
            {field('neighborhood')}
            {field('poBox')}
          </div>
        </More>
      </form>
    </Dialog>
  );
}
