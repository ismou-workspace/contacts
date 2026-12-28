/*
 * How the kinds of a contact's values are written in vCard. What `TYPE` can't say is a grouped
 * line with an `X-ABLabel`, as phones' address books write it: `_$!<Spouse>!$_` for a kind of
 * ours, the person's own words for a custom one.
 */

/** A custom kind's words, or `_$!<Kind>!$_` for a kind `TYPE` doesn't have. */
export const appleLabel = (kind: string) => `_$!<${kind[0]?.toUpperCase()}${kind.slice(1)}>!$_`;

/** The kind an `X-ABLabel` names, or the words of a custom one. */
export function readLabel<Kind extends string>(
  label: string,
  kinds: readonly Kind[],
): { type: Kind | 'custom'; label: string | null } {
  const apple = /^_\$!<(.*)>!\$_$/.exec(label);
  const name = (apple?.[1] ?? label).toLowerCase();
  const known = kinds.find((kind) => kind !== 'custom' && kind.toLowerCase() === name);
  if (known) return { type: known, label: null };
  return { type: 'custom', label: apple?.[1] ?? label };
}

export const PHONE_TYPE_PARAMS = {
  mobile: ['CELL'],
  home: ['HOME'],
  work: ['WORK'],
  main: ['MAIN'],
  workMobile: ['CELL', 'WORK'],
  homeFax: ['HOME', 'FAX'],
  workFax: ['WORK', 'FAX'],
  pager: ['PAGER'],
  other: ['OTHER'],
} as const;
