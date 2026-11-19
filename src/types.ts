export type ModelId = "gemini-3.8-flash" | "gemini-3.1-flash-lite" | "gemini-4-argon";

export type ResponseTone = "concise" | "balanced" | "creative";

export type ThemeMode = "light" | "dark" | "system";

export type BiometricModality = "face_id" | "fingerprint" | "platform_biometric";

export interface BiometricCredentialSummary {
  id: string;
  modality: BiometricModality;
  deviceLabel: string;
  platform: "ios" | "android" | "desktop";
  createdAt: string;
  lastUsedAt?: string | null;
}

export interface AuthUser {
  id: string;
  name: string;
  username?: string | null;
  employeeId: string;
  phone: string;
  role: "owner" | "manager" | "employee";
  email?: string | null;
  title: string;
  avatarUrl?: string | null;
  shiftId: string | null;
  status: "active" | "suspended" | "pending_activation";
  activationCode?: string | null;
  createdAt: string;
  activatedAt?: string | null;
  isArchived?: boolean;
  archivedAt?: string | null;
  isPrimaryManager?: boolean;
  permissions?: ManagerPermissionKey[];
  addedByUserId?: string | null;
  addedByName?: string | null;
  lastModifiedByUserId?: string | null;
  lastModifiedByName?: string | null;
  lastModifiedAt?: string | null;
  hasPasswordLoginCompleted?: boolean;
  biometricEnabled?: boolean;
  biometricModalities?: BiometricModality[];
  biometricCredentialsSummary?: BiometricCredentialSummary[];
  biometricDevicesCount?: number;
  registrationSource?: "manager_created" | "self_registration";
  organizationId?: string;
  organizationName?: string;
  organizationSlug?: string;
  organizationStatus?: "active" | "suspended";
  isMaintenanceOfficer?: boolean;
  maintenanceOnlyAccess?: boolean;
}

export type ShiftType = "morning" | "evening" | "night" | "custom" | "off";

export interface DaySchedule {
  dayIndex: number; // 0: السبت, 1: الأحد, 2: الاثنين, 3: الثلاثاء, 4: الأربعاء, 5: الخميس, 6: الجمعة
  dayName: string; // السبت، الأحد، إلخ
  isWorkDay: boolean; // true = يوم عمل, false = يوم راحة
  shiftType: ShiftType; // صباحي، مسائي، ليلي، خاص، راحة
  shiftName: string; // e.g. "وردية الصباح (أ)"
  startTime: string; // e.g. "07:00"
  endTime: string; // e.g. "15:00"
  locationName?: string;
  notes?: string;
}

export interface EmployeeWeeklySchedule {
  id: string;
  userId: string;
  userName: string;
  employeeId: string;
  title?: string;
  phone?: string;
  isAutoRenew: boolean; // يتجدد تلقائياً كل أسبوع
  days: DaySchedule[];
  totalWeeklyHours: number;
  updatedAt?: string;
  updatedBy?: string;
}

export interface Shift {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  locationName: string;
  locationCoords?: { lat: number; lng: number };
  assignedEmployees: string[]; // employee ids
  notes: string;
}

export interface InspectionTour {
  id: string;
  code: string;
  inspectorName: string;
  inspectorPhone?: string;
  inspectorRole?: string;
  submittedByUserId?: string;
  submittedByName?: string;
  submittedByEmployeeId?: string;
  date: string;
  time: string;
  location: string;
  shiftName?: string;
  status: "مكتملة بنجاح" | "رُصدت ملاحظات" | "قيد التفتيش" | "يحتاج إجراء عاجل";
  generalNotes?: string;
  equipmentNotes?: string;
  equipmentId?: string;
  equipmentName?: string;
  photos: string[];
  attachments?: string[];
  workflowStatus?: ProcedureWorkflowStatus;
  reviewedByUserId?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  returnReason?: string | null;
  requiredUpdates?: string | null;
  allowPostApprovalEdit?: boolean;
  editGrantedBy?: string | null;
  editGrantedAt?: string | null;
  workflowHistory?: ProcedureHistoryEntry[];
  createdAt: string;
  updatedAt?: string;
}

export interface AttendanceRecord {
  id: string;
  userId: string;
  userName: string;
  employeeId: string;
  shiftId: string | null;
  date: string;
  checkInTime: string | null;
  checkInCoords: { lat: number; lng: number } | null;
  checkOutTime: string | null;
  checkOutCoords: { lat: number; lng: number } | null;
  status: "present" | "late" | "left" | "absent";
  scheduledStart?: string;
  scheduledEnd?: string;
  delayMinutes?: number;
  isOffDayAttendance?: boolean;
  verificationMethod?: "camera_auto" | "manual";
  notes?: string;
}

export interface PasswordResetRequest {
  id: string;
  userId: string;
  userName: string;
  employeeId: string;
  phone: string;
  status: "pending" | "approved" | "rejected" | "completed";
  resetCode: string | null;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface SystemSettings {
  systemName: string;
  managerName: string;
  organizationName: string;
  departmentName?: string;
  slogan?: string;
  geofenceRadiusMeters: number;
  hqCoords: { lat: number; lng: number };
  systemInstruction?: string;
  operationalInstructions?: string;
  notificationsEnabled?: boolean;
  selectedModel?: ModelId;
  responseTone?: ResponseTone;
  updatedAt?: string;
  updatedBy?: string;
}

export interface SafetyEquipment {
  id: string;
  code: string;
  name: string;
  type: string;
  location: string;
  floor: string;
  quantity?: number;
  description?: string;
  lastInspection: string;
  expiryDate: string;
  status: "صالح" | "يحتاج فحص" | "يحتاج صيانة" | "منتهي الصلاحية";
  pressureLevel: "طبيعي" | "منخفض" | "مرتفع";
  notes?: string;
  updatedAt?: string;
}

export interface EquipmentOrder {
  id: string;
  code: string;
  equipmentId?: string | null;
  itemName: string;
  quantity: number;
  notes?: string;
  requestedByUserId: string;
  requestedByName: string;
  requestedByEmployeeId: string;
  status: "pending" | "approved" | "rejected";
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  reviewNote?: string | null;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "model";
  text: string;
  timestamp: number;
  isStreaming?: boolean;
  error?: boolean;
}

export interface BranchLocation {
  id: string;
  name: string;
  code: string;
  district: string;
  city: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  isDefault?: boolean;
  notes?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface LocationAuditLogRecord {
  id: string;
  timestamp: string;
  date: string;
  time: string;
  actionType:
    | "location_updated"
    | "radius_updated"
    | "location_and_radius_updated"
    | "unauthorized_location_attempt";
  actorUserId: string;
  actorName: string;
  actorRole: string;
  previousLat: number | null;
  previousLng: number | null;
  previousRadiusMeters: number | null;
  newLat: number | null;
  newLng: number | null;
  newRadiusMeters: number | null;
  details: string;
}

export type HandoverStatus = "pending_takeover" | "completed" | "rejected" | "cancelled";

export interface HandoverParty {
  userId: string;
  userName: string;
  employeeId: string;
  phone?: string;
  title?: string;
  time: string;
  coords?: { lat: number; lng: number } | null;
  distanceMeters?: number;
  isWithinRadar?: boolean;
  photo?: string;
  additionalPhoto?: string | null;
  captureSource?: "live_camera";
  capturedAt?: string;
  timeZone?: string;
  date?: string;
}

export interface ShiftHandover {
  id: string;
  code: string;
  branchId: string;
  branchName: string;
  shiftType: ShiftType;
  shiftName: string;
  handoverUser: HandoverParty;
  takeoverUser: HandoverParty | null;
  status: HandoverStatus;
  notes?: string;
  checklist: {
    perimeterSecured: boolean; // محيط المبنى والبوابات مؤمنة
    keysHandedOver: boolean; // مفاتيح المكاتب وغرفة التحكم سُلّمت بالكامل
    walkieTalkiesCharged: boolean; // أجهزة اللاسلكي مشحونة وتعمل
    emergencyExitsClear: boolean; // مسارات ومخارج الطوارئ سالكة
    camerasFunctional: boolean; // شاشات المراقبة وغرفة التحكم تعمل
  };
  createdAt: string;
  completedAt?: string;
  managerReviewStatus?: "pending" | "approved" | "flagged";
  managerReviewNote?: string | null;
  managerReviewedBy?: string | null;
  managerReviewedAt?: string | null;
  workflowStatus?: ProcedureWorkflowStatus;
  reviewedByUserId?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  returnReason?: string | null;
  requiredUpdates?: string | null;
  allowPostApprovalEdit?: boolean;
  editGrantedBy?: string | null;
  editGrantedAt?: string | null;
  workflowHistory?: ProcedureHistoryEntry[];
  referenceSignId?: string;
  referenceSignTitle?: string;
  referenceSignImage?: string;
}

export interface RadarNotification {
  id: string;
  title: string;
  message: string;
  type:
    | "takeover"
    | "handover_initiated"
    | "handover_completed"
    | "out_of_range_attempt"
    | "radius_changed"
    | "branch_location_updated"
    | "violation_issued"
    | "permission_request"
    | "permission_decision"
    | "fingerprint_correction_request"
    | "fingerprint_correction_decision"
    | "radar_exit_alert"
    | "employee_exit_warning"
    | "ai_hazard_alert"
    | "ai_equipment_alert"
    | "control_task_assigned"
    | "control_task_update"
    | "handover_delayed"
    | "ministry_geofence_exit"
    | "ministry_geofence_return"
    | "account_activation_request"
    | "key_handover_complete"
    | "key_handover_missing"
    | "maintenance_created"
    | "maintenance_updated"
    | "maintenance_project"
    | "maintenance_closed";
  timestamp: string;
  employeeName: string;
  branchName: string;
  distanceMeters?: number;
  read: boolean;
  targetUserId?: string;
  targetEmployeeNumber?: string;
  violationId?: string;
  amountSar?: number;
  violationType?: string;
  requestId?: string;
  keyHandoverId?: string;
  maintenanceTicketId?: string;
  severity?: "success" | "danger" | "warning" | "info";
  shiftLabel?: string;
  missingKeyNames?: string[];
  presentCount?: number;
  totalKeys?: number;
  handoverName?: string;
  receiverName?: string;
  notes?: string;
}

export type ViolationType =
  | "الوقوف الخاطئ"
  | "غياب بدون إذن"
  | "تأخر متكرر"
  | "مخالفة الزي الرسمي"
  | "عدم الالتزام بنقاط الحراسة"
  | "إهمال في فحص المعدات"
  | "مخالفة تعليمات السلامة"
  | "عدم استخدام معدات الوقاية"
  | "تأخير في إكمال الدورة التدريبية"
  | "مغادرة الموقع أثناء الوردية"
  | "مخالفة قواعد السلامة"
  | "ترك نقطة الحراسة"
  | "أخرى"
  | (string & {});

export interface EmployeeViolation {
  id: string;
  code: string;
  employeeId: string;
  employeeName: string;
  employeeNumber: string;
  department?: string;
  type: ViolationType;
  severity: "بسيطة" | "متوسطة" | "جسيمة";
  amountSar?: number; // مبلغ المخالفة بالريال السعودي
  penaltyPoints: number; // خصم نقاط في التقييم الشهري (مثلاً 5، 10، 20)
  date: string;
  time: string;
  description: string;
  notes?: string;
  location: string;
  gate?: string; // البوابة أو الموقف
  vehiclePlateNumbers?: string; // أرقام لوحة السيارة
  vehiclePlateLetters?: string; // أحرف لوحة السيارة
  vehiclePlate?: string; // لوحة السيارة الكاملة
  status: "قيد المراجعة" | "معتمدة" | "ملغاة" | "مغلقة";
  reportedBy: string;
  approvedBy?: string;
  approvedAt?: string;
  hasWarningIssued?: boolean;
  warningId?: string;
  attachments?: string[];
  submittedByUserId?: string;
  submittedByName?: string;
  submittedByEmployeeId?: string;
  workflowStatus?: ProcedureWorkflowStatus;
  reviewedByUserId?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  returnReason?: string | null;
  requiredUpdates?: string | null;
  allowPostApprovalEdit?: boolean;
  editGrantedBy?: string | null;
  editGrantedAt?: string | null;
  workflowHistory?: ProcedureHistoryEntry[];
  createdAt: string;
  updatedAt?: string;
}

export interface EmployeeWarning {
  id: string;
  code: string;
  employeeId: string;
  employeeName: string;
  employeeNumber: string;
  violationId?: string;
  type: "إنذار شفهي" | "إنذار كتابي أول" | "إنذار كتابي ثانٍ" | "إنذار نهائي ولفت نظر";
  reason: string;
  date: string;
  issuedBy: string;
  status: "نشط" | "مغلق" | "منتهي الصلاحية";
  notes?: string;
  createdAt: string;
}

export interface EmployeeAchievement {
  id: string;
  code: string;
  employeeId: string;
  employeeName: string;
  employeeNumber: string;
  title: string;
  category: "سرعة استجابة" | "يقظة أمنية" | "مبادرة سلامة" | "انضباط مثالي" | "شكر وتقدير";
  bonusPoints: number; // نقاط إضافية في التقييم الشهري (+5 أو +10)
  date: string;
  description: string;
  recognizedBy: string;
  createdAt: string;
}

export interface MonthlyEvaluation {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeNumber: string;
  month: string; // e.g. "2026-11"
  baseScore: number; // 100
  attendanceScore: number; // 30
  disciplineScore: number; // 30
  dutiesScore: number; // 30
  bonusScore: number; // 10
  totalScore: number; // 0-100%
  grade: "ممتاز" | "جيد جداً" | "جيد" | "يحتاج تحسين";
  violationsCount: number;
  warningsCount: number;
  achievementsCount: number;
  absenceDays: number;
  lateDays: number;
  notes?: string;
  reviewedBy?: string;
  updatedAt: string;
}

export interface AppSettings {
  theme: ThemeMode;
  selectedModel: ModelId;
  responseTone: ResponseTone;
  systemInstruction: string;
  geofenceRadiusMeters: number;
  notificationsEnabled?: boolean;
  operationalInstructions?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export type CircularPriority = "عاجل وهام" | "هام" | "عادي" | "سري وعاجل";

export interface CircularReader {
  userId: string;
  userName: string;
  readAt: string;
}

export interface OfficialCircular {
  id: string;
  code: string;
  title: string;
  content: string;
  priority: CircularPriority;
  targetAudience: string;
  issuedBy: string;
  date: string;
  time: string;
  isPinned: boolean;
  readBy: CircularReader[];
  createdAt: string;
  updatedAt?: string;
  attachments?: string[];
}

export interface PushSubscriptionRecord {
  id: string;
  userId: string;
  userName: string;
  role: "manager" | "employee";
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  deviceInfo?: string;
  subscribedAt: string;
}

export type SiteOperationStatus = "تم الاستلام" | "تم التسليم" | "لم يتم التسليم";

export interface SiteHandoverRecord {
  id: string;
  code: string;
  actionType: "takeover" | "handover";
  operationStatus?: SiteOperationStatus;
  pairedTakeoverId?: string | null;
  handedOverRecordId?: string | null;
  handedOverAt?: string | null;
  handedOverDate?: string | null;
  handedOverTime?: string | null;
  durationMinutes?: number | null;
  durationFormatted?: string | null;
  isDelayed?: boolean;
  delayMinutes?: number;
  delayAlertSent?: boolean;
  branchId: string;
  branchName: string;
  userId: string;
  employeeName: string;
  employeeId: string;
  date: string;
  time: string;
  timestamp: string;
  photo?: string;
  additionalPhoto?: string | null;
  captureSource?: "live_camera";
  capturedAt?: string;
  timeZone?: string;
  referenceSignId?: string;
  referenceSignTitle?: string;
  referenceSignImage?: string;
  coords?: { lat: number; lng: number } | null;
  distanceMeters?: number;
  allowedRadius?: number;
  notes?: string;
  attachments?: string[];
  checklist?: {
    perimeterSecured?: boolean;
    keysHandedOver?: boolean;
    walkieTalkiesCharged?: boolean;
    emergencyExitsClear?: boolean;
    camerasFunctional?: boolean;
  };
  managerReviewStatus?: "pending" | "approved" | "flagged";
  managerReviewNote?: string | null;
  managerReviewedBy?: string | null;
  managerReviewedAt?: string | null;
  workflowStatus?: ProcedureWorkflowStatus;
  reviewedByUserId?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  returnReason?: string | null;
  requiredUpdates?: string | null;
  allowPostApprovalEdit?: boolean;
  editGrantedBy?: string | null;
  editGrantedAt?: string | null;
  workflowHistory?: ProcedureHistoryEntry[];
  createdAt?: string;
  updatedAt?: string;
}

export interface SiteHandoverCycleItem {
  id: string;
  code: string;
  userId: string;
  employeeName: string;
  employeeId: string;
  branchId: string;
  branchName: string;
  takeoverRecordId?: string | null;
  handoverRecordId?: string | null;
  takeoverDate?: string | null;
  takeoverTime?: string | null;
  takeoverCapturedAt?: string | null;
  takeoverPhoto?: string | null;
  takeoverNotes?: string | null;
  handoverDate?: string | null;
  handoverTime?: string | null;
  handoverCapturedAt?: string | null;
  handoverPhoto?: string | null;
  handoverNotes?: string | null;
  operationStatus: SiteOperationStatus;
  durationMinutes: number;
  durationFormatted: string;
  isOngoing: boolean;
  isDelayed: boolean;
  delayMinutes: number;
  isIncomplete: boolean;
  incompleteReason?: string | null;
  managerReviewStatus?: "pending" | "approved" | "flagged";
}

export interface SiteHandoverEmployeeDailySummary {
  userId: string;
  employeeName: string;
  employeeId: string;
  operationsCount: number;
  takeoversCount: number;
  handoversCount: number;
  incompleteCount: number;
  delayedCount: number;
  hasActiveTakeover: boolean;
  totalWorkMinutes: number;
  totalWorkFormatted: string;
  latestOperationStatus: SiteOperationStatus;
  latestTakeoverTime?: string | null;
  latestTakeoverDate?: string | null;
  latestHandoverTime?: string | null;
  latestHandoverDate?: string | null;
}

export interface SiteHandoverDailyReport {
  date: string;
  shiftLimitMinutes: number;
  summary: {
    totalEmployeesActive: number;
    totalCycles: number;
    completedCount: number;
    activeTakenOverCount: number;
    incompleteCount: number;
    delayedCount: number;
  };
  employees: SiteHandoverEmployeeDailySummary[];
  cycles: SiteHandoverCycleItem[];
  incompleteOperations: SiteHandoverCycleItem[];
  delayedAlerts: SiteHandoverCycleItem[];
}

export interface FireExtinguisherRecord {
  id: string;
  code: string;
  serialNumber: string;
  type: string;
  location: string;
  photo: string;
  attachments?: string[];
  recordedByUserId: string;
  recordedByName: string;
  recordedByEmployeeId: string;
  date: string;
  time: string;
  createdAt: string;
  updatedAt?: string;
  notes?: string;
  status: "صالح" | "يحتاج فحص" | "يحتاج تعبئة" | "تالف";
  workflowStatus?: ProcedureWorkflowStatus;
  reviewedByUserId?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  returnReason?: string | null;
  requiredUpdates?: string | null;
  allowPostApprovalEdit?: boolean;
  editGrantedBy?: string | null;
  editGrantedAt?: string | null;
  workflowHistory?: ProcedureHistoryEntry[];
}

export interface FireTrainingAnswerDetail {
  questionId: string;
  question: string;
  selectedIndex: number;
  selectedOption: string;
  correctIndex: number;
  correctOption: string;
  isCorrect: boolean;
  explanation: string;
}

export interface FireTrainingResult {
  id: string;
  userId: string;
  userName: string;
  employeeId: string;
  role: "manager" | "employee";
  score: number; // out of 100
  correctCount: number;
  totalQuestions: number;
  passed: boolean;
  passingScore: number;
  date: string;
  time: string;
  completedAt: string;
  answersDetail: FireTrainingAnswerDetail[];
}

export interface FireTrainingEmployeeStatus {
  userId: string;
  userName: string;
  employeeId: string;
  title: string;
  status: "passed" | "failed" | "not_started";
  latestScore: number | null;
  bestScore: number | null;
  attemptsCount: number;
  lastTrainingDate: string | null;
  lastTrainingTime: string | null;
  lastCompletedAt: string | null;
}

export interface FireTrainingSummary {
  totalEmployees: number;
  completedCount: number;
  passedCount: number;
  failedCount: number;
  notStartedCount: number;
  passRate: number;
  averageScore: number;
  totalAttempts: number;
}

export type RequestDecisionStatus = "pending" | "approved" | "rejected" | "returned";

export interface LeavePermissionRequest {
  id: string;
  code: string;
  userId: string;
  userName: string;
  employeeId: string;
  title?: string;
  date: string;
  exitTime: string;
  returnTime: string;
  reason: string;
  attachments?: string[];
  status: RequestDecisionStatus;
  reviewedBy?: string | null;
  reviewedByUserId?: string | null;
  reviewedAt?: string | null;
  decisionNote?: string | null;
  workflowStatus?: ProcedureWorkflowStatus;
  returnReason?: string | null;
  requiredUpdates?: string | null;
  allowPostApprovalEdit?: boolean;
  editGrantedBy?: string | null;
  editGrantedAt?: string | null;
  workflowHistory?: ProcedureHistoryEntry[];
  createdAt: string;
  updatedAt?: string;
}

export type FingerprintPunchType = "check_in" | "check_out";

export interface FingerprintCorrectionRequest {
  id: string;
  code: string;
  userId: string;
  userName: string;
  employeeId: string;
  title?: string;
  date: string;
  punchType: FingerprintPunchType;
  recordedTime: string;
  requestedTime: string;
  reason: string;
  attachments?: string[];
  status: RequestDecisionStatus;
  reviewedBy?: string | null;
  reviewedByUserId?: string | null;
  reviewedAt?: string | null;
  decisionNote?: string | null;
  attendanceUpdated?: boolean;
  officialRecordBefore?: string | null;
  officialRecordAfter?: string | null;
  workflowStatus?: ProcedureWorkflowStatus;
  returnReason?: string | null;
  requiredUpdates?: string | null;
  allowPostApprovalEdit?: boolean;
  editGrantedBy?: string | null;
  editGrantedAt?: string | null;
  workflowHistory?: ProcedureHistoryEntry[];
  createdAt: string;
  updatedAt?: string;
}

export interface RequestAuditLog {
  id: string;
  category: "permission" | "fingerprint_correction";
  requestId: string;
  requestCode: string;
  action: "submitted" | "approved" | "rejected" | "returned" | "resubmitted" | "edit_granted";
  employeeUserId: string;
  employeeName: string;
  employeeNumber: string;
  supervisorUserId?: string | null;
  supervisorName?: string | null;
  targetDate: string;
  actionDate: string;
  actionTime: string;
  summary: string;
  previousValue?: string | null;
  newValue?: string | null;
  decisionNote?: string | null;
  createdAt: string;
}

export type FirstAidTopicId =
  | "cpr"
  | "fainting"
  | "choking"
  | "bleeding"
  | "burns"
  | "fractures"
  | "seizures"
  | "heatstroke"
  | "red_crescent_handover";

export interface FirstAidProgressRecord {
  id: string;
  userId: string;
  userName: string;
  employeeId: string;
  title?: string;
  role: "manager" | "employee";
  topicId: FirstAidTopicId;
  topicTitle: string;
  watchedCompleted: boolean;
  watchedAt?: string | null;
  watchDurationSec?: number;
  quizCompleted: boolean;
  quizScore: number | null; // 0-100
  correctCount: number;
  totalQuestions: number;
  quizPassed: boolean;
  quizAnswers?: number[];
  quizCompletedAt?: string | null;
  updatedAt: string;
}

export interface FirstAidEmployeeStatus {
  userId: string;
  userName: string;
  employeeId: string;
  title: string;
  watchedCount: number;
  watchPercentage: number;
  totalTopics: number;
  quizzesPassedCount: number;
  averageQuizScore: number | null;
  completionRate: number;
  watchedTopicIds: FirstAidTopicId[];
  passedTopicIds: FirstAidTopicId[];
  lastActivityAt: string | null;
  status: "completed_all" | "in_progress" | "not_started";
}

export interface FirstAidSummary {
  totalEmployees: number;
  totalTopics: number;
  fullyCompletedCount: number;
  inProgressCount: number;
  notStartedCount: number;
  totalWatchedEvents: number;
  totalQuizzesPassed: number;
  overallWatchRate: number;
  overallAverageQuizScore: number | null;
  overallCompletionRate: number;
}

export type AiCenterServiceId =
  | "intelligence_dashboard"
  | "hazard_detector"
  | "report_writer"
  | "safety_expert"
  | "supervisor_advisor"
  | "risk_prediction"
  | "equipment_monitor"
  | "shift_assistant"
  | "smart_trainer";

export type AiHazardSeverityLevel = "منخفض" | "متوسط" | "مرتفع" | "حرج";

export interface AiHazardAnalysisResult {
  hazardDetected: boolean;
  hazardTitle: string;
  hazardType: string;
  incidentCategory: "حريق" | "تسرب" | "إصابة" | "مخالفة سلامة" | "عطل فني" | "أمني";
  severityLevel: AiHazardSeverityLevel;
  confidenceScore: number;
  summary: string;
  evidenceObserved: string[];
  preventiveActions: string[];
  immediateActionRequired: boolean;
  recommendedLocationHint: string;
  suggestedReportTitle: string;
  suggestedReportNotes: string;
}

export interface AiFormalReportResult {
  reportTitle: string;
  reportType: string;
  formalDate: string;
  executiveSummary: string;
  formalBody: string;
  spellingCorrectionsNote: string;
  actionsTaken: string[];
  recommendations: string[];
  urgencyLevel: "عاجل" | "مرتفع" | "اعتيادي";
}

export interface AiPredictedRiskItem {
  id: string;
  location: string;
  hazardPattern: string;
  likelihood: "مرتفعة" | "متوسطة" | "منخفضة";
  severity: AiHazardSeverityLevel;
  historicalBasis: string;
  preventiveActions: string[];
  requiresSupervisorAlert: boolean;
}

export interface AiRiskPredictionResult {
  overallRiskScore: number;
  overallStatus: "مستقر" | "يتطلب متابعة" | "مرتفع الخطورة" | "حرج";
  executiveSummary: string;
  hotspots: AiPredictedRiskItem[];
  highRiskAlerts: string[];
  strategicRecommendations: string[];
}

export interface AiEquipmentLabelScanResult {
  equipmentDetected: boolean;
  equipmentType: string;
  serialNumber: string;
  expiryDate: string;
  lastInspectionDate: string;
  pressureCondition: "طبيعي" | "منخفض" | "مرتفع" | "غير واضح";
  overallStatus: "صالح" | "يحتاج فحص" | "يحتاج تعبئة" | "منتهي الصلاحية" | "تالف";
  visibleIssues: string[];
  recommendedAction: string;
  needsSupervisorAlert: boolean;
}

export interface AiEquipmentFlagRecord {
  id: string;
  code: string;
  equipmentType: string;
  serialNumber: string;
  location: string;
  expiryDate?: string;
  pressureCondition: string;
  detectedStatus: string;
  recommendedAction: string;
  aiNotes?: string;
  reportedByUserId: string;
  reportedByName: string;
  reportedByEmployeeId: string;
  status: "pending_review" | "approved" | "resolved" | "dismissed";
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  supervisorNote?: string | null;
  createdAt: string;
}

export interface AiShiftCoverageGap {
  dayName: string;
  shiftLabel: string;
  issueType: "نقص تغطية" | "تعارض ورديات" | "غير مجدول";
  severity: "مرتفع" | "متوسط" | "تنبيه";
  details: string;
}

export interface AiShiftCoverageResult {
  readOnlyNotice: string;
  totalActiveEmployees: number;
  scheduledEmployeesCount: number;
  unscheduledEmployees: { id: string; name: string; employeeId: string; title: string }[];
  detectedConflicts: AiShiftCoverageGap[];
  aiSummary: string;
  recommendedDistributions: {
    title: string;
    targetShiftOrDay: string;
    suggestedStaffing: string;
    rationale: string;
  }[];
  complianceWarnings: string[];
}

export interface AiTrainerQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface AiTrainerScenario {
  scenarioId: string;
  topic: string;
  difficulty: "أساسي" | "متوسط" | "متقدم";
  title: string;
  situationDescription: string;
  keyRules: string[];
  questions: AiTrainerQuestion[];
  source: "gemini" | "curated";
}

export interface AiTrainerLogRecord {
  id: string;
  userId: string;
  userName: string;
  employeeId: string;
  role: "manager" | "employee";
  topic: string;
  scenarioTitle: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  passed: boolean;
  source: "gemini" | "curated";
  completedAt: string;
}

export interface AiCenterOverviewResponse {
  role: "manager" | "employee";
  generatedAt: string;
  kpis: {
    openIncidents: number;
    closedIncidents: number;
    highOrCriticalIncidents: number;
    totalIncidents: number;
    highOrCriticalRisks: number;
    totalRisks: number;
    completedTours: number;
    totalTours: number;
    totalViolations: number;
    equipmentAlertsCount: number;
    totalFireExtinguishers: number;
    pendingEquipmentFlags: number;
    activeEmployeesCount?: number;
    scheduledEmployeesCount?: number;
    shiftCoveragePercent?: number;
    pendingLeaveRequests?: number;
    pendingFingerprintRequests?: number;
    fireTrainingPassRate?: number;
    firstAidCompletionRate?: number;
    aiTrainingSessionsCount: number;
    aiTrainingAverageScore: number | null;
  };
  highRiskAlerts: {
    id: string;
    source: string;
    title: string;
    location: string;
    severity: AiHazardSeverityLevel;
    detail: string;
  }[];
  equipmentAlerts: {
    id: string;
    sourceTable: "equipment" | "fireExtinguishers";
    code: string;
    name: string;
    location: string;
    status: string;
    expiryDate?: string;
    pressureLevel?: string;
    alertReason: string;
  }[];
  equipmentFlags: AiEquipmentFlagRecord[];
  trainingLogs: AiTrainerLogRecord[];
  employeeTrainingSummary: {
    userId: string;
    userName: string;
    employeeId: string;
    sessionsCount: number;
    averageScore: number | null;
    lastTopic: string | null;
    lastCompletedAt: string | null;
  }[];
  shiftPreview: {
    totalActiveEmployees: number;
    scheduledEmployeesCount: number;
    coveragePercent: number;
    conflictsCount: number;
  } | null;
}

export type RadarExitAlertStatus =
  | "pending_review"
  | "confirmed_violation"
  | "dismissed_closed";

export interface RadarExitAlert {
  id: string;
  code: string;
  userId: string;
  employeeName: string;
  employeeId: string;
  title?: string;
  date: string;
  exitTime: string;
  exitTimestamp: string;
  lastSeenOutsideAt?: string;
  branchId: string;
  branchName: string;
  locationLabel: string;
  coords: { lat: number; lng: number };
  lastCoords?: { lat: number; lng: number };
  distanceMeters: number;
  allowedRadius: number;
  handoverDone: boolean;
  handoverTime?: string | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  checkOutRecordedLaterTime?: string | null;
  fingerprintStatus: string;
  violationStatus: "بانتظار التحقق" | "مخالفة مسجلة نهائياً" | "مغلق بعد المراجعة (بدون مخالفة)";
  status: RadarExitAlertStatus;
  violationId?: string | null;
  reviewedBy?: string | null;
  reviewedByUserId?: string | null;
  reviewedAt?: string | null;
  supervisorNote?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export type ControlTaskStatus =
  | "new"
  | "in_progress"
  | "submitted"
  | "approved"
  | "rejected_rework";

export type ControlTaskPriority = "عاجلة" | "عالية" | "متوسطة" | "منخفضة";

export interface ControlTask {
  id: string;
  code: string;
  title: string;
  description: string;
  location: string;
  category: "حراسة وتفتيش" | "صيانة سلامة" | "متابعة بلاغ" | "إجراء وقائي" | "تغطية وردية" | "أخرى";
  priority: ControlTaskPriority;
  assignedToUserId: string;
  assignedToName: string;
  assignedToEmployeeId: string;
  assignedByUserId: string;
  assignedByName: string;
  dueDate: string;
  dueTime: string;
  progressPercent: number;
  status: ControlTaskStatus;
  isOverdue?: boolean;
  employeeNotes?: string | null;
  supervisorReviewNote?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  linkedIncidentId?: string | null;
  linkedRiskId?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface ControlActionLog {
  id: string;
  timestamp: string;
  date: string;
  time: string;
  actorUserId: string;
  actorName: string;
  actorRole: "manager" | "employee";
  actionType:
    | "task_assigned"
    | "task_progress_updated"
    | "task_submitted"
    | "task_approved"
    | "task_returned"
    | "advisor_query"
    | "report_exported"
    | "incident_status_updated"
    | "profile_updated"
    | "unauthorized_profile_attempt"
    | "location_updated"
    | "radius_updated"
    | "location_and_radius_updated"
    | "unauthorized_location_attempt";
  targetCode?: string;
  targetTitle?: string;
  details: string;
}

export interface ControlCenterAlertItem {
  id: string;
  category: "radar_exit" | "attendance" | "incident" | "overdue_task" | "risk_safety";
  categoryLabel: string;
  severity: "حرج" | "مرتفع" | "متوسط";
  title: string;
  detail: string;
  location: string;
  employeeName?: string;
  date: string;
  time?: string;
  statusLabel: string;
  targetTab: "radar" | "attendance" | "incidents" | "tasks" | "risks";
}

export interface ControlCenterZoneEmployee {
  userId: string;
  userName: string;
  employeeId: string;
  title?: string;
  shiftName?: string;
  zoneStatus: "inside" | "outside" | "untracked";
  distanceMeters?: number | null;
  branchName?: string;
  attendanceStatus: "present" | "late" | "left" | "absent" | "not_checked_in";
  checkInTime?: string | null;
  checkOutTime?: string | null;
  lastUpdatedAt?: string | null;
}

export interface ControlCenterDashboardResponse {
  role: "manager" | "employee";
  generatedAt: string;
  todayDate: string;
  liveBoard: {
    insideZoneCount: number;
    outsideZoneCount: number;
    untrackedZoneCount: number;
    insideZoneEmployees: ControlCenterZoneEmployee[];
    outsideZoneEmployees: ControlCenterZoneEmployee[];
    allEmployeesLive: ControlCenterZoneEmployee[];
    attendance: {
      totalActiveEmployees: number;
      presentCount: number;
      lateCount: number;
      checkedOutCount: number;
      notCheckedInCount: number;
    };
    shifts: {
      shiftsCount: number;
      scheduledEmployeesCount: number;
      coveragePercent: number;
      conflictsCount: number;
      shiftSummaries: {
        id: string;
        name: string;
        startTime: string;
        endTime: string;
        locationName: string;
        assignedCount: number;
      }[];
    };
    tasks: {
      total: number;
      newCount: number;
      inProgressCount: number;
      submittedCount: number;
      approvedCount: number;
      reworkCount: number;
      overdueCount: number;
      completionPercent: number;
    };
    incidents: {
      total: number;
      openCount: number;
      inProgressCount: number;
      closedCount: number;
      highPriorityOpenCount: number;
      recent: {
        id: string;
        code: string;
        title: string;
        category: string;
        severity: string;
        location: string;
        status: string;
        date: string;
        time: string;
        reporter: string;
      }[];
    };
    securityAlerts: {
      pendingExitAlertsCount: number;
      criticalRisksCount: number;
      equipmentAlertsCount: number;
      safetyNotesCount: number;
      safetyNotes: {
        id: string;
        source: string;
        location: string;
        note: string;
        date: string;
      }[];
    };
  };
  tasks: ControlTask[];
  alerts: ControlCenterAlertItem[];
  employeesList: {
    id: string;
    name: string;
    employeeId: string;
    title: string;
  }[];
  auditLogs: ControlActionLog[];
}

export interface ControlExecutiveReportResponse {
  period: "daily" | "weekly" | "monthly";
  periodLabel: string;
  startDate: string;
  endDate: string;
  generatedAt: string;
  supervisorName: string;
  summary: {
    totalActiveEmployees: number;
    attendanceRecordsCount: number;
    lateRecordsCount: number;
    totalTasks: number;
    approvedTasks: number;
    overdueTasks: number;
    taskCompletionRate: number;
    totalIncidents: number;
    openIncidents: number;
    closedIncidents: number;
    highSeverityIncidents: number;
    toursCompleted: number;
    violationsCount: number;
    radarExitAlertsCount: number;
    pendingLeaveCount: number;
    pendingFingerprintCount: number;
  };
  employeePerformance: {
    userId: string;
    userName: string;
    employeeId: string;
    title: string;
    attendanceDays: number;
    lateDays: number;
    tasksAssigned: number;
    tasksApproved: number;
    tasksOverdue: number;
    taskCompletionRate: number;
    violationsCount: number;
    achievementsCount: number;
    radarExitAlertsCount: number;
  }[];
}

// ============================================================
// Managers & Permissions Management Types (إدارة المدراء والصلاحيات)
// ============================================================

export type ManagerPermissionKey =
  | "control_center"
  | "dashboard"
  | "employees"
  | "attendance"
  | "ministry_geofence"
  | "leave_permissions"
  | "fingerprint_corrections"
  | "shifts"
  | "radar"
  | "site_handover"
  | "incidents"
  | "risks"
  | "equipment"
  | "violations"
  | "circulars"
  | "training_first_aid"
  | "ai_center"
  | "reports"
  | "settings"
  | "branding";

export interface OrganizationBranding {
  tenantId: string;
  organizationName: string;
  organizationSubtitle?: string;
  departmentName: string;
  systemName: string;
  slogan?: string;
  logoDataUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  isDefaultRaseen?: boolean;
  organizationSlug?: string;
  organizationStatus?: "active" | "suspended";
  accentColor?: string;
  loginBgImageUrl?: string | null;
  loginWelcomeTitle?: string;
  loginWelcomeSubtitle?: string;
  loginOverlayOpacity?: number;
  allowSelfRegistration?: boolean;
  updatedAt?: string;
  updatedBy?: string;
  updatedByUserId?: string;
}

export type BrandingAuditActionType =
  | "branding_updated"
  | "branding_reset"
  | "tenant_created"
  | "tenant_switched"
  | "tenant_deleted"
  | "unauthorized_attempt";

export interface BrandingAuditLogRecord {
  id: string;
  timestamp: string;
  date: string;
  time: string;
  tenantId: string;
  tenantName: string;
  actionType: BrandingAuditActionType;
  actorUserId: string;
  actorName: string;
  actorRole: "manager" | "employee" | "unknown";
  actorIsPrimary: boolean;
  previousSummary?: string;
  newSummary?: string;
  details: string;
}

export type ManagerAuditActionType =
  | "manager_created"
  | "manager_permissions_updated"
  | "manager_activated"
  | "manager_suspended"
  | "manager_deleted"
  | "profile_updated"
  | "unauthorized_profile_attempt";

export interface ProfileAuditChangeItem {
  field: "name" | "employeeId" | "title" | "phone" | "avatarUrl";
  label: string;
  oldValue: string;
  newValue: string;
}

export interface ProfileAuditLogRecord {
  id: string;
  timestamp: string;
  date: string;
  time: string;
  actionType: "profile_updated" | "unauthorized_profile_attempt";
  actorUserId: string;
  actorName: string;
  actorRole: "manager" | "employee";
  changedFields?: ProfileAuditChangeItem[];
  details: string;
}

export interface ManagerAuditLogRecord {
  id: string;
  timestamp: string;
  date: string;
  time: string;
  actionType: ManagerAuditActionType;
  actorUserId: string;
  actorName: string;
  targetManagerId: string;
  targetManagerName: string;
  targetManagerEmployeeId: string;
  targetManagerPhone: string;
  addedByName?: string | null;
  modifiedByName?: string | null;
  previousPermissions?: ManagerPermissionKey[];
  newPermissions?: ManagerPermissionKey[];
  details: string;
}

// ============================================================
// Stage 1: Satellite Map, 5 Manual Security Posts & Live Shift Tracking Types
// ============================================================

export interface SecurityPost {
  id: string;
  slotNumber: number; // 1..5 core + 6..N custom posts
  branchId: string;
  name: string;
  code: string;
  description?: string;
  lat: number | null;
  lng: number | null;
  isConfigured: boolean;
  isCustom?: boolean;
  postRadiusMeters?: number;
  assignedEmployeeId?: string | null;
  assignedEmployeeName?: string | null;
  isActive: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface LocationBreadcrumb {
  id: string;
  userId: string;
  date: string;
  lat: number;
  lng: number;
  accuracyMeters?: number | null;
  distanceMeters: number;
  isWithinRadar: boolean;
  shiftId?: string | null;
  shiftName?: string | null;
  source: "foreground" | "shift_watch" | "background_batch" | "checkin" | "checkout";
  timestamp: string;
}

export interface LiveTrackingShiftOption {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  activeCheckedInCount: number;
}

export interface LiveTrackingEmployeeItem {
  userId: string;
  userName: string;
  employeeId: string;
  title?: string;
  phone?: string;
  branchId: string;
  branchName: string;
  shiftId: string | null;
  shiftName: string;
  shiftTimeRange?: string | null;
  attendanceDate?: string | null;
  coords: { lat: number; lng: number } | null;
  distanceMeters: number | null;
  isWithinRadar: boolean;
  isLiveTracking: boolean;
  nearestPostId?: string | null;
  nearestPostName?: string | null;
  nearestPostDistanceMeters?: number | null;
  trackingStartedAt?: string | null;
  trackingEndedAt?: string | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  attendanceStatus: "present" | "late" | "left" | "not_checked_in";
  lastUpdatedAt: string | null;
  trail: { lat: number; lng: number; timestamp: string; distanceMeters: number }[];
}

// ============================================================
// Procedure Review / Return / Resubmission & Unified Notifications
// ============================================================

export type ProcedureEntityType =
  | "incident"
  | "risk"
  | "inspection"
  | "violation"
  | "site_handover"
  | "shift_handover"
  | "leave_permission"
  | "fingerprint_correction"
  | "fire_extinguisher"
  | "control_task";

export type ProcedureWorkflowStatus =
  | "pending_review"
  | "returned_for_completion"
  | "resubmitted"
  | "approved"
  | "rejected";

export type ProcedureHistoryAction =
  | "submitted"
  | "approved"
  | "returned"
  | "resubmitted"
  | "edit_granted"
  | "updated"
  | "rejected";

export interface ProcedureHistoryEntry {
  id: string;
  action: ProcedureHistoryAction;
  actorUserId: string;
  actorName: string;
  actorRole: "manager" | "employee";
  timestamp: string;
  date: string;
  time: string;
  statusAfter: ProcedureWorkflowStatus;
  returnReason?: string | null;
  requiredUpdates?: string | null;
  note?: string | null;
}

export interface ProcedureWorkflowMeta {
  submittedByUserId?: string;
  submittedByName?: string;
  submittedByEmployeeId?: string;
  attachments?: string[];
  workflowStatus?: ProcedureWorkflowStatus;
  reviewedByUserId?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  returnReason?: string | null;
  requiredUpdates?: string | null;
  allowPostApprovalEdit?: boolean;
  editGrantedBy?: string | null;
  editGrantedAt?: string | null;
  workflowHistory?: ProcedureHistoryEntry[];
}

export type NotificationCategory =
  | "attendance"
  | "checkout"
  | "incidents"
  | "risks"
  | "tours"
  | "violations"
  | "leave"
  | "fingerprint"
  | "shifts_tasks"
  | "handover"
  | "radar"
  | "circulars"
  | "returned"
  | "equipment_alert"
  | "ministry_geofence"
  | "system";

export type NotificationDirection =
  | "employee_to_manager"
  | "manager_to_employee"
  | "broadcast";

export interface UnifiedNotification {
  id: string;
  title: string;
  message: string;
  category: NotificationCategory;
  direction: NotificationDirection;
  recipientScope: "managers" | "all_employees" | "specific_user";
  recipientUserId?: string;
  requiredPermission?: ManagerPermissionKey;
  actorUserId: string;
  actorName: string;
  actorRole: "manager" | "employee" | "system";
  employeeName?: string;
  targetTab: string;
  targetRecordId?: string;
  targetEntityType?: ProcedureEntityType;
  procedureStatus?: ProcedureWorkflowStatus;
  actionType: string;
  urgent?: boolean;
  date: string;
  time: string;
  timestamp: string;
  readBy: string[];
  read?: boolean;
}

// ============================================================
// Owner Center Types (Strictly Isolated Owner Console)
// ============================================================

export type OwnerChangeCategory =
  | "feature"
  | "enhancement"
  | "bugfix"
  | "security"
  | "database"
  | "ui"
  | "api";

export interface OwnerChangeLogEntry {
  id: string;
  code: string;
  title: string;
  category: OwnerChangeCategory;
  description: string;
  affectedModules: string[];
  versionTag?: string | null;
  executedByUserId: string;
  executedByName: string;
  date: string;
  time: string;
  timestamp: string;
  source: "manual" | "auto_system";
}

export type AppVersionChannel = "production" | "staging" | "hotfix" | "beta";
export type AppVersionStatus = "active" | "archived" | "planned";

export type DynamicFieldType =
  | "text"
  | "textarea"
  | "number"
  | "date"
  | "time"
  | "select"
  | "boolean"
  | "employee_select"
  | "image"
  | "video"
  | "file"
  | "media";

export type DynamicAttachmentKind = "image" | "video" | "file";

export interface DynamicAttachmentItem {
  id: string;
  fileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  kind: DynamicAttachmentKind;
  url: string;
  signedUrl?: string;
  uploadedAt: string;
  uploadedByUserId?: string;
  uploadedByName?: string;
}

export type DynamicRole = "owner" | "manager" | "employee";
export type DynamicSidebarPlacement = "custom" | "operations" | "safety" | "leadership" | "intelligence";
export type DynamicModuleIcon =
  | "Layers"
  | "ClipboardList"
  | "FileText"
  | "Shield"
  | "CheckSquare"
  | "Database"
  | "AlertTriangle"
  | "Users"
  | "Clock"
  | "FolderPlus"
  | "Camera"
  | "Wrench"
  | "Briefcase"
  | "Paperclip"
  | "Video";

export type DynamicRequestCategory =
  | "violation"
  | "incident_report"
  | "photo_request"
  | "service_request"
  | "task"
  | "report"
  | "custom";

export type DynamicRequestStatus =
  | "new"
  | "in_progress"
  | "approved"
  | "completed"
  | "rejected";

export interface DynamicSectionTask {
  id: string;
  title: string;
  description?: string;
  priority: "normal" | "high" | "urgent";
  assignedToRole?: "all" | "employee" | "manager";
  dueDateLabel?: string;
  completed: boolean;
  completedByName?: string | null;
  completedAt?: string | null;
  order: number;
}

export interface DynamicFieldDefinition {
  id: string;
  key: string;
  label: string;
  type: DynamicFieldType;
  required: boolean;
  placeholder?: string;
  options?: string[];
  showInTable?: boolean;
  order: number;
}

export interface DynamicModulePermissions {
  visibleToRoles: DynamicRole[];
  primaryManagerOnly?: boolean;
  allowCreateRoles: DynamicRole[];
  allowEditRoles: DynamicRole[];
  allowDeleteRoles: DynamicRole[];
  allowStatusChangeRoles?: DynamicRole[];
  employeeScope?: "all_records" | "own_records";
}

export interface DynamicRequestTemplate {
  id: string;
  key: string;
  title: string;
  category: DynamicRequestCategory;
  description?: string;
  icon?: DynamicModuleIcon;
  enabled: boolean;
  allowAttachments: boolean;
  allowedAttachmentKinds: DynamicAttachmentKind[];
  maxAttachments?: number;
  enableStatusWorkflow?: boolean;
  fields: DynamicFieldDefinition[];
  permissions?: Partial<DynamicModulePermissions>;
  order: number;
}

export interface DynamicModuleDefinition {
  id: string;
  slug: string;
  title: string;
  description?: string;
  instructions?: string;
  tasks?: DynamicSectionTask[];
  icon: DynamicModuleIcon;
  sidebarPlacement: DynamicSidebarPlacement;
  enabled: boolean;
  published?: boolean;
  hiddenFromMenu?: boolean;
  order: number;
  fields: DynamicFieldDefinition[];
  allowAttachments?: boolean;
  allowedAttachmentKinds?: DynamicAttachmentKind[];
  maxAttachments?: number;
  enableStatusWorkflow?: boolean;
  requestTypes?: DynamicRequestTemplate[];
  permissions: DynamicModulePermissions;
  organizationId?: string | null;
  targetApps?: "both" | "manager" | "employee";
  recordsCount?: number;
  createdAt: string;
  updatedAt?: string;
  createdBy: string;
}

export interface DynamicModuleRecord {
  id: string;
  moduleId: string;
  organizationId?: string;
  code: string;
  requestTypeId?: string | null;
  requestTypeTitle?: string | null;
  requestCategory?: DynamicRequestCategory | null;
  status?: DynamicRequestStatus | null;
  statusNote?: string | null;
  statusUpdatedAt?: string | null;
  statusUpdatedByName?: string | null;
  attachments?: DynamicAttachmentItem[];
  values: Record<string, string | number | boolean | DynamicAttachmentItem[] | null>;
  createdByUserId: string;
  createdByName: string;
  createdByRole: DynamicRole;
  createdAt: string;
  updatedAt?: string;
  updatedByName?: string;
}

export interface AutoBackupConfig {
  enabled: boolean;
  intervalHours: number;
  preferredTime: string;
  retentionCount: number;
  lastRunDate?: string | null;
  lastRunAt?: string | null;
  lastBackupCode?: string | null;
  nextDueAt?: string | null;
}

export interface AppVersionSnapshot {
  settings: Partial<AppSettings> & Record<string, any>;
  branding?: OrganizationBranding | null;
  dynamicModules: DynamicModuleDefinition[];
  safetyBackupCode?: string | null;
  capturedAt: string;
}

export interface AppVersionRecord {
  id: string;
  version: string;
  title: string;
  channel: AppVersionChannel;
  status: AppVersionStatus;
  releaseNotes: string;
  releasedByUserId: string;
  releasedByName: string;
  releaseDate: string;
  releaseTime: string;
  createdAt: string;
  updatedAt?: string;
  publishedAt?: string | null;
  parentVersionId?: string | null;
  rollbackCount?: number;
  lastRolledBackAt?: string | null;
  hasSnapshot?: boolean;
  snapshot?: AppVersionSnapshot | null;
}

export interface DatabaseBackupRecord {
  id: string;
  code: string;
  label: string;
  note?: string;
  triggerType: "manual" | "auto_pre_restore" | "daily_auto" | "pre_publish";
  fileName: string;
  sizeBytes: number;
  checksumSha256: string;
  createdByUserId: string;
  createdByName: string;
  createdDate: string;
  createdTime: string;
  createdAt: string;
  counts: {
    users: number;
    employees: number;
    managers: number;
    shifts: number;
    attendance: number;
    incidents: number;
    violations: number;
    risks: number;
    equipment: number;
    leavePermissions: number;
    fingerprintCorrections: number;
    circulars: number;
    unifiedNotifications: number;
    dynamicModules?: number;
    dynamicModuleRecords?: number;
  };
}

export interface OwnerSecurityLogRecord {
  id: string;
  actionType:
    | "owner_initialized"
    | "owner_login"
    | "owner_login_failed"
    | "unauthorized_owner_api_attempt"
    | "owner_profile_updated"
    | "owner_password_rotated"
    | "backup_created"
    | "backup_downloaded"
    | "backup_restored"
    | "backup_deleted"
    | "auto_backup_config_updated"
    | "version_released"
    | "version_activated"
    | "version_published"
    | "version_rollback"
    | "dynamic_module_changed"
    | "employee_chat_changed"
    | "changelog_recorded";
  actorUserId?: string | null;
  actorName: string;
  actorRole: string;
  details: string;
  ip?: string | null;
  date: string;
  time: string;
  timestamp: string;
  severity: "info" | "success" | "warning" | "critical";
}

export type OwnerActivitySourceCategory =
  | "owner_security"
  | "code_changes"
  | "versions"
  | "backups"
  | "dynamic_modules"
  | "managers_permissions"
  | "profile_changes"
  | "location_radar"
  | "branding"
  | "requests_approvals"
  | "control_operations"
  | "attendance"
  | "incidents"
  | "violations";

export interface OwnerUnifiedActivityItem {
  id: string;
  timestamp: string;
  date: string;
  time: string;
  sourceCategory: OwnerActivitySourceCategory;
  sourceLabel: string;
  actionType: string;
  actorName: string;
  actorRole: string;
  summary: string;
  severity: "info" | "success" | "warning" | "critical";
}

export interface OwnerDashboardOverview {
  activeVersion: AppVersionRecord | null;
  previousRollbackCandidate?: {
    id: string;
    version: string;
    title: string;
    releaseDate: string;
    hasSnapshot: boolean;
  } | null;
  autoBackupConfig?: AutoBackupConfig;
  ownerPublishEpoch?: number;
  counts: {
    totalManagers: number;
    activeManagers: number;
    totalEmployees: number;
    activeEmployees: number;
    totalShifts: number;
    totalAttendance: number;
    totalIncidents: number;
    openIncidents: number;
    totalViolations: number;
    pendingRequests: number;
    totalChangelogs: number;
    totalVersions: number;
    totalBackups: number;
    totalUnifiedActivities: number;
    unauthorizedAttemptsCount: number;
    totalDynamicModules?: number;
    enabledDynamicModules?: number;
    totalDynamicRecords?: number;
  };
  latestBackup: DatabaseBackupRecord | null;
  databaseFileSizeBytes: number;
  recentActivities: OwnerUnifiedActivityItem[];
  recentChangelogs: OwnerChangeLogEntry[];
}

export type ReleaseGateStatus = "staging_pending" | "approved_live" | "changes_requested";

export interface StagedChangeItem {
  id: string;
  title: string;
  category:
    | "gps_removal"
    | "camera_handover"
    | "permissions"
    | "sync"
    | "ui"
    | "settings"
    | "security";
  description: string;
  affectedModules: string[];
  targetTab?: string;
  status: "pending_review" | "tested" | "approved" | "rejected";
  testedBy?: string | null;
  testedAt?: string | null;
  notes?: string | null;
}

export interface ReleaseDiagnosticItem {
  id: string;
  severity: "critical" | "warning" | "ok";
  category: string;
  title: string;
  description: string;
  targetTab?: string;
}

export interface ReleaseDiagnosticsReport {
  ranAt: string;
  criticalCount: number;
  warningCount: number;
  passedCount: number;
  canPublish: boolean;
  items: ReleaseDiagnosticItem[];
}

export interface ReleaseReviewAuditEntry {
  id: string;
  action:
    | "staging_initialized"
    | "diagnostics_run"
    | "item_tested"
    | "staging_mode_toggled"
    | "approved_published"
    | "rejected_held"
    | "draft_settings_saved";
  actorUserId: string;
  actorName: string;
  summary: string;
  version: string;
  timestamp: string;
  date: string;
  time: string;
}

export interface ReleaseGovernanceState {
  status: ReleaseGateStatus;
  publishedVersion: string;
  stagingVersion: string;
  stagingTitle: string;
  stagingSummary: string;
  holdUpdatesFromEmployees: boolean;
  stagedSettings: Partial<AppSettings> | null;
  stagedChanges: StagedChangeItem[];
  stagingCreatedAt: string;
  lastDiagnosticsAt?: string | null;
  lastApprovedAt?: string | null;
  lastApprovedBy?: string | null;
  lastRejectedAt?: string | null;
  lastRejectedBy?: string | null;
  lastRejectedReason?: string | null;
  lastPublishedAt?: string | null;
  lastPublishedBy?: string | null;
  lastPublishedNote?: string | null;
  history: ReleaseReviewAuditEntry[];
}

export interface ManagerReviewEmployeeSummary {
  id: string;
  name: string;
  employeeId: string;
  phone: string;
  title?: string;
  status: "active" | "suspended" | "pending_activation";
  isArchived?: boolean;
  shiftName?: string | null;
  hasSchedule: boolean;
  attendanceCount: number;
  siteHandoversCount: number;
  hasOpenTakeover: boolean;
  lastAttendanceDate?: string | null;
}

export interface ManagerReviewManagerSummary {
  id: string;
  name: string;
  employeeId: string;
  phone: string;
  title?: string;
  status: "active" | "suspended" | "pending_activation";
  isPrimaryManager: boolean;
  permissions: ManagerPermissionKey[];
  permissionsCount: number;
}

export interface ManagerReviewCenterResponse {
  releaseGovernance: ReleaseGovernanceState;
  diagnostics: ReleaseDiagnosticsReport;
  operationsFeed: OwnerUnifiedActivityItem[];
  changelogs: OwnerChangeLogEntry[];
  versions: AppVersionRecord[];
  accountsReview: {
    employees: ManagerReviewEmployeeSummary[];
    managers: ManagerReviewManagerSummary[];
    counts: {
      activeEmployees: number;
      pendingActivationEmployees: number;
      suspendedEmployees: number;
      archivedEmployees: number;
      unassignedShiftEmployees: number;
      activeManagers: number;
      suspendedManagers: number;
    };
  };
  dataIntegrity: {
    databaseFileSizeBytes: number;
    usersCount: number;
    shiftsCount: number;
    schedulesCount: number;
    attendanceCount: number;
    siteHandoversCount: number;
    incidentsCount: number;
    risksCount: number;
    equipmentCount: number;
    circularsCount: number;
    violationsCount: number;
    backupsCount: number;
    latestBackupAt?: string | null;
  };
  livePublishedSettings: AppSettings;
  stagedDraftSettings: AppSettings;
}

// ============================================================
// التحقق من مغادرة نطاق الوزارة (Ministry Perimeter Geofence)
// ============================================================

export type MinistryGeofenceStatus =
  | "inside_ministry"
  | "outside_ministry"
  | "location_unavailable"
  | "stopped";

export interface MinistryGeofenceConfig {
  enabled: boolean;
  isTrialOnly: boolean;
  ministryName: string;
  ministryCoords: { lat: number; lng: number };
  radiusMeters: number; // Default: 50m (manually editable)
  enforceShiftHoursOnly: boolean;
  staleTimeoutSeconds: number;
  trialPublishedAt?: string | null;
  trialPublishedBy?: string | null;
  updatedAt: string;
  updatedBy?: string | null;
}

export interface MinistryGeofenceEmployeeState {
  userId: string;
  userName: string;
  employeeId: string;
  title?: string;
  date: string;
  shiftId: string | null;
  shiftName: string;
  scheduledStart: string;
  scheduledEnd: string;
  checkInTime: string;
  checkOutTime: string | null;
  checkInPhoto?: string | null;
  monitoringActive: boolean;
  withinShiftHours: boolean;
  stoppedReason?: "checked_out" | "outside_shift_hours" | "manual_stop" | null;
  status: MinistryGeofenceStatus;
  coords: { lat: number; lng: number } | null;
  accuracyMeters?: number | null;
  distanceMeters: number | null;
  lastValidLocationAt: string | null;
  lastPingAt: string;
  unavailableReason?: string | null;
  devicePlatform?: "ios" | "android" | "desktop" | "unknown";
  isStandalonePWA?: boolean;
  activeDepartureLogId?: string | null;
  activeDepartureTime?: string | null;
  isTrialTest?: boolean;
}

export interface MinistryGeofenceEventLog {
  id: string;
  code: string;
  userId: string;
  userName: string;
  employeeId: string;
  date: string;
  shiftName: string;
  eventType:
    | "check_in_verified"
    | "left_perimeter"
    | "returned_perimeter"
    | "location_unavailable"
    | "check_out_stopped"
    | "outside_shift_stopped";
  statusAtEvent: MinistryGeofenceStatus;
  checkInTime?: string | null;
  departureTime?: string | null;
  departureTimestamp?: string | null;
  returnTime?: string | null;
  returnTimestamp?: string | null;
  awayDurationMinutes?: number | null;
  awayDurationFormatted?: string | null;
  distanceMeters?: number | null;
  allowedRadiusMeters: number;
  coords?: { lat: number; lng: number } | null;
  reason?: string | null;
  devicePlatform?: string;
  supervisorNotified?: boolean;
  isTrialTest?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface MinistryGeofenceDashboardResponse {
  config: MinistryGeofenceConfig;
  canAccessFeature: boolean;
  myState: MinistryGeofenceEmployeeState | null;
  myShiftWindow: {
    hasShiftToday: boolean;
    withinShiftHours: boolean;
    shiftName: string;
    scheduledStart: string;
    scheduledEnd: string;
    reasonIfInactive?: string | null;
  };
  employeesStates: MinistryGeofenceEmployeeState[];
  summary: {
    insideCount: number;
    outsideCount: number;
    unavailableCount: number;
    activeMonitoredCount: number;
    todayDeparturesCount: number;
    todayReturnsCount: number;
  };
  logs: MinistryGeofenceEventLog[];
}

// ============================================================
// قسم تصميم التطبيقات المستقل (تطبيق المدير / تطبيق الموظفين)
// ============================================================

export type DesignTargetApp = "manager" | "employee";

export type AppDesignFontFamily =
  | "Tajawal"
  | "Cairo"
  | "IBM Plex Sans Arabic"
  | "Almarai"
  | "Noto Kufi Arabic"
  | "Readex Pro";

export type AppDesignBackgroundStyle =
  | "solid"
  | "soft_gradient"
  | "mesh"
  | "minimal";

export type AppDesignButtonRadius = "sm" | "md" | "lg" | "full";
export type AppDesignButtonStyle = "solid" | "gradient" | "soft";
export type AppDesignIconStyle =
  | "duotone"
  | "outlined"
  | "badge_rounded"
  | "badge_circle";
export type AppDesignSidebarStyle = "grouped" | "open_clean" | "compact_cards";
export type AppDesignLogoPreset =
  | "shield"
  | "crown"
  | "compass"
  | "radar"
  | "custom_image";

export interface AppCustomFeatureItem {
  id: string;
  key?: string;
  title: string;
  value?: string;
  badgeText?: string;
  targetTab?: string;
  description?: string;
  enabled: boolean;
  showOnDashboard: boolean;
}

export interface AppSpecificFeaturesConfig {
  enableQuickActionsBar: boolean;
  enableThemeSwitcher: boolean;
  enableMobilePreviewToggle: boolean;
  enableNotificationsBell: boolean;
  enableAiAssistant: boolean;
  enableBiometricLogin: boolean;
  compactCardsMode: boolean;
  hideFooter: boolean;
  appNoticeBannerEnabled: boolean;
  appNoticeBannerTitle: string;
  appNoticeBannerMessage: string;
  appNoticeBannerTone: "info" | "warning" | "emerald";
  customFeatures: AppCustomFeatureItem[];
}

export interface AppSpecificSettingsConfig {
  sessionSyncIntervalSec: number;
  operationalDirectiveTitle: string;
  operationalDirectiveBody: string;
  showDirectiveOnDashboard: boolean;
  strictOrderedSidebar: boolean;
}

export interface AppDesignConfig {
  targetApp: DesignTargetApp;
  presetName?: string;
  // Identity & Logo
  appName: string;
  appSubtitle: string;
  appSlogan: string;
  logoPreset: AppDesignLogoPreset;
  logoDataUrl: string | null;
  // Colors & Backgrounds
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  canvasBgLight: string;
  canvasBgDark: string;
  surfaceBgLight: string;
  surfaceBgDark: string;
  sidebarBgLight: string;
  sidebarBgDark: string;
  backgroundStyle: AppDesignBackgroundStyle;
  backgroundImageUrl?: string | null;
  defaultThemeMode: "inherit" | "light" | "dark";
  // Fonts & Typography
  fontFamily: AppDesignFontFamily;
  fontScale: "compact" | "normal" | "large";
  headingWeight: "bold" | "extrabold" | "black";
  // Buttons & Icons
  buttonBgColor: string;
  buttonTextColor: string;
  buttonRadius: AppDesignButtonRadius;
  buttonStyle: AppDesignButtonStyle;
  iconStyle: AppDesignIconStyle;
  iconColor: string;
  // Menus, Sections & Views Order
  sidebarStyle: AppDesignSidebarStyle;
  groupOrder: string[];
  groupTitles: Record<string, string>;
  viewOrder: string[];
  hiddenTabs?: string[];
  tabLabels?: Record<string, string>;
  bottomNavTabs: string[];
  defaultLandingTab?: string;
  dashboardSectionOrder: string[];
  // Per-App Independent Features & Settings
  features?: AppSpecificFeaturesConfig;
  appSettings?: AppSpecificSettingsConfig;
  updatedAt: string;
  updatedBy?: string;
}

export interface AppDesignHistorySnapshot {
  id: string;
  targetApp: DesignTargetApp;
  label: string;
  note?: string;
  design: AppDesignConfig;
  publishedAt: string;
  publishedByUserId: string;
  publishedByName: string;
  isRollbackSnapshot?: boolean;
}

export interface AppDesignStateForTarget {
  targetApp: DesignTargetApp;
  draft: AppDesignConfig;
  published: AppDesignConfig;
  hasUnpublishedDraft: boolean;
  publishedVersionNumber: number;
  lastSavedAt?: string | null;
  lastPublishedAt?: string | null;
  lastPublishedBy?: string | null;
  history: AppDesignHistorySnapshot[];
}

export interface SharedAppSettingsConfig {
  systemName: string;
  organizationName: string;
  organizationSubtitle: string;
  departmentName: string;
  slogan: string;
  operationalInstructions: string;
  notificationsEnabled: boolean;
  geofenceRadiusMeters: number;
  allowSelfRegistration: boolean;
  requireManagerApprovalForNewUsers: boolean;
  biometricPolicyEnabled: boolean;
  supportTitle: string;
  supportPhone: string;
  supportEmail: string;
  footerText: string;
  selectedModel: ModelId;
  responseTone: ResponseTone;
  updatedAt: string;
  updatedBy?: string;
}

export interface SharedAppSettingsHistorySnapshot {
  id: string;
  label: string;
  note?: string;
  settings: SharedAppSettingsConfig;
  publishedAt: string;
  publishedByUserId: string;
  publishedByName: string;
  isRollbackSnapshot?: boolean;
}

export interface SharedAppSettingsState {
  draft: SharedAppSettingsConfig;
  published: SharedAppSettingsConfig;
  hasUnpublishedDraft: boolean;
  publishedVersionNumber: number;
  lastSavedAt?: string | null;
  lastPublishedAt?: string | null;
  lastPublishedBy?: string | null;
  history: SharedAppSettingsHistorySnapshot[];
}

export interface AppDesignsStore {
  manager: AppDesignStateForTarget;
  employee: AppDesignStateForTarget;
  shared?: SharedAppSettingsState;
}

// ============================================================
// شات الموظفين الجماعي وإدارته من مركز المالك وإشعاراته الفورية
// ============================================================

export interface EmployeeChatSettings {
  enabled: boolean;
  isOpen: boolean;
  chatTitle: string;
  supervisionNotice: string;
  allowAttachments: boolean;
  allowImages: boolean;
  allowFiles: boolean;
  allowManagerDelete: boolean;
  allowManagerToggleOpen: boolean;
  maxMessageLength: number;
  maxAttachmentSizeMb: number;
  notifyAllEmployeesOnNewMessage: boolean;
  notifyManagerOnNewMessage: boolean;
  soundEnabledByDefault: boolean;
  updatedAt: string;
  updatedBy?: string;
  statusUpdatedAt?: string;
  statusUpdatedBy?: string;
}

export interface EmployeeChatAttachment {
  id: string;
  fileName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  kind: "image" | "file";
  url: string;
  signedUrl?: string;
}

export interface EmployeeChatMessage {
  id: string;
  roomId: "employees_group";
  senderUserId: string;
  senderName: string;
  senderEmployeeId: string;
  senderRole: "manager" | "employee" | "owner";
  senderTitle?: string;
  senderAvatarUrl?: string | null;
  text: string;
  attachments: EmployeeChatAttachment[];
  createdAt: string;
}

export interface EmployeeChatUserPreference {
  userId: string;
  muted: boolean;
  lastReadAt: string;
  lastReadMessageId?: string | null;
  updatedAt: string;
}

export interface EmployeeChatHistorySnapshot {
  id: string;
  label: string;
  note?: string;
  settings: EmployeeChatSettings;
  publishedAt: string;
  publishedByUserId: string;
  publishedByName: string;
  isRollbackSnapshot?: boolean;
}

export interface EmployeeChatOwnerConfigState {
  draft: EmployeeChatSettings;
  published: EmployeeChatSettings;
  hasUnpublishedDraft: boolean;
  publishedVersionNumber: number;
  lastSavedAt?: string | null;
  lastPublishedAt?: string | null;
  lastPublishedBy?: string | null;
  history: EmployeeChatHistorySnapshot[];
}

export interface EmployeeChatSummary {
  enabled: boolean;
  isOpen: boolean;
  chatTitle: string;
  supervisionNotice: string;
  unreadCount: number;
  privateUnreadCount?: number;
  totalUnreadCount?: number;
  totalMessages: number;
  muted: boolean;
  soundEnabledByDefault: boolean;
  lastMessage?: {
    id: string;
    senderName: string;
    text: string;
    hasAttachments: boolean;
    createdAt: string;
  } | null;
}

export interface EmployeeChatStateResponse {
  config: EmployeeChatSettings;
  messages: EmployeeChatMessage[];
  unreadCount: number;
  myPreference: EmployeeChatUserPreference;
  onlineCount: number;
  participantsCount: number;
}

export interface EmployeePrivateMessage {
  id: string;
  threadKey: string;
  senderUserId: string;
  senderName: string;
  senderEmployeeId: string;
  senderRole: "manager" | "employee" | "owner";
  senderTitle?: string;
  senderAvatarUrl?: string | null;
  recipientUserId: string;
  recipientName: string;
  recipientEmployeeId: string;
  recipientRole: "manager" | "employee" | "owner";
  text: string;
  attachments: EmployeeChatAttachment[];
  createdAt: string;
  readAt?: string | null;
  pendingLocal?: boolean;
}

export interface EmployeeChatPeerThread {
  peerUserId: string;
  name: string;
  employeeId: string;
  role: "manager" | "employee" | "owner";
  title?: string;
  avatarUrl?: string | null;
  isOnline: boolean;
  unreadCount: number;
  lastMessage?: {
    id: string;
    senderUserId: string;
    text: string;
    hasAttachments: boolean;
    createdAt: string;
  } | null;
}

export interface EmployeePrivateMessagesResponse {
  peer: EmployeeChatPeerThread;
  messages: EmployeePrivateMessage[];
  config: EmployeeChatSettings;
}

// ============================================================
// نظام متعدد الجهات والشركات في مركز المالك الرئيسي (Multi-Tenant Organizations)
// ============================================================

export type OrganizationCategory = "government" | "company" | "authority" | "institution";
export type OrganizationStatus = "active" | "suspended";
export type OrganizationSubscriptionPlan = "trial" | "standard" | "enterprise" | "government" | "custom";
export type OrganizationSubscriptionStatus = "active" | "expiring_soon" | "expired" | "suspended";
export type OrganizationTargetApps = "both" | "manager" | "employee";

export interface OrganizationIdentityConfig {
  organizationName: string;
  englishName: string;
  organizationSubtitle: string;
  departmentName: string;
  systemName: string;
  slogan: string;
  logoDataUrl: string | null;
  headerBannerUrl?: string | null;
  allowSelfRegistration: boolean;
}

export interface OrganizationLoginDesignConfig {
  loginBgImageUrl: string | null;
  loginWelcomeTitle: string;
  loginWelcomeSubtitle: string;
  loginOverlayOpacity: number; // 20..90
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  cardStyle: "glass" | "solid" | "executive_border";
}

export interface OrganizationSectionRule {
  tabId: string;
  label: string;
  enabled: boolean;
  targetApps: OrganizationTargetApps;
  customLabel?: string;
}

export interface OrganizationSubscriptionConfig {
  plan: OrganizationSubscriptionPlan;
  status: OrganizationSubscriptionStatus;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  maxUsers: number;
  priceLabel?: string;
  notes?: string;
}

export interface OrganizationConfigPayload {
  identity: OrganizationIdentityConfig;
  loginDesign: OrganizationLoginDesignConfig;
  managerDesign: AppDesignConfig;
  employeeDesign: AppDesignConfig;
  sectionRules: OrganizationSectionRule[];
  defaultManagerPermissions: ManagerPermissionKey[];
  updatedAt: string;
  updatedBy?: string;
}

export interface OrganizationConfigHistorySnapshot {
  id: string;
  version: number;
  label: string;
  note?: string;
  config: OrganizationConfigPayload;
  publishedAt: string;
  publishedByUserId: string;
  publishedByName: string;
  isRollbackSnapshot?: boolean;
}

export interface OrganizationConfigState {
  draft: OrganizationConfigPayload;
  published: OrganizationConfigPayload;
  hasUnpublishedDraft: boolean;
  publishedVersion: number;
  lastSavedAt?: string | null;
  lastPublishedAt?: string | null;
  lastPublishedBy?: string | null;
  history: OrganizationConfigHistorySnapshot[];
}

export interface OrganizationLiveStats {
  totalUsers: number;
  managersCount: number;
  employeesCount: number;
  activeUsersCount: number;
  pendingUsersCount: number;
  suspendedUsersCount: number;
  seatUsagePercent: number;
  recordsCount: number;
  chatMessagesCount: number;
  customSectionsCount: number;
  computedSubscriptionStatus: OrganizationSubscriptionStatus;
  daysRemaining: number | null;
}

export interface OrganizationRecord {
  id: string;
  code: string;
  slug: string;
  name: string;
  englishName?: string;
  category: OrganizationCategory;
  status: OrganizationStatus;
  isDefaultRaseen?: boolean;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  subscription: OrganizationSubscriptionConfig;
  configState: OrganizationConfigState;
  lastActivityAt?: string | null;
  lastActivitySummary?: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  stats?: OrganizationLiveStats;
}

export interface PublicOrganizationInfo {
  id: string;
  code: string;
  slug: string;
  name: string;
  englishName?: string;
  category: OrganizationCategory;
  status: OrganizationStatus;
  isDefaultRaseen?: boolean;
  identity: OrganizationIdentityConfig;
  loginDesign: OrganizationLoginDesignConfig;
  publishedVersion: number;
  lastPublishedAt?: string | null;
}

export interface OrganizationActivityEvent {
  id: string;
  organizationId: string;
  organizationName: string;
  actorUserId: string;
  actorName: string;
  actorRole: "owner" | "manager" | "employee";
  action: string;
  moduleKey: string;
  timestamp: string;
  date: string; // YYYY-MM-DD
}

export type OrganizationReportPeriod = "daily" | "monthly" | "yearly";

export interface OrganizationAnalyticsRow {
  organizationId: string;
  code: string;
  slug: string;
  name: string;
  category: OrganizationCategory;
  status: OrganizationStatus;
  subscriptionPlan: OrganizationSubscriptionPlan;
  subscriptionStatus: OrganizationSubscriptionStatus;
  endDate: string;
  totalUsers: number;
  managersCount: number;
  employeesCount: number;
  activeUsersCount: number;
  maxUsers: number;
  seatUsagePercent: number;
  periodEventsCount: number;
  recordsCount: number;
  customSectionsCount: number;
  lastActivityAt: string | null;
  topSections: Array<{ moduleKey: string; label: string; count: number }>;
}

export interface OrganizationSectionUsageStat {
  moduleKey: string;
  label: string;
  count: number;
  sharePercent: number;
}

export interface OrganizationAnalyticsReport {
  period: OrganizationReportPeriod;
  referenceDate: string;
  periodLabel: string;
  generatedAt: string;
  summary: {
    totalOrganizations: number;
    activeOrganizations: number;
    suspendedOrganizations: number;
    expiringSoonCount: number;
    expiredCount: number;
    totalUsers: number;
    totalManagers: number;
    totalEmployees: number;
    totalPeriodActions: number;
    totalOperationalRecords: number;
  };
  organizations: OrganizationAnalyticsRow[];
  sectionUsage: OrganizationSectionUsageStat[];
}

export interface SavedOrganizationReportRecord {
  id: string;
  period: OrganizationReportPeriod;
  periodLabel: string;
  referenceDate: string;
  generatedAt: string;
  generatedByUserId: string;
  generatedByName: string;
  report: OrganizationAnalyticsReport;
}

// ===== Key Management & Shift Handover System (Employee & Manager Apps Only) =====
export type ManagedKeyCategory = "main" | "emergency_floor";
export type KeyShiftId = "shift_1" | "shift_2" | "shift_3";
export type KeyCheckStatus = "present" | "missing";

export interface ManagedKeyItem {
  id: string;
  organizationId?: string;
  order: number;
  name: string;
  category: ManagedKeyCategory;
  floorLabel?: string;
  active: boolean;
  createdAt: string;
  updatedAt?: string;
  createdByName?: string;
  updatedByName?: string;
}

export interface KeyHandoverCheckItem {
  keyId: string;
  keyName: string;
  category: ManagedKeyCategory;
  status: KeyCheckStatus;
  note?: string;
}

export interface KeyHandoverRecord {
  id: string;
  organizationId?: string;
  code: string;
  date: string;
  dayName: string;
  time: string;
  shiftId: KeyShiftId;
  shiftLabel: string;
  shiftHours: string;
  receiverUserId: string;
  receiverName: string;
  receiverEmployeeId: string;
  handoverUserId?: string | null;
  handoverName: string;
  receiverSignature: string;
  handoverSignature: string;
  items: KeyHandoverCheckItem[];
  totalKeys: number;
  presentCount: number;
  missingCount: number;
  missingKeyNames: string[];
  allPresent: boolean;
  notes?: string;
  createdAt: string;
}

export interface KeyShiftStatusSummary {
  shiftId: KeyShiftId;
  shiftLabel: string;
  shiftHours: string;
  status: "complete" | "missing" | "pending";
  latestHandover: KeyHandoverRecord | null;
}

export interface KeyManagementSummaryPayload {
  keys: ManagedKeyItem[];
  handovers: KeyHandoverRecord[];
  shiftStatuses: KeyShiftStatusSummary[];
  stats: {
    totalApprovedKeys: number;
    latestPresentCount: number;
    latestMissingCount: number;
    latestHandover: KeyHandoverRecord | null;
    totalHandoversCount: number;
    todayHandoversCount: number;
    missingAlertsCount: number;
  };
  employees: Array<{ id: string; name: string; employeeId: string; title?: string }>;
}

// ===== Maintenance Management System (Owner-Controlled with Isolated Officer & Long-Term Projects) =====
export type MaintenanceTicketStatus =
  | "new"
  | "in_progress"
  | "project"
  | "completed_pending_approval"
  | "closed";

export type MaintenancePriority = "low" | "medium" | "high" | "urgent";

export type MaintenanceProjectExecutionStatus =
  | "planned"
  | "in_progress"
  | "on_hold"
  | "completed";

export interface MaintenanceUserPermissions {
  canViewOwnTickets: boolean;
  canViewAllTickets: boolean;
  canSubmitTickets: boolean;
  canEditTickets: boolean;
  canConvertToProject: boolean;
  canAddProjectUpdates: boolean;
  canCloseTickets: boolean;
  canApproveCompletion: boolean;
}

export interface MaintenanceSystemConfig {
  organizationId: string;
  enabled: boolean;
  publishedToEmployees: boolean;
  publishedToManagers: boolean;
  sectionTitle: string;
  sectionDescription: string;
  requireClosingPhotos: boolean;
  categories: string[];
  officerUserIds: string[];
  isolatedOfficerUserIds: string[];
  defaultEmployeePermissions: MaintenanceUserPermissions;
  defaultOfficerPermissions: MaintenanceUserPermissions;
  userPermissions: Record<string, MaintenanceUserPermissions>;
  updatedAt: string;
  updatedByName?: string;
}

export interface MaintenanceAttachment {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
  kind: "image" | "file";
  uploadedByUserId: string;
  uploadedByName: string;
  uploadedAt: string;
  stage: "report" | "progress" | "project_update" | "closing";
}

export interface MaintenanceStageLog {
  id: string;
  timestamp: string;
  action:
    | "created"
    | "status_updated"
    | "edited"
    | "converted_to_project"
    | "project_update_added"
    | "closed"
    | "approved"
    | "reopened";
  fromStatus?: MaintenanceTicketStatus;
  toStatus?: MaintenanceTicketStatus;
  actorUserId: string;
  actorName: string;
  actorRole: string;
  note: string;
  attachmentsCount?: number;
}

export interface MaintenanceProjectUpdate {
  id: string;
  date: string;
  createdAt: string;
  authorUserId: string;
  authorName: string;
  title: string;
  reportText: string;
  progressPercent: number;
  statusSnapshot: MaintenanceProjectExecutionStatus;
  attachments: MaintenanceAttachment[];
}

export interface MaintenanceProjectDetails {
  title: string;
  startDate: string;
  endDate: string;
  executionStatus: MaintenanceProjectExecutionStatus;
  progressPercent: number;
  contractorOrTeam?: string;
  convertedAt: string;
  convertedByUserId: string;
  convertedByName: string;
  updates: MaintenanceProjectUpdate[];
}

export interface MaintenanceClosingDetails {
  closedAt: string;
  closedByUserId: string;
  closedByName: string;
  completionReport: string;
  finalPhotos: MaintenanceAttachment[];
  approvedAt?: string | null;
  approvedByUserId?: string | null;
  approvedByName?: string | null;
}

export interface MaintenanceTicket {
  id: string;
  organizationId: string;
  code: string;
  title: string;
  category: string;
  location: string;
  description: string;
  priority: MaintenancePriority;
  status: MaintenanceTicketStatus;
  reporterUserId: string;
  reporterName: string;
  reporterEmployeeId: string;
  assignedOfficerId?: string | null;
  assignedOfficerName?: string | null;
  reportAttachments: MaintenanceAttachment[];
  isProject: boolean;
  project?: MaintenanceProjectDetails | null;
  closing?: MaintenanceClosingDetails | null;
  timeline: MaintenanceStageLog[];
  createdAt: string;
  updatedAt: string;
}

export type MaintenanceReportPeriod = "daily" | "monthly" | "semiannual" | "annual";

export interface MaintenanceSummaryPayload {
  config: MaintenanceSystemConfig;
  effectivePermissions: MaintenanceUserPermissions;
  isMaintenanceOnly: boolean;
  isOfficer: boolean;
  canAccessSection: boolean;
  tickets: MaintenanceTicket[];
  stats: {
    total: number;
    newCount: number;
    inProgressCount: number;
    projectsCount: number;
    pendingApprovalCount: number;
    closedCount: number;
  };
  users?: Array<{
    id: string;
    name: string;
    username?: string | null;
    employeeId: string;
    phone?: string;
    role: "owner" | "manager" | "employee";
    title?: string;
    isMaintenanceOfficer?: boolean;
    maintenanceOnlyAccess?: boolean;
  }>;
}



