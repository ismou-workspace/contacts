import { describe, expect, it } from 'vitest';
import { validateContactInput } from '../../../src/features/contacts/contact-form-values';
import { en } from '../../../src/translations/en';

describe('validateContactInput', () => {
  it('requires a first name', () => {
    const result = validateContactInput({ firstName: '   ' }, en.contacts.validation);

    expect(result).toEqual({
      success: false,
      fieldErrors: { firstName: 'Enter a first name of at most 100 characters.' },
    });
  });

  it('says which list holds an invalid value', () => {
    const result = validateContactInput(
      { firstName: 'Grace', emails: [{ address: 'grace@', type: 'work' }] },
      en.contacts.validation,
    );

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.fieldErrors).toEqual({ emails: 'Enter a valid email address.' });
  });
});
