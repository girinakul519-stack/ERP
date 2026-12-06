export type Lang = 'en' | 'bn';

export type AccountStatus = 'Pending Activation' | 'Active' | 'Suspended';
export type DutyStatus = 'Off Duty' | 'On Duty';

export interface LastLocation {
  lat: number;
  lng: number;
  accuracy: number;
  updatedAtMs: number;
  address?: string;
}

export interface EmployeeProfile {
  uid: string;
  employeeId: string;
  name: string;
  mobile: string;
  assignedArea: string;
  routeColor: string;
  accountStatus: AccountStatus;
  dutyStatus: DutyStatus;
  profilePhotoUrl?: string;
  profilePhotoPath?: string;
  activatedAtMs?: number;
  lastDutyStartAtMs?: number;
  lastDutyEndAtMs?: number;
  lastLocation?: LastLocation;
  fcmToken?: string;
  preferredLang?: Lang;
}

export interface AttendanceRecord {
  id: string;
  uid: string;
  employeeId: string;
  employeeName: string;
  dateKey: string;
  status: 'On Duty' | 'Completed';
  startTimeMs: number;
  startLat: number;
  startLng: number;
  startAccuracy: number;
  startAddress: string;
  startSelfieUrl: string;
  startSelfiePath: string;
  endTimeMs?: number;
  endLat?: number;
  endLng?: number;
  endAccuracy?: number;
  endAddress?: string;
  endSelfieUrl?: string;
  endSelfiePath?: string;
  workingMinutes?: number;
}

export interface RoutePoint {
  id: string;
  uid: string;
  employeeId: string;
  attendanceId: string;
  dateKey: string;
  routeColor: string;
  lat: number;
  lng: number;
  accuracy: number;
  recordedAtMs: number;
  address?: string;
}

export interface DailyWorkReport {
  id: string;
  uid: string;
  employeeId: string;
  employeeName: string;
  dateKey: string;
  simPortCount: number;
  customerVisits: number;
  workCompleted: string;
  pendingWork: string;
  additionalNotes: string;
  syncStatus: 'Synced' | 'Reviewed';
  createdAtMs?: number;
}

export type NotificationType =
  | 'LONG_STAY_ALARM'
  | 'ADMIN_ANNOUNCEMENT'
  | 'DUTY_REMINDER'
  | 'ACCOUNT_ACTIVATION'
  | 'WORK_REPORT_STATUS';

export interface AppNotification {
  id: string;
  targetRole: 'employee' | 'admin';
  targetUid: string;
  employeeId: string;
  type: NotificationType;
  title: string;
  titleBn?: string;
  message: string;
  messageBn?: string;
  lat?: number;
  lng?: number;
  address?: string;
  durationMinutes?: number;
  read: boolean;
  createdAtMs?: number;
}

export interface PendingDutyEndSubmission {
  id: string;
  uid: string;
  employeeId: string;
  attendanceId: string;
  capturedAtMs: number;
  lat: number;
  lng: number;
  accuracy: number;
  address: string;
  workingMinutes: number;
  selfieDataUrl: string;
  attempts: number;
  lastError?: string;
}

export interface PendingRoutePoint {
  id: string;
  uid: string;
  employeeId: string;
  attendanceId: string;
  dateKey: string;
  routeColor: string;
  lat: number;
  lng: number;
  accuracy: number;
  recordedAtMs: number;
  address?: string;
}

export const EMPLOYEE_ID_REGEX = /^[A-Z0-9_-]{3,32}$/;
export const MAX_WORK_COMPLETED_LEN = 2000;
export const MAX_NOTES_LEN = 1500;
export const LONG_STAY_DURATION_MS = 5 * 60 * 1000; // 5 minutes
export const LONG_STAY_RADIUS_M = 100; // 100 meters
export const MAX_ACCEPTABLE_GPS_ACCURACY_M = 65; // Accuracy guard to reduce false long-stay alerts
