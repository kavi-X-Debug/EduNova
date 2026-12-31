// Features import ONLY from '@/services'.
// To move to Express + Supabase, replace the four instances below; nothing else changes.
import type { AdminService } from './admin';
import type { AuthService } from './auth';
import type { StudentService } from './student';
import type { TeacherService } from './teacher';
import type { ProfileService } from './profile';
import type { RewardsService } from './rewards';
import { guardAdmin, guardProfile, guardRewards, guardStudent, guardTeacher } from '@/mocks/access';
import { currentActor } from '@/mocks/session';
import { mockAdminService, mockAuthService, mockStudentService, mockTeacherService } from '@/mocks/mockServices';
import { mockProfileService } from '@/mocks/profile';
import { mockRewardsService } from '@/mocks/rewards';
import { withRewardNotifications, withRewards } from './rewardHooks';
import { withTutorApi } from './tutorApi';

export type { AuthService } from './auth';
export type { SpokenLesson, StudentService, StudentProfile, TutorContext, TutorTurn } from './student';
export type { TeacherService } from './teacher';
export type { AdminService } from './admin';
export type { ProfileService } from './profile';
export type { RewardsService } from './rewards';
export { onRewardOutcome } from './rewardHooks';
export { TutorApiError } from './tutorApi';

// Every service below checks who is calling (src/mocks/access.ts). With a real backend the server and database do this.
export const authService: AuthService = mockAuthService;
export const profileService: ProfileService = guardProfile(mockProfileService, currentActor);
export const rewardsService: RewardsService = withRewardNotifications(guardRewards(mockRewardsService, currentActor));
// Nova's answers and lessons come from the tutor server (tutorApi.ts), with the mock as fallback.
// Completion flows record reward events (XP, streak, badges) through rewardsService.
export const studentService: StudentService = withRewards(
  guardStudent(withTutorApi(mockStudentService, currentActor), currentActor),
  rewardsService,
);
export const teacherService: TeacherService = guardTeacher(mockTeacherService, currentActor);
export const adminService: AdminService = guardAdmin(mockAdminService, currentActor);

// Mock-only helper (remove with the mocks): failure/empty toggles.
export { mockControls } from '@/mocks/config';
