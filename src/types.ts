export type ModelId = "gemini-3.8-flash" | "gemini-3.1-flash-lite" | "gemini-4-argon";

export type ResponseTone = "concise" | "balanced" | "creative";

export type ThemeMode = "light" | "dark" | "system";

export interface AuthUser {
  id: string;
  name: string;
  employeeId: string;
  phone: string;
  role: "manager" | "employee";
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
  geofenceRadiusMeters: number;
  hqCoords: { lat: number; lng: number };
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
  coords: { lat: number; lng: number };
  distanceMeters: number;
  isWithinRadar: boolean;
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
    | "control_task_update";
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

export interface SiteHandoverRecord {
  id: string;
  code: string;
  actionType: "takeover" | "handover";
  branchId: string;
  branchName: string;
  userId: string;
  employeeName: string;
  employeeId: string;
  date: string;
  time: string;
  timestamp: string;
  coords: { lat: number; lng: number };
  distanceMeters: number;
  allowedRadius: number;
  notes?: string;
  attachments?: string[];
  checklist?: {
    perimeterSecured?: boolean;
    keysHandedOver?: boolean;
    walkieTalkiesCharged?: boolean;
    emergencyExitsClear?: boolean;
    camerasFunctional?: boolean;
  };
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



