import { z } from "zod";

const uuid = z.string().uuid();
const name = (max = 120) => z.string().trim().min(1, "Required").max(max);
const domainId = z.string().trim().min(1, "Domain is required").max(80).regex(/^[A-Z0-9_]+$/, "Invalid domain id");

export const collegeSchema = z.object({ name: name() });
export const domainSchema = z.object({ name: name(80) });

export const driveDomainInputSchema = z
  .object({ domainId: domainId.optional(), domainName: name(80).optional() })
  .refine((v) => Boolean(v.domainId || v.domainName), "Select or enter a domain");

const driveDomainsListSchema = z
  .array(driveDomainInputSchema)
  .min(1, "Select at least one domain")
  .max(50)
  .superRefine((list, ctx) => {
    const ids = new Set<string>();
    const names = new Set<string>();
    for (const item of list) {
      if (item.domainId) {
        if (ids.has(item.domainId)) ctx.addIssue({ code: "custom", message: "Duplicate domain selected" });
        ids.add(item.domainId);
      }
      if (item.domainName) {
        const key = item.domainName.trim().toLowerCase();
        if (names.has(key)) ctx.addIssue({ code: "custom", message: "Duplicate domain name" });
        names.add(key);
      }
    }
  });

const driveBase = z.object({
  name: name(),
  collegeId: uuid,
  domains: driveDomainsListSchema,
  // IST wall time from <input type="datetime-local">, e.g. 2026-12-20T10:00
  scheduledStart: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Enter a valid date and time"),
  durationMinutes: z.coerce.number().int().min(1).max(600),
  loginWindowMinutes: z.coerce.number().int().min(0).max(240).default(30),
});

export const driveSchema = driveBase;

export const drivePatchSchema = driveBase.partial().refine(
  (v) => Object.values(v).some((x) => x !== undefined),
  "Nothing to update"
);

export const registerStudentsSchema = z.object({
  driveId: uuid,
  students: z.array(z.object({
    fullName: name(),
    email: z.string().trim().toLowerCase().email("Invalid email"),
    rollNumber: name(40),
    domain: name(80),
  })).min(1).max(25),
});

export const studentPatchSchema = z
  .object({ status: z.enum(["active", "disabled"]).optional(), resetPassword: z.literal(true).optional() })
  .refine((v) => v.status || v.resetPassword, "Nothing to update");

const option = z.object({
  id: z.string().regex(/^[a-z0-9_-]{1,20}$/i, "Invalid option id"),
  text: z.string().trim().min(1, "Option text required").max(500),
});

const questionBase = z.object({
  questionText: z.string().trim().min(1, "Question text required").max(2000),
  options: z.array(option).min(2, "At least 2 options").max(6, "At most 6 options"),
  correctOptionId: z.string(),
  marks: z.coerce.number().int().min(1).max(100),
  displayOrder: z.coerce.number().int().min(1).optional(),
});

export const questionSchema = questionBase.superRefine((q, ctx) => {
  const ids = q.options.map((o) => o.id);
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", message: "Option ids must be unique" });
  if (!ids.includes(q.correctOptionId)) ctx.addIssue({ code: "custom", message: "Correct option must be one of the options" });
});

export const questionCreateSchema = z.object({
  driveId: uuid,
  domainId,
  questions: z.array(questionSchema).min(1).max(50),
});

export const questionPatchSchema = questionBase.extend({ domainId }).partial();
