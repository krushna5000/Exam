import { z } from "zod";

const uuid = z.string().uuid();

export const submitSchema = z.object({
  attemptId: uuid, studentId: uuid, driveId: uuid, submissionId: uuid,
  trigger: z.enum(["manual", "auto"]),
  answers: z.array(z.object({ questionId: uuid, optionId: z.string().min(1).max(20) })).max(500),
  logs: z.array(z.object({
    eventType: z.enum([
      "exam_login", "exam_started", "question_viewed", "answer_selected", "answer_changed",
      "answer_cleared", "exam_submitted", "exam_timeout",
      "fullscreen_entered", "fullscreen_exit", "tab_switch", "window_blur", "window_focus",
      "context_menu_blocked", "shortcut_blocked", "copy_paste_blocked", "navigation_blocked",
    ]),
    description: z.string().max(500),
    questionId: uuid.optional(),
    timestamp: z.string().datetime({ offset: true }),
  })).max(5000),
  submittedAt: z.string(), // informational only, never used for deadlines
});
