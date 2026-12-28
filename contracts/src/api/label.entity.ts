import { TINTS, TintSchema } from '@ismou-workspace/contracts';
import { z } from 'zod';

/** The colours a label can take: the six tints. */
export const LABEL_COLORS = TINTS;
export const LabelColorSchema = TintSchema;
export type LabelColor = z.infer<typeof LabelColorSchema>;

/** A contact of any provider and owner, as a label holds it. */
export const LabelMemberSchema = z.object({
  providerId: z.string().min(1),
  ownerId: z.string().min(1),
  contactId: z.string().min(1).max(300),
});

export type LabelMember = z.infer<typeof LabelMemberSchema>;

/**
 * A label of the contacts app: a name (unique for its account, case and accents aside) and a
 * colour on contacts of any provider. It holds their
 * references only: a contact no provider answers for is simply not shown. Each account's own.
 */
export const LabelSchema = z.object({
  id: z.uuidv4(),
  name: z.string(),
  color: LabelColorSchema,
  members: z.array(LabelMemberSchema),
});

export type Label = z.infer<typeof LabelSchema>;

export const LabelInputSchema = z.object({
  name: z.string().trim().min(1).max(60),
  color: LabelColorSchema,
});

export type LabelInput = z.input<typeof LabelInputSchema>;
export type LabelFields = z.output<typeof LabelInputSchema>;

export const LabelListSchema = z.object({
  labels: z.array(LabelSchema),
});

export type LabelList = z.infer<typeof LabelListSchema>;

/** PUT on a contact's labels: every label it carries now (none removes it from every label). */
export const LabelMembershipSchema = z.object({
  member: LabelMemberSchema,
  labelIds: z.array(z.uuidv4()).max(100),
});

export type LabelMembership = z.infer<typeof LabelMembershipSchema>;

/** A contact moved to another provider (or deleted, `to: null`): its labels follow it. */
export const LabelMemberMoveSchema = z.object({
  from: LabelMemberSchema,
  to: LabelMemberSchema.nullable(),
});

export type LabelMemberMove = z.infer<typeof LabelMemberMoveSchema>;
