import {
  CONTACTS_TOPICS,
  type Label,
  type LabelInput,
  type LabelList,
  type LabelMember,
} from '@ismou-workspace/contacts-contracts/api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createLabel,
  deleteLabel,
  fetchLabels,
  setMemberLabels,
  updateLabel,
} from '../../api/labels.api';
import { type ContactEntity, isContact } from '../contacts/contact-entity';

/** Every query of labels lies under it: the server reports the topic when they change. */
export const LABELS_QUERY_KEY = [CONTACTS_TOPICS.labels] as const;

/** The account's labels, alphabetically. */
export function useLabels() {
  return useQuery({
    queryKey: LABELS_QUERY_KEY,
    queryFn: ({ signal }) => fetchLabels(signal),
  });
}

/** The label named by the URL, once labels are loaded. */
export function useLabel(labelId: string | undefined) {
  const labels = useLabels();
  return labelId === undefined ? undefined : labels.data?.labels.find(({ id }) => id === labelId);
}

/** Whether the label holds the contact. */
export function holds(label: Label, contact: Pick<ContactEntity, 'providerId' | 'ownerId' | 'id'>) {
  return label.members.some((member) => isContact(contact, member));
}

/** The labels a contact carries, in the labels' order. */
export function labelsOf(
  labels: readonly Label[] | undefined,
  contact: Pick<ContactEntity, 'providerId' | 'ownerId' | 'id'>,
): Label[] {
  return labels?.filter((label) => holds(label, contact)) ?? [];
}

interface LabelSave {
  /** The label to change; without one, a label is created. */
  label?: Label;
  input: LabelInput;
}

export function useSaveLabel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ label, input }: LabelSave) =>
      label ? updateLabel(label.id, input) : createLabel(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: LABELS_QUERY_KEY }),
  });
}

export function useDeleteLabel() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (label: Label) => deleteLabel(label.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: LABELS_QUERY_KEY }),
  });
}

/** Sets every label one contact carries; the answer is the account's labels, as they are now. */
export function useSetContactLabels() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ member, labelIds }: { member: LabelMember; labelIds: string[] }) =>
      setMemberLabels({ member, labelIds }),
    onSuccess: (labels) => queryClient.setQueryData<LabelList>(LABELS_QUERY_KEY, labels),
  });
}
