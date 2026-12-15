import { z } from 'zod';
export const overrideSchema = z.object({
  action: z.enum(['show_visual','review_equal_parts','guided_practice','fresh_retry','scheduled_recall']),
  reasonCode: z.enum(['new_evidence','student_response','accessibility_need','lesson_context','other'])
});
export const revertOverrideSchema = z.object({
  reasonCode: z.enum(['teacher_reverted','new_evidence','student_response','accessibility_need','lesson_context','other']).default('teacher_reverted')
});
export const teacherRouteParamsSchema = z.object({ teacherId: z.string().uuid(), studentId: z.string().uuid() });
export const recommendationParamsSchema = teacherRouteParamsSchema.extend({ recommendationId: z.string().uuid() });
