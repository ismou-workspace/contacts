import {
  CONTACTS_API_PATHS,
  type LabelInput,
  LabelListSchema,
  type LabelMemberMove,
  type LabelMembership,
  LabelSchema,
} from '@ismou-workspace/contacts-contracts/api';
import { fillPath } from '@ismou-workspace/contracts';
import { fetchJson, fetchNoContent } from '@ismou-workspace/web-kit';

/* The contacts app's own API: labels. Contacts go through the core (`@ismou-workspace/app-react`). */

export function fetchLabels(signal?: AbortSignal) {
  return fetchJson(CONTACTS_API_PATHS.labels, LabelListSchema, { signal });
}

export function createLabel(input: LabelInput) {
  return fetchJson(CONTACTS_API_PATHS.labels, LabelSchema, { method: 'POST', body: input });
}

export function updateLabel(labelId: string, input: LabelInput) {
  return fetchJson(fillPath(CONTACTS_API_PATHS.label, { labelId }), LabelSchema, {
    method: 'PATCH',
    body: input,
  });
}

export function deleteLabel(labelId: string) {
  return fetchNoContent(fillPath(CONTACTS_API_PATHS.label, { labelId }), { method: 'DELETE' });
}

/** Every label one contact carries now. */
export function setMemberLabels(membership: LabelMembership) {
  return fetchJson(CONTACTS_API_PATHS.memberLabels, LabelListSchema, {
    method: 'PUT',
    body: membership,
  });
}

/** A contact moved to another provider (or deleted, `to: null`): its labels follow. */
export function moveLabelMember(move: LabelMemberMove) {
  return fetchNoContent(CONTACTS_API_PATHS.memberMove, { method: 'POST', body: move });
}
