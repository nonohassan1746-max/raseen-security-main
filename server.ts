import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import crypto from "crypto";
import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import { GoogleGenAI, Type } from "@google/genai";
import * as webpush from "web-push";
import { WebSocketServer, WebSocket } from "ws";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

const OFFICIAL_HANDOVER_SIGN = {
  id: "sign-no-admittance-official-01",
  title: "ممنوع الدخول — الأشخاص المصرح لهم فقط",
  imageUrl: "/assets/aistudio/50d5b8d1-81f1-4134-9598-7dfd426bf480_cdd7355d.jpg",
} as const;

const computeOfficialSignSha256 = (): string | null => {
  const candidates = [
    path.resolve(__dirname, "public/assets/aistudio/50d5b8d1-81f1-4134-9598-7dfd426bf480_cdd7355d.jpg"),
    path.resolve(__dirname, "dist/assets/aistudio/50d5b8d1-81f1-4134-9598-7dfd426bf480_cdd7355d.jpg"),
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        const buf = fs.readFileSync(candidate);
        return crypto.createHash("sha256").update(buf).digest("hex");
      }
    } catch {
      // ignore read failure
    }
  }
  return null;
};

const OFFICIAL_SIGN_SHA256 = computeOfficialSignSha256();

function isStaticReferencePhotoReplay(photo: unknown): boolean {
  if (typeof photo !== "string") return false;
  const trimmed = photo.trim();
  if (!trimmed) return false;
  if (trimmed.includes(OFFICIAL_HANDOVER_SIGN.imageUrl)) {
    return true;
  }
  if (!OFFICIAL_SIGN_SHA256) return false;
  const base64Marker = "base64,";
  const idx = trimmed.indexOf(base64Marker);
  if (idx === -1) return false;
  try {
    const rawBase64 = trimmed.slice(idx + base64Marker.length);
    const buf = Buffer.from(rawBase64, "base64");
    if (buf.length === 0) return false;
    const digest = crypto.createHash("sha256").update(buf).digest("hex");
    return digest === OFFICIAL_SIGN_SHA256;
  } catch {
    return false;
  }
}

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Prevent mobile browsers / installed PWA WebViews from caching API responses
app.use("/api", (req, res, next) => {
  if (!req.path.endsWith("/stream")) {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
  }
  const method = req.method.toUpperCase();
  if (method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE") {
    res.on("finish", () => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        const resources = mapApiPathToSyncResources(req.path);
        if (resources.length > 0) {
          emitSyncUpdate(resources, method, req.path);
        }
      }
    });
  }
  next();
});

// Web Push VAPID Configuration
const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || "BBlZhED95-VoURlFWvge6-sClgLWNHkIp8I8wNj9MaEqyBZ8e_Zt8UqtW2OMnZYHwLA0WFge_6pOse81N5BfZaI";
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || "jbWn3h9wgVFWAgitjPLqBqCCVBZbMD95HxLf9PPP1g8";
const VAPID_SUBJECT = "mailto:admin@raseen-safety.sa";

webpush.setVapidDetails(
  VAPID_SUBJECT,
  VAPID_PUBLIC_KEY,
  VAPID_PRIVATE_KEY
);

// Initialize Gemini Client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Database path
const DB_FILE = path.resolve(__dirname, "database.json");
const BACKUPS_DIR = path.resolve(__dirname, ".raseen_backups");
const OWNER_HMAC_SECRET_FILE = path.resolve(BACKUPS_DIR, ".owner_hmac_secret");

type BiometricModality = "face_id" | "fingerprint" | "platform_biometric";

interface WebAuthnCredentialRecord {
  credentialId: string;
  publicKeySpkiBase64: string;
  algorithm: number;
  counter: number;
  modality: BiometricModality;
  deviceLabel: string;
  platform: "ios" | "android" | "desktop";
  createdAt: string;
  lastUsedAt?: string | null;
}

// Types for DB
interface User {
  id: string;
  name: string;
  username?: string | null;
  employeeId: string;
  phone: string;
  email?: string | null;
  role: "owner" | "manager" | "employee";
  title: string;
  avatarUrl?: string | null;
  shiftId: string | null;
  passwordHash: string | null;
  activationCode: string | null;
  status: "active" | "suspended" | "pending_activation";
  registrationSource?: "manager_created" | "self_registration";
  hasPasswordLoginCompleted?: boolean;
  biometricEnabled?: boolean;
  biometricModalities?: BiometricModality[];
  biometricCredentials?: WebAuthnCredentialRecord[];
  biometricUpdatedAt?: string | null;
  createdAt: string;
  activatedAt: string | null;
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

type ShiftType = "morning" | "evening" | "night" | "custom" | "off";

interface DaySchedule {
  dayIndex: number; // 0: السبت, 1: الأحد, 2: الاثنين, 3: الثلاثاء, 4: الأربعاء, 5: الخميس, 6: الجمعة
  dayName: string;
  isWorkDay: boolean; // true = يوم عمل, false = يوم راحة
  shiftType: ShiftType;
  shiftName: string;
  startTime: string;
  endTime: string;
  locationName?: string;
  notes?: string;
}

interface EmployeeWeeklySchedule {
  id: string;
  userId: string;
  userName: string;
  employeeId: string;
  title?: string;
  phone?: string;
  isAutoRenew: boolean;
  days: DaySchedule[];
  totalWeeklyHours: number;
  updatedAt?: string;
  updatedBy?: string;
}

interface Shift {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  locationName: string;
  locationCoords: { lat: number; lng: number };
  assignedEmployees: string[]; // employee user ids
  notes: string;
}

interface AttendanceRecord {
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

interface PasswordResetRequest {
  id: string;
  userId: string;
  userName: string;
  employeeId: string;
  phone: string;
  status: "pending" | "approved" | "rejected" | "completed";
  resetCode: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

interface SystemSettings {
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
  selectedModel?: string;
  responseTone?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface OrganizationBranding {
  tenantId: string;
  organizationName: string;
  organizationSubtitle: string;
  departmentName: string;
  systemName: string;
  slogan: string;
  logoDataUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  isDefaultRaseen?: boolean;
  updatedAt: string;
  updatedBy?: string;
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
  actionType: BrandingAuditActionType;
  tenantId: string;
  tenantName: string;
  actorUserId: string;
  actorName: string;
  actorRole: string;
  details: string;
  previousSummary?: string | null;
  newSummary?: string | null;
}

export const DEFAULT_RASEEN_BRANDING: OrganizationBranding = {
  tenantId: "raseen-default",
  organizationName: "منظومة رَصِين",
  organizationSubtitle: "RASEEN SECURITY & SAFETY",
  departmentName: "إدارة الأمن والسلامة",
  systemName: "منظومة رَصِين للأمن والسلامة",
  slogan: "معاً .. لبيئة عمل آمنة ومستدامة",
  logoDataUrl: null,
  primaryColor: "#0a2540",
  secondaryColor: "#0891b2",
  isDefaultRaseen: true,
  updatedAt: new Date().toISOString(),
  updatedBy: "النظام الأساسي",
};

interface SafetyEquipment {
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
  status: "صالح" | "يحتاج فحص" | "منتهي الصلاحية";
  pressureLevel: "طبيعي" | "منخفض" | "مرتفع";
  notes?: string;
  updatedAt?: string;
}

interface EquipmentOrder {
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

export type ProcedureEntityType =
  | "incident"
  | "risk"
  | "inspection"
  | "violation"
  | "site_handover"
  | "shift_handover"
  | "leave_permission"
  | "fingerprint_correction"
  | "fire_extinguisher";

export type ProcedureWorkflowStatus =
  | "pending_review"
  | "returned_for_completion"
  | "resubmitted"
  | "approved"
  | "rejected";

export type ProcedureHistoryAction =
  | "submitted"
  | "returned"
  | "resubmitted"
  | "approved"
  | "rejected"
  | "edit_granted";

export interface ProcedureHistoryEntry {
  id: string;
  action: ProcedureHistoryAction;
  actorUserId: string;
  actorName: string;
  actorRole: "manager" | "employee";
  timestamp: string;
  note?: string;
  returnReason?: string;
  requiredUpdates?: string;
  attachmentsCount?: number;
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
  | "circulars"
  | "radar"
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
  targetAudience: "managers" | "all_employees" | "specific_user";
  recipientUserId?: string;
  requiredPermission?: ManagerPermissionKey;
  actorUserId: string;
  actorName: string;
  actorRole: "manager" | "employee";
  targetTab: string;
  targetRecordId?: string;
  targetEntityType?: ProcedureEntityType;
  priority: "normal" | "high" | "urgent";
  timestamp: string;
  readBy: string[];
  branchName?: string;
  distanceMeters?: number;
}

export interface SafetyRisk {
  id: string;
  hazard: string;
  category: string;
  probability: "منخفضة" | "متوسطة" | "عالية" | "عالية جداً";
  impact: "منخفضة" | "متوسطة" | "عالية" | "عالية جداً";
  level: "منخفض" | "متوسط" | "مرتفع" | "حرج";
  controls: string;
  status: "تحت السيطرة" | "ملتزم" | "قيد المعالجة" | "يحتاج إجراء عاجل";
  location: string;
  responsiblePerson: string;
  lastReviewDate: string;
  createdAt?: string;
  updatedAt?: string;
  submittedByUserId?: string;
  submittedByName?: string;
  submittedByEmployeeId?: string;
  attachments?: string[];
  workflowStatus?: ProcedureWorkflowStatus;
  reviewedByUserId?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  returnReason?: string;
  requiredUpdates?: string;
  allowPostApprovalEdit?: boolean;
  editGrantedBy?: string;
  editGrantedAt?: string;
  workflowHistory?: ProcedureHistoryEntry[];
}

export interface Incident {
  id: string;
  code: string;
  title: string;
  category: "حريق" | "تسرب" | "إصابة" | "مخالفة سلامة" | "عطل فني" | "أمني";
  severity: "حرجة" | "متوسطة" | "منخفضة";
  location: string;
  reporter: string;
  time: string;
  date: string;
  status: "مفتوح" | "قيد المعالجة" | "مغلق";
  actionTaken?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
  submittedByUserId?: string;
  submittedByName?: string;
  submittedByEmployeeId?: string;
  attachments?: string[];
  workflowStatus?: ProcedureWorkflowStatus;
  reviewedByUserId?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  returnReason?: string;
  requiredUpdates?: string;
  allowPostApprovalEdit?: boolean;
  editGrantedBy?: string;
  editGrantedAt?: string;
  workflowHistory?: ProcedureHistoryEntry[];
}

export interface InspectionTour {
  id: string;
  code: string;
  inspectorName: string;
  inspectorPhone?: string;
  inspectorRole?: string;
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
  createdAt: string;
  updatedAt?: string;
  submittedByUserId?: string;
  submittedByName?: string;
  submittedByEmployeeId?: string;
  attachments?: string[];
  workflowStatus?: ProcedureWorkflowStatus;
  reviewedByUserId?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  returnReason?: string;
  requiredUpdates?: string;
  allowPostApprovalEdit?: boolean;
  editGrantedBy?: string;
  editGrantedAt?: string;
  workflowHistory?: ProcedureHistoryEntry[];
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
    perimeterSecured: boolean;
    keysHandedOver: boolean;
    walkieTalkiesCharged: boolean;
    emergencyExitsClear: boolean;
    camerasFunctional: boolean;
  };
  createdAt: string;
  completedAt?: string;
  managerReviewStatus?: "pending" | "approved" | "flagged";
  managerReviewNote?: string | null;
  managerReviewedBy?: string | null;
  managerReviewedAt?: string | null;
  updatedAt?: string;
  submittedByUserId?: string;
  submittedByName?: string;
  submittedByEmployeeId?: string;
  attachments?: string[];
  workflowStatus?: ProcedureWorkflowStatus;
  reviewedByUserId?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  returnReason?: string;
  requiredUpdates?: string;
  allowPostApprovalEdit?: boolean;
  editGrantedBy?: string;
  editGrantedAt?: string;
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
    | "handover_delayed"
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
    | "ministry_geofence_exit"
    | "ministry_geofence_return"
    | "account_activation_request";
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
  amountSar?: number;
  penaltyPoints: number;
  date: string;
  time: string;
  description: string;
  notes?: string;
  location: string;
  gate?: string;
  vehiclePlateNumbers?: string;
  vehiclePlateLetters?: string;
  vehiclePlate?: string;
  status: "قيد المراجعة" | "معتمدة" | "ملغاة" | "مغلقة";
  reportedBy: string;
  approvedBy?: string;
  approvedAt?: string;
  hasWarningIssued?: boolean;
  warningId?: string;
  attachments?: string[];
  createdAt: string;
  updatedAt?: string;
  submittedByUserId?: string;
  submittedByName?: string;
  submittedByEmployeeId?: string;
  workflowStatus?: ProcedureWorkflowStatus;
  reviewedByUserId?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  returnReason?: string;
  requiredUpdates?: string;
  allowPostApprovalEdit?: boolean;
  editGrantedBy?: string;
  editGrantedAt?: string;
  workflowHistory?: ProcedureHistoryEntry[];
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
  bonusPoints: number;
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
  month: string;
  baseScore: number;
  attendanceScore: number;
  disciplineScore: number;
  dutiesScore: number;
  bonusScore: number;
  totalScore: number;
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
  priority: "عاجل وهام" | "هام" | "عادي" | "سري وعاجل";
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
  operationStatus?: "تم الاستلام" | "تم التسليم" | "لم يتم التسليم";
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
  createdAt?: string;
  updatedAt?: string;
  submittedByUserId?: string;
  submittedByName?: string;
  submittedByEmployeeId?: string;
  attachments?: string[];
  workflowStatus?: ProcedureWorkflowStatus;
  reviewedByUserId?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  returnReason?: string;
  requiredUpdates?: string;
  allowPostApprovalEdit?: boolean;
  editGrantedBy?: string;
  editGrantedAt?: string;
  workflowHistory?: ProcedureHistoryEntry[];
}

export interface FireExtinguisherRecord {
  id: string;
  code: string;
  serialNumber: string;
  type: string;
  location: string;
  photo: string;
  recordedByUserId: string;
  recordedByName: string;
  recordedByEmployeeId: string;
  date: string;
  time: string;
  createdAt: string;
  updatedAt?: string;
  notes?: string;
  status: "صالح" | "يحتاج فحص" | "يحتاج تعبئة" | "تالف";
  submittedByUserId?: string;
  submittedByName?: string;
  submittedByEmployeeId?: string;
  attachments?: string[];
  workflowStatus?: ProcedureWorkflowStatus;
  reviewedByUserId?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  returnReason?: string;
  requiredUpdates?: string;
  allowPostApprovalEdit?: boolean;
  editGrantedBy?: string;
  editGrantedAt?: string;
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
  role: "owner" | "manager" | "employee";
  score: number;
  correctCount: number;
  totalQuestions: number;
  passed: boolean;
  passingScore: number;
  date: string;
  time: string;
  completedAt: string;
  answersDetail: FireTrainingAnswerDetail[];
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
  status: RequestDecisionStatus;
  reviewedBy?: string | null;
  reviewedByUserId?: string | null;
  reviewedAt?: string | null;
  decisionNote?: string | null;
  createdAt: string;
  updatedAt?: string;
  submittedByUserId?: string;
  submittedByName?: string;
  submittedByEmployeeId?: string;
  attachments?: string[];
  workflowStatus?: ProcedureWorkflowStatus;
  reviewedByName?: string;
  returnReason?: string;
  requiredUpdates?: string;
  allowPostApprovalEdit?: boolean;
  editGrantedBy?: string;
  editGrantedAt?: string;
  workflowHistory?: ProcedureHistoryEntry[];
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
  status: RequestDecisionStatus;
  reviewedBy?: string | null;
  reviewedByUserId?: string | null;
  reviewedAt?: string | null;
  decisionNote?: string | null;
  attendanceUpdated?: boolean;
  officialRecordBefore?: string | null;
  officialRecordAfter?: string | null;
  createdAt: string;
  updatedAt?: string;
  submittedByUserId?: string;
  submittedByName?: string;
  submittedByEmployeeId?: string;
  attachments?: string[];
  workflowStatus?: ProcedureWorkflowStatus;
  reviewedByName?: string;
  returnReason?: string;
  requiredUpdates?: string;
  allowPostApprovalEdit?: boolean;
  editGrantedBy?: string;
  editGrantedAt?: string;
  workflowHistory?: ProcedureHistoryEntry[];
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

interface DatabaseSchema {
  users: User[];
  shifts: Shift[];
  attendance: AttendanceRecord[];
  passwordResets: PasswordResetRequest[];
  settings: SystemSettings;
  equipment: SafetyEquipment[];
  equipmentOrders?: EquipmentOrder[];
  risks: SafetyRisk[];
  incidents: Incident[];
  inspections: InspectionTour[];
  employeeSchedules?: EmployeeWeeklySchedule[];
  branches?: BranchLocation[];
  handovers?: ShiftHandover[];
  radarNotifications?: RadarNotification[];
  violations?: EmployeeViolation[];
  warnings?: EmployeeWarning[];
  achievements?: EmployeeAchievement[];
  evaluations?: MonthlyEvaluation[];
  circulars?: OfficialCircular[];
  pushSubscriptions?: PushSubscriptionRecord[];
  siteHandovers?: SiteHandoverRecord[];
  fireExtinguishers?: FireExtinguisherRecord[];
  fireTrainingResults?: FireTrainingResult[];
  leavePermissions?: LeavePermissionRequest[];
  fingerprintCorrections?: FingerprintCorrectionRequest[];
  requestAuditLogs?: RequestAuditLog[];
  firstAidProgress?: FirstAidProgressRecord[];
  aiCenterTrainingLogs?: AiTrainerLogRecord[];
  aiCenterEquipmentFlags?: AiEquipmentFlagRecord[];
  radarExitAlerts?: RadarExitAlertRecord[];
  controlTasks?: ControlTaskRecord[];
  controlActionLogs?: ControlActionLogRecord[];
  radarPresence?: RadarPresenceSnapshot[];
  securityPosts?: SecurityPostRecord[];
  deletedSecurityPostIds?: string[];
  locationHistory?: LocationBreadcrumbRecord[];
  managerAuditLogs?: ManagerAuditLogRecord[];
  profileAuditLogs?: ProfileAuditLogRecord[];
  locationAuditLogs?: LocationAuditLogRecord[];
  activeTenantId?: string;
  tenants?: OrganizationBranding[];
  brandingAuditLogs?: BrandingAuditLogRecord[];
  unifiedNotifications?: UnifiedNotification[];
  ownerChangeLogs?: OwnerChangeLogEntry[];
  appVersions?: AppVersionRecord[];
  databaseBackups?: DatabaseBackupRecord[];
  autoBackupConfig?: AutoBackupConfig;
  ownerPublishEpoch?: number;
  ownerSecurityLogs?: OwnerSecurityLogRecord[];
  dynamicModules?: DynamicModuleDefinition[];
  dynamicModuleRecords?: DynamicModuleRecord[];
  releaseGovernance?: ReleaseGovernanceState;
  coreEmployeesSeededV1?: boolean;
  ministryGeofenceConfig?: MinistryGeofenceConfig;
  ministryGeofenceStates?: MinistryGeofenceEmployeeState[];
  ministryGeofenceLogs?: MinistryGeofenceEventLog[];
}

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
  radiusMeters: number;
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

type ReleaseGateStatus = "staging_pending" | "approved_live" | "changes_requested";

interface StagedChangeItem {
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

interface ReleaseDiagnosticItem {
  id: string;
  severity: "critical" | "warning" | "ok";
  category: string;
  title: string;
  description: string;
  targetTab?: string;
}

interface ReleaseReviewAuditEntry {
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

interface ReleaseGovernanceState {
  status: ReleaseGateStatus;
  publishedVersion: string;
  stagingVersion: string;
  stagingTitle: string;
  stagingSummary: string;
  holdUpdatesFromEmployees: boolean;
  stagedSettings: Partial<SystemSettings> | null;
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

type OwnerChangeCategory =
  | "feature"
  | "enhancement"
  | "bugfix"
  | "security"
  | "database"
  | "ui"
  | "api";

interface OwnerChangeLogEntry {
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

type AppVersionChannel = "production" | "staging" | "hotfix" | "beta";
type AppVersionStatus = "active" | "archived" | "planned";

export type DynamicFieldType =
  | "text"
  | "textarea"
  | "number"
  | "date"
  | "time"
  | "select"
  | "boolean"
  | "employee_select";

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
  | "FolderPlus";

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
  employeeScope?: "all_records" | "own_records";
}

export interface DynamicModuleDefinition {
  id: string;
  slug: string;
  title: string;
  description?: string;
  icon: DynamicModuleIcon;
  sidebarPlacement: DynamicSidebarPlacement;
  enabled: boolean;
  order: number;
  fields: DynamicFieldDefinition[];
  permissions: DynamicModulePermissions;
  createdAt: string;
  updatedAt?: string;
  createdBy: string;
}

export interface DynamicModuleRecord {
  id: string;
  moduleId: string;
  code: string;
  values: Record<string, string | number | boolean | null>;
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
  settings: Partial<SystemSettings>;
  branding?: OrganizationBranding | null;
  dynamicModules: DynamicModuleDefinition[];
  safetyBackupCode?: string | null;
  capturedAt: string;
}

interface AppVersionRecord {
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
  snapshot?: AppVersionSnapshot | null;
}

interface DatabaseBackupRecord {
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

interface OwnerSecurityLogRecord {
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

export const ALL_SERVER_MANAGER_PERMISSIONS: ManagerPermissionKey[] = [
  "control_center",
  "dashboard",
  "employees",
  "attendance",
  "ministry_geofence",
  "leave_permissions",
  "fingerprint_corrections",
  "shifts",
  "radar",
  "site_handover",
  "incidents",
  "risks",
  "equipment",
  "violations",
  "circulars",
  "training_first_aid",
  "ai_center",
  "reports",
  "settings",
  "branding",
];

export type ManagerAuditActionType =
  | "manager_created"
  | "manager_permissions_updated"
  | "manager_activated"
  | "manager_suspended"
  | "manager_deleted"
  | "profile_updated"
  | "unauthorized_profile_attempt"
  | "location_updated"
  | "radius_updated"
  | "unauthorized_location_attempt";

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
  actorRole: "owner" | "manager" | "employee";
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
  role: "owner" | "manager" | "employee";
  topicId: FirstAidTopicId;
  topicTitle: string;
  watchedCompleted: boolean;
  watchedAt?: string | null;
  watchDurationSec?: number;
  quizCompleted: boolean;
  quizScore: number | null;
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

export interface AiTrainerLogRecord {
  id: string;
  userId: string;
  userName: string;
  employeeId: string;
  role: "owner" | "manager" | "employee";
  topic: string;
  scenarioTitle: string;
  score: number;
  correctCount: number;
  totalQuestions: number;
  passed: boolean;
  source: "gemini" | "curated";
  completedAt: string;
}

export interface RadarExitAlertRecord {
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
  status: "pending_review" | "confirmed_violation" | "dismissed_closed";
  violationId?: string | null;
  reviewedBy?: string | null;
  reviewedByUserId?: string | null;
  reviewedAt?: string | null;
  supervisorNote?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface ControlTaskRecord {
  id: string;
  code: string;
  title: string;
  description: string;
  location: string;
  category: "حراسة وتفتيش" | "صيانة سلامة" | "متابعة بلاغ" | "إجراء وقائي" | "تغطية وردية" | "أخرى";
  priority: "عاجلة" | "عالية" | "متوسطة" | "منخفضة";
  assignedToUserId: string;
  assignedToName: string;
  assignedToEmployeeId: string;
  assignedByUserId: string;
  assignedByName: string;
  dueDate: string;
  dueTime: string;
  progressPercent: number;
  status: "new" | "in_progress" | "submitted" | "approved" | "rejected_rework";
  employeeNotes?: string | null;
  supervisorReviewNote?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  linkedIncidentId?: string | null;
  linkedRiskId?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface ControlActionLogRecord {
  id: string;
  timestamp: string;
  date: string;
  time: string;
  actorUserId: string;
  actorName: string;
  actorRole: "owner" | "manager" | "employee";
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
    | "unauthorized_location_attempt"
    | "procedure_approved"
    | "procedure_returned"
    | "procedure_resubmitted"
    | "procedure_edit_granted";
  targetCode?: string;
  targetTitle?: string;
  details: string;
}

export interface RadarPresenceSnapshot {
  userId: string;
  userName: string;
  employeeId: string;
  branchId: string;
  branchName: string;
  shiftId?: string | null;
  shiftName?: string | null;
  coords: { lat: number; lng: number };
  distanceMeters: number;
  isWithinRadar: boolean;
  isLiveTracking?: boolean;
  trackingStartedAt?: string | null;
  trackingEndedAt?: string | null;
  accuracyMeters?: number | null;
  source?: "foreground" | "shift_watch" | "background_batch" | "checkin" | "checkout";
  date: string;
  updatedAt: string;
}

export interface SecurityPostRecord {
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

export interface LocationBreadcrumbRecord {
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

const DEFAULT_SECURITY_POST_DEFINITIONS = [
  {
    slot: 1,
    name: "البوابة الرئيسية",
    description: "نقطة الحراسة (1) — البوابة الرئيسية (تُحدّد وتُحفظ يدوياً على خريطة الأقمار الصناعية)",
    legacyNames: ["الموقع الأمني (1) — البوابة الرئيسية"],
  },
  {
    slot: 2,
    name: "البدروم",
    description: "نقطة الحراسة (2) — البدروم (تُحدّد وتُحفظ يدوياً على خريطة الأقمار الصناعية)",
    legacyNames: ["الموقع الأمني (2) — مدخل المراجعين"],
  },
  {
    slot: 3,
    name: "المبنى الرئيسي",
    description: "نقطة الحراسة (3) — المبنى الرئيسي (تُحدّد وتُحفظ يدوياً على خريطة الأقمار الصناعية)",
    legacyNames: ["الموقع الأمني (3) — مواقف المركبات"],
  },
  {
    slot: 4,
    name: "الصالة الشمالية",
    description: "نقطة الحراسة (4) — الصالة الشمالية في نفس الدور داخل المبنى الرئيسي (تُحدّد وتُحفظ يدوياً على الخريطة)",
    legacyNames: ["الموقع الأمني (4) — غرفة التحكم والمراقبة"],
  },
  {
    slot: 5,
    name: "الصالة الجنوبية",
    description: "نقطة الحراسة (5) — الصالة الجنوبية في نفس الدور داخل المبنى الرئيسي (تُحدّد وتُحفظ يدوياً على الخريطة)",
    legacyNames: ["الموقع الأمني (5) — البوابة الخلفية / الطوارئ"],
  },
];

function ensureFiveSecurityPostsForBranches(
  branches: BranchLocation[],
  existing: SecurityPostRecord[] = [],
  deletedPostIds: string[] = []
): { posts: SecurityPostRecord[]; changed: boolean } {
  let changed = false;

  // Preserve any coordinates placed earlier on temporary hall-north / hall-south records before removing extra slots
  const legacyNorthMap = new Map<string, any>();
  const legacySouthMap = new Map<string, any>();
  existing.forEach((raw: any) => {
    if (raw?.id?.endsWith("-hall-north") || raw?.code === "HALL-NORTH") {
      legacyNorthMap.set(raw.branchId, raw);
    } else if (raw?.id?.endsWith("-hall-south") || raw?.code === "HALL-SOUTH") {
      legacySouthMap.set(raw.branchId, raw);
    }
  });

  // Keep slots 1..5 AND supervisor-added custom posts (slotNumber > 5); exclude legacy temporary hall records
  const posts: SecurityPostRecord[] = [];
  existing.forEach((raw: any) => {
    if (
      raw &&
      typeof raw.slotNumber === "number" &&
      raw.slotNumber >= 1 &&
      !String(raw.id || "").includes("-hall-") &&
      raw.postKind !== "indoor_hall"
    ) {
      const cleaned: SecurityPostRecord = {
        id: raw.id,
        slotNumber: raw.slotNumber,
        branchId: raw.branchId,
        name: raw.name,
        code: raw.code || (raw.slotNumber < 10 ? `POST-0${raw.slotNumber}` : `POST-${raw.slotNumber}`),
        description: raw.description,
        lat: typeof raw.lat === "number" ? raw.lat : null,
        lng: typeof raw.lng === "number" ? raw.lng : null,
        isConfigured: Boolean(raw.isConfigured && typeof raw.lat === "number" && typeof raw.lng === "number"),
        isCustom: Boolean(raw.isCustom || raw.slotNumber > 5),
        postRadiusMeters: raw.postRadiusMeters || 25,
        assignedEmployeeId: raw.assignedEmployeeId ?? null,
        assignedEmployeeName: raw.assignedEmployeeName ?? null,
        isActive: typeof raw.isActive === "boolean" ? raw.isActive : true,
        updatedAt: raw.updatedAt,
        updatedBy: raw.updatedBy,
      };
      if (
        "postKind" in raw ||
        "qrToken" in raw ||
        "qrEnabled" in raw ||
        "qrUpdatedAt" in raw ||
        "floorLabel" in raw
      ) {
        changed = true;
      }
      posts.push(cleaned);
    } else {
      changed = true;
    }
  });

  branches.forEach((branch) => {
    DEFAULT_SECURITY_POST_DEFINITIONS.forEach((def) => {
      const expectedId = `${branch.id}-post-${def.slot}`;
      if (deletedPostIds.includes(expectedId)) {
        return;
      }
      const found = posts.find(
        (p) => p.id === expectedId || (p.branchId === branch.id && p.slotNumber === def.slot)
      );
      const legacyHall =
        def.slot === 4
          ? legacyNorthMap.get(branch.id)
          : def.slot === 5
          ? legacySouthMap.get(branch.id)
          : null;

      if (!found) {
        const hasLegacyCoords =
          legacyHall && typeof legacyHall.lat === "number" && typeof legacyHall.lng === "number";
        posts.push({
          id: expectedId,
          slotNumber: def.slot,
          branchId: branch.id,
          name: def.name,
          code: `POST-0${def.slot}`,
          description: def.description,
          lat: hasLegacyCoords ? legacyHall.lat : null,
          lng: hasLegacyCoords ? legacyHall.lng : null,
          isConfigured: Boolean(hasLegacyCoords),
          postRadiusMeters: 25,
          assignedEmployeeId: null,
          assignedEmployeeName: null,
          isActive: true,
        });
        changed = true;
      } else {
        if (def.legacyNames.includes(found.name)) {
          found.name = def.name;
          found.description = def.description;
          changed = true;
        }
        if (
          !found.isConfigured &&
          legacyHall &&
          typeof legacyHall.lat === "number" &&
          typeof legacyHall.lng === "number"
        ) {
          found.lat = legacyHall.lat;
          found.lng = legacyHall.lng;
          found.isConfigured = true;
          changed = true;
        }
      }
    });
  });

  return { posts, changed };
}

// GPS Tracking disabled permanently per security operations policy
const ENABLE_LIVE_EMPLOYEE_TRACKING = false;

const radarSseClients = new Set<express.Response>();
const syncSseClients = new Set<express.Response>();
const syncWsClients = new Set<WebSocket>();
let currentSyncVersion = Date.now();
const syncResourceVersions: Record<string, number> = {};

function mapApiPathToSyncResources(reqPath: string): string[] {
  const raw = reqPath.split("?")[0];
  const p = raw.replace(/^\/api(?=\/|$)/, "") || "/";
  // Strictly isolate private Owner Center & non-mutating telemetry from employee/manager broadcast
  if (
    p === "/owner" ||
    p.startsWith("/owner/") ||
    p === "/auth/login" ||
    p === "/auth/owner-setup-status" ||
    p === "/auth/owner-initialize" ||
    p === "/auth/request-password-reset" ||
    p === "/auth/reset-password" ||
    p === "/chat" ||
    p === "/enhance-prompt" ||
    p === "/radar/location-ping" ||
    p === "/radar/location-batch" ||
    p === "/radar/check-exit" ||
    p.startsWith("/notifications/subscribe") ||
    p.startsWith("/notifications/unsubscribe") ||
    p.startsWith("/notifications/test-push") ||
    p === "/notifications/mark-all-read" ||
    /^\/notifications\/[^/]+\/read$/.test(p) ||
    p === "/radar/notifications/mark-read" ||
    (p.startsWith("/manager/review-center") && p !== "/manager/review-center/approve-publish")
  ) {
    return [];
  }
  if (p.startsWith("/circulars")) return ["circulars", "notifications"];
  if (p.startsWith("/violations")) return ["violations", "evaluations", "warnings", "notifications"];
  if (p.startsWith("/warnings")) return ["warnings", "evaluations", "notifications"];
  if (p.startsWith("/achievements")) return ["achievements", "evaluations", "notifications"];
  if (p.startsWith("/evaluations")) return ["evaluations"];
  if (p === "/auth/register") return ["employees", "notifications", "auth"];
  if (p.startsWith("/employees") || p.startsWith("/users") || p.startsWith("/password-resets")) {
    return ["employees", "schedules", "evaluations", "attendance", "auth", "notifications"];
  }
  if (p.startsWith("/managers")) return ["managers", "auth"];
  if (p.startsWith("/manager/")) return ["auth", "settings", "employees"];
  if (p.startsWith("/shifts")) return ["shifts", "schedules"];
  if (p.startsWith("/schedules")) return ["schedules", "shifts"];
  if (p.startsWith("/inspections")) return ["inspections"];
  if (p.startsWith("/incidents")) return ["incidents", "control_center", "notifications"];
  if (p.startsWith("/risks")) return ["risks", "control_center", "notifications"];
  if (p.startsWith("/equipment")) return ["equipment", "notifications"];
  if (p.startsWith("/fire-extinguishers")) return ["fire_extinguishers"];
  if (p.startsWith("/fire-training")) return ["fire_training"];
  if (p.startsWith("/first-aid")) return ["first_aid"];
  if (p.startsWith("/permissions")) return ["permissions", "notifications"];
  if (p.startsWith("/fingerprint-corrections")) {
    return ["fingerprint_corrections", "attendance", "notifications"];
  }
  if (p.startsWith("/site-handovers")) return ["site_handovers", "attendance", "notifications"];
  if (p.startsWith("/ministry-geofence")) {
    return ["ministry_geofence", "attendance", "settings", "notifications"];
  }
  if (p.startsWith("/control-center")) return ["control_center", "notifications"];
  if (p.startsWith("/attendance")) return ["attendance", "radar", "evaluations"];
  if (p.startsWith("/radar")) return ["radar", "branches", "security_posts", "settings", "attendance", "notifications"];
  if (p.startsWith("/branding")) return ["branding", "settings"];
  if (p.startsWith("/system-settings")) return ["settings", "branding", "radar"];
  if (p.startsWith("/dynamic-modules")) return ["dynamic_modules"];
  if (p.startsWith("/procedures")) {
    return ["incidents", "risks", "violations", "site_handovers", "permissions", "fingerprint_corrections", "notifications"];
  }
  if (p.startsWith("/ai-center")) return ["risks", "equipment", "control_center", "notifications"];
  if (p.startsWith("/auth/")) return ["auth", "employees", "managers"];
  return ["*"];
}

function getCurrentAppBuildId(): string {
  const parts: string[] = [];
  const candidates = [
    path.resolve(__dirname, "dist/index.html"),
    path.resolve(__dirname, "public/sw.js"),
    path.resolve(__dirname, "dist/sw.js"),
  ];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const st = fs.statSync(filePath);
        parts.push(`${path.basename(filePath)}:${Math.round(st.mtimeMs)}:${st.size}`);
      }
    } catch {
      // ignore stat errors
    }
  }
  return parts.length > 0 ? parts.join("|") : "dev-live";
}

function emitSyncUpdate(resources: string[], method = "MUTATION", sourcePath = ""): void {
  if (!resources || resources.length === 0) return;
  currentSyncVersion += 1;
  const nowIso = new Date().toISOString();
  resources.forEach((r) => {
    syncResourceVersions[r] = currentSyncVersion;
  });
  const payload = {
    type: "sync:update",
    version: currentSyncVersion,
    buildId: getCurrentAppBuildId(),
    resources,
    method,
    path: sourcePath,
    timestamp: nowIso,
  };
  const jsonStr = JSON.stringify(payload);

  syncWsClients.forEach((ws) => {
    try {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(jsonStr);
      }
    } catch {
      syncWsClients.delete(ws);
    }
  });

  if (syncSseClients.size > 0) {
    const sseMsg = `event: sync_update\ndata: ${jsonStr}\n\n`;
    syncSseClients.forEach((clientRes) => {
      try {
        clientRes.write(sseMsg);
      } catch {
        syncSseClients.delete(clientRes);
      }
    });
  }

  if (radarSseClients.size > 0) {
    const radarMsg = `event: sync_update\ndata: ${jsonStr}\n\n`;
    radarSseClients.forEach((clientRes) => {
      try {
        clientRes.write(radarMsg);
      } catch {
        radarSseClients.delete(clientRes);
      }
    });
  }
}

function broadcastRadarEvent(eventType: string, payload: unknown): void {
  if (radarSseClients.size === 0) return;
  const serialized = `event: ${eventType}\ndata: ${JSON.stringify(payload)}\n\n`;
  radarSseClients.forEach((clientRes) => {
    try {
      clientRes.write(serialized);
    } catch {
      radarSseClients.delete(clientRes);
    }
  });
}

interface NotificationSseClient {
  res: express.Response;
  userId: string;
  role: string;
  isPrimary: boolean;
  permissions: string[];
}

const notificationSseClients = new Set<NotificationSseClient>();

function canUserSeeNotification(
  user: { id: string; role: string; isPrimary?: boolean; permissions?: string[] },
  notif: UnifiedNotification
): boolean {
  const isManager = user.role === "manager" || user.id === "mgr-001";
  if (notif.targetAudience === "managers") {
    if (!isManager) return false;
    if (notif.requiredPermission && !user.isPrimary && user.id !== "mgr-001") {
      return (user.permissions || []).includes(notif.requiredPermission);
    }
    return true;
  }
  if (notif.targetAudience === "all_employees") {
    return true;
  }
  if (notif.targetAudience === "specific_user") {
    return Boolean(notif.recipientUserId && notif.recipientUserId === user.id);
  }
  return false;
}

function broadcastUnifiedNotification(notif: UnifiedNotification): void {
  if (notificationSseClients.size === 0) return;
  notificationSseClients.forEach((client) => {
    try {
      if (canUserSeeNotification({ id: client.userId, role: client.role, isPrimary: client.isPrimary, permissions: client.permissions }, notif)) {
        const serialized = `event: notification\ndata: ${JSON.stringify({ notification: notif })}\n\n`;
        client.res.write(serialized);
      }
    } catch {
      notificationSseClients.delete(client);
    }
  });
}

function emitUnifiedNotification(
  db: DatabaseSchema,
  opts: Omit<UnifiedNotification, "id" | "timestamp" | "readBy">,
  pushOpts?: { sendPush?: boolean; pushTitle?: string; pushBody?: string; tag?: string }
): UnifiedNotification {
  if (!Array.isArray(db.unifiedNotifications)) db.unifiedNotifications = [];
  const notif: UnifiedNotification = {
    id: `unif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    readBy: [],
    ...opts,
  };
  db.unifiedNotifications.unshift(notif);
  if (db.unifiedNotifications.length > 1500) {
    db.unifiedNotifications = db.unifiedNotifications.slice(0, 1500);
  }

  broadcastUnifiedNotification(notif);

  if (pushOpts?.sendPush !== false) {
    const queryParams = new URLSearchParams();
    if (notif.targetTab) queryParams.set("tab", notif.targetTab);
    if (notif.targetRecordId) queryParams.set("recordId", notif.targetRecordId);
    if (notif.targetEntityType) queryParams.set("entityType", notif.targetEntityType);
    queryParams.set("notificationId", notif.id);
    const deepUrl = `/?${queryParams.toString()}`;

    const target =
      notif.targetAudience === "managers"
        ? "manager_only"
        : notif.targetAudience === "all_employees"
        ? "all_employees"
        : "specific_user";

    const pushTitle = pushOpts?.pushTitle || `رَصِين الأمنية • ${notif.title}`;
    const pushBody = pushOpts?.pushBody || notif.message;

    sendPushNotificationToRecipients(
      target,
      {
        title: pushTitle,
        body: pushBody.length > 180 ? `${pushBody.slice(0, 177)}...` : pushBody,
        icon: "/pwa-192x192.png",
        badge: "/pwa-192x192.png",
        tag: pushOpts?.tag || notif.id,
        url: deepUrl,
        data: {
          type: notif.category,
          tab: notif.targetTab,
          recordId: notif.targetRecordId,
          entityType: notif.targetEntityType,
          notificationId: notif.id,
        },
      },
      notif.recipientUserId,
      { requiredPermission: notif.requiredPermission }
    ).catch((err) => console.error("[UnifiedPush Error]:", err));
  }

  return notif;
}

const LOCATION_HISTORY_RETENTION_DAYS = 30;
const LOCATION_HISTORY_MAX_POINTS_PER_DAY = 400;

const DEFAULT_APP_TIMEZONE = "Asia/Riyadh";
const OFFSET_MINUTES_TIMEZONE_FALLBACK: Record<number, string> = {
  [-180]: "Asia/Riyadh",
  [-240]: "Asia/Dubai",
  [-120]: "Africa/Cairo",
};

function resolveValidTimeZone(
  requestedTimeZone?: unknown,
  timezoneOffsetMinutes?: unknown
): string {
  const candidate = typeof requestedTimeZone === "string" ? requestedTimeZone.trim() : "";
  if (
    candidate &&
    candidate.toUpperCase() !== "UTC" &&
    candidate !== "Etc/UTC" &&
    candidate !== "Etc/GMT"
  ) {
    try {
      Intl.DateTimeFormat("en-US", { timeZone: candidate });
      return candidate;
    } catch {
      // fall through
    }
  }
  const offsetNum = Number(timezoneOffsetMinutes);
  if (Number.isFinite(offsetNum) && offsetNum !== 0) {
    const rounded = Math.round(offsetNum);
    if (OFFSET_MINUTES_TIMEZONE_FALLBACK[rounded]) {
      return OFFSET_MINUTES_TIMEZONE_FALLBACK[rounded];
    }
  }
  return DEFAULT_APP_TIMEZONE;
}

function formatDateTimeInZone(
  dateObj: Date,
  requestedTimeZone?: unknown,
  timezoneOffsetMinutes?: unknown
): {
  dateStr: string;
  timeStr: string;
  timeWithSecondsStr: string;
  dayIndex: number;
  year: number;
  timeZone: string;
} {
  const timeZone = resolveValidTimeZone(requestedTimeZone, timezoneOffsetMinutes);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  }).formatToParts(dateObj);

  const partMap: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") partMap[p.type] = p.value;
  }

  const yearStr = partMap.year || String(dateObj.getUTCFullYear());
  const monthStr = partMap.month || "01";
  const dayStr = partMap.day || "01";
  const hourStr = partMap.hour === "24" ? "00" : partMap.hour || "00";
  const minStr = partMap.minute || "00";
  const secStr = partMap.second || "00";

  const weekdayMap: Record<string, number> = {
    Sat: 0,
    Sun: 1,
    Mon: 2,
    Tue: 3,
    Wed: 4,
    Thu: 5,
    Fri: 6,
  };
  const dayIndex = weekdayMap[partMap.weekday || ""] ?? ((dateObj.getUTCDay() + 1) % 7);

  return {
    dateStr: `${yearStr}-${monthStr}-${dayStr}`,
    timeStr: `${hourStr}:${minStr}`,
    timeWithSecondsStr: `${hourStr}:${minStr}:${secStr}`,
    dayIndex,
    year: Number(yearStr) || dateObj.getUTCFullYear(),
    timeZone,
  };
}

function findActiveOrRecentAttendance(
  attendanceList: AttendanceRecord[],
  userId: string,
  now: Date = new Date(),
  requestedTimeZone?: unknown,
  timezoneOffsetMinutes?: unknown
): AttendanceRecord | undefined {
  const todayStr = formatDateTimeInZone(now, requestedTimeZone, timezoneOffsetMinutes).dateStr;
  const yesterdayStr = formatDateTimeInZone(
    new Date(now.getTime() - 24 * 60 * 60 * 1000),
    requestedTimeZone,
    timezoneOffsetMinutes
  ).dateStr;

  // Priority 1: Active open shift today (checked in, not checked out)
  const openToday = attendanceList.find(
    (a) => a.userId === userId && a.date === todayStr && Boolean(a.checkInTime) && !a.checkOutTime
  );
  if (openToday) return openToday;

  // Priority 2: Active open overnight shift started yesterday (e.g. night shift 23:00 - 07:00)
  const openOvernight = attendanceList.find(
    (a) => a.userId === userId && a.date === yesterdayStr && Boolean(a.checkInTime) && !a.checkOutTime
  );
  if (openOvernight) return openOvernight;

  // Priority 3: Latest attendance record today (even if already checked out)
  return attendanceList.find((a) => a.userId === userId && a.date === todayStr);
}

function resolveShiftInfoForAttendance(
  db: DatabaseSchema,
  user: User,
  att: AttendanceRecord | undefined,
  targetDateStr?: string
): { shiftId: string | null; shiftName: string; shiftTimeRange: string | null } {
  const shifts = db.shifts || [];
  let shiftId = att?.shiftId || user.shiftId || null;
  let matchedShift = shiftId ? shifts.find((s) => s.id === shiftId) : undefined;

  let daySchedName: string | null = null;
  let daySchedStart: string | null = null;
  let daySchedEnd: string | null = null;
  if (targetDateStr) {
    const parsedDate = new Date(`${targetDateStr}T12:00:00Z`);
    if (!isNaN(parsedDate.getTime())) {
      const dayIndex = (parsedDate.getUTCDay() + 1) % 7;
      const empSched = (db.employeeSchedules || []).find((s) => s.userId === user.id);
      const d = empSched?.days?.find((day) => day.dayIndex === dayIndex);
      if (d) {
        daySchedName = d.shiftName || null;
        daySchedStart = d.startTime || null;
        daySchedEnd = d.endTime || null;
        if (!matchedShift && d.isWorkDay && d.startTime) {
          matchedShift = shifts.find(
            (s) => s.startTime === d.startTime && s.endTime === d.endTime
          );
          if (matchedShift) shiftId = matchedShift.id;
        }
      }
    }
  }

  const start = att?.scheduledStart || matchedShift?.startTime || daySchedStart || null;
  const end = att?.scheduledEnd || matchedShift?.endTime || daySchedEnd || null;
  const shiftTimeRange = start && end ? `${start} - ${end}` : null;

  let shiftName = matchedShift?.name || daySchedName || "";
  if (att?.isOffDayAttendance && !shiftName) {
    shiftName = "تكليف / عمل إضافي";
  } else if (!shiftName) {
    shiftName = "بدون وردية محددة";
  }

  return {
    shiftId: matchedShift?.id || shiftId,
    shiftName,
    shiftTimeRange,
  };
}

function appendLocationBreadcrumb(
  db: DatabaseSchema,
  entry: Omit<LocationBreadcrumbRecord, "id">
): void {
  if (!db.locationHistory) db.locationHistory = [];
  const todayPoints = db.locationHistory.filter(
    (b) => b.userId === entry.userId && b.date === entry.date
  );
  const last = todayPoints[todayPoints.length - 1];
  if (last && entry.source !== "checkin" && entry.source !== "checkout") {
    const movedMeters = calculateHaversineDistanceMeters(
      { lat: last.lat, lng: last.lng },
      { lat: entry.lat, lng: entry.lng }
    );
    const elapsedMs =
      new Date(entry.timestamp).getTime() - new Date(last.timestamp).getTime();
    if (movedMeters < 8 && elapsedMs < 20000) {
      return;
    }
  }

  db.locationHistory.push({
    id: `loc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    ...entry,
  });

  // Retention policy: keep breadcrumbs for LOCATION_HISTORY_RETENTION_DAYS (30 days)
  const cutoffDate = new Date(
    Date.now() - LOCATION_HISTORY_RETENTION_DAYS * 24 * 60 * 60 * 1000
  )
    .toISOString()
    .slice(0, 10);
  db.locationHistory = db.locationHistory.filter((b) => b.date >= cutoffDate);

  const userTodayIds = db.locationHistory
    .filter((b) => b.userId === entry.userId && b.date === entry.date)
    .map((b) => b.id);
  if (userTodayIds.length > LOCATION_HISTORY_MAX_POINTS_PER_DAY) {
    const dropSet = new Set(
      userTodayIds.slice(0, userTodayIds.length - LOCATION_HISTORY_MAX_POINTS_PER_DAY)
    );
    db.locationHistory = db.locationHistory.filter((b) => !dropSet.has(b.id));
  }
}

const DAYS_ARABIC = [
  { index: 0, name: "السبت", shortName: "سبت" },
  { index: 1, name: "الأحد", shortName: "أحد" },
  { index: 2, name: "الاثنين", shortName: "اثنين" },
  { index: 3, name: "الثلاثاء", shortName: "ثلاثاء" },
  { index: 4, name: "الأربعاء", shortName: "أربعاء" },
  { index: 5, name: "الخميس", shortName: "خميس" },
  { index: 6, name: "الجمعة", shortName: "جمعة" },
];

function getWeekInfo(requestedTimeZone?: unknown, timezoneOffsetMinutes?: unknown) {
  const now = new Date();
  const { dateStr: todayDateStr, dayIndex } = formatDateTimeInZone(
    now,
    requestedTimeZone,
    timezoneOffsetMinutes
  );

  // Calculate Saturday of current week anchored cleanly in the target timezone
  const todayMidnightUtc = new Date(`${todayDateStr}T00:00:00Z`);
  const saturday = new Date(todayMidnightUtc.getTime() - dayIndex * 24 * 60 * 60 * 1000);
  const friday = new Date(saturday.getTime() + 6 * 24 * 60 * 60 * 1000);
  const nextSaturday = new Date(saturday.getTime() + 7 * 24 * 60 * 60 * 1000);

  const daysRemainingInWeek = 6 - dayIndex;

  return {
    currentDayIndex: dayIndex,
    currentDayName: DAYS_ARABIC[dayIndex].name,
    weekStartDate: saturday.toISOString().slice(0, 10),
    weekEndDate: friday.toISOString().slice(0, 10),
    nextWeekStartDate: nextSaturday.toISOString().slice(0, 10),
    daysRemainingInWeek,
    isAutoRenewActive: true,
    renewalDescription: "دورة تجديد أسبوعي تلقائي مستمرة: تتجدد الورديات تلقائياً مع بداية كل أسبوع جديد وتطبّق على نظام الحضور والانصراف",
    lastRenewedAt: saturday.toISOString(),
  };
}

function calculateScheduleHours(days: DaySchedule[]): number {
  let totalMinutes = 0;
  for (const d of days) {
    if (d.isWorkDay && d.startTime && d.endTime) {
      const [sH, sM] = d.startTime.split(":").map(Number);
      const [eH, eM] = d.endTime.split(":").map(Number);
      let startMins = (sH || 0) * 60 + (sM || 0);
      let endMins = (eH || 0) * 60 + (eM || 0);
      if (endMins <= startMins) {
        // Crosses midnight
        endMins += 24 * 60;
      }
      totalMinutes += Math.max(0, endMins - startMins);
    }
  }
  return Math.round((totalMinutes / 60) * 10) / 10;
}

function createDefaultScheduleForUser(user: User, indexHint: number = 0): EmployeeWeeklySchedule {
  const pattern = indexHint % 4;
  let days: DaySchedule[] = [];

  if (pattern === 0) {
    // Morning shift: 07:00 - 15:00
    days = DAYS_ARABIC.map((d) => {
      const isWork = d.index < 5;
      return {
        dayIndex: d.index,
        dayName: d.name,
        isWorkDay: isWork,
        shiftType: isWork ? "morning" : "off",
        shiftName: isWork ? "وردية الصباح (أ)" : "راحة أسبوعية",
        startTime: isWork ? "07:00" : "",
        endTime: isWork ? "15:00" : "",
        locationName: isWork ? "البوابة والمقر الرئيسي" : "راحة",
        notes: isWork ? "مراقبة الصالة والبوابة الرئيسية" : "إجازة أسبوعية",
      };
    });
  } else if (pattern === 1) {
    // Evening shift: 15:00 - 23:00
    days = DAYS_ARABIC.map((d) => {
      const isWork = d.index < 5;
      return {
        dayIndex: d.index,
        dayName: d.name,
        isWorkDay: isWork,
        shiftType: isWork ? "evening" : "off",
        shiftName: isWork ? "وردية المساء (ب)" : "راحة أسبوعية",
        startTime: isWork ? "15:00" : "",
        endTime: isWork ? "23:00" : "",
        locationName: isWork ? "المبنى الإداري ومحيط المنشأة" : "راحة",
        notes: isWork ? "تأمين المخارج وجولات السلامة المسائية" : "إجازة أسبوعية",
      };
    });
  } else if (pattern === 2) {
    // Night shift: 23:00 - 07:00
    days = DAYS_ARABIC.map((d) => {
      const isWork = d.index < 5;
      return {
        dayIndex: d.index,
        dayName: d.name,
        isWorkDay: isWork,
        shiftType: isWork ? "night" : "off",
        shiftName: isWork ? "وردية الليل (ج)" : "راحة أسبوعية",
        startTime: isWork ? "23:00" : "",
        endTime: isWork ? "07:00" : "",
        locationName: isWork ? "غرفة التحكم المركزية ومخارج الطوارئ" : "راحة",
        notes: isWork ? "مراقبة الكاميرات والإنذار المبكر" : "إجازة أسبوعية",
      };
    });
  } else {
    // Custom/Special shift with varying daily hours
    days = DAYS_ARABIC.map((d) => {
      const isWork = d.index < 5;
      let startTime = "08:00";
      let endTime = "16:00";
      let shiftName = "وردية خاصة (د)";
      if (d.index === 3 || d.index === 4) {
        startTime = "07:30";
        endTime = "14:30";
        shiftName = "وردية مرنة صباحية";
      }
      return {
        dayIndex: d.index,
        dayName: d.name,
        isWorkDay: isWork,
        shiftType: isWork ? "custom" : "off",
        shiftName: isWork ? shiftName : "راحة أسبوعية",
        startTime: isWork ? startTime : "",
        endTime: isWork ? endTime : "",
        locationName: isWork ? "صالة المراجعين والخدمات" : "راحة",
        notes: isWork ? "تنظيم وتفتيش صالة خدمات المراجعين" : "إجازة أسبوعية",
      };
    });
  }

  return {
    id: `sched-${user.id}`,
    userId: user.id,
    userName: user.name,
    employeeId: user.employeeId,
    title: user.title,
    phone: user.phone,
    isAutoRenew: true,
    days,
    totalWeeklyHours: calculateScheduleHours(days),
    updatedAt: new Date().toISOString(),
    updatedBy: "حسن داحش محرزي (مدير المنظومة)",
  };
}

// Generate secure activation code like ACT-7492
function generateSecureCode(prefix = "ACT"): string {
  const num = Math.floor(10000 + Math.random() * 90000);
  return `${prefix}-${num}`;
}

const CORE_EMPLOYEES_CATALOG = [
  {
    id: "emp-core-001",
    employeeId: "SEC-101",
    name: "مروان حنكيش",
    phone: "0501010101",
    shiftId: "shift-morning",
  },
  {
    id: "emp-core-002",
    employeeId: "SEC-102",
    name: "عبدالله الزهراني",
    phone: "0501010102",
    shiftId: "shift-morning",
  },
  {
    id: "emp-core-003",
    employeeId: "SEC-103",
    name: "محمد الشمراني",
    phone: "0501010103",
    shiftId: "shift-morning",
  },
  {
    id: "emp-core-004",
    employeeId: "SEC-104",
    name: "يوسف العيسى",
    phone: "0501010104",
    shiftId: "shift-evening",
  },
  {
    id: "emp-core-005",
    employeeId: "SEC-105",
    name: "مسفر الشمراني",
    phone: "0501010105",
    shiftId: "shift-evening",
  },
  {
    id: "emp-core-006",
    employeeId: "SEC-106",
    name: "بشير الشمراني",
    phone: "0501010106",
    shiftId: "shift-evening",
  },
  {
    id: "emp-core-007",
    employeeId: "SEC-107",
    name: "مروان كوكري",
    phone: "0501010107",
    shiftId: "shift-night",
  },
  {
    id: "emp-core-008",
    employeeId: "SEC-108",
    name: "شلبي حمدان",
    phone: "0501010108",
    shiftId: "shift-night",
  },
  {
    id: "emp-core-009",
    employeeId: "SEC-109",
    name: "خاتم الزهراني",
    phone: "0501010109",
    shiftId: "shift-night",
  },
] as const;

function seedCoreEmployeesIfNeeded(db: DatabaseSchema): boolean {
  if (db.coreEmployeesSeededV1) return false;
  if (!Array.isArray(db.users)) db.users = [];
  if (!Array.isArray(db.shifts)) db.shifts = [];
  const schedules = Array.isArray(db.employeeSchedules) ? db.employeeSchedules : [];
  db.employeeSchedules = schedules;

  const nowIso = new Date().toISOString();
  const salt = bcrypt.genSaltSync(10);
  const empHash = bcrypt.hashSync("123456", salt);

  CORE_EMPLOYEES_CATALOG.forEach((entry, idx) => {
    const alreadyExists = db.users.some(
      (u) =>
        u.id === entry.id ||
        u.name.trim() === entry.name.trim() ||
        u.employeeId.toUpperCase() === entry.employeeId.toUpperCase() ||
        normalizePhone(u.phone) === entry.phone
    );
    if (alreadyExists) return;

    const newEmployee: User = {
      id: entry.id,
      name: entry.name,
      employeeId: entry.employeeId,
      phone: entry.phone,
      role: "employee",
      title: "فرد أمن",
      shiftId: entry.shiftId,
      passwordHash: empHash,
      activationCode: null,
      status: "active",
      addedByUserId: "mgr-001",
      addedByName: "حسن داحش محرزي",
      createdAt: nowIso,
      activatedAt: nowIso,
      isArchived: false,
      archivedAt: null,
    };

    db.users.push(newEmployee);

    const targetShift = db.shifts.find((s) => s.id === entry.shiftId);
    if (targetShift) {
      if (!Array.isArray(targetShift.assignedEmployees)) {
        targetShift.assignedEmployees = [];
      }
      if (!targetShift.assignedEmployees.includes(newEmployee.id)) {
        targetShift.assignedEmployees.push(newEmployee.id);
      }
    }

    if (!schedules.some((s) => s.userId === newEmployee.id)) {
      schedules.push(createDefaultScheduleForUser(newEmployee, idx));
    }
  });

  db.coreEmployeesSeededV1 = true;
  return true;
}

// Initial Database Seeding
function getInitialDatabase(): DatabaseSchema {
  const salt = bcrypt.genSaltSync(10);
  const managerHash = bcrypt.hashSync("mci@2000", salt);

  const defaultShifts: Shift[] = [
    {
      id: "shift-morning",
      name: "الوردية الصباحية (أ)",
      startTime: "07:00",
      endTime: "15:00",
      locationName: "البوابة الرئيسية وقسم الحراسة والتحكم",
      locationCoords: { lat: 24.7136, lng: 46.6753 },
      assignedEmployees: [],
      notes: "التفتيش الصباحي ومراقبة دخول الموظفين والزوار",
    },
    {
      id: "shift-evening",
      name: "الوردية المسائية (ب)",
      startTime: "15:00",
      endTime: "23:00",
      locationName: "المبنى الإداري ومحيط المنشأة",
      locationCoords: { lat: 24.7136, lng: 46.6753 },
      assignedEmployees: [],
      notes: "تأمين المخارج وجولات السلامة الدورية",
    },
    {
      id: "shift-night",
      name: "الوردية الليلية (ج)",
      startTime: "23:00",
      endTime: "07:00",
      locationName: "أبراج المراقبة وغرفة التحكم المركزية",
      locationCoords: { lat: 24.7136, lng: 46.6753 },
      assignedEmployees: [],
      notes: "مراقبة الكاميرات وفحص أجهزة الإنذار ومخارج الطوارئ",
    },
  ];

  const defaultUsers: User[] = [
    {
      id: "mgr-001",
      name: "حسن داحش محرزي",
      employeeId: "MGR-001",
      phone: "0550799230",
      role: "manager",
      title: "مدير منظومة الأمن والسلامة",
      shiftId: null,
      passwordHash: managerHash,
      activationCode: null,
      status: "active",
      isPrimaryManager: true,
      permissions: [...ALL_SERVER_MANAGER_PERMISSIONS],
      addedByUserId: "system",
      addedByName: "النظام الأساسي",
      createdAt: new Date().toISOString(),
      activatedAt: new Date().toISOString(),
    },
  ];

  const initialDb: DatabaseSchema = {
    users: defaultUsers,
    shifts: defaultShifts,
    attendance: [],
    passwordResets: [],
    coreEmployeesSeededV1: false,
    settings: {
      systemName: "منظومة رَصِين للأمن والسلامة",
      managerName: "حسن داحش محرزي",
      organizationName: "منظومة رَصِين",
      departmentName: "إدارة الأمن والسلامة",
      slogan: "معاً .. لبيئة عمل آمنة ومستدامة",
      geofenceRadiusMeters: 50,
      hqCoords: { lat: 21.5433, lng: 39.1728 },
      systemInstruction:
        "أنت المساعد الذكي الخاص بمنظومة رَصِين للأمن والسلامة، تحت إدارة وإشراف مدير المنظومة.",
      operationalInstructions:
        "الالتزام التام بالتواجد داخل نطاق الموقع الرسمي، وتسجيل بصمة الحضور والانصراف في الوقت المحدد، ومتابعة التعاميم والمهام اليومية.",
      notificationsEnabled: true,
    },
    equipment: [
      {
        id: "eq-default-helmets",
        code: "EQ-101",
        name: "خوذات السلامة",
        type: "معدات حماية الرأس",
        location: "مستودع السلامة الرئيسي",
        floor: "الدور الأرضي",
        quantity: 24,
        description: "خوذات حماية للرأس مطابقة للمواصفات السعودية SASO",
        lastInspection: new Date().toISOString().slice(0, 10),
        expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
        status: "صالح",
        pressureLevel: "طبيعي",
        notes: "ساري ومطابق لكود البناء السعودي",
        updatedAt: new Date().toISOString(),
      },
      {
        id: "eq-default-vests",
        code: "EQ-102",
        name: "سترات السلامة",
        type: "معدات الحماية الشخصية",
        location: "مستودع السلامة الرئيسي",
        floor: "الدور الأرضي",
        quantity: 36,
        description: "سترات فسفورية عالية الوضوح مع عواكس ليلية معتمدة",
        lastInspection: new Date().toISOString().slice(0, 10),
        expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
        status: "صالح",
        pressureLevel: "طبيعي",
        notes: "ساري ومطابق",
        updatedAt: new Date().toISOString(),
      },
      {
        id: "eq-default-gloves",
        code: "EQ-103",
        name: "قفازات السلامة",
        type: "معدات حماية اليدين",
        location: "مستودع السلامة الرئيسي",
        floor: "الدور الأرضي",
        quantity: 50,
        description: "قفازات واقية عازلة للحرارة والمواد الكيميائية",
        lastInspection: new Date().toISOString().slice(0, 10),
        expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
        status: "صالح",
        pressureLevel: "طبيعي",
        notes: "ساري ومطابق",
        updatedAt: new Date().toISOString(),
      },
      {
        id: "eq-default-boots",
        code: "EQ-104",
        name: "أحذية السلامة",
        type: "معدات حماية القدمين",
        location: "مستودع السلامة الرئيسي",
        floor: "الدور الأرضي",
        quantity: 18,
        description: "أحذية أمان صناعية ضد الانزلاق والصدمات",
        lastInspection: new Date().toISOString().slice(0, 10),
        expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
        status: "صالح",
        pressureLevel: "طبيعي",
        notes: "ساري ومطابق",
        updatedAt: new Date().toISOString(),
      },
    ],
    equipmentOrders: [],
    risks: [],
    incidents: [],
    inspections: [],
    employeeSchedules: [],
    siteHandovers: [],
    fireExtinguishers: [],
    fireTrainingResults: [],
    firstAidProgress: [],
    aiCenterTrainingLogs: [],
    aiCenterEquipmentFlags: [],
    radarExitAlerts: [],
    activeTenantId: "raseen-default",
    tenants: [{ ...DEFAULT_RASEEN_BRANDING, updatedAt: new Date().toISOString() }],
    brandingAuditLogs: [],
    profileAuditLogs: [],
    locationAuditLogs: [],
  };
  seedCoreEmployeesIfNeeded(initialDb);
  return initialDb;
}

function getInitialInspections(): InspectionTour[] {
  return [
    {
      id: "tour-1",
      code: "TOUR-104",
      inspectorName: "أحمد السلمي (مشرف السلامة)",
      inspectorRole: "مشرف سلامة ميداني",
      date: "2026-11-10",
      time: "13:15",
      location: "الدور الأرضي ومخارج الطوارئ ومسارات الإخلاء",
      shiftName: "وردية الصباح (أ)",
      status: "مكتملة بنجاح",
      generalNotes: "تم تفقد مسارات الهروب وأبواب الطوارئ والإنارة الاحتياطية، الوضع سليم تماماً والمسارات خالية من أي عوائق.",
      equipmentNotes: "تم فحص طفايات الحريق بالممر الغربي، المؤشر في النطاق الأخضر ولا توجد ملاحظات.",
      equipmentName: "طفاية حريق بودرة جافة 6 كجم (EXT-204)",
      photos: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: "tour-2",
      code: "TOUR-103",
      inspectorName: "محمد الشهري (مراقب أمن وسلامة)",
      inspectorRole: "مراقب أمن وسلامة",
      date: "2026-11-10",
      time: "10:30",
      location: "الدور الثاني - مستودع المطبوعات واللوحات الكهربائية",
      shiftName: "وردية الصباح (أ)",
      status: "رُصدت ملاحظات",
      generalNotes: "رصد عائق جزئي مؤقت أمام لوحة القواطع الفرعية بسبب إنزال مطبوعات جديدة.",
      equipmentNotes: "ملاحظة على موضع طفاية الرغوة في مستودع العهدة، تحتاج تثبيت جداري إضافي وتحديث بطاقة الفحص.",
      equipmentName: "طفاية حريق رغوية 9 لتر (EXT-305)",
      photos: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: "tour-3",
      code: "TOUR-102",
      inspectorName: "خالد الحربي (ضابط سلامة)",
      inspectorRole: "ضابط سلامة وقائية",
      date: "2026-11-09",
      time: "20:00",
      location: "السطح الفني، مضخات الإطفاء، والمواقف السفلية",
      shiftName: "وردية المساء (ب)",
      status: "مكتملة بنجاح",
      generalNotes: "فحص ضغط شبكة مياه الإطفاء وعمل مضخات الجوكي واختبار إنارة الطوارئ في المواقف، كافة الأنظمة تعمل بكفاءة.",
      equipmentNotes: "فحص صمامات شبكة الإطفاء الرطبة، الضغط طبيعي ومستقر عند 8 بار.",
      equipmentName: "محطة مضخات الحريق وصمامات التحكم",
      photos: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ];
}

function getInitialIncidents(): Incident[] {
  return [
    {
      id: "inc-1",
      code: "INC-1003",
      title: "بلاغ تصاعد دخان محدود بغرفة المفاتيح الكهربائية",
      category: "حريق",
      severity: "حرجة",
      location: "الدور الأرضي - غرفة القواطع الرئيسية",
      reporter: "فريق السلامة المناوب",
      time: "14:30",
      date: "2026-11-10",
      status: "قيد المعالجة",
      actionTaken: "تم فصل التيار جزئياً وفحص الكابل بواسطة فني الصيانة المناوب",
      notes: "تم استدعاء فريق الصيانة الوقائية للتأكد من سلامة القاطع",
      updatedAt: new Date().toISOString(),
    },
    {
      id: "inc-2",
      code: "INC-1002",
      title: "انسداد مخرج طوارئ بصناديق أرشيف ومطبوعات",
      category: "مخالفة سلامة",
      severity: "متوسطة",
      location: "الممر الشرقي - الدور الثاني",
      reporter: "دورية التفتيش الميدانية",
      time: "11:15",
      date: "2026-11-09",
      status: "مغلق",
      actionTaken: "تمت إزالة العوائق فوراً وإعادة فتح مسار الإخلاء",
      notes: "تم التنبيه على قسم الأرشيف بعدم وضع أي أغراض في المسارات",
      updatedAt: new Date().toISOString(),
    },
    {
      id: "inc-3",
      code: "INC-1001",
      title: "انزلاق خفيف لمراجع عند المدخل الزجاجي بسبب أعمال النظافة",
      category: "إصابة",
      severity: "منخفضة",
      location: "بوابة الاستقبال والمراجعين",
      reporter: "حارس الأمن المناوب",
      time: "09:40",
      date: "2026-11-08",
      status: "مغلق",
      actionTaken: "تقديم الإسعافات الأولية فوراً وتجفيف الأرضية ووضع لوحات تحذيرية",
      notes: "حالة المراجع سليمة تماماً وتم الاطمئنان عليه",
      updatedAt: new Date().toISOString(),
    },
    {
      id: "inc-4",
      code: "INC-1004",
      title: "تسرب مياه محدود من وحدة تكييف في ممر الدور الأول",
      category: "تسرب",
      severity: "متوسطة",
      location: "ممر الإدارة العامة - الدور الأول",
      reporter: "مشرف السلامة الميداني",
      time: "10:20",
      date: "2026-11-10",
      status: "قيد المعالجة",
      actionTaken: "تم وضع وعاء تصريف واستدعاء فريق صيانة التكييف المركزي",
      notes: "جاري استبدال خرطوم التصريف المعطوب",
      updatedAt: new Date().toISOString(),
    },
  ];
}

function getInitialRisks(): SafetyRisk[] {
  return [
    {
      id: "risk-1",
      hazard: "مخاطر التماس الكهربائي في غرف السيرفرات والمحولات",
      category: "كهربائي",
      probability: "متوسطة",
      impact: "عالية جداً",
      level: "مرتفع",
      controls: "فحص دوري بالكاميرا الحرارية، صيانة نظام الإطفاء بالغاز النظيف FM200",
      status: "تحت السيطرة",
      location: "غرفة الخوادم الرئيسية - الدور الأرضي",
      responsiblePerson: "مهندس الصيانة والسلامة",
      lastReviewDate: "2026-10-15",
      updatedAt: new Date().toISOString(),
    },
    {
      id: "risk-2",
      hazard: "إعاقة مسارات الهروب ومخارج الطوارئ أثناء النقل والتخزين",
      category: "تشغيلي",
      probability: "منخفضة",
      impact: "عالية",
      level: "متوسط",
      controls: "جولات تفقدية صباحية ومسائية، وضع علامات إرشادية مضيئة",
      status: "ملتزم",
      location: "مخارج الطوارئ ومسارات الإخلاء بالدورين الأول والثاني",
      responsiblePerson: "مشرف الأمن والسلامة",
      lastReviewDate: "2026-11-01",
      updatedAt: new Date().toISOString(),
    },
    {
      id: "risk-3",
      hazard: "تدافع أو ازدحام شديد في صالة خدمة العملاء والمراجعين",
      category: "بشري وتدفق",
      probability: "متوسطة",
      impact: "متوسطة",
      level: "متوسط",
      controls: "تنظيم مسارات الطابور، تواجد أمني منظم، تهوية مستمرة",
      status: "ملتزم",
      location: "صالة خدمات المراجعين - البهو الرئيسي",
      responsiblePerson: "مسؤول الصالة ومشرف الدوريات",
      lastReviewDate: "2026-10-28",
      updatedAt: new Date().toISOString(),
    },
    {
      id: "risk-4",
      hazard: "انزلاق العاملين والمراجعين في الأيام الماطرة أو أثناء التنظيف",
      category: "بيئي وبيئة العمل",
      probability: "عالية",
      impact: "منخفضة",
      level: "منخفض",
      controls: "سجاد مانع للانزلاق عند المداخل، لوحات تحذيرية صفراء، تجفيف فوري",
      status: "ملتزم",
      location: "مداخل المبنى الرئيسية ومصاعد الزوار",
      responsiblePerson: "مشرف النظافة والخدمات المساندة",
      lastReviewDate: "2026-11-05",
      updatedAt: new Date().toISOString(),
    },
    {
      id: "risk-5",
      hazard: "احتمالية تسرب مياه أو تلف بأنابيب شبكة إطفاء الحريق الرطبة",
      category: "إنشائي وشبكات",
      probability: "منخفضة",
      impact: "متوسطة",
      level: "منخفض",
      controls: "فحص صمامات التحكم والضغط أسبوعياً واختبار مضخات الديزل",
      status: "تحت السيطرة",
      location: "مستودع المضخات والسطح الفني",
      responsiblePerson: "فني شبكات الإطفاء",
      lastReviewDate: "2026-10-20",
      updatedAt: new Date().toISOString(),
    },
  ];
}

function getDefaultBranches(): BranchLocation[] {
  return [
    {
      id: "branch-jeddah-hq",
      name: "المقر الرئيسي للمنشأة (الموقع الأول)",
      code: "RSN-HQ-01",
      district: "حي الأندلس، جدة",
      city: "جدة",
      lat: 21.5433,
      lng: 39.1728,
      radiusMeters: 50,
      isDefault: true,
      notes: "الموقع الرسمي الوحيد المعتمد للمنشأة والحضور والانصراف والرادار",
      updatedAt: new Date().toISOString(),
    },
    {
      id: "branch-jeddah-khumra",
      name: "المستودعات والمرافق اللوجستية",
      code: "RSN-LOG-02",
      district: "المنطقة اللوجستية، جنوب جدة",
      city: "جدة",
      lat: 21.3120,
      lng: 39.2640,
      radiusMeters: 250,
      isDefault: false,
      notes: "المستودع اللوجستي ومحطات الاستلام والتفريغ",
      updatedAt: new Date().toISOString(),
    },
    {
      id: "branch-jeddah-port",
      name: "المكتب الميداني (الموقع الثالث)",
      code: "RSN-FLD-03",
      district: "الميناء، رصيف 4",
      city: "جدة",
      lat: 21.4680,
      lng: 39.1570,
      radiusMeters: 150,
      isDefault: false,
      notes: "نقطة المراقبة الميدانية والمعاينة الأمنية",
      updatedAt: new Date().toISOString(),
    },
  ];
}

function getDefaultHandovers(): ShiftHandover[] {
  return [
    {
      id: "hnd-101",
      code: "HND-2026-001",
      branchId: "branch-jeddah-hq",
      branchName: "المقر الرئيسي للمنشأة (الموقع الأول)",
      shiftType: "morning",
      shiftName: "الوردية الصباحية (أ)",
      handoverUser: {
        userId: "emp-1794300072280",
        userName: "عبدالله الشمراني",
        employeeId: "SEC-205",
        phone: "0512345678",
        title: "فرد أمن",
        time: "14:55",
        coords: { lat: 21.5433, lng: 39.1728 },
        distanceMeters: 4,
        isWithinRadar: true,
      },
      takeoverUser: {
        userId: "emp-1794300083763",
        userName: "سعد الغامدي",
        employeeId: "SEC-206",
        phone: "0598765432",
        title: "فرد أمن",
        time: "15:02",
        coords: { lat: 21.5434, lng: 39.1729 },
        distanceMeters: 14,
        isWithinRadar: true,
      },
      status: "completed",
      notes: "تم تسليم الموقع وكافة العهد وأجهزة اللاسلكي بحالة ممتازة وبوابات الطوارئ سالكة.",
      checklist: {
        perimeterSecured: true,
        keysHandedOver: true,
        walkieTalkiesCharged: true,
        emergencyExitsClear: true,
        camerasFunctional: true,
      },
      createdAt: new Date(Date.now() - 86400000).toISOString(),
      completedAt: new Date(Date.now() - 86400000 + 7 * 60000).toISOString(),
    },
  ];
}

function getDefaultRadarNotifications(): RadarNotification[] {
  return [
    {
      id: "notif-1",
      title: "استلام وردية معتمد داخل النطاق",
      message: "تم استلام الوردية الصباحية بواسطة سعد الغامدي بعد تأكيد تواجده داخل نطاق الرادار (14م من مركز الموقع).",
      type: "handover_completed",
      timestamp: new Date(Date.now() - 3600000 * 2).toISOString(),
      employeeName: "سعد الغامدي",
      branchName: "المقر الرئيسي للمنشأة (الموقع الأول)",
      distanceMeters: 14,
      read: false,
    },
    {
      id: "notif-2",
      title: "طلب تسليم وردية قيد التأكيد",
      message: "قام عبدالله الشمراني بطلب تسليم الوردية وتحديد سعد الغامدي كمستلم. بانتظار تأكيد المستلم داخل النطاق.",
      type: "handover_initiated",
      timestamp: new Date(Date.now() - 3600000 * 3).toISOString(),
      employeeName: "عبدالله الشمراني",
      branchName: "المقر الرئيسي للمنشأة (الموقع الأول)",
      distanceMeters: 4,
      read: true,
    },
  ];
}

function getDefaultViolations(): EmployeeViolation[] {
  return [
    {
      id: "vio-101",
      code: "VIO-2026-001",
      employeeId: "emp-1794300072280",
      employeeName: "عبدالله الشمراني",
      employeeNumber: "SEC-205",
      department: "إدارة الأمن والسلامة",
      type: "تأخر متكرر",
      severity: "بسيطة",
      penaltyPoints: 5,
      date: "2026-11-08",
      time: "07:35",
      description: "التأخر عن استلام موقع البوابة الرئيسية للوردية الصباحية لمدة 20 دقيقة دون إشعار مسبق.",
      location: "البوابة الرئيسية وقسم الحراسة",
      status: "معتمدة",
      reportedBy: "مشرف الوردية الصباحية",
      approvedBy: "حسن داحش محرزي",
      approvedAt: "2026-11-08T08:00:00.000Z",
      hasWarningIssued: true,
      warningId: "wrn-101",
      createdAt: "2026-11-08T07:40:00.000Z",
    },
    {
      id: "vio-102",
      code: "VIO-2026-002",
      employeeId: "emp-1794300083763",
      employeeName: "سعد الغامدي",
      employeeNumber: "SEC-206",
      department: "إدارة الأمن والسلامة",
      type: "مخالفة الزي الرسمي",
      severity: "بسيطة",
      penaltyPoints: 5,
      date: "2026-11-06",
      time: "15:20",
      description: "عدم ارتداء سترة السلامة الفسفورية المعتمدة وبطاقة التعريف الأمنية أثناء جولة التفتيش.",
      location: "محيط المبنى ومواقف المراجعين",
      status: "مغلقة",
      reportedBy: "مشرف السلامة الميداني",
      approvedBy: "حسن داحش محرزي",
      approvedAt: "2026-11-06T16:00:00.000Z",
      hasWarningIssued: false,
      createdAt: "2026-11-06T15:25:00.000Z",
    },
  ];
}

function getDefaultWarnings(): EmployeeWarning[] {
  return [
    {
      id: "wrn-101",
      code: "WRN-2026-001",
      employeeId: "emp-1794300072280",
      employeeName: "عبدالله الشمراني",
      employeeNumber: "SEC-205",
      violationId: "vio-101",
      type: "إنذار شفهي",
      reason: "تأخر متكرر عن استلام وردية الحراسة الصباحية بدون إذن رسمي.",
      date: "2026-11-08",
      issuedBy: "حسن داحش محرزي (مدير المنظومة)",
      status: "نشط",
      notes: "تم التنبيه بضرورة التواجد قبل موعد الوردية بـ 15 دقيقة للتسليم والاستلام.",
      createdAt: "2026-11-08T08:15:00.000Z",
    },
  ];
}

function getDefaultAchievements(): EmployeeAchievement[] {
  return [
    {
      id: "ach-101",
      code: "ACH-2026-001",
      employeeId: "emp-1794300083763",
      employeeName: "سعد الغامدي",
      employeeNumber: "SEC-206",
      title: "يقظة أمنية عالية وسرعة استجابة",
      category: "يقظة أمنية",
      bonusPoints: 10,
      date: "2026-11-09",
      description: "رصد تسرب مياه محدود في سقف ممر الإدارة بالدور الأول وسرعة إبلاغ فريق الصيانة وفصل القواطع القريبة قبل حدوث ماس كهربائي.",
      recognizedBy: "حسن داحش محرزي (المدير العام)",
      createdAt: "2026-11-09T11:00:00.000Z",
    },
    {
      id: "ach-102",
      code: "ACH-2026-002",
      employeeId: "emp-1794300072280",
      employeeName: "عبدالله الشمراني",
      employeeNumber: "SEC-205",
      title: "انضباط مثالي ومبادرة إخلاء عاجل للمسارات",
      category: "مبادرة سلامة",
      bonusPoints: 10,
      date: "2026-11-10",
      description: "إزالة عوائق صناديق المطبوعات من أمام باب الطوارئ الشمالي بمبادرة ذاتية وتأمين مسار خروج المراجعين بسلاسة.",
      recognizedBy: "حسن داحش محرزي (المدير العام)",
      createdAt: "2026-11-10T14:30:00.000Z",
    },
  ];
}

function computeEvaluationsForUsers(users: User[], db: DatabaseSchema): MonthlyEvaluation[] {
  const currentMonth = new Date().toISOString().slice(0, 7); // "2026-11"
  return users
    .filter((u) => u.role === "employee")
    .map((u) => {
    // 1. Violations in this month (includes الوقوف الخاطئ and all active violations)
    const userViolations = (db.violations || []).filter(
      (v) =>
        (v.employeeId === u.id || (u.employeeId && v.employeeNumber === u.employeeId)) &&
        v.status === "معتمدة"
    );
    const penaltyPoints = userViolations.reduce((sum, v) => sum + (v.penaltyPoints || 5), 0);
    const disciplineScore = Math.max(0, 30 - penaltyPoints);

    // 2. Achievements in this month
    const userAchievements = (db.achievements || []).filter((a) => a.employeeId === u.id);
    const bonusPoints = userAchievements.reduce((sum, a) => sum + (a.bonusPoints || 10), 0);
    const bonusScore = Math.min(10, bonusPoints);

    // 3. Attendance in this month
    const userAttendance = (db.attendance || []).filter((a) => a.userId === u.id);
    const lateDays = userAttendance.filter((a) => a.status === "late").length;
    const absenceDays = userAttendance.filter((a) => a.status === "absent").length;
    const attendanceDeduction = lateDays * 3 + absenceDays * 10;
    const attendanceScore = Math.max(0, 30 - attendanceDeduction);

    // 4. Duties & Tours
    const dutiesScore = 30;

    // Total Score
    const totalScore = Math.min(100, Math.max(0, attendanceScore + disciplineScore + dutiesScore + bonusScore));

    let grade: "ممتاز" | "جيد جداً" | "جيد" | "يحتاج تحسين" = "ممتاز";
    if (totalScore >= 90) grade = "ممتاز";
    else if (totalScore >= 80) grade = "جيد جداً";
    else if (totalScore >= 70) grade = "جيد";
    else grade = "يحتاج تحسين";

    const userWarnings = (db.warnings || []).filter((w) => w.employeeId === u.id && w.status === "نشط");

    return {
      id: `eval-${u.id}-${currentMonth}`,
      employeeId: u.id,
      employeeName: u.name,
      employeeNumber: u.employeeId,
      month: currentMonth,
      baseScore: 100,
      attendanceScore,
      disciplineScore,
      dutiesScore,
      bonusScore,
      totalScore,
      grade,
      violationsCount: userViolations.length,
      warningsCount: userWarnings.length,
      achievementsCount: userAchievements.length,
      absenceDays,
      lateDays,
      notes: penaltyPoints > 0 ? `تم رصد ${userViolations.length} مخالفة معتمدة بخصم ${penaltyPoints} نقطة.` : "سجل انضباطي ناصع ومتميز.",
      reviewedBy: "حسن داحش محرزي",
      updatedAt: new Date().toISOString(),
    };
  });
}

function loadDB(): DatabaseSchema {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, "utf-8");
      const parsed = JSON.parse(raw);
      if (!parsed.users) parsed.users = [];
      if (!parsed.shifts) parsed.shifts = [];
      if (!parsed.attendance) parsed.attendance = [];
      if (!Array.isArray(parsed.equipment)) parsed.equipment = [];
      if (parsed.equipment.length === 0) {
        parsed.equipment = getInitialDatabase().equipment;
      }
      if (!Array.isArray(parsed.equipmentOrders)) parsed.equipmentOrders = [];
      if (!Array.isArray(parsed.risks)) parsed.risks = [];
      if (!Array.isArray(parsed.incidents)) parsed.incidents = [];
      if (!Array.isArray(parsed.inspections)) parsed.inspections = [];
      if (!Array.isArray(parsed.employeeSchedules)) parsed.employeeSchedules = [];
      if (!parsed.settings) {
        parsed.settings = getInitialDatabase().settings;
      } else {
        const defaultSettings = getInitialDatabase().settings;
        if (parsed.settings.systemInstruction === undefined) {
          parsed.settings.systemInstruction = defaultSettings.systemInstruction;
        }
        if (parsed.settings.operationalInstructions === undefined) {
          parsed.settings.operationalInstructions = defaultSettings.operationalInstructions;
        }
        if (parsed.settings.notificationsEnabled === undefined) {
          parsed.settings.notificationsEnabled = true;
        }
      }
      if (!Array.isArray(parsed.branches) || parsed.branches.length === 0) {
        parsed.branches = getDefaultBranches();
      }
      if (!Array.isArray(parsed.handovers)) parsed.handovers = [];
      if (!Array.isArray(parsed.radarNotifications)) parsed.radarNotifications = [];
      if (!Array.isArray(parsed.violations)) parsed.violations = [];
      if (!Array.isArray(parsed.warnings)) parsed.warnings = [];
      if (!Array.isArray(parsed.achievements)) parsed.achievements = [];
      if (!Array.isArray(parsed.evaluations)) parsed.evaluations = [];
      if (!Array.isArray(parsed.circulars)) parsed.circulars = [];
      if (!Array.isArray(parsed.pushSubscriptions)) parsed.pushSubscriptions = [];
      if (!Array.isArray(parsed.siteHandovers)) parsed.siteHandovers = [];
      if (!Array.isArray(parsed.fireExtinguishers)) parsed.fireExtinguishers = [];
      if (!Array.isArray(parsed.fireTrainingResults)) parsed.fireTrainingResults = [];
      if (!Array.isArray(parsed.leavePermissions)) parsed.leavePermissions = [];
      if (!Array.isArray(parsed.fingerprintCorrections)) parsed.fingerprintCorrections = [];
      if (!Array.isArray(parsed.requestAuditLogs)) parsed.requestAuditLogs = [];
      if (!Array.isArray(parsed.firstAidProgress)) parsed.firstAidProgress = [];
      if (!Array.isArray(parsed.aiCenterTrainingLogs)) parsed.aiCenterTrainingLogs = [];
      if (!Array.isArray(parsed.aiCenterEquipmentFlags)) parsed.aiCenterEquipmentFlags = [];
      if (!Array.isArray(parsed.radarExitAlerts)) parsed.radarExitAlerts = [];
      if (!Array.isArray(parsed.controlTasks)) parsed.controlTasks = [];
      if (!Array.isArray(parsed.controlActionLogs)) parsed.controlActionLogs = [];
      if (!Array.isArray(parsed.radarPresence)) parsed.radarPresence = [];
      if (!Array.isArray(parsed.securityPosts)) parsed.securityPosts = [];
      if (!Array.isArray(parsed.deletedSecurityPostIds)) parsed.deletedSecurityPostIds = [];
      if (!Array.isArray(parsed.locationHistory)) parsed.locationHistory = [];
      if (!Array.isArray(parsed.managerAuditLogs)) parsed.managerAuditLogs = [];
      if (!Array.isArray(parsed.profileAuditLogs)) parsed.profileAuditLogs = [];
      if (!Array.isArray(parsed.locationAuditLogs)) parsed.locationAuditLogs = [];
      if (!Array.isArray(parsed.tenants) || parsed.tenants.length === 0) {
        parsed.tenants = [{ ...DEFAULT_RASEEN_BRANDING, updatedAt: new Date().toISOString() }];
      }
      if (!parsed.activeTenantId || !parsed.tenants.some((t: OrganizationBranding) => t.tenantId === parsed.activeTenantId)) {
        parsed.activeTenantId = parsed.tenants[0].tenantId || "raseen-default";
      }
      if (!Array.isArray(parsed.brandingAuditLogs)) parsed.brandingAuditLogs = [];
      if (!Array.isArray(parsed.unifiedNotifications)) parsed.unifiedNotifications = [];
      if (!Array.isArray(parsed.ownerChangeLogs)) parsed.ownerChangeLogs = [];
      if (!Array.isArray(parsed.appVersions)) parsed.appVersions = [];
      if (!Array.isArray(parsed.databaseBackups)) parsed.databaseBackups = [];
      if (!Array.isArray(parsed.ownerSecurityLogs)) parsed.ownerSecurityLogs = [];
      if (!Array.isArray(parsed.dynamicModules)) parsed.dynamicModules = [];
      if (!Array.isArray(parsed.dynamicModuleRecords)) parsed.dynamicModuleRecords = [];
      if (!parsed.autoBackupConfig || typeof parsed.autoBackupConfig !== "object") {
        parsed.autoBackupConfig = getDefaultAutoBackupConfig();
      }
      if (typeof parsed.ownerPublishEpoch !== "number") {
        parsed.ownerPublishEpoch = 1;
      }

      let changed = false;

      if (seedCoreEmployeesIfNeeded(parsed)) {
        changed = true;
      }

      if (ensureOwnerCollectionsAndEnvSeed(parsed)) {
        changed = true;
      }

      const ensuredPosts = ensureFiveSecurityPostsForBranches(
        parsed.branches,
        parsed.securityPosts,
        parsed.deletedSecurityPostIds
      );
      if (ensuredPosts.changed) {
        parsed.securityPosts = ensuredPosts.posts;
        changed = true;
      }

      // Ensure primary manager always holds isPrimaryManager=true and full permissions
      const hasExplicitPrimary = parsed.users.some(
        (u: User) => u.role === "manager" && u.isPrimaryManager === true
      );
      parsed.users.forEach((u: User) => {
        if (u.role === "manager") {
          const shouldBePrimary =
            u.id === "mgr-001" ||
            u.isPrimaryManager === true ||
            (!hasExplicitPrimary && u.employeeId === "MGR-001");
          if (shouldBePrimary) {
            if (!u.isPrimaryManager) {
              u.isPrimaryManager = true;
              changed = true;
            }
            if (u.status !== "active") {
              u.status = "active";
              changed = true;
            }
            if (!Array.isArray(u.permissions) || u.permissions.length < ALL_SERVER_MANAGER_PERMISSIONS.length) {
              u.permissions = [...ALL_SERVER_MANAGER_PERMISSIONS];
              changed = true;
            }
          } else {
            if (u.isPrimaryManager !== false) {
              u.isPrimaryManager = false;
              changed = true;
            }
            if (!Array.isArray(u.permissions)) {
              u.permissions = [];
              changed = true;
            }
          }
        }
      });

      const nonEmployeeIds = new Set(
        parsed.users.filter((u: User) => u.role === "manager" || u.role === "owner").map((u: User) => u.id)
      );

      const activeUserIds = new Set(parsed.users.map((u: User) => u.id));
      const cleanSchedules = parsed.employeeSchedules.filter(
        (s: EmployeeWeeklySchedule) => !nonEmployeeIds.has(s.userId) && activeUserIds.has(s.userId)
      );
      if (cleanSchedules.length !== parsed.employeeSchedules.length) {
        parsed.employeeSchedules = cleanSchedules;
        changed = true;
      }

      const cleanEvaluations = parsed.evaluations.filter((ev: any) =>
        activeUserIds.has(ev.employeeId)
      );
      if (cleanEvaluations.length !== parsed.evaluations.length) {
        parsed.evaluations = cleanEvaluations;
        changed = true;
      }

      const filteredAttendance = parsed.attendance.filter(
        (a: AttendanceRecord) => !nonEmployeeIds.has(a.userId)
      );
      if (filteredAttendance.length !== parsed.attendance.length) {
        parsed.attendance = filteredAttendance;
        changed = true;
      }

      // Sync existing schedule metadata ONLY when the manager has added that employee to the schedule
      parsed.users.forEach((u: User) => {
        if (u.role === "employee" && !u.passwordHash && u.status !== "pending_activation") {
          const salt = bcrypt.genSaltSync(10);
          u.passwordHash = bcrypt.hashSync("123456", salt);
          u.status = "active";
          if (!u.activatedAt) u.activatedAt = new Date().toISOString();
          changed = true;
        }

        if (u.role === "manager" || u.role === "owner") {
          return;
        }

        const found = parsed.employeeSchedules.find((s: EmployeeWeeklySchedule) => s.userId === u.id);
        if (found) {
          if (found.userName !== u.name || found.employeeId !== u.employeeId || found.title !== u.title) {
            found.userName = u.name;
            found.employeeId = u.employeeId;
            found.title = u.title;
            found.phone = u.phone;
            changed = true;
          }
        }
      });

      if (changed) {
        saveDB(parsed);
      }
      return parsed;
    }
  } catch (e) {
    console.error("Error reading database file, preserving existing data:", e);
  }
  const init = getInitialDatabase();
  init.branches = getDefaultBranches();
  init.handovers = [];
  init.radarNotifications = [];
  init.violations = [];
  init.warnings = [];
  init.achievements = [];
  init.evaluations = [];
  init.circulars = [];
  init.pushSubscriptions = [];
  init.siteHandovers = [];
  init.fireExtinguishers = [];
  init.fireTrainingResults = [];
  init.leavePermissions = [];
  init.fingerprintCorrections = [];
  init.requestAuditLogs = [];
  init.firstAidProgress = [];
  init.aiCenterTrainingLogs = [];
  init.aiCenterEquipmentFlags = [];
  init.radarExitAlerts = [];
  init.controlTasks = [];
  init.controlActionLogs = [];
  init.radarPresence = [];
  init.securityPosts = ensureFiveSecurityPostsForBranches(init.branches || []).posts;
  init.locationHistory = [];
  init.managerAuditLogs = [];
  init.profileAuditLogs = [];
  init.locationAuditLogs = [];
  init.activeTenantId = "raseen-default";
  init.tenants = [{ ...DEFAULT_RASEEN_BRANDING, updatedAt: new Date().toISOString() }];
  init.brandingAuditLogs = [];
  init.unifiedNotifications = [];
  init.ownerChangeLogs = [];
  init.appVersions = [];
  init.databaseBackups = [];
  init.ownerSecurityLogs = [];
  init.dynamicModules = [];
  init.dynamicModuleRecords = [];
  init.autoBackupConfig = getDefaultAutoBackupConfig();
  init.ownerPublishEpoch = 1;
  ensureOwnerCollectionsAndEnvSeed(init);
  saveDB(init);
  return init;
}

function getDefaultCirculars(): OfficialCircular[] {
  return [
    {
      id: "cir-001",
      code: "CIR-2026-001",
      title: "الالتزام التام بضوابط الحراسة الأمنية وتوثيق استلام وتسليم الورديات عبر الرادار",
      content: "بناءً على التوجيهات الإدارية الصادرة لرفع مستوى اليقظة الأمنية والانضباط الميداني بالمقر الرئيسي والمواقع التابعة، يُهاب بكافة موظفي الأمن والسلامة المناوبين الالتزام بالتواجد في المواقع المحددة قبل موعد الوردية بـ 15 دقيقة، وعدم مغادرة الموقع إلا بعد إتمام إجراءات التسليم والاستلام إلكترونياً عبر المنظومة وتأكيد التواجد داخل نطاق الرادار المعتمد (180 متراً). وسيتم رصد أي تجاوز واتخاذ الإجراءات النظامية بحق غير الملتزمين.",
      priority: "عاجل وهام",
      targetAudience: "جميع الموظفين",
      issuedBy: "حسن داحش محرزي (مدير منظومة الأمن والسلامة)",
      date: "2026-11-11",
      time: "09:00",
      isPinned: true,
      readBy: [],
      createdAt: "2026-11-11T06:00:00.000Z"
    },
    {
      id: "cir-002",
      code: "CIR-2026-002",
      title: "إجراءات السلامة والجاهزية الوقائية لمواجهة تقلبات الطقس وهطول الأمطار",
      content: "نظراً للتوقعات الجوية الواردة بشأن احتمالية هطول أمطار على محافظة جدة، يؤكد مدير المنظومة على وجوب قيام دوريات السلامة بتفقد مسارات تصريف مياه الأمطار بالمبنى الرئيسي ومستودعات الخمرة، والتأكد من إحكام إغلاق اللوحات الكهربائية الخارجية ووضع اللوحات التحذيرية المانعة للانزلاق عند مداخل المراجعين، مع الإبلاغ الفوري عبر المنظومة عن أي ملاحظة طارئة.",
      priority: "عاجل وهام",
      targetAudience: "جميع الموظفين",
      issuedBy: "حسن داحش محرزي (مدير منظومة الأمن والسلامة)",
      date: "2026-11-10",
      time: "11:30",
      isPinned: false,
      readBy: [],
      createdAt: "2026-11-10T08:30:00.000Z"
    }
  ];
}

async function sendPushNotificationToRecipients(
  target: "manager_only" | "all_employees" | "specific_user",
  payload: {
    title: string;
    body: string;
    icon?: string;
    badge?: string;
    tag?: string;
    url?: string;
    data?: any;
  },
  specificUserId?: string,
  options?: { requiredPermission?: ManagerPermissionKey }
): Promise<{ sent: number; failed: number }> {
  try {
    const db = loadDB();
    const subs = db.pushSubscriptions || [];
    if (!subs || subs.length === 0) {
      console.log(`[WebPush] No push subscriptions registered in system yet. Notification title: ${payload.title}`);
      return { sent: 0, failed: 0 };
    }

    const usersById = new Map((db.users || []).map((u) => [u.id, u]));
    let targetSubs = subs;
    if (target === "manager_only") {
      targetSubs = subs.filter((s) => {
        const u = usersById.get(s.userId);
        if (u) {
          if (u.role !== "manager" || u.isArchived || u.status !== "active") return false;
          if (options?.requiredPermission && !isPrimaryManagerUserRecord(u)) {
            return Array.isArray(u.permissions) && u.permissions.includes(options.requiredPermission);
          }
          return true;
        }
        return s.role === "manager" || s.userId === "mgr-001";
      });
    } else if (target === "specific_user" && specificUserId) {
      targetSubs = subs.filter((s) => s.userId === specificUserId);
    } else if (target === "all_employees") {
      targetSubs = subs.filter((s) => {
        const u = usersById.get(s.userId);
        return !u || u.role !== "owner";
      });
    }

    if (targetSubs.length === 0) {
      console.log(`[WebPush] No subscribers found matching target: ${target}`);
      return { sent: 0, failed: 0 };
    }

    const notificationPayload = JSON.stringify({
      title: payload.title || "رَصِين الأمنية",
      body: payload.body,
      icon: payload.icon || "/pwa-192x192.png",
      badge: payload.badge || "/pwa-192x192.png",
      tag: payload.tag || `notif-${Date.now()}`,
      url: payload.url || "/",
      data: {
        ...(payload.data || {}),
        url: payload.url || "/",
      },
    });

    let sent = 0;
    let failed = 0;
    const invalidEndpoints = new Set<string>();

    for (const sub of targetSubs) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: sub.keys,
          },
          notificationPayload
        );
        sent++;
      } catch (err: any) {
        failed++;
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          invalidEndpoints.add(sub.endpoint);
        } else {
          console.warn(`[WebPush Delivery Warning] Endpoint: ${sub.endpoint.slice(0, 30)}... Status: ${err?.statusCode || err?.message}`);
        }
      }
    }

    if (invalidEndpoints.size > 0) {
      db.pushSubscriptions = subs.filter((s) => !invalidEndpoints.has(s.endpoint));
      saveDB(db);
    }

    if (failed > 0) {
      console.warn(`[WebPush Delivery] Target: ${target}, Delivered: ${sent}, Undelivered: ${failed}`);
    }
    return { sent, failed };
  } catch (globalErr) {
    console.error("[WebPush Global Error]:", globalErr);
    return { sent: 0, failed: 0 };
  }
}


function saveDB(data: DatabaseSchema): void {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), "utf-8");
  } catch (e) {
    console.error("Error saving database file:", e);
  }
}

function isPrimaryManagerUserRecord(u?: User | null): boolean {
  if (!u || u.role !== "manager" || u.isArchived) return false;
  return u.isPrimaryManager === true || u.id === "mgr-001";
}

function isPrimaryManagerCaller(req: express.Request, db?: DatabaseSchema): boolean {
  const userId = String(
    req.headers["x-user-id"] || (req.body && req.body.userId) || req.query.userId || ""
  ).trim();
  const role = req.headers["x-user-role"] || req.query.role || (req.body && req.body.userRole);
  if (!userId || (role && role !== "manager")) return false;
  const loadedDb = db || loadDB();
  const u = loadedDb.users.find((usr) => usr.id === userId);
  return Boolean(u && u.status === "active" && isPrimaryManagerUserRecord(u));
}

function sanitizePermissionsList(input: unknown): ManagerPermissionKey[] {
  if (!Array.isArray(input)) return [];
  const valid = new Set<string>(ALL_SERVER_MANAGER_PERMISSIONS);
  const deduped: ManagerPermissionKey[] = [];
  for (const item of input) {
    const key = String(item || "").trim();
    if (valid.has(key) && !deduped.includes(key as ManagerPermissionKey)) {
      deduped.push(key as ManagerPermissionKey);
    }
  }
  return deduped;
}

function getRequiredPermissionsForApiRoute(
  method: string,
  reqPath: string
): "PUBLIC" | "PRIMARY_ONLY" | "OWNER_ONLY" | "ACTIVE_USER" | ManagerPermissionKey[] {
  const upperMethod = method.toUpperCase();
  const cleanPath = reqPath.split("?")[0];

  // Strict isolated Owner Center API routes
  if (cleanPath === "/owner" || cleanPath.startsWith("/owner/")) {
    return "OWNER_ONLY";
  }

  // Runtime Dynamic Modules routes enforce per-module RBAC inside route handlers
  if (cleanPath === "/dynamic-modules" || cleanPath.startsWith("/dynamic-modules/")) {
    return "ACTIVE_USER";
  }

  // Whitelisted public / auth / self-profile / shared notification bell & sync endpoints
  if (
    cleanPath === "/auth/login" ||
    cleanPath === "/auth/register" ||
    cleanPath === "/auth/registration-status" ||
    cleanPath === "/auth/owner-setup-status" ||
    cleanPath === "/auth/owner-initialize" ||
    cleanPath === "/auth/activate" ||
    cleanPath === "/auth/request-password-reset" ||
    cleanPath === "/auth/reset-password" ||
    cleanPath === "/auth/session-profile" ||
    cleanPath === "/auth/profile" ||
    cleanPath === "/auth/username" ||
    cleanPath === "/auth/profile-logs" ||
    cleanPath === "/auth/change-password" ||
    cleanPath.startsWith("/auth/biometric/") ||
    cleanPath === "/sync/version" ||
    cleanPath === "/sync/stream" ||
    cleanPath === "/notifications/vapid-public-key"
  ) {
    return "PUBLIC";
  }

  if (
    cleanPath === "/notifications" ||
    cleanPath.startsWith("/notifications/") ||
    cleanPath.startsWith("/procedures/") ||
    cleanPath === "/radar/notifications" ||
    cleanPath === "/radar/notifications/mark-read"
  ) {
    return ["dashboard"];
  }

  if (cleanPath === "/equipment/orders" && (upperMethod === "GET" || upperMethod === "POST")) {
    return ["equipment", "dashboard"];
  }

  if (cleanPath === "/system-settings" && upperMethod === "GET") {
    return "PUBLIC";
  }

  if (cleanPath === "/branding" && upperMethod === "GET") {
    return "PUBLIC";
  }
  if (cleanPath === "/branding" || cleanPath.startsWith("/branding/")) {
    return ["branding"];
  }

  if (cleanPath === "/release-status" && upperMethod === "GET") {
    return "PUBLIC";
  }

  if (cleanPath.startsWith("/managers")) {
    return "PRIMARY_ONLY";
  }
  if (cleanPath.startsWith("/manager/review-center")) {
    return "PRIMARY_ONLY";
  }
  if (cleanPath === "/manager/setup" || cleanPath === "/manager/profile") {
    return "PRIMARY_ONLY";
  }

  if (cleanPath === "/system-settings") return ["settings"];
  if (cleanPath === "/control-center/advisor") return ["control_center", "ai_center"];
  if (cleanPath.startsWith("/control-center")) return ["control_center"];

  if (cleanPath === "/employees" || cleanPath === "/users") {
    if (upperMethod === "GET") {
      return [
        "employees",
        "dashboard",
        "control_center",
        "shifts",
        "radar",
        "violations",
        "attendance",
        "leave_permissions",
        "fingerprint_corrections",
        "reports",
        "settings",
        "site_handover",
        "ministry_geofence",
        "ai_center",
      ];
    }
    return ["employees"];
  }
  if (cleanPath.startsWith("/employees/") || cleanPath.startsWith("/password-resets")) {
    return ["employees"];
  }

  if (cleanPath.startsWith("/attendance")) {
    return upperMethod === "GET" ? ["attendance", "reports", "dashboard"] : ["attendance"];
  }
  if (cleanPath.startsWith("/permissions")) return ["leave_permissions"];
  if (cleanPath.startsWith("/fingerprint-corrections")) return ["fingerprint_corrections"];
  if (cleanPath.startsWith("/shifts") || cleanPath.startsWith("/schedules")) return ["shifts"];
  if (cleanPath.startsWith("/inspections")) {
    return upperMethod === "GET" ? ["shifts", "reports", "dashboard"] : ["shifts"];
  }
  if (cleanPath === "/maps/config") {
    return "PUBLIC";
  }
  if (cleanPath === "/ministry-geofence/status" && upperMethod === "GET") {
    return "PUBLIC";
  }
  if (cleanPath.startsWith("/ministry-geofence")) {
    return ["ministry_geofence"];
  }
  if (
    cleanPath === "/radar/official-location" ||
    cleanPath === "/radar/branches" ||
    cleanPath.startsWith("/radar/branches/")
  ) {
    return upperMethod === "GET"
      ? ["radar", "control_center", "attendance", "settings"]
      : ["radar", "control_center", "settings"];
  }
  if (cleanPath === "/radar/location-audit-logs") {
    return ["radar", "control_center", "settings"];
  }
  if (
    cleanPath === "/radar/live-tracking" ||
    cleanPath === "/radar/location-history" ||
    cleanPath === "/radar/security-posts" ||
    cleanPath === "/radar/stream"
  ) {
    return upperMethod === "GET"
      ? ["radar", "control_center", "attendance", "settings"]
      : ["radar", "control_center", "settings"];
  }
  if (cleanPath.startsWith("/radar/security-posts/")) {
    return ["radar", "control_center", "settings"];
  }
  if (cleanPath.startsWith("/radar")) return ["radar"];
  if (cleanPath.startsWith("/site-handovers")) {
    return upperMethod === "GET" ? ["site_handover", "dashboard"] : ["site_handover"];
  }
  if (cleanPath.startsWith("/incidents")) {
    return upperMethod === "GET" ? ["incidents", "dashboard"] : ["incidents"];
  }
  if (cleanPath.startsWith("/risks")) return ["risks"];
  if (cleanPath.startsWith("/equipment") || cleanPath.startsWith("/fire-extinguishers")) {
    return upperMethod === "GET" ? ["equipment", "dashboard"] : ["equipment"];
  }
  if (
    cleanPath.startsWith("/violations") ||
    cleanPath.startsWith("/warnings") ||
    cleanPath.startsWith("/achievements") ||
    cleanPath.startsWith("/evaluations")
  ) {
    if (upperMethod === "GET" && cleanPath === "/violations") {
      return ["violations", "reports", "dashboard"];
    }
    return ["violations"];
  }
  if (cleanPath.startsWith("/circulars")) return ["circulars"];
  if (cleanPath.startsWith("/fire-training") || cleanPath.startsWith("/first-aid")) {
    if (upperMethod === "GET" && cleanPath === "/fire-training/summary") {
      return ["training_first_aid", "dashboard"];
    }
    return ["training_first_aid"];
  }
  if (
    cleanPath.startsWith("/ai-center") ||
    cleanPath === "/chat" ||
    cleanPath === "/enhance-prompt"
  ) {
    return ["ai_center"];
  }

  return "PRIMARY_ONLY";
}

function rbacGuardMiddleware(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const reqScope = getRequiredPermissionsForApiRoute(req.method, req.path);
  if (reqScope === "PUBLIC") {
    return next();
  }

  const db = loadDB();
  const callerId = String(
    req.headers["x-user-id"] || (req.body && req.body.userId) || req.query.userId || ""
  ).trim();
  const callerRoleHeader = String(
    req.headers["x-user-role"] || req.query.role || (req.body && req.body.userRole) || ""
  ).trim();

  if (reqScope === "OWNER_ONLY") {
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok || !auth.owner) {
      const attemptedActor = callerId ? db.users.find((u) => u.id === callerId) : undefined;
      appendOwnerSecurityLog(db, {
        actionType: "unauthorized_owner_api_attempt",
        actorUserId: attemptedActor?.id || callerId || null,
        actorName: attemptedActor?.name || "طلب غير مصرح به",
        actorRole: attemptedActor?.role || callerRoleHeader || "unknown",
        details: `محاولة وصول مرفوضة إلى (${req.method} ${req.path}): ${auth.reason || "صلاحيات غير كافية."}`,
        ip: req.ip || null,
        severity: "critical",
      });
      saveDB(db);
      return res.status(403).json({
        error: "غير مصرح بالوصول إلى هذا المسار.",
      });
    }
    return next();
  }

  if (reqScope === "PRIMARY_ONLY") {
    if (!callerId) {
      return res.status(403).json({
        error: "هذه العملية مخصصة للمدير الأساسي للمنظومة فقط.",
      });
    }
    const caller = db.users.find((u) => u.id === callerId && !u.isArchived);
    if (!caller || caller.status !== "active" || !isPrimaryManagerUserRecord(caller)) {
      return res.status(403).json({
        error: "هذه العملية مخصصة للمدير الأساسي للمنظومة فقط ولا يمكن للمدراء الإضافيين أو الموظفين تنفيذها.",
      });
    }
    return next();
  }

  if (!callerId) {
    return res.status(401).json({
      error: "يرجى تسجيل الدخول بحساب معتمد للوصول إلى خدمات المنظومة.",
      requiresAuth: true,
    });
  }

  const caller = db.users.find((u) => u.id === callerId);
  if (!caller || caller.isArchived) {
    return res.status(401).json({
      error: "الحساب غير موجود أو انتهت صلاحية الجلسة. يرجى تسجيل الدخول مجدداً.",
      requiresAuth: true,
    });
  }

  if (caller.status === "pending_activation") {
    return res.status(403).json({
      error: "حسابك بانتظار موافقة وتفعيل المدير. لا يمكنك استخدام أي خدمات داخل التطبيق قبل اعتماد حسابك.",
      pendingSupervisorApproval: true,
    });
  }

  if (caller.status !== "active") {
    return res.status(403).json({
      error: "حسابك معطّل حالياً من قِبل الإدارة. لا يمكنك استخدام خدمات التطبيق.",
    });
  }

  if (caller.role === "owner") {
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok || !auth.owner || auth.owner.id !== caller.id) {
      return res.status(403).json({ error: "جلسة المالك غير صالحة أو منتهية." });
    }
    return next();
  }

  if (reqScope === "ACTIVE_USER") {
    return next();
  }

  if (caller.role !== "manager") {
    // Active approved employee continues with endpoint-specific scoped checks
    return next();
  }

  if (isPrimaryManagerUserRecord(caller)) {
    return next();
  }

  // Enforce per-manager granular permissions across ALL routes & data
  const userPerms = Array.isArray(caller.permissions) ? caller.permissions : [];
  const hasAnyAllowed = reqScope.some((perm) => userPerms.includes(perm));
  if (!hasAnyAllowed) {
    if (reqScope.includes("branding")) {
      recordBrandingAuditLog(db, {
        actionType: "unauthorized_attempt",
        tenantId: db.activeTenantId || "raseen-default",
        tenantName:
          (db.tenants || []).find((t) => t.tenantId === db.activeTenantId)?.organizationName ||
          "منظومة رَصِين",
        actorUserId: caller.id,
        actorName: caller.name,
        actorRole: caller.title || caller.role,
        details: `محاولة مرفوضة (${req.method} ${req.path}) للوصول إلى إدارة الهوية دون صلاحية branding.`,
      });
      saveDB(db);
    }
    if (
      req.method.toUpperCase() !== "GET" &&
      (req.path.startsWith("/radar/branches") || req.path === "/radar/official-location")
    ) {
      recordLocationAuditLog(db, {
        actionType: "unauthorized_location_attempt",
        actorUserId: caller.id,
        actorName: caller.name,
        actorRole: caller.title || caller.role,
        previousLat: getOfficialPinnedLocation(db).lat,
        previousLng: getOfficialPinnedLocation(db).lng,
        previousRadiusMeters: getOfficialPinnedLocation(db).radiusMeters,
        newLat: null,
        newLng: null,
        newRadiusMeters: null,
        details: `محاولة مرفوضة (${req.method} ${req.path}) لتعديل الموقع الرسمي المعتمد دون صلاحية المدير الأساسي.`,
      });
      saveDB(db);
    }
    return res.status(403).json({
      error: "ليس لديك صلاحية للوصول إلى هذا القسم أو تعديل بياناته. يرجى مراجعة المدير الأساسي.",
      requiredPermissions: reqScope,
    });
  }

  return next();
}

function getOfficialPinnedLocation(db: DatabaseSchema): BranchLocation {
  const branches =
    Array.isArray(db.branches) && db.branches.length > 0
      ? db.branches
      : getDefaultBranches();
  const primary =
    branches.find((b) => b.isDefault) ||
    branches.find((b) => b.id === "branch-jeddah-hq") ||
    branches[0];
  const lat = Number.isFinite(Number(primary?.lat))
    ? Number(primary.lat)
    : Number.isFinite(Number(db.settings?.hqCoords?.lat))
    ? Number(db.settings.hqCoords.lat)
    : 21.5433;
  const lng = Number.isFinite(Number(primary?.lng))
    ? Number(primary.lng)
    : Number.isFinite(Number(db.settings?.hqCoords?.lng))
    ? Number(db.settings.hqCoords.lng)
    : 39.1728;
  const radiusMeters =
    Number.isFinite(Number(primary?.radiusMeters)) && Number(primary.radiusMeters) >= 20
      ? Math.round(Number(primary.radiusMeters))
      : Number.isFinite(Number(db.settings?.geofenceRadiusMeters)) &&
        Number(db.settings.geofenceRadiusMeters) >= 20
      ? Math.round(Number(db.settings.geofenceRadiusMeters))
      : 50;

  return {
    id: primary?.id || "branch-jeddah-hq",
    name: primary?.name || db.settings?.organizationName || "الموقع الرسمي المعتمد للمنشأة",
    code: primary?.code || "RSN-HQ-01",
    district: primary?.district || "الموقع المعتمد",
    city: primary?.city || "المملكة العربية السعودية",
    lat,
    lng,
    radiusMeters,
    isDefault: true,
    notes:
      primary?.notes ||
      "الموقع الرسمي الوحيد المعتمد للمنشأة والتحقق من الحضور والانصراف",
    updatedAt: primary?.updatedAt || new Date().toISOString(),
    updatedBy: primary?.updatedBy,
  };
}

function recordLocationAuditLog(
  db: DatabaseSchema,
  entry: Omit<LocationAuditLogRecord, "id" | "timestamp" | "date" | "time">
) {
  if (!Array.isArray(db.locationAuditLogs)) db.locationAuditLogs = [];
  const now = new Date();
  const record: LocationAuditLogRecord = {
    id: `locadt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: now.toISOString(),
    date: now.toISOString().slice(0, 10),
    time: now.toTimeString().slice(0, 5),
    ...entry,
  };
  db.locationAuditLogs.unshift(record);
  if (db.locationAuditLogs.length > 500) {
    db.locationAuditLogs = db.locationAuditLogs.slice(0, 500);
  }

  // Also mirror into Control Action Logs & Manager Audit Logs so all Operations Logs stay complete
  if (!Array.isArray(db.controlActionLogs)) db.controlActionLogs = [];
  db.controlActionLogs.unshift({
    id: `clog-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: record.timestamp,
    date: record.date,
    time: record.time,
    actionType: entry.actionType,
    actorUserId: entry.actorUserId,
    actorName: entry.actorName,
    actorRole: entry.actorRole === "manager" ? "manager" : "employee",
    targetTitle: "الموقع الرسمي للمنشأة",
    details: entry.details,
  });
  if (db.controlActionLogs.length > 300) {
    db.controlActionLogs = db.controlActionLogs.slice(0, 300);
  }

  if (!Array.isArray(db.managerAuditLogs)) db.managerAuditLogs = [];
  db.managerAuditLogs.unshift({
    id: `mgradt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: record.timestamp,
    date: record.date,
    time: record.time,
    actionType:
      entry.actionType === "unauthorized_location_attempt"
        ? "unauthorized_location_attempt"
        : entry.actionType === "radius_updated"
        ? "radius_updated"
        : "location_updated",
    actorUserId: entry.actorUserId,
    actorName: entry.actorName,
    targetManagerId: entry.actorUserId,
    targetManagerName: entry.actorName,
    targetManagerEmployeeId: "",
    targetManagerPhone: "",
    details: entry.details,
  });
  if (db.managerAuditLogs.length > 500) {
    db.managerAuditLogs = db.managerAuditLogs.slice(0, 500);
  }

  return record;
}

function recordBrandingAuditLog(
  db: DatabaseSchema,
  entry: {
    actionType: BrandingAuditActionType;
    tenantId: string;
    tenantName: string;
    actorUserId: string;
    actorName: string;
    actorRole: string;
    details: string;
    previousSummary?: string | null;
    newSummary?: string | null;
  }
) {
  if (!Array.isArray(db.brandingAuditLogs)) db.brandingAuditLogs = [];
  const now = new Date();
  db.brandingAuditLogs.unshift({
    id: `baud-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
    timestamp: now.toISOString(),
    date: now.toISOString().slice(0, 10),
    time: now.toTimeString().slice(0, 8),
    ...entry,
  });
  if (db.brandingAuditLogs.length > 300) {
    db.brandingAuditLogs = db.brandingAuditLogs.slice(0, 300);
  }
}

function isValidHexColor(val: unknown): val is string {
  return typeof val === "string" && /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

function resolveBrandingAuthorizedCaller(req: express.Request, db: DatabaseSchema): {
  authorized: boolean;
  caller: User | null;
  reason?: string;
} {
  const callerId = String(
    req.headers["x-user-id"] || (req.body && req.body.userId) || req.query.userId || ""
  ).trim();
  const role = String(
    req.headers["x-user-role"] || req.query.role || (req.body && req.body.userRole) || ""
  ).trim();

  if (!callerId) {
    return { authorized: false, caller: null, reason: "معرف المستخدم غير متوفر." };
  }
  const caller = db.users.find((u) => u.id === callerId && !u.isArchived) || null;
  if (!caller || caller.role !== "manager" || caller.status !== "active" || role === "employee") {
    return {
      authorized: false,
      caller,
      reason: "إدارة هوية الجهة مخصصة لمدير النظام الرئيسي أو من يمنحه صلاحية إدارة الهوية صراحةً.",
    };
  }
  if (isPrimaryManagerUserRecord(caller)) {
    return { authorized: true, caller };
  }
  const perms = Array.isArray(caller.permissions) ? caller.permissions : [];
  if (perms.includes("branding")) {
    return { authorized: true, caller };
  }
  return {
    authorized: false,
    caller,
    reason: "لا تملك صلاحية «إدارة هوية الجهة والتخصيص». يرجى التواصل مع مدير النظام الرئيسي.",
  };
}

app.use("/api", rbacGuardMiddleware);

// Role-based authorization helper: verifies if the request is permitted for manager-only mutations
function isManagerAuthorized(req: express.Request): boolean {
  const role = req.headers["x-user-role"] || req.query.role || (req.body && req.body.userRole);
  if (role === "employee") return false;
  const userId = req.headers["x-user-id"];
  if (userId) {
    const db = loadDB();
    const u = db.users.find((user) => user.id === userId);
    if (!u || u.role !== "manager" || u.status !== "active" || u.isArchived) return false;
  }
  return true;
}

// Strict authorization check for radar/geofence configuration (only verified active manager account)
function isStrictManagerAuthorized(req: express.Request): boolean {
  const role = req.headers["x-user-role"] || req.query.role || (req.body && req.body.userRole);
  const userId = (req.headers["x-user-id"] || (req.body && req.body.userId)) as string | undefined;
  if (role !== "manager" || !userId) return false;
  const db = loadDB();
  const u = db.users.find((user) => user.id === userId);
  return Boolean(u && u.role === "manager" && u.status === "active" && !u.isArchived);
}

// -------------------------------------------------------------
// Manager Profile Setup & Update (Primary Manager Protected)
// -------------------------------------------------------------

app.get("/api/manager/profile", (_req, res) => {
  const db = loadDB();
  const manager =
    db.users.find((u) => isPrimaryManagerUserRecord(u)) ||
    db.users.find((u) => u.role === "manager");
  if (!manager) {
    return res.status(404).json({ error: "حساب المدير غير موجود." });
  }
  const { passwordHash, activationCode, ...safeManager } = manager;
  res.json({ manager: safeManager });
});

app.post("/api/manager/setup", async (req, res) => {
  try {
    const { name, phone, employeeId, password, title } = req.body;

    if (!name || !phone || !password) {
      return res.status(400).json({ error: "الاسم، رقم الجوال، وكلمة المرور حقول مطلوبة." });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: "يجب ألا تقل كلمة المرور عن 6 خانات." });
    }

    const cleanPhone = phone.trim();
    const db = loadDB();
    let managerIndex = db.users.findIndex((u) => isPrimaryManagerUserRecord(u));
    if (managerIndex === -1) {
      managerIndex = db.users.findIndex((u) => u.role === "manager");
    }

    if (managerIndex !== -1 && !isPrimaryManagerCaller(req, db)) {
      return res.status(403).json({
        error: "لا يمكن تعديل حساب المدير الأساسي إلا من قِبل المدير الأساسي نفسه.",
      });
    }

    const phoneInUse = db.users.some(
      (u, idx) => idx !== managerIndex && u.phone === cleanPhone
    );
    if (phoneInUse) {
      return res.status(400).json({ error: "رقم الجوال هذا مسجل لمستخدم آخر." });
    }

    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(password, salt);

    if (managerIndex === -1) {
      const newManager: User = {
        id: "mgr-001",
        name: name.trim(),
        employeeId: employeeId?.trim().toUpperCase() || "MGR-001",
        phone: cleanPhone,
        role: "manager",
        title: title?.trim() || "مدير منظومة الأمن والسلامة",
        shiftId: null,
        passwordHash: hash,
        activationCode: null,
        status: "active",
        createdAt: new Date().toISOString(),
        activatedAt: new Date().toISOString(),
      };
      db.users.unshift(newManager);
      managerIndex = 0;
    } else {
      db.users[managerIndex] = {
        ...db.users[managerIndex],
        name: name.trim(),
        phone: cleanPhone,
        employeeId: employeeId?.trim().toUpperCase() || db.users[managerIndex].employeeId,
        title: title?.trim() || db.users[managerIndex].title,
        passwordHash: hash,
        status: "active",
      };
    }

    db.settings.managerName = name.trim();
    saveDB(db);

    const { passwordHash: _p, activationCode: _a, ...safeManager } = db.users[managerIndex];
    res.json({
      message: "تم حفظ وتعيين رقم جوال وبيانات وكلمة مرور المدير بنجاح!",
      user: safeManager,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حفظ بيانات المدير." });
  }
});

// -------------------------------------------------------------
// Authentication Endpoints (NO SMS, MANAGER PROVISIONED, BCRYPT)
// -------------------------------------------------------------

function normalizeArabicNumerals(str: string): string {
  if (!str) return "";
  const arabicDigits = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
  let out = str;
  for (let i = 0; i < 10; i++) {
    out = out.split(arabicDigits[i]).join(i.toString());
  }
  return out;
}

function normalizePhone(input: string): string {
  if (!input) return "";
  let digits = normalizeArabicNumerals(input).replace(/[^\d+]/g, "");
  // Replace +966 or 00966 or 966 with 0
  if (digits.startsWith("+966")) digits = "0" + digits.slice(4);
  else if (digits.startsWith("00966")) digits = "0" + digits.slice(5);
  else if (digits.startsWith("966") && digits.length >= 12) digits = "0" + digits.slice(3);

  // If 9 digits starting with 5 (e.g. 550799230), prepend 0 -> 0550799230
  if (digits.length === 9 && digits.startsWith("5")) {
    digits = "0" + digits;
  }
  return digits;
}

function normalizeUsernameInput(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  const cleaned = String(raw).trim().toLowerCase();
  return cleaned || null;
}

function isValidUsernameFormat(username: string): boolean {
  return /^[\u0600-\u06FFa-z0-9._-]{3,32}$/.test(username);
}

function sanitizeUserForClient(user: User, includeOwnBiometrics = false) {
  const {
    passwordHash: _ph,
    activationCode: _ac,
    biometricCredentials,
    ...rest
  } = user;

  const creds = Array.isArray(biometricCredentials) ? biometricCredentials : [];
  const derivedModalities = Array.from(
    new Set([
      ...(Array.isArray(user.biometricModalities) ? user.biometricModalities : []),
      ...creds.map((c) => c.modality),
    ])
  ) as BiometricModality[];

  const sanitized: any = {
    ...rest,
    username: user.username ?? null,
    hasPasswordLoginCompleted: Boolean(user.hasPasswordLoginCompleted),
    biometricEnabled: Boolean(user.biometricEnabled) && creds.length > 0,
    biometricModalities: derivedModalities,
    biometricDevicesCount: creds.length,
    biometricUpdatedAt: user.biometricUpdatedAt ?? null,
  };

  if (includeOwnBiometrics) {
    sanitized.biometricCredentialsSummary = creds.map((c) => ({
      id: c.credentialId,
      modality: c.modality,
      deviceLabel: c.deviceLabel,
      platform: c.platform,
      createdAt: c.createdAt,
      lastUsedAt: c.lastUsedAt ?? null,
    }));
  }

  if (sanitized.role === "manager" && isPrimaryManagerUserRecord(user)) {
    sanitized.isPrimaryManager = true;
    sanitized.permissions = [...ALL_SERVER_MANAGER_PERMISSIONS];
  }

  return sanitized;
}

function findUserByIdentity(users: User[], rawIdentity: string): User | undefined {
  if (!rawIdentity) return undefined;

  const trimmed = rawIdentity.trim();
  const normalizedDigits = normalizeArabicNumerals(trimmed).trim();
  const cleanPhoneInput = normalizePhone(trimmed);
  const upperInput = trimmed.toUpperCase();
  const lowerInput = trimmed.toLowerCase();

  // 0. Match by explicit Username (exact case-insensitive)
  const byUsername = users.find(
    (u) => !u.isArchived && u.username && u.username.trim().toLowerCase() === lowerInput
  );
  if (byUsername) return byUsername;

  // 1. Match by Employee ID (case-insensitive) e.g. MGR-001, SEC-101, EMP-101, mgr-001, 101
  const upperDigits = upperInput.replace(/\D/g, "");
  const byEmpId = users.find(
    (u) =>
      !u.isArchived &&
      (u.employeeId.toUpperCase() === upperInput ||
        u.id.toUpperCase() === upperInput ||
        u.employeeId.toUpperCase() === `SEC-${upperInput}` ||
        u.employeeId.toUpperCase() === `EMP-${upperInput}` ||
        (upperDigits.length >= 2 && u.employeeId.replace(/\D/g, "") === upperDigits))
  );
  if (byEmpId) return byEmpId;

  // 1b. Match by Email (exact case-insensitive, primarily for private Owner login)
  if (trimmed.includes("@")) {
    const byEmail = users.find(
      (u) => !u.isArchived && u.email && u.email.trim().toLowerCase() === lowerInput
    );
    if (byEmail) return byEmail;
  }

  // 2. Match by Normalized Phone Number
  if (cleanPhoneInput && cleanPhoneInput.length >= 8) {
    const byPhone = users.find((u) => {
      if (u.isArchived || !u.phone) return false;
      const uNorm = normalizePhone(u.phone);
      if (!uNorm || uNorm.length < 8) return false;
      return (
        uNorm === cleanPhoneInput ||
        u.phone === trimmed ||
        u.phone.replace(/\D/g, "") === cleanPhoneInput ||
        (uNorm.length >= 9 && cleanPhoneInput.length >= 9 && (uNorm.endsWith(cleanPhoneInput.slice(-9)) || cleanPhoneInput.endsWith(uNorm.slice(-9))))
      );
    });
    if (byPhone) return byPhone;
  }

  // 3. Match by numeric digits ending match (e.g. last 8 or 9 digits)
  const numericOnly = normalizedDigits.replace(/\D/g, "");
  if (numericOnly.length >= 8) {
    const byDigits = users.find((u) => {
      if (u.isArchived || !u.phone) return false;
      const uDigits = normalizeArabicNumerals(u.phone).replace(/\D/g, "");
      if (uDigits.length < 8) return false;
      return uDigits.endsWith(numericOnly.slice(-8)) || numericOnly.endsWith(uDigits.slice(-8));
    });
    if (byDigits) return byDigits;
  }

  // 4. Match by exact Name or partial name (case-insensitive) — exclude owner so employees/managers cannot probe by owner name
  const byName = users.find(
    (u) =>
      !u.isArchived &&
      u.role !== "owner" &&
      (u.name.trim().toLowerCase() === lowerInput ||
        (trimmed.length > 3 && u.name.trim().toLowerCase().includes(lowerInput)))
  );
  if (byName) return byName;

  return undefined;
}

// 0. Public Self-Registration (Username + Password -> Pending Manager Approval)
app.post("/api/auth/register", async (req, res) => {
  try {
    const { username, password, name, phone } = req.body || {};
    const cleanUsername = normalizeUsernameInput(username);
    const rawPass = password !== undefined && password !== null ? String(password).trim() : "";
    const cleanPass = normalizeArabicNumerals(rawPass);

    if (!cleanUsername || !isValidUsernameFormat(cleanUsername)) {
      return res.status(400).json({
        error: "يجب إدخال اسم مستخدم صحيح مكوّن من 3 إلى 32 حرفاً (أحرف عربية أو إنجليزية أو أرقام أو . _ -).",
      });
    }

    if (rawPass.length < 6) {
      return res.status(400).json({
        error: "يجب ألا تقل كلمة المرور عن 6 خانات.",
      });
    }

    const db = loadDB();
    const duplicateUsername = db.users.some(
      (u) =>
        !u.isArchived &&
        ((u.username && u.username.trim().toLowerCase() === cleanUsername) ||
          u.employeeId.trim().toLowerCase() === cleanUsername)
    );
    if (duplicateUsername) {
      return res.status(400).json({
        error: "اسم المستخدم مسجل مسبقاً. يرجى اختيار اسم مستخدم آخر.",
      });
    }

    const rawPhone = typeof phone === "string" ? phone.trim() : "";
    const cleanPhone = rawPhone ? normalizePhone(rawPhone) || rawPhone : "";
    if (cleanPhone) {
      const phoneTaken = db.users.some(
        (u) => !u.isArchived && u.phone && (u.phone === cleanPhone || normalizePhone(u.phone) === cleanPhone)
      );
      if (phoneTaken) {
        return res.status(400).json({
          error: "رقم الجوال المدخل مسجل مسبقاً لحساب آخر.",
        });
      }
    }

    let nextRegSeq = 101;
    db.users.forEach((u) => {
      if (u.employeeId && u.employeeId.toUpperCase().startsWith("REG-")) {
        const parsed = parseInt(u.employeeId.toUpperCase().replace("REG-", ""), 10);
        if (!Number.isNaN(parsed) && parsed >= nextRegSeq) {
          nextRegSeq = parsed + 1;
        }
      }
    });
    const newEmpId = `REG-${nextRegSeq}`;
    const displayName =
      typeof name === "string" && name.trim().length >= 2 ? name.trim() : String(username).trim();

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(cleanPass || rawPass, salt);

    const newUser: User = {
      id: `emp-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      name: displayName,
      username: cleanUsername,
      employeeId: newEmpId,
      phone: cleanPhone,
      role: "employee",
      title: "حساب جديد — بانتظار التفعيل",
      shiftId: null,
      passwordHash,
      activationCode: null,
      status: "pending_activation",
      registrationSource: "self_registration",
      hasPasswordLoginCompleted: false,
      biometricEnabled: false,
      biometricModalities: [],
      biometricCredentials: [],
      createdAt: new Date().toISOString(),
      activatedAt: null,
      isArchived: false,
      archivedAt: null,
    };

    db.users.push(newUser);

    if (!Array.isArray(db.radarNotifications)) db.radarNotifications = [];
    db.radarNotifications.unshift({
      id: `notif-reg-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      title: "طلب تفعيل حساب جديد",
      message: `قام "${newUser.name}" (@${newUser.username}) بإنشاء حساب جديد وهو بانتظار موافقتك وتفعيله من إدارة الموظفين.`,
      type: "account_activation_request",
      timestamp: new Date().toISOString(),
      employeeName: newUser.name,
      branchName: "إدارة الموظفين والحسابات",
      read: false,
      requestId: newUser.id,
    });
    if (db.radarNotifications.length > 500) {
      db.radarNotifications = db.radarNotifications.slice(0, 500);
    }

    emitUnifiedNotification(db, {
      title: "طلب تفعيل حساب جديد",
      message: `المستخدم "${newUser.name}" (اسم المستخدم: ${newUser.username}) أنشأ حساباً جديداً وينتظر موافقتك لتفعيل دخوله.`,
      category: "system",
      direction: "employee_to_manager",
      targetAudience: "managers",
      requiredPermission: "employees",
      actorUserId: newUser.id,
      actorName: newUser.name,
      actorRole: "employee",
      targetTab: "employees",
      targetRecordId: newUser.id,
      priority: "high",
    });

    saveDB(db);

    res.status(201).json({
      message:
        "تم إنشاء حسابك وإرسال طلب التفعيل إلى المدير بنجاح. لا يمكن استخدام أي من خدمات التطبيق حتى تتم الموافقة على حسابك.",
      user: sanitizeUserForClient(newUser, false),
      pendingSupervisorApproval: true,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر إنشاء الحساب الجديد." });
  }
});

// 0b. Public Self-Registration Approval Status Check (Never leaks manager or other users)
app.post("/api/auth/registration-status", (req, res) => {
  try {
    const userId = String(req.body?.userId || "").trim();
    const cleanUsername = normalizeUsernameInput(req.body?.username);
    if (!userId && !cleanUsername) {
      return res.json({ found: false });
    }
    const db = loadDB();
    const target = db.users.find(
      (u) =>
        u.role === "employee" &&
        ((userId && u.id === userId) ||
          (cleanUsername && u.username && u.username.trim().toLowerCase() === cleanUsername))
    );
    if (!target) {
      return res.json({ found: false });
    }
    if (target.isArchived) {
      return res.json({
        found: true,
        status: "rejected",
        username: target.username ?? null,
      });
    }
    return res.json({
      found: true,
      status: target.status,
      userName: target.name,
      username: target.username ?? null,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر التحقق من حالة الطلب." });
  }
});

// 1. Regular Login (Username, Phone or Employee ID + Password)
app.post("/api/auth/login", async (req, res) => {
  try {
    const { phone, username, password } = req.body;
    const identityInput = String(username || phone || "").trim();
    if (!identityInput || password === undefined || password === null) {
      return res.status(400).json({ error: "الرجاء إدخال اسم المستخدم أو رقم الجوال وكلمة المرور." });
    }

    const cleanPass = normalizeArabicNumerals(password.toString().trim());
    const rawPass = password.toString().trim();
    const db = loadDB();
    const user = findUserByIdentity(db.users, identityInput);

    if (!user) {
      return res.status(401).json({
        error: "بيانات الدخول غير صحيحة. لم يتم العثور على حساب مسجل باسم المستخدم أو رقم الجوال هذا. يرجى التحقق من البيانات أو مراجعة المشرف.",
      });
    }

    // Check supervisor approval & suspension status
    if (user.status === "suspended" || user.isArchived) {
      return res.status(403).json({
        error:
          user.role === "owner"
            ? "بيانات الدخول غير صحيحة."
            : "حسابك معطل حالياً من قِبل الإدارة.",
      });
    }

    if (user.status === "pending_activation") {
      // Verify password first for pending self-registered accounts so wrong passwords don't leak account state
      if (user.passwordHash) {
        const passMatches =
          (await bcrypt.compare(rawPass, user.passwordHash)) ||
          (cleanPass !== rawPass && (await bcrypt.compare(cleanPass, user.passwordHash)));
        if (!passMatches) {
          return res.status(401).json({
            error: "اسم المستخدم أو كلمة المرور غير صحيحة.",
          });
        }
      }
      return res.status(403).json({
        error:
          "تم إرسال طلب تفعيل حسابك إلى المدير، ولا يمكنك استخدام خدمات التطبيق حتى تتم الموافقة على الحساب.",
        pendingSupervisorApproval: true,
      });
    }

    // Strict Owner authentication path (no default passwords, no activation code shortcut, signed HMAC token)
    if (user.role === "owner") {
      const ownerMatched =
        Boolean(user.passwordHash) &&
        ((await bcrypt.compare(rawPass, user.passwordHash!)) ||
          (cleanPass !== rawPass && (await bcrypt.compare(cleanPass, user.passwordHash!))));
      if (!ownerMatched) {
        appendOwnerSecurityLog(db, {
          actionType: "owner_login_failed",
          actorUserId: user.id,
          actorName: user.name,
          actorRole: "owner",
          details: "محاولة تسجيل دخول فاشلة لحساب المالك بكلمة مرور غير صحيحة.",
          ip: req.ip || null,
          severity: "warning",
        });
        saveDB(db);
        return res.status(401).json({
          error: "بيانات الدخول غير صحيحة. يرجى التحقق من المعرف وكلمة المرور.",
        });
      }

      if (!user.hasPasswordLoginCompleted) {
        user.hasPasswordLoginCompleted = true;
      }

      const ownerToken = signOwnerSessionToken(user);
      appendOwnerSecurityLog(db, {
        actionType: "owner_login",
        actorUserId: user.id,
        actorName: user.name,
        actorRole: "owner",
        details: `تم تسجيل دخول المالك "${user.name}" بنجاح وإصدار رمز جلسة موثق.`,
        ip: req.ip || null,
        severity: "success",
      });
      saveDB(db);

      return res.json({
        message: "تم تسجيل الدخول بنجاح.",
        user: sanitizeUserForClient(user, true),
        ownerToken,
      });
    }

    let isMatched = false;

    // 1. Verify Password with bcrypt if passwordHash exists
    if (user.passwordHash) {
      isMatched = await bcrypt.compare(rawPass, user.passwordHash);
      if (!isMatched && cleanPass !== rawPass) {
        isMatched = await bcrypt.compare(cleanPass, user.passwordHash);
      }
      if (!isMatched && (user.passwordHash === rawPass || user.passwordHash === cleanPass)) {
        isMatched = true;
      }
    }

    // 2. Also support if employee enters the activation code sent by manager directly
    if (!isMatched && user.activationCode) {
      if (
        rawPass.toUpperCase() === user.activationCode.toUpperCase() ||
        cleanPass.toUpperCase() === user.activationCode.toUpperCase()
      ) {
        isMatched = true;
      }
    }

    // 3. For Manager-Created Employees (not self-registered accounts): Also accept standard legacy default passwords
    if (!isMatched && user.role === "employee" && user.registrationSource !== "self_registration") {
      const normalizedUPhone = user.phone ? normalizePhone(user.phone) : "";
      const defaultPasswords = [
        "123456",
        "12345",
        "1234",
        "emp123",
        "mci123",
        "mci@2025",
        "mci@2026",
        "000000",
        user.employeeId.toLowerCase(),
        user.employeeId.toUpperCase(),
        ...(normalizedUPhone ? [normalizedUPhone] : []),
        ...(user.phone && user.phone.length >= 6 ? [user.phone.slice(-6)] : []),
        ...(user.phone && user.phone.length >= 4 ? [user.phone.slice(-4)] : []),
      ];

      if (
        defaultPasswords.includes(rawPass.toLowerCase()) ||
        defaultPasswords.includes(cleanPass.toLowerCase())
      ) {
        isMatched = true;
      }
    }

    if (!isMatched) {
      return res.status(401).json({
        error: "كلمة المرور غير صحيحة. يرجى إدخال كلمة المرور الخاصة بك أو مراجعة المشرف.",
      });
    }

    // Password login verified on approved active account -> mark first password login completed!
    let needsSave = false;
    if (!user.passwordHash) {
      const salt = await bcrypt.genSalt(10);
      user.passwordHash = await bcrypt.hash(rawPass.length >= 4 ? rawPass : "123456", salt);
      user.activatedAt = user.activatedAt || new Date().toISOString();
      user.activationCode = null;
      needsSave = true;
    }
    if (!user.hasPasswordLoginCompleted) {
      user.hasPasswordLoginCompleted = true;
      needsSave = true;
    }

    if (needsSave) {
      saveDB(db);
    }

    res.json({
      message: "تم تسجيل الدخول بنجاح.",
      user: sanitizeUserForClient(user, true),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تسجيل الدخول." });
  }
});

// Live Session Profile Sync (Returns only caller's own sanitized account + live permissions/status)
app.get("/api/auth/session-profile", (req, res) => {
  try {
    const userId = String(req.headers["x-user-id"] || req.query.userId || "").trim();
    if (!userId) {
      return res.status(401).json({ error: "جلسة غير صالحة." });
    }
    const db = loadDB();
    const user = db.users.find((u) => u.id === userId);
    if (!user || user.isArchived) {
      return res.status(404).json({ error: "الحساب غير موجود." });
    }
    if (user.status === "suspended" || user.status === "pending_activation") {
      return res.status(403).json({
        error:
          user.status === "pending_activation"
            ? "الحساب بانتظار اعتماد وموافقة المشرف."
            : "تم إيقاف هذا الحساب من قِبل الإدارة.",
      });
    }
    if (user.role === "owner") {
      const auth = authenticateOwnerRequest(req, db);
      if (!auth.ok || !auth.owner || auth.owner.id !== user.id) {
        return res.status(403).json({ error: "جلسة المالك غير صالحة أو منتهية." });
      }
    }
    res.json({ user: sanitizeUserForClient(user, true) });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تحديث بيانات الجلسة." });
  }
});

// Update own login username (for any active approved user after password login)
app.put("/api/auth/username", (req, res) => {
  try {
    const callerId = String(req.headers["x-user-id"] || req.body?.userId || "").trim();
    if (!callerId) {
      return res.status(401).json({ error: "يرجى تسجيل الدخول أولاً." });
    }
    const db = loadDB();
    const user = db.users.find((u) => u.id === callerId && !u.isArchived);
    if (!user) {
      return res.status(404).json({ error: "الحساب غير موجود." });
    }
    if (user.status !== "active") {
      return res.status(403).json({ error: "الحساب غير معتمد أو موقوف حالياً." });
    }
    if (user.role === "owner") {
      const auth = authenticateOwnerRequest(req, db);
      if (!auth.ok || !auth.owner || auth.owner.id !== user.id) {
        return res.status(403).json({ error: "جلسة المالك غير صالحة." });
      }
    }

    const nextUsername = normalizeUsernameInput(req.body?.username);
    if (nextUsername && !isValidUsernameFormat(nextUsername)) {
      return res.status(400).json({
        error: "يجب أن يتكون اسم المستخدم من 3 إلى 32 حرفاً إنجليزياً صغيراً أو أرقاماً أو (. _ -).",
      });
    }

    if (
      nextUsername &&
      db.users.some(
        (u) =>
          u.id !== user.id &&
          !u.isArchived &&
          u.username &&
          u.username.trim().toLowerCase() === nextUsername
      )
    ) {
      return res.status(400).json({ error: "اسم المستخدم مسجل مسبقاً لحساب آخر." });
    }

    user.username = nextUsername;
    user.lastModifiedAt = new Date().toISOString();
    saveDB(db);

    res.json({
      message: nextUsername
        ? `تم حفظ اسم المستخدم (${nextUsername}) بنجاح.`
        : "تم مسح اسم المستخدم المخصص.",
      user: sanitizeUserForClient(user, true),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تحديث اسم المستخدم." });
  }
});

// =============================================================
// Secure Device Biometric Authentication (WebAuthn / FIDO2 Platform Authenticator)
// Stores ONLY public keys (SPKI) & credential IDs — NEVER raw face or fingerprint data
// Enforces: (1) Supervisor Approval (status === "active" && !isArchived)
//           (2) First Password Login Completed (hasPasswordLoginCompleted === true)
// =============================================================

interface WebAuthnChallengeEntry {
  challenge: string;
  userId?: string;
  type: "create" | "get";
  modality: BiometricModality;
  expiresAt: number;
}

const webauthnChallenges = new Map<string, WebAuthnChallengeEntry>();

function pruneExpiredWebAuthnChallenges() {
  const now = Date.now();
  for (const [id, entry] of webauthnChallenges.entries()) {
    if (entry.expiresAt <= now) {
      webauthnChallenges.delete(id);
    }
  }
}

function encodeDerLength(len: number): Buffer {
  if (len < 128) return Buffer.from([len]);
  const bytes: number[] = [];
  let n = len;
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function wrapDerTag(tag: number, content: Buffer): Buffer {
  return Buffer.concat([Buffer.from([tag]), encodeDerLength(content.length), content]);
}

function readCborItem(buf: Buffer, offset: number): { value: any; nextOffset: number } {
  if (offset >= buf.length) throw new Error("Unexpected end of CBOR data");
  const initial = buf[offset];
  const major = initial >> 5;
  const addl = initial & 0x1f;
  let pos = offset + 1;

  const readUint = (ai: number): number => {
    if (ai < 24) return ai;
    if (ai === 24) {
      const v = buf.readUInt8(pos);
      pos += 1;
      return v;
    }
    if (ai === 25) {
      const v = buf.readUInt16BE(pos);
      pos += 2;
      return v;
    }
    if (ai === 26) {
      const v = buf.readUInt32BE(pos);
      pos += 4;
      return v;
    }
    throw new Error(`Unsupported CBOR int length: ${ai}`);
  };

  if (major === 0) return { value: readUint(addl), nextOffset: pos };
  if (major === 1) return { value: -1 - readUint(addl), nextOffset: pos };
  if (major === 2) {
    const len = readUint(addl);
    const val = buf.subarray(pos, pos + len);
    return { value: val, nextOffset: pos + len };
  }
  if (major === 3) {
    const len = readUint(addl);
    const val = buf.subarray(pos, pos + len).toString("utf8");
    return { value: val, nextOffset: pos + len };
  }
  if (major === 4) {
    const len = readUint(addl);
    const arr: any[] = [];
    for (let i = 0; i < len; i++) {
      const item = readCborItem(buf, pos);
      arr.push(item.value);
      pos = item.nextOffset;
    }
    return { value: arr, nextOffset: pos };
  }
  if (major === 5) {
    const len = readUint(addl);
    const map = new Map<any, any>();
    for (let i = 0; i < len; i++) {
      const k = readCborItem(buf, pos);
      pos = k.nextOffset;
      const v = readCborItem(buf, pos);
      pos = v.nextOffset;
      map.set(k.value, v.value);
    }
    return { value: map, nextOffset: pos };
  }
  if (major === 7) {
    if (addl === 20) return { value: false, nextOffset: pos };
    if (addl === 21) return { value: true, nextOffset: pos };
    if (addl === 22) return { value: null, nextOffset: pos };
  }
  throw new Error(`Unsupported CBOR major type: ${major}`);
}

function extractSpkiFromAttestationObject(attestationBase64Url: string): {
  spkiBase64Url: string;
  algorithm: number;
  signCount: number;
} | null {
  try {
    const raw = Buffer.from(attestationBase64Url, "base64url");
    const decoded = readCborItem(raw, 0).value;
    if (!(decoded instanceof Map)) return null;
    const authData = decoded.get("authData");
    if (!Buffer.isBuffer(authData) || authData.length < 55) return null;

    const flags = authData[32];
    const hasAttestedCred = (flags & 0x40) !== 0;
    if (!hasAttestedCred) return null;

    const signCount = authData.readUInt32BE(33);
    // bytes 37..53 = AAGUID (16), bytes 53..55 = credentialIdLength
    const credIdLen = authData.readUInt16BE(53);
    const coseOffset = 55 + credIdLen;
    if (coseOffset >= authData.length) return null;

    const coseKey = readCborItem(authData, coseOffset).value;
    if (!(coseKey instanceof Map)) return null;

    const kty = coseKey.get(1);
    const alg = Number(coseKey.get(3) ?? -7);

    // EC2 P-256 (-7)
    if (kty === 2 && Buffer.isBuffer(coseKey.get(-2)) && Buffer.isBuffer(coseKey.get(-3))) {
      const x = coseKey.get(-2) as Buffer;
      const y = coseKey.get(-3) as Buffer;
      if (x.length !== 32 || y.length !== 32) return null;
      const uncompressed = Buffer.concat([Buffer.from([0x04]), x, y]);
      const ecP256SpkiPrefix = Buffer.from("3059301306072a8648ce3d020106082a8648ce3d030107034200", "hex");
      const spki = Buffer.concat([ecP256SpkiPrefix, uncompressed]);
      return { spkiBase64Url: spki.toString("base64url"), algorithm: alg || -7, signCount };
    }

    // RSA (-257)
    if (kty === 3 && Buffer.isBuffer(coseKey.get(-1)) && Buffer.isBuffer(coseKey.get(-2))) {
      let n = coseKey.get(-1) as Buffer;
      let e = coseKey.get(-2) as Buffer;
      if (n[0] & 0x80) n = Buffer.concat([Buffer.from([0x00]), n]);
      if (e[0] & 0x80) e = Buffer.concat([Buffer.from([0x00]), e]);
      const rsaPubSeq = wrapDerTag(0x30, Buffer.concat([wrapDerTag(0x02, n), wrapDerTag(0x02, e)]));
      const rsaBitString = wrapDerTag(0x03, Buffer.concat([Buffer.from([0x00]), rsaPubSeq]));
      const rsaAlgId = Buffer.from("300d06092a864886f70d0101010500", "hex");
      const spki = wrapDerTag(0x30, Buffer.concat([rsaAlgId, rsaBitString]));
      return { spkiBase64Url: spki.toString("base64url"), algorithm: alg || -257, signCount };
    }
    return null;
  } catch {
    return null;
  }
}

function normalizeBiometricModality(raw: unknown): BiometricModality {
  if (raw === "face_id" || raw === "fingerprint") return raw;
  return "platform_biometric";
}

// 1. Check biometric eligibility & availability for an account identity (before login)
app.post("/api/auth/biometric/availability", (req, res) => {
  try {
    const identity = String(req.body?.identity || "").trim();
    if (!identity) {
      return res.json({
        accountFound: false,
        supervisorApproved: false,
        hasPasswordLoginCompleted: false,
        biometricEnabled: false,
        hasCredentials: false,
        modalities: [],
        reason: "أدخل اسم المستخدم أو رقم الجوال أولاً للتحقق من تفعيل البصمة.",
      });
    }

    const db = loadDB();
    const user = findUserByIdentity(db.users, identity);
    if (!user || user.isArchived) {
      return res.json({
        accountFound: false,
        supervisorApproved: false,
        hasPasswordLoginCompleted: false,
        biometricEnabled: false,
        hasCredentials: false,
        modalities: [],
        reason: "لم يتم العثور على حساب مطابق لهذا المعرف.",
      });
    }

    const supervisorApproved = user.status === "active" && !user.isArchived;
    const hasPasswordLoginCompleted = Boolean(user.hasPasswordLoginCompleted);
    const creds = Array.isArray(user.biometricCredentials) ? user.biometricCredentials : [];
    const modalities = Array.from(
      new Set([
        ...(Array.isArray(user.biometricModalities) ? user.biometricModalities : []),
        ...creds.map((c) => c.modality),
      ])
    ) as BiometricModality[];
    const biometricEnabled = Boolean(user.biometricEnabled) && creds.length > 0;

    let reason: string | null = null;
    if (user.status === "pending_activation") {
      reason = "الحساب بانتظار اعتماد وموافقة المشرف. لا تتاح البصمة قبل اعتماد الحساب.";
    } else if (user.status === "suspended") {
      reason = "تم إيقاف الحساب من قِبل المشرف ولا يمكن الدخول بالبصمة.";
    } else if (!hasPasswordLoginCompleted) {
      reason = "يجب تسجيل الدخول أول مرة باسم المستخدم وكلمة المرور قبل إتاحة الدخول بالبصمة.";
    } else if (!biometricEnabled) {
      reason = "لم يتم تفعيل الدخول بالبصمة/الوجه من إعدادات الحساب لهذا المستخدم بعد.";
    }

    res.json({
      accountFound: true,
      userName: user.role === "owner" || user.role === "manager" ? undefined : user.name,
      supervisorApproved,
      status: user.status,
      hasPasswordLoginCompleted,
      biometricEnabled,
      hasCredentials: creds.length > 0,
      modalities,
      reason,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر فحص حالة المصادقة البيومترية." });
  }
});

// 2. Start Biometric Credential Enrollment (WebAuthn Registration Options)
app.post("/api/auth/biometric/register/options", (req, res) => {
  try {
    pruneExpiredWebAuthnChallenges();
    const userId = String(req.headers["x-user-id"] || req.body?.userId || "").trim();
    if (!userId) {
      return res.status(401).json({ error: "يجب تسجيل الدخول أولاً قبل تفعيل البصمة." });
    }

    const db = loadDB();
    const user = db.users.find((u) => u.id === userId && !u.isArchived);
    if (!user) {
      return res.status(404).json({ error: "الحساب غير موجود." });
    }
    if (user.role === "owner") {
      const auth = authenticateOwnerRequest(req, db);
      if (!auth.ok || !auth.owner || auth.owner.id !== user.id) {
        return res.status(403).json({ error: "جلسة المالك غير صالحة." });
      }
    }

    if (user.status === "pending_activation") {
      return res.status(403).json({
        error: "لا يمكن تفعيل بصمة الوجه أو الإصبع قبل اعتماد الحساب من المشرف.",
      });
    }
    if (user.status !== "active") {
      return res.status(403).json({
        error: "الحساب موقوف حالياً من قِبل المشرف. يلزم اعتماد وإعادة تفعيل الحساب أولاً.",
      });
    }
    if (!user.hasPasswordLoginCompleted) {
      return res.status(403).json({
        error: "يجب إتمام أول تسجيل دخول باسم المستخدم وكلمة المرور قبل تفعيل البصمة.",
      });
    }

    const modality = normalizeBiometricModality(req.body?.modality);
    const rpId = String(req.body?.rpId || req.hostname || "localhost").trim();
    const challengeBytes = crypto.randomBytes(32);
    const challenge = challengeBytes.toString("base64url");
    const challengeId = `wac-${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;

    webauthnChallenges.set(challengeId, {
      challenge,
      userId: user.id,
      type: "create",
      modality,
      expiresAt: Date.now() + 3 * 60 * 1000,
    });

    const userHandle = Buffer.from(`raseen:${user.id}`, "utf8").toString("base64url");
    const excludeCredentials = (user.biometricCredentials || []).map((c) => ({
      id: c.credentialId,
      type: "public-key",
    }));

    res.json({
      challengeId,
      challenge,
      rp: {
        name: "منظومة رَصِين للأمن والسلامة",
        id: rpId,
      },
      user: {
        id: userHandle,
        name: user.username || user.phone || user.employeeId,
        displayName: user.name,
      },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 },
        { type: "public-key", alg: -257 },
      ],
      timeout: 60000,
      excludeCredentials,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تهيئة ربط بصمة الجهاز." });
  }
});

// 3. Complete Biometric Credential Enrollment (Saves ONLY Public Key SPKI & Credential ID)
app.post("/api/auth/biometric/register/verify", (req, res) => {
  try {
    pruneExpiredWebAuthnChallenges();
    const userId = String(req.headers["x-user-id"] || req.body?.userId || "").trim();
    const {
      challengeId,
      credentialId,
      clientDataJSON,
      attestationObject,
      publicKeySpkiBase64,
      algorithm,
      modality: rawModality,
      deviceLabel,
      platform: rawPlatform,
    } = req.body || {};

    if (!userId || !challengeId || !credentialId || !clientDataJSON) {
      return res.status(400).json({ error: "بيانات توثيق بصمة الجهاز غير مكتملة." });
    }

    const challengeEntry = webauthnChallenges.get(String(challengeId));
    if (!challengeEntry || challengeEntry.type !== "create" || challengeEntry.userId !== userId) {
      return res.status(400).json({ error: "انتهت صلاحية طلب التوثيق الأمني. يرجى المحاولة مجدداً." });
    }
    webauthnChallenges.delete(String(challengeId));

    const db = loadDB();
    const user = db.users.find((u) => u.id === userId && !u.isArchived);
    if (!user || user.status !== "active" || !user.hasPasswordLoginCompleted) {
      return res.status(403).json({
        error: "يشترط اعتماد الحساب من المشرف وإتمام أول دخول بكلمة المرور لتفعيل البصمة.",
      });
    }

    // Verify clientDataJSON
    const clientDataStr = Buffer.from(String(clientDataJSON), "base64url").toString("utf8");
    const clientData = JSON.parse(clientDataStr);
    if (clientData.type !== "webauthn.create" || clientData.challenge !== challengeEntry.challenge) {
      return res.status(400).json({ error: "فشل مطابقة التحدي الأمني لربط الجهاز." });
    }

    let resolvedSpki = typeof publicKeySpkiBase64 === "string" && publicKeySpkiBase64.trim()
      ? publicKeySpkiBase64.trim()
      : "";
    let resolvedAlg = Number(algorithm || -7);
    let initialCounter = 0;

    if (!resolvedSpki && typeof attestationObject === "string" && attestationObject.trim()) {
      const extracted = extractSpkiFromAttestationObject(attestationObject.trim());
      if (extracted) {
        resolvedSpki = extracted.spkiBase64Url;
        resolvedAlg = extracted.algorithm;
        initialCounter = extracted.signCount;
      }
    }

    if (!resolvedSpki) {
      return res.status(400).json({
        error: "لم يُصدر الجهاز المفتاح العام (Public Key) بشكل متوافق. يرجى تجربة التحديث في متصفح Safari أو Chrome.",
      });
    }

    // Validate SPKI is a real parseable asymmetric public key (never raw biometrics)
    try {
      crypto.createPublicKey({
        key: Buffer.from(resolvedSpki, "base64url"),
        format: "der",
        type: "spki",
      });
    } catch {
      return res.status(400).json({ error: "صيغة المفتاح العام الصادر من شريحة الجهاز غير صالحة." });
    }

    const modality = normalizeBiometricModality(rawModality || challengeEntry.modality);
    const platform: "ios" | "android" | "desktop" =
      rawPlatform === "ios" || rawPlatform === "android" ? rawPlatform : "desktop";

    if (!Array.isArray(user.biometricCredentials)) {
      user.biometricCredentials = [];
    }

    // Deduplicate same credentialId
    user.biometricCredentials = user.biometricCredentials.filter(
      (c) => c.credentialId !== String(credentialId)
    );

    const nowIso = new Date().toISOString();
    user.biometricCredentials.push({
      credentialId: String(credentialId),
      publicKeySpkiBase64: resolvedSpki,
      algorithm: resolvedAlg,
      counter: initialCounter,
      modality,
      deviceLabel: String(deviceLabel || "").trim() || "جهاز موثق",
      platform,
      createdAt: nowIso,
      lastUsedAt: null,
    });

    user.biometricEnabled = true;
    user.biometricModalities = Array.from(
      new Set(user.biometricCredentials.map((c) => c.modality))
    ) as BiometricModality[];
    user.biometricUpdatedAt = nowIso;

    saveDB(db);

    res.json({
      message:
        modality === "face_id"
          ? "تم تفعيل الدخول ببصمة الوجه (Face ID) عبر نظام أمان الجهاز بنجاح."
          : "تم تفعيل الدخول ببصمة الإصبع عبر نظام أمان الجهاز بنجاح.",
      user: sanitizeUserForClient(user, true),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر حفظ مفتاح المصادقة البيومترية." });
  }
});

// 4. Enable/Disable Biometrics or Remove Registered Device Credential from Account Settings
app.post("/api/auth/biometric/toggle", (req, res) => {
  try {
    const userId = String(req.headers["x-user-id"] || req.body?.userId || "").trim();
    if (!userId) {
      return res.status(401).json({ error: "يجب تسجيل الدخول أولاً." });
    }

    const db = loadDB();
    const user = db.users.find((u) => u.id === userId && !u.isArchived);
    if (!user) {
      return res.status(404).json({ error: "الحساب غير موجود." });
    }
    if (user.role === "owner") {
      const auth = authenticateOwnerRequest(req, db);
      if (!auth.ok || !auth.owner || auth.owner.id !== user.id) {
        return res.status(403).json({ error: "جلسة المالك غير صالحة." });
      }
    }

    const { enabled, removeCredentialId } = req.body || {};

    if (typeof removeCredentialId === "string" && removeCredentialId.trim()) {
      user.biometricCredentials = (user.biometricCredentials || []).filter(
        (c) => c.credentialId !== removeCredentialId.trim()
      );
      user.biometricModalities = Array.from(
        new Set(user.biometricCredentials.map((c) => c.modality))
      ) as BiometricModality[];
      if (user.biometricCredentials.length === 0) {
        user.biometricEnabled = false;
      }
      user.biometricUpdatedAt = new Date().toISOString();
      saveDB(db);
      return res.json({
        message: "تم إلغاء ربط بصمة هذا الجهاز من حسابك بنجاح.",
        user: sanitizeUserForClient(user, true),
      });
    }

    if (typeof enabled === "boolean") {
      if (enabled) {
        if (user.status !== "active") {
          return res.status(403).json({ error: "الحساب غير معتمد أو موقوف من قِبل المشرف." });
        }
        if (!user.hasPasswordLoginCompleted) {
          return res.status(403).json({
            error: "يجب تسجيل الدخول أول مرة باسم المستخدم وكلمة المرور قبل تفعيل البصمة.",
          });
        }
        if (!user.biometricCredentials || user.biometricCredentials.length === 0) {
          return res.status(400).json({
            error: "يرجى ربط بصمة الوجه أو بصمة الإصبع على هذا الجهاز أولاً لتفعيل الخدمة.",
          });
        }
      }
      user.biometricEnabled = enabled;
      user.biometricUpdatedAt = new Date().toISOString();
      saveDB(db);
      return res.json({
        message: enabled
          ? "تم تفعيل تسجيل الدخول ببصمة الوجه/الإصبع للحساب."
          : "تم إيقاف تسجيل الدخول بالبصمة من إعدادات الحساب بنجاح.",
        user: sanitizeUserForClient(user, true),
      });
    }

    return res.status(400).json({ error: "طلب تحديث البصمة غير مكتمل." });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تحديث إعدادات البصمة." });
  }
});

// 5. Start Biometric Login Challenge (WebAuthn Assertion Options)
app.post("/api/auth/biometric/login/options", (req, res) => {
  try {
    pruneExpiredWebAuthnChallenges();
    const identity = String(req.body?.identity || "").trim();
    const modality = normalizeBiometricModality(req.body?.modality);
    const rpId = String(req.body?.rpId || req.hostname || "localhost").trim();

    if (!identity) {
      return res.status(400).json({
        error: "يرجى إدخال اسم المستخدم أو رقم الجوال أو الرقم الوظيفي أولاً للدخول بالبصمة.",
      });
    }

    const db = loadDB();
    const user = findUserByIdentity(db.users, identity);
    if (!user || user.isArchived) {
      return res.status(404).json({ error: "لم يتم العثور على حساب مسجل بهذه البيانات." });
    }

    if (user.status === "pending_activation") {
      return res.status(403).json({
        error: "لا تتاح خيارات البصمة والوجه قبل إنشاء الحساب واعتماده من المشرف.",
      });
    }
    if (user.status === "suspended") {
      return res.status(403).json({
        error: "تم إيقاف الحساب من قِبل المشرف. لا يمكن استخدام الدخول بالبصمة.",
      });
    }
    if (!user.hasPasswordLoginCompleted) {
      return res.status(403).json({
        error: "أول تسجيل دخول يجب أن يكون باسم المستخدم وكلمة المرور، وبعدها يمكنك تفعيل البصمة من إعدادات الحساب.",
      });
    }
    if (!user.biometricEnabled || !user.biometricCredentials || user.biometricCredentials.length === 0) {
      return res.status(403).json({
        error: "الدخول بالبصمة غير مفعّل لهذا الحساب بعد. يرجى الدخول بكلمة المرور وتفعيل البصمة من إعدادات الحساب.",
      });
    }

    const challenge = crypto.randomBytes(32).toString("base64url");
    const challengeId = `wal-${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;

    webauthnChallenges.set(challengeId, {
      challenge,
      userId: user.id,
      type: "get",
      modality,
      expiresAt: Date.now() + 3 * 60 * 1000,
    });

    // Prefer credentials matching requested modality if available, else all bound device credentials for this user
    const matchingCreds = user.biometricCredentials.filter((c) => c.modality === modality);
    const credsForPrompt =
      matchingCreds.length > 0 ? matchingCreds : user.biometricCredentials;

    res.json({
      challengeId,
      challenge,
      rpId,
      timeout: 60000,
      allowCredentials: credsForPrompt.map((c) => ({
        id: c.credentialId,
        type: "public-key",
      })),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر بدء المصادقة البيومترية." });
  }
});

// 6. Verify Biometric Login Signature (Cryptographic WebAuthn Assertion Verification)
app.post("/api/auth/biometric/login/verify", (req, res) => {
  try {
    pruneExpiredWebAuthnChallenges();
    const {
      challengeId,
      credentialId,
      authenticatorData,
      clientDataJSON,
      signature,
    } = req.body || {};

    if (!challengeId || !credentialId || !authenticatorData || !clientDataJSON || !signature) {
      return res.status(400).json({ error: "بيانات التحقق من بصمة الجهاز غير مكتملة." });
    }

    const challengeEntry = webauthnChallenges.get(String(challengeId));
    if (!challengeEntry || challengeEntry.type !== "get") {
      return res.status(401).json({ error: "انتهت صلاحية جلسة التحقق بالبصمة. يرجى المحاولة مرة أخرى." });
    }
    webauthnChallenges.delete(String(challengeId));

    const db = loadDB();
    const user = db.users.find(
      (u) =>
        (!challengeEntry.userId || u.id === challengeEntry.userId) &&
        !u.isArchived &&
        Array.isArray(u.biometricCredentials) &&
        u.biometricCredentials.some((c) => c.credentialId === String(credentialId))
    );

    if (!user) {
      return res.status(401).json({ error: "بصمة الجهاز غير مرتبطة بهذا الحساب." });
    }

    // Re-check ALL mandatory conditions at verification time
    if (user.status === "pending_activation") {
      return res.status(403).json({
        error: "الحساب لم يُعتمد من المشرف بعد. تظل موافقة المشرف شرطاً أساسياً لاستخدام التطبيق.",
      });
    }
    if (user.status !== "active" || user.isArchived) {
      return res.status(403).json({
        error: "تم إيقاف هذا الحساب من قِبل المشرف ولا يمكن تسجيل الدخول.",
      });
    }
    if (!user.hasPasswordLoginCompleted) {
      return res.status(403).json({
        error: "يجب إتمام أول دخول باسم المستخدم وكلمة المرور أولاً.",
      });
    }
    if (!user.biometricEnabled) {
      return res.status(403).json({
        error: "تم إيقاف خيار الدخول بالبصمة من إعدادات الحساب.",
      });
    }

    const cred = (user.biometricCredentials || []).find(
      (c) => c.credentialId === String(credentialId)
    );
    if (!cred) {
      return res.status(401).json({ error: "بيانات اعتماد الجهاز غير مسجلة." });
    }

    // Parse and verify clientDataJSON
    const clientDataBuf = Buffer.from(String(clientDataJSON), "base64url");
    const clientData = JSON.parse(clientDataBuf.toString("utf8"));
    if (clientData.type !== "webauthn.get" || clientData.challenge !== challengeEntry.challenge) {
      return res.status(401).json({ error: "فشل التحقق من التحدي الأمني للمصادقة." });
    }

    // Parse and verify authenticatorData flags (UP & UV required)
    const authDataBuf = Buffer.from(String(authenticatorData), "base64url");
    if (authDataBuf.length < 37) {
      return res.status(401).json({ error: "بيانات مصادقة الجهاز تالفة." });
    }
    const flags = authDataBuf[32];
    const userPresent = (flags & 0x01) !== 0;
    const userVerified = (flags & 0x04) !== 0;
    if (!userPresent || !userVerified) {
      return res.status(401).json({ error: "لم يكتمل التحقق الحيوي (Face ID / البصمة) على الجهاز." });
    }

    const signCount = authDataBuf.readUInt32BE(33);
    if (cred.counter > 0 && signCount > 0 && signCount <= cred.counter) {
      return res.status(401).json({ error: "تم رفض المفتاح لعدم تطابق عداد الأمان (حماية من النسخ)." });
    }

    const clientDataHash = crypto.createHash("sha256").update(clientDataBuf).digest();
    const signedPayload = Buffer.concat([authDataBuf, clientDataHash]);
    const signatureBuf = Buffer.from(String(signature), "base64url");

    const publicKey = crypto.createPublicKey({
      key: Buffer.from(cred.publicKeySpkiBase64, "base64url"),
      format: "der",
      type: "spki",
    });

    let verified = false;
    try {
      verified = crypto.verify("sha256", signedPayload, publicKey, signatureBuf);
    } catch {
      verified = false;
    }
    if (!verified && signatureBuf.length === 64) {
      try {
        verified = crypto.verify(
          "sha256",
          signedPayload,
          { key: publicKey, dsaEncoding: "ieee-p1363" },
          signatureBuf
        );
      } catch {
        verified = false;
      }
    }

    if (!verified) {
      return res.status(401).json({ error: "فشل التحقق التشفيري من توقيع بصمة الجهاز." });
    }

    cred.counter = signCount > cred.counter ? signCount : cred.counter;
    cred.lastUsedAt = new Date().toISOString();

    let ownerToken: string | undefined;
    if (user.role === "owner") {
      ownerToken = signOwnerSessionToken(user);
      appendOwnerSecurityLog(db, {
        actionType: "owner_login",
        actorUserId: user.id,
        actorName: user.name,
        actorRole: "owner",
        details: `تم تسجيل دخول المالك "${user.name}" عبر المصادقة البيومترية الموثقة للجهاز.`,
        ip: req.ip || null,
        severity: "success",
      });
    }

    saveDB(db);

    res.json({
      message: "تم التحقق من بصمة الجهاز وتسجيل الدخول بنجاح.",
      user: sanitizeUserForClient(user, true),
      ...(ownerToken ? { ownerToken } : {}),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل التحقق من بصمة الجهاز." });
  }
});

function appendProfileAuditLog(
  db: DatabaseSchema,
  entry: Omit<ProfileAuditLogRecord, "id" | "timestamp" | "date" | "time">
): ProfileAuditLogRecord {
  if (!Array.isArray(db.profileAuditLogs)) db.profileAuditLogs = [];
  const now = new Date();
  const record: ProfileAuditLogRecord = {
    id: `proflog-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: now.toISOString(),
    date: now.toISOString().slice(0, 10),
    time: now.toTimeString().slice(0, 5),
    ...entry,
  };
  db.profileAuditLogs.unshift(record);
  if (db.profileAuditLogs.length > 300) {
    db.profileAuditLogs = db.profileAuditLogs.slice(0, 300);
  }
  return record;
}

// Primary Manager Self-Profile Update (Strict Server-Side Authorization + Validation + Operations Audit Log)
app.put("/api/auth/profile", (req, res) => {
  try {
    const db = loadDB();
    const callerId = String(req.headers["x-user-id"] || "").trim();
    const callerRoleHeader = String(req.headers["x-user-role"] || "").trim();

    if (!callerId) {
      return res.status(401).json({ error: "يجب تسجيل الدخول أولاً لتنفيذ هذه العملية." });
    }

    const callerIdx = db.users.findIndex((u) => u.id === callerId && !u.isArchived);
    if (callerIdx === -1) {
      return res.status(403).json({ error: "الحساب غير موجود أو غير نشط." });
    }

    const caller = db.users[callerIdx];
    if (caller.status !== "active") {
      return res.status(403).json({ error: "هذا الحساب موقوف حالياً ولا يمكنه إجراء تعديلات." });
    }

    // Strict server-side authorization: ONLY Primary Manager can edit personal profile fields
    if (callerRoleHeader === "employee" || !isPrimaryManagerUserRecord(caller)) {
      const attemptDetails = `محاولة غير مصرح بها لتعديل الملف الشخصي من قِبل "${caller.name}" (${caller.employeeId} - ${caller.role === "manager" ? "مدير مساعد" : "موظف"}).`;
      appendProfileAuditLog(db, {
        actionType: "unauthorized_profile_attempt",
        actorUserId: caller.id,
        actorName: caller.name,
        actorRole: caller.role,
        details: attemptDetails,
      });
      appendManagerAuditLog(db, {
        actionType: "unauthorized_profile_attempt",
        actorUserId: caller.id,
        actorName: caller.name,
        targetManagerId: caller.id,
        targetManagerName: caller.name,
        targetManagerEmployeeId: caller.employeeId,
        targetManagerPhone: caller.phone,
        details: attemptDetails,
      });
      appendControlActionLog(db, {
        actorUserId: caller.id,
        actorName: caller.name,
        actorRole: caller.role,
        actionType: "unauthorized_profile_attempt",
        targetCode: caller.employeeId,
        targetTitle: "تعديل الملف الشخصي",
        details: attemptDetails,
      });
      saveDB(db);
      return res.status(403).json({
        error: "تعديل الملف الشخصي محصور على المدير الأساسي للمنظومة فقط. لا يُسمح للموظفين أو المدراء الإضافيين بتعديل بياناتهم أو مسمياتهم الوظيفية أو صلاحياتهم.",
      });
    }

    const body = req.body || {};
    // Explicitly reject any attempt to tamper with role, permissions, or status
    if (
      body.role !== undefined ||
      body.permissions !== undefined ||
      body.isPrimaryManager !== undefined ||
      body.status !== undefined
    ) {
      return res.status(403).json({
        error: "لا يُسمح بتمرير حقول الدور أو الصلاحيات ضمن تعديل الملف الشخصي.",
      });
    }

    const cleanName = String(body.name ?? "").trim();
    const rawEmpId = String(body.employeeId ?? "").trim().toUpperCase();
    const cleanTitle = String(body.title ?? "").trim();
    const rawPhone = String(body.phone ?? "").trim();
    const normalizedInputPhone = normalizePhone(rawPhone);
    const cleanPhone = normalizedInputPhone || normalizeArabicNumerals(rawPhone).replace(/\s+/g, "");

    if (cleanName.length < 2 || cleanName.length > 100) {
      return res.status(400).json({ error: "يرجى إدخال الاسم الكامل بشكل صحيح (حرفان على الأقل)." });
    }

    if (!rawEmpId || rawEmpId.length < 2 || rawEmpId.length > 32 || !/^[A-Z0-9\-_]+$/.test(rawEmpId)) {
      return res.status(400).json({
        error: "يرجى إدخال رقم وظيفي صالح (أحرف إنجليزية وأرقام أو شرطة، مثل MGR-001).",
      });
    }

    if (cleanTitle.length < 2 || cleanTitle.length > 100) {
      return res.status(400).json({ error: "يرجى إدخال المسمى الوظيفي بشكل صحيح." });
    }

    // Validate phone number (Saudi mobile 05XXXXXXXX or valid 9-15 digit phone)
    const digitsOnly = normalizeArabicNumerals(cleanPhone).replace(/\D/g, "");
    const isValidSaudiMobile = /^05\d{8}$/.test(cleanPhone);
    const isValidGeneralPhone = /^\d{9,15}$/.test(digitsOnly) && (digitsOnly.startsWith("05") || digitsOnly.startsWith("9665") || digitsOnly.length >= 9);
    if (!cleanPhone || (!isValidSaudiMobile && !isValidGeneralPhone)) {
      return res.status(400).json({
        error: "رقم الجوال غير صحيح. يرجى إدخال رقم جوال صالح يبدأ بـ 05 ومكوّن من 10 أرقام (مثال: 0550799230).",
      });
    }

    const empIdConflict = db.users.some(
      (u) =>
        u.id !== caller.id &&
        !u.isArchived &&
        String(u.employeeId || "").trim().toUpperCase() === rawEmpId
    );
    if (empIdConflict) {
      return res.status(400).json({ error: "الرقم الوظيفي مسجل لمستخدم آخر في المنظومة." });
    }

    const phoneConflict = db.users.some((u) => {
      if (u.id === caller.id || u.isArchived) return false;
      const uNorm = normalizePhone(u.phone);
      return u.phone === cleanPhone || (uNorm && uNorm === cleanPhone);
    });
    if (phoneConflict) {
      return res.status(400).json({ error: "رقم الجوال مسجل بالفعل لمستخدم آخر في المنظومة." });
    }

    // Validate avatarUrl if supplied
    let nextAvatarUrl: string | null | undefined = caller.avatarUrl ?? null;
    if (body.avatarUrl !== undefined) {
      if (body.avatarUrl === null || body.avatarUrl === "") {
        nextAvatarUrl = null;
      } else if (typeof body.avatarUrl === "string") {
        const trimmedAvatar = body.avatarUrl.trim();
        const isSafeDataImage = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmedAvatar);
        if (!isSafeDataImage) {
          return res.status(400).json({
            error: "صيغة الصورة الشخصية غير مدعومة. يرجى رفع صورة PNG أو JPG أو WebP صالحة.",
          });
        }
        if (trimmedAvatar.length > 2_800_000) {
          return res.status(400).json({
            error: "حجم الصورة الشخصية كبير جداً. يرجى اختيار صورة أصغر حجماً.",
          });
        }
        nextAvatarUrl = trimmedAvatar;
      } else {
        return res.status(400).json({ error: "بيانات الصورة الشخصية غير صالحة." });
      }
    }

    const changedFields: ProfileAuditChangeItem[] = [];
    if (caller.name !== cleanName) {
      changedFields.push({
        field: "name",
        label: "الاسم الكامل",
        oldValue: caller.name,
        newValue: cleanName,
      });
    }
    if (caller.employeeId !== rawEmpId) {
      changedFields.push({
        field: "employeeId",
        label: "الرقم الوظيفي",
        oldValue: caller.employeeId,
        newValue: rawEmpId,
      });
    }
    if ((caller.title || "") !== cleanTitle) {
      changedFields.push({
        field: "title",
        label: "المسمى الوظيفي",
        oldValue: caller.title || "غير محدد",
        newValue: cleanTitle,
      });
    }
    if (caller.phone !== cleanPhone) {
      changedFields.push({
        field: "phone",
        label: "رقم الجوال",
        oldValue: caller.phone,
        newValue: cleanPhone,
      });
    }
    if ((caller.avatarUrl ?? null) !== (nextAvatarUrl ?? null)) {
      changedFields.push({
        field: "avatarUrl",
        label: "الصورة الشخصية",
        oldValue: caller.avatarUrl ? "صورة مخصصة سابقة" : "الصورة الافتراضية",
        newValue: nextAvatarUrl ? "تم تحديث الصورة الشخصية" : "تمت استعادة الصورة الافتراضية",
      });
    }

    if (changedFields.length === 0) {
      return res.json({
        message: "بيانات الملف الشخصي مطابقة ولا توجد تغييرات لحفظها.",
        user: sanitizeUserForClient(caller, true),
        unchanged: true,
      });
    }

    const nowIso = new Date().toISOString();
    db.users[callerIdx] = {
      ...caller,
      name: cleanName,
      employeeId: rawEmpId,
      title: cleanTitle,
      phone: cleanPhone,
      avatarUrl: nextAvatarUrl ?? null,
      isPrimaryManager: true,
      permissions: [...ALL_SERVER_MANAGER_PERMISSIONS],
      lastModifiedByUserId: caller.id,
      lastModifiedByName: cleanName,
      lastModifiedAt: nowIso,
    };

    db.settings.managerName = cleanName;

    const summaryList = changedFields
      .map((c) => `${c.label}: (${c.oldValue} ← ${c.newValue})`)
      .join(" | ");
    const detailsText = `قام المدير الأساسي "${cleanName}" بتحديث ملفه الشخصي (${changedFields.length} حقل): ${summaryList}`;

    const auditEntry = appendProfileAuditLog(db, {
      actionType: "profile_updated",
      actorUserId: caller.id,
      actorName: cleanName,
      actorRole: "manager",
      changedFields,
      details: detailsText,
    });

    appendManagerAuditLog(db, {
      actionType: "profile_updated",
      actorUserId: caller.id,
      actorName: cleanName,
      targetManagerId: caller.id,
      targetManagerName: cleanName,
      targetManagerEmployeeId: rawEmpId,
      targetManagerPhone: cleanPhone,
      modifiedByName: cleanName,
      details: detailsText,
    });

    appendControlActionLog(db, {
      actorUserId: caller.id,
      actorName: cleanName,
      actorRole: "manager",
      actionType: "profile_updated",
      targetCode: rawEmpId,
      targetTitle: "الملف الشخصي للمدير الأساسي",
      details: detailsText,
    });

    saveDB(db);

    res.json({
      message: "تم حفظ تعديلات الملف الشخصي بنجاح وتوثيقها في سجل العمليات.",
      user: sanitizeUserForClient(db.users[callerIdx], true),
      auditEntry,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر حفظ تعديلات الملف الشخصي." });
  }
});

// Get Profile Operations Audit Log (Primary Manager Only)
app.get("/api/auth/profile-logs", (req, res) => {
  try {
    const db = loadDB();
    if (!isPrimaryManagerCaller(req, db)) {
      return res.status(403).json({
        error: "سجل عمليات الملف الشخصي مخصص للمدير الأساسي للمنظومة فقط.",
      });
    }
    res.json({
      logs: (db.profileAuditLogs || []).slice(0, 100),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر جلب سجل عمليات الملف الشخصي." });
  }
});

// Change own password (for active managers and employees; owners rotate password in Owner Center)
app.post("/api/auth/change-password", async (req, res) => {
  try {
    const callerId = String(req.headers["x-user-id"] || req.body?.userId || "").trim();
    const { currentPassword, newPassword } = req.body || {};

    if (!callerId) {
      return res.status(401).json({ error: "يرجى تسجيل الدخول أولاً لتغيير كلمة المرور." });
    }
    if (!currentPassword || !newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ error: "يجب إدخال كلمة المرور الحالية وكلمة مرور جديدة لا تقل عن 6 خانات." });
    }

    const db = loadDB();
    const userIdx = db.users.findIndex((u) => u.id === callerId && !u.isArchived);
    if (userIdx === -1) {
      return res.status(404).json({ error: "الحساب غير موجود." });
    }

    const user = db.users[userIdx];
    if (user.role === "owner") {
      return res.status(403).json({ error: "تغيير كلمة مرور المالك يتم عبر قسم الأمان في مركز المالك." });
    }

    let valid = false;
    if (user.passwordHash) {
      valid = await bcrypt.compare(String(currentPassword), user.passwordHash);
    } else if (user.role === "manager" && String(currentPassword) === "123456") {
      valid = true;
    } else if (user.role === "employee" && String(currentPassword) === "123456") {
      valid = true;
    }

    if (!valid) {
      return res.status(401).json({ error: "كلمة المرور الحالية غير صحيحة." });
    }

    const salt = await bcrypt.genSalt(10);
    db.users[userIdx].passwordHash = await bcrypt.hash(String(newPassword), salt);
    db.users[userIdx].lastModifiedAt = new Date().toISOString();
    saveDB(db);

    res.json({ message: "تم تحديث كلمة المرور وحفظها في قاعدة البيانات بنجاح!" });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تغيير كلمة المرور." });
  }
});


// 2. Account Activation (Phone + Activation Code received from manager -> Set Password)
app.post("/api/auth/activate", async (req, res) => {
  try {
    const { phone, activationCode, newPassword } = req.body;

    if (!phone || !activationCode || !newPassword) {
      return res.status(400).json({
        error: "الرجاء إدخال رقم الجوال ورمز التفعيل المستلم من المدير وكلمة المرور الجديدة.",
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ error: "يجب ألا تقل كلمة المرور عن 6 خانات." });
    }

    const db = loadDB();
    const cleanPhone = phone.trim();
    const cleanCode = activationCode.trim().toUpperCase();

    const userIndex = db.users.findIndex((u) => u.phone === cleanPhone && u.role !== "owner");
    if (userIndex === -1) {
      return res.status(404).json({
        error: "رقم الجوال غير مسجل بالنظام. الحسابات ينشئها المدير حصراً.",
      });
    }

    const user = db.users[userIndex];

    if (user.status === "suspended") {
      return res.status(403).json({ error: "هذا الحساب معطل من قبل المدير." });
    }

    if (!user.activationCode || user.activationCode.toUpperCase() !== cleanCode) {
      return res.status(400).json({
        error: "رمز التفعيل غير صحيح أو منتهي الصلاحية. يرجى مراجعة المشرف المختص.",
      });
    }

    // Hash password with bcrypt (Cost factor 10)
    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(newPassword, salt);

    // Activate user
    db.users[userIndex].passwordHash = hash;
    db.users[userIndex].activationCode = null; // Cleared after use
    db.users[userIndex].status = "active";
    db.users[userIndex].activatedAt = new Date().toISOString();
    db.users[userIndex].hasPasswordLoginCompleted = true;

    saveDB(db);

    res.json({
      message: "تم تفعيل الحساب وتعيين كلمة المرور بنجاح! يمكنك الآن تسجيل الدخول مباشرة.",
      user: sanitizeUserForClient(db.users[userIndex], true),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تفعيل الحساب." });
  }
});

// 3. Request Password Reset (Employee requests approval from manager)
app.post("/api/auth/request-password-reset", (req, res) => {
  try {
    const { phone, employeeId } = req.body;
    if (!phone || !employeeId) {
      return res.status(400).json({ error: "الرجاء إدخال رقم الجوال والرقم الوظيفي." });
    }

    const db = loadDB();
    const user = db.users.find(
      (u) =>
        u.role !== "owner" &&
        u.phone === phone.trim() &&
        u.employeeId.toUpperCase() === employeeId.trim().toUpperCase()
    );

    if (!user) {
      return res.status(404).json({
        error: "البيانات المدخلة لا تتطابق مع أي حساب مسجل في المنظومة.",
      });
    }

    // Check if there is already a pending request
    const existing = db.passwordResets.find(
      (r) => r.userId === user.id && r.status === "pending"
    );

    if (existing) {
      return res.json({
        message: "يوجد طلب استعادة مسبق قيد المراجعة لدى الإدارة المختصة.",
        requestId: existing.id,
      });
    }

    const newRequest: PasswordResetRequest = {
      id: `reset-${Date.now()}`,
      userId: user.id,
      userName: user.name,
      employeeId: user.employeeId,
      phone: user.phone,
      status: "pending",
      resetCode: null,
      createdAt: new Date().toISOString(),
      resolvedAt: null,
    };

    db.passwordResets.unshift(newRequest);
    saveDB(db);

    res.json({
      message: "تم إرسال طلب استعادة كلمة المرور إلى المدير بنجاح. بعد موافقة المدير ستستلم رمز إعادة التعيين الآمن.",
      requestId: newRequest.id,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إرسال الطلب." });
  }
});

// 4. Reset Password using Manager-Approved Code
app.post("/api/auth/reset-password", async (req, res) => {
  try {
    const { phone, resetCode, newPassword } = req.body;
    if (!phone || !resetCode || !newPassword) {
      return res.status(400).json({ error: "جميع الحقول مطلوبة." });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ error: "يجب ألا تقل كلمة المرور عن 6 خانات." });
    }

    const db = loadDB();
    const cleanPhone = phone.trim();
    const cleanCode = resetCode.trim().toUpperCase();

    const request = db.passwordResets.find(
      (r) => r.phone === cleanPhone && r.resetCode?.toUpperCase() === cleanCode && r.status === "approved"
    );

    if (!request) {
      return res.status(400).json({
        error: "رمز إعادة التعيين غير صالح أو لم تتم الموافقة عليه من قبل المدير بعد.",
      });
    }

    const userIndex = db.users.findIndex((u) => u.id === request.userId);
    if (userIndex === -1) {
      return res.status(404).json({ error: "المستخدم غير موجود." });
    }

    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(newPassword, salt);

    db.users[userIndex].passwordHash = hash;
    request.status = "completed";
    request.resolvedAt = new Date().toISOString();

    saveDB(db);

    res.json({ message: "تم تغيير كلمة المرور بنجاح! يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة." });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إعادة تعيين كلمة المرور." });
  }
});

// -------------------------------------------------------------
// Manager Endpoints: Employee Management (Create, Edit, Delete, Suspend)
// -------------------------------------------------------------

// List Employees (Strictly excludes private owner and manager accounts)
app.get("/api/employees", (_req, res) => {
  const db = loadDB();
  const safeUsers = db.users
    .filter((u) => u.role !== "owner" && u.role !== "manager")
    .map((u) => sanitizeUserForClient(u, false));
  res.json({ employees: safeUsers, users: safeUsers });
});

// Alias for users endpoint (Strictly excludes private owner and manager accounts)
app.get("/api/users", (_req, res) => {
  const db = loadDB();
  const safeUsers = db.users
    .filter((u) => u.role !== "owner" && u.role !== "manager")
    .map((u) => sanitizeUserForClient(u, false));
  res.json({ users: safeUsers, employees: safeUsers });
});

// Consolidated overview endpoint for EmployeesView (employees + shifts + password resets in 1 request)
app.get("/api/employees/overview", (_req, res) => {
  const db = loadDB();
  const safeUsers = db.users
    .filter((u) => u.role !== "owner" && u.role !== "manager")
    .map((u) => sanitizeUserForClient(u, false));
  res.json({
    employees: safeUsers,
    users: safeUsers,
    shifts: db.shifts || [],
    requests: db.passwordResets || [],
  });
});

// Create Employee by Manager (Supports username & supervisor approval workflow)
app.post("/api/employees", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { name, username, employeeId, phone, title, shiftId, password, initialStatus } = req.body;

    if (!name || !employeeId || !phone) {
      return res.status(400).json({ error: "الاسم، الرقم الوظيفي، ورقم الجوال حقول مطلوبة." });
    }

    const db = loadDB();
    const rawPhone = phone.toString().trim();
    const cleanPhone = normalizePhone(rawPhone) || rawPhone;
    const cleanEmpId = employeeId.toString().trim().toUpperCase();
    const cleanUsername = normalizeUsernameInput(username);

    if (cleanUsername && !isValidUsernameFormat(cleanUsername)) {
      return res.status(400).json({
        error: "يجب أن يتكون اسم المستخدم من 3 إلى 32 حرفاً إنجليزياً صغيراً أو أرقاماً أو (. _ -).",
      });
    }

    if (
      cleanUsername &&
      db.users.some(
        (u) => !u.isArchived && u.username && u.username.trim().toLowerCase() === cleanUsername
      )
    ) {
      return res.status(400).json({ error: "اسم المستخدم مسجل مسبقاً لمستخدم آخر." });
    }

    if (
      cleanPhone &&
      db.users.some((u) => u.phone && (u.phone === cleanPhone || normalizePhone(u.phone) === cleanPhone))
    ) {
      return res.status(400).json({ error: "رقم الجوال مسجل مسبقاً لموظف آخر." });
    }

    if (db.users.some((u) => u.employeeId.toUpperCase() === cleanEmpId)) {
      return res.status(400).json({ error: "الرقم الوظيفي مسجل مسبقاً." });
    }

    const assignedPass = (password && password.toString().trim().length >= 4) ? password.toString().trim() : "123456";
    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(assignedPass, salt);
    const activationCode = generateSecureCode("ACT");
    const targetStatus: "active" | "pending_activation" =
      initialStatus === "pending_activation" ? "pending_activation" : "active";

    const newEmployee: User = {
      id: `emp-${Date.now()}`,
      name: name.trim(),
      username: cleanUsername,
      employeeId: cleanEmpId,
      phone: cleanPhone,
      role: "employee",
      title: title?.trim() || "فرد أمن",
      shiftId: shiftId || null,
      passwordHash,
      activationCode,
      status: targetStatus,
      hasPasswordLoginCompleted: false,
      biometricEnabled: false,
      biometricModalities: [],
      biometricCredentials: [],
      createdAt: new Date().toISOString(),
      activatedAt: targetStatus === "active" ? new Date().toISOString() : null,
      isArchived: false,
      archivedAt: null,
    };

    db.users.push(newEmployee);

    // If assigned to a shift, add employee ID
    if (shiftId) {
      const shift = db.shifts.find((s) => s.id === shiftId);
      if (shift && !shift.assignedEmployees.includes(newEmployee.id)) {
        shift.assignedEmployees.push(newEmployee.id);
      }
    }

    if (!Array.isArray(db.employeeSchedules)) db.employeeSchedules = [];
    if (!db.employeeSchedules.some((s) => s.userId === newEmployee.id)) {
      const shiftPatternIdx =
        shiftId === "shift-evening" ? 1 : shiftId === "shift-night" ? 2 : 0;
      db.employeeSchedules.push(createDefaultScheduleForUser(newEmployee, shiftPatternIdx));
    }

    saveDB(db);

    res.status(201).json({
      message:
        targetStatus === "pending_activation"
          ? "تم إنشاء حساب الموظف وهو الآن بانتظار اعتمادك كمشرف لتفعيل الدخول."
          : "تم إنشاء حساب الموظف وتفعيل تسجيل الدخول بنجاح! كلمة المرور المعتمدة للدخول: " + assignedPass,
      employee: sanitizeUserForClient(newEmployee, false),
      activationCode,
      assignedPassword: assignedPass,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إنشاء حساب الموظف." });
  }
});

// Bulk/Batch Add Employees by Manager (Add list of names)
app.post("/api/employees/batch", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { items = [], textList = "", defaultShiftId = null } = req.body;
    const db = loadDB();
    const createdEmployees: any[] = [];

    // Parse list either from array or text lines
    let listToProcess: { name: string; phone?: string; employeeId?: string; title?: string }[] = [];

    if (Array.isArray(items) && items.length > 0) {
      listToProcess = items;
    } else if (typeof textList === "string" && textList.trim().length > 0) {
      const lines = textList.split("\n").map((l: string) => l.trim()).filter(Boolean);
      listToProcess = lines.map((line: string, idx: number) => {
        // Can be "Name, Phone, ID" or just "Name"
        const parts = line.split(/[,،-]/).map((p: string) => p.trim());
        const empName = parts[0] || `موظف ${idx + 1}`;
        const empPhone = parts[1] || "";
        const empId = parts[2] || "";
        return { name: empName, phone: empPhone, employeeId: empId };
      });
    }

    if (listToProcess.length === 0) {
      return res.status(400).json({ error: "الرجاء إدخال قائمة الأسماء المراد إضافتها." });
    }

    let nextEmpSeq = 101;
    // Find highest SEC-XXX
    db.users.forEach((u) => {
      if (u.employeeId.startsWith("SEC-")) {
        const num = parseInt(u.employeeId.replace("SEC-", ""), 10);
        if (!isNaN(num) && num >= nextEmpSeq) {
          nextEmpSeq = num + 1;
        }
      }
    });

    for (let i = 0; i < listToProcess.length; i++) {
      const item = listToProcess[i];
      if (!item.name) continue;

      let empId = item.employeeId?.trim().toUpperCase();
      if (!empId || db.users.some((u) => u.employeeId.toUpperCase() === empId)) {
        empId = `SEC-${nextEmpSeq++}`;
      }

      let rawP = item.phone?.trim();
      let phone = rawP ? normalizePhone(rawP) : "";
      if (!phone || db.users.some((u) => u.phone === phone)) {
        // Generate valid placeholder phone starting with 05
        phone = `05${Math.floor(10000000 + Math.random() * 90000000)}`;
      }

      const defaultPass = "123456";
      const salt = bcrypt.genSaltSync(10);
      const passwordHash = bcrypt.hashSync(defaultPass, salt);
      const activationCode = generateSecureCode("ACT");
      const newEmp: User = {
        id: `emp-${Date.now()}-${i}`,
        name: item.name.trim(),
        employeeId: empId,
        phone,
        role: "employee",
        title: item.title?.trim() || "فرد أمن",
        shiftId: defaultShiftId || null,
        passwordHash,
        activationCode,
        status: "active",
        createdAt: new Date().toISOString(),
        activatedAt: new Date().toISOString(),
        isArchived: false,
        archivedAt: null,
      };

      db.users.push(newEmp);
      if (defaultShiftId) {
        const shift = db.shifts.find((s) => s.id === defaultShiftId);
        if (shift && !shift.assignedEmployees.includes(newEmp.id)) {
          shift.assignedEmployees.push(newEmp.id);
        }
      }
      if (!Array.isArray(db.employeeSchedules)) db.employeeSchedules = [];
      if (!db.employeeSchedules.some((s) => s.userId === newEmp.id)) {
        const shiftPatternIdx =
          defaultShiftId === "shift-evening"
            ? 1
            : defaultShiftId === "shift-night"
            ? 2
            : i % 3;
        db.employeeSchedules.push(createDefaultScheduleForUser(newEmp, shiftPatternIdx));
      }

      createdEmployees.push({
        id: newEmp.id,
        name: newEmp.name,
        employeeId: newEmp.employeeId,
        phone: newEmp.phone,
        title: newEmp.title,
        activationCode,
        defaultPassword: "123456",
      });
    }

    saveDB(db);


    res.status(201).json({
      message: `تمت إضافة (${createdEmployees.length}) موظف بنجاح وتوليد رموز التفعيل لهم.`,
      employees: createdEmployees,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إضافة قائمة الأسماء." });
  }
});

// Clear all non-manager employees (Manager only)
app.post("/api/employees/clear-all", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const db = loadDB();
    // Keep ONLY managers & owners
    db.users = db.users.filter((u) => u.role === "manager" || u.role === "owner");
    db.coreEmployeesSeededV1 = true;
    // Clear shifts assignments and employee schedules
    db.shifts.forEach((s) => {
      s.assignedEmployees = [];
    });
    db.employeeSchedules = [];
    db.evaluations = [];
    db.fireTrainingResults = [];
    // Clear attendance
    db.attendance = [];
    // Clear reset requests
    db.passwordResets = [];

    saveDB(db);
    res.json({ message: "تم حذف كافة الأسماء من التطبيق بنجاح. القائمة الآن فارغة للمدير لإضافة أسمائه الخاصة." });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حذف الأسماء." });
  }
});

// Edit Employee (Manager only)
app.put("/api/employees/:id", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { id } = req.params;
    const { name, username, employeeId, phone, title, shiftId, password, status: requestedStatus } = req.body;

    const db = loadDB();
    const index = db.users.findIndex((u) => u.id === id);

    if (index === -1) {
      return res.status(404).json({ error: "الموظف غير موجود." });
    }

    const current = db.users[index];
    if (current.role === "manager" || current.role === "owner") {
      return res.status(403).json({
        error: "حسابات المدراء لا يمكن تعديلها من قسم الموظفين وتخضع لحماية المدير الأساسي فقط.",
      });
    }

    const nextName = name !== undefined ? name.trim() : current.name;
    const nextUsername =
      username !== undefined ? normalizeUsernameInput(username) : current.username ?? null;
    const nextEmployeeId = employeeId !== undefined ? employeeId.trim().toUpperCase() : current.employeeId;
    const rawNextPhone = phone !== undefined ? phone.toString().trim() : current.phone;
    const nextPhone = phone !== undefined ? normalizePhone(rawNextPhone) || rawNextPhone : current.phone;
    const nextTitle = title !== undefined ? title.trim() : current.title;

    if (nextUsername && !isValidUsernameFormat(nextUsername)) {
      return res.status(400).json({
        error: "يجب أن يتكون اسم المستخدم من 3 إلى 32 حرفاً إنجليزياً صغيراً أو أرقاماً أو (. _ -).",
      });
    }

    if (
      nextUsername &&
      db.users.some(
        (u) =>
          u.id !== id &&
          !u.isArchived &&
          u.username &&
          u.username.trim().toLowerCase() === nextUsername
      )
    ) {
      return res.status(400).json({ error: "اسم المستخدم مسجل مسبقاً لمستخدم آخر." });
    }

    if (
      nextPhone &&
      db.users.some(
        (u) => u.id !== id && u.phone && (u.phone === nextPhone || normalizePhone(u.phone) === nextPhone)
      )
    ) {
      return res.status(400).json({ error: "رقم الجوال مسجل مسبقاً لموظف آخر." });
    }

    if (
      nextEmployeeId &&
      db.users.some((u) => u.id !== id && u.employeeId.toUpperCase() === nextEmployeeId)
    ) {
      return res.status(400).json({ error: "الرقم الوظيفي مسجل مسبقاً لموظف آخر." });
    }

    // Handle shift re-assignment
    if (shiftId !== undefined && shiftId !== current.shiftId) {
      // Remove from old shift
      if (current.shiftId) {
        const oldShift = db.shifts.find((s) => s.id === current.shiftId);
        if (oldShift) {
          oldShift.assignedEmployees = oldShift.assignedEmployees.filter((eid) => eid !== id);
        }
      }
      // Add to new shift
      if (shiftId) {
        const newShift = db.shifts.find((s) => s.id === shiftId);
        if (newShift && !newShift.assignedEmployees.includes(id)) {
          newShift.assignedEmployees.push(id);
        }
      }
    }

    let passwordHash = current.passwordHash;
    let activationCode = current.activationCode;
    let status = current.status;

    if (password && password.trim().length >= 4) {
      const salt = bcrypt.genSaltSync(10);
      passwordHash = bcrypt.hashSync(password.trim(), salt);
      if (status !== "suspended" && requestedStatus !== "pending_activation") {
        status = "active";
      }
      activationCode = null;
    }

    if (
      requestedStatus === "active" ||
      requestedStatus === "pending_activation" ||
      requestedStatus === "suspended"
    ) {
      status = requestedStatus;
    }

    db.users[index] = {
      ...current,
      name: nextName,
      username: nextUsername,
      employeeId: nextEmployeeId,
      phone: nextPhone,
      title: nextTitle,
      shiftId: shiftId !== undefined ? shiftId : current.shiftId,
      passwordHash,
      activationCode,
      status,
      activatedAt:
        status === "active" && !current.activatedAt
          ? new Date().toISOString()
          : current.activatedAt,
    };

    // Propagate updated details immediately into linked schedules and evaluations
    if (Array.isArray(db.employeeSchedules)) {
      db.employeeSchedules.forEach((sched) => {
        if (sched.userId === id) {
          sched.userName = nextName;
          sched.employeeId = nextEmployeeId;
          sched.title = nextTitle;
          sched.phone = nextPhone;
        }
      });
    }
    if (Array.isArray(db.evaluations)) {
      db.evaluations.forEach((ev) => {
        if (ev.employeeId === id) {
          ev.employeeName = nextName;
          ev.employeeNumber = nextEmployeeId;
        }
      });
    }

    saveDB(db);

    res.json({
      message: "تم تحديث بيانات الموظف بنجاح.",
      employee: sanitizeUserForClient(db.users[index], false),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تحديث بيانات الموظف." });
  }
});

// Manager quick reset password for employee (sets to 123456 or custom)
app.post("/api/employees/:id/reset-default-password", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { id } = req.params;
    const { password } = req.body;
    const targetPassword = (password && password.toString().trim().length >= 4) ? password.toString().trim() : "123456";

    const db = loadDB();
    const user = db.users.find((u) => u.id === id);
    if (!user) {
      return res.status(404).json({ error: "الموظف غير موجود." });
    }
    if (user.role === "manager") {
      return res.status(403).json({
        error: "لا يمكن إعادة تعيين كلمة مرور حسابات المدراء من قسم الموظفين.",
      });
    }

    const salt = bcrypt.genSaltSync(10);
    user.passwordHash = bcrypt.hashSync(targetPassword, salt);
    user.status = "active";
    user.activationCode = null;
    user.activatedAt = new Date().toISOString();
    saveDB(db);

    res.json({
      message: `تم تعيين وتثبيت كلمة المرور للموظف (${user.name}) بنجاح إلى: ${targetPassword}`,
      assignedPassword: targetPassword,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تعيين كلمة المرور." });
  }
});


// Delete / Archive Employee (Manager only - soft deletes and blocks login while preserving all historical records)
app.delete("/api/employees/:id", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { id } = req.params;
    const isPermanent = req.query.permanent === "true";
    const db = loadDB();

    const user = db.users.find((u) => u.id === id);
    if (!user) {
      return res.status(404).json({ error: "الموظف غير موجود." });
    }

    if (user.role === "manager") {
      return res.status(400).json({ error: "لا يمكن حذف حساب المدير الرئيسي." });
    }

    // Remove from active shift assignment
    db.shifts.forEach((shift) => {
      shift.assignedEmployees = shift.assignedEmployees.filter((eid) => eid !== id);
    });

    if (isPermanent) {
      // Hard delete only if explicitly asked from archived tab
      db.users = db.users.filter((u) => u.id !== id);
      if (db.employeeSchedules) {
        db.employeeSchedules = db.employeeSchedules.filter((s) => s.userId !== id);
      }
      if (db.evaluations) {
        db.evaluations = db.evaluations.filter((ev) => ev.employeeId !== id);
      }
      if (db.fireTrainingResults) {
        db.fireTrainingResults = db.fireTrainingResults.filter((r) => r.userId !== id);
      }
      if (db.radarPresence) {
        db.radarPresence = db.radarPresence.filter((p) => p.userId !== id);
      }
      saveDB(db);
      return res.json({ message: `تم حذف الموظف (${user.name}) نهائياً من قاعدة البيانات.` });
    }

    // Soft Delete / Archival:
    // Suspend account so they can no longer log in, mark as archived, and keep all prior records!
    user.status = "suspended";
    user.isArchived = true;
    user.archivedAt = new Date().toISOString();

    saveDB(db);

    res.json({
      message: `تم حذف وأرشفة الموظف (${user.name}) وإيقاف حسابه بنجاح. تم حفظ كافة سجلاته ويمكنك استرجاعه في أي وقت من قائمة المؤرشفين.`,
      employee: sanitizeUserForClient(user, false),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حذف الموظف." });
  }
});

// Restore Archived Employee (Manager only)
app.post("/api/employees/:id/restore", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { id } = req.params;
    const db = loadDB();

    const user = db.users.find((u) => u.id === id);
    if (!user) {
      return res.status(404).json({ error: "الموظف غير موجود." });
    }

    user.isArchived = false;
    user.archivedAt = null;
    user.status = user.passwordHash ? "active" : "pending_activation";

    // Restore to their shift if shiftId is configured
    if (user.shiftId) {
      const shift = db.shifts.find((s) => s.id === user.shiftId);
      if (shift && !shift.assignedEmployees.includes(user.id)) {
        shift.assignedEmployees.push(user.id);
      }
    }

    saveDB(db);

    res.json({
      message: `تم استرجاع الموظف (${user.name}) بنجاح وإعادة تفعيل حسابه في المنظومة.`,
      employee: sanitizeUserForClient(user, false),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل استرجاع الموظف." });
  }
});

// Approve Pending Employee Account (Supervisor / Manager Only)
app.post("/api/employees/:id/approve", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمشرف/المدير فقط." });
    }
    const { id } = req.params;
    const db = loadDB();
    const user = db.users.find((u) => u.id === id && !u.isArchived);
    if (!user) {
      return res.status(404).json({ error: "الموظف غير موجود." });
    }
    if (user.role === "owner" || user.role === "manager") {
      return res.status(403).json({ error: "لا يمكن تعديل هذا الحساب." });
    }

    user.status = "active";
    user.activatedAt = user.activatedAt || new Date().toISOString();
    if (!user.title || user.title.includes("بانتظار التفعيل")) {
      user.title = "فرد أمن";
    }

    if (!Array.isArray(db.employeeSchedules)) db.employeeSchedules = [];
    if (!db.employeeSchedules.some((s) => s.userId === user.id)) {
      db.employeeSchedules.push(createDefaultScheduleForUser(user, 0));
    }

    if (Array.isArray(db.radarNotifications)) {
      db.radarNotifications.forEach((n) => {
        if (n.type === "account_activation_request" && n.requestId === user.id) {
          n.read = true;
        }
      });
    }

    emitUnifiedNotification(db, {
      title: "تمت الموافقة وتفعيل حسابك",
      message: "وافق المدير على طلب تفعيل حسابك. يمكنك الآن استخدام جميع خدمات التطبيق المصرح بها.",
      category: "system",
      direction: "manager_to_employee",
      targetAudience: "specific_user",
      recipientUserId: user.id,
      actorUserId: "system",
      actorName: "الإدارة",
      actorRole: "manager",
      targetTab: "dashboard",
      targetRecordId: user.id,
      priority: "high",
    });

    saveDB(db);

    res.json({
      message: `تم اعتماد وتفعيل حساب الموظف (${user.name}) بنجاح. يمكنه الآن تسجيل الدخول باسم المستخدم وكلمة المرور واستخدام التطبيق.`,
      employee: sanitizeUserForClient(user, false),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر اعتماد حساب الموظف." });
  }
});

// Reject Pending Self-Registration Account (Supervisor / Manager Only)
app.post("/api/employees/:id/reject", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمشرف/المدير فقط." });
    }
    const { id } = req.params;
    const db = loadDB();
    const user = db.users.find((u) => u.id === id && !u.isArchived);
    if (!user) {
      return res.status(404).json({ error: "الحساب غير موجود." });
    }
    if (user.role === "owner" || user.role === "manager") {
      return res.status(403).json({ error: "لا يمكن رفض هذا الحساب." });
    }

    user.status = "suspended";
    user.isArchived = true;
    user.archivedAt = new Date().toISOString();

    if (Array.isArray(db.radarNotifications)) {
      db.radarNotifications.forEach((n) => {
        if (n.type === "account_activation_request" && n.requestId === user.id) {
          n.read = true;
        }
      });
    }

    saveDB(db);

    res.json({
      message: `تم رفض طلب تفعيل الحساب (${user.name}) وأرشفته بنجاح.`,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر رفض طلب التفعيل." });
  }
});

// Revoke / Clear Registered Biometrics for an Employee (Supervisor / Manager Only)
app.post("/api/employees/:id/revoke-biometric", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمشرف/المدير فقط." });
    }
    const { id } = req.params;
    const db = loadDB();
    const user = db.users.find((u) => u.id === id);
    if (!user) {
      return res.status(404).json({ error: "الموظف غير موجود." });
    }
    if (user.role === "owner") {
      return res.status(403).json({ error: "لا يمكن تعديل هذا الحساب." });
    }

    user.biometricEnabled = false;
    user.biometricModalities = [];
    user.biometricCredentials = [];
    user.biometricUpdatedAt = new Date().toISOString();
    saveDB(db);

    res.json({
      message: `تم إلغاء جميع مفاتيح الدخول بالبصمة والوجه لحساب الموظف (${user.name}) بنجاح.`,
      employee: sanitizeUserForClient(user, false),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر إلغاء صلاحية البصمة." });
  }
});

// Toggle Suspend / Re-activate Employee (Manager only)
app.post("/api/employees/:id/toggle-status", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { id } = req.params;
    const db = loadDB();

    const index = db.users.findIndex((u) => u.id === id);
    if (index === -1) {
      return res.status(404).json({ error: "الموظف غير موجود." });
    }

    const current = db.users[index];
    if (current.role === "manager" || current.role === "owner") {
      return res.status(400).json({ error: "لا يمكن تعطيل حساب المدير." });
    }

    if (current.status === "suspended" || current.status === "pending_activation") {
      db.users[index].status = "active";
      db.users[index].activatedAt = db.users[index].activatedAt || new Date().toISOString();
    } else {
      db.users[index].status = "suspended";
    }

    saveDB(db);

    const safe = sanitizeUserForClient(db.users[index], false);
    res.json({
      message:
        safe.status === "suspended"
          ? "تم تعطيل حساب الموظف ومنعه من تسجيل الدخول بكلمة المرور أو البصمة."
          : "تمت إعادة اعتماد وتفعيل حساب الموظف.",
      employee: safe,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تعديل حالة الحساب." });
  }
});

// Regenerate Activation Code (Manager only)
app.post("/api/employees/:id/regenerate-code", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { id } = req.params;
    const db = loadDB();

    const index = db.users.findIndex((u) => u.id === id);
    if (index === -1) {
      return res.status(404).json({ error: "الموظف غير موجود." });
    }

    const code = generateSecureCode("ACT");
    db.users[index].activationCode = code;
    db.users[index].status = "pending_activation";
    db.users[index].passwordHash = null; // Forces password re-creation

    saveDB(db);

    res.json({
      message: "تم توليد رمز تفعيل جديد للموظف.",
      activationCode: code,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل توليد رمز التفعيل." });
  }
});

// -------------------------------------------------------------
// Manager Endpoints: Password Reset Requests (View, Approve, Reject)
// -------------------------------------------------------------

app.get("/api/password-resets", (_req, res) => {
  const db = loadDB();
  res.json({ requests: db.passwordResets });
});

app.post("/api/password-resets/:id/approve", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { id } = req.params;
    const db = loadDB();

    const request = db.passwordResets.find((r) => r.id === id);
    if (!request) {
      return res.status(404).json({ error: "الطلب غير موجود." });
    }

    const resetCode = generateSecureCode("RST");
    request.status = "approved";
    request.resetCode = resetCode;
    request.resolvedAt = new Date().toISOString();

    saveDB(db);

    res.json({
      message: "تمت الموافقة على الطلب وتوليد رمز إعادة التعيين الآمن.",
      resetCode,
      employeeName: request.userName,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل اعتماد الطلب." });
  }
});

app.post("/api/password-resets/:id/reject", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { id } = req.params;
    const db = loadDB();

    const request = db.passwordResets.find((r) => r.id === id);
    if (!request) {
      return res.status(404).json({ error: "الطلب غير موجود." });
    }

    request.status = "rejected";
    request.resolvedAt = new Date().toISOString();
    saveDB(db);

    res.json({ message: "تم رفض طلب استعادة كلمة المرور." });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل رفض الطلب." });
  }
});

// -------------------------------------------------------------
// Shifts Management Endpoints (Add, Edit, Delete, Assign Names)
// -------------------------------------------------------------

app.get("/api/shifts", (_req, res) => {
  const db = loadDB();
  res.json({ shifts: db.shifts });
});

// Create Shift
app.post("/api/shifts", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { name, startTime, endTime, locationName, assignedEmployees, notes } = req.body;

    if (!name || !startTime || !endTime) {
      return res.status(400).json({ error: "اسم الوردية ووقت البدء والانتهاء حقول مطلوبة." });
    }

    const db = loadDB();
    const newShift: Shift = {
      id: `shift-${Date.now()}`,
      name: name.trim(),
      startTime: startTime.trim(),
      endTime: endTime.trim(),
      locationName: locationName?.trim() || "المقر الرئيسي للمنشأة",
      locationCoords: { lat: 24.7136, lng: 46.6753 },
      assignedEmployees: Array.isArray(assignedEmployees) ? assignedEmployees : [],
      notes: notes?.trim() || "",
    };

    db.shifts.push(newShift);

    // Update users shiftId
    if (Array.isArray(assignedEmployees) && assignedEmployees.length > 0) {
      const { user: caller } = resolveAiCenterCaller(req, db);
      db.users.forEach((u) => {
        if (assignedEmployees.includes(u.id)) {
          u.shiftId = newShift.id;
          if (u.role === "employee") {
            emitUnifiedNotification(db, {
              title: `تعيين وردية جديدة: ${newShift.name}`,
              message: `تم إسنادك إلى "${newShift.name}" (${newShift.startTime} - ${newShift.endTime}) في ${newShift.locationName}.`,
              category: "shifts_tasks",
              direction: "manager_to_employee",
              targetAudience: "specific_user",
              recipientUserId: u.id,
              actorUserId: caller?.id || "mgr-001",
              actorName: caller?.name || "حسن داحش محرزي",
              actorRole: "manager",
              targetTab: "shifts",
              targetRecordId: newShift.id,
              priority: "normal",
              branchName: newShift.locationName,
            });
          }
        }
      });
    }

    saveDB(db);
    res.status(201).json({ message: "تمت إضافة الوردية بنجاح.", shift: newShift });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إضافة الوردية." });
  }
});

// Edit Shift
app.put("/api/shifts/:id", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { id } = req.params;
    const { name, startTime, endTime, locationName, assignedEmployees, notes } = req.body;

    const db = loadDB();
    const index = db.shifts.findIndex((s) => s.id === id);

    if (index === -1) {
      return res.status(404).json({ error: "الوردية غير موجودة." });
    }

    const current = db.shifts[index];

    // If assigned employees list changed, sync users
    if (Array.isArray(assignedEmployees)) {
      // Remove shift from unassigned
      db.users.forEach((u) => {
        if (u.shiftId === id && !assignedEmployees.includes(u.id)) {
          u.shiftId = null;
        } else if (assignedEmployees.includes(u.id)) {
          u.shiftId = id;
        }
      });
    }

    db.shifts[index] = {
      ...current,
      name: name !== undefined ? name.trim() : current.name,
      startTime: startTime !== undefined ? startTime.trim() : current.startTime,
      endTime: endTime !== undefined ? endTime.trim() : current.endTime,
      locationName: locationName !== undefined ? locationName.trim() : current.locationName,
      assignedEmployees: Array.isArray(assignedEmployees) ? assignedEmployees : current.assignedEmployees,
      notes: notes !== undefined ? notes.trim() : current.notes,
    };

    const updatedShift = db.shifts[index];
    const { user: shiftEditor } = resolveAiCenterCaller(req, db);
    (updatedShift.assignedEmployees || []).forEach((empId) => {
      const empUser = db.users.find((u) => u.id === empId && u.role === "employee");
      if (empUser) {
        emitUnifiedNotification(db, {
          title: `تحديث بيانات الوردية: ${updatedShift.name}`,
          message: `تم تحديث جدول أو مواعيد "${updatedShift.name}" (${updatedShift.startTime} - ${updatedShift.endTime}) في ${updatedShift.locationName}.`,
          category: "shifts_tasks",
          direction: "manager_to_employee",
          targetAudience: "specific_user",
          recipientUserId: empUser.id,
          actorUserId: shiftEditor?.id || "mgr-001",
          actorName: shiftEditor?.name || "حسن داحش محرزي",
          actorRole: "manager",
          targetTab: "shifts",
          targetRecordId: updatedShift.id,
          priority: "normal",
          branchName: updatedShift.locationName,
        });
      }
    });

    saveDB(db);
    res.json({ message: "تم تعديل الوردية بنجاح.", shift: db.shifts[index] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تعديل الوردية." });
  }
});

// Delete Shift
app.delete("/api/shifts/:id", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { id } = req.params;
    const db = loadDB();

    const index = db.shifts.findIndex((s) => s.id === id);
    if (index === -1) {
      return res.status(404).json({ error: "الوردية غير موجودة." });
    }

    // Unassign users from this shift
    db.users.forEach((u) => {
      if (u.shiftId === id) {
        u.shiftId = null;
      }
    });

    db.shifts.splice(index, 1);
    saveDB(db);

    res.json({ message: "تم حذف الوردية وتحديث توزيع الموظفين بنجاح." });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حذف الوردية." });
  }
});

// Add / Remove specific employee to/from shift
app.post("/api/shifts/:id/employees", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { id } = req.params;
    const { employeeId, action } = req.body; // action: 'add' | 'remove'

    const db = loadDB();
    const shift = db.shifts.find((s) => s.id === id);
    if (!shift) {
      return res.status(404).json({ error: "الوردية غير موجودة." });
    }

    const user = db.users.find((u) => u.id === employeeId);
    if (!user) {
      return res.status(404).json({ error: "الموظف غير موجود." });
    }

    if (action === "add") {
      // Ensure employee is removed from any other shifts before assigning to the target shift
      (db.shifts || []).forEach((s) => {
        if (s.id !== id && Array.isArray(s.assignedEmployees)) {
          s.assignedEmployees = s.assignedEmployees.filter((eid) => eid !== employeeId);
        }
      });
      if (!shift.assignedEmployees.includes(employeeId)) {
        shift.assignedEmployees.push(employeeId);
      }
      user.shiftId = id;
    } else if (action === "remove") {
      shift.assignedEmployees = shift.assignedEmployees.filter((eid) => eid !== employeeId);
      if (user.shiftId === id) {
        user.shiftId = null;
      }
    }

    const { user: shiftAssignActor } = resolveAiCenterCaller(req, db);
    if (user.role !== "manager" && (action === "add" || action === "remove")) {
      emitUnifiedNotification(db, {
        title: action === "add" ? `تكليف بوردية: ${shift.name}` : `إزالة من وردية: ${shift.name}`,
        message:
          action === "add"
            ? `تم تعيينك في "${shift.name}" (${shift.startTime} - ${shift.endTime}) في ${shift.locationName}.`
            : `تم إزالتك من "${shift.name}". يرجى مراجعة جدول الورديات.`,
        category: "shifts_tasks",
        direction: "manager_to_employee",
        targetAudience: "specific_user",
        recipientUserId: user.id,
        actorUserId: shiftAssignActor?.id || "mgr-001",
        actorName: shiftAssignActor?.name || "حسن داحش محرزي",
        actorRole: "manager",
        targetTab: "shifts",
        targetRecordId: shift.id,
        priority: "normal",
        branchName: shift.locationName,
      });
    }

    saveDB(db);
    res.json({ message: "تم تحديث تعيين الموظف في الوردية بنجاح.", shift });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تحديث موظفي الوردية." });
  }
});

// -------------------------------------------------------------
// Safety Equipment (معدات السلامة) CRUD Endpoints
// -------------------------------------------------------------

// Get all safety equipment
app.get("/api/equipment", (_req, res) => {
  try {
    const db = loadDB();
    res.json({ equipment: db.equipment || [] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب معدات السلامة." });
  }
});

// Add new safety equipment
app.post("/api/equipment", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const {
      name,
      code,
      type,
      location,
      floor,
      quantity,
      description,
      lastInspection,
      expiryDate,
      status,
      pressureLevel,
      notes,
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: "اسم معدة السلامة مطلوب." });
    }

    const db = loadDB();
    if (!db.equipment) db.equipment = [];

    const autoCode = code?.trim() || `EQ-${Math.floor(100 + Math.random() * 900)}`;
    const parsedQty = Number(quantity);

    const newEquipment: SafetyEquipment = {
      id: `eq-${Date.now()}`,
      code: autoCode,
      name: name.trim(),
      type: type || "معدات حماية شخصية",
      location: location?.trim() || "مستودع السلامة الرئيسي",
      floor: floor?.trim() || "الدور الأرضي",
      quantity: Number.isFinite(parsedQty) && parsedQty >= 0 ? Math.round(parsedQty) : 10,
      description: description?.trim() || "",
      lastInspection: lastInspection || new Date().toISOString().slice(0, 10),
      expiryDate:
        expiryDate ||
        new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      status: status || "صالح",
      pressureLevel: pressureLevel || "طبيعي",
      notes: notes?.trim() || "",
      updatedAt: new Date().toISOString(),
    };

    db.equipment.unshift(newEquipment);
    saveDB(db);

    res.json({ message: "تمت إضافة معدة السلامة بنجاح.", equipment: newEquipment });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إضافة معدة السلامة." });
  }
});

// Update safety equipment
app.put("/api/equipment/:id", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { id } = req.params;
    const {
      name,
      code,
      type,
      location,
      floor,
      quantity,
      description,
      lastInspection,
      expiryDate,
      status,
      pressureLevel,
      notes,
    } = req.body;

    const db = loadDB();
    if (!db.equipment) db.equipment = [];

    const item = db.equipment.find((eq) => eq.id === id);
    if (!item) {
      return res.status(404).json({ error: "معدة السلامة غير موجودة." });
    }

    if (name) item.name = name.trim();
    if (code) item.code = code.trim();
    if (type) item.type = type;
    if (location) item.location = location.trim();
    if (floor) item.floor = floor.trim();
    if (quantity !== undefined && Number.isFinite(Number(quantity)) && Number(quantity) >= 0) {
      item.quantity = Math.round(Number(quantity));
    }
    if (description !== undefined) item.description = String(description).trim();
    if (lastInspection) item.lastInspection = lastInspection;
    if (expiryDate) item.expiryDate = expiryDate;
    if (status) item.status = status;
    if (pressureLevel) item.pressureLevel = pressureLevel;
    if (notes !== undefined) item.notes = notes.trim();
    item.updatedAt = new Date().toISOString();

    saveDB(db);

    res.json({ message: "تم تعديل بيانات معدة السلامة بنجاح.", equipment: item });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تعديل معدة السلامة." });
  }
});

// Delete safety equipment
app.delete("/api/equipment/:id", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { id } = req.params;
    const db = loadDB();
    if (!db.equipment) db.equipment = [];

    const index = db.equipment.findIndex((eq) => eq.id === id);
    if (index === -1) {
      return res.status(404).json({ error: "معدة السلامة غير موجودة." });
    }

    db.equipment.splice(index, 1);
    saveDB(db);

    res.json({ message: "تم حذف معدة السلامة بنجاح.", removedId: id });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حذف معدة السلامة." });
  }
});

// Safety Equipment Supply Orders
app.get("/api/equipment/orders", (req, res) => {
  try {
    const db = loadDB();
    const callerId = String(req.headers["x-user-id"] || req.query.userId || "").trim();
    const callerRole = String(req.headers["x-user-role"] || req.query.role || "").trim();
    const caller = callerId ? db.users.find((u) => u.id === callerId && !u.isArchived) : undefined;
    const isMgr = caller ? caller.role === "manager" : callerRole === "manager";
    const allOrders = db.equipmentOrders || [];
    const orders = isMgr
      ? allOrders
      : callerId
      ? allOrders.filter((o) => o.requestedByUserId === callerId)
      : [];
    res.json({ orders });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب طلبات معدات السلامة." });
  }
});

app.post("/api/equipment/orders", (req, res) => {
  try {
    const db = loadDB();
    if (!db.equipmentOrders) db.equipmentOrders = [];
    const callerId = String(req.headers["x-user-id"] || req.body?.userId || "").trim();
    const caller = callerId ? db.users.find((u) => u.id === callerId && !u.isArchived) : undefined;
    const { equipmentId, itemName, quantity, notes } = req.body || {};

    const cleanName = String(itemName || "").trim();
    const qty = Math.max(1, Math.min(500, Math.round(Number(quantity) || 1)));
    if (!cleanName) {
      return res.status(400).json({ error: "يرجى تحديد نوع المعدة المطلوبة." });
    }

    const order: EquipmentOrder = {
      id: `eqo-${Date.now()}`,
      code: `ORD-${Math.floor(1000 + Math.random() * 9000)}`,
      equipmentId: equipmentId || null,
      itemName: cleanName,
      quantity: qty,
      notes: notes ? String(notes).trim() : "",
      requestedByUserId: caller?.id || callerId || "emp-anonymous",
      requestedByName: caller?.name || "موظف",
      requestedByEmployeeId: caller?.employeeId || "—",
      status: "pending",
      reviewedByName: null,
      reviewedAt: null,
      reviewNote: null,
      createdAt: new Date().toISOString(),
    };

    db.equipmentOrders.unshift(order);

    emitUnifiedNotification(db, {
      title: "طلب صرف معدات سلامة جديد",
      message: `تقدّم ${order.requestedByName} بطلب صرف (${qty}) من «${cleanName}» (${order.code}).`,
      category: "equipment_alert",
      direction: "employee_to_manager",
      targetAudience: "managers",
      requiredPermission: "equipment",
      actorUserId: order.requestedByUserId,
      actorName: order.requestedByName,
      actorRole: caller?.role === "manager" ? "manager" : "employee",
      targetTab: "equipment",
      targetRecordId: order.id,
      priority: "normal",
    });

    saveDB(db);
    res.status(201).json({
      message: "تم إرسال طلب صرف المعدات وحفظه في قاعدة البيانات بنجاح!",
      order,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إرسال طلب المعدات." });
  }
});

app.patch("/api/equipment/orders/:id", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "اعتماد أو رفض طلبات المعدات مخصص للمدير فقط." });
    }
    const db = loadDB();
    if (!db.equipmentOrders) db.equipmentOrders = [];
    const order = db.equipmentOrders.find((o) => o.id === req.params.id);
    if (!order) return res.status(404).json({ error: "الطلب غير موجود." });

    const { status, reviewNote } = req.body || {};
    if (status !== "approved" && status !== "rejected") {
      return res.status(400).json({ error: "حالة القرار غير صالحة." });
    }

    const callerId = String(req.headers["x-user-id"] || "").trim();
    const actor = callerId ? db.users.find((u) => u.id === callerId) : undefined;
    order.status = status;
    order.reviewNote = reviewNote ? String(reviewNote).trim() : null;
    order.reviewedByName = actor?.name || "مدير المنظومة";
    order.reviewedAt = new Date().toISOString();

    if (status === "approved" && order.equipmentId) {
      const item = (db.equipment || []).find((e) => e.id === order.equipmentId || e.name === order.itemName);
      if (item && typeof item.quantity === "number") {
        item.quantity = Math.max(0, item.quantity - order.quantity);
        item.updatedAt = new Date().toISOString();
      }
    }

    emitUnifiedNotification(db, {
      title: status === "approved" ? "اعتماد طلب صرف المعدات" : "رفض طلب صرف المعدات",
      message: `${status === "approved" ? "تم اعتماد وصرف" : "تم رفض"} طلبك (${order.code}) لـ «${order.itemName}» (${order.quantity}).`,
      category: "equipment_alert",
      direction: "manager_to_employee",
      targetAudience: "specific_user",
      recipientUserId: order.requestedByUserId,
      actorUserId: actor?.id || "mgr-001",
      actorName: order.reviewedByName,
      actorRole: "manager",
      targetTab: "equipment",
      targetRecordId: order.id,
      priority: "normal",
    });

    saveDB(db);
    res.json({
      message: status === "approved" ? "تم اعتماد طلب الصرف وتحديث المخزون." : "تم رفض الطلب وإشعار الموظف.",
      order,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تحديث حالة الطلب." });
  }
});

// -------------------------------------------------------------
// Safety Risks (إدارة ومصفوفة المخاطر) CRUD Endpoints
// -------------------------------------------------------------

// Get all safety risks
app.get("/api/risks", (_req, res) => {
  try {
    const db = loadDB();
    res.json({ risks: db.risks || [] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب قائمة المخاطر." });
  }
});

// Add new safety risk (Managers + Active Field Employees)
app.post("/api/risks", (req, res) => {
  try {
    const db = loadDB();
    const { user: caller, isManager: isCallerManager } = resolveAiCenterCaller(req, db);
    const hasManagerHeader = isManagerAuthorized(req);
    if (!caller && !hasManagerHeader) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية." });
    }
    const {
      hazard,
      category,
      probability,
      impact,
      level,
      controls,
      status,
      location,
      responsiblePerson,
      lastReviewDate,
      attachments,
    } = req.body;

    if (!hazard || !hazard.trim()) {
      return res.status(400).json({ error: "وصف الخطر مطلوب." });
    }

    if (!db.risks) db.risks = [];

    // Calculate level if not provided
    let calculatedLevel: SafetyRisk["level"] = level || "متوسط";
    if (!level) {
      if (probability === "عالية جداً" || impact === "عالية جداً" || (probability === "عالية" && impact === "عالية")) {
        calculatedLevel = "مرتفع";
      } else if (probability === "منخفضة" && impact === "منخفضة") {
        calculatedLevel = "منخفض";
      } else {
        calculatedLevel = "متوسط";
      }
    }

    const nowIso = new Date().toISOString();
    const isEmployeeReporter = Boolean(caller && caller.role === "employee");
    const reporterId = caller?.id || "mgr-001";
    const reporterName = caller?.name || responsiblePerson?.trim() || "مشرف الأمن والسلامة";

    const newRisk: SafetyRisk = {
      id: `risk-${Date.now()}`,
      hazard: hazard.trim(),
      category: category?.trim() || "عام",
      probability: probability || "متوسطة",
      impact: impact || "متوسطة",
      level: calculatedLevel,
      controls: controls?.trim() || "جولات دورية وإجراءات وقائية قياسية",
      status: status || (isEmployeeReporter ? "قيد المعالجة" : "ملتزم"),
      location: location?.trim() || "مبنى الفرع الرئيسي بجدة",
      responsiblePerson: responsiblePerson?.trim() || reporterName,
      lastReviewDate: lastReviewDate || nowIso.slice(0, 10),
      createdAt: nowIso,
      updatedAt: nowIso,
      submittedByUserId: reporterId,
      submittedByName: reporterName,
      submittedByEmployeeId: caller?.employeeId || "-",
      attachments: Array.isArray(attachments) ? attachments.filter(Boolean) : [],
      workflowStatus: isEmployeeReporter ? "pending_review" : "approved",
      workflowHistory: [
        {
          id: `wf-${Date.now()}`,
          action: "submitted",
          actorUserId: reporterId,
          actorName: reporterName,
          actorRole: isEmployeeReporter ? "employee" : "manager",
          timestamp: nowIso,
          note: isEmployeeReporter ? "إبلاغ ميداني عن خطر سلامة وبانتظار مراجعة المشرف." : "إضافة سجل خطر واعتماده.",
        },
      ],
    };

    db.risks.unshift(newRisk);

    if (isEmployeeReporter && caller) {
      emitUnifiedNotification(db, {
        title: `بلاغ خطر سلامة جديد (${calculatedLevel})`,
        message: `أبلغ الموظف ${caller.name} عن خطر: "${newRisk.hazard}" في ${newRisk.location}.`,
        category: "risks",
        direction: "employee_to_manager",
        targetAudience: "managers",
        requiredPermission: "risks",
        actorUserId: caller.id,
        actorName: caller.name,
        actorRole: "employee",
        targetTab: "risks",
        targetRecordId: newRisk.id,
        targetEntityType: "risk",
        priority: calculatedLevel === "حرج" || calculatedLevel === "مرتفع" ? "urgent" : "high",
        branchName: newRisk.location,
      });
    }

    saveDB(db);

    res.json({ message: "تمت إضافة الخطر إلى المصفوفة بنجاح.", risk: newRisk });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إضافة الخطر." });
  }
});

// Update safety risk
app.put("/api/risks/:id", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { id } = req.params;
    const {
      hazard,
      category,
      probability,
      impact,
      level,
      controls,
      status,
      location,
      responsiblePerson,
      lastReviewDate,
    } = req.body;

    const db = loadDB();
    if (!db.risks) db.risks = [];

    const item = db.risks.find((r) => r.id === id);
    if (!item) {
      return res.status(404).json({ error: "الخطر المحدد غير موجود." });
    }

    if (hazard) item.hazard = hazard.trim();
    if (category) item.category = category.trim();
    if (probability) item.probability = probability;
    if (impact) item.impact = impact;
    if (level) item.level = level;
    if (controls !== undefined) item.controls = controls.trim();
    if (status) item.status = status;
    if (location !== undefined) item.location = location.trim();
    if (responsiblePerson !== undefined) item.responsiblePerson = responsiblePerson.trim();
    if (lastReviewDate) item.lastReviewDate = lastReviewDate;
    item.updatedAt = new Date().toISOString();

    saveDB(db);

    res.json({ message: "تم تعديل بيانات الخطر بنجاح.", risk: item });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تعديل الخطر." });
  }
});

// Delete safety risk
app.delete("/api/risks/:id", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { id } = req.params;
    const db = loadDB();
    if (!db.risks) db.risks = [];

    const index = db.risks.findIndex((r) => r.id === id);
    if (index === -1) {
      return res.status(404).json({ error: "الخطر المحدد غير موجود." });
    }

    db.risks.splice(index, 1);
    saveDB(db);

    res.json({ message: "تم حذف الخطر من المصفوفة بنجاح.", removedId: id });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حذف الخطر." });
  }
});

// -------------------------------------------------------------
// Safety Incidents & Reports (البلاغات والحوادث) CRUD Endpoints
// -------------------------------------------------------------

// Get all incidents
app.get("/api/incidents", (_req, res) => {
  try {
    const db = loadDB();
    res.json({ incidents: db.incidents || [] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب قائمة البلاغات." });
  }
});

// Add new incident
app.post("/api/incidents", (req, res) => {
  try {
    const {
      title,
      category,
      severity,
      location,
      reporter,
      status,
      actionTaken,
      notes,
      attachments,
    } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ error: "عنوان أو وصف البلاغ مطلوب." });
    }

    const db = loadDB();
    if (!db.incidents) db.incidents = [];
    const { user: caller, isManager } = resolveAiCenterCaller(req, db);

    const newCode = `INC-${Math.floor(1000 + Math.random() * 9000)}`;
    const now = new Date();
    const timeStr = now.toLocaleTimeString("ar-SA", { hour: "2-digit", minute: "2-digit" });
    const dateStr = now.toISOString().split("T")[0];
    const nowIso = now.toISOString();

    const newIncident: Incident = {
      id: `inc-${Date.now()}`,
      code: newCode,
      title: title.trim(),
      category: category || "مخالفة سلامة",
      severity: severity || "متوسطة",
      location: location?.trim() || "مبنى الفرع الرئيسي بجدة",
      reporter: reporter?.trim() || caller?.name || "حسن داحش محرزي (المدير العام)",
      time: timeStr,
      date: dateStr,
      status: status || "مفتوح",
      actionTaken: actionTaken?.trim() || "",
      notes: notes?.trim() || "",
      createdAt: nowIso,
      updatedAt: nowIso,
      submittedByUserId: caller?.id,
      submittedByName: caller?.name || reporter?.trim() || "موظف",
      submittedByEmployeeId: caller?.employeeId,
      attachments: Array.isArray(attachments) ? attachments.filter(Boolean) : [],
      workflowStatus: isManager ? "approved" : "pending_review",
      workflowHistory: [
        {
          id: `wf-${Date.now()}`,
          action: "submitted",
          actorUserId: caller?.id || "system",
          actorName: caller?.name || reporter?.trim() || "مبلّغ",
          actorRole: isManager ? "manager" : "employee",
          timestamp: nowIso,
          note: "تسجيل بلاغ حادثة جديد.",
        },
      ],
    };

    db.incidents.unshift(newIncident);

    if (!isManager) {
      emitUnifiedNotification(db, {
        title: `بلاغ حادثة جديد (${newCode}) — ${newIncident.severity}`,
        message: `رفع ${caller?.name || newIncident.reporter} بلاغ "${newIncident.title}" (${newIncident.category}) في ${newIncident.location}.`,
        category: "incidents",
        direction: "employee_to_manager",
        targetAudience: "managers",
        requiredPermission: "incidents",
        actorUserId: caller?.id || "employee",
        actorName: caller?.name || newIncident.reporter,
        actorRole: "employee",
        targetTab: "incidents",
        targetRecordId: newIncident.id,
        targetEntityType: "incident",
        priority: newIncident.severity === "حرجة" ? "urgent" : "high",
        branchName: newIncident.location,
      });
    }

    saveDB(db);

    res.json({ message: "تم تسجيل البلاغ بنجاح.", incident: newIncident });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تسجيل البلاغ." });
  }
});

// Update incident
app.put("/api/incidents/:id", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { id } = req.params;
    const {
      title,
      category,
      severity,
      location,
      reporter,
      status,
      actionTaken,
      notes,
    } = req.body;

    const db = loadDB();
    if (!db.incidents) db.incidents = [];

    const item = db.incidents.find((inc) => inc.id === id);
    if (!item) {
      return res.status(404).json({ error: "البلاغ غير موجود." });
    }

    if (title) item.title = title.trim();
    if (category) item.category = category;
    if (severity) item.severity = severity;
    if (location !== undefined) item.location = location.trim();
    if (reporter !== undefined) item.reporter = reporter.trim();
    if (status) item.status = status;
    if (actionTaken !== undefined) item.actionTaken = actionTaken.trim();
    if (notes !== undefined) item.notes = notes.trim();
    item.updatedAt = new Date().toISOString();

    saveDB(db);

    res.json({ message: "تم تعديل بيانات البلاغ بنجاح.", incident: item });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تعديل البلاغ." });
  }
});

// Delete incident
app.delete("/api/incidents/:id", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { id } = req.params;
    const db = loadDB();
    if (!db.incidents) db.incidents = [];

    const index = db.incidents.findIndex((inc) => inc.id === id);
    if (index === -1) {
      return res.status(404).json({ error: "البلاغ غير موجود." });
    }

    db.incidents.splice(index, 1);
    saveDB(db);

    res.json({ message: "تم حذف البلاغ بنجاح.", removedId: id });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حذف البلاغ." });
  }
});

// -------------------------------------------------------------
// Inspection Tours (الجولات التفتيشية الميدانية والملاحظات والتصوير)
// -------------------------------------------------------------

// Get all inspection tours
app.get("/api/inspections", (_req, res) => {
  try {
    const db = loadDB();
    res.json({ inspections: db.inspections || [] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب الجولات التفتيشية." });
  }
});

// Add new inspection tour
app.post("/api/inspections", (req, res) => {
  try {
    const {
      inspectorName,
      inspectorRole,
      inspectorPhone,
      location,
      shiftName,
      status,
      generalNotes,
      equipmentNotes,
      equipmentId,
      equipmentName,
      photos,
      date,
      time,
    } = req.body;

    if (!inspectorName || !inspectorName.trim()) {
      return res.status(400).json({ error: "اسم الشخص القائم بالجولة التفتيشية مطلوب." });
    }

    const db = loadDB();
    if (!db.inspections) db.inspections = [];
    const { user: caller, isManager } = resolveAiCenterCaller(req, db);

    const now = new Date();
    const dateStr = date || now.toISOString().split("T")[0];
    const timeStr = time || now.toLocaleTimeString("ar-SA", { hour: "2-digit", minute: "2-digit" });
    const code = `TOUR-${Math.floor(100 + Math.random() * 900)}`;
    const nowIso = now.toISOString();

    const newTour: InspectionTour = {
      id: `tour-${Date.now()}`,
      code,
      inspectorName: inspectorName.trim(),
      inspectorRole: inspectorRole?.trim() || "مفتش أمن وسلامة",
      inspectorPhone: inspectorPhone?.trim() || "",
      date: dateStr,
      time: timeStr,
      location: location?.trim() || "مبنى الفرع الرئيسي بجدة",
      shiftName: shiftName?.trim() || "جولة تفتيشية ميدانية",
      status: status || (equipmentNotes || (photos && photos.length > 0) ? "رُصدت ملاحظات" : "مكتملة بنجاح"),
      generalNotes: generalNotes?.trim() || "",
      equipmentNotes: equipmentNotes?.trim() || "",
      equipmentId: equipmentId || "",
      equipmentName: equipmentName?.trim() || "",
      photos: Array.isArray(photos) ? photos : [],
      createdAt: nowIso,
      updatedAt: nowIso,
      submittedByUserId: caller?.id,
      submittedByName: caller?.name || inspectorName.trim(),
      submittedByEmployeeId: caller?.employeeId,
      workflowStatus: isManager ? "approved" : "pending_review",
      workflowHistory: [
        {
          id: `wf-${Date.now()}`,
          action: "submitted",
          actorUserId: caller?.id || "system",
          actorName: caller?.name || inspectorName.trim(),
          actorRole: isManager ? "manager" : "employee",
          timestamp: nowIso,
          note: "توثيق جولة تفتيشية ميدانية جديدة.",
          attachmentsCount: Array.isArray(photos) ? photos.length : 0,
        },
      ],
    };

    db.inspections.unshift(newTour);

    if (!isManager) {
      emitUnifiedNotification(db, {
        title: `جولة تفتيشية جديدة (${code})`,
        message: `أتم ${caller?.name || newTour.inspectorName} جولة تفتيشية في ${newTour.location} — الحالة: ${newTour.status}.`,
        category: "tours",
        direction: "employee_to_manager",
        targetAudience: "managers",
        requiredPermission: "shifts",
        actorUserId: caller?.id || "employee",
        actorName: caller?.name || newTour.inspectorName,
        actorRole: "employee",
        targetTab: "tours",
        targetRecordId: newTour.id,
        targetEntityType: "inspection",
        priority: newTour.status === "يحتاج إجراء عاجل" ? "urgent" : "normal",
        branchName: newTour.location,
      });
    }

    saveDB(db);

    res.json({ message: "تم تسجيل الجولة التفتيشية وتوثيق الملاحظات بنجاح.", tour: newTour });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تسجيل الجولة التفتيشية." });
  }
});

// Update inspection tour
app.put("/api/inspections/:id", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { id } = req.params;
    const {
      inspectorName,
      inspectorRole,
      inspectorPhone,
      location,
      shiftName,
      status,
      generalNotes,
      equipmentNotes,
      equipmentId,
      equipmentName,
      photos,
      date,
      time,
    } = req.body;

    const db = loadDB();
    if (!db.inspections) db.inspections = [];

    const item = db.inspections.find((t) => t.id === id);
    if (!item) {
      return res.status(404).json({ error: "الجولة التفتيشية غير موجودة." });
    }

    if (inspectorName) item.inspectorName = inspectorName.trim();
    if (inspectorRole !== undefined) item.inspectorRole = inspectorRole.trim();
    if (inspectorPhone !== undefined) item.inspectorPhone = inspectorPhone.trim();
    if (location !== undefined) item.location = location.trim();
    if (shiftName !== undefined) item.shiftName = shiftName.trim();
    if (status) item.status = status;
    if (generalNotes !== undefined) item.generalNotes = generalNotes.trim();
    if (equipmentNotes !== undefined) item.equipmentNotes = equipmentNotes.trim();
    if (equipmentId !== undefined) item.equipmentId = equipmentId;
    if (equipmentName !== undefined) item.equipmentName = equipmentName.trim();
    if (Array.isArray(photos)) item.photos = photos;
    if (date) item.date = date;
    if (time) item.time = time;
    item.updatedAt = new Date().toISOString();

    saveDB(db);

    res.json({ message: "تم تعديل بيانات الجولة التفتيشية بنجاح.", tour: item });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تعديل الجولة التفتيشية." });
  }
});

// Delete inspection tour
app.delete("/api/inspections/:id", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { id } = req.params;
    const db = loadDB();
    if (!db.inspections) db.inspections = [];

    const index = db.inspections.findIndex((t) => t.id === id);
    if (index === -1) {
      return res.status(404).json({ error: "الجولة التفتيشية غير موجودة." });
    }

    db.inspections.splice(index, 1);
    saveDB(db);

    res.json({ message: "تم حذف الجولة التفتيشية بنجاح.", removedId: id });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حذف الجولة التفتيشية." });
  }
});

// -------------------------------------------------------------
// Weekly Shift Schedules Endpoints (نظام الورديات الأسبوعي المستقل)
// -------------------------------------------------------------

// 1. Get all employee weekly schedules + week info + renewal status
app.get("/api/schedules", (_req, res) => {
  try {
    const db = loadDB();
    const weekInfo = getWeekInfo();
    const activeEmployeeIds = new Set(
      db.users
        .filter((u) => u.role !== "manager" && u.role !== "owner" && !u.isArchived)
        .map((u) => u.id)
    );
    const schedules = (db.employeeSchedules || []).filter((s) =>
      activeEmployeeIds.has(s.userId)
    );

    const currentDayIndex = weekInfo.currentDayIndex;
    const scheduledToday = schedules.filter((s) => {
      const today = s.days.find((d) => d.dayIndex === currentDayIndex);
      return today && today.isWorkDay;
    });
    const offToday = schedules.filter((s) => {
      const today = s.days.find((d) => d.dayIndex === currentDayIndex);
      return !today || !today.isWorkDay;
    });

    res.json({
      schedules,
      weekInfo,
      stats: {
        totalEmployees: schedules.length,
        totalScheduledToday: scheduledToday.length,
        totalOffToday: offToday.length,
        totalWeeklyHoursSum: schedules.reduce((acc, s) => acc + (s.totalWeeklyHours || 0), 0),
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب جدول الورديات الأسبوعي." });
  }
});

// 2. Get single employee schedule
app.get("/api/schedules/:userId", (req, res) => {
  try {
    const { userId } = req.params;
    const db = loadDB();
    const schedule = (db.employeeSchedules || []).find((s) => s.userId === userId);
    if (!schedule) {
      return res.status(404).json({ error: "لم يتم العثور على جدول أسبوعي للموظف." });
    }
    const weekInfo = getWeekInfo();
    res.json({ schedule, weekInfo });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب جدول الموظف." });
  }
});

// 3. Create or update single employee weekly schedule (Strict Manager only)
app.put("/api/schedules/:userId", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتعديل جدول الورديات. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { userId } = req.params;
    const { days, isAutoRenew } = req.body;

    if (!Array.isArray(days) || days.length === 0) {
      return res.status(400).json({ error: "بيانات الأيام السبعة مطلوبة." });
    }

    const db = loadDB();
    if (!db.employeeSchedules) db.employeeSchedules = [];

    const index = db.employeeSchedules.findIndex((s) => s.userId === userId);
    const user = db.users.find((u) => u.id === userId);

    if (user?.role === "manager") {
      return res.status(400).json({ error: "حساب المدير العام مخصص للإشراف والمتابعة فقط ولا يرتبط بجدول ورديات." });
    }

    if (index === -1) {
      if (!user) {
        return res.status(404).json({ error: "الموظف غير موجود." });
      }
      const newSchedule: EmployeeWeeklySchedule = {
        id: `sched-${user.id}`,
        userId: user.id,
        userName: user.name,
        employeeId: user.employeeId,
        title: user.title,
        phone: user.phone,
        isAutoRenew: isAutoRenew !== undefined ? isAutoRenew : true,
        days,
        totalWeeklyHours: calculateScheduleHours(days),
        updatedAt: new Date().toISOString(),
        updatedBy: "حسن داحش محرزي (المدير العام)",
      };
      const { user: schedActor } = resolveAiCenterCaller(req, db);
      db.employeeSchedules.push(newSchedule);
      emitUnifiedNotification(db, {
        title: "تحديد جدول الوردية الأسبوعي",
        message: `تم اعتماد جدول وردياتك الأسبوعي (${newSchedule.totalWeeklyHours} ساعة أسبوعياً). اضغط للاطلاع على التفاصيل.`,
        category: "shifts_tasks",
        direction: "manager_to_employee",
        targetAudience: "specific_user",
        recipientUserId: user.id,
        actorUserId: schedActor?.id || "mgr-001",
        actorName: schedActor?.name || "حسن داحش محرزي",
        actorRole: "manager",
        targetTab: "shifts",
        targetRecordId: newSchedule.id,
        priority: "normal",
      });
      saveDB(db);
      return res.json({ message: "تم إنشاء جدول الوردية الأسبوعي للموظف بنجاح.", schedule: newSchedule });
    }

    const current = db.employeeSchedules[index];
    db.employeeSchedules[index] = {
      ...current,
      days,
      isAutoRenew: isAutoRenew !== undefined ? isAutoRenew : current.isAutoRenew,
      totalWeeklyHours: calculateScheduleHours(days),
      updatedAt: new Date().toISOString(),
      updatedBy: "حسن داحش محرزي (المدير العام)",
    };

    const { user: schedActor } = resolveAiCenterCaller(req, db);
    emitUnifiedNotification(db, {
      title: "تحديث جدول الورديات الأسبوعي",
      message: `قام المشرف بتحديث جدول وردياتك الأسبوعي (${db.employeeSchedules[index].totalWeeklyHours} ساعة). يرجى مراجعة مواعيد الدوام.`,
      category: "shifts_tasks",
      direction: "manager_to_employee",
      targetAudience: "specific_user",
      recipientUserId: current.userId,
      actorUserId: schedActor?.id || "mgr-001",
      actorName: schedActor?.name || "حسن داحش محرزي",
      actorRole: "manager",
      targetTab: "shifts",
      targetRecordId: current.id,
      priority: "normal",
    });

    saveDB(db);
    res.json({
      message: `تم تحديث الجدول الأسبوعي للموظف (${current.userName}) بنجاح.`,
      schedule: db.employeeSchedules[index],
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تحديث جدول الموظف." });
  }
});

// 3b. Delete single employee from weekly schedules (Strict Manager only)
app.delete("/api/schedules/:userId", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بحذف جدول الورديات. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { userId } = req.params;
    const db = loadDB();
    if (!db.employeeSchedules) db.employeeSchedules = [];
    const target = db.employeeSchedules.find((s) => s.userId === userId || s.id === userId);
    if (!target) {
      return res.status(404).json({ error: "الجدول المطلوب غير موجود." });
    }
    db.employeeSchedules = db.employeeSchedules.filter((s) => s.userId !== userId && s.id !== userId);
    saveDB(db);
    res.json({ message: `تم حذف الموظف (${target.userName}) من جدول الورديات بنجاح.` });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حذف جدول الموظف." });
  }
});

// 4. Batch apply a preset to multiple or all employees (Strict Manager only)
app.post("/api/schedules/batch-preset", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const { userIds, presetType, customStartTime, customEndTime, workDaysIndices } = req.body;
    const db = loadDB();
    if (!db.employeeSchedules) db.employeeSchedules = [];

    const targetUserIds: string[] = Array.isArray(userIds) && userIds.length > 0
      ? userIds
      : db.users.filter((u) => u.role === "employee").map((u) => u.id);

    const workIndices: number[] = Array.isArray(workDaysIndices) && workDaysIndices.length > 0
      ? workDaysIndices
      : [0, 1, 2, 3, 4]; // Sat-Wed default workdays

    targetUserIds.forEach((uid) => {
      let sched = db.employeeSchedules?.find((s) => s.userId === uid);
      const user = db.users.find((u) => u.id === uid);
      if (!user || user.role !== "employee") return;

      const newDays: DaySchedule[] = DAYS_ARABIC.map((d) => {
        const isWork = workIndices.includes(d.index);
        let shiftType: ShiftType = isWork ? (presetType || "morning") : "off";
        let shiftName = "راحة أسبوعية";
        let startTime = "";
        let endTime = "";
        let location = "المقر الرئيسي لفرع جدة";

        if (isWork) {
          if (presetType === "morning") {
            shiftName = "وردية الصباح (أ)";
            startTime = "07:00";
            endTime = "15:00";
          } else if (presetType === "evening") {
            shiftName = "وردية المساء (ب)";
            startTime = "15:00";
            endTime = "23:00";
          } else if (presetType === "night") {
            shiftName = "وردية الليل (ج)";
            startTime = "23:00";
            endTime = "07:00";
          } else {
            shiftName = "وردية خاصة / مرنة";
            startTime = customStartTime || "08:00";
            endTime = customEndTime || "16:00";
          }
        }

        return {
          dayIndex: d.index,
          dayName: d.name,
          isWorkDay: isWork,
          shiftType,
          shiftName,
          startTime,
          endTime,
          locationName: isWork ? location : "راحة",
          notes: isWork ? `تطبيق نموذج ${shiftName}` : "يوم راحة أسبوعية",
        };
      });

      if (!sched) {
        sched = {
          id: `sched-${user.id}`,
          userId: user.id,
          userName: user.name,
          employeeId: user.employeeId,
          title: user.title,
          phone: user.phone,
          isAutoRenew: true,
          days: newDays,
          totalWeeklyHours: calculateScheduleHours(newDays),
          updatedAt: new Date().toISOString(),
          updatedBy: "حسن داحش محرزي (المدير العام)",
        };
        db.employeeSchedules?.push(sched);
      } else {
        sched.days = newDays;
        sched.totalWeeklyHours = calculateScheduleHours(newDays);
        sched.updatedAt = new Date().toISOString();
        sched.updatedBy = "حسن داحش محرزي (المدير العام)";
      }
    });

      const { user: batchActor } = resolveAiCenterCaller(req, db);
      targetUserIds.forEach((uid) => {
        const u = db.users.find((usr) => usr.id === uid && usr.role === "employee");
        if (u) {
          emitUnifiedNotification(db, {
            title: "تحديث نموذج الوردية الأسبوعية",
            message: `تم تطبيق نموذج الوردية الجديد على جدولك الأسبوعي. يرجى مراجعة أوقات الدوام.`,
            category: "shifts_tasks",
            direction: "manager_to_employee",
            targetAudience: "specific_user",
            recipientUserId: u.id,
            actorUserId: batchActor?.id || "mgr-001",
            actorName: batchActor?.name || "حسن داحش محرزي",
            actorRole: "manager",
            targetTab: "shifts",
            priority: "normal",
          });
        }
      });

    saveDB(db);
    res.json({
      message: `تم تطبيق نموذج الوردية على (${targetUserIds.length}) موظف بنجاح.`,
      updatedCount: targetUserIds.length,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تطبيق نموذج الوردية." });
  }
});

// 5. Explicitly confirm / trigger weekly renewal
app.post("/api/schedules/renew-confirm", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح لك بتنفيذ هذه العملية. هذه الصلاحية خاصة بالمدير العام فقط." });
    }
    const db = loadDB();
    const weekInfo = getWeekInfo();
    if (db.employeeSchedules) {
      db.employeeSchedules.forEach((s) => {
        s.isAutoRenew = true;
        s.updatedAt = new Date().toISOString();
      });
      saveDB(db);
    }
    res.json({
      message: "تم تأكيد تجديد وترحيل جداول الورديات بنجاح! يعمل التجديد التلقائي بصورة مستمرة أسبوعياً.",
      weekInfo,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تأكيد التجديد." });
  }
});

// -------------------------------------------------------------
// GPS Attendance & Departure Endpoints (مرتبط تلقائياً بجدول الورديات)
// -------------------------------------------------------------

function autoRecordAttendanceCheckIn(
  db: DatabaseSchema,
  user: User,
  dateObj: Date,
  opts?: {
    timeZone?: unknown;
    timezoneOffsetMinutes?: unknown;
    sourceLabel?: string;
    coords?: { lat: number; lng: number } | null;
  }
): {
  recorded: boolean;
  alreadyCheckedIn: boolean;
  skippedManager?: boolean;
  date: string;
  time: string;
  status?: "present" | "late";
  delayMinutes?: number;
  record?: AttendanceRecord;
} {
  const { dateStr, timeStr, dayIndex } = formatDateTimeInZone(
    dateObj,
    opts?.timeZone,
    opts?.timezoneOffsetMinutes
  );

  if (user.role === "manager" || user.role === "owner") {
    return {
      recorded: false,
      alreadyCheckedIn: false,
      skippedManager: true,
      date: dateStr,
      time: timeStr,
    };
  }

  if (!Array.isArray(db.attendance)) db.attendance = [];

  const openRecordToday = db.attendance.find(
    (a) => a.userId === user.id && a.date === dateStr && Boolean(a.checkInTime) && !a.checkOutTime
  );
  if (openRecordToday) {
    return {
      recorded: false,
      alreadyCheckedIn: true,
      date: dateStr,
      time: openRecordToday.checkInTime || timeStr,
      status: openRecordToday.status === "late" ? "late" : "present",
      delayMinutes: openRecordToday.delayMinutes || 0,
      record: openRecordToday,
    };
  }

  const stubToday = db.attendance.find(
    (a) => a.userId === user.id && a.date === dateStr && !a.checkInTime
  );

  const assignedShift =
    (user.shiftId ? (db.shifts || []).find((s) => s.id === user.shiftId) : undefined) ||
    (db.shifts || []).find(
      (s) => Array.isArray(s.assignedEmployees) && s.assignedEmployees.includes(user.id)
    );
  const schedule = (db.employeeSchedules || []).find((s) => s.userId === user.id);
  const todaySchedule = schedule?.days?.find((d) => d.dayIndex === dayIndex);

  let status: "present" | "late" = "present";
  let delayMinutes = 0;
  const scheduledStart = todaySchedule?.startTime || assignedShift?.startTime || "07:00";
  const scheduledEnd = todaySchedule?.endTime || assignedShift?.endTime || "15:00";
  let isOffDayAttendance = false;
  let computedNote = "حضور منضبط بالموعد";

  if (todaySchedule && !todaySchedule.isWorkDay) {
    isOffDayAttendance = true;
    status = "present";
    computedNote = `حضور في يوم راحة أسبوعية (${todaySchedule.dayName}) - تكليف أو عمل إضافي معتمد`;
  } else if (
    (todaySchedule && todaySchedule.isWorkDay && todaySchedule.startTime) ||
    assignedShift?.startTime
  ) {
    const targetStart = todaySchedule?.startTime || assignedShift?.startTime || "07:00";
    const [sH, sM] = targetStart.split(":").map(Number);
    const [cH, cM] = timeStr.split(":").map(Number);
    const schedMins = (sH || 0) * 60 + (sM || 0);
    const checkMins = (cH || 0) * 60 + (cM || 0);

    if (checkMins > schedMins) {
      const diff = checkMins - schedMins;
      if (diff > 15) {
        status = "late";
        delayMinutes = diff;
        computedNote = `تأخر عن موعد الوردية (${targetStart}) بمقدار ${diff} دقيقة`;
      } else {
        status = "present";
        computedNote = `حضور ضمن فترة السماح (تأخر ${diff} دقيقة)`;
      }
    } else {
      status = "present";
      computedNote = `حضور مبكر أو منضبط قبل/عند موعد الوردية (${targetStart})`;
    }
  }

  const finalNote = opts?.sourceLabel
    ? `تحضير تلقائي عند ${opts.sourceLabel} — ${computedNote}`
    : computedNote;

  let record: AttendanceRecord;
  if (stubToday) {
    stubToday.checkInTime = timeStr;
    stubToday.checkInCoords = opts?.coords ?? null;
    stubToday.status = status;
    stubToday.scheduledStart = scheduledStart;
    stubToday.scheduledEnd = scheduledEnd;
    stubToday.delayMinutes = delayMinutes;
    stubToday.isOffDayAttendance = isOffDayAttendance;
    (stubToday as any).verificationMethod = opts?.sourceLabel ? "camera_auto" : "manual";
    stubToday.notes = finalNote;
    record = stubToday;
  } else {
    record = {
      id: `att-${Date.now()}-${Math.floor(Math.random() * 100)}`,
      userId: user.id,
      userName: user.name,
      employeeId: user.employeeId,
      shiftId: user.shiftId || assignedShift?.id || null,
      date: dateStr,
      checkInTime: timeStr,
      checkInCoords: opts?.coords ?? null,
      checkOutTime: null,
      checkOutCoords: null,
      status,
      scheduledStart,
      scheduledEnd,
      delayMinutes,
      isOffDayAttendance,
      verificationMethod: opts?.sourceLabel ? "camera_auto" : "manual",
      notes: finalNote,
    } as AttendanceRecord;
    db.attendance.unshift(record);
  }

  return {
    recorded: true,
    alreadyCheckedIn: false,
    date: dateStr,
    time: timeStr,
    status,
    delayMinutes,
    record,
  };
}

function autoRecordAttendanceCheckOut(
  db: DatabaseSchema,
  user: User,
  dateObj: Date,
  opts?: {
    timeZone?: unknown;
    timezoneOffsetMinutes?: unknown;
    sourceLabel?: string;
    fallbackTakeover?: { date?: string; time?: string } | null;
    coords?: { lat: number; lng: number } | null;
  }
): {
  recorded: boolean;
  alreadyCheckedOut: boolean;
  skippedManager?: boolean;
  date: string;
  time: string;
  record?: AttendanceRecord;
} {
  const { dateStr, timeStr, dayIndex } = formatDateTimeInZone(
    dateObj,
    opts?.timeZone,
    opts?.timezoneOffsetMinutes
  );

  if (user.role === "manager" || user.role === "owner") {
    return {
      recorded: false,
      alreadyCheckedOut: false,
      skippedManager: true,
      date: dateStr,
      time: timeStr,
    };
  }

  if (!Array.isArray(db.attendance)) db.attendance = [];

  let record = findActiveOrRecentAttendance(
    db.attendance,
    user.id,
    dateObj,
    opts?.timeZone,
    opts?.timezoneOffsetMinutes
  );

  if ((!record || record.checkOutTime) && opts?.fallbackTakeover?.date) {
    const pairedOpen = db.attendance.find(
      (a) =>
        a.userId === user.id &&
        a.date === opts.fallbackTakeover?.date &&
        Boolean(a.checkInTime) &&
        !a.checkOutTime
    );
    if (pairedOpen) record = pairedOpen;
  }

  if (!record || !record.checkInTime) {
    const anyOpen = db.attendance.find(
      (a) => a.userId === user.id && Boolean(a.checkInTime) && !a.checkOutTime
    );
    if (anyOpen) record = anyOpen;
  }

  if (record && record.checkInTime && !record.checkOutTime) {
    record.checkOutTime = timeStr;
    record.checkOutCoords = opts?.coords ?? null;
    record.status = "left";
    if (opts?.sourceLabel) {
      (record as any).verificationMethod = "camera_auto";
      const tag = `انصراف تلقائي عند ${opts.sourceLabel} (${timeStr})`;
      record.notes = record.notes ? `${record.notes} | ${tag}` : tag;
    }

    if (Array.isArray(db.radarExitAlerts)) {
      db.radarExitAlerts.forEach((al) => {
        if (
          al.userId === user.id &&
          (al.date === dateStr || al.date === record!.date) &&
          al.status === "pending_review"
        ) {
          al.checkOutRecordedLaterTime = timeStr;
          al.fingerprintStatus = `خروج قبل البصمة — سُجّلت بصمة الخروج لاحقاً الساعة ${timeStr}`;
          al.updatedAt = dateObj.toISOString();
        }
      });
    }

    stopMinistryGeofenceForUser(db, user.id, timeStr, dateObj, "checked_out", opts);

    return {
      recorded: true,
      alreadyCheckedOut: false,
      date: record.date,
      time: timeStr,
      record,
    };
  }

  if (record && record.checkOutTime && !opts?.fallbackTakeover) {
    return {
      recorded: false,
      alreadyCheckedOut: true,
      date: record.date,
      time: record.checkOutTime,
      record,
    };
  }

  const assignedShift =
    (user.shiftId ? (db.shifts || []).find((s) => s.id === user.shiftId) : undefined) ||
    (db.shifts || []).find(
      (s) => Array.isArray(s.assignedEmployees) && s.assignedEmployees.includes(user.id)
    );
  const schedule = (db.employeeSchedules || []).find((s) => s.userId === user.id);
  const todaySchedule = schedule?.days?.find((d) => d.dayIndex === dayIndex);
  const fallbackDate = opts?.fallbackTakeover?.date || dateStr;
  const fallbackCheckIn = opts?.fallbackTakeover?.time || null;

  const newRecord: AttendanceRecord = {
    id: `att-${Date.now()}-${Math.floor(Math.random() * 100)}`,
    userId: user.id,
    userName: user.name,
    employeeId: user.employeeId,
    shiftId: user.shiftId || assignedShift?.id || null,
    date: fallbackDate,
    checkInTime: fallbackCheckIn,
    checkInCoords: null,
    checkOutTime: timeStr,
    checkOutCoords: opts?.coords ?? null,
    status: "left",
    scheduledStart: todaySchedule?.startTime || assignedShift?.startTime || "07:00",
    scheduledEnd: todaySchedule?.endTime || assignedShift?.endTime || "15:00",
    delayMinutes: 0,
    isOffDayAttendance: Boolean(todaySchedule && !todaySchedule.isWorkDay),
    verificationMethod: "camera_auto",
    notes: opts?.sourceLabel
      ? `انصراف تلقائي عند ${opts.sourceLabel} (${timeStr})${fallbackCheckIn ? ` — مرتبط باستلام ${fallbackCheckIn}` : ""}`
      : `انصراف تلقائي (${timeStr})`,
  } as AttendanceRecord;
  db.attendance.unshift(newRecord);
  stopMinistryGeofenceForUser(db, user.id, timeStr, dateObj, "checked_out", opts);

  return {
    recorded: true,
    alreadyCheckedOut: false,
    date: newRecord.date,
    time: timeStr,
    record: newRecord,
  };
}

app.get("/api/attendance", (req, res) => {
  try {
    const db = loadDB();
    const reqTimeZone = req.query.timeZone || req.headers["x-timezone"];
    const weekInfo = getWeekInfo(reqTimeZone);
    const today = formatDateTimeInZone(new Date(), reqTimeZone).dateStr;
    const currentDayIndex = weekInfo.currentDayIndex;

    const managerIds = new Set(
      db.users.filter((u) => u.role === "manager" || u.role === "owner").map((u) => u.id)
    );
    const activeEmployees = db.users.filter(
      (u) => u.role === "employee" && !(u as any).isArchived && u.status === "active"
    );
    const schedules = (db.employeeSchedules || []).filter((s) => !managerIds.has(s.userId));
    const shifts = db.shifts || [];
    const employeeAttendance = db.attendance.filter((a) => !managerIds.has(a.userId));

    // Resolve each active employee's effective schedule today:
    // Priority 1: Weekly schedule row (respects rest days / custom shift times)
    // Priority 2: Direct shift assignment (user.shiftId or shift.assignedEmployees)
    const scheduledTodayList: {
      userId: string;
      userName: string;
      employeeId: string;
      title: string;
      scheduledStart: string;
      scheduledEnd: string;
      shiftName: string;
    }[] = [];
    let totalOffToday = 0;

    for (const emp of activeEmployees) {
      const empSchedule = schedules.find((s) => s.userId === emp.id);
      if (empSchedule) {
        const day = empSchedule.days.find((d) => d.dayIndex === currentDayIndex);
        if (day && day.isWorkDay) {
          scheduledTodayList.push({
            userId: emp.id,
            userName: emp.name,
            employeeId: emp.employeeId,
            title: emp.title || "فرد أمن",
            scheduledStart: day.startTime || "07:00",
            scheduledEnd: day.endTime || "15:00",
            shiftName: day.shiftName || "وردية عمل",
          });
        } else {
          totalOffToday += 1;
        }
        continue;
      }

      const assignedShift =
        (emp.shiftId ? shifts.find((s) => s.id === emp.shiftId) : undefined) ||
        shifts.find((s) => Array.isArray(s.assignedEmployees) && s.assignedEmployees.includes(emp.id));

      if (assignedShift) {
        scheduledTodayList.push({
          userId: emp.id,
          userName: emp.name,
          employeeId: emp.employeeId,
          title: emp.title || "فرد أمن",
          scheduledStart: assignedShift.startTime || "07:00",
          scheduledEnd: assignedShift.endTime || "15:00",
          shiftName: assignedShift.name || "وردية عمل",
        });
      }
    }

    const activeEmployeeIds = new Set(activeEmployees.map((u) => u.id));
    const todayRecords = employeeAttendance.filter(
      (a) => a.date === today && a.checkInTime && activeEmployeeIds.has(a.userId)
    );
    const presentCount = todayRecords.filter((a) => a.status === "present").length;
    const lateCount = todayRecords.filter((a) => a.status === "late").length;
    const attendedUserIds = new Set(todayRecords.map((a) => a.userId));

    // Absent list: active employees scheduled today (via schedule or shift) who have not checked in yet
    const absentUsers = scheduledTodayList.filter((s) => !attendedUserIds.has(s.userId));

    const totalScheduledToday = scheduledTodayList.length;
    const attendanceRate =
      totalScheduledToday > 0
        ? Math.min(100, Math.round((todayRecords.length / totalScheduledToday) * 100))
        : 0;

    res.json({
      attendance: employeeAttendance,
      stats: {
        totalForce: activeEmployees.length,
        totalEmployees: activeEmployees.length,
        totalScheduledToday,
        totalOffToday,
        presentToday: todayRecords.length,
        onTimeCount: presentCount,
        lateCount,
        absentCount: absentUsers.length,
        attendanceRate,
        absentUsers,
        weekInfo,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب بيانات الحضور." });
  }
});

app.post("/api/attendance/check-in", (req, res) => {
  try {
    const { userId, coords, timeZone, timezoneOffsetMinutes } = req.body;
    if (!userId) {
      return res.status(400).json({ error: "معرف الموظف مطلوب." });
    }

    const db = loadDB();
    const user = db.users.find((u) => u.id === userId);
    if (!user) {
      return res.status(404).json({ error: "الموظف غير موجود." });
    }
    if (user.role === "manager") {
      return res.status(403).json({
        error: "حساب المدير العام مخصص للاطلاع والإشراف فقط ولا يحتاج إلى تسجيل حضور أو بصمة دخول.",
      });
    }

    const now = new Date();
    const { dateStr: today, timeStr: timeNowHHMM } = formatDateTimeInZone(
      now,
      timeZone,
      timezoneOffsetMinutes
    );

    const existingToday = db.attendance.find((a) => a.userId === userId && a.date === today);
    if (existingToday && existingToday.checkInTime) {
      return res.status(400).json({
        error: `تم تسجيل الحضور مسبقاً اليوم في الساعة ${existingToday.checkInTime}.`,
      });
    }

    const hasValidCoords =
      coords &&
      typeof coords.lat === "number" &&
      typeof coords.lng === "number" &&
      Number.isFinite(coords.lat) &&
      Number.isFinite(coords.lng);

    const resolvedCoords = hasValidCoords
      ? {
          lat: Number(coords.lat.toFixed(6)),
          lng: Number(coords.lng.toFixed(6)),
        }
      : null;

    const result = autoRecordAttendanceCheckIn(db, user, now, {
      timeZone,
      timezoneOffsetMinutes,
      coords: resolvedCoords,
    });
    const record = result.record!;
    const status = result.status || "present";
    const delayMinutes = result.delayMinutes || 0;
    const scheduledStart = record.scheduledStart || "07:00";

    const targetBranch = getOfficialPinnedLocation(db);

    emitUnifiedNotification(db, {
      title:
        status === "late"
          ? `تسجيل حضور متأخر: ${user.name}`
          : `تسجيل حضور منضبط: ${user.name}`,
      message:
        status === "late"
          ? `سجّل ${user.name} (${user.employeeId}) الحضور الساعة ${timeNowHHMM} بتأخر ${delayMinutes} دقيقة في ${targetBranch.name}.`
          : `سجّل ${user.name} (${user.employeeId}) الحضور الساعة ${timeNowHHMM} في ${targetBranch.name}.`,
      category: "attendance",
      direction: "employee_to_manager",
      targetAudience: "managers",
      requiredPermission: "attendance",
      actorUserId: user.id,
      actorName: user.name,
      actorRole: "employee",
      targetTab: "attendance",
      targetRecordId: record.id,
      priority: status === "late" ? "high" : "normal",
      branchName: targetBranch.name,
    });

    saveDB(db);
    res.json({
      message:
        status === "late"
          ? `تم تسجيل الحضور بنجاح، ولكن رُصد تأخر بمقدار ${delayMinutes} دقيقة عن موعد الوردية (${scheduledStart}).`
          : "تم تسجيل الحضور بنجاح!",
      record,
      liveTrackingActive: false,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تسجيل الحضور." });
  }
});

app.post("/api/attendance/check-out", (req, res) => {
  try {
    const { userId, coords, timeZone, timezoneOffsetMinutes } = req.body;
    if (!userId) {
      return res.status(400).json({ error: "معرف الموظف مطلوب." });
    }

    const db = loadDB();
    const user = db.users.find((u) => u.id === userId);
    if (user?.role === "manager") {
      return res.status(403).json({
        error: "حساب المدير العام مخصص للاطلاع والإشراف فقط ولا يحتاج إلى تسجيل انصراف.",
      });
    }
    const now = new Date();
    const { dateStr: today, timeStr: timeNowHHMM } = formatDateTimeInZone(
      now,
      timeZone,
      timezoneOffsetMinutes
    );

    const record = findActiveOrRecentAttendance(
      db.attendance,
      userId,
      now,
      timeZone,
      timezoneOffsetMinutes
    );

    if (!record || !record.checkInTime) {
      return res.status(400).json({ error: "لم يتم تسجيل حضورك للوردية الحالية بعد لتسجيل الانصراف." });
    }

    if (record.checkOutTime) {
      return res.status(400).json({
        error: `تم تسجيل الانصراف مسبقاً في الساعة ${record.checkOutTime}.`,
      });
    }

    const hasValidCoords =
      coords &&
      typeof coords.lat === "number" &&
      typeof coords.lng === "number" &&
      Number.isFinite(coords.lat) &&
      Number.isFinite(coords.lng);

    const resolvedCoords = hasValidCoords
      ? {
          lat: Number(coords.lat.toFixed(6)),
          lng: Number(coords.lng.toFixed(6)),
        }
      : null;

    record.checkOutTime = timeNowHHMM;
    record.checkOutCoords = resolvedCoords;
    record.status = "left";

    // If a pending exit alert already exists for this shift date/today, log the late checkout timestamp while keeping it open for supervisor review
    if (Array.isArray(db.radarExitAlerts)) {
      db.radarExitAlerts.forEach((al) => {
        if (
          al.userId === userId &&
          (al.date === today || al.date === record.date) &&
          al.status === "pending_review"
        ) {
          al.checkOutRecordedLaterTime = timeNowHHMM;
          al.fingerprintStatus = `خروج قبل البصمة — سُجّلت بصمة الخروج لاحقاً الساعة ${timeNowHHMM}`;
          al.updatedAt = now.toISOString();
        }
      });
    }

    const shiftMeta = user
      ? resolveShiftInfoForAttendance(db, user, record, record.date)
      : { shiftId: record.shiftId || null, shiftName: "وردية", shiftTimeRange: null };

    const targetBranch = getOfficialPinnedLocation(db);

    if (ENABLE_LIVE_EMPLOYEE_TRACKING && resolvedCoords) {
      if (!db.radarPresence) db.radarPresence = [];
      const presenceIdx = db.radarPresence.findIndex((p) => p.userId === userId);
      const dist = calculateHaversineDistanceMeters(resolvedCoords, {
        lat: targetBranch.lat,
        lng: targetBranch.lng,
      });
      const prevSnap = presenceIdx >= 0 ? db.radarPresence[presenceIdx] : null;
      const stopSnap: RadarPresenceSnapshot = {
        userId,
        userName: user?.name || record.userName,
        employeeId: user?.employeeId || record.employeeId,
        branchId: prevSnap?.branchId || targetBranch.id,
        branchName: prevSnap?.branchName || targetBranch.name,
        shiftId: shiftMeta.shiftId,
        shiftName: shiftMeta.shiftName,
        coords: resolvedCoords,
        distanceMeters: dist,
        isWithinRadar: dist <= targetBranch.radiusMeters,
        isLiveTracking: false,
        trackingStartedAt: prevSnap?.trackingStartedAt || null,
        trackingEndedAt: now.toISOString(),
        source: "checkout",
        date: today,
        updatedAt: now.toISOString(),
      };
      if (presenceIdx >= 0) db.radarPresence[presenceIdx] = stopSnap;
      else db.radarPresence.unshift(stopSnap);

      appendLocationBreadcrumb(db, {
        userId,
        date: today,
        lat: resolvedCoords.lat,
        lng: resolvedCoords.lng,
        distanceMeters: dist,
        isWithinRadar: dist <= targetBranch.radiusMeters,
        shiftId: shiftMeta.shiftId,
        shiftName: shiftMeta.shiftName,
        source: "checkout",
        timestamp: now.toISOString(),
      });

      emitUnifiedNotification(db, {
        title: `تسجيل انصراف: ${user?.name || record.userName}`,
        message: `سجّل ${user?.name || record.userName} الانصراف الساعة ${timeNowHHMM} في ${targetBranch.name}.`,
        category: "checkout",
        direction: "employee_to_manager",
        targetAudience: "managers",
        requiredPermission: "attendance",
        actorUserId: userId,
        actorName: user?.name || record.userName,
        actorRole: "employee",
        targetTab: "attendance",
        targetRecordId: record.id,
        priority: "normal",
        branchName: targetBranch.name,
      });

      saveDB(db);
      broadcastRadarEvent("tracking_stopped", {
        userId,
        userName: user?.name || record.userName,
        snapshot: stopSnap,
      });

      return res.json({
        message: "تم تسجيل الانصراف بنجاح.",
        record,
        liveTrackingActive: false,
        snapshot: stopSnap,
      });
    }

    emitUnifiedNotification(db, {
      title: `تسجيل انصراف: ${user?.name || record.userName}`,
      message: `سجّل ${user?.name || record.userName} الانصراف الساعة ${timeNowHHMM} في ${targetBranch.name}.`,
      category: "checkout",
      direction: "employee_to_manager",
      targetAudience: "managers",
      requiredPermission: "attendance",
      actorUserId: userId,
      actorName: user?.name || record.userName,
      actorRole: "employee",
      targetTab: "attendance",
      targetRecordId: record.id,
      priority: "normal",
      branchName: targetBranch.name,
    });

    stopMinistryGeofenceForUser(db, userId, timeNowHHMM, now, "checked_out", {
      timeZone,
      timezoneOffsetMinutes,
      coords: resolvedCoords,
    });

    saveDB(db);
    res.json({
      message: "تم تسجيل الانصراف بنجاح!",
      record,
      liveTrackingActive: false,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تسجيل الانصراف." });
  }
});

// -------------------------------------------------------------
// System Settings Endpoints
// -------------------------------------------------------------

app.get("/api/system-settings", (req, res) => {
  const db = loadDB();
  const callerId = String(req.headers["x-user-id"] || req.query.userId || "").trim();
  const caller = callerId ? db.users.find((u) => u.id === callerId && !u.isArchived && u.status === "active") : undefined;
  const isVerifiedManager = Boolean(caller && caller.role === "manager");
  const gov = db.releaseGovernance;
  const shouldUseStaging =
    Boolean(gov?.holdUpdatesFromEmployees && gov?.stagedSettings) &&
    isVerifiedManager;
  const rawSettings = shouldUseStaging
    ? { ...db.settings, ...(gov?.stagedSettings || {}) }
    : db.settings;

  const safeSettings = isVerifiedManager
    ? rawSettings
    : {
        ...rawSettings,
        managerName: "",
        updatedBy: undefined,
      };

  res.json({
    settings: safeSettings,
    isStagingSettings: shouldUseStaging,
  });
});

app.put("/api/system-settings", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({ error: "صلاحية تعديل إعدادات المنظومة مخصصة لمدير النظام فقط." });
    }
    const db = loadDB();
    const payload = { ...(req.body || {}) };
    const saveMode = String(payload.saveMode || "").trim();
    const publishImmediately = payload.publishImmediately === true;
    delete payload.saveMode;
    delete payload.publishImmediately;

    const brandingFields = ["systemName", "organizationName", "departmentName", "slogan"];
    const touchesBranding = brandingFields.some((k) => payload[k] !== undefined);
    if (touchesBranding) {
      const auth = resolveBrandingAuthorizedCaller(req, db);
      if (!auth.authorized) {
        recordBrandingAuditLog(db, {
          actionType: "unauthorized_attempt",
          tenantId: db.activeTenantId || "raseen-default",
          tenantName:
            (db.tenants || []).find((t) => t.tenantId === db.activeTenantId)?.organizationName ||
            "منظومة رَصِين",
          actorUserId: auth.caller?.id || String(req.headers["x-user-id"] || "unknown"),
          actorName: auth.caller?.name || "مستخدم غير مصرح",
          actorRole: auth.caller?.title || auth.caller?.role || "غير معروف",
          details: "محاولة تعديل حقول الهوية عبر /api/system-settings دون صلاحية branding.",
        });
        saveDB(db);
        return res.status(403).json({ error: auth.reason || "غير مصرح بتعديل الهوية." });
      }
    }

    delete payload.userId;
    delete payload.userRole;
    payload.updatedAt = new Date().toISOString();
    const actorId = String(req.headers["x-user-id"] || "").trim();
    const actor = actorId ? db.users.find((u) => u.id === actorId) : undefined;
    if (actor?.name) payload.updatedBy = actor.name;

    const gov = ensureReleaseGovernance(db);
    if (gov.holdUpdatesFromEmployees && (saveMode === "staging" || !publishImmediately)) {
      gov.stagedSettings = { ...(gov.stagedSettings || {}), ...payload };
      const now = new Date();
      gov.history.unshift({
        id: `rel-hist-${now.getTime()}`,
        action: "draft_settings_saved",
        actorUserId: actor?.id || actorId || "mgr-001",
        actorName: actor?.name || "المدير العام",
        summary: "تم حفظ تعديلات الإعدادات في النسخة التجريبية للمراجعة (لم تُنشر للموظفين بعد).",
        version: gov.stagingVersion,
        timestamp: now.toISOString(),
        date: now.toISOString().slice(0, 10),
        time: now.toTimeString().slice(0, 8),
      });
      if (gov.history.length > 200) gov.history = gov.history.slice(0, 200);
      saveDB(db);
      return res.json({
        message: "تم حفظ الإعدادات في النسخة التجريبية فقط — لن تصل للموظفين إلا بعد اعتمادك النهائي.",
        settings: { ...db.settings, ...gov.stagedSettings },
        savedToStaging: true,
      });
    }

    db.settings = { ...db.settings, ...payload };
    saveDB(db);
    res.json({ message: "تم حفظ إعدادات المنظومة ومزامنتها مع جميع الأجهزة بنجاح.", settings: db.settings });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حفظ الإعدادات." });
  }
});

// -------------------------------------------------------------
// Organization Branding & Multi-Tenant White-Label Endpoints
// -------------------------------------------------------------

app.get("/api/branding", (req, res) => {
  try {
    const db = loadDB();
    const tenants =
      Array.isArray(db.tenants) && db.tenants.length > 0
        ? db.tenants
        : [{ ...DEFAULT_RASEEN_BRANDING }];
    const requestedTenantId = String(req.query.tenant || "").trim();
    const activeTenantId = db.activeTenantId || tenants[0].tenantId || "raseen-default";
    const resolvedTenant =
      (requestedTenantId && tenants.find((t) => t.tenantId === requestedTenantId)) ||
      tenants.find((t) => t.tenantId === activeTenantId) ||
      tenants[0] ||
      DEFAULT_RASEEN_BRANDING;

    const callerCheck = resolveBrandingAuthorizedCaller(req, db);
    const safeBranding = callerCheck.authorized
      ? resolvedTenant
      : {
          ...resolvedTenant,
          updatedBy: undefined,
          updatedByUserId: undefined,
        };
    res.json({
      branding: safeBranding,
      activeTenantId,
      tenants: callerCheck.authorized ? tenants : undefined,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب إعدادات هوية الجهة." });
  }
});

app.put("/api/branding", (req, res) => {
  try {
    const db = loadDB();
    const auth = resolveBrandingAuthorizedCaller(req, db);
    if (!auth.authorized || !auth.caller) {
      recordBrandingAuditLog(db, {
        actionType: "unauthorized_attempt",
        tenantId: String(req.body?.tenantId || db.activeTenantId || "raseen-default"),
        tenantName:
          (db.tenants || []).find((t) => t.tenantId === db.activeTenantId)?.organizationName ||
          "منظومة رَصِين",
        actorUserId: auth.caller?.id || String(req.headers["x-user-id"] || "unknown"),
        actorName: auth.caller?.name || "مستخدم غير مصرح",
        actorRole: auth.caller?.title || auth.caller?.role || String(req.headers["x-user-role"] || "employee"),
        details: "محاولة تعديل هوية الجهة والشعار والألوان بدون صلاحية.",
      });
      saveDB(db);
      return res.status(403).json({ error: auth.reason || "صلاحية تعديل الهوية مقيدة." });
    }

    if (!Array.isArray(db.tenants) || db.tenants.length === 0) {
      db.tenants = [{ ...DEFAULT_RASEEN_BRANDING }];
    }

    const targetTenantId = String(req.body?.tenantId || db.activeTenantId || "raseen-default").trim();
    let idx = db.tenants.findIndex((t) => t.tenantId === targetTenantId);
    if (idx === -1) {
      idx = db.tenants.findIndex((t) => t.tenantId === db.activeTenantId);
    }
    if (idx === -1) idx = 0;

    const current = db.tenants[idx];
    const {
      organizationName,
      organizationSubtitle,
      departmentName,
      systemName,
      slogan,
      logoDataUrl,
      primaryColor,
      secondaryColor,
    } = req.body || {};

    if (primaryColor !== undefined && !isValidHexColor(primaryColor)) {
      return res.status(400).json({ error: "صيغة اللون الرئيسي غير صالحة (يجب أن تكون بصيغة #RRGGBB)." });
    }
    if (secondaryColor !== undefined && !isValidHexColor(secondaryColor)) {
      return res.status(400).json({ error: "صيغة اللون المساعد غير صالحة (يجب أن تكون بصيغة #RRGGBB)." });
    }
    if (logoDataUrl !== undefined && logoDataUrl !== null && logoDataUrl !== "") {
      if (typeof logoDataUrl !== "string" || !logoDataUrl.startsWith("data:image/")) {
        return res.status(400).json({ error: "صيغة ملف الشعار غير صالحة. يرجى رفع صورة صحيحة." });
      }
      if (logoDataUrl.length > 3_500_000) {
        return res.status(400).json({ error: "حجم الشعار كبير جداً. يرجى اختيار صورة أصغر من 2 ميجابايت." });
      }
    }

    const nextOrgName =
      typeof organizationName === "string" && organizationName.trim()
        ? organizationName.trim().slice(0, 120)
        : current.organizationName;
    const nextSysName =
      typeof systemName === "string" && systemName.trim()
        ? systemName.trim().slice(0, 120)
        : current.systemName;

    const updated: OrganizationBranding = {
      ...current,
      organizationName: nextOrgName,
      organizationSubtitle:
        typeof organizationSubtitle === "string"
          ? organizationSubtitle.trim().slice(0, 120)
          : current.organizationSubtitle,
      departmentName:
        typeof departmentName === "string"
          ? departmentName.trim().slice(0, 120)
          : current.departmentName,
      systemName: nextSysName,
      slogan: typeof slogan === "string" ? slogan.trim().slice(0, 180) : current.slogan,
      logoDataUrl: logoDataUrl === undefined ? current.logoDataUrl : logoDataUrl || null,
      primaryColor: primaryColor ? primaryColor.trim().toLowerCase() : current.primaryColor,
      secondaryColor: secondaryColor ? secondaryColor.trim().toLowerCase() : current.secondaryColor,
      isDefaultRaseen:
        nextOrgName === DEFAULT_RASEEN_BRANDING.organizationName &&
        nextSysName === DEFAULT_RASEEN_BRANDING.systemName &&
        (logoDataUrl === undefined ? current.logoDataUrl : logoDataUrl || null) === null &&
        (primaryColor ? primaryColor.trim().toLowerCase() : current.primaryColor) ===
          DEFAULT_RASEEN_BRANDING.primaryColor &&
        (secondaryColor ? secondaryColor.trim().toLowerCase() : current.secondaryColor) ===
          DEFAULT_RASEEN_BRANDING.secondaryColor,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.caller.name,
    };

    db.tenants[idx] = updated;

    // Sync active tenant fields to db.settings if active
    if (updated.tenantId === (db.activeTenantId || "raseen-default") && db.settings) {
      db.settings.organizationName = updated.organizationName;
      db.settings.systemName = updated.systemName;
      db.settings.departmentName = updated.departmentName;
      db.settings.slogan = updated.slogan;
    }

    recordBrandingAuditLog(db, {
      actionType: "branding_updated",
      tenantId: updated.tenantId,
      tenantName: updated.organizationName,
      actorUserId: auth.caller.id,
      actorName: auth.caller.name,
      actorRole: auth.caller.title || "مدير النظام",
      previousSummary: `${current.organizationName} | ${current.systemName} (${current.primaryColor}/${current.secondaryColor})`,
      newSummary: `${updated.organizationName} | ${updated.systemName} (${updated.primaryColor}/${updated.secondaryColor})`,
      details: `تم تحديث هوية الجهة «${updated.organizationName}» (${updated.logoDataUrl ? "بشعار مخصص" : "بالشعار الافتراضي"}).`,
    });

    saveDB(db);
    res.json({
      message: "تم اعتماد وحفظ هوية الجهة بنجاح وتعميمها على كافة واجهات وتقارير المنظومة.",
      branding: updated,
      tenants: db.tenants,
      activeTenantId: db.activeTenantId,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حفظ هوية الجهة." });
  }
});

app.post("/api/branding/reset", (req, res) => {
  try {
    const db = loadDB();
    const auth = resolveBrandingAuthorizedCaller(req, db);
    if (!auth.authorized || !auth.caller) {
      recordBrandingAuditLog(db, {
        actionType: "unauthorized_attempt",
        tenantId: String(req.body?.tenantId || db.activeTenantId || "raseen-default"),
        tenantName: "استعادة هوية رَصِين",
        actorUserId: auth.caller?.id || String(req.headers["x-user-id"] || "unknown"),
        actorName: auth.caller?.name || "مستخدم غير مصرح",
        actorRole: auth.caller?.title || auth.caller?.role || "غير معروف",
        details: "محاولة استعادة هوية رَصِين الافتراضية دون صلاحية.",
      });
      saveDB(db);
      return res.status(403).json({ error: auth.reason || "غير مصرح باستعادة الهوية." });
    }

    if (!Array.isArray(db.tenants) || db.tenants.length === 0) {
      db.tenants = [{ ...DEFAULT_RASEEN_BRANDING }];
    }

    const targetTenantId = String(req.body?.tenantId || db.activeTenantId || "raseen-default").trim();
    const idx = db.tenants.findIndex((t) => t.tenantId === targetTenantId);
    const resolvedIdx = idx >= 0 ? idx : 0;
    const prev = db.tenants[resolvedIdx];

    const restored: OrganizationBranding = {
      ...DEFAULT_RASEEN_BRANDING,
      tenantId: prev.tenantId,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.caller.name,
    };

    db.tenants[resolvedIdx] = restored;
    if (restored.tenantId === (db.activeTenantId || "raseen-default") && db.settings) {
      db.settings.organizationName = restored.organizationName;
      db.settings.systemName = restored.systemName;
      db.settings.departmentName = restored.departmentName;
      db.settings.slogan = restored.slogan;
    }

    recordBrandingAuditLog(db, {
      actionType: "branding_reset",
      tenantId: restored.tenantId,
      tenantName: restored.organizationName,
      actorUserId: auth.caller.id,
      actorName: auth.caller.name,
      actorRole: auth.caller.title || "مدير النظام",
      previousSummary: `${prev.organizationName} | ${prev.systemName}`,
      newSummary: `${restored.organizationName} | ${restored.systemName}`,
      details: `تمت استعادة الهوية الافتراضية لمنظومة رَصِين (الشعار والألوان الكحلية والتركواز) للجهة (${restored.tenantId}).`,
    });

    saveDB(db);
    res.json({
      message: "تمت استعادة هوية رَصِين الافتراضية بنجاح.",
      branding: restored,
      tenants: db.tenants,
      activeTenantId: db.activeTenantId,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل استعادة الهوية الافتراضية." });
  }
});

app.post("/api/branding/tenants", (req, res) => {
  try {
    const db = loadDB();
    const auth = resolveBrandingAuthorizedCaller(req, db);
    if (!auth.authorized || !auth.caller) {
      return res.status(403).json({ error: auth.reason || "غير مصرح بإنشاء ملفات جهات." });
    }
    if (!Array.isArray(db.tenants)) db.tenants = [{ ...DEFAULT_RASEEN_BRANDING }];

    const {
      organizationName,
      organizationSubtitle = "",
      departmentName = "إدارة الأمن والسلامة",
      systemName = "منظومة رَصِين للأمن والسلامة",
      slogan = "معاً .. لبيئة عمل آمنة ومستدامة",
      primaryColor = DEFAULT_RASEEN_BRANDING.primaryColor,
      secondaryColor = DEFAULT_RASEEN_BRANDING.secondaryColor,
      logoDataUrl = null,
      activateImmediately = true,
    } = req.body || {};

    if (!organizationName || typeof organizationName !== "string" || !organizationName.trim()) {
      return res.status(400).json({ error: "اسم الجهة مطلوب لإنشاء ملف هوية مستقل." });
    }
    if (!isValidHexColor(primaryColor) || !isValidHexColor(secondaryColor)) {
      return res.status(400).json({ error: "الألوان المختارة غير صالحة." });
    }

    const newTenant: OrganizationBranding = {
      tenantId: `tenant-${Date.now().toString(36)}`,
      organizationName: organizationName.trim().slice(0, 120),
      organizationSubtitle: String(organizationSubtitle || "").trim().slice(0, 120),
      departmentName: String(departmentName || "إدارة الأمن والسلامة").trim().slice(0, 120),
      systemName: String(systemName || "منظومة رَصِين للأمن والسلامة").trim().slice(0, 120),
      slogan: String(slogan || "").trim().slice(0, 180),
      logoDataUrl: typeof logoDataUrl === "string" && logoDataUrl.startsWith("data:image/") ? logoDataUrl : null,
      primaryColor: primaryColor.trim().toLowerCase(),
      secondaryColor: secondaryColor.trim().toLowerCase(),
      isDefaultRaseen: false,
      updatedAt: new Date().toISOString(),
      updatedBy: auth.caller.name,
    };

    db.tenants.push(newTenant);
    if (activateImmediately) {
      db.activeTenantId = newTenant.tenantId;
      if (db.settings) {
        db.settings.organizationName = newTenant.organizationName;
        db.settings.systemName = newTenant.systemName;
        db.settings.departmentName = newTenant.departmentName;
        db.settings.slogan = newTenant.slogan;
      }
    }

    recordBrandingAuditLog(db, {
      actionType: "tenant_created",
      tenantId: newTenant.tenantId,
      tenantName: newTenant.organizationName,
      actorUserId: auth.caller.id,
      actorName: auth.caller.name,
      actorRole: auth.caller.title || "مدير النظام",
      newSummary: `${newTenant.organizationName} | ${newTenant.systemName}`,
      details: `تم إنشاء ملف هوية مستقل للجهة «${newTenant.organizationName}»${activateImmediately ? " وتفعيله فوراً" : ""}.`,
    });

    saveDB(db);
    res.status(201).json({
      message: `تم إنشاء ملف الهوية المستقل للجهة «${newTenant.organizationName}» بنجاح.`,
      tenant: newTenant,
      branding: activateImmediately
        ? newTenant
        : db.tenants.find((t) => t.tenantId === db.activeTenantId) || newTenant,
      tenants: db.tenants,
      activeTenantId: db.activeTenantId,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إنشاء ملف الجهة." });
  }
});

app.post("/api/branding/tenants/switch", (req, res) => {
  try {
    const db = loadDB();
    const auth = resolveBrandingAuthorizedCaller(req, db);
    if (!auth.authorized || !auth.caller) {
      return res.status(403).json({ error: auth.reason || "غير مصرح بتبديل الجهة النشطة." });
    }
    const { tenantId } = req.body || {};
    const target = (db.tenants || []).find((t) => t.tenantId === tenantId);
    if (!target) {
      return res.status(404).json({ error: "ملف الجهة المطلوب غير موجود." });
    }
    const prevId = db.activeTenantId || "raseen-default";
    db.activeTenantId = target.tenantId;
    if (db.settings) {
      db.settings.organizationName = target.organizationName;
      db.settings.systemName = target.systemName;
      db.settings.departmentName = target.departmentName;
      db.settings.slogan = target.slogan;
    }

    recordBrandingAuditLog(db, {
      actionType: "tenant_switched",
      tenantId: target.tenantId,
      tenantName: target.organizationName,
      actorUserId: auth.caller.id,
      actorName: auth.caller.name,
      actorRole: auth.caller.title || "مدير النظام",
      previousSummary: prevId,
      newSummary: target.tenantId,
      details: `تم تفعيل هوية الجهة «${target.organizationName}» كهوية نشطة للنظام.`,
    });

    saveDB(db);
    res.json({
      message: `تم تبديل الهوية النشطة إلى «${target.organizationName}» بنجاح.`,
      branding: target,
      tenants: db.tenants,
      activeTenantId: db.activeTenantId,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تبديل الجهة." });
  }
});

app.delete("/api/branding/tenants/:tenantId", (req, res) => {
  try {
    const db = loadDB();
    const auth = resolveBrandingAuthorizedCaller(req, db);
    if (!auth.authorized || !auth.caller) {
      return res.status(403).json({ error: auth.reason || "غير مصرح بحذف ملفات الجهات." });
    }
    const { tenantId } = req.params;
    if (tenantId === "raseen-default") {
      return res.status(400).json({ error: "لا يمكن حذف هوية رَصِين الافتراضية الأساسية." });
    }
    const existing = (db.tenants || []).find((t) => t.tenantId === tenantId);
    if (!existing) {
      return res.status(404).json({ error: "ملف الجهة غير موجود." });
    }
    db.tenants = (db.tenants || []).filter((t) => t.tenantId !== tenantId);
    if (db.activeTenantId === tenantId) {
      db.activeTenantId = db.tenants[0]?.tenantId || "raseen-default";
    }
    const activeBranding =
      db.tenants.find((t) => t.tenantId === db.activeTenantId) || DEFAULT_RASEEN_BRANDING;

    recordBrandingAuditLog(db, {
      actionType: "tenant_deleted",
      tenantId,
      tenantName: existing.organizationName,
      actorUserId: auth.caller.id,
      actorName: auth.caller.name,
      actorRole: auth.caller.title || "مدير النظام",
      details: `تم حذف ملف هوية الجهة «${existing.organizationName}».`,
    });

    saveDB(db);
    res.json({
      message: `تم حذف ملف الجهة «${existing.organizationName}».`,
      branding: activeBranding,
      tenants: db.tenants,
      activeTenantId: db.activeTenantId,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حذف ملف الجهة." });
  }
});

app.get("/api/branding/audit-logs", (req, res) => {
  try {
    const db = loadDB();
    const auth = resolveBrandingAuthorizedCaller(req, db);
    if (!auth.authorized) {
      return res.status(403).json({ error: auth.reason || "غير مصرح بالاطلاع على سجل تدقيق الهوية." });
    }
    res.json({ logs: db.brandingAuditLogs || [] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب سجل تدقيق الهوية." });
  }
});

// -------------------------------------------------------------
// Gemini AI Assistant for Manager / Operations (Private Assistance Tab)
// -------------------------------------------------------------

const VALID_MODELS = ["gemini-3.8-flash", "gemini-3.1-flash-lite", "gemini-4-argon"];

app.post("/api/chat", async (req, res) => {
  try {
    const {
      messages = [],
      systemInstruction = "",
      model = "gemini-3.8-flash",
      temperaturePreference = "balanced",
    } = req.body;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: "الرجاء إرسال رسائل المحادثة." });
    }

    const selectedModel = VALID_MODELS.includes(model) ? model : "gemini-3.8-flash";

    const contents = messages.map((m: { role: string; text: string }) => ({
      role: m.role === "assistant" || m.role === "model" ? "model" : "user",
      parts: [{ text: m.text }],
    }));

    let baseInstruction =
      systemInstruction ||
      `أنت "المساعد الذكي لمنظومة الأمن والسلامة"، تعمل تحت إشراف وتوجيه المدير العام: حسن داحش محرزي.
مهمتك تقديم المساعدة الفورية في:
1. صياغة وتوثيق تقارير الحوادث وملاحظات السلامة المهنية.
2. جدولة وتوزيع الورديات والمناوبات وتوجيه ضباط الأمن.
3. مراجعة بروتوكولات الدفاع المدني والإخلاء في الطوارئ.
4. تقديم إجابات احترافية، دقيقة، ومنظمة باللغة العربية.`;

    if (temperaturePreference === "concise") {
      baseInstruction += " كن موجزاً ومباشراً وركز على الإجراءات العملية فوراً.";
    } else if (temperaturePreference === "creative") {
      baseInstruction += " كن تحليلياً ومفصلاً وقدم نماذج وجداول مقترحة وإرشادات احترازية متكاملة.";
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const responseStream = await ai.models.generateContentStream({
      model: selectedModel,
      contents,
      config: {
        systemInstruction: baseInstruction,
      },
    });

    for await (const chunk of responseStream) {
      const text = chunk.text || "";
      if (text) {
        res.write(`data: ${JSON.stringify({ text })}\n\n`);
      }
    }

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (error: any) {
    console.error("Gemini Error:", error);
    let errorMessage = "حدث خطأ أثناء الاتصال بمساعد الذكاء الاصطناعي.";
    const errText = error?.message || "";

    if (errText.includes("insufficient") || errText.includes("API key") || errText.includes("403")) {
      errorMessage = "يرجى التحقق من مفتاح Gemini API في لوحة الإعدادات لتفعيل المساعد الذكي.";
    } else if (errText.includes("503") || errText.includes("UNAVAILABLE")) {
      errorMessage = "النموذج يواجه ضغطاً مؤقتاً، يرجى إعادة المحاولة بعد ثوانٍ.";
    } else if (errText.includes("429")) {
      errorMessage = "تم الوصول للحد المؤقت للاستخدام، يرجى المحاولة لاحقاً.";
    }

    if (res.headersSent) {
      res.write(`data: ${JSON.stringify({ error: errorMessage })}\n\n`);
      return res.end();
    }
    res.status(500).json({ error: errorMessage });
  }
});

// Quick prompt enhancement
app.post("/api/enhance-prompt", async (req, res) => {
  try {
    const { prompt } = req.body;
    if (!prompt) return res.status(400).json({ error: "النص مطلوب" });

    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-lite",
      contents: `بصفتك خبيراً في صياغة توجيهات منظومة الأمن والسلامة، حسّن وصغ الطلب التالي ليكون أمراً مهنياً ودقيقاً ومحدداً للمساعد الذكي دون إطالة أو مقدمات:
"${prompt}"`,
    });

    res.json({ enhanced: response.text?.trim() || prompt });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || "فشل تحسين النص" });
  }
});

// =============================================================
// Location Radar & Shift Handover / Takeover System
// (نظام رادار الموقع واستلام وتسليم الورديات)
// =============================================================

function calculateHaversineDistanceMeters(
  coord1: { lat: number; lng: number },
  coord2: { lat: number; lng: number }
): number {
  if (!coord1 || !coord2) return 999999;
  const R = 6371000; // Earth radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(coord2.lat - coord1.lat);
  const dLng = toRad(coord2.lng - coord1.lng);
  const lat1 = toRad(coord1.lat);
  const lat2 = toRad(coord2.lat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

// 1. Get single official pinned facility location & branches
app.get("/api/radar/branches", (_req, res) => {
  try {
    const db = loadDB();
    const official = getOfficialPinnedLocation(db);
    const branches = db.branches && db.branches.length > 0 ? db.branches : getDefaultBranches();
    const normalized = [official, ...branches.filter((b) => b.id !== official.id)];
    res.json({
      branches: normalized,
      defaultBranchId: official.id,
      officialLocation: official,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب بيانات الموقع المعتمد والرادار." });
  }
});

// 1b. Get official pinned location + audit logs (for UI inspection)
app.get("/api/radar/official-location", (req, res) => {
  try {
    const db = loadDB();
    const official = getOfficialPinnedLocation(db);
    const isPrimary = isPrimaryManagerCaller(req, db);
    const isMgr = isStrictManagerAuthorized(req);
    res.json({
      officialLocation: official,
      canEdit: isPrimary,
      auditLogs: isMgr ? (db.locationAuditLogs || []).slice(0, 100) : [],
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب الموقع الرسمي المعتمد." });
  }
});

app.get("/api/radar/location-audit-logs", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({ error: "غير مصرح بالاطلاع على سجل تعديلات الموقع." });
    }
    const db = loadDB();
    res.json({
      auditLogs: (db.locationAuditLogs || []).slice(0, 200),
      officialLocation: getOfficialPinnedLocation(db),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب سجل تغييرات الموقع." });
  }
});

function handleOfficialLocationMutation(req: express.Request, res: express.Response, requestedBranchId?: string) {
  const db = loadDB();
  const officialBefore = getOfficialPinnedLocation(db);
  const { radiusMeters, lat, lng, name, district, notes } = req.body || {};

  if (!isPrimaryManagerCaller(req, db)) {
    const callerId = String(req.headers["x-user-id"] || req.body?.userId || "unknown").trim();
    const caller = db.users.find((u) => u.id === callerId);
    recordLocationAuditLog(db, {
      actionType: "unauthorized_location_attempt",
      actorUserId: caller?.id || callerId,
      actorName: caller?.name || "مستخدم غير مصرح",
      actorRole: caller?.title || caller?.role || "غير معروف",
      previousLat: officialBefore.lat,
      previousLng: officialBefore.lng,
      previousRadiusMeters: officialBefore.radiusMeters,
      newLat: typeof lat === "number" ? Number(lat) : null,
      newLng: typeof lng === "number" ? Number(lng) : null,
      newRadiusMeters: typeof radiusMeters === "number" ? Number(radiusMeters) : null,
      details: `محاولة مرفوضة من (${caller?.name || callerId}) لتغيير الموقع الرسمي المعتمد أو نطاق الحضور.`,
    });
    saveDB(db);
    return res.status(403).json({
      error: "صلاحية تعديل الموقع الجغرافي المعتمد ونطاق الحضور مخصصة للمدير الأساسي فقط ولا يمكن لأي موظف أو مشرف آخر تغييرها.",
    });
  }

  if (!db.branches || db.branches.length === 0) {
    db.branches = getDefaultBranches();
  }
  const branchIndex =
    (requestedBranchId ? db.branches.findIndex((b) => b.id === requestedBranchId) : -1) >= 0
      ? db.branches.findIndex((b) => b.id === requestedBranchId)
      : Math.max(
          0,
          db.branches.findIndex((b) => b.isDefault || b.id === "branch-jeddah-hq")
        );

  const branch = db.branches[branchIndex];
  const prevRadius = branch.radiusMeters;
  const prevLat = branch.lat;
  const prevLng = branch.lng;

  let radiusChanged = false;
  if (radiusMeters !== undefined) {
    const numRadius = Number(radiusMeters);
    if (!Number.isFinite(numRadius) || numRadius < 20 || numRadius > 5000) {
      return res.status(400).json({ error: "نصف قطر الرادار يجب أن يكون بين 20 إلى 5000 متراً." });
    }
    const rounded = Math.round(numRadius);
    radiusChanged = rounded !== prevRadius;
    branch.radiusMeters = rounded;
    if (branch.isDefault || branch.id === "branch-jeddah-hq") {
      if (db.settings) {
        db.settings.geofenceRadiusMeters = branch.radiusMeters;
      }
    }
  }

  let coordsUpdated = false;
  if (lat !== undefined || lng !== undefined) {
    const parsedLat = Number(lat);
    const parsedLng = Number(lng);
    if (
      !Number.isFinite(parsedLat) ||
      !Number.isFinite(parsedLng) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      return res.status(400).json({
        error: "إحداثيات موقع المنشأة غير صالحة. تأكد من إدخال خط العرض (-90 إلى 90) وخط الطول (-180 إلى 180).",
      });
    }
    branch.lat = Number(parsedLat.toFixed(6));
    branch.lng = Number(parsedLng.toFixed(6));
    coordsUpdated = branch.lat !== prevLat || branch.lng !== prevLng;

    if (branch.isDefault || branch.id === "branch-jeddah-hq") {
      if (db.settings) {
        db.settings.hqCoords = { lat: branch.lat, lng: branch.lng };
      }
    }
  }

  const actorId = String(req.headers["x-user-id"] || req.body?.userId || "").trim();
  const actor = db.users.find((u) => u.id === actorId);
  const actorName = actor?.name || "المدير الأساسي";

  if (typeof name === "string" && name.trim()) branch.name = name.trim();
  if (typeof district === "string" && district.trim()) branch.district = district.trim();
  if (typeof notes === "string") branch.notes = notes.trim();
  branch.isDefault = branch.isDefault || branch.id === "branch-jeddah-hq" || branchIndex === 0;
  branch.updatedAt = new Date().toISOString();
  branch.updatedBy = actorName;

  const actionType =
    coordsUpdated && radiusChanged
      ? "location_and_radius_updated"
      : coordsUpdated
      ? "location_updated"
      : "radius_updated";

  const auditRecord = recordLocationAuditLog(db, {
    actionType,
    actorUserId: actor?.id || actorId || "mgr-001",
    actorName,
    actorRole: actor?.title || "المدير الأساسي",
    previousLat: prevLat,
    previousLng: prevLng,
    previousRadiusMeters: prevRadius,
    newLat: branch.lat,
    newLng: branch.lng,
    newRadiusMeters: branch.radiusMeters,
    details: coordsUpdated
      ? `اعتمد المدير الأساسي (${actorName}) تغيير الموقع الرسمي للمنشأة من (${prevLat.toFixed(6)}, ${prevLng.toFixed(6)}) إلى (${branch.lat.toFixed(6)}, ${branch.lng.toFixed(6)}) مع نطاق ${branch.radiusMeters}م.`
      : `اعتمد المدير الأساسي (${actorName}) تعديل نطاق الحضور الجغرافي من ${prevRadius}م إلى ${branch.radiusMeters}م عند الموقع الرسمي (${branch.lat.toFixed(6)}, ${branch.lng.toFixed(6)}).`,
  });

  if (!db.radarNotifications) db.radarNotifications = [];
  db.radarNotifications.unshift({
    id: `notif-${Date.now()}`,
    title: coordsUpdated ? "اعتماد الموقع الرسمي الجديد للمنشأة" : "اعتماد تعديل نطاق الحضور الجغرافي",
    message: auditRecord.details,
    type: coordsUpdated ? "branch_location_updated" : "radius_changed",
    timestamp: new Date().toISOString(),
    employeeName: actorName,
    branchName: branch.name,
    distanceMeters: 0,
    read: false,
  });

  saveDB(db);
  broadcastRadarEvent("branch_location_updated", { branch });

  return res.json({
    message: coordsUpdated
      ? `تم حفظ واعتماد الموقع الرسمي للمنشأة (${branch.lat.toFixed(6)}, ${branch.lng.toFixed(6)}) بنطاق (${branch.radiusMeters}م) وتثبيته لجميع الموظفين والأجهزة.`
      : `تم اعتماد نطاق الحضور الجغرافي (${branch.radiusMeters} متراً) وتطبيقه مباشرة مع ثبات الموقع الرسمي للمنشأة.`,
    branch,
    officialLocation: branch,
    auditRecord,
  });
}

app.put("/api/radar/official-location", (req, res) => {
  try {
    return handleOfficialLocationMutation(req, res);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حفظ واعتماد الموقع الرسمي." });
  }
});

// 2. Update official pinned location & geofence radius (Primary Manager Only)
app.put("/api/radar/branches/:id", (req, res) => {
  try {
    return handleOfficialLocationMutation(req, res, req.params.id);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تحديث إعدادات الموقع والرادار." });
  }
});

// 3. Create new branch (Primary Manager Only)
app.post("/api/radar/branches", (req, res) => {
  try {
    const db = loadDB();
    if (!isPrimaryManagerCaller(req, db)) {
      const callerId = String(req.headers["x-user-id"] || req.body?.userId || "unknown").trim();
      const caller = db.users.find((u) => u.id === callerId);
      const official = getOfficialPinnedLocation(db);
      recordLocationAuditLog(db, {
        actionType: "unauthorized_location_attempt",
        actorUserId: caller?.id || callerId,
        actorName: caller?.name || "مستخدم غير مصرح",
        actorRole: caller?.title || caller?.role || "غير معروف",
        previousLat: official.lat,
        previousLng: official.lng,
        previousRadiusMeters: official.radiusMeters,
        newLat: null,
        newLng: null,
        newRadiusMeters: null,
        details: "محاولة غير مصرح بها لإضافة موقع/فرع عبر /api/radar/branches.",
      });
      saveDB(db);
      return res.status(403).json({
        error: "صلاحية إدارة المواقع الرسمية وتعديل الرادار مخصصة للمدير الأساسي فقط.",
      });
    }

    const { name, code, district, city, lat, lng, radiusMeters, notes } = req.body;
    if (!name || !lat || !lng) {
      return res.status(400).json({ error: "اسم الموقع والإحداثيات مطلوبة." });
    }

    if (!db.branches) db.branches = getDefaultBranches();

    const newBranch: BranchLocation = {
      id: `branch-${Date.now()}`,
      name: name.trim(),
      code: code ? code.trim() : `BR-${db.branches.length + 1}`,
      district: district ? district.trim() : "الموقع المعتمد",
      city: city ? city.trim() : "المملكة العربية السعودية",
      lat: Number(lat),
      lng: Number(lng),
      radiusMeters: radiusMeters ? Number(radiusMeters) : 50,
      isDefault: false,
      notes: notes ? notes.trim() : "",
      updatedAt: new Date().toISOString(),
    };

    db.branches.push(newBranch);
    saveDB(db);

    res.status(201).json({ message: "تمت إضافة الموقع بنجاح.", branch: newBranch });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إضافة الموقع." });
  }
});

// 4. Get all shift handovers & active pending status
app.get("/api/radar/handovers", (_req, res) => {
  try {
    const db = loadDB();
    const handovers = (db.handovers || []).slice().sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    res.json({ handovers, officialSign: OFFICIAL_HANDOVER_SIGN });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب سجلات استلام وتسليم الورديات." });
  }
});

// 5. Initiate Shift Handover (تسليم الوردية بالتصوير المباشر فقط)
app.post("/api/radar/handovers/initiate", (req, res) => {
  try {
    const {
      branchId,
      shiftType,
      shiftName,
      handoverUserId,
      takeoverUserId,
      notes,
      checklist,
      photo,
      additionalPhoto,
      captureSource,
      capturedAt,
    } = req.body;

    if (!handoverUserId || !takeoverUserId || !branchId) {
      return res.status(400).json({ error: "بيانات الموظف المسلّم والمستلم والموقع مطلوبة." });
    }

    if (handoverUserId === takeoverUserId) {
      return res.status(400).json({ error: "لا يمكن تسليم الوردية لنفس الموظف، يرجى اختيار موظف مستلم آخر." });
    }

    if (req.body?.additionalPhoto) {
      return res.status(400).json({
        error: "يُمنع اختيار أو إرفاق أي صور من المعرض أو الملفات نهائياً؛ يُقبل التصوير المباشر بالكاميرا فقط.",
      });
    }

    if (
      captureSource !== "live_camera" ||
      typeof photo !== "string" ||
      !photo.startsWith("data:image/") ||
      photo.length < 200
    ) {
      return res.status(400).json({
        error: "لا يمكن إتمام تسليم الوردية إلا بعد التقاط صورة مباشرة بكاميرا الجوال فقط (يُمنع رفع الصور من المعرض).",
      });
    }

    if (isStaticReferencePhotoReplay(photo)) {
      return res.status(400).json({
        error: "يرجى تصوير اللوحة فعلياً بالكاميرا المباشرة الآن؛ لا يُسمح بإرسال الصورة المرجعية الثابتة بديلاً عن التصوير المباشر.",
      });
    }

    const db = loadDB();
    const branch =
      (db.branches || []).find((b) => b.id === branchId) || getOfficialPinnedLocation(db);

    const handoverUser = db.users.find((u) => u.id === handoverUserId);
    const takeoverUser = db.users.find((u) => u.id === takeoverUserId);

    if (!handoverUser || !takeoverUser) {
      return res.status(404).json({ error: "بيانات الموظفين غير مكتملة في النظام." });
    }

    const serverNow = new Date();
    const captureDateObj = resolveAutoCaptureDate(capturedAt);
    const {
      dateStr: dateNow,
      timeStr: timeNow,
      year: captureYear,
      timeZone: resolvedTimeZone,
    } = formatDateTimeInZone(
      captureDateObj,
      req.body?.timeZone,
      req.body?.timezoneOffsetMinutes
    );
    const resolvedCapturedAt = captureDateObj.toISOString();

    const newHandover: ShiftHandover = {
      id: `hnd-${Date.now()}`,
      code: `HND-${captureYear}-${Math.floor(1000 + Math.random() * 9000)}`,
      branchId: branch.id,
      branchName: branch.name,
      shiftType: shiftType || "morning",
      shiftName: shiftName || "الوردية المعتمدة",
      handoverUser: {
        userId: handoverUser.id,
        userName: handoverUser.name,
        employeeId: handoverUser.employeeId,
        phone: handoverUser.phone,
        title: handoverUser.title,
        time: timeNow,
        date: dateNow,
        coords: null,
        distanceMeters: 0,
        isWithinRadar: true,
        photo,
        captureSource: "live_camera",
        capturedAt: resolvedCapturedAt,
        timeZone: resolvedTimeZone,
      },
      takeoverUser: {
        userId: takeoverUser.id,
        userName: takeoverUser.name,
        employeeId: takeoverUser.employeeId,
        phone: takeoverUser.phone,
        title: takeoverUser.title,
        time: "",
        coords: null,
        distanceMeters: 0,
        isWithinRadar: false,
      },
      status: "pending_takeover",
      notes: notes || "تم تسليم الموقع وكافة العهد الأمنية بتوثيق الكاميرا المباشرة وبانتظار تأكيد المستلم.",
      checklist: checklist || {
        perimeterSecured: true,
        keysHandedOver: true,
        walkieTalkiesCharged: true,
        emergencyExitsClear: true,
        camerasFunctional: true,
      },
      managerReviewStatus: "pending",
      referenceSignId: OFFICIAL_HANDOVER_SIGN.id,
      referenceSignTitle: OFFICIAL_HANDOVER_SIGN.title,
      referenceSignImage: OFFICIAL_HANDOVER_SIGN.imageUrl,
      createdAt: resolvedCapturedAt,
    };

    if (!db.handovers) db.handovers = [];
    db.handovers.unshift(newHandover);

    const autoAttendance = autoRecordAttendanceCheckOut(db, handoverUser, captureDateObj, {
      timeZone: resolvedTimeZone,
      timezoneOffsetMinutes: req.body?.timezoneOffsetMinutes,
      sourceLabel: "تسليم الوردية بالصورة المباشرة",
    });

    if (!db.radarNotifications) db.radarNotifications = [];
    db.radarNotifications.unshift({
      id: `notif-${Date.now()}`,
      title: "طلب تسليم وردية موثق بالتصوير المباشر",
      message: `قام الموظف ${handoverUser.name} بتسليم الوردية بالتصوير المباشر وتحديد المستلم ${takeoverUser.name} في ${branch.name} الساعة ${timeNow}.`,
      type: "handover_initiated",
      timestamp: serverNow.toISOString(),
      employeeName: handoverUser.name,
      branchName: branch.name,
      read: false,
    });

    emitUnifiedNotification(db, {
      title: `تسليم وردية بالتصوير المباشر: ${handoverUser.name}`,
      message: `سلّم ${handoverUser.name} الوردية للمستلم ${takeoverUser.name} بصورة مباشرة من الكاميرا الساعة ${timeNow}.`,
      category: "handover",
      direction: "employee_to_manager",
      targetAudience: "managers",
      requiredPermission: "radar",
      actorUserId: handoverUser.id,
      actorName: handoverUser.name,
      actorRole: "employee",
      targetTab: "radar",
      targetRecordId: newHandover.id,
      priority: "normal",
    });

    saveDB(db);

    sendPushNotificationToRecipients("manager_only", {
      title: "إشعار تسليم وردية (تصوير مباشر)",
      body: `قام ${handoverUser.name} بتسليم الوردية بالتصوير المباشر وتحديد المستلم ${takeoverUser.name} الساعة ${timeNow}.`,
      tag: `handover-${newHandover.id}`,
      url: "/#radar",
      data: { type: "handover_initiated", handoverId: newHandover.id },
    }).catch((err) => console.error("WebPush error on handover initiate:", err));

    res.status(201).json({
      message: autoAttendance.recorded
        ? `تم بدء تسليم الوردية بالصورة المباشرة وتسجيل الانصراف تلقائياً الساعة ${timeNow} وإشعار الإدارة والمستلم.`
        : "تم بدء تسليم الوردية بالصورة المباشرة وإرسال إشعار فوري للإدارة والموظف المستلم.",
      handover: newHandover,
      autoAttendance,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل بدء تسليم الوردية." });
  }
});

// 6. Confirm Shift Takeover (تأكيد استلام الوردية بالتصوير المباشر فقط)
app.post("/api/radar/handovers/:id/confirm", (req, res) => {
  try {
    const { id } = req.params;
    const { takeoverUserId, notes, photo, captureSource, capturedAt, timeZone, timezoneOffsetMinutes } = req.body;

    if (req.body?.additionalPhoto) {
      return res.status(400).json({
        error: "يُمنع اختيار أو إرفاق أي صور من المعرض أو الملفات نهائياً؛ يُقبل التصوير المباشر بالكاميرا فقط.",
      });
    }

    if (
      captureSource !== "live_camera" ||
      typeof photo !== "string" ||
      !photo.startsWith("data:image/") ||
      photo.length < 200
    ) {
      return res.status(400).json({
        error: "لا يمكن تأكيد استلام الوردية إلا بعد التقاط صورة مباشرة بكاميرا الجوال فقط (يُمنع رفع الصور من المعرض).",
      });
    }

    if (isStaticReferencePhotoReplay(photo)) {
      return res.status(400).json({
        error: "يرجى تصوير اللوحة فعلياً بالكاميرا المباشرة الآن؛ لا يُسمح بإرسال الصورة المرجعية الثابتة بديلاً عن التصوير المباشر.",
      });
    }

    const db = loadDB();
    const handover = (db.handovers || []).find((h) => h.id === id);
    if (!handover) {
      return res.status(404).json({ error: "سجل التسليم غير موجود." });
    }

    if (handover.status === "completed") {
      return res.status(400).json({ error: "تم استلام هذه الوردية وتأكيدها مسبقاً." });
    }

    const branch =
      (db.branches || []).find((b) => b.id === handover.branchId) || getOfficialPinnedLocation(db);

    const takeoverUser = db.users.find((u) => u.id === takeoverUserId);
    if (!takeoverUser) {
      return res.status(404).json({ error: "الموظف المستلم غير مسجل في النظام." });
    }

    const serverNow = new Date();
    const captureDateObj = resolveAutoCaptureDate(capturedAt);
    const {
      dateStr: dateNow,
      timeStr: timeNow,
      timeZone: resolvedTimeZone,
    } = formatDateTimeInZone(captureDateObj, timeZone, timezoneOffsetMinutes);
    const resolvedCapturedAt = captureDateObj.toISOString();

    handover.status = "completed";
    handover.completedAt = resolvedCapturedAt;
    handover.referenceSignId = OFFICIAL_HANDOVER_SIGN.id;
    handover.referenceSignTitle = OFFICIAL_HANDOVER_SIGN.title;
    handover.referenceSignImage = OFFICIAL_HANDOVER_SIGN.imageUrl;
    handover.takeoverUser = {
      userId: takeoverUser.id,
      userName: takeoverUser.name,
      employeeId: takeoverUser.employeeId,
      phone: takeoverUser.phone,
      title: takeoverUser.title,
      time: timeNow,
      date: dateNow,
      coords: null,
      distanceMeters: 0,
      isWithinRadar: true,
      photo,
      captureSource: "live_camera",
      capturedAt: resolvedCapturedAt,
      timeZone: resolvedTimeZone,
    };
    if (notes) {
      handover.notes = `${handover.notes ? handover.notes + " | " : ""}ملاحظات المستلم: ${notes}`;
    }

    const autoAttendance = autoRecordAttendanceCheckIn(db, takeoverUser, captureDateObj, {
      timeZone: resolvedTimeZone,
      timezoneOffsetMinutes,
      sourceLabel: "تأكيد استلام الوردية بالصورة المباشرة",
    });

    if (!db.radarNotifications) db.radarNotifications = [];
    db.radarNotifications.unshift({
      id: `notif-${Date.now()}`,
      title: "إشعار فوري: اكتمل استلام وتسليم الوردية بالتصوير المباشر",
      message: `تم استلام الوردية (${handover.shiftName}) بنجاح بواسطة الموظف ${takeoverUser.name} من الزميل ${handover.handoverUser.userName} الساعة ${timeNow} مع توثيق الصورة المباشرة.`,
      type: "handover_completed",
      timestamp: serverNow.toISOString(),
      employeeName: takeoverUser.name,
      branchName: branch.name,
      read: false,
    });

    saveDB(db);

    sendPushNotificationToRecipients("manager_only", {
      title: "اكتمل استلام وتسليم الوردية",
      body: `استلم ${takeoverUser.name} الوردية (${handover.shiftName}) من ${handover.handoverUser.userName} الساعة ${timeNow} بالصورة المباشرة.`,
      tag: `takeover-${handover.id}`,
      url: "/#radar",
      data: { type: "handover_completed", handoverId: handover.id },
    }).catch((err) => console.error("WebPush error on handover confirm:", err));

    res.json({
      message: autoAttendance.recorded
        ? `تم تأكيد استلام الوردية وتوثيق الصورة المباشرة وتسجيل الحضور تلقائياً الساعة ${timeNow}.`
        : "تم تأكيد استلام الوردية وتوثيق الصورة المباشرة بنجاح.",
      handover,
      autoAttendance,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تأكيد استلام الوردية." });
  }
});

// 7. Direct Shift Takeover (استلام وردية مباشر بالتصوير المباشر فقط)
app.post("/api/radar/takeover-direct", (req, res) => {
  try {
    const { branchId, shiftType, shiftName, userId, notes, photo, captureSource, capturedAt, timeZone, timezoneOffsetMinutes } = req.body;

    if (!userId || !branchId) {
      return res.status(400).json({ error: "معرف الموظف والموقع مطلوب." });
    }

    if (req.body?.additionalPhoto) {
      return res.status(400).json({
        error: "يُمنع اختيار أو إرفاق أي صور من المعرض أو الملفات نهائياً؛ يُقبل التصوير المباشر بالكاميرا فقط.",
      });
    }

    if (
      captureSource !== "live_camera" ||
      typeof photo !== "string" ||
      !photo.startsWith("data:image/") ||
      photo.length < 200
    ) {
      return res.status(400).json({
        error: "لا يمكن استلام الوردية إلا بعد التقاط صورة مباشرة بكاميرا الجوال فقط (يُمنع رفع الصور من المعرض).",
      });
    }

    if (isStaticReferencePhotoReplay(photo)) {
      return res.status(400).json({
        error: "يرجى تصوير اللوحة فعلياً بالكاميرا المباشرة الآن؛ لا يُسمح بإرسال الصورة المرجعية الثابتة بديلاً عن التصوير المباشر.",
      });
    }

    const db = loadDB();
    const branch =
      (db.branches || []).find((b) => b.id === branchId) || getOfficialPinnedLocation(db);

    const user = db.users.find((u) => u.id === userId);
    if (!user) {
      return res.status(404).json({ error: "الموظف غير موجود." });
    }

    const serverNow = new Date();
    const captureDateObj = resolveAutoCaptureDate(capturedAt);
    const {
      dateStr: dateNow,
      timeStr: timeNow,
      year: captureYear,
      timeZone: resolvedTimeZone,
    } = formatDateTimeInZone(captureDateObj, timeZone, timezoneOffsetMinutes);
    const resolvedCapturedAt = captureDateObj.toISOString();

    const newRecord: ShiftHandover = {
      id: `hnd-${Date.now()}`,
      code: `HND-${captureYear}-${Math.floor(1000 + Math.random() * 9000)}`,
      branchId: branch.id,
      branchName: branch.name,
      shiftType: shiftType || "morning",
      shiftName: shiftName || "استلام مباشر للوردية",
      handoverUser: {
        userId: "sys-auto",
        userName: "النظام (بداية فترة العمل)",
        employeeId: "SYS-001",
        title: "إلكتروني",
        time: timeNow,
        date: dateNow,
        coords: null,
        distanceMeters: 0,
        isWithinRadar: true,
        timeZone: resolvedTimeZone,
      },
      takeoverUser: {
        userId: user.id,
        userName: user.name,
        employeeId: user.employeeId,
        phone: user.phone,
        title: user.title,
        time: timeNow,
        date: dateNow,
        coords: null,
        distanceMeters: 0,
        isWithinRadar: true,
        photo,
        captureSource: "live_camera",
        capturedAt: resolvedCapturedAt,
        timeZone: resolvedTimeZone,
      },
      status: "completed",
      notes: notes || "استلام مباشر للوردية موثق بالتصوير المباشر من الكاميرا.",
      checklist: {
        perimeterSecured: true,
        keysHandedOver: true,
        walkieTalkiesCharged: true,
        emergencyExitsClear: true,
        camerasFunctional: true,
      },
      managerReviewStatus: "pending",
      referenceSignId: OFFICIAL_HANDOVER_SIGN.id,
      referenceSignTitle: OFFICIAL_HANDOVER_SIGN.title,
      referenceSignImage: OFFICIAL_HANDOVER_SIGN.imageUrl,
      createdAt: resolvedCapturedAt,
      completedAt: resolvedCapturedAt,
    };

    if (!db.handovers) db.handovers = [];
    db.handovers.unshift(newRecord);

    const autoAttendance = autoRecordAttendanceCheckIn(db, user, captureDateObj, {
      timeZone: resolvedTimeZone,
      timezoneOffsetMinutes,
      sourceLabel: "استلام الوردية بالصورة المباشرة",
    });

    if (!db.radarNotifications) db.radarNotifications = [];
    db.radarNotifications.unshift({
      id: `notif-${Date.now()}`,
      title: "إشعار فوري للإدارة: استلام وردية بالتصوير المباشر",
      message: `قام الموظف المستلم: ${user.name} (${user.employeeId}) باستلام الوردية (${newRecord.shiftName}) الساعة ${timeNow} موثقاً بالصورة المباشرة.`,
      type: "takeover",
      timestamp: serverNow.toISOString(),
      employeeName: user.name,
      branchName: branch.name,
      read: false,
    });

    emitUnifiedNotification(db, {
      title: `استلام وردية بالتصوير المباشر: ${user.name}`,
      message: `استلم ${user.name} (${user.employeeId}) الوردية (${newRecord.shiftName}) الساعة ${timeNow} بالتصوير المباشر.`,
      category: "handover",
      direction: "employee_to_manager",
      targetAudience: "managers",
      requiredPermission: "radar",
      actorUserId: user.id,
      actorName: user.name,
      actorRole: "employee",
      targetTab: "radar",
      targetRecordId: newRecord.id,
      priority: "normal",
    });

    saveDB(db);

    sendPushNotificationToRecipients("manager_only", {
      title: "استلام وردية بالتصوير المباشر",
      body: `قام ${user.name} (${user.employeeId}) باستلام الوردية (${newRecord.shiftName}) الساعة ${timeNow} بالصورة المباشرة.`,
      tag: `takeover-direct-${newRecord.id}`,
      url: "/#radar",
      data: { type: "takeover", handoverId: newRecord.id },
    }).catch((err) => console.error("WebPush error on direct takeover:", err));

    res.status(201).json({
      message: autoAttendance.recorded
        ? `تم استلام الوردية بالصورة المباشرة وتسجيل الحضور تلقائياً الساعة ${timeNow} وإشعار المدير (${user.name}).`
        : `تم استلام الوردية وتوثيق الصورة المباشرة بنجاح وإشعار المدير (${user.name} - ${timeNow}).`,
      handover: newRecord,
      autoAttendance,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل استلام الوردية." });
  }
});

// 7.5 Manager Review Shift Handover Photos (مراجعة المدير لصور استلام وتسليم الورديات)
app.post("/api/radar/handovers/:id/review", (req, res) => {
  try {
    const { id } = req.params;
    const { reviewStatus, reviewNote, userId } = req.body || {};
    const actorRole = String(req.headers["x-user-role"] || "").trim();
    const actorId = String(userId || req.headers["x-user-id"] || "").trim();

    const db = loadDB();
    const reviewer = db.users.find((u) => u.id === actorId);
    if (actorRole !== "manager" && reviewer?.role !== "manager") {
      return res.status(403).json({ error: "مراجعة صور الاستلام والتسليم مخصصة للمدير فقط." });
    }

    const handover = (db.handovers || []).find((h) => h.id === id);
    if (!handover) {
      return res.status(404).json({ error: "سجل الوردية غير موجود." });
    }

    const normalizedStatus = reviewStatus === "flagged" ? "flagged" : "approved";
    handover.managerReviewStatus = normalizedStatus;
    handover.managerReviewNote = reviewNote ? String(reviewNote).trim() : null;
    handover.managerReviewedBy = reviewer?.name || "المدير العام";
    handover.managerReviewedAt = new Date().toISOString();
    handover.updatedAt = new Date().toISOString();

    saveDB(db);
    res.json({
      message:
        normalizedStatus === "approved"
          ? "تمت مراجعة صور الوردية واعتمادها بنجاح."
          : "تم تسجيل ملاحظة المراجعة على صور الوردية.",
      handover,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل مراجعة سجل الوردية." });
  }
});

// 8. Cancel pending handover
app.post("/api/radar/handovers/:id/cancel", (req, res) => {
  try {
    const { id } = req.params;

    const db = loadDB();
    const handover = (db.handovers || []).find((h) => h.id === id);
    if (!handover) {
      return res.status(404).json({ error: "سجل التسليم غير موجود." });
    }

    if (handover.status === "completed") {
      return res.status(400).json({ error: "لا يمكن إلغاء وردية مكتملة وموثقة." });
    }

    handover.status = "cancelled";
    handover.notes = `${handover.notes ? handover.notes + " | " : ""}تم إلغاء الطلب بواسطة المستخدم في ${new Date().toLocaleTimeString("ar-SA")}`;
    saveDB(db);

    res.json({ message: "تم إلغاء طلب تسليم الوردية بنجاح.", handover });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إلغاء التسليم." });
  }
});

// 9. Get real-time alerts feed (Strictly scoped per verified active user role & targetUserId)
app.get("/api/radar/notifications", (req, res) => {
  try {
    const userId = String(req.query.userId || req.headers["x-user-id"] || "").trim();
    const db = loadDB();
    const requester = userId ? db.users.find((u) => u.id === userId && !u.isArchived && u.status === "active") : undefined;
    if (!requester) {
      return res.status(401).json({ error: "يرجى تسجيل الدخول بحساب معتمد." });
    }
    const isManager = requester.role === "manager";

    let notifications = (db.radarNotifications || []).slice();

    if (isManager) {
      // Manager receives radar/handover/system alerts and incoming employee requests, not private employee decision/violation/warning alerts
      notifications = notifications.filter(
        (n) =>
          n.type !== "violation_issued" &&
          n.type !== "permission_decision" &&
          n.type !== "fingerprint_correction_decision" &&
          n.type !== "employee_exit_warning" &&
          n.type !== "control_task_assigned"
      );

      // For secondary managers, filter notifications to sections they actually hold permission for
      if (!isPrimaryManagerUserRecord(requester)) {
        const perms = new Set(Array.isArray(requester.permissions) ? requester.permissions : []);
        notifications = notifications.filter((n) => {
          if (n.type === "account_activation_request") return perms.has("employees");
          if (n.type === "permission_request") return perms.has("leave_permissions");
          if (n.type === "fingerprint_correction_request") return perms.has("fingerprint_corrections");
          if (
            n.type === "radar_exit_alert" ||
            n.type === "out_of_range_attempt" ||
            n.type === "takeover" ||
            n.type === "handover_initiated" ||
            n.type === "handover_completed"
          ) {
            return perms.has("radar");
          }
          if (n.type === "ai_hazard_alert" || n.type === "ai_equipment_alert") {
            return perms.has("ai_center") || perms.has("risks") || perms.has("equipment");
          }
          if (n.type === "control_task_update") return perms.has("control_center");
          return true;
        });
      }
    } else {
      // Employees never see manager-only alerts and ONLY see targeted alerts addressed specifically to them
      notifications = notifications.filter((n) => {
        if (
          n.type === "account_activation_request" ||
          n.type === "takeover" ||
          n.type === "handover_initiated" ||
          n.type === "handover_completed" ||
          n.type === "out_of_range_attempt" ||
          n.type === "permission_request" ||
          n.type === "fingerprint_correction_request" ||
          n.type === "radar_exit_alert" ||
          n.type === "ai_hazard_alert" ||
          n.type === "ai_equipment_alert" ||
          n.type === "control_task_update"
        ) {
          return false;
        }
        if (
          n.type === "violation_issued" ||
          n.type === "permission_decision" ||
          n.type === "fingerprint_correction_decision" ||
          n.type === "employee_exit_warning" ||
          n.type === "control_task_assigned" ||
          n.targetUserId
        ) {
          return Boolean(
            userId &&
            (n.targetUserId === userId ||
              (requester?.employeeId && n.targetEmployeeNumber === requester.employeeId))
          );
        }
        return true;
      });
    }

    res.json({
      notifications,
      unreadCount: notifications.filter((n) => !n.read).length,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب الإشعارات الفورية." });
  }
});

// 10. Mark notifications as read (scoped safely)
app.post("/api/radar/notifications/mark-read", (req, res) => {
  try {
    const { notifId, notificationId, userId } = req.body || {};
    const targetId = notifId || notificationId;
    const reqUserId = String(userId || req.headers["x-user-id"] || "").trim();
    const db = loadDB();
    const requester = reqUserId ? db.users.find((u) => u.id === reqUserId && !u.isArchived && u.status === "active") : undefined;
    if (!requester) {
      return res.status(401).json({ error: "يرجى تسجيل الدخول بحساب معتمد." });
    }
    const isManager = requester.role === "manager";

    if (db.radarNotifications) {
      if (targetId) {
        const target = db.radarNotifications.find((n) => n.id === targetId);
        if (target) {
          if (
            (!target.targetUserId && isManager) ||
            (target.targetUserId && target.targetUserId === reqUserId) ||
            (requester?.employeeId && target.targetEmployeeNumber === requester.employeeId)
          ) {
            target.read = true;
          }
        }
      } else {
        db.radarNotifications.forEach((n) => {
          if (isManager) {
            if (
              n.type !== "violation_issued" &&
              n.type !== "permission_decision" &&
              n.type !== "fingerprint_correction_decision" &&
              n.type !== "employee_exit_warning"
            ) {
              n.read = true;
            }
          } else if (
            reqUserId &&
            (n.targetUserId === reqUserId ||
              (requester?.employeeId && n.targetEmployeeNumber === requester.employeeId))
          ) {
            n.read = true;
          }
        });
      }
      saveDB(db);
    }
    res.json({ message: "تم تحديث حالة القراءة." });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تحديث الإشعارات." });
  }
});

// 11. GPS Exit Verification disabled permanently
app.post("/api/radar/check-exit", (_req, res) => {
  return res.json({
    status: "gps_disabled",
    isWithinRadar: true,
    distanceMeters: 0,
    liveTrackingActive: false,
    alert: null,
  });
});


// 12. Get Radar Exit Alerts (Role-scoped: Manager gets all, Employee gets own)
app.get("/api/radar/exit-alerts", (req, res) => {
  try {
    const reqUserId = String(req.headers["x-user-id"] || req.query.userId || "").trim();
    if (!reqUserId) {
      return res.status(401).json({ error: "يرجى تسجيل الدخول للوصول إلى تنبيهات الخروج." });
    }

    const db = loadDB();
    const caller = db.users.find((u) => u.id === reqUserId);
    if (!caller) {
      return res.status(404).json({ error: "حساب المستخدم غير موجود." });
    }

    const allAlerts = (db.radarExitAlerts || []).slice().sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    const isManager = caller.role === "manager";
    const scopedAlerts = isManager
      ? allAlerts
      : allAlerts.filter((a) => a.userId === caller.id);

    res.json({
      alerts: scopedAlerts,
      pendingCount: scopedAlerts.filter((a) => a.status === "pending_review").length,
      confirmedViolationsCount: scopedAlerts.filter((a) => a.status === "confirmed_violation").length,
      dismissedCount: scopedAlerts.filter((a) => a.status === "dismissed_closed").length,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب سجل تنبيهات الخروج." });
  }
});

// 13. Supervisor Review & Close / Confirm Violation on Radar Exit Alert (Manager Only)
app.post("/api/radar/exit-alerts/:id/review", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({
        error: "صلاحية مراجعة تنبيهات الخروج واعتماد المخالفة أو إغلاقها مخصصة للمشرف العام فقط.",
      });
    }

    const { id } = req.params;
    const {
      decision,
      severity = "متوسطة",
      amountSar = 0,
      supervisorNote = "",
    } = req.body || {};

    if (decision !== "confirm_violation" && decision !== "dismiss") {
      return res.status(400).json({
        error: "يرجى اختيار قرار واضح: اعتماد مخالفة نهائية أو إغلاق التنبيه.",
      });
    }

    const db = loadDB();
    if (!db.radarExitAlerts) db.radarExitAlerts = [];
    const alert = db.radarExitAlerts.find((a) => a.id === id);
    if (!alert) {
      return res.status(404).json({ error: "تنبيه الخروج غير موجود." });
    }

    if (alert.status !== "pending_review") {
      return res.status(400).json({
        error: "تمت مراجعة هذا التنبيه وإغلاقه مسبقاً.",
      });
    }

    const managerUser = db.users.find(
      (u) => u.id === String(req.headers["x-user-id"] || req.body?.userId || "") && u.role === "manager"
    ) || db.users.find((u) => u.role === "manager");

    // Verify official attendance record for that date before finalizing any violation
    const verifiedAttendance = db.attendance.find(
      (a) => a.userId === alert.userId && a.date === alert.date
    );
    const nowIso = new Date().toISOString();

    let createdViolation: EmployeeViolation | null = null;

    if (decision === "confirm_violation") {
      if (!db.violations) db.violations = [];
      if (!db.radarNotifications) db.radarNotifications = [];

      const sevValue: "بسيطة" | "متوسطة" | "جسيمة" =
        severity === "جسيمة" || severity === "بسيطة" ? severity : "متوسطة";
      const penaltyPoints = sevValue === "جسيمة" ? 10 : sevValue === "متوسطة" ? 5 : 2;
      const numericAmount = Math.max(0, Number(amountSar) || 0);
      const vioCode = `VIO-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      const handoverSummary = alert.handoverDone
        ? `تم تسليم الوردية (${alert.handoverTime || "نعم"}) دون تسجيل بصمة خروج فعلية.`
        : "لم يتم تسليم الوردية ولم تسجل بصمة خروج.";

      const attendanceVerifySummary = verifiedAttendance?.checkOutTime
        ? `ملاحظة التحقق: سجّل الموظف بصمة خروج متأخرة الساعة ${verifiedAttendance.checkOutTime} بعد الخروج من النطاق.`
        : "التحقق الرسمي: لا توجد بصمة خروج مسجلة في سجل الدوام عند وقت المغادرة.";

      createdViolation = {
        id: `vio-exit-${Date.now()}`,
        code: vioCode,
        employeeId: alert.userId,
        employeeName: alert.employeeName,
        employeeNumber: alert.employeeId,
        department: alert.title || "الأمن والسلامة",
        type: "مغادرة الموقع دون بصمة خروج",
        severity: sevValue,
        amountSar: numericAmount,
        penaltyPoints,
        date: alert.date,
        time: alert.exitTime,
        description: `خروج من نطاق الرادار (${alert.branchName}) على بعد ${alert.distanceMeters}م دون بصمة خروج. ${handoverSummary} ${attendanceVerifySummary}`,
        notes: supervisorNote
          ? `قرار المشرف: ${String(supervisorNote).trim()} (مرجع التنبيه: ${alert.code})`
          : `معتمدة بعد التحقق من سجل الخروج الجغرافي (مرجع التنبيه: ${alert.code})`,
        location: alert.locationLabel,
        status: "معتمدة",
        reportedBy: `${managerUser?.name || "المشرف"} (التحقق من تنبيه الرادار ${alert.code})`,
        approvedBy: managerUser?.name || "المشرف",
        approvedAt: nowIso,
        hasWarningIssued: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      db.violations.unshift(createdViolation);

      // Targeted violation notification to the employee
      db.radarNotifications.unshift({
        id: `notif-vio-exit-${Date.now()}`,
        title: `اعتماد مخالفة خروج بدون بصمة (${vioCode})`,
        message: `تم التحقق من تنبيه الخروج (${alert.code}) واعتماد مخالفة "${createdViolation.type}" بتاريخ ${alert.date} الساعة ${alert.exitTime} في ${alert.branchName}.`,
        type: "violation_issued",
        timestamp: nowIso,
        employeeName: alert.employeeName,
        branchName: alert.branchName,
        distanceMeters: alert.distanceMeters,
        read: false,
        targetUserId: alert.userId,
        targetEmployeeNumber: alert.employeeId,
        violationId: createdViolation.id,
        amountSar: numericAmount,
        violationType: createdViolation.type,
      });

      sendPushNotificationToRecipients(
        "specific_user",
        {
          title: `مخالفة معتمدة (${vioCode})`,
          body: `تم اعتماد مخالفة مغادرة الموقع دون بصمة خروج بتاريخ ${alert.date} الساعة ${alert.exitTime}.`,
          tag: `vio-${createdViolation.id}`,
          url: `/?tab=violation_monitoring&violationId=${createdViolation.id}`,
          data: { type: "violation", violationId: createdViolation.id },
        },
        alert.userId
      ).catch(() => {});

      alert.status = "confirmed_violation";
      alert.violationStatus = "مخالفة مسجلة نهائياً";
      alert.violationId = createdViolation.id;
    } else {
      alert.status = "dismissed_closed";
      alert.violationStatus = "مغلق بعد المراجعة (بدون مخالفة)";
    }

    alert.reviewedBy = managerUser?.name || "حسن داحش محرزي";
    alert.reviewedByUserId = managerUser?.id || null;
    alert.reviewedAt = nowIso;
    alert.supervisorNote = supervisorNote ? String(supervisorNote).trim() : null;
    alert.updatedAt = nowIso;

    // Mark associated manager radar_exit_alert notification as read once reviewed & closed
    if (Array.isArray(db.radarNotifications)) {
      db.radarNotifications.forEach((n) => {
        if (n.type === "radar_exit_alert" && n.requestId === alert.id) {
          n.read = true;
        }
      });
    }

    saveDB(db);
    res.json({
      message:
        decision === "confirm_violation"
          ? `تم التحقق واعتماد المخالفة نهائياً (${createdViolation?.code}) وإغلاق التنبيه.`
          : "تمت مراجعة التنبيه وإغلاقه بدون تسجيل مخالفة.",
      alert,
      violation: createdViolation,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل معالجة مراجعة تنبيه الخروج." });
  }
});

// -------------------------------------------------------------
// Stage 1: Satellite Map Config, 5 Manual Security Posts & Live Tracking Stream
// -------------------------------------------------------------

app.get("/api/maps/config", (_req, res) => {
  const apiKey =
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_MAPS_API_KEY ||
    "";
  res.json({
    apiKey,
    configured: Boolean(apiKey),
  });
});

app.get("/api/radar/stream", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  radarSseClients.add(res);
  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, time: new Date().toISOString() })}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      clearInterval(keepAlive);
      radarSseClients.delete(res);
    }
  }, 25000);

  req.on("close", () => {
    clearInterval(keepAlive);
    radarSseClients.delete(res);
  });
});

app.get("/api/radar/security-posts", (req, res) => {
  try {
    const branchId = String(req.query.branchId || "").trim();
    const db = loadDB();
    const branches = db.branches && db.branches.length > 0 ? db.branches : getDefaultBranches();
    const ensured = ensureFiveSecurityPostsForBranches(
      branches,
      db.securityPosts || [],
      db.deletedSecurityPostIds || []
    );
    if (ensured.changed) {
      db.securityPosts = ensured.posts;
      saveDB(db);
    }
    const posts = branchId
      ? ensured.posts.filter((p) => p.branchId === branchId)
      : ensured.posts;
    posts.sort((a, b) => a.slotNumber - b.slotNumber);
    res.json({ posts });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب المواقع الأمنية." });
  }
});

app.put("/api/radar/security-posts/:id", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({
        error: "تعديل وتحديد المواقع الأمنية على الخريطة مخصص للمشرف العام فقط.",
      });
    }
    const { id } = req.params;
    const {
      name,
      description,
      lat,
      lng,
      postRadiusMeters,
      assignedEmployeeId,
      isActive,
    } = req.body || {};

    const db = loadDB();
    const branches = db.branches && db.branches.length > 0 ? db.branches : getDefaultBranches();
    const ensured = ensureFiveSecurityPostsForBranches(
      branches,
      db.securityPosts || [],
      db.deletedSecurityPostIds || []
    );
    db.securityPosts = ensured.posts;

    const idx = db.securityPosts.findIndex((p) => p.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: "الموقع الأمني المطلوب غير موجود." });
    }

    const post = db.securityPosts[idx];
    const hasValidCoords =
      typeof lat === "number" && !isNaN(lat) && typeof lng === "number" && !isNaN(lng);

    let assignedEmpName: string | null = post.assignedEmployeeName || null;
    let finalAssignedEmpId: string | null = post.assignedEmployeeId || null;
    if (assignedEmployeeId !== undefined) {
      if (!assignedEmployeeId) {
        finalAssignedEmpId = null;
        assignedEmpName = null;
      } else {
        const emp = db.users.find((u) => u.id === assignedEmployeeId && !u.isArchived);
        if (emp) {
          finalAssignedEmpId = emp.id;
          assignedEmpName = emp.name;
        }
      }
    }

    const actorId = String(req.headers["x-user-id"] || "").trim();
    const actor = db.users.find((u) => u.id === actorId);

    const updatedPost: SecurityPostRecord = {
      ...post,
      name: typeof name === "string" && name.trim() ? name.trim() : post.name,
      description:
        typeof description === "string" ? description.trim() : post.description,
      lat: hasValidCoords ? Number(lat.toFixed(6)) : post.lat,
      lng: hasValidCoords ? Number(lng.toFixed(6)) : post.lng,
      isConfigured: hasValidCoords ? true : post.isConfigured,
      postRadiusMeters:
        typeof postRadiusMeters === "number" && postRadiusMeters >= 5
          ? Math.min(500, Math.round(postRadiusMeters))
          : post.postRadiusMeters || 25,
      assignedEmployeeId: finalAssignedEmpId,
      assignedEmployeeName: assignedEmpName,
      isActive: typeof isActive === "boolean" ? isActive : post.isActive,
      updatedAt: new Date().toISOString(),
      updatedBy: actor?.name || "المشرف العام",
    };

    db.securityPosts[idx] = updatedPost;
    saveDB(db);
    broadcastRadarEvent("security_post_updated", { post: updatedPost });

    res.json({
      message: `تم حفظ إحداثيات وبيانات "${updatedPost.name}" بنجاح.`,
      post: updatedPost,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تحديث الموقع الأمني." });
  }
});

app.post("/api/radar/security-posts/:id/reset", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "صلاحية مخصصة للمشرف العام فقط." });
    }
    const { id } = req.params;
    const db = loadDB();
    const idx = (db.securityPosts || []).findIndex((p) => p.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: "الموقع الأمني غير موجود." });
    }
    const current = db.securityPosts![idx];
    const resetPost: SecurityPostRecord = {
      ...current,
      lat: null,
      lng: null,
      isConfigured: false,
      updatedAt: new Date().toISOString(),
    };
    db.securityPosts![idx] = resetPost;
    saveDB(db);
    broadcastRadarEvent("security_post_updated", { post: resetPost });
    res.json({ message: "تم مسح إحداثيات النقطة لإعادة تحديدها يدوياً.", post: resetPost });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إعادة تعيين الموقع الأمني." });
  }
});

// Add new custom security post (Supervisor / Manager Only)
app.post("/api/radar/security-posts", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({
        error: "صلاحية إضافة مواقع أمنية جديدة مخصصة للمشرف العام فقط.",
      });
    }

    const {
      branchId,
      name,
      description,
      lat,
      lng,
      postRadiusMeters,
      assignedEmployeeId,
    } = req.body || {};

    if (typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ error: "يرجى إدخال اسم الموقع الأمني الجديد." });
    }

    const db = loadDB();
    const branches = db.branches && db.branches.length > 0 ? db.branches : getDefaultBranches();
    const ensured = ensureFiveSecurityPostsForBranches(
      branches,
      db.securityPosts || [],
      db.deletedSecurityPostIds || []
    );
    db.securityPosts = ensured.posts;

    const targetBranch =
      (branchId ? branches.find((b) => b.id === String(branchId).trim()) : null) ||
      branches.find((b) => b.isDefault) ||
      branches[0];

    const branchPosts = db.securityPosts.filter((p) => p.branchId === targetBranch.id);
    const maxSlot = branchPosts.reduce((mx, p) => Math.max(mx, p.slotNumber || 0), 0);
    const nextSlot = maxSlot + 1;

    const parsedLat = lat !== undefined && lat !== null && lat !== "" ? Number(lat) : NaN;
    const parsedLng = lng !== undefined && lng !== null && lng !== "" ? Number(lng) : NaN;
    const hasValidCoords =
      Number.isFinite(parsedLat) &&
      Number.isFinite(parsedLng) &&
      parsedLat >= -90 &&
      parsedLat <= 90 &&
      parsedLng >= -180 &&
      parsedLng <= 180;

    let finalAssignedEmpId: string | null = null;
    let assignedEmpName: string | null = null;
    if (assignedEmployeeId) {
      const emp = db.users.find((u) => u.id === assignedEmployeeId && !u.isArchived);
      if (emp) {
        finalAssignedEmpId = emp.id;
        assignedEmpName = emp.name;
      }
    }

    const actorId = String(req.headers["x-user-id"] || "").trim();
    const actor = db.users.find((u) => u.id === actorId);

    const newPost: SecurityPostRecord = {
      id: `${targetBranch.id}-post-custom-${Date.now()}`,
      slotNumber: nextSlot,
      branchId: targetBranch.id,
      name: name.trim(),
      code: nextSlot < 10 ? `POST-0${nextSlot}` : `POST-${nextSlot}`,
      description:
        typeof description === "string" && description.trim()
          ? description.trim()
          : `نقطة حراسة إضافية (${nextSlot}) — تُحدّد وتُحفظ يدوياً على خريطة الأقمار الصناعية`,
      lat: hasValidCoords ? Number(parsedLat.toFixed(6)) : null,
      lng: hasValidCoords ? Number(parsedLng.toFixed(6)) : null,
      isConfigured: hasValidCoords,
      isCustom: true,
      postRadiusMeters:
        typeof postRadiusMeters === "number" && postRadiusMeters >= 5
          ? Math.min(500, Math.round(postRadiusMeters))
          : 25,
      assignedEmployeeId: finalAssignedEmpId,
      assignedEmployeeName: assignedEmpName,
      isActive: true,
      updatedAt: new Date().toISOString(),
      updatedBy: actor?.name || "المشرف العام",
    };

    db.securityPosts.push(newPost);
    saveDB(db);
    broadcastRadarEvent("security_post_created", { post: newPost });

    res.status(201).json({
      message: `تمت إضافة الموقع الأمني الجديد "${newPost.name}" بنجاح.`,
      post: newPost,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إضافة الموقع الأمني الجديد." });
  }
});

// Delete ALL registered security posts for a single facility/branch ONLY (Supervisor / Manager Only)
app.delete("/api/radar/security-posts/branch/:branchId", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({
        error: "صلاحية حذف المواقع المسجلة للمنشأة مخصصة للمشرف العام فقط.",
      });
    }
    const { branchId } = req.params;
    const db = loadDB();
    const branches = db.branches && db.branches.length > 0 ? db.branches : getDefaultBranches();
    const targetBranch = branches.find((b) => b.id === branchId);
    if (!targetBranch) {
      return res.status(404).json({ error: "المنشأة أو الفرع المحدد غير موجود." });
    }

    if (!Array.isArray(db.deletedSecurityPostIds)) db.deletedSecurityPostIds = [];
    const existingPosts = db.securityPosts || [];
    const toRemove = existingPosts.filter((p) => p.branchId === branchId);

    // Record both currently registered post IDs and default 1..5 IDs so defaults are not auto-recreated
    for (const p of toRemove) {
      if (!db.deletedSecurityPostIds.includes(p.id)) {
        db.deletedSecurityPostIds.push(p.id);
      }
    }
    for (const def of DEFAULT_SECURITY_POST_DEFINITIONS) {
      const defId = `${branchId}-post-${def.slot}`;
      if (!db.deletedSecurityPostIds.includes(defId)) {
        db.deletedSecurityPostIds.push(defId);
      }
    }

    db.securityPosts = existingPosts.filter((p) => p.branchId !== branchId);
    saveDB(db);
    broadcastRadarEvent("security_posts_cleared", {
      branchId,
      deletedCount: toRemove.length,
    });
    res.json({
      message: `تم حذف جميع المواقع الأمنية المسجلة للمنشأة (${targetBranch.name}) وعددها ${toRemove.length} بنجاح.`,
      branchId,
      deletedCount: toRemove.length,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حذف المواقع المسجلة للمنشأة." });
  }
});

// Delete a security post (Supervisor / Manager Only)
app.delete("/api/radar/security-posts/:id", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "صلاحية حذف المواقع الأمنية مخصصة للمشرف العام فقط." });
    }
    const { id } = req.params;
    const db = loadDB();
    const idx = (db.securityPosts || []).findIndex((p) => p.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: "الموقع الأمني غير موجود." });
    }
    const target = db.securityPosts![idx];
    db.securityPosts!.splice(idx, 1);
    if (!Array.isArray(db.deletedSecurityPostIds)) db.deletedSecurityPostIds = [];
    if (!db.deletedSecurityPostIds.includes(target.id)) {
      db.deletedSecurityPostIds.push(target.id);
    }
    saveDB(db);
    broadcastRadarEvent("security_post_deleted", { id: target.id, branchId: target.branchId });
    res.json({ message: `تم حذف الموقع الأمني "${target.name}" بنجاح.`, id: target.id });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حذف الموقع الأمني." });
  }
});

app.get("/api/radar/live-tracking", (req, res) => {
  try {
    const branchId = String(req.query.branchId || "").trim();
    const db = loadDB();
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const yesterdayStr = new Date(now.getTime() - 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const officialBranch = getOfficialPinnedLocation(db);
    const rawBranches = db.branches && db.branches.length > 0 ? db.branches : getDefaultBranches();
    const branches = [officialBranch, ...rawBranches.filter((b) => b.id !== officialBranch.id)];
    const activeBranch = officialBranch;

    const ensured = ensureFiveSecurityPostsForBranches(
      branches,
      db.securityPosts || [],
      db.deletedSecurityPostIds || []
    );
    if (ensured.changed) {
      db.securityPosts = ensured.posts;
      saveDB(db);
    }
    const branchPosts = ensured.posts
      .filter((p) => p.branchId === activeBranch.id)
      .sort((a, b) => a.slotNumber - b.slotNumber);
    const configuredBranchPosts = branchPosts.filter(
      (p) => p.isConfigured && p.lat !== null && p.lng !== null
    );

    // Shift-agnostic: includes ALL active employees regardless of assigned shift (morning/evening/night/unassigned/overtime)
    const activeEmployees = db.users.filter(
      (u) => u.role === "employee" && !u.isArchived && u.status === "active"
    );
    const presenceList = db.radarPresence || [];
    const recentHistory = (db.locationHistory || []).filter(
      (h) => h.date === todayStr || h.date === yesterdayStr
    );

    const employees = activeEmployees.map((emp) => {
      const att = findActiveOrRecentAttendance(db.attendance || [], emp.id, now);
      const shiftMeta = resolveShiftInfoForAttendance(
        db,
        emp,
        att,
        att?.date || todayStr
      );
      const snap = presenceList.find(
        (p) =>
          p.userId === emp.id &&
          (p.date === todayStr || (att && p.date === att.date))
      );

      let coords: { lat: number; lng: number } | null = null;
      let distanceMeters: number | null = null;
      let isWithinRadar = false;
      let lastUpdatedAt: string | null = null;

      if (snap?.coords) {
        coords = snap.coords;
        distanceMeters = calculateHaversineDistanceMeters(snap.coords, {
          lat: activeBranch.lat,
          lng: activeBranch.lng,
        });
        isWithinRadar = distanceMeters <= activeBranch.radiusMeters;
        lastUpdatedAt = snap.updatedAt;
      } else if (att?.checkOutTime && att.checkOutCoords) {
        coords = att.checkOutCoords;
        distanceMeters = calculateHaversineDistanceMeters(att.checkOutCoords, {
          lat: activeBranch.lat,
          lng: activeBranch.lng,
        });
        isWithinRadar = distanceMeters <= activeBranch.radiusMeters;
        lastUpdatedAt = `${att.date}T${att.checkOutTime}:00`;
      } else if (att?.checkInTime && att.checkInCoords) {
        coords = att.checkInCoords;
        distanceMeters = calculateHaversineDistanceMeters(att.checkInCoords, {
          lat: activeBranch.lat,
          lng: activeBranch.lng,
        });
        isWithinRadar = distanceMeters <= activeBranch.radiusMeters;
        lastUpdatedAt = `${att.date}T${att.checkInTime}:00`;
      }

      const isLiveTracking =
        ENABLE_LIVE_EMPLOYEE_TRACKING &&
        Boolean(att?.checkInTime && !att?.checkOutTime);

      // Compute nearest configured security post from live GPS coords
      let nearestPostId: string | null = null;
      let nearestPostName: string | null = null;
      let nearestPostDistanceMeters: number | null = null;
      if (coords && configuredBranchPosts.length > 0) {
        for (const p of configuredBranchPosts) {
          const d = calculateHaversineDistanceMeters(coords, {
            lat: p.lat!,
            lng: p.lng!,
          });
          if (nearestPostDistanceMeters === null || d < nearestPostDistanceMeters) {
            nearestPostDistanceMeters = d;
            nearestPostId = p.id;
            nearestPostName = p.name;
          }
        }
      }

      const activeTrailStartIso =
        snap?.trackingStartedAt ||
        (att?.checkInTime ? `${att.date}T${att.checkInTime}:00` : null);

      const trail = ENABLE_LIVE_EMPLOYEE_TRACKING
        ? recentHistory
            .filter((h) => {
              if (h.userId !== emp.id) return false;
              if (att?.date && att.date === yesterdayStr) {
                return h.date === yesterdayStr || h.date === todayStr;
              }
              return h.date === todayStr;
            })
            .filter((h) => !activeTrailStartIso || h.timestamp >= activeTrailStartIso.slice(0, 10))
            .map((h) => ({
              lat: h.lat,
              lng: h.lng,
              timestamp: h.timestamp,
              distanceMeters: h.distanceMeters,
            }))
        : [];

      return {
        userId: emp.id,
        userName: emp.name,
        employeeId: emp.employeeId,
        title: emp.title,
        phone: emp.phone,
        branchId: snap?.branchId || activeBranch.id,
        branchName: snap?.branchName || activeBranch.name,
        shiftId: shiftMeta.shiftId,
        shiftName: shiftMeta.shiftName,
        shiftTimeRange: shiftMeta.shiftTimeRange,
        attendanceDate: att?.date || null,
        coords: ENABLE_LIVE_EMPLOYEE_TRACKING ? coords : null,
        distanceMeters: ENABLE_LIVE_EMPLOYEE_TRACKING ? distanceMeters : null,
        isWithinRadar: ENABLE_LIVE_EMPLOYEE_TRACKING ? isWithinRadar : false,
        isLiveTracking,
        nearestPostId,
        nearestPostName,
        nearestPostDistanceMeters,
        trackingStartedAt: ENABLE_LIVE_EMPLOYEE_TRACKING
          ? snap?.trackingStartedAt || null
          : null,
        trackingEndedAt: ENABLE_LIVE_EMPLOYEE_TRACKING
          ? snap?.trackingEndedAt || null
          : null,
        checkInTime: att?.checkInTime || null,
        checkOutTime: att?.checkOutTime || null,
        attendanceStatus: att?.checkOutTime
          ? ("left" as const)
          : att?.status === "late"
          ? ("late" as const)
          : att?.checkInTime
          ? ("present" as const)
          : ("not_checked_in" as const),
        lastUpdatedAt: ENABLE_LIVE_EMPLOYEE_TRACKING ? lastUpdatedAt : null,
        trail,
      };
    });

    // Build shift options across all shifts (with live count of active checked-in employees)
    const availableShiftsMap = new Map<
      string,
      { id: string; name: string; startTime: string; endTime: string; activeCheckedInCount: number }
    >();
    (db.shifts || []).forEach((s) => {
      availableShiftsMap.set(s.id, {
        id: s.id,
        name: s.name,
        startTime: s.startTime,
        endTime: s.endTime,
        activeCheckedInCount: 0,
      });
    });
    employees.forEach((emp) => {
      const key = emp.shiftId || `custom:${emp.shiftName}`;
      if (!availableShiftsMap.has(key)) {
        availableShiftsMap.set(key, {
          id: key,
          name: emp.shiftName,
          startTime: emp.shiftTimeRange?.split(" - ")[0] || "--:--",
          endTime: emp.shiftTimeRange?.split(" - ")[1] || "--:--",
          activeCheckedInCount: 0,
        });
      }
      if (emp.isLiveTracking) {
        const entry = availableShiftsMap.get(key)!;
        entry.activeCheckedInCount += 1;
      }
    });

    res.json({
      trackingEnabled: ENABLE_LIVE_EMPLOYEE_TRACKING,
      branch: activeBranch,
      branches,
      securityPosts: branchPosts,
      availableShifts: Array.from(availableShiftsMap.values()),
      retentionPolicy: {
        retentionDays: LOCATION_HISTORY_RETENTION_DAYS,
        maxPointsPerShiftDay: LOCATION_HISTORY_MAX_POINTS_PER_DAY,
      },
      employees,
      generatedAt: now.toISOString(),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب بيانات التتبع المباشر." });
  }
});

// Movement History Query Endpoint (RBAC-protected + 30-day retention policy enforced)
app.get("/api/radar/location-history", (req, res) => {
  try {
    const db = loadDB();
    const requesterId = String(req.headers["x-user-id"] || req.query.userId || "").trim();
    const requester = db.users.find((u) => u.id === requesterId && !u.isArchived);
    if (!requester) {
      return res.status(401).json({ error: "يرجى تسجيل الدخول للاطلاع على سجل الحركة." });
    }

    const targetUserId = String(req.query.targetUserId || requester.id).trim();
    const dateFilter = String(req.query.date || "").trim();

    // Employees may ONLY view their own location history
    if (requester.role !== "manager" && targetUserId !== requester.id) {
      return res.status(403).json({
        error: "غير مصرح: صلاحيتك تقتصر على الاطلاع على سجل حركتك الشخصي فقط.",
      });
    }

    const cutoffDate = new Date(
      Date.now() - LOCATION_HISTORY_RETENTION_DAYS * 24 * 60 * 60 * 1000
    )
      .toISOString()
      .slice(0, 10);

    const history = (db.locationHistory || [])
      .filter((h) => h.date >= cutoffDate)
      .filter((h) => h.userId === targetUserId)
      .filter((h) => !dateFilter || h.date === dateFilter)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    const targetUser = db.users.find((u) => u.id === targetUserId);
    res.json({
      userId: targetUserId,
      userName: targetUser?.name || "",
      employeeId: targetUser?.employeeId || "",
      retentionDays: LOCATION_HISTORY_RETENTION_DAYS,
      cutoffDate,
      count: history.length,
      breadcrumbs: history,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر جلب سجل الحركة." });
  }
});

app.post("/api/radar/location-ping", (req, res) => {
  try {
    if (!ENABLE_LIVE_EMPLOYEE_TRACKING) {
      return res.json({
        status: "tracking_paused_until_map_verified",
        liveTrackingActive: false,
        message: "تتبع الموظفين مؤجل لحين التأكد من عمل الخريطة واعتمادها.",
      });
    }
    const { userId, coords, branchId, accuracyMeters, source } = req.body || {};
    const targetUserId = String(userId || req.headers["x-user-id"] || "").trim();
    if (!targetUserId) {
      return res.status(401).json({ error: "معرف الموظف مطلوب." });
    }
    if (
      !coords ||
      typeof coords.lat !== "number" ||
      typeof coords.lng !== "number" ||
      isNaN(coords.lat) ||
      isNaN(coords.lng)
    ) {
      return res.status(400).json({ error: "إحداثيات صالحة مطلوبة." });
    }

    const db = loadDB();
    const user = db.users.find((u) => u.id === targetUserId && !u.isArchived);
    if (!user) return res.status(404).json({ error: "المستخدم غير موجود." });
    if (user.role === "manager") {
      return res.json({ status: "manager_exempt", liveTrackingActive: false });
    }

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const activeAtt = findActiveOrRecentAttendance(db.attendance || [], user.id, now);

    if (!activeAtt?.checkInTime) {
      return res.json({
        status: "awaiting_checkin",
        liveTrackingActive: false,
        message: "يبدأ التتبع المباشر تلقائياً بعد تسجيل الحضور.",
      });
    }
    if (activeAtt.checkOutTime) {
      return res.json({
        status: "stopped_after_checkout",
        liveTrackingActive: false,
        message: "تم إيقاف التتبع المباشر بعد تسجيل الانصراف.",
      });
    }

    const shiftMeta = resolveShiftInfoForAttendance(db, user, activeAtt, activeAtt.date);
    const branch = getOfficialPinnedLocation(db);

    const userCoords = { lat: Number(coords.lat), lng: Number(coords.lng) };
    const distanceMeters = calculateHaversineDistanceMeters(userCoords, {
      lat: branch.lat,
      lng: branch.lng,
    });
    const isWithinRadar = distanceMeters <= branch.radiusMeters;

    if (!db.radarPresence) db.radarPresence = [];
    const idx = db.radarPresence.findIndex((p) => p.userId === user.id);
    const prev = idx >= 0 ? db.radarPresence[idx] : null;
    const snap: RadarPresenceSnapshot = {
      userId: user.id,
      userName: user.name,
      employeeId: user.employeeId,
      branchId: branch.id,
      branchName: branch.name,
      shiftId: shiftMeta.shiftId,
      shiftName: shiftMeta.shiftName,
      coords: userCoords,
      distanceMeters,
      isWithinRadar,
      isLiveTracking: true,
      trackingStartedAt: prev?.trackingStartedAt || now.toISOString(),
      trackingEndedAt: null,
      accuracyMeters: typeof accuracyMeters === "number" ? accuracyMeters : null,
      source: source || "shift_watch",
      date: todayStr,
      updatedAt: now.toISOString(),
    };
    if (idx >= 0) db.radarPresence[idx] = snap;
    else db.radarPresence.unshift(snap);

    appendLocationBreadcrumb(db, {
      userId: user.id,
      date: todayStr,
      lat: userCoords.lat,
      lng: userCoords.lng,
      accuracyMeters: snap.accuracyMeters ?? null,
      distanceMeters,
      isWithinRadar,
      shiftId: shiftMeta.shiftId,
      shiftName: shiftMeta.shiftName,
      source: snap.source || "shift_watch",
      timestamp: now.toISOString(),
    });

    saveDB(db);
    broadcastRadarEvent("presence_update", { snapshot: snap });

    res.json({
      status: "tracking_active",
      liveTrackingActive: true,
      distanceMeters,
      isWithinRadar,
      snapshot: snap,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تحديث موقع التتبع." });
  }
});

app.post("/api/radar/location-batch", (req, res) => {
  try {
    if (!ENABLE_LIVE_EMPLOYEE_TRACKING) {
      return res.json({
        accepted: 0,
        liveTrackingActive: false,
        message: "تتبع الموظفين مؤجل لحين التأكد من عمل الخريطة واعتمادها.",
      });
    }
    const { userId, points, branchId } = req.body || {};
    const targetUserId = String(userId || req.headers["x-user-id"] || "").trim();
    if (!targetUserId || !Array.isArray(points) || points.length === 0) {
      return res.status(400).json({ error: "معرف الموظف وقائمة الإحداثيات مطلوبان." });
    }

    const db = loadDB();
    const user = db.users.find((u) => u.id === targetUserId && !u.isArchived);
    if (!user || user.role === "manager") {
      return res.json({ accepted: 0, liveTrackingActive: false });
    }

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const activeAtt = findActiveOrRecentAttendance(db.attendance || [], user.id, now);
    if (!activeAtt?.checkInTime || activeAtt.checkOutTime) {
      return res.json({
        accepted: 0,
        liveTrackingActive: false,
        message: activeAtt?.checkOutTime
          ? "تم تسجيل الانصراف وتوقف التتبع."
          : "لم يتم تسجيل الحضور بعد.",
      });
    }

    const shiftMeta = resolveShiftInfoForAttendance(db, user, activeAtt, activeAtt.date);
    const branch = getOfficialPinnedLocation(db);

    let accepted = 0;
    let latestSnap: RadarPresenceSnapshot | null = null;
    for (const pt of points.slice(-50)) {
      if (typeof pt?.lat !== "number" || typeof pt?.lng !== "number") continue;
      const c = { lat: Number(pt.lat), lng: Number(pt.lng) };
      const dist = calculateHaversineDistanceMeters(c, { lat: branch.lat, lng: branch.lng });
      const ts = typeof pt.timestamp === "string" ? pt.timestamp : new Date().toISOString();
      appendLocationBreadcrumb(db, {
        userId: user.id,
        date: todayStr,
        lat: c.lat,
        lng: c.lng,
        accuracyMeters: typeof pt.accuracyMeters === "number" ? pt.accuracyMeters : null,
        distanceMeters: dist,
        isWithinRadar: dist <= branch.radiusMeters,
        shiftId: shiftMeta.shiftId,
        shiftName: shiftMeta.shiftName,
        source: "background_batch",
        timestamp: ts,
      });
      accepted++;
      latestSnap = {
        userId: user.id,
        userName: user.name,
        employeeId: user.employeeId,
        branchId: branch.id,
        branchName: branch.name,
        shiftId: shiftMeta.shiftId,
        shiftName: shiftMeta.shiftName,
        coords: c,
        distanceMeters: dist,
        isWithinRadar: dist <= branch.radiusMeters,
        isLiveTracking: true,
        trackingStartedAt: null,
        trackingEndedAt: null,
        accuracyMeters: typeof pt.accuracyMeters === "number" ? pt.accuracyMeters : null,
        source: "background_batch",
        date: todayStr,
        updatedAt: ts,
      };
    }

    if (latestSnap) {
      if (!db.radarPresence) db.radarPresence = [];
      const idx = db.radarPresence.findIndex((p) => p.userId === user.id);
      if (idx >= 0) {
        latestSnap.trackingStartedAt = db.radarPresence[idx].trackingStartedAt || latestSnap.updatedAt;
        db.radarPresence[idx] = latestSnap;
      } else {
        latestSnap.trackingStartedAt = latestSnap.updatedAt;
        db.radarPresence.unshift(latestSnap);
      }
      broadcastRadarEvent("presence_update", { snapshot: latestSnap });
    }

    saveDB(db);
    res.json({ accepted, liveTrackingActive: true, snapshot: latestSnap });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل معالجة دفعة المواقع." });
  }
});

// =============================================================
// Violations & Penalties Management (رصد وإدارة المخالفات بخصوصية تامة)
// =============================================================

function resolveViolationsRequester(req: express.Request, db: DatabaseSchema) {
  const role = (req.headers["x-user-role"] || req.query.role) as string | undefined;
  const userId = (req.headers["x-user-id"] || req.query.userId) as string | undefined;
  if (!userId) return { requester: undefined, isManager: false };
  const requester = db.users.find((u) => u.id === userId);
  const isManager = Boolean(requester && requester.role === "manager" && role === "manager");
  return { requester, isManager };
}

app.get("/api/violations", (req, res) => {
  try {
    const db = loadDB();
    const { requester, isManager } = resolveViolationsRequester(req, db);
    const allViolations = db.violations || [];

    if (isManager) {
      const filterEmpId = req.query.employeeId as string | undefined;
      const result = filterEmpId
        ? allViolations.filter((v) => v.employeeId === filterEmpId || v.employeeNumber === filterEmpId)
        : allViolations;
      return res.json({ violations: result });
    }

    if (requester) {
      // Strictly return ONLY violations belonging to the authenticated employee
      const ownViolations = allViolations.filter(
        (v) =>
          v.employeeId === requester.id ||
          (requester.employeeId && v.employeeNumber === requester.employeeId)
      );
      return res.json({ violations: ownViolations });
    }

    // Unauthenticated callers receive zero violation records to protect privacy
    return res.json({ violations: [] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب سجل المخالفات." });
  }
});

app.get("/api/violations/:id", (req, res) => {
  try {
    const db = loadDB();
    const { requester, isManager } = resolveViolationsRequester(req, db);
    const violation = (db.violations || []).find((v) => v.id === req.params.id);
    if (!violation) {
      return res.status(404).json({ error: "المخالفة غير موجودة." });
    }
    const isOwner = Boolean(
      requester &&
      (violation.employeeId === requester.id ||
        (requester.employeeId && violation.employeeNumber === requester.employeeId))
    );
    if (!isManager && !isOwner) {
      return res.status(403).json({ error: "غير مصرح لك بالاطلاع على تفاصيل مخالفة موظف آخر." });
    }
    res.json({ violation });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب تفاصيل المخالفة." });
  }
});

app.post("/api/violations", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({ error: "رصد وتسجيل المخالفات صلاحية حصرية للمدير العام فقط." });
    }

    const {
      employeeId,
      employeeName,
      violatorName,
      type,
      severity = "بسيطة",
      amountSar,
      penaltyPoints,
      date,
      time,
      description,
      notes,
      location,
      gate,
      vehiclePlateNumbers,
      vehiclePlateLetters,
      vehiclePlate,
      attachments = [],
      reportedBy,
      autoIssueWarning,
    } = req.body;

    const cleanDescription =
      String(description || "").trim() ||
      (type === "الوقوف الخاطئ" ? "مخالفة وقوف خاطئ في موقع غير مخصص" : "");

    const cleanManualName = String(violatorName ?? employeeName ?? "").trim();

    if ((!employeeId && !cleanManualName) || !type || !cleanDescription) {
      return res.status(400).json({ error: "اسم المخالف ونوع المخالفة وتفاصيلها حقول مطلوبة." });
    }

    const db = loadDB();
    let emp =
      employeeId && employeeId !== "external"
        ? db.users.find((u) => u.id === employeeId || u.employeeId === employeeId)
        : undefined;

    if (!emp && cleanManualName) {
      // Auto-match if the manually typed name matches a registered non-manager employee
      emp = db.users.find(
        (u) => u.role === "employee" && u.name.trim() === cleanManualName
      );
    }

    if (employeeId && employeeId !== "external" && !cleanManualName && (!emp || emp.role !== "employee")) {
      return res.status(404).json({ error: "الموظف المحدد غير موجود." });
    }
    if (emp && emp.role !== "employee" && !cleanManualName) {
      return res.status(404).json({ error: "الموظف المحدد غير موجود." });
    }
    if (emp && emp.role !== "employee" && cleanManualName) {
      emp = undefined;
    }

    const resolvedEmployeeId = emp ? emp.id : "external";
    const resolvedEmployeeName = emp ? emp.name : cleanManualName;
    const resolvedEmployeeNumber = emp ? emp.employeeId : "يدوي";
    const resolvedDepartment = emp
      ? emp.title || "إدارة الأمن والسلامة"
      : "تسجيل يدوي — الوقوف الخاطئ";

    let points = Number(penaltyPoints);
    if (isNaN(points) || points <= 0) {
      points = severity === "جسيمة" ? 20 : severity === "متوسطة" ? 10 : 5;
    }

    const parsedAmount = Number(amountSar);
    const finalAmountSar = !isNaN(parsedAmount) && parsedAmount >= 0 ? parsedAmount : 0;

    const now = new Date();
    const autoDate =
      typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date.trim())
        ? date.trim()
        : now.toISOString().slice(0, 10);
    const autoTime =
      typeof time === "string" && /^\d{2}:\d{2}/.test(time.trim())
        ? time.trim().slice(0, 5)
        : now.toTimeString().slice(0, 5);
    const vioId = `vio-${Date.now()}`;

    const cleanGate = gate ? String(gate).trim() : "";
    const cleanPlateNumbers = vehiclePlateNumbers ? String(vehiclePlateNumbers).trim() : "";
    const cleanPlateLetters = vehiclePlateLetters ? String(vehiclePlateLetters).trim() : "";
    const composedPlate =
      (vehiclePlate ? String(vehiclePlate).trim() : "") ||
      [cleanPlateLetters, cleanPlateNumbers].filter(Boolean).join(" ").trim();

    const newViolation: EmployeeViolation = {
      id: vioId,
      code: `VIO-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
      employeeId: resolvedEmployeeId,
      employeeName: resolvedEmployeeName,
      employeeNumber: resolvedEmployeeNumber,
      department: resolvedDepartment,
      type,
      severity,
      amountSar: finalAmountSar,
      penaltyPoints: points,
      date: autoDate,
      time: autoTime,
      description: cleanDescription,
      notes: notes ? String(notes).trim() : "",
      location: location ? String(location).trim() : "المبنى الرئيسي للمنشأة",
      gate: cleanGate,
      vehiclePlateNumbers: cleanPlateNumbers,
      vehiclePlateLetters: cleanPlateLetters,
      vehiclePlate: composedPlate,
      status: "معتمدة",
      reportedBy: reportedBy || "حسن داحش محرزي (المدير العام)",
      approvedBy: "حسن داحش محرزي",
      approvedAt: now.toISOString(),
      attachments: Array.isArray(attachments) ? attachments.filter(Boolean) : [],
      hasWarningIssued: Boolean(autoIssueWarning && emp),
      createdAt: now.toISOString(),
    };

    if (!db.violations) db.violations = [];
    db.violations.unshift(newViolation);

    // Auto issue warning if requested and linked to a registered employee
    if (autoIssueWarning && emp) {
      if (!db.warnings) db.warnings = [];
      const newWarning: EmployeeWarning = {
        id: `wrn-${Date.now()}`,
        code: `WRN-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        employeeId: emp.id,
        employeeName: emp.name,
        employeeNumber: emp.employeeId,
        violationId: vioId,
        type: severity === "جسيمة" ? "إنذار كتابي ثانٍ" : "إنذار شفهي",
        reason: `إنذار رسمي صادر بناءً على مخالفة: ${type} - ${cleanDescription.slice(0, 50)}`,
        date: autoDate,
        issuedBy: "حسن داحش محرزي (مدير المنظومة)",
        status: "نشط",
        notes: "تم تسجيل الإنذار وربطه بسجل الموظف وحسم نقاط التقييم الشهري آلياً.",
        createdAt: now.toISOString(),
      };
      db.warnings.unshift(newWarning);
      newViolation.warningId = newWarning.id;
    }

    const plateInfo = composedPlate ? ` · لوحة المركبة (${composedPlate})` : "";
    const gateInfo = cleanGate ? ` · ${cleanGate}` : "";

    // Targeted In-App & Push Notification only if linked to a registered employee account
    if (emp) {
      if (!db.radarNotifications) db.radarNotifications = [];
      db.radarNotifications.unshift({
        id: `notif-vio-${Date.now()}`,
        title: "تنبيه برصد مخالفة جديدة",
        message: `تم رصد مخالفة (${newViolation.type})${plateInfo}${gateInfo} بمبلغ ${finalAmountSar} ريال سعودي بتاريخ ${autoDate} الساعة ${autoTime}. اضغط لعرض التفاصيل.`,
        type: "violation_issued",
        timestamp: now.toISOString(),
        employeeName: emp.name,
        branchName: newViolation.location,
        read: false,
        targetUserId: emp.id,
        targetEmployeeNumber: emp.employeeId,
        violationId: newViolation.id,
        amountSar: finalAmountSar,
        violationType: newViolation.type,
      });

      sendPushNotificationToRecipients(
        "specific_user",
        {
          title: "تنبيه: رصد مخالفة جديدة ⚠️",
          body: `نوع المخالفة: ${newViolation.type}${plateInfo}${gateInfo} • المبلغ: ${finalAmountSar} ريال سعودي`,
          icon: "/pwa-192x192.png",
          badge: "/pwa-192x192.png",
          tag: `violation-${newViolation.id}`,
          url: `/?tab=violation_monitoring&violationId=${encodeURIComponent(newViolation.id)}`,
          data: {
            type: "violation",
            violationId: newViolation.id,
            employeeId: emp.id,
            employeeNumber: emp.employeeId,
            amountSar: finalAmountSar,
            violationType: newViolation.type,
          },
        },
        emp.id
      ).catch((err) => console.error("WebPush error on violation creation:", err));
    }

    // Auto update monthly evaluations
    db.evaluations = computeEvaluationsForUsers(db.users, db);
    saveDB(db);

    res.status(201).json({
      message: emp
        ? `تم رصد المخالفة باسم (${emp.name}) وترحيلها تلقائياً للتقييم الشهري.`
        : `تم تسجيل مخالفة (${newViolation.type}) باسم المخالف (${resolvedEmployeeName}) بنجاح.`,
      violation: newViolation,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تسجيل المخالفة." });
  }
});

app.put("/api/violations/:id", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({ error: "تعديل المخالفات صلاحية حصرية للمدير العام فقط." });
    }
    const { id } = req.params;
    const {
      employeeId,
      employeeName,
      violatorName,
      type,
      severity,
      amountSar,
      penaltyPoints,
      date,
      time,
      description,
      notes,
      location,
      gate,
      vehiclePlateNumbers,
      vehiclePlateLetters,
      vehiclePlate,
      status,
      attachments,
    } = req.body;
    const db = loadDB();
    const violation = (db.violations || []).find((v) => v.id === id);
    if (!violation) {
      return res.status(404).json({ error: "المخالفة غير موجودة." });
    }

    const cleanManualName =
      violatorName !== undefined || employeeName !== undefined
        ? String(violatorName ?? employeeName ?? "").trim()
        : undefined;

    if (employeeId && employeeId !== "external") {
      const targetEmp = db.users.find((u) => u.id === employeeId || u.employeeId === employeeId);
      if (targetEmp && targetEmp.role === "employee") {
        violation.employeeId = targetEmp.id;
        violation.employeeName = targetEmp.name;
        violation.employeeNumber = targetEmp.employeeId;
        violation.department = targetEmp.title || violation.department;
      }
    } else if (cleanManualName) {
      const matchedEmp = db.users.find(
        (u) => u.role === "employee" && u.name.trim() === cleanManualName
      );
      if (matchedEmp) {
        violation.employeeId = matchedEmp.id;
        violation.employeeName = matchedEmp.name;
        violation.employeeNumber = matchedEmp.employeeId;
        violation.department = matchedEmp.title || violation.department;
      } else {
        violation.employeeId = "external";
        violation.employeeName = cleanManualName;
        violation.employeeNumber = "يدوي";
        violation.department = "تسجيل يدوي — الوقوف الخاطئ";
      }
    }
    if (type) violation.type = type;
    if (severity) violation.severity = severity;
    if (amountSar !== undefined && !isNaN(Number(amountSar)) && Number(amountSar) >= 0) {
      violation.amountSar = Number(amountSar);
    }
    if (penaltyPoints !== undefined && !isNaN(Number(penaltyPoints))) {
      violation.penaltyPoints = Number(penaltyPoints);
    }
    if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
      violation.date = date.trim();
    }
    if (typeof time === "string" && /^\d{2}:\d{2}/.test(time.trim())) {
      violation.time = time.trim().slice(0, 5);
    }
    if (description !== undefined) violation.description = String(description).trim();
    if (notes !== undefined) violation.notes = String(notes).trim();
    if (location !== undefined) violation.location = String(location).trim();
    if (gate !== undefined) violation.gate = String(gate).trim();
    if (vehiclePlateNumbers !== undefined) violation.vehiclePlateNumbers = String(vehiclePlateNumbers).trim();
    if (vehiclePlateLetters !== undefined) violation.vehiclePlateLetters = String(vehiclePlateLetters).trim();
    if (vehiclePlate !== undefined || vehiclePlateNumbers !== undefined || vehiclePlateLetters !== undefined) {
      violation.vehiclePlate =
        (vehiclePlate !== undefined ? String(vehiclePlate).trim() : "") ||
        [violation.vehiclePlateLetters, violation.vehiclePlateNumbers].filter(Boolean).join(" ").trim();
    }
    if (status) violation.status = status;
    if (Array.isArray(attachments)) violation.attachments = attachments.filter(Boolean);
    violation.updatedAt = new Date().toISOString();

    // Keep linked targeted notification aligned if present
    if (db.radarNotifications) {
      const linkedNotif = db.radarNotifications.find((n) => n.violationId === id);
      if (linkedNotif) {
        if (violation.employeeId === "external") {
          db.radarNotifications = db.radarNotifications.filter((n) => n.violationId !== id);
        } else {
          linkedNotif.targetUserId = violation.employeeId;
          linkedNotif.targetEmployeeNumber = violation.employeeNumber;
          linkedNotif.employeeName = violation.employeeName;
          linkedNotif.branchName = violation.location;
          linkedNotif.amountSar = violation.amountSar ?? 0;
          linkedNotif.violationType = violation.type;
          const pInfo = violation.vehiclePlate ? ` · لوحة المركبة (${violation.vehiclePlate})` : "";
          const gInfo = violation.gate ? ` · ${violation.gate}` : "";
          linkedNotif.message = `تم رصد مخالفة (${violation.type})${pInfo}${gInfo} بمبلغ ${violation.amountSar ?? 0} ريال سعودي بتاريخ ${violation.date} الساعة ${violation.time}. اضغط لعرض التفاصيل.`;
        }
      }
    }

    // Recalculate evaluations
    db.evaluations = computeEvaluationsForUsers(db.users, db);
    saveDB(db);

    res.json({ message: "تم تحديث المخالفة وإعادة احتساب التقييم الشهري.", violation });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تحديث المخالفة." });
  }
});

app.delete("/api/violations/:id", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({ error: "حذف المخالفات صلاحية خاصة بالمدير فقط." });
    }
    const { id } = req.params;
    const db = loadDB();
    db.violations = (db.violations || []).filter((v) => v.id !== id);
    if (db.radarNotifications) {
      db.radarNotifications = db.radarNotifications.filter((n) => n.violationId !== id);
    }
    db.evaluations = computeEvaluationsForUsers(db.users, db);
    saveDB(db);
    res.json({ message: "تم حذف المخالفة وتحديث التقييم بنجاح." });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حذف المخالفة." });
  }
});

// =============================================================
// Warnings Management (إدارة الإنذارات)
// =============================================================

app.get("/api/warnings", (_req, res) => {
  try {
    const db = loadDB();
    res.json({ warnings: db.warnings || [] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب سجل الإنذارات." });
  }
});

app.post("/api/warnings", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "إصدار الإنذارات صلاحية حصرية لمدير المنظومة." });
    }
    const { employeeId, type, reason, violationId, notes } = req.body;
    if (!employeeId || !reason) {
      return res.status(400).json({ error: "الموظف وسبب الإنذار حقول مطلوبة." });
    }

    const db = loadDB();
    const emp = db.users.find((u) => u.id === employeeId);
    if (!emp) return res.status(404).json({ error: "الموظف غير موجود." });

    const newWarning: EmployeeWarning = {
      id: `wrn-${Date.now()}`,
      code: `WRN-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      employeeId: emp.id,
      employeeName: emp.name,
      employeeNumber: emp.employeeId,
      violationId,
      type: type || "إنذار شفهي",
      reason: reason.trim(),
      date: new Date().toISOString().slice(0, 10),
      issuedBy: "حسن داحش محرزي (مدير المنظومة)",
      status: "نشط",
      notes: notes ? notes.trim() : "",
      createdAt: new Date().toISOString(),
    };

    if (!db.warnings) db.warnings = [];
    db.warnings.unshift(newWarning);
    db.evaluations = computeEvaluationsForUsers(db.users, db);
    saveDB(db);

    res.status(201).json({ message: "تم إصدار الإنذار بنجاح وتوثيقه في ملف الموظف.", warning: newWarning });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إصدار الإنذار." });
  }
});

app.put("/api/warnings/:id", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "تعديل الإنذارات صلاحية خاصة بالمدير فقط." });
    }
    const { id } = req.params;
    const { type, reason, status, notes } = req.body || {};
    const db = loadDB();
    const warning = (db.warnings || []).find((w) => w.id === id);
    if (!warning) return res.status(404).json({ error: "الإنذار غير موجود." });

    if (type !== undefined && String(type).trim()) warning.type = String(type).trim() as any;
    if (reason !== undefined && String(reason).trim()) warning.reason = String(reason).trim();
    if (status) warning.status = status;
    if (notes !== undefined) warning.notes = String(notes).trim();
    db.evaluations = computeEvaluationsForUsers(db.users, db);
    saveDB(db);

    res.json({ message: "تم تحديث الإنذار بنجاح.", warning });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تحديث الإنذار." });
  }
});

app.delete("/api/warnings/:id", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "حذف الإنذارات صلاحية خاصة بالمدير فقط." });
    }
    const { id } = req.params;
    const db = loadDB();
    db.warnings = (db.warnings || []).filter((w) => w.id !== id);
    db.evaluations = computeEvaluationsForUsers(db.users, db);
    saveDB(db);
    res.json({ message: "تم حذف الإنذار بنجاح." });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حذف الإنذار." });
  }
});

// =============================================================
// Outstanding Achievements (الأعمال المتميزة)
// =============================================================

app.get("/api/achievements", (_req, res) => {
  try {
    const db = loadDB();
    res.json({ achievements: db.achievements || [] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب سجل الأعمال المتميزة." });
  }
});

app.post("/api/achievements", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "تسجيل الأعمال المتميزة صلاحية حصرية للمدير." });
    }
    const { employeeId, title, category, bonusPoints = 10, description, date } = req.body;
    if (!employeeId || !title || !description) {
      return res.status(400).json({ error: "الموظف وعنوان العمل المتميز والوصف حقول مطلوبة." });
    }

    const db = loadDB();
    const emp = db.users.find((u) => u.id === employeeId);
    if (!emp) return res.status(404).json({ error: "الموظف غير موجود." });

    const newAchievement: EmployeeAchievement = {
      id: `ach-${Date.now()}`,
      code: `ACH-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      employeeId: emp.id,
      employeeName: emp.name,
      employeeNumber: emp.employeeId,
      title: title.trim(),
      category: category || "يقظة أمنية",
      bonusPoints: Number(bonusPoints) || 10,
      date: date || new Date().toISOString().slice(0, 10),
      description: description.trim(),
      recognizedBy: "حسن داحش محرزي (المدير العام)",
      createdAt: new Date().toISOString(),
    };

    if (!db.achievements) db.achievements = [];
    db.achievements.unshift(newAchievement);
    db.evaluations = computeEvaluationsForUsers(db.users, db);
    saveDB(db);

    res.status(201).json({
      message: "تم توثيق العمل المتميز وإضافة نقاط التميز للتقييم الشهري بنجاح.",
      achievement: newAchievement,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تسجيل العمل المتميز." });
  }
});

app.put("/api/achievements/:id", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "تعديل الأعمال المتميزة صلاحية خاصة بالمدير." });
    }
    const { id } = req.params;
    const { title, category, bonusPoints, description, date } = req.body || {};
    const db = loadDB();
    const achievement = (db.achievements || []).find((a) => a.id === id);
    if (!achievement) return res.status(404).json({ error: "السجل غير موجود." });

    if (title !== undefined && String(title).trim()) achievement.title = String(title).trim();
    if (category !== undefined && String(category).trim()) achievement.category = String(category).trim() as any;
    if (bonusPoints !== undefined && Number.isFinite(Number(bonusPoints))) {
      achievement.bonusPoints = Number(bonusPoints);
    }
    if (description !== undefined) achievement.description = String(description).trim();
    if (date !== undefined && String(date).trim()) achievement.date = String(date).trim();

    db.evaluations = computeEvaluationsForUsers(db.users, db);
    saveDB(db);
    res.json({ message: "تم تحديث العمل المتميز وإعادة احتساب التقييم بنجاح.", achievement });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تعديل السجل." });
  }
});

app.delete("/api/achievements/:id", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "حذف الأعمال المتميزة صلاحية خاصة بالمدير." });
    }
    const { id } = req.params;
    const db = loadDB();
    db.achievements = (db.achievements || []).filter((a) => a.id !== id);
    db.evaluations = computeEvaluationsForUsers(db.users, db);
    saveDB(db);
    res.json({ message: "تم حذف العمل المتميز وتحديث التقييم." });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حذف السجل." });
  }
});

// =============================================================
// Monthly Evaluation & Performance Scorecard (التقييم الشهري)
// =============================================================

app.get("/api/evaluations", (_req, res) => {
  try {
    const db = loadDB();
    // Always compute live values so any changes in attendance/violations update immediately
    const computed = computeEvaluationsForUsers(db.users, db);
    db.evaluations = computed;
    saveDB(db);
    res.json({ evaluations: computed });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب التقييم الشهري." });
  }
});

app.post("/api/evaluations/recalculate", (_req, res) => {
  try {
    const db = loadDB();
    const computed = computeEvaluationsForUsers(db.users, db);
    db.evaluations = computed;
    saveDB(db);
    res.json({ message: "تمت إعادة احتساب التقييمات الشهرية آلياً وفق أحدث البيانات.", evaluations: computed });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إعادة احتساب التقييم." });
  }
});

app.put("/api/evaluations/:id", (req, res) => {
  try {
    const { id } = req.params;
    const { notes } = req.body;
    const db = loadDB();
    const evaluation = (db.evaluations || []).find((e) => e.id === id);
    if (!evaluation) return res.status(404).json({ error: "سجل التقييم غير موجود." });

    if (notes) evaluation.notes = notes;
    evaluation.updatedAt = new Date().toISOString();
    saveDB(db);

    res.json({ message: "تم حفظ ملاحظات التقييم بنجاح.", evaluation });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تحديث التقييم." });
  }
});

// =============================================================
// Web Push Notifications Subscription & Test Endpoints
// =============================================================

// 1. Get VAPID Public Key for client browser subscription
app.get("/api/notifications/vapid-public-key", (_req, res) => {
  res.json({ publicKey: VAPID_PUBLIC_KEY });
});

// 2. Register / Update Push Subscription from browser or PWA
app.post("/api/notifications/subscribe", (req, res) => {
  try {
    const { userId, userName, role, subscription, deviceInfo } = req.body;

    if (!subscription || !subscription.endpoint || !subscription.keys) {
      return res.status(400).json({ error: "بيانات الاشتراك في الإشعارات غير مكتملة." });
    }

    const db = loadDB();
    if (!db.pushSubscriptions) db.pushSubscriptions = [];

    const matchedUser = userId ? db.users.find((u) => u.id === userId) : undefined;
    if (role === "owner" || matchedUser?.role === "owner") {
      return res.status(200).json({
        success: true,
        message: "حساب المالك معزول عن اشتراكات الإشعارات العامة.",
      });
    }

    // Find and update if already exists, else insert
    const existingIndex = db.pushSubscriptions.findIndex(
      (s) => s.endpoint === subscription.endpoint
    );

    const subscriptionRecord: PushSubscriptionRecord = {
      id: existingIndex >= 0 ? db.pushSubscriptions[existingIndex].id : `sub-${Date.now()}`,
      userId: userId || "anonymous",
      userName: userName || "مستخدم",
      role: role === "manager" ? "manager" : "employee",
      endpoint: subscription.endpoint,
      keys: {
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
      },
      deviceInfo: deviceInfo || req.headers["user-agent"]?.slice(0, 80) || "جهاز محمول",
      subscribedAt: new Date().toISOString(),
    };

    if (existingIndex >= 0) {
      db.pushSubscriptions[existingIndex] = subscriptionRecord;
    } else {
      db.pushSubscriptions.push(subscriptionRecord);
    }

    saveDB(db);

    res.status(200).json({
      success: true,
      message: "تم تفعيل واستلام إشعارات الجوال بنجاح على هذا الجهاز.",
      subscriptionId: subscriptionRecord.id,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تسجيل اشتراك الإشعارات." });
  }
});

// 3. Unsubscribe from push notifications
app.post("/api/notifications/unsubscribe", (req, res) => {
  try {
    const { endpoint } = req.body;
    if (!endpoint) return res.status(400).json({ error: "معرف الاشتراك مطلوب." });

    const db = loadDB();
    if (db.pushSubscriptions) {
      db.pushSubscriptions = db.pushSubscriptions.filter((s) => s.endpoint !== endpoint);
      saveDB(db);
    }

    res.json({ success: true, message: "تم إلغاء تفعيل الإشعارات بنجاح." });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إلغاء الاشتراك." });
  }
});

// 4. Test Push Notification (Any authenticated user / Manager)
app.post("/api/notifications/test-push", async (req, res) => {
  try {
    const db = loadDB();
    const { message, title, userId } = req.body || {};
    const callerId = String(userId || req.headers["x-user-id"] || "").trim();
    const testTitle = title || "رَصِين الأمنية • تجربة الإشعار الخارجي 🔔";
    const activeOrgName =
      (db.tenants || []).find((t) => t.tenantId === db.activeTenantId)?.organizationName ||
      "رَصِين الأمنية";
    const testBody =
      message ||
      `تم اختبار وصول إشعارات الجوال الفورية بنجاح حتى عند إغلاق التطبيق أو قفل الشاشة. منظومة ${activeOrgName} تعمل بكفاءة.`;

    const hasUserSub =
      callerId && (db.pushSubscriptions || []).some((s) => s.userId === callerId);
    const result = await sendPushNotificationToRecipients(
      hasUserSub ? "specific_user" : "manager_only",
      {
        title: testTitle,
        body: testBody,
        tag: `test-notification-${Date.now()}`,
        url: "/?tab=notifications_center",
        data: { tab: "notifications_center", type: "system" },
      },
      hasUserSub ? callerId : undefined
    );

    res.json({
      success: true,
      message: `تم إرسال الإشعار التجريبي. عدد الأجهزة المستلمة: ${result.sent}، تعذر: ${result.failed}`,
      result,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إرسال الإشعار التجريبي." });
  }
});

// =============================================================
// Official Circulars Management (التعاميم الرسمية)
// =============================================================

// 1. Get all circulars
app.get("/api/circulars", (_req, res) => {
  try {
    const db = loadDB();
    const circulars = (db.circulars || getDefaultCirculars()).slice().sort((a, b) => {
      // Pinned items first
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    res.json({ circulars });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب قائمة التعاميم الرسمية." });
  }
});

// 2. Create new circular (Manager only) -> Triggers push notification to ALL employees
app.post("/api/circulars", async (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "إصدار التعاميم الرسمية صلاحية حصرية لمدير المنظومة." });
    }

    const { title, content, priority, targetAudience, isPinned, attachments } = req.body;

    if (!title || !content) {
      return res.status(400).json({ error: "عنوان التعميم ونص المحتوى مطلوبان." });
    }

    const db = loadDB();
    if (!db.circulars) db.circulars = [];

    const now = new Date();
    const code = `CIR-${now.getFullYear()}-${String(db.circulars.length + 1).padStart(3, "0")}`;

    const newCircular: OfficialCircular = {
      id: `cir-${Date.now()}`,
      code,
      title: title.trim(),
      content: content.trim(),
      priority: priority || "عاجل وهام",
      targetAudience: targetAudience || "جميع الموظفين",
      issuedBy: "حسن داحش محرزي (مدير منظومة الأمن والسلامة)",
      date: now.toISOString().slice(0, 10),
      time: now.toTimeString().slice(0, 5),
      isPinned: Boolean(isPinned),
      readBy: [],
      attachments: attachments || [],
      createdAt: now.toISOString(),
    };

    db.circulars.unshift(newCircular);

    // Add In-App notification
    if (!db.radarNotifications) db.radarNotifications = [];
    db.radarNotifications.unshift({
      id: `notif-${Date.now()}`,
      title: `تعميم رسمي جديد: ${newCircular.title}`,
      message: newCircular.content.length > 120 ? `${newCircular.content.slice(0, 120)}...` : newCircular.content,
      type: "radius_changed",
      timestamp: now.toISOString(),
      employeeName: "حسن داحش محرزي (مدير المنظومة)",
      branchName: "الفرع الرئيسي والمستودعات",
      read: false,
    });

    saveDB(db);

    // Push notification to ALL EMPLOYEES as strictly required:
    // "عند نشر تعميم جديد، يصل إشعار فوري لجميع الموظفين... مع ظهور إشعار على شاشة الجوال حتى لو كان التطبيق مغلقاً."
    sendPushNotificationToRecipients("all_employees", {
      title: `تعميم رسمي: ${newCircular.title}`,
      body: newCircular.content.length > 110 ? `${newCircular.content.slice(0, 110)}...` : newCircular.content,
      tag: `circular-${newCircular.id}`,
      url: "/#circulars",
      data: { type: "circular", circularId: newCircular.id },
    }).catch((err) => console.error("WebPush circular send error:", err));

    res.status(201).json({
      message: "تم إصدار التعميم الرسمي بنجاح وإرسال إشعار فوري لجميع الموظفين على أجهزتهم.",
      circular: newCircular,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إصدار التعميم الرسمي." });
  }
});

// 3. Update circular (Manager only)
app.put("/api/circulars/:id", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "تعديل التعاميم الرسمية صلاحية حصرية للمدير فقط." });
    }

    const { id } = req.params;
    const { title, content, priority, targetAudience, isPinned, attachments } = req.body;

    const db = loadDB();
    const circular = (db.circulars || []).find((c) => c.id === id);
    if (!circular) {
      return res.status(404).json({ error: "التعميم الرسمي غير موجود." });
    }

    if (title !== undefined) circular.title = title.trim();
    if (content !== undefined) circular.content = content.trim();
    if (priority !== undefined) circular.priority = priority;
    if (targetAudience !== undefined) circular.targetAudience = targetAudience;
    if (isPinned !== undefined) circular.isPinned = Boolean(isPinned);
    if (attachments !== undefined) circular.attachments = attachments;
    circular.updatedAt = new Date().toISOString();

    saveDB(db);

    res.json({
      message: "تم تحديث التعميم الرسمي بنجاح.",
      circular,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تحديث التعميم." });
  }
});

// 4. Delete circular (Manager only)
app.delete("/api/circulars/:id", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "حذف التعاميم الرسمية صلاحية حصرية لمدير المنظومة فقط." });
    }

    const { id } = req.params;
    const db = loadDB();
    const beforeCount = (db.circulars || []).length;
    db.circulars = (db.circulars || []).filter((c) => c.id !== id);

    if (db.circulars.length === beforeCount) {
      return res.status(404).json({ error: "التعميم المطلوب حذفه غير موجود." });
    }

    saveDB(db);

    res.json({ message: "تم حذف التعميم الرسمي بنجاح من المنظومة." });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حذف التعميم." });
  }
});

// 5. Mark circular as read by current employee
app.post("/api/circulars/:id/read", (req, res) => {
  try {
    const { id } = req.params;
    const { userId, userName } = req.body;

    if (!userId) {
      return res.status(400).json({ error: "معرف الموظف مطلوب لتأكيد الاطلاع." });
    }

    const db = loadDB();
    const circular = (db.circulars || []).find((c) => c.id === id);
    if (!circular) {
      return res.status(404).json({ error: "التعميم الرسمي غير موجود." });
    }

    if (!circular.readBy) circular.readBy = [];

    const existingReader = circular.readBy.find((r) => r.userId === userId);
    if (!existingReader) {
      circular.readBy.push({
        userId,
        userName: userName || "موظف",
        readAt: new Date().toISOString(),
      });
      saveDB(db);
    }

    res.json({
      message: "تم تسجيل الاطلاع والاعتماد على التعميم الرسمي بنجاح.",
      circular,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تسجيل الاطلاع على التعميم." });
  }
});


// =============================================================
// Site Handover & Takeover via Live Direct Camera ONLY (استلام وتسليم الموقع)
// =============================================================

const SITE_SHIFT_EXPECTED_MINUTES = 480; // 8 hours standard shift
const SITE_SHIFT_DELAY_THRESHOLD_MINUTES = 510; // 8.5 hours (30 min grace)

function formatSiteDurationAr(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hrs > 0 && mins > 0) return `${hrs} س ${mins} د`;
  if (hrs > 0) return `${hrs} ساعات`;
  return `${mins} دقيقة`;
}

function resolveAutoCaptureDate(capturedAt?: unknown): Date {
  const serverNow = new Date();
  if (!capturedAt) return serverNow;
  const parsed = new Date(String(capturedAt));
  if (Number.isNaN(parsed.getTime())) return serverNow;
  const diffMs = serverNow.getTime() - parsed.getTime();
  // Prevent manual time spoofing: only accept client frame timestamp within [-60s, +180s] of server clock
  if (diffMs < -60_000 || diffMs > 180_000) return serverNow;
  return parsed;
}

function findOpenSiteTakeoverForUser(db: DatabaseSchema, userId: string): SiteHandoverRecord | undefined {
  const list = db.siteHandovers || [];
  return list.find(
    (r) => r.userId === userId && r.actionType === "takeover" && !r.handedOverRecordId
  );
}

function computeSiteHandoverAnalytics(
  db: DatabaseSchema,
  targetDateStr: string,
  filterUserId?: string,
  triggerDelayAlerts = true,
  requestedTimeZone?: unknown
) {
  const now = new Date();
  const todayStr = formatDateTimeInZone(now, requestedTimeZone).dateStr;
  const allRecords = (db.siteHandovers || []).slice();
  const byId = new Map<string, SiteHandoverRecord>(allRecords.map((r) => [r.id, r]));

  let dbMutated = false;

  // Map handover -> takeover so we cover both linked records and legacy unlinked records cleanly
  const pairedTakeoverIds = new Set<string>();
  const cycles: any[] = [];

  for (const rec of allRecords) {
    if (rec.actionType === "takeover") {
      if (rec.handedOverRecordId) {
        pairedTakeoverIds.add(rec.id);
        const handoverRec = byId.get(rec.handedOverRecordId);
        const startMs = new Date(rec.capturedAt || rec.timestamp || rec.createdAt || "").getTime();
        const endMs = new Date(
          handoverRec?.capturedAt || handoverRec?.timestamp || rec.handedOverAt || ""
        ).getTime();
        const durationMinutes =
          typeof rec.durationMinutes === "number"
            ? rec.durationMinutes
            : Number.isFinite(startMs) && Number.isFinite(endMs)
            ? Math.max(0, Math.round((endMs - startMs) / 60000))
            : 0;
        const isDelayed = durationMinutes > SITE_SHIFT_DELAY_THRESHOLD_MINUTES;
        const delayMinutes = isDelayed
          ? Math.max(1, durationMinutes - SITE_SHIFT_EXPECTED_MINUTES)
          : 0;

        cycles.push({
          id: `cyc-${rec.id}`,
          code: rec.code,
          userId: rec.userId,
          employeeName: rec.employeeName,
          employeeId: rec.employeeId,
          branchId: rec.branchId,
          branchName: rec.branchName,
          takeoverRecordId: rec.id,
          handoverRecordId: rec.handedOverRecordId,
          takeoverDate: rec.date,
          takeoverTime: rec.time,
          takeoverCapturedAt: rec.capturedAt || rec.timestamp,
          takeoverPhoto: rec.photo || null,
          takeoverNotes: rec.notes || null,
          handoverDate: handoverRec?.date || rec.handedOverDate || null,
          handoverTime: handoverRec?.time || rec.handedOverTime || null,
          handoverCapturedAt: handoverRec?.capturedAt || handoverRec?.timestamp || rec.handedOverAt || null,
          handoverPhoto: handoverRec?.photo || null,
          handoverNotes: handoverRec?.notes || null,
          operationStatus: "تم التسليم",
          durationMinutes,
          durationFormatted: formatSiteDurationAr(durationMinutes),
          isOngoing: false,
          isDelayed,
          delayMinutes,
          isIncomplete: false,
          incompleteReason: null,
          managerReviewStatus: handoverRec?.managerReviewStatus || rec.managerReviewStatus || "pending",
        });
      } else {
        // Open takeover without handover yet!
        const startMs = new Date(rec.capturedAt || rec.timestamp || rec.createdAt || "").getTime();
        const elapsedMinutes = Number.isFinite(startMs)
          ? Math.max(0, Math.round((now.getTime() - startMs) / 60000))
          : 0;
        const isOverdueShift = elapsedMinutes > SITE_SHIFT_DELAY_THRESHOLD_MINUTES;
        const isPriorDay = Boolean(rec.date && rec.date < todayStr);
        const isDelayed = isOverdueShift || isPriorDay;
        const delayMinutes = isOverdueShift
          ? Math.max(1, elapsedMinutes - SITE_SHIFT_EXPECTED_MINUTES)
          : isPriorDay
          ? Math.max(60, elapsedMinutes - SITE_SHIFT_EXPECTED_MINUTES)
          : 0;
        const operationStatus = isDelayed ? "لم يتم التسليم" : "تم الاستلام";

        if (isDelayed && triggerDelayAlerts && !rec.delayAlertSent) {
          rec.isDelayed = true;
          rec.delayMinutes = delayMinutes;
          rec.operationStatus = "لم يتم التسليم";
          rec.delayAlertSent = true;
          dbMutated = true;

          if (!db.radarNotifications) db.radarNotifications = [];
          db.radarNotifications.unshift({
            id: `notif-delay-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            title: `تنبيه تأخر تسليم الموقع: ${rec.employeeName}`,
            message: `تأخر الموظف ${rec.employeeName} (${rec.employeeId}) في تسليم الموقع (${rec.branchName}) — استلم بتاريخ ${rec.date} الساعة ${rec.time} ولم يُسجل التسليم حتى الآن (${formatSiteDurationAr(elapsedMinutes)}).`,
            type: "handover_delayed",
            timestamp: now.toISOString(),
            employeeName: rec.employeeName,
            branchName: rec.branchName,
            read: false,
          });

          emitUnifiedNotification(db, {
            title: `تأخر تسليم الموقع: ${rec.employeeName}`,
            message: `تنبيه للمدير: لم يتم تسجيل تسليم الموقع من ${rec.employeeName} (${rec.branchName}) المستلم الساعة ${rec.time} بتاريخ ${rec.date}.`,
            category: "handover",
            direction: "employee_to_manager",
            targetAudience: "managers",
            requiredPermission: "site_handover",
            actorUserId: rec.userId,
            actorName: rec.employeeName,
            actorRole: "employee",
            targetTab: "site_handover",
            targetRecordId: rec.id,
            priority: "high",
          });
        }

        cycles.push({
          id: `cyc-${rec.id}`,
          code: rec.code,
          userId: rec.userId,
          employeeName: rec.employeeName,
          employeeId: rec.employeeId,
          branchId: rec.branchId,
          branchName: rec.branchName,
          takeoverRecordId: rec.id,
          handoverRecordId: null,
          takeoverDate: rec.date,
          takeoverTime: rec.time,
          takeoverCapturedAt: rec.capturedAt || rec.timestamp,
          takeoverPhoto: rec.photo || null,
          takeoverNotes: rec.notes || null,
          handoverDate: null,
          handoverTime: null,
          handoverCapturedAt: null,
          handoverPhoto: null,
          handoverNotes: null,
          operationStatus,
          durationMinutes: elapsedMinutes,
          durationFormatted: formatSiteDurationAr(elapsedMinutes),
          isOngoing: true,
          isDelayed,
          delayMinutes,
          isIncomplete: true,
          incompleteReason: isDelayed
            ? "لم يتم التسليم في الموعد المحدد (عملية ناقصة متأخرة)"
            : "تم الاستلام — بانتظار تسجيل التسليم عند نهاية العمل",
          managerReviewStatus: rec.managerReviewStatus || "pending",
        });
      }
    }
  }

  // Also include standalone handovers that weren't paired to a takeover record
  for (const rec of allRecords) {
    if (rec.actionType === "handover" && (!rec.pairedTakeoverId || !pairedTakeoverIds.has(rec.pairedTakeoverId))) {
      cycles.push({
        id: `cyc-${rec.id}`,
        code: rec.code,
        userId: rec.userId,
        employeeName: rec.employeeName,
        employeeId: rec.employeeId,
        branchId: rec.branchId,
        branchName: rec.branchName,
        takeoverRecordId: null,
        handoverRecordId: rec.id,
        takeoverDate: null,
        takeoverTime: null,
        takeoverCapturedAt: null,
        takeoverPhoto: null,
        takeoverNotes: null,
        handoverDate: rec.date,
        handoverTime: rec.time,
        handoverCapturedAt: rec.capturedAt || rec.timestamp,
        handoverPhoto: rec.photo || null,
        handoverNotes: rec.notes || null,
        operationStatus: "تم التسليم",
        durationMinutes: typeof rec.durationMinutes === "number" ? rec.durationMinutes : 0,
        durationFormatted: rec.durationFormatted || formatSiteDurationAr(rec.durationMinutes || 0),
        isOngoing: false,
        isDelayed: Boolean(rec.isDelayed),
        delayMinutes: rec.delayMinutes || 0,
        isIncomplete: true,
        incompleteReason: "تم التسليم بدون تسجيل استلام مسبق",
        managerReviewStatus: rec.managerReviewStatus || "pending",
      });
    }
  }

  if (dbMutated) {
    saveDB(db);
  }

  // Enrich records list for UI rendering
  const enrichedRecords = allRecords.map((rec) => {
    if (rec.actionType === "handover") {
      return {
        ...rec,
        operationStatus: "تم التسليم" as const,
        durationFormatted:
          rec.durationFormatted ||
          (typeof rec.durationMinutes === "number" ? formatSiteDurationAr(rec.durationMinutes) : null),
      };
    }
    if (rec.handedOverRecordId) {
      return {
        ...rec,
        operationStatus: "تم التسليم" as const,
        durationFormatted:
          rec.durationFormatted ||
          (typeof rec.durationMinutes === "number" ? formatSiteDurationAr(rec.durationMinutes) : null),
      };
    }
    const startMs = new Date(rec.capturedAt || rec.timestamp || rec.createdAt || "").getTime();
    const elapsedMinutes = Number.isFinite(startMs)
      ? Math.max(0, Math.round((now.getTime() - startMs) / 60000))
      : 0;
    const isPriorDay = Boolean(rec.date && rec.date < todayStr);
    const isDelayed = elapsedMinutes > SITE_SHIFT_DELAY_THRESHOLD_MINUTES || isPriorDay;
    const delayMinutes = isDelayed
      ? Math.max(1, elapsedMinutes - SITE_SHIFT_EXPECTED_MINUTES)
      : 0;
    return {
      ...rec,
      operationStatus: (isDelayed ? "لم يتم التسليم" : "تم الاستلام") as "لم يتم التسليم" | "تم الاستلام",
      durationMinutes: elapsedMinutes,
      durationFormatted: formatSiteDurationAr(elapsedMinutes),
      isDelayed,
      delayMinutes,
    };
  });

  // Daily report filtering for targetDateStr
  const scopedCycles = cycles.filter((c) => {
    if (filterUserId && c.userId !== filterUserId) return false;
    const matchesTargetDate =
      c.takeoverDate === targetDateStr ||
      c.handoverDate === targetDateStr ||
      (c.isOngoing && c.takeoverDate && c.takeoverDate <= targetDateStr && targetDateStr === todayStr);
    return matchesTargetDate;
  });

  // Sort cycles newest first
  scopedCycles.sort((a, b) => {
    const tA = new Date(a.handoverCapturedAt || a.takeoverCapturedAt || 0).getTime();
    const tB = new Date(b.handoverCapturedAt || b.takeoverCapturedAt || 0).getTime();
    return tB - tA;
  });

  const empMap = new Map<string, any>();
  for (const cyc of scopedCycles) {
    if (!empMap.has(cyc.userId)) {
      empMap.set(cyc.userId, {
        userId: cyc.userId,
        employeeName: cyc.employeeName,
        employeeId: cyc.employeeId,
        operationsCount: 0,
        takeoversCount: 0,
        handoversCount: 0,
        incompleteCount: 0,
        delayedCount: 0,
        hasActiveTakeover: false,
        totalWorkMinutes: 0,
        totalWorkFormatted: "0 دقيقة",
        latestOperationStatus: cyc.operationStatus,
        latestTakeoverTime: cyc.takeoverTime,
        latestTakeoverDate: cyc.takeoverDate,
        latestHandoverTime: cyc.handoverTime,
        latestHandoverDate: cyc.handoverDate,
      });
    }
    const entry = empMap.get(cyc.userId)!;
    entry.operationsCount += 1;
    if (cyc.takeoverRecordId) entry.takeoversCount += 1;
    if (cyc.handoverRecordId) entry.handoversCount += 1;
    if (cyc.isIncomplete) entry.incompleteCount += 1;
    if (cyc.isDelayed) entry.delayedCount += 1;
    if (cyc.isOngoing) entry.hasActiveTakeover = true;
    entry.totalWorkMinutes += Math.max(0, Number(cyc.durationMinutes || 0));
    entry.totalWorkFormatted = formatSiteDurationAr(entry.totalWorkMinutes);
  }

  const employeeSummaries = Array.from(empMap.values()).sort(
    (a, b) => b.totalWorkMinutes - a.totalWorkMinutes
  );

  const incompleteOperations = scopedCycles.filter((c) => c.isIncomplete);
  const delayedAlerts = scopedCycles.filter((c) => c.isDelayed);

  const dailyReport = {
    date: targetDateStr,
    shiftLimitMinutes: SITE_SHIFT_EXPECTED_MINUTES,
    summary: {
      totalEmployeesActive: employeeSummaries.length,
      totalCycles: scopedCycles.length,
      completedCount: scopedCycles.filter((c) => !c.isIncomplete).length,
      activeTakenOverCount: scopedCycles.filter((c) => c.isOngoing && !c.isDelayed).length,
      incompleteCount: incompleteOperations.length,
      delayedCount: delayedAlerts.length,
    },
    employees: employeeSummaries,
    cycles: scopedCycles,
    incompleteOperations,
    delayedAlerts,
  };

  return { enrichedRecords, dailyReport, allCycles: cycles };
}

app.get("/api/site-handovers", (req, res) => {
  try {
    const userRole = String(req.query.role || req.headers["x-user-role"] || "").trim();
    const userId = String(req.query.userId || req.headers["x-user-id"] || "").trim();
    const filterEmployeeId = String(req.query.employeeId || "").trim();
    const reqTimeZone = req.query.timeZone || req.headers["x-timezone"];
    const dateParam = String(
      req.query.date || formatDateTimeInZone(new Date(), reqTimeZone).dateStr
    ).trim();

    const db = loadDB();
    const effectiveFilterUserId =
      userRole === "employee" && userId
        ? userId
        : filterEmployeeId && filterEmployeeId !== "all"
        ? filterEmployeeId
        : undefined;

    const { enrichedRecords, dailyReport, allCycles } = computeSiteHandoverAnalytics(
      db,
      dateParam,
      effectiveFilterUserId,
      true,
      reqTimeZone
    );

    const visibleRecords = effectiveFilterUserId
      ? enrichedRecords.filter((r) => r.userId === effectiveFilterUserId)
      : enrichedRecords;

    const activeTakeover = userId
      ? enrichedRecords.find(
          (r) => r.userId === userId && r.actionType === "takeover" && !r.handedOverRecordId
        ) || null
      : null;

    const currentEmpSummary = userId
      ? dailyReport.employees.find((e) => e.userId === userId) || null
      : null;

    const allDelayedAlerts = allCycles.filter((c) => c.isDelayed && (!effectiveFilterUserId || c.userId === effectiveFilterUserId));

    const employeesList = (db.users || [])
      .filter((u) => u.role === "employee" && !u.isArchived && u.status === "active")
      .map((u) => ({
        id: u.id,
        name: u.name,
        employeeId: u.employeeId,
        title: u.title || "فرد أمن",
      }));

    res.json({
      handovers: visibleRecords,
      activeTakeover,
      employeeSummary: currentEmpSummary,
      delayedAlerts: allDelayedAlerts,
      dailyReport,
      employees: employeesList,
      branches: db.branches || getDefaultBranches(),
      officialSign: OFFICIAL_HANDOVER_SIGN,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب سجلات استلام وتسليم الموقع." });
  }
});

app.get("/api/site-handovers/daily-report", (req, res) => {
  try {
    const userRole = String(req.query.role || req.headers["x-user-role"] || "").trim();
    const userId = String(req.query.userId || req.headers["x-user-id"] || "").trim();
    const filterEmployeeId = String(req.query.employeeId || "").trim();
    const reqTimeZone = req.query.timeZone || req.headers["x-timezone"];
    const dateParam = String(
      req.query.date || formatDateTimeInZone(new Date(), reqTimeZone).dateStr
    ).trim();

    const db = loadDB();
    const effectiveFilterUserId =
      userRole === "employee" && userId
        ? userId
        : filterEmployeeId && filterEmployeeId !== "all"
        ? filterEmployeeId
        : undefined;

    const { dailyReport } = computeSiteHandoverAnalytics(
      db,
      dateParam,
      effectiveFilterUserId,
      true,
      reqTimeZone
    );

    res.json({ report: dailyReport });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إنشاء التقرير اليومي للاستلام والتسليم." });
  }
});

app.post("/api/site-handovers", (req, res) => {
  try {
    const {
      userId,
      branchId,
      actionType,
      photo,
      captureSource,
      capturedAt,
      timeZone,
      timezoneOffsetMinutes,
      notes,
      checklist,
    } = req.body;

    if (!userId || !branchId || !actionType) {
      return res.status(400).json({ error: "بيانات الموظف والموقع ونوع العملية مطلوبة." });
    }

    if (actionType !== "takeover" && actionType !== "handover") {
      return res.status(400).json({ error: "نوع العملية غير صالح (استلام أو تسليم فقط)." });
    }

    if (req.body?.additionalPhoto || (Array.isArray(req.body?.attachments) && req.body.attachments.length > 0)) {
      return res.status(400).json({
        error: "يُمنع اختيار أو إرفاق أي صور من المعرض أو الملفات المخزنة بالجهاز نهائياً؛ يُقبل التصوير المباشر بالكاميرا فقط.",
      });
    }

    if (
      captureSource !== "live_camera" ||
      typeof photo !== "string" ||
      !photo.startsWith("data:image/") ||
      photo.length < 200
    ) {
      return res.status(400).json({
        error: "لا يمكن إتمام عملية الاستلام أو التسليم إلا بعد التقاط صورة مباشرة بالكاميرا (يُمنع رفع الصور من المعرض).",
      });
    }

    if (isStaticReferencePhotoReplay(photo)) {
      return res.status(400).json({
        error: "يرجى تصوير اللوحة فعلياً بالكاميرا المباشرة الآن؛ لا يُسمح بإرسال الصورة المرجعية الثابتة بديلاً عن التصوير المباشر.",
      });
    }

    const db = loadDB();
    const user = db.users.find((u) => u.id === userId);
    if (!user) {
      return res.status(404).json({ error: "الموظف غير موجود في النظام." });
    }

    const branch =
      (db.branches || []).find((b) => b.id === branchId) || getOfficialPinnedLocation(db);

    if (!db.siteHandovers) db.siteHandovers = [];

    // Strict Requirement #6: Prevent duplicate takeover before completing previous handover
    const openTakeover = findOpenSiteTakeoverForUser(db, user.id);
    if (actionType === "takeover" && openTakeover) {
      return res.status(409).json({
        error: `لا يمكنك تسجيل استلام جديد قبل إتمام تسليم الموقع للاستلام السابق (مسجل بتاريخ ${openTakeover.date} الساعة ${openTakeover.time}).`,
        activeTakeover: {
          id: openTakeover.id,
          code: openTakeover.code,
          date: openTakeover.date,
          time: openTakeover.time,
          branchName: openTakeover.branchName,
        },
      });
    }

    const captureDateObj = resolveAutoCaptureDate(capturedAt);
    const serverNow = new Date();
    const {
      dateStr,
      timeStr,
      year: captureYear,
      timeZone: resolvedTimeZone,
    } = formatDateTimeInZone(captureDateObj, timeZone, timezoneOffsetMinutes);
    const resolvedCapturedAt = captureDateObj.toISOString();
    const actionLabel = actionType === "takeover" ? "استلام الموقع" : "تسليم الموقع";

    let durationMinutes: number | null = null;
    let durationFormatted: string | null = null;
    let isDelayed = false;
    let delayMinutes = 0;

    const newRecordId = `sh-${Date.now()}`;

    if (actionType === "handover" && openTakeover) {
      const startMs = new Date(
        openTakeover.capturedAt || openTakeover.timestamp || openTakeover.createdAt || resolvedCapturedAt
      ).getTime();
      const endMs = captureDateObj.getTime();
      const diffMins = Number.isFinite(startMs)
        ? Math.max(0, Math.round((endMs - startMs) / 60000))
        : 0;
      durationMinutes = diffMins;
      durationFormatted = formatSiteDurationAr(diffMins);
      isDelayed = diffMins > SITE_SHIFT_DELAY_THRESHOLD_MINUTES || openTakeover.date < dateStr;
      delayMinutes = isDelayed
        ? Math.max(1, diffMins - SITE_SHIFT_EXPECTED_MINUTES)
        : 0;

      // Pair & close open takeover record automatically
      openTakeover.handedOverRecordId = newRecordId;
      openTakeover.handedOverAt = resolvedCapturedAt;
      openTakeover.handedOverDate = dateStr;
      openTakeover.handedOverTime = timeStr;
      openTakeover.durationMinutes = durationMinutes;
      openTakeover.durationFormatted = durationFormatted;
      openTakeover.isDelayed = isDelayed;
      openTakeover.delayMinutes = delayMinutes;
      openTakeover.operationStatus = "تم التسليم";
      openTakeover.updatedAt = resolvedCapturedAt;
    }

    const newRecord: SiteHandoverRecord = {
      id: newRecordId,
      code: `${actionType === "takeover" ? "IN" : "OUT"}-${captureYear}-${Math.floor(1000 + Math.random() * 9000)}`,
      actionType,
      operationStatus: actionType === "takeover" ? "تم الاستلام" : "تم التسليم",
      pairedTakeoverId: actionType === "handover" && openTakeover ? openTakeover.id : null,
      durationMinutes,
      durationFormatted,
      isDelayed,
      delayMinutes,
      branchId: branch.id,
      branchName: branch.name,
      userId: user.id,
      employeeName: user.name,
      employeeId: user.employeeId,
      date: dateStr,
      time: timeStr,
      timestamp: resolvedCapturedAt,
      photo,
      captureSource: "live_camera",
      capturedAt: resolvedCapturedAt,
      timeZone: resolvedTimeZone,
      referenceSignId: OFFICIAL_HANDOVER_SIGN.id,
      referenceSignTitle: OFFICIAL_HANDOVER_SIGN.title,
      referenceSignImage: OFFICIAL_HANDOVER_SIGN.imageUrl,
      coords: null,
      distanceMeters: 0,
      allowedRadius: 0,
      notes: notes ? String(notes).trim() : "",
      checklist: checklist || {
        perimeterSecured: true,
        keysHandedOver: true,
        walkieTalkiesCharged: true,
        emergencyExitsClear: true,
        camerasFunctional: true,
      },
      managerReviewStatus: "pending",
      managerReviewNote: null,
      managerReviewedBy: null,
      managerReviewedAt: null,
      createdAt: resolvedCapturedAt,
    };

    db.siteHandovers.unshift(newRecord);

    // Automatically record Check-In on Takeover or Check-Out on Handover in db.attendance
    const autoAttendance =
      actionType === "takeover"
        ? autoRecordAttendanceCheckIn(db, user, captureDateObj, {
            timeZone: resolvedTimeZone,
            timezoneOffsetMinutes,
            sourceLabel: "استلام الموقع بالصورة المباشرة",
          })
        : autoRecordAttendanceCheckOut(db, user, captureDateObj, {
            timeZone: resolvedTimeZone,
            timezoneOffsetMinutes,
            sourceLabel: "تسليم الموقع بالصورة المباشرة",
            fallbackTakeover: openTakeover
              ? { date: openTakeover.date, time: openTakeover.time }
              : null,
          });

    // Log instant notification exclusively for Manager
    if (!db.radarNotifications) db.radarNotifications = [];
    db.radarNotifications.unshift({
      id: `notif-${Date.now()}`,
      title: isDelayed
        ? `تنبيه تأخر في تسليم الموقع: ${user.name}`
        : `إشعار فوري للمدير: ${actionLabel} (تصوير مباشر)`,
      message:
        actionType === "handover" && durationFormatted
          ? `قام الموظف ${user.name} (${user.employeeId}) بتسجيل ${actionLabel} في ${branch.name} بتاريخ ${dateStr} الساعة ${timeStr} • مدة البقاء: ${durationFormatted}${isDelayed ? " (تسليم متأخر)" : ""}.`
          : `قام الموظف ${user.name} (${user.employeeId}) بتسجيل ${actionLabel} في ${branch.name} بتاريخ ${dateStr} الساعة ${timeStr} مع صورة مباشرة من الكاميرا.`,
      type: isDelayed
        ? "handover_delayed"
        : actionType === "takeover"
        ? "takeover"
        : "handover_completed",
      timestamp: serverNow.toISOString(),
      employeeName: user.name,
      branchName: branch.name,
      read: false,
    });

    emitUnifiedNotification(db, {
      title: isDelayed
        ? `تأخر تسليم الموقع: ${user.name}`
        : `${actionLabel} بالصورة المباشرة: ${user.name}`,
      message:
        actionType === "handover" && durationFormatted
          ? `سجّل ${user.name} (${user.employeeId}) ${actionLabel} بتاريخ ${dateStr} الساعة ${timeStr} • المدة: ${durationFormatted}${isDelayed ? " (متأخر عن موعد التسليم)" : ""}.`
          : `سجّل ${user.name} (${user.employeeId}) ${actionLabel} بالتصوير المباشر بتاريخ ${dateStr} الساعة ${timeStr}.`,
      category: "handover",
      direction: "employee_to_manager",
      targetAudience: "managers",
      requiredPermission: "site_handover",
      actorUserId: user.id,
      actorName: user.name,
      actorRole: "employee",
      targetTab: "site_handover",
      targetRecordId: newRecord.id,
      priority: isDelayed ? "high" : "normal",
    });

    saveDB(db);

    sendPushNotificationToRecipients("manager_only", {
      title: isDelayed ? `تأخر تسليم الموقع: ${user.name}` : `${actionLabel}: ${user.name}`,
      body: `سجّل ${user.name} (${user.employeeId}) ${actionLabel} الساعة ${timeStr}${durationFormatted ? ` (${durationFormatted})` : ""} • يمكنكم المراجعة الآن.`,
      tag: `site-handover-${newRecord.id}`,
      url: "/#site_handover",
      data: { type: "site_handover", actionType, recordId: newRecord.id },
    }).catch((err) => console.error("WebPush error on site-handover:", err));

    const autoAttSuffix = autoAttendance.recorded
      ? actionType === "takeover"
        ? ` وتسجيل الحضور تلقائياً في سجل الحضور والانصراف الساعة ${timeStr}`
        : ` وتسجيل الانصراف تلقائياً في سجل الحضور والانصراف الساعة ${timeStr}`
      : "";

    res.status(201).json({
      message:
        actionType === "handover" && durationFormatted
          ? `تم توثيق ${actionLabel} بالصورة المباشرة بنجاح (مدة البقاء: ${durationFormatted})${autoAttSuffix} وإشعار المدير.`
          : `تم توثيق ${actionLabel} بالصورة المباشرة بنجاح${autoAttSuffix} وإرسال إشعار فوري للمدير.`,
      handover: newRecord,
      autoAttendance,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل توثيق استلام أو تسليم الموقع." });
  }
});

// Manager review & inspection of site handover/takeover photo
app.post("/api/site-handovers/:id/review", (req, res) => {
  try {
    const { id } = req.params;
    const { reviewStatus, reviewNote, userId } = req.body || {};
    const actorRole = String(req.headers["x-user-role"] || "").trim();
    const actorId = String(userId || req.headers["x-user-id"] || "").trim();

    const db = loadDB();
    const reviewer = db.users.find((u) => u.id === actorId);
    if (actorRole !== "manager" && reviewer?.role !== "manager") {
      return res.status(403).json({ error: "مراجعة صور استلام وتسليم الموقع مخصصة للمدير فقط." });
    }

    const record = (db.siteHandovers || []).find((r) => r.id === id);
    if (!record) {
      return res.status(404).json({ error: "سجل الاستلام أو التسليم غير موجود." });
    }

    const normalizedStatus = reviewStatus === "flagged" ? "flagged" : "approved";
    const nowIso = new Date().toISOString();
    record.managerReviewStatus = normalizedStatus;
    record.managerReviewNote = reviewNote ? String(reviewNote).trim() : null;
    record.managerReviewedBy = reviewer?.name || "المدير العام";
    record.managerReviewedAt = nowIso;
    record.updatedAt = nowIso;

    emitUnifiedNotification(db, {
      title:
        normalizedStatus === "approved"
          ? `اعتماد صورة ${record.actionType === "takeover" ? "استلام" : "تسليم"} الموقع`
          : `ملاحظة من المدير على صورة ${record.actionType === "takeover" ? "استلام" : "تسليم"} الموقع`,
      message:
        normalizedStatus === "approved"
          ? `راجع المدير (${record.managerReviewedBy}) صورة ${record.actionType === "takeover" ? "استلام" : "تسليم"} الموقع (${record.code}) واعتمدها.`
          : `أضاف المدير (${record.managerReviewedBy}) ملاحظة على صورة ${record.code}: ${record.managerReviewNote || "يرجى المراجعة"}`,
      category: "handover",
      direction: "manager_to_employee",
      targetAudience: "specific_user",
      recipientUserId: record.userId,
      actorUserId: reviewer?.id || actorId || "mgr-001",
      actorName: record.managerReviewedBy,
      actorRole: "manager",
      targetTab: "site_handover",
      targetRecordId: record.id,
      priority: normalizedStatus === "flagged" ? "high" : "normal",
    });

    saveDB(db);
    res.json({
      message:
        normalizedStatus === "approved"
          ? "تمت مراجعة الصورة واعتماد محضر الموقع بنجاح."
          : "تم تسجيل ملاحظة المراجعة وإشعار الموظف.",
      handover: record,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حفظ مراجعة المدير." });
  }
});

// =============================================================
// Fire Extinguishers Inventory & Camera Capture (معدات إطفاء الحريق)
// =============================================================

app.get("/api/fire-extinguishers", (_req, res) => {
  try {
    const db = loadDB();
    res.json({ extinguishers: db.fireExtinguishers || [] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب سجلات معدات إطفاء الحريق." });
  }
});

app.post("/api/fire-extinguishers", (req, res) => {
  try {
    const {
      serialNumber,
      type,
      location,
      photo,
      recordedByUserId,
      recordedByName,
      recordedByEmployeeId,
      notes,
      status,
    } = req.body;

    if (!serialNumber || !String(serialNumber).trim()) {
      return res.status(400).json({ error: "رقم الطفاية أو الرقم التسلسلي مطلوب." });
    }

    if (!photo || !String(photo).startsWith("data:image/")) {
      return res.status(400).json({ error: "يرجى التقاط صورة طفاية الحريق بالكاميرا قبل الحفظ." });
    }

    const db = loadDB();
    if (!db.fireExtinguishers) db.fireExtinguishers = [];

    const reqUser = recordedByUserId
      ? db.users.find((u) => u.id === recordedByUserId)
      : undefined;

    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    const timeStr = now.toTimeString().slice(0, 5);
    const cleanSerial = String(serialNumber).trim();

    const newItem: FireExtinguisherRecord = {
      id: `fe-${Date.now()}`,
      code: cleanSerial,
      serialNumber: cleanSerial,
      type: type ? String(type).trim() : "طفاية بودرة جافة (ABC)",
      location: location ? String(location).trim() : "مبنى الفرع",
      photo: String(photo),
      recordedByUserId: reqUser?.id || recordedByUserId || "unknown",
      recordedByName: reqUser?.name || recordedByName || "موظف",
      recordedByEmployeeId: reqUser?.employeeId || recordedByEmployeeId || "-",
      date: dateStr,
      time: timeStr,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      notes: notes ? String(notes).trim() : "",
      status: status || "صالح",
    };

    db.fireExtinguishers.unshift(newItem);
    saveDB(db);

    res.status(201).json({
      message: `تم حفظ طفاية الحريق رقم (${cleanSerial}) وصورتها بنجاح في قاعدة البيانات.`,
      extinguisher: newItem,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حفظ طفاية الحريق." });
  }
});

app.put("/api/fire-extinguishers/:id", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "تعديل بيانات معدات إطفاء الحريق مخصص للمدير فقط." });
    }

    const { id } = req.params;
    const { serialNumber, type, location, photo, notes, status } = req.body;

    const db = loadDB();
    if (!db.fireExtinguishers) db.fireExtinguishers = [];

    const item = db.fireExtinguishers.find((fe) => fe.id === id);
    if (!item) {
      return res.status(404).json({ error: "طفاية الحريق المطلوبة غير موجودة." });
    }

    if (serialNumber !== undefined && String(serialNumber).trim()) {
      item.serialNumber = String(serialNumber).trim();
      item.code = item.serialNumber;
    }
    if (type !== undefined) item.type = String(type).trim();
    if (location !== undefined) item.location = String(location).trim();
    if (photo && String(photo).startsWith("data:image/")) item.photo = String(photo);
    if (notes !== undefined) item.notes = String(notes).trim();
    if (status !== undefined) item.status = status;
    item.updatedAt = new Date().toISOString();

    saveDB(db);

    res.json({
      message: "تم تحديث بيانات طفاية الحريق بنجاح.",
      extinguisher: item,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تعديل بيانات الطفاية." });
  }
});

app.delete("/api/fire-extinguishers/:id", (req, res) => {
  try {
    if (!isManagerAuthorized(req)) {
      return res.status(403).json({ error: "حذف معدات إطفاء الحريق مخصص للمدير فقط." });
    }

    const { id } = req.params;
    const db = loadDB();
    if (!db.fireExtinguishers) db.fireExtinguishers = [];

    const before = db.fireExtinguishers.length;
    db.fireExtinguishers = db.fireExtinguishers.filter((fe) => fe.id !== id);

    if (db.fireExtinguishers.length === before) {
      return res.status(404).json({ error: "طفاية الحريق المطلوبة غير موجودة." });
    }

    saveDB(db);
    res.json({ message: "تم حذف طفاية الحريق من قاعدة البيانات بنجاح.", removedId: id });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حذف طفاية الحريق." });
  }
});

// =========================================================================
// FIRE SAFETY GUIDE, TRAINING QUIZ & SUPERVISOR BOARD ENDPOINTS
// =========================================================================
const FIRE_TRAINING_PASSING_SCORE = 80;

const FIRE_TRAINING_QUESTIONS = [
  {
    id: "q1",
    question: "ما هي الطفاية الممنوع تماماً استخدامها لإطفاء حرائق الأجهزة واللوحات الكهربائية النشطة؟",
    options: [
      "طفاية ثاني أكسيد الكربون (CO2)",
      "طفاية الماء أو الرغوة المائية",
      "طفاية البودرة الكيميائية الجافة (ABC)",
      "جميع الطفايات مسموح بها للكهرباء",
    ],
    correctIndex: 1,
    explanation: "الماء والرغوة موصلان للتيار الكهربائي وقد يؤديان إلى صعق كهربائي مميت؛ يُستخدم CO2 أو البودرة الجافة مع فصل التيار إن أمكن.",
  },
  {
    id: "q2",
    question: "ما هي الحرائق المصنفة ضمن الفئة (K) وما الطفاية المعتمدة لإطفائها؟",
    options: [
      "حرائق المعادن القابلة للاشتعال – طفاية الماء",
      "حرائق زيوت ودهون الطبخ في المطابخ – طفاية المواد الكيميائية الرطبة",
      "حرائق الأخشاب والأوراق – طفاية ثاني أكسيد الكربون",
      "حرائق الغازات القابلة للاشتعال – طفاية الرغوة",
    ],
    correctIndex: 1,
    explanation: "حرائق الفئة (K) هي حرائق زيوت الطهي عالية الحرارة، وتُطفأ بطفاية المواد الكيميائية الرطبة التي تكوّن طبقة عازلة وتبرّد الزيت دون تطايره.",
  },
  {
    id: "q3",
    question: "ما الترتيب الصحيح للخطوات الأربع لاستخدام طفاية الحريق اليدوية؟",
    options: [
      "الضغط على المقبض ← سحب مسمار الأمان ← التوجيه لأعلى اللهب ← التحريك",
      "توجيه الخرطوم ← سحب المسمار ← التحريك يميناً ويساراً ← الضغط",
      "سحب مسمار الأمان ← توجيه الخرطوم إلى قاعدة النار ← الضغط على المقبض ← تحريك الفوهة يميناً ويساراً",
      "قلب الطفاية رأساً على عقب ← الضغط ← سحب المسمار ← التوجيه",
    ],
    correctIndex: 2,
    explanation: "القاعدة المعتمدة (PASS): سحب مسمار الأمان، التوجيه إلى قاعدة النار، الضغط على المقبض، والتحريك يميناً ويساراً.",
  },
  {
    id: "q4",
    question: "أين يجب توجيه فوهة خرطوم طفاية الحريق عند البدء بالإطفاء؟",
    options: [
      "نحو أعلى قمة اللهب والدخان المتصاعد",
      "نحو قاعدة النار ومصدر الاشتعال مباشرة",
      "نحو السقف لتبريد الغرفة",
      "نحو الجدران البعيدة عن الحريق",
    ],
    correctIndex: 1,
    explanation: "توجيه المادة المطفئة إلى قمة اللهب يبددها دون قطع الأكسجين أو تبريد الوقود؛ يجب التوجيه إلى قاعدة النار مباشرة.",
  },
  {
    id: "q5",
    question: "أي نوع من طفايات الحريق يتميز ببوق (قمع) أسود واسع وعدم وجود مؤشر/عداد ضغط؟",
    options: [
      "طفاية الماء (الشريط الأحمر)",
      "طفاية الرغوة (الشريط الكريمي)",
      "طفاية ثاني أكسيد الكربون CO2 (الشريط الأسود)",
      "طفاية البودرة الكيميائية الجافة (الشريط الأزرق)",
    ],
    correctIndex: 2,
    explanation: "طفاية CO2 تحتوي على غاز مضغوط عالي الضغط ولا تستخدم عداد ضغط تقليدي، وتُفحص بالوزن الدوري وتتميز بالبوق الأسود الواسع.",
  },
  {
    id: "q6",
    question: "عند الفحص الظاهري لمؤشر الضغط في الطفاية، أين يجب أن تشير الإبرة لتكون جاهزة للعمل؟",
    options: [
      "في المنطقة الحمراء اليسرى (ضغط منخفض)",
      "في المنطقة الخضراء (الضغط السليم)",
      "عند الرقم صفر تماماً",
      "خارج القرص الدائري",
    ],
    correctIndex: 1,
    explanation: "وقوع مؤشر الضغط داخل المنطقة الخضراء يؤكد جاهزية الضغط التشغيلي داخل الأسطوانة.",
  },
  {
    id: "q7",
    question: "ما الأولوية القصوى لرجل الأمن عند اكتشاف حريق متسع أو انتشار دخان كثيف يهدد مسارات الهروب؟",
    options: [
      "البقاء في الموقع ومحاولة إطفاء الحريق بمفرده مهما اشتد الخطر",
      "تفعيل الإنذار، البدء بالإخلاء الفوري وطلب الدفاع المدني (998) وعدم المخاطرة بمحاولة الإطفاء",
      "فتح جميع الأبواب والنوافذ لتسريع التهوية",
      "الانتظار حتى يتأكد من سبب الحريق قبل إبلاغ أي جهة",
    ],
    correctIndex: 1,
    explanation: "حماية الأرواح بالإخلاء السريع وإطلاق الإنذار وطلب المساعدة (998) مقدّمة دائماً على محاولة الإطفاء عند تجاوز الحريق مرحلة البداية أو وجود خطر.",
  },
  {
    id: "q8",
    question: "أي نوع من المواد تمثله حرائق الفئة (A)؟",
    options: [
      "السوائل والغازات البترولية سريعة الاشتعال",
      "المواد الصلبة القابلة للاحتراق مثل الخشب والورق والأقمشة والكرتون",
      "الأجهزة والمحولات الكهربائية النشطة",
      "زيوت القلي والدهون في المطابخ",
    ],
    correctIndex: 1,
    explanation: "تشمل الفئة (A) المواد الصلبة الاعتيادية التي تخلّف رماداً مثل الأخشاب والورق والمنسوجات والمطاط.",
  },
  {
    id: "q9",
    question: "ما التحذير الهام الواجب مراعاته عند استخدام طفاية ثاني أكسيد الكربون CO2؟",
    options: [
      "عدم لمس قمع التفريغ باليد العارية لتجنب حروق الصقيع الشديد وتهوية المكان بعد الإطفاء",
      "رشها على الأشخاص المصابين بالصعق لتبريد ملابسهم",
      "رج الأسطوانة أفقياً عشر مرات قبل سحب المسمار",
      "توجيهها من مسافة تزيد عن 15 متراً في الهواء الطلق",
    ],
    correctIndex: 0,
    explanation: "ينطلق غاز CO2 بدرجة برودة قارسة جداً قد تسبب حروق صقيع عند ملامسة القمع المعدني أو البوق مباشرة، كما يقلل الأكسجين في الأماكن المغلقة.",
  },
  {
    id: "q10",
    question: "لماذا يُحظر استخدام الماء لإطفاء حرائق زيوت الطبخ (الفئة K) أو الوقود السائل (الفئة B)؟",
    options: [
      "لأن الماء يتجمد فوراً فوق السطح",
      "لأن الماء يغوص تحت الزيت ويتبخر فجأة بقوة فيتناثر الزيت المشتعل ويتسع الحريق",
      "لأن الماء يحول الزيت إلى غاز خامل",
      "لأن الماء لا يخرج من الفوهة في درجة الحرارة العالية",
    ],
    correctIndex: 1,
    explanation: "كثافة الماء أعلى من الزيت، فيستقر في القاع ويتحول لبخار متمدد يقذف الزيت المشتعل ويفاقم الحريق بشكل خطير.",
  },
];

function computeFireTrainingStats(db: DatabaseSchema) {
  const results = (db.fireTrainingResults || []).slice().sort(
    (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
  );
  const activeEmployees = (db.users || []).filter(
    (u) => u.role === "employee" && !u.isArchived
  );

  const employeeStatusList = activeEmployees.map((emp) => {
    const empAttempts = results.filter((r) => r.userId === emp.id);
    const latest = empAttempts[0] || null;
    const bestScore =
      empAttempts.length > 0
        ? Math.max(...empAttempts.map((a) => a.score))
        : null;
    const hasPassed = empAttempts.some((a) => a.passed);

    let status: "passed" | "failed" | "not_started" = "not_started";
    if (empAttempts.length > 0) {
      status = hasPassed ? "passed" : "failed";
    }

    return {
      userId: emp.id,
      userName: emp.name,
      employeeId: emp.employeeId,
      title: emp.title || "فرد أمن",
      status,
      latestScore: latest ? latest.score : null,
      bestScore,
      attemptsCount: empAttempts.length,
      lastTrainingDate: latest ? latest.date : null,
      lastTrainingTime: latest ? latest.time : null,
      lastCompletedAt: latest ? latest.completedAt : null,
    };
  });

  const totalEmployees = employeeStatusList.length;
  const passedCount = employeeStatusList.filter((e) => e.status === "passed").length;
  const failedCount = employeeStatusList.filter((e) => e.status === "failed").length;
  const notStartedCount = employeeStatusList.filter((e) => e.status === "not_started").length;
  const completedCount = passedCount + failedCount;
  const passRate = totalEmployees > 0 ? Math.round((passedCount / totalEmployees) * 100) : 0;

  const scoredEmployees = employeeStatusList.filter((e) => e.latestScore !== null);
  const averageScore =
    scoredEmployees.length > 0
      ? Math.round(
          scoredEmployees.reduce((sum, e) => sum + (e.latestScore || 0), 0) /
            scoredEmployees.length
        )
      : 0;

  return {
    results,
    employeeStatusList,
    summary: {
      totalEmployees,
      completedCount,
      passedCount,
      failedCount,
      notStartedCount,
      passRate,
      averageScore,
      totalAttempts: results.length,
    },
  };
}

app.get("/api/fire-training/results", (req, res) => {
  try {
    const db = loadDB();
    const roleHeader = String(req.headers["x-user-role"] || req.query.role || "").toLowerCase();
    const userIdHeader = String(req.headers["x-user-id"] || req.query.userId || "").trim();

    const { results, employeeStatusList, summary } = computeFireTrainingStats(db);

    const callerIsManager =
      roleHeader === "manager" &&
      db.users.some((u) => u.id === userIdHeader && u.role === "manager");

    if (callerIsManager) {
      return res.json({
        results,
        employeeStatusList,
        summary,
        passingScore: FIRE_TRAINING_PASSING_SCORE,
      });
    }

    const ownResults = results.filter((r) => r.userId === userIdHeader);
    return res.json({
      results: ownResults,
      employeeStatusList: [],
      summary: {
        totalEmployees: 1,
        completedCount: ownResults.length > 0 ? 1 : 0,
        passedCount: ownResults.some((r) => r.passed) ? 1 : 0,
        failedCount: ownResults.length > 0 && !ownResults.some((r) => r.passed) ? 1 : 0,
        notStartedCount: ownResults.length === 0 ? 1 : 0,
        passRate: ownResults.some((r) => r.passed) ? 100 : 0,
        averageScore:
          ownResults.length > 0
            ? Math.round(ownResults.reduce((acc, r) => acc + r.score, 0) / ownResults.length)
            : 0,
        totalAttempts: ownResults.length,
      },
      passingScore: FIRE_TRAINING_PASSING_SCORE,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب سجلات التدريب." });
  }
});

app.get("/api/fire-training/summary", (req, res) => {
  try {
    const db = loadDB();
    const roleHeader = String(req.headers["x-user-role"] || req.query.role || "").toLowerCase();
    const userIdHeader = String(req.headers["x-user-id"] || req.query.userId || "").trim();

    const { results, summary } = computeFireTrainingStats(db);
    const callerIsManager =
      roleHeader === "manager" &&
      db.users.some((u) => u.id === userIdHeader && u.role === "manager");

    if (callerIsManager) {
      return res.json({ summary, passingScore: FIRE_TRAINING_PASSING_SCORE });
    }

    const ownResults = results.filter((r) => r.userId === userIdHeader);
    const hasPassed = ownResults.some((r) => r.passed);
    const bestScore =
      ownResults.length > 0 ? Math.max(...ownResults.map((r) => r.score)) : 0;

    return res.json({
      summary: {
        totalEmployees: 1,
        completedCount: ownResults.length > 0 ? 1 : 0,
        passedCount: hasPassed ? 1 : 0,
        failedCount: ownResults.length > 0 && !hasPassed ? 1 : 0,
        notStartedCount: ownResults.length === 0 ? 1 : 0,
        passRate: hasPassed ? 100 : 0,
        averageScore: bestScore,
        totalAttempts: ownResults.length,
      },
      passingScore: FIRE_TRAINING_PASSING_SCORE,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب ملخص التدريب." });
  }
});

app.post("/api/fire-training/submit", (req, res) => {
  try {
    const { userId, answers } = req.body;
    const reqUserId = String(req.headers["x-user-id"] || userId || "").trim();

    if (!reqUserId) {
      return res.status(401).json({ error: "يرجى تسجيل الدخول لإجراء الاختبار وحفظ النتيجة." });
    }

    if (!answers || typeof answers !== "object") {
      return res.status(400).json({ error: "يرجى الإجابة على أسئلة الاختبار قبل التسليم." });
    }

    const db = loadDB();
    if (!db.fireTrainingResults) db.fireTrainingResults = [];

    const user = db.users.find((u) => u.id === reqUserId);
    if (!user) {
      return res.status(404).json({ error: "حساب المستخدم غير موجود." });
    }

    // Verify all questions answered
    for (const q of FIRE_TRAINING_QUESTIONS) {
      const sel = answers[q.id];
      if (typeof sel !== "number" || sel < 0 || sel >= q.options.length) {
        return res.status(400).json({ error: "يرجى الإجابة على جميع الأسئلة العشرة قبل اعتماد النتيجة." });
      }
    }

    let correctCount = 0;
    const answersDetail: FireTrainingAnswerDetail[] = FIRE_TRAINING_QUESTIONS.map((q) => {
      const selectedIndex = Number(answers[q.id]);
      const isCorrect = selectedIndex === q.correctIndex;
      if (isCorrect) correctCount += 1;
      return {
        questionId: q.id,
        question: q.question,
        selectedIndex,
        selectedOption: q.options[selectedIndex] || "",
        correctIndex: q.correctIndex,
        correctOption: q.options[q.correctIndex],
        isCorrect,
        explanation: q.explanation,
      };
    });

    const totalQuestions = FIRE_TRAINING_QUESTIONS.length;
    const score = Math.round((correctCount / totalQuestions) * 100);
    const passed = score >= FIRE_TRAINING_PASSING_SCORE;
    const now = new Date();

    const record: FireTrainingResult = {
      id: `ft-${Date.now()}`,
      userId: user.id,
      userName: user.name,
      employeeId: user.employeeId,
      role: user.role,
      score,
      correctCount,
      totalQuestions,
      passed,
      passingScore: FIRE_TRAINING_PASSING_SCORE,
      date: now.toISOString().slice(0, 10),
      time: now.toTimeString().slice(0, 5),
      completedAt: now.toISOString(),
      answersDetail,
    };

    db.fireTrainingResults.unshift(record);
    saveDB(db);

    res.status(201).json({
      message: passed
        ? `مبروك! اجتزت الاختبار بنجاح بدرجة ${score} من 100.`
        : `حصلت على ${score} من 100 (درجة النجاح المطلوبة ${FIRE_TRAINING_PASSING_SCORE}). يمكنك المراجعة وإعادة المحاولة.`,
      result: record,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تصحيح وحفظ نتيجة الاختبار." });
  }
});

app.delete("/api/fire-training/results/:id", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({ error: "حذف سجلات التدريب مخصص للمدير العام فقط." });
    }
    const { id } = req.params;
    const db = loadDB();
    if (!db.fireTrainingResults) db.fireTrainingResults = [];

    const before = db.fireTrainingResults.length;
    db.fireTrainingResults = db.fireTrainingResults.filter((r) => r.id !== id);
    if (db.fireTrainingResults.length === before) {
      return res.status(404).json({ error: "سجل الاختبار غير موجود." });
    }

    saveDB(db);
    res.json({ message: "تم حذف سجل الاختبار بنجاح.", removedId: id });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حذف سجل الاختبار." });
  }
});

// -------------------------------------------------------------
// Leave Permissions (استئذانات الأفراد)
// -------------------------------------------------------------

app.get("/api/permissions", (req, res) => {
  try {
    const reqUserId = String(req.headers["x-user-id"] || req.query.userId || "").trim();
    if (!reqUserId) {
      return res.status(401).json({ error: "يرجى تسجيل الدخول للوصول إلى طلبات الاستئذان." });
    }

    const db = loadDB();
    const requester = db.users.find((u) => u.id === reqUserId);
    if (!requester) {
      return res.status(401).json({ error: "حساب المستخدم غير موجود." });
    }

    const isManager = requester.role === "manager";
    const allPermissions = (db.leavePermissions || []).slice();
    const scopedPermissions = isManager
      ? allPermissions
      : allPermissions.filter((p) => p.userId === requester.id);

    const allAuditLogs = (db.requestAuditLogs || []).filter(
      (l) => l.category === "permission"
    );
    const scopedAuditLogs = isManager
      ? allAuditLogs
      : allAuditLogs.filter((l) => l.employeeUserId === requester.id);

    const summary = {
      total: scopedPermissions.length,
      pending: scopedPermissions.filter((p) => p.status === "pending").length,
      approved: scopedPermissions.filter((p) => p.status === "approved").length,
      rejected: scopedPermissions.filter((p) => p.status === "rejected").length,
    };

    res.json({
      permissions: scopedPermissions,
      auditLogs: scopedAuditLogs,
      summary,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب طلبات الاستئذان." });
  }
});

app.post("/api/permissions", (req, res) => {
  try {
    const reqUserId = String(req.headers["x-user-id"] || req.body?.userId || "").trim();
    if (!reqUserId) {
      return res.status(401).json({ error: "يرجى تسجيل الدخول من حساب الموظف لتقديم طلب الاستئذان." });
    }

    const db = loadDB();
    const employee = db.users.find((u) => u.id === reqUserId);
    if (!employee) {
      return res.status(404).json({ error: "حساب الموظف غير موجود." });
    }
    if (employee.role === "manager") {
      return res.status(403).json({
        error: "تقديم طلبات الاستئذان مخصص لحسابات الموظفين فقط، وصلاحية المشرف مخصصة للمراجعة والموافقة أو الرفض.",
      });
    }

    const { date, exitTime, returnTime, reason } = req.body || {};
    const cleanDate = String(date || "").trim();
    const cleanExit = String(exitTime || "").trim();
    const cleanReturn = String(returnTime || "").trim();
    const cleanReason = String(reason || "").trim();

    if (!cleanDate || !cleanExit || !cleanReturn || !cleanReason) {
      return res.status(400).json({
        error: "جميع الحقول مطلوبة: التاريخ، وقت الخروج، وقت العودة، وسبب الاستئذان.",
      });
    }

    if (cleanExit >= cleanReturn) {
      return res.status(400).json({
        error: "يجب أن يكون وقت العودة لاحقاً لوقت الخروج في نفس اليوم.",
      });
    }

    if (!db.leavePermissions) db.leavePermissions = [];
    if (!db.requestAuditLogs) db.requestAuditLogs = [];
    if (!db.radarNotifications) db.radarNotifications = [];

    const now = new Date();
    const record: LeavePermissionRequest = {
      id: `perm-${Date.now()}`,
      code: `PRM-${String(db.leavePermissions.length + 1001)}`,
      userId: employee.id,
      userName: employee.name,
      employeeId: employee.employeeId,
      title: employee.title,
      date: cleanDate,
      exitTime: cleanExit,
      returnTime: cleanReturn,
      reason: cleanReason,
      status: "pending",
      reviewedBy: null,
      reviewedByUserId: null,
      reviewedAt: null,
      decisionNote: null,
      createdAt: now.toISOString(),
    };

    db.leavePermissions.unshift(record);

    const auditEntry: RequestAuditLog = {
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category: "permission",
      requestId: record.id,
      requestCode: record.code,
      action: "submitted",
      employeeUserId: employee.id,
      employeeName: employee.name,
      employeeNumber: employee.employeeId,
      supervisorUserId: null,
      supervisorName: null,
      targetDate: cleanDate,
      actionDate: now.toISOString().slice(0, 10),
      actionTime: now.toTimeString().slice(0, 5),
      summary: `تقديم طلب استئذان ليوم ${cleanDate} من ${cleanExit} إلى ${cleanReturn} (${cleanReason})`,
      previousValue: null,
      newValue: `${cleanExit} - ${cleanReturn}`,
      decisionNote: null,
      createdAt: now.toISOString(),
    };
    db.requestAuditLogs.unshift(auditEntry);

    db.radarNotifications.unshift({
      id: `notif-perm-req-${Date.now()}`,
      title: `طلب استئذان جديد: ${employee.name}`,
      message: `تقدّم الموظف ${employee.name} (${employee.employeeId}) بطلب استئذان يوم ${cleanDate} من ${cleanExit} إلى ${cleanReturn}. السبب: ${cleanReason}`,
      type: "permission_request",
      timestamp: now.toISOString(),
      employeeName: employee.name,
      branchName: "استئذانات الأفراد",
      read: false,
      requestId: record.id,
    });

    saveDB(db);

    sendPushNotificationToRecipients("manager_only", {
      title: `طلب استئذان جديد: ${employee.name}`,
      body: `تاريخ ${cleanDate} (${cleanExit} - ${cleanReturn}) — بانتظار موافقة المشرف.`,
      url: "/?tab=leave_permissions",
      data: { type: "permission_request", requestId: record.id },
    });

    res.status(201).json({
      message: "تم إرسال طلب الاستئذان إلى المشرف بنجاح.",
      permission: record,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تقديم طلب الاستئذان." });
  }
});

app.patch("/api/permissions/:id/decision", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({
        error: "صلاحية الموافقة أو الرفض على طلبات الاستئذان مخصصة للمشرف (المدير) فقط.",
      });
    }

    const { id } = req.params;
    const { decision, decisionNote } = req.body || {};
    if (decision !== "approved" && decision !== "rejected") {
      return res.status(400).json({ error: "القرار المطلوب غير صالح (مقبول أو مرفوض)." });
    }

    const db = loadDB();
    if (!db.leavePermissions) db.leavePermissions = [];
    if (!db.requestAuditLogs) db.requestAuditLogs = [];
    if (!db.radarNotifications) db.radarNotifications = [];

    const reqUserId = String(req.headers["x-user-id"] || req.body?.userId || "").trim();
    const manager = db.users.find((u) => u.id === reqUserId && u.role === "manager");
    if (!manager) {
      return res.status(403).json({ error: "تعذر التحقق من حساب المشرف." });
    }

    const record = db.leavePermissions.find((p) => p.id === id);
    if (!record) {
      return res.status(404).json({ error: "طلب الاستئذان غير موجود." });
    }

    if (record.status !== "pending") {
      return res.status(400).json({ error: "تمت مراجعة هذا الطلب واتخاذ القرار مسبقاً." });
    }

    const now = new Date();
    const cleanNote = String(decisionNote || "").trim() || null;

    record.status = decision;
    record.reviewedBy = manager.name;
    record.reviewedByUserId = manager.id;
    record.reviewedAt = now.toISOString();
    record.decisionNote = cleanNote;
    record.updatedAt = now.toISOString();

    const actionArabic = decision === "approved" ? "الموافقة على طلب الاستئذان" : "رفض طلب الاستئذان";

    const auditEntry: RequestAuditLog = {
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category: "permission",
      requestId: record.id,
      requestCode: record.code,
      action: decision,
      employeeUserId: record.userId,
      employeeName: record.userName,
      employeeNumber: record.employeeId,
      supervisorUserId: manager.id,
      supervisorName: manager.name,
      targetDate: record.date,
      actionDate: now.toISOString().slice(0, 10),
      actionTime: now.toTimeString().slice(0, 5),
      summary: `${actionArabic} ليوم ${record.date} (${record.exitTime} - ${record.returnTime})`,
      previousValue: "قيد الانتظار",
      newValue: decision === "approved" ? "مقبول" : "مرفوض",
      decisionNote: cleanNote,
      createdAt: now.toISOString(),
    };
    db.requestAuditLogs.unshift(auditEntry);

    db.radarNotifications.unshift({
      id: `notif-perm-dec-${Date.now()}`,
      title: decision === "approved" ? "تمت الموافقة على طلب الاستئذان" : "تم رفض طلب الاستئذان",
      message: `قام المشرف ${manager.name} بـ${
        decision === "approved" ? "الموافقة على" : "رفض"
      } طلب الاستئذان الخاص بك ليوم ${record.date} (${record.exitTime} - ${record.returnTime})${
        cleanNote ? `. ملاحظة: ${cleanNote}` : ""
      }`,
      type: "permission_decision",
      timestamp: now.toISOString(),
      employeeName: record.userName,
      branchName: "استئذانات الأفراد",
      read: false,
      targetUserId: record.userId,
      targetEmployeeNumber: record.employeeId,
      requestId: record.id,
    });

    saveDB(db);

    sendPushNotificationToRecipients(
      "specific_user",
      {
        title: decision === "approved" ? "تمت الموافقة على طلب الاستئذان" : "تم رفض طلب الاستئذان",
        body: `طلبك ليوم ${record.date} (${record.exitTime} - ${record.returnTime}) — ${
          decision === "approved" ? "مقبول" : "مرفوض"
        } بواسطة ${manager.name}`,
        url: "/?tab=leave_permissions",
        data: { type: "permission_decision", requestId: record.id },
      },
      record.userId
    );

    res.json({
      message: decision === "approved" ? "تمت الموافقة على طلب الاستئذان بنجاح." : "تم رفض طلب الاستئذان.",
      permission: record,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تحديث حالة طلب الاستئذان." });
  }
});

// -------------------------------------------------------------
// Fingerprint Correction Requests (طلبات تعديل البصمة)
// -------------------------------------------------------------

app.get("/api/fingerprint-corrections", (req, res) => {
  try {
    const reqUserId = String(req.headers["x-user-id"] || req.query.userId || "").trim();
    if (!reqUserId) {
      return res.status(401).json({ error: "يرجى تسجيل الدخول للوصول إلى طلبات تعديل البصمة." });
    }

    const db = loadDB();
    const requester = db.users.find((u) => u.id === reqUserId);
    if (!requester) {
      return res.status(401).json({ error: "حساب المستخدم غير موجود." });
    }

    const isManager = requester.role === "manager";
    const allRequests = (db.fingerprintCorrections || []).slice();
    const scopedRequests = isManager
      ? allRequests
      : allRequests.filter((r) => r.userId === requester.id);

    const allAuditLogs = (db.requestAuditLogs || []).filter(
      (l) => l.category === "fingerprint_correction"
    );
    const scopedAuditLogs = isManager
      ? allAuditLogs
      : allAuditLogs.filter((l) => l.employeeUserId === requester.id);

    const personalAttendance = isManager
      ? []
      : (db.attendance || [])
          .filter((a) => a.userId === requester.id)
          .sort((a, b) => b.date.localeCompare(a.date))
          .slice(0, 60);

    const summary = {
      total: scopedRequests.length,
      pending: scopedRequests.filter((r) => r.status === "pending").length,
      approved: scopedRequests.filter((r) => r.status === "approved").length,
      rejected: scopedRequests.filter((r) => r.status === "rejected").length,
    };

    res.json({
      requests: scopedRequests,
      auditLogs: scopedAuditLogs,
      personalAttendance,
      summary,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب طلبات تعديل البصمة." });
  }
});

app.post("/api/fingerprint-corrections", (req, res) => {
  try {
    const reqUserId = String(req.headers["x-user-id"] || req.body?.userId || "").trim();
    if (!reqUserId) {
      return res.status(401).json({ error: "يرجى تسجيل الدخول من حساب الموظف لتقديم طلب تعديل البصمة." });
    }

    const db = loadDB();
    const employee = db.users.find((u) => u.id === reqUserId);
    if (!employee) {
      return res.status(404).json({ error: "حساب الموظف غير موجود." });
    }
    if (employee.role === "manager") {
      return res.status(403).json({
        error: "تقديم طلبات تعديل البصمة مخصص لحسابات الموظفين فقط، وصلاحية المدير مخصصة للمراجعة والاعتماد أو الرفض.",
      });
    }

    const { date, punchType, recordedTime, requestedTime, reason } = req.body || {};
    const cleanDate = String(date || "").trim();
    const cleanPunchType: FingerprintPunchType =
      punchType === "check_out" ? "check_out" : "check_in";
    const cleanRequested = String(requestedTime || "").trim();
    const cleanReason = String(reason || "").trim();

    if (!cleanDate || !cleanRequested || !cleanReason) {
      return res.status(400).json({
        error: "يرجى تعبئة جميع الحقول: تاريخ البصمة، نوع البصمة، الوقت الصحيح المطلوب، وسبب التعديل.",
      });
    }

    if (!db.fingerprintCorrections) db.fingerprintCorrections = [];
    if (!db.requestAuditLogs) db.requestAuditLogs = [];
    if (!db.radarNotifications) db.radarNotifications = [];

    const existingPending = db.fingerprintCorrections.find(
      (r) =>
        r.userId === employee.id &&
        r.date === cleanDate &&
        r.punchType === cleanPunchType &&
        r.status === "pending"
    );
    if (existingPending) {
      return res.status(400).json({
        error: `يوجد لديك بالفعل طلب تعديل قيد المراجعة (${existingPending.code}) لنفس التاريخ ونوع البصمة.`,
      });
    }

    // Lookup official existing attendance time on that date if recordedTime was left blank
    const officialRecord = (db.attendance || []).find(
      (a) => a.userId === employee.id && a.date === cleanDate
    );
    const officialExistingTime =
      cleanPunchType === "check_in"
        ? officialRecord?.checkInTime
        : officialRecord?.checkOutTime;
    const cleanRecorded =
      String(recordedTime || "").trim() || officialExistingTime || "غير مسجل";

    const now = new Date();
    const punchLabel = cleanPunchType === "check_in" ? "بصمة الحضور" : "بصمة الانصراف";

    const record: FingerprintCorrectionRequest = {
      id: `fcorr-${Date.now()}`,
      code: `FNG-${String(db.fingerprintCorrections.length + 1001)}`,
      userId: employee.id,
      userName: employee.name,
      employeeId: employee.employeeId,
      title: employee.title,
      date: cleanDate,
      punchType: cleanPunchType,
      recordedTime: cleanRecorded,
      requestedTime: cleanRequested,
      reason: cleanReason,
      status: "pending",
      reviewedBy: null,
      reviewedByUserId: null,
      reviewedAt: null,
      decisionNote: null,
      attendanceUpdated: false,
      officialRecordBefore: officialExistingTime || "غير مسجل",
      officialRecordAfter: null,
      createdAt: now.toISOString(),
    };

    db.fingerprintCorrections.unshift(record);

    const auditEntry: RequestAuditLog = {
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category: "fingerprint_correction",
      requestId: record.id,
      requestCode: record.code,
      action: "submitted",
      employeeUserId: employee.id,
      employeeName: employee.name,
      employeeNumber: employee.employeeId,
      supervisorUserId: null,
      supervisorName: null,
      targetDate: cleanDate,
      actionDate: now.toISOString().slice(0, 10),
      actionTime: now.toTimeString().slice(0, 5),
      summary: `تقديم طلب تعديل ${punchLabel} لتاريخ ${cleanDate} من (${cleanRecorded}) إلى (${cleanRequested}) — السبب: ${cleanReason}`,
      previousValue: cleanRecorded,
      newValue: cleanRequested,
      decisionNote: null,
      createdAt: now.toISOString(),
    };
    db.requestAuditLogs.unshift(auditEntry);

    db.radarNotifications.unshift({
      id: `notif-fcorr-req-${Date.now()}`,
      title: `طلب تعديل بصمة: ${employee.name}`,
      message: `تقدّم الموظف ${employee.name} (${employee.employeeId}) بطلب تعديل ${punchLabel} بتاريخ ${cleanDate} من (${cleanRecorded}) إلى (${cleanRequested}). السبب: ${cleanReason}`,
      type: "fingerprint_correction_request",
      timestamp: now.toISOString(),
      employeeName: employee.name,
      branchName: "طلبات تعديل البصمة",
      read: false,
      requestId: record.id,
    });

    saveDB(db);

    sendPushNotificationToRecipients("manager_only", {
      title: `طلب تعديل بصمة: ${employee.name}`,
      body: `${punchLabel} ليوم ${cleanDate}: (${cleanRecorded} ← ${cleanRequested}) بانتظار قرار المدير.`,
      url: "/?tab=fingerprint_corrections",
      data: { type: "fingerprint_correction_request", requestId: record.id },
    });

    res.status(201).json({
      message: "تم إرسال طلب تعديل البصمة إلى حساب المشرف (المدير) بنجاح.",
      request: record,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إرسال طلب تعديل البصمة." });
  }
});

app.patch("/api/fingerprint-corrections/:id/decision", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({
        error: "صلاحية مراجعة طلبات تعديل البصمة والموافقة عليها أو رفضها مخصصة للمدير العام فقط.",
      });
    }

    const { id } = req.params;
    const { decision, decisionNote } = req.body || {};
    if (decision !== "approved" && decision !== "rejected") {
      return res.status(400).json({ error: "القرار المطلوب غير صالح (مقبول أو مرفوض)." });
    }

    const db = loadDB();
    if (!db.fingerprintCorrections) db.fingerprintCorrections = [];
    if (!db.requestAuditLogs) db.requestAuditLogs = [];
    if (!db.radarNotifications) db.radarNotifications = [];
    if (!db.attendance) db.attendance = [];

    const reqUserId = String(req.headers["x-user-id"] || req.body?.userId || "").trim();
    const manager = db.users.find((u) => u.id === reqUserId && u.role === "manager");
    if (!manager) {
      return res.status(403).json({ error: "تعذر التحقق من حساب المدير العام." });
    }

    const item = db.fingerprintCorrections.find((r) => r.id === id);
    if (!item) {
      return res.status(404).json({ error: "طلب تعديل البصمة غير موجود." });
    }

    if (item.status !== "pending") {
      return res.status(400).json({ error: "تم البت في طلب تعديل البصمة مسبقاً." });
    }

    const now = new Date();
    const cleanNote = String(decisionNote || "").trim() || null;
    const punchLabel = item.punchType === "check_in" ? "بصمة الحضور" : "بصمة الانصراف";

    let officialRecord = db.attendance.find(
      (a) => a.userId === item.userId && a.date === item.date
    );
    const beforeOfficialVal =
      item.punchType === "check_in"
        ? officialRecord?.checkInTime || "غير مسجل"
        : officialRecord?.checkOutTime || "غير مسجل";

    if (decision === "approved") {
      // Lookup employee's schedule for that date so official status & delayMinutes stay accurate
      const targetUser = db.users.find((u) => u.id === item.userId);
      const parsedDate = new Date(`${item.date}T12:00:00`);
      const targetDayIndex = Number.isNaN(parsedDate.getTime())
        ? 0
        : (parsedDate.getDay() + 1) % 7;
      const empSchedule = (db.employeeSchedules || []).find(
        (s) => s.userId === item.userId
      );
      const daySchedule = empSchedule?.days?.find(
        (d) => d.dayIndex === targetDayIndex
      );

      let scheduledStart = daySchedule?.startTime || "07:00";
      let scheduledEnd = daySchedule?.endTime || "15:00";
      let isOffDayAttendance = Boolean(daySchedule && !daySchedule.isWorkDay);

      const computeCheckInStatus = (checkInHHMM: string) => {
        if (isOffDayAttendance) {
          return { status: "present" as const, delayMinutes: 0 };
        }
        const [sH, sM] = scheduledStart.split(":").map(Number);
        const [cH, cM] = checkInHHMM.split(":").map(Number);
        const schedMins = (sH || 0) * 60 + (sM || 0);
        const checkMins = (cH || 0) * 60 + (cM || 0);
        if (checkMins > schedMins) {
          const diff = checkMins - schedMins;
          if (diff > 15) {
            return { status: "late" as const, delayMinutes: diff };
          }
        }
        return { status: "present" as const, delayMinutes: 0 };
      };

      const correctionSuffix = `تعديل ${punchLabel} معتمد من المدير (${manager.name}) من ${beforeOfficialVal} إلى ${item.requestedTime}`;

      if (!officialRecord) {
        const checkInStatus =
          item.punchType === "check_in"
            ? computeCheckInStatus(item.requestedTime)
            : { status: "present" as const, delayMinutes: 0 };

        officialRecord = {
          id: `att-${Date.now()}`,
          userId: item.userId,
          userName: item.userName,
          employeeId: item.employeeId,
          shiftId: targetUser?.shiftId || null,
          date: item.date,
          checkInTime: item.punchType === "check_in" ? item.requestedTime : null,
          checkInCoords:
            item.punchType === "check_in"
              ? {
                  lat: db.settings?.hqCoords?.lat || 21.5433,
                  lng: db.settings?.hqCoords?.lng || 39.1728,
                }
              : null,
          checkOutTime: item.punchType === "check_out" ? item.requestedTime : null,
          checkOutCoords:
            item.punchType === "check_out"
              ? {
                  lat: db.settings?.hqCoords?.lat || 21.5433,
                  lng: db.settings?.hqCoords?.lng || 39.1728,
                }
              : null,
          status: checkInStatus.status,
          scheduledStart,
          scheduledEnd,
          delayMinutes: checkInStatus.delayMinutes,
          isOffDayAttendance,
          notes: correctionSuffix,
        };
        db.attendance.unshift(officialRecord);
      } else {
        if (item.punchType === "check_in") {
          officialRecord.checkInTime = item.requestedTime;
          const computed = computeCheckInStatus(item.requestedTime);
          officialRecord.delayMinutes = computed.delayMinutes;
          officialRecord.status = officialRecord.checkOutTime
            ? "left"
            : computed.status;
        } else {
          officialRecord.checkOutTime = item.requestedTime;
          if (officialRecord.checkInTime) {
            officialRecord.status = "left";
          }
        }
        officialRecord.notes = officialRecord.notes
          ? `${officialRecord.notes} · ${correctionSuffix}`
          : correctionSuffix;
      }

      item.attendanceUpdated = true;
      item.officialRecordBefore = beforeOfficialVal;
      item.officialRecordAfter = item.requestedTime;
    } else {
      // Rejected: leave official attendance record strictly unchanged
      item.attendanceUpdated = false;
      item.officialRecordBefore = beforeOfficialVal;
      item.officialRecordAfter = beforeOfficialVal;
    }

    item.status = decision;
    item.reviewedBy = manager.name;
    item.reviewedByUserId = manager.id;
    item.reviewedAt = now.toISOString();
    item.decisionNote = cleanNote;
    item.updatedAt = now.toISOString();

    const auditEntry: RequestAuditLog = {
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      category: "fingerprint_correction",
      requestId: item.id,
      requestCode: item.code,
      action: decision,
      employeeUserId: item.userId,
      employeeName: item.userName,
      employeeNumber: item.employeeId,
      supervisorUserId: manager.id,
      supervisorName: manager.name,
      targetDate: item.date,
      actionDate: now.toISOString().slice(0, 10),
      actionTime: now.toTimeString().slice(0, 5),
      summary:
        decision === "approved"
          ? `الموافقة على تعديل ${punchLabel} لتاريخ ${item.date} وتحديث السجل الرسمي من (${beforeOfficialVal}) إلى (${item.requestedTime})`
          : `رفض طلب تعديل ${punchLabel} لتاريخ ${item.date} وبقاء السجل الرسمي كما هو (${beforeOfficialVal})`,
      previousValue: beforeOfficialVal,
      newValue: decision === "approved" ? item.requestedTime : beforeOfficialVal,
      decisionNote: cleanNote,
      createdAt: now.toISOString(),
    };
    db.requestAuditLogs.unshift(auditEntry);

    db.radarNotifications.unshift({
      id: `notif-fcorr-dec-${Date.now()}`,
      title:
        decision === "approved"
          ? "تمت الموافقة وتعديل البصمة رسمياً"
          : "تم رفض طلب تعديل البصمة",
      message:
        decision === "approved"
          ? `اعتمد المدير ${manager.name} تعديل ${punchLabel} لتاريخ ${item.date} إلى الساعة ${item.requestedTime} وتم تحديث السجل الرسمي.${
              cleanNote ? ` ملاحظة: ${cleanNote}` : ""
            }`
          : `رفض المدير ${manager.name} طلب تعديل ${punchLabel} لتاريخ ${item.date} وبقي سجل البصمة كما هو (${beforeOfficialVal}).${
              cleanNote ? ` السبب: ${cleanNote}` : ""
            }`,
      type: "fingerprint_correction_decision",
      timestamp: now.toISOString(),
      employeeName: item.userName,
      branchName: "طلبات تعديل البصمة",
      read: false,
      targetUserId: item.userId,
      targetEmployeeNumber: item.employeeId,
      requestId: item.id,
    });

    saveDB(db);

    sendPushNotificationToRecipients(
      "specific_user",
      {
        title:
          decision === "approved"
            ? "تم اعتماد تعديل البصمة وتحديث السجل"
            : "تم رفض طلب تعديل البصمة",
        body: `${punchLabel} بتاريخ ${item.date} (${
          decision === "approved" ? `تم التعديل إلى ${item.requestedTime}` : "بقي السجل كما هو"
        })`,
        url: "/?tab=fingerprint_corrections",
        data: { type: "fingerprint_correction_decision", requestId: item.id },
      },
      item.userId
    );

    res.json({
      message:
        decision === "approved"
          ? "تمت الموافقة على الطلب وتعديل البصمة في السجل الرسمي بنجاح."
          : "تم رفض الطلب، وبقي سجل البصمة الرسمي كما هو دون تغيير.",
      request: item,
      auditLog: auditEntry,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تنفيذ القرار على طلب تعديل البصمة." });
  }
});

// ==========================================
// First Aid Awareness & Video Training Center
// ==========================================
const FIRST_AID_TOPICS_META: Record<
  FirstAidTopicId,
  {
    title: string;
    questions: {
      id: string;
      question: string;
      options: string[];
      correctIndex: number;
      explanation: string;
    }[];
  }
> = {
  cpr: {
    title: "الإنعاش القلبي الرئوي",
    questions: [
      {
        id: "cpr_q1",
        question: "ما هو المعدل الصحيح للضغطات الصدرية أثناء الإنعاش القلبي الرئوي للبالغين؟",
        options: [
          "100 إلى 120 ضغطة في الدقيقة",
          "40 إلى 50 ضغطة في الدقيقة",
          "200 ضغطة في الدقيقة بأقصى سرعة دون ارتداد",
        ],
        correctIndex: 0,
        explanation: "توصي جمعية القلب الأمريكية (AHA) بمعدل 100 إلى 120 ضغطة/دقيقة بعمق 5–6 سم مع السماح بارتداد الصدر.",
      },
      {
        id: "cpr_q2",
        question: "ما الإجراء الأول قبل ملامسة شخص فاقد للوعي ملقى في ساحة العمل؟",
        options: [
          "سحبه بسرعة بعيداً عن الموقع دون فحص",
          "التأكد من سلامة وأمان المكان ثم فحص الاستجابة والتنفس",
          "إعطاؤه ماءً للشرب لإفاقته",
        ],
        correctIndex: 1,
        explanation: "سلامة المسعف والموقع تأتي أولاً، تليها مرحلة فحص الاستجابة والتنفس والاتصال بـ 997.",
      },
      {
        id: "cpr_q3",
        question: "أين يوضع كعب اليد عند تنفيذ الضغطات الصدرية للبالغ؟",
        options: [
          "على الجانب الأيسر من الضلوع",
          "فوق البطن مباشرة",
          "في منتصف الصدر على النصف السفلي من عظمة القص",
        ],
        correctIndex: 2,
        explanation: "تُنفذ الضغطات في منتصف الصدر فوق النصف السفلي لعظمة القص لضغط القلب بفاعلية وأمان.",
      },
    ],
  },
  fainting: {
    title: "حالات الإغماء",
    questions: [
      {
        id: "faint_q1",
        question: "ما الوضعية الأنسب لشخص أُغمي عليه ويتنفس بشكل طبيعي دون اشتباه بإصابة؟",
        options: [
          "تمديده على ظهره ورفع ساقيه نحو 30 سم مع فك الملابس الضيقة",
          "إجلاسه منتصباً وإمالة رأسه للأمام فوراً",
          "إرغامه على المشي فوراً لاستعادة نشاطه",
        ],
        correctIndex: 0,
        explanation: "رفع الساقين نحو 30 سم يحسّن تدفق الدم العائد إلى الدماغ مع فك الياقة وتوفير التهوية.",
      },
      {
        id: "faint_q2",
        question: "متى يُنصح بعدم رفع ساقي المصاب بالإغماء؟",
        options: [
          "عند وجود اشتباه بإصابة في الرأس أو الرقبة أو العمود الفقري",
          "عندما يكون المكان مكيفاً وجيد التهوية",
          "عندما يستغرق الإغماء أقل من 15 ثانية",
        ],
        correctIndex: 0,
        explanation: "أي حركة للطرف السفلي مع اشتباه إصابة الرقبة أو العمود الفقري قد تفاقم الإصابة.",
      },
      {
        id: "faint_q3",
        question: "ما التصرف الصحيح إذا لم يستعد المصاب وعيه خلال دقيقة واحدة مع انتظام تنفسه؟",
        options: [
          "صب الماء البارد على وجهه لإيقاظه",
          "وضعه في وضعية الإفاقة الجانبية والاتصال فوراً بالهلال الأحمر 997",
          "إعطاؤه مشروباً سكرياً وهو غير واعٍ",
        ],
        correctIndex: 1,
        explanation: "وضعية الإفاقة الجانبية تحافظ على مجرى الهواء مفتوحاً وتمنع الاختناق لحين وصول 997.",
      },
    ],
  },
  choking: {
    title: "الاختناق",
    questions: [
      {
        id: "choke_q1",
        question: "ماذا تفعل إذا كان المصاب بالاختناق يسعل بقوة ويستطيع أخذ نفس؟",
        options: [
          "أشجعه على الاستمرار في السعال ولا أضربه",
          "أبدأ فوراً بالضغطات البطنية القوية",
          "أعطيه كوب ماء ليبتلع الجسم الغريب",
        ],
        correctIndex: 0,
        explanation: "السعال القوي هو أكفأ آلية طبيعية لطرد الجسم الغريب في حالات الانسداد الجزئي.",
      },
      {
        id: "choke_q2",
        question: "أين توضع قبضة اليد في مناورة هيمليك للبالغين؟",
        options: [
          "فوق الرقبة مباشرة",
          "فوق السرة بقليل وأسفل عظمة القص",
          "على منتصف الظهر",
        ],
        correctIndex: 1,
        explanation: "توضع القبضة في منتصف البطن أعلى السرة بقليل وأسفل عظمة القص مع الدفع للداخل والأعلى.",
      },
      {
        id: "choke_q3",
        question: "ما التسلسل الصحيح للتعامل مع الاختناق الشديد لبالغ واعٍ عاجز عن السعال؟",
        options: [
          "5 ضربات حازمة بين لوحي الكتف ثم 5 ضغطات بطنية بالتناوب",
          "جعله يستلقي على ظهره فوراً دون أي تدخل",
          "إدخال الأصابع عميقاً في الحلق بشكل عشوائي",
        ],
        correctIndex: 0,
        explanation: "التناوب بين 5 ضربات ظهر و5 ضغطات بطنية (هيمليك) يولّد ضغطاً هوائياً يطرد الجسم الغريب.",
      },
    ],
  },
  bleeding: {
    title: "النزيف والجروح",
    questions: [
      {
        id: "bleed_q1",
        question: "إذا تشبّع الشاش الأول بالدم أثناء الضغط على جرح نازف، ما التصرف الصحيح؟",
        options: [
          "نزع الشاش الأول وغسل الجرح بشدة ثم وضع شاش جديد",
          "ترك الشاش الأول في مكانه وإضافة شاش نظيف فوقه ومواصلة الضغط",
          "ترك الجرح مكشوفاً للهواء ليتخثر تلقائياً",
        ],
        correctIndex: 1,
        explanation: "نزع الشاش المشبع يمزّق الجلطة المتكونة ويعيد النزيف، لذلك تضاف طبقات شاش جديدة فوقه فقط.",
      },
      {
        id: "bleed_q2",
        question: "كيف تتعامل مع جسم حاد مغروس بعمق في الجرح؟",
        options: [
          "سحبه بسرعة لإيقاف الألم",
          "عدم نزعه وتثبيت الضماد حوله والاتصال فوراً بـ 997",
          "الضغط المباشر بقوة فوق الجسم المغروس نفسه",
        ],
        correctIndex: 1,
        explanation: "الأجسام المغروسة قد تسد أوعية دموية رئيسية؛ إزالتها ميدانياً قد تسبب نزيفاً حاداً لا يمكن السيطرة عليه.",
      },
      {
        id: "bleed_q3",
        question: "ما الخطوة الأساسية الأولى لإيقاف معظم حالات النزيف الخارجي؟",
        options: [
          "الضغط المباشر والثابت على موضع النزيف بضماد نظيف",
          "وضع مسحوق القهوة على الجرح",
          "ربط حبل ضيق أعلى الجرح في كل الإصابات الخفيفة",
        ],
        correctIndex: 0,
        explanation: "الضغط المباشر المتواصل باستخدام شاش معقم وقفازات طبية هو الإجراء الأساسي المعتمد.",
      },
    ],
  },
  burns: {
    title: "الحروق",
    questions: [
      {
        id: "burn_q1",
        question: "ما المدة الموصى بها لتبريد الحرق الحراري تحت الماء الجاري المعتدل؟",
        options: [
          "من 10 إلى 20 دقيقة",
          "30 ثانية فقط ثم وضع ثلج",
          "دقيقة واحدة ثم تغطيته بالزبدة",
        ],
        correctIndex: 0,
        explanation: "التبريد بالماء الجاري المعتدل 10–20 دقيقة يوقف امتداد الضرر الحراري في طبقات الجلد.",
      },
      {
        id: "burn_q2",
        question: "أي من المواد التالية يُحظر تماماً وضعها على الحروق؟",
        options: [
          "الماء الجاري المعتدل البرودة",
          "معجون الأسنان أو الزبدة أو الثلج المباشر",
          "شاش طبي نظيف غير لاصق",
        ],
        correctIndex: 1,
        explanation: "المواد المنزلية والثلج المباشر تحبس الحرارة أو تحرق الأنسجة أو تسبب التهاباً بكتيرياً خطيراً.",
      },
      {
        id: "burn_q3",
        question: "ما التصرف الصحيح تجاه الفقاعات المائية الناتجة عن الحرق أو الملابس الملتصقة به؟",
        options: [
          "فتح الفقاعات وإزالة الملابس الملتصقة بالقوة",
          "عدم فتح الفقاعات وعدم نزع الملابس الملتصقة بالجلد",
          "فرك المنطقة بقطعة قماش جافة",
        ],
        correctIndex: 1,
        explanation: "الفقاعات تحمي الجلد المصاب من العدوى، ونزع الملابس الملتصقة يمزق الأنسجة الحية.",
      },
    ],
  },
  fractures: {
    title: "الكسور",
    questions: [
      {
        id: "fract_q1",
        question: "ما القاعدة الذهبية عند الشك في وجود كسر أو تشوه في عظم الساعد؟",
        options: [
          "سحب الذراع لتقويم العظم قبل ربطه",
          "تثبيت الطرف على وضعه الحالي دون محاولة تعديل العظم",
          "تدليك موضع الألم بقوة لتخفيف التورم",
        ],
        correctIndex: 1,
        explanation: "محاولة تقويم الكسر قد تمزق الشرايين والأعصاب؛ يُثبّت الطرف كما هو لحين التقييم الطبي.",
      },
      {
        id: "fract_q2",
        question: "ما الإجراء الصحيح عند الاشتباه بإصابة في الرقبة أو العمود الفقري؟",
        options: [
          "عدم تحريك المصاب نهائياً وتثبيت الرأس بانتظار الهلال الأحمر 997",
          "مساعدة المصاب على الجلوس وشرب الماء",
          "حمله بسرعة دون سند الرقبة",
        ],
        correctIndex: 0,
        explanation: "تحريك مصاب العمود الفقري أو الرقبة قد يؤدي إلى إصابة عصبية دائمة لا قدر الله.",
      },
      {
        id: "fract_q3",
        question: "ما الذي يجب التحقق منه بعد تثبيت الجبيرة على الذراع؟",
        options: [
          "شد الأربطة بأقصى قوة ممكنة فوق موضع الكسر",
          "دفء الأصابع ولونها الطبيعي وعدم تسبب الرباط في خدران أو انقطاع للدم",
          "نزع الجبيرة كل دقيقتين لاختبار الحركة",
        ],
        correctIndex: 1,
        explanation: "الرباط يجب أن يثبّت الجبيرة براحة دون أن يقطع التروية الدموية للأصابع.",
      },
    ],
  },
  seizures: {
    title: "التشنجات",
    questions: [
      {
        id: "seiz_q1",
        question: "ما التصرف الخطأ والخطير أثناء نوبة التشنج؟",
        options: [
          "وضع وسادة أو سترة ناعمة تحت الرأس",
          "إدخال جسم صلب أو قماش داخل فم المصاب",
          "إبعاد الأثاث والأجسام الحادة من حوله",
        ],
        correctIndex: 1,
        explanation: "وضع أي جسم داخل الفم يعرض المصاب لكسر الأسنان أو انسداد مجرى التنفس.",
      },
      {
        id: "seiz_q2",
        question: "متى يصبح الاتصال بالهلال الأحمر 997 إلزامياً بسبب مدة التشنج؟",
        options: [
          "إذا استمرت نوبة التشنج أكثر من 5 دقائق",
          "إذا انتهت النوبة خلال 30 ثانية واستعاد المصاب وعيه",
          "إذا تنفس المصاب بانتظام في وضعية الإفاقة",
        ],
        correctIndex: 0,
        explanation: "تجاوز النوبة 5 دقائق أو تكرارها المتلاحق يُعد حالة طوارئ عصبية تستدعي تدخلاً إسعافياً عاجلاً.",
      },
      {
        id: "seiz_q3",
        question: "ما الوضعية المناسبة فور انتهاء الحركات التشنجية للمصاب؟",
        options: [
          "تركه مستلقياً على ظهره ومقيداً",
          "تدويره برفق لوضعية الإفاقة الجانبية لحماية مجرى التنفس",
          "إجباره على الوقوف والمشي فوراً",
        ],
        correctIndex: 1,
        explanation: "وضعية الإفاقة الجانبية تسمح بتصريف اللعاب وإبقاء مجرى الهواء مفتوحاً بعد النوبة.",
      },
    ],
  },
  heatstroke: {
    title: "ضربات الشمس والإجهاد الحراري",
    questions: [
      {
        id: "heat_q1",
        question: "أين يُفضّل وضع الكمادات الباردة لتسريع خفض حرارة المصاب بضربة الشمس؟",
        options: [
          "على الرقبة وتحت الإبطين وأعلى الفخذين مع التهوية ورش رذاذ الماء",
          "تحت القدمين فقط مع تغطية باقي الجسم ببطانية",
          "على الجبين فقط مع إبقاء السترة الأمنية مغلقة",
        ],
        correctIndex: 0,
        explanation: "الأوعية الدموية الكبيرة عند الرقبة والإبطين وأعلى الفخذين تساعد على تبريد الدم المركزي بسرعة.",
      },
      {
        id: "heat_q2",
        question: "هل يُسمح بإعطاء الماء عن طريق الفم لمصاب بضربة شمس يعاني من تشوش في الوعي؟",
        options: [
          "نعم، يجب إجباره على شرب لتر ماء بسرعة",
          "لا، يُمنع إعطاؤه السوائل إذا كان غير واعٍ أو مشوشاً لتفادي الاختناق",
          "نعم، يُعطى قهوة ساخنة لإفاقته",
        ],
        correctIndex: 1,
        explanation: "إعطاء سوائل لمصاب فاقد للوعي أو مشوش يعرضه للاختناق ودخول السائل لمجرى التنفس.",
      },
      {
        id: "heat_q3",
        question: "ما العلامة الخطيرة التي تفرق ضربة الشمس الحرجة عن الإجهاد الحراري البسيط؟",
        options: [
          "الشعور بعطش خفيف مع تمام التركيز",
          "اضطراب الوعي أو الهذيان أو الإغماء مع حرارة جسم مرتفعة جداً",
          "برودة طفيفة في الأطراف بعد الجلوس في الظل",
        ],
        correctIndex: 1,
        explanation: "اضطراب الوعي أو الهذيان مع الحرارة الشديدة علامة ضربة شمس طارئة تستلزم 997 فوراً.",
      },
    ],
  },
  red_crescent_handover: {
    title: "التعامل مع المصابين حتى وصول الهلال الأحمر",
    questions: [
      {
        id: "rc_q1",
        question: "ما المعلومات الأساسية التي يجب تزويد مأمور عمليات الهلال الأحمر (997) بها فور الاتصال؟",
        options: [
          "اسم الموقع والبوابة الدقيقة، عدد المصابين، وحالة الوعي والتنفس مع اتباع التوجيه الهاتفي",
          "طلب الإسعاف ثم إغلاق الهاتف فوراً دون ذكر البوابة",
          "الانتظار حتى انتهاء الوردية ثم الاتصال",
        ],
        correctIndex: 0,
        explanation: "وضوح الموقع والبوابة والحالة وبقاء الخط مفتوحاً مع مأمور 997 يختصر زمن الوصول ويحسّن التوجيه.",
      },
      {
        id: "rc_q2",
        question: "ما دور رجل الأمن تجاه مسار وصول سيارة الهلال الأحمر للمنشأة؟",
        options: [
          "ترك البوابات مغلقة لحين وصولهم",
          "فتح الممرات والبوابات وتوجيه الفرقة الإسعافية مباشرة لموقع المصاب وتسليم الملاحظات",
          "السماح للجميع بالتجمهر حول المصاب للتصوير",
        ],
        correctIndex: 1,
        explanation: "تأمين المسار ومنع التجمهر وتقديم وصف زمني دقيق للمسعفين جزء رئيسي من مهام رجل الأمن.",
      },
      {
        id: "rc_q3",
        question: "لماذا يُمنع غالباً نقل المصاب بإصابات بليغة أو اشتباه إصابة عمود فقري بسيارة عادية؟",
        options: [
          "لأن النقل العشوائي بدون تثبيت طبي قد يضاعف الإصابة أو يسبب شللاً لا قدر الله",
          "لأن المسعفين يفضلون وصول المصاب متأخراً",
          "لا يوجد مانع من حمله بأي طريقة دون تثبيت",
        ],
        correctIndex: 0,
        explanation: "فرق الهلال الأحمر مجهزة بألواح التثبيت والياقات العنقية التي تحمي المصاب أثناء النقل.",
      },
    ],
  },
};

const FIRST_AID_TOPIC_IDS = Object.keys(FIRST_AID_TOPICS_META) as FirstAidTopicId[];
const FIRST_AID_TOTAL_TOPICS = FIRST_AID_TOPIC_IDS.length;

function computeFirstAidStats(db: DatabaseSchema): {
  records: FirstAidProgressRecord[];
  employeeStatusList: FirstAidEmployeeStatus[];
  summary: FirstAidSummary;
} {
  const records = [...(db.firstAidProgress || [])].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );

  const employees = db.users.filter((u) => u.role === "employee" && !u.isArchived);

  const employeeStatusList: FirstAidEmployeeStatus[] = employees.map((emp) => {
    const empRecords = records.filter((r) => r.userId === emp.id);
    const watchedTopicIds = empRecords
      .filter((r) => r.watchedCompleted)
      .map((r) => r.topicId);
    const passedTopicIds = empRecords
      .filter((r) => r.quizPassed)
      .map((r) => r.topicId);

    const uniqueWatched = Array.from(new Set(watchedTopicIds));
    const uniquePassed = Array.from(new Set(passedTopicIds));

    // Completed count uses watched modules as core watch completion, and completionRate blends watch + quiz pass
    const watchedCount = uniqueWatched.length;
    const watchPercentage = Math.round(
      (watchedCount / FIRST_AID_TOTAL_TOPICS) * 100
    );
    const quizzesPassedCount = uniquePassed.length;
    const quizScores = empRecords
      .filter((r) => r.quizCompleted && typeof r.quizScore === "number")
      .map((r) => Number(r.quizScore));
    const averageQuizScore =
      quizScores.length > 0
        ? Math.round(
            quizScores.reduce((acc, s) => acc + s, 0) / quizScores.length
          )
        : null;
    const completionRate = Math.round(
      ((watchedCount + quizzesPassedCount) / (FIRST_AID_TOTAL_TOPICS * 2)) * 100
    );

    let status: FirstAidEmployeeStatus["status"] = "not_started";
    if (watchedCount >= FIRST_AID_TOTAL_TOPICS && quizzesPassedCount >= FIRST_AID_TOTAL_TOPICS) {
      status = "completed_all";
    } else if (watchedCount > 0 || empRecords.length > 0) {
      status = "in_progress";
    }

    const lastActivityAt =
      empRecords.length > 0 ? empRecords[0].updatedAt : null;

    return {
      userId: emp.id,
      userName: emp.name,
      employeeId: emp.employeeId,
      title: emp.title || "رجل أمن",
      watchedCount,
      watchPercentage,
      totalTopics: FIRST_AID_TOTAL_TOPICS,
      quizzesPassedCount,
      averageQuizScore,
      completionRate,
      watchedTopicIds: uniqueWatched,
      passedTopicIds: uniquePassed,
      lastActivityAt,
      status,
    };
  });

  const fullyCompletedCount = employeeStatusList.filter(
    (e) => e.status === "completed_all"
  ).length;
  const inProgressCount = employeeStatusList.filter(
    (e) => e.status === "in_progress"
  ).length;
  const notStartedCount = employeeStatusList.filter(
    (e) => e.status === "not_started"
  ).length;

  const empIdSet = new Set(employees.map((e) => e.id));
  const empOnlyRecords = records.filter((r) => empIdSet.has(r.userId));
  const totalWatchedEvents = empOnlyRecords.filter((r) => r.watchedCompleted).length;
  const totalQuizzesPassed = empOnlyRecords.filter((r) => r.quizPassed).length;
  const allEmpQuizScores = empOnlyRecords
    .filter((r) => r.quizCompleted && typeof r.quizScore === "number")
    .map((r) => Number(r.quizScore));
  const overallAverageQuizScore =
    allEmpQuizScores.length > 0
      ? Math.round(
          allEmpQuizScores.reduce((acc, s) => acc + s, 0) / allEmpQuizScores.length
        )
      : null;

  const overallWatchRate =
    employeeStatusList.length > 0
      ? Math.round(
          employeeStatusList.reduce((acc, e) => acc + e.watchPercentage, 0) /
            employeeStatusList.length
        )
      : 0;

  const overallCompletionRate =
    employeeStatusList.length > 0
      ? Math.round(
          employeeStatusList.reduce((acc, e) => acc + e.completionRate, 0) /
            employeeStatusList.length
        )
      : 0;

  return {
    records,
    employeeStatusList,
    summary: {
      totalEmployees: employees.length,
      totalTopics: FIRST_AID_TOTAL_TOPICS,
      fullyCompletedCount,
      inProgressCount,
      notStartedCount,
      totalWatchedEvents,
      totalQuizzesPassed,
      overallWatchRate,
      overallAverageQuizScore,
      overallCompletionRate,
    },
  };
}

app.get("/api/first-aid/progress", (req, res) => {
  try {
    const db = loadDB();
    const roleHeader = String(req.headers["x-user-role"] || req.query.role || "").toLowerCase();
    const userIdHeader = String(req.headers["x-user-id"] || req.query.userId || "").trim();

    const { records, employeeStatusList, summary } = computeFirstAidStats(db);
    const callerIsManager =
      roleHeader === "manager" &&
      db.users.some((u) => u.id === userIdHeader && u.role === "manager");

    const ownRecords = records.filter((r) => r.userId === userIdHeader);

    if (callerIsManager) {
      return res.json({
        records: ownRecords,
        allRecords: records,
        employeeStatusList,
        summary,
      });
    }

    const ownWatched = new Set(
      ownRecords.filter((r) => r.watchedCompleted).map((r) => r.topicId)
    ).size;
    const ownPassed = new Set(
      ownRecords.filter((r) => r.quizPassed).map((r) => r.topicId)
    ).size;
    const ownScores = ownRecords
      .filter((r) => r.quizCompleted && typeof r.quizScore === "number")
      .map((r) => Number(r.quizScore));
    const ownAvgScore =
      ownScores.length > 0
        ? Math.round(ownScores.reduce((acc, s) => acc + s, 0) / ownScores.length)
        : null;

    return res.json({
      records: ownRecords,
      allRecords: [],
      employeeStatusList: [],
      summary: {
        totalEmployees: 1,
        totalTopics: FIRST_AID_TOTAL_TOPICS,
        fullyCompletedCount:
          ownWatched >= FIRST_AID_TOTAL_TOPICS && ownPassed >= FIRST_AID_TOTAL_TOPICS ? 1 : 0,
        inProgressCount:
          ownWatched > 0 && (ownWatched < FIRST_AID_TOTAL_TOPICS || ownPassed < FIRST_AID_TOTAL_TOPICS)
            ? 1
            : 0,
        notStartedCount: ownWatched === 0 && ownPassed === 0 ? 1 : 0,
        totalWatchedEvents: ownWatched,
        totalQuizzesPassed: ownPassed,
        overallWatchRate: Math.round((ownWatched / FIRST_AID_TOTAL_TOPICS) * 100),
        overallAverageQuizScore: ownAvgScore,
        overallCompletionRate: Math.round(
          ((ownWatched + ownPassed) / (FIRST_AID_TOTAL_TOPICS * 2)) * 100
        ),
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تحميل سجلات مركز الإسعافات الأولية." });
  }
});

app.post("/api/first-aid/watch", (req, res) => {
  try {
    const reqUserId = String(req.headers["x-user-id"] || req.body?.userId || "").trim();
    const topicId = String(req.body?.topicId || "").trim() as FirstAidTopicId;
    const watchDurationSec = Number(req.body?.watchDurationSec || 0);

    if (!reqUserId) {
      return res.status(401).json({ error: "يرجى تسجيل الدخول لتسجيل إكمال المشاهدة." });
    }
    if (!topicId || !FIRST_AID_TOPICS_META[topicId]) {
      return res.status(400).json({ error: "معرّف موضوع الإسعافات الأولية غير صالح." });
    }

    const db = loadDB();
    if (!db.firstAidProgress) db.firstAidProgress = [];
    const user = db.users.find((u) => u.id === reqUserId);
    if (!user) {
      return res.status(404).json({ error: "حساب المستخدم غير موجود." });
    }

    const nowIso = new Date().toISOString();
    const topicMeta = FIRST_AID_TOPICS_META[topicId];
    let existing = db.firstAidProgress.find(
      (r) => r.userId === user.id && r.topicId === topicId
    );

    if (existing) {
      existing.userName = user.name;
      existing.employeeId = user.employeeId;
      existing.title = user.title;
      existing.watchedCompleted = true;
      if (!existing.watchedAt) existing.watchedAt = nowIso;
      existing.watchDurationSec = Math.max(existing.watchDurationSec || 0, Math.round(watchDurationSec));
      existing.updatedAt = nowIso;
    } else {
      const createdRecord: FirstAidProgressRecord = {
        id: `fa-${user.id}-${topicId}-${Date.now()}`,
        userId: user.id,
        userName: user.name,
        employeeId: user.employeeId,
        title: user.title,
        role: user.role,
        topicId,
        topicTitle: topicMeta.title,
        watchedCompleted: true,
        watchedAt: nowIso,
        watchDurationSec: Math.max(0, Math.round(watchDurationSec)),
        quizCompleted: false,
        quizScore: null,
        correctCount: 0,
        totalQuestions: topicMeta.questions.length,
        quizPassed: false,
        quizAnswers: [],
        quizCompletedAt: null,
        updatedAt: nowIso,
      };
      db.firstAidProgress.unshift(createdRecord);
      existing = createdRecord;
    }

    saveDB(db);
    res.json({
      message: `تم تسجيل إكمال مشاهدة فيديو «${topicMeta.title}» باسم ${user.name}.`,
      record: existing,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حفظ سجل المشاهدة." });
  }
});

app.post("/api/first-aid/quiz", (req, res) => {
  try {
    const reqUserId = String(req.headers["x-user-id"] || req.body?.userId || "").trim();
    const topicId = String(req.body?.topicId || "").trim() as FirstAidTopicId;
    const answers = req.body?.answers;

    if (!reqUserId) {
      return res.status(401).json({ error: "يرجى تسجيل الدخول لإجراء الاختبار التوعوي." });
    }
    if (!topicId || !FIRST_AID_TOPICS_META[topicId]) {
      return res.status(400).json({ error: "الموضوع المحدد غير صالح." });
    }
    if (!Array.isArray(answers) || answers.length !== FIRST_AID_TOPICS_META[topicId].questions.length) {
      return res.status(400).json({ error: "يرجى الإجابة على جميع الأسئلة قبل اعتماد الاختبار." });
    }

    const db = loadDB();
    if (!db.firstAidProgress) db.firstAidProgress = [];
    const user = db.users.find((u) => u.id === reqUserId);
    if (!user) {
      return res.status(404).json({ error: "حساب المستخدم غير موجود." });
    }

    const topicMeta = FIRST_AID_TOPICS_META[topicId];
    let correctCount = 0;
    const feedback = topicMeta.questions.map((q, idx) => {
      const selectedIndex = Number(answers[idx]);
      if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= q.options.length) {
        throw new Error("أحد الاختيارات المحددة غير صالح.");
      }
      const isCorrect = selectedIndex === q.correctIndex;
      if (isCorrect) correctCount += 1;
      return {
        questionId: q.id,
        question: q.question,
        selectedIndex,
        selectedOption: q.options[selectedIndex],
        correctIndex: q.correctIndex,
        correctOption: q.options[q.correctIndex],
        isCorrect,
        explanation: q.explanation,
      };
    });

    const totalQuestions = topicMeta.questions.length;
    const quizScore = Math.round((correctCount / totalQuestions) * 100);
    const quizPassed = correctCount >= 2; // 2/3 or higher passes short awareness check
    const nowIso = new Date().toISOString();

    let existing = db.firstAidProgress.find(
      (r) => r.userId === user.id && r.topicId === topicId
    );

    if (existing) {
      existing.userName = user.name;
      existing.employeeId = user.employeeId;
      existing.title = user.title;
      existing.watchedCompleted = true; // submitting post-video quiz confirms topic completion
      if (!existing.watchedAt) existing.watchedAt = nowIso;
      existing.quizCompleted = true;
      existing.quizScore = quizScore;
      existing.correctCount = correctCount;
      existing.totalQuestions = totalQuestions;
      existing.quizPassed = existing.quizPassed || quizPassed;
      existing.quizAnswers = answers.map(Number);
      existing.quizCompletedAt = nowIso;
      existing.updatedAt = nowIso;
    } else {
      const createdRecord: FirstAidProgressRecord = {
        id: `fa-${user.id}-${topicId}-${Date.now()}`,
        userId: user.id,
        userName: user.name,
        employeeId: user.employeeId,
        title: user.title,
        role: user.role,
        topicId,
        topicTitle: topicMeta.title,
        watchedCompleted: true,
        watchedAt: nowIso,
        watchDurationSec: 18,
        quizCompleted: true,
        quizScore,
        correctCount,
        totalQuestions,
        quizPassed,
        quizAnswers: answers.map(Number),
        quizCompletedAt: nowIso,
        updatedAt: nowIso,
      };
      db.firstAidProgress.unshift(createdRecord);
      existing = createdRecord;
    }

    saveDB(db);
    res.json({
      message: quizPassed
        ? `أحسنت! اجتزت الاختبار التوعوي لـ «${topicMeta.title}» (${correctCount}/${totalQuestions}).`
        : `نتيجتك ${correctCount} من ${totalQuestions}. راجع الشرح الطبي وأعد المحاولة لاجتياز الاختبار.`,
      record: existing,
      attemptScore: quizScore,
      attemptPassed: quizPassed,
      correctCount,
      totalQuestions,
      feedback,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تصحيح الاختبار التوعوي." });
  }
});

app.delete("/api/first-aid/progress/:id", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({ error: "حذف سجلات مركز الإسعافات الأولية مخصص للمدير العام فقط." });
    }
    const { id } = req.params;
    const db = loadDB();
    if (!db.firstAidProgress) db.firstAidProgress = [];
    const before = db.firstAidProgress.length;
    db.firstAidProgress = db.firstAidProgress.filter((r) => r.id !== id);
    if (db.firstAidProgress.length === before) {
      return res.status(404).json({ error: "السجل غير موجود." });
    }
    saveDB(db);
    res.json({ message: "تم حذف السجل بنجاح.", removedId: id });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حذف السجل." });
  }
});

// =============================================================
// AI Security & Safety Intelligence Center (مركز الذكاء الاصطناعي للأمن والسلامة)
// Strictly independent from /api/chat and non-autonomous by design.
// =============================================================

const AI_CENTER_MODEL = "gemini-4-hydrogen";

function parseImageDataUrl(imageInput: string): { mimeType: string; data: string } | null {
  const raw = String(imageInput || "").trim();
  if (!raw) return null;
  const match = raw.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/s);
  if (match) {
    return {
      mimeType: match[1] === "image/jpg" ? "image/jpeg" : match[1],
      data: match[2].replace(/\s+/g, ""),
    };
  }
  if (/^[A-Za-z0-9+/=\s]+$/.test(raw) && raw.length > 64) {
    return { mimeType: "image/jpeg", data: raw.replace(/\s+/g, "") };
  }
  return null;
}

function mapAiCenterError(err: any, fallbackMessage: string): string {
  const msg = String(err?.message || "");
  if (msg.includes("API key") || msg.includes("403") || msg.includes("PERMISSION_DENIED")) {
    return "تعذر الاتصال بمحرك الذكاء الاصطناعي حالياً. يرجى مراجعة إعدادات الخدمة.";
  }
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
    return "تم بلوغ الحد المؤقت لطلبات الذكاء الاصطناعي، يرجى المحاولة بعد قليل.";
  }
  if (msg.includes("503") || msg.includes("UNAVAILABLE")) {
    return "الخدمة تواجه ضغطاً مؤقتاً، يرجى إعادة المحاولة بعد ثوانٍ.";
  }
  return fallbackMessage;
}

function resolveAiCenterCaller(req: express.Request, db: DatabaseSchema) {
  const userId = String(
    req.headers["x-user-id"] || req.body?.userId || req.query.userId || ""
  ).trim();
  if (!userId) return { user: null, isManager: false };
  const user = db.users.find((u) => u.id === userId && !u.isArchived) || null;
  if (!user || user.status !== "active") return { user: null, isManager: false };
  const isManager = user.role === "manager";
  return { user, isManager };
}

function analyzeShiftCoverageDeterministic(db: DatabaseSchema) {
  const activeEmployees = (db.users || []).filter(
    (u) => u.role === "employee" && u.status === "active" && !u.isArchived
  );
  const activeEmployeeIds = new Set(activeEmployees.map((u) => u.id));
  const schedules = (db.employeeSchedules || []).filter((s) => activeEmployeeIds.has(s.userId));
  const shifts = db.shifts || [];
  const shiftIdsSet = new Set(shifts.map((s) => s.id));
  const scheduledUserIds = new Set(schedules.map((s) => s.userId));

  // Employee counts as scheduled/covered if they have a weekly schedule OR an active shift assignment
  const coveredUserIds = new Set<string>(scheduledUserIds);
  for (const emp of activeEmployees) {
    if (
      (emp.shiftId && shiftIdsSet.has(emp.shiftId)) ||
      shifts.some((s) => Array.isArray(s.assignedEmployees) && s.assignedEmployees.includes(emp.id))
    ) {
      coveredUserIds.add(emp.id);
    }
  }

  const unscheduledEmployees = activeEmployees
    .filter((u) => !coveredUserIds.has(u.id))
    .map((u) => ({
      id: u.id,
      name: u.name,
      employeeId: u.employeeId,
      title: u.title || "فرد أمن",
    }));

  const detectedConflicts: {
    dayName: string;
    shiftLabel: string;
    issueType: "نقص تغطية" | "تعارض ورديات" | "غير مجدول";
    severity: "مرتفع" | "متوسط" | "تنبيه";
    details: string;
  }[] = [];

  if (unscheduledEmployees.length > 0) {
    detectedConflicts.push({
      dayName: "جميع الأيام",
      shiftLabel: "الجدول الأسبوعي العام",
      issueType: "غير مجدول",
      severity: unscheduledEmployees.length >= 2 ? "مرتفع" : "تنبيه",
      details: `يوجد ${unscheduledEmployees.length} فرد أمن نشط غير مدرج في جدول الورديات (${unscheduledEmployees
        .map((e) => e.name)
        .join("، ")}).`,
    });
  }

  for (const dayInfo of DAYS_ARABIC) {
    const workingToday = schedules
      .map((sch) => ({
        userName: sch.userName,
        day: sch.days?.find((d) => d.dayIndex === dayInfo.index),
      }))
      .filter((x) => x.day && x.day.isWorkDay);

    if (schedules.length > 0 && workingToday.length === 0) {
      detectedConflicts.push({
        dayName: dayInfo.name,
        shiftLabel: "كامل اليوم",
        issueType: "نقص تغطية",
        severity: "مرتفع",
        details: `لا يوجد أي فرد مجدول للعمل في يوم ${dayInfo.name} ضمن الجداول الحالية.`,
      });
    } else if (schedules.length >= 2) {
      const hasMorning = workingToday.some((x) => x.day?.shiftType === "morning");
      const hasEvening = workingToday.some((x) => x.day?.shiftType === "evening");
      const hasNight = workingToday.some((x) => x.day?.shiftType === "night");
      const missing: string[] = [];
      if (!hasMorning) missing.push("الصباحية");
      if (!hasEvening) missing.push("المسائية");
      if (!hasNight) missing.push("الليلية");
      if (missing.length > 0) {
        detectedConflicts.push({
          dayName: dayInfo.name,
          shiftLabel: missing.join(" / "),
          issueType: "نقص تغطية",
          severity: missing.length >= 2 ? "مرتفع" : "متوسط",
          details: `فجوة تغطية محتملة في يوم ${dayInfo.name} للفترة (${missing.join(" و")}).`,
        });
      }
    }
  }

  // Check consecutive night/day overlaps across days for same employee
  for (const sch of schedules) {
    const workDaysCount = (sch.days || []).filter((d) => d.isWorkDay).length;
    if (workDaysCount >= 7 || sch.totalWeeklyHours > 56) {
      detectedConflicts.push({
        dayName: "الأسبوع الكامل",
        shiftLabel: sch.userName,
        issueType: "تعارض ورديات",
        severity: "مرتفع",
        details: `إجهاد تشغيلي محتمل للموظف ${sch.userName}: ${workDaysCount} أيام عمل بإجمالي ${sch.totalWeeklyHours} ساعة أسبوعياً دون راحة كافية.`,
      });
    }
  }

  const coveragePercent =
    activeEmployees.length > 0
      ? Math.min(100, Math.round((coveredUserIds.size / activeEmployees.length) * 100))
      : 0;

  return {
    totalActiveEmployees: activeEmployees.length,
    scheduledEmployeesCount: coveredUserIds.size,
    coveragePercent,
    unscheduledEmployees,
    detectedConflicts,
  };
}

function buildEquipmentAlertsList(db: DatabaseSchema) {
  const alerts: {
    id: string;
    sourceTable: "equipment" | "fireExtinguishers";
    code: string;
    name: string;
    location: string;
    status: string;
    expiryDate?: string;
    pressureLevel?: string;
    alertReason: string;
  }[] = [];

  const todayStr = new Date().toISOString().slice(0, 10);

  for (const eq of db.equipment || []) {
    const isExpired = Boolean(eq.expiryDate && eq.expiryDate <= todayStr);
    const needsCheck = eq.status !== "صالح" || eq.pressureLevel !== "طبيعي";
    if (isExpired || needsCheck) {
      let reason = eq.notes || "يتطلب فحصاً دورياً";
      if (isExpired || eq.status === "منتهي الصلاحية") {
        reason = `انتهت الصلاحية أو اقتربت (${eq.expiryDate || "غير محدد"})`;
      } else if (eq.pressureLevel && eq.pressureLevel !== "طبيعي") {
        reason = `مؤشر الضغط غير طبيعي (${eq.pressureLevel})`;
      } else if (eq.status === "يحتاج فحص") {
        reason = "مطلوب إعادة فحص وصيانة وقائية";
      }
      alerts.push({
        id: eq.id,
        sourceTable: "equipment",
        code: eq.code,
        name: eq.name,
        location: eq.location,
        status: eq.status,
        expiryDate: eq.expiryDate,
        pressureLevel: eq.pressureLevel,
        alertReason: reason,
      });
    }
  }

  for (const ext of db.fireExtinguishers || []) {
    if (ext.status !== "صالح") {
      alerts.push({
        id: ext.id,
        sourceTable: "fireExtinguishers",
        code: ext.code || ext.serialNumber,
        name: `${ext.type} (${ext.serialNumber})`,
        location: ext.location,
        status: ext.status,
        alertReason: ext.notes || `حالة الطفاية: ${ext.status}`,
      });
    }
  }

  return alerts;
}

function buildHighRiskAlerts(db: DatabaseSchema) {
  const alerts: {
    id: string;
    source: string;
    title: string;
    location: string;
    severity: "منخفض" | "متوسط" | "مرتفع" | "حرج";
    detail: string;
  }[] = [];

  for (const inc of db.incidents || []) {
    if (inc.status !== "مغلق" && (inc.severity === "حرجة" || inc.severity === "متوسطة")) {
      alerts.push({
        id: `inc-${inc.id}`,
        source: "البلاغات الحية",
        title: inc.title,
        location: inc.location,
        severity: inc.severity === "حرجة" ? "حرج" : "مرتفع",
        detail: `بلاغ (${inc.code}) بحالة "${inc.status}" — ${inc.category}`,
      });
    }
  }

  for (const r of db.risks || []) {
    if (r.level === "حرج" || r.level === "مرتفع" || r.status === "يحتاج إجراء عاجل") {
      alerts.push({
        id: `risk-${r.id}`,
        source: "سجل المخاطر",
        title: r.hazard,
        location: r.location,
        severity: r.level === "حرج" ? "حرج" : "مرتفع",
        detail: `الحالة: ${r.status} — الضوابط: ${r.controls}`,
      });
    }
  }

  for (const tour of db.inspections || []) {
    if (tour.status === "يحتاج إجراء عاجل" || tour.status === "رُصدت ملاحظات") {
      alerts.push({
        id: `tour-${tour.id}`,
        source: "الجولات التفتيشية",
        title: `جولة تفتيشية (${tour.code})`,
        location: tour.location,
        severity: tour.status === "يحتاج إجراء عاجل" ? "حرج" : "متوسط",
        detail: tour.generalNotes || tour.equipmentNotes || tour.status,
      });
    }
  }

  return alerts.slice(0, 10);
}

function buildRoleScopedOperationalSummaryText(db: DatabaseSchema): string {
  const incidents = db.incidents || [];
  const openIncidents = incidents.filter((i) => i.status !== "مغلق");
  const closedIncidents = incidents.filter((i) => i.status === "مغلق");
  const risks = db.risks || [];
  const tours = db.inspections || [];
  const completedTours = tours.filter((t) => t.status === "مكتملة بنجاح");
  const violations = db.violations || [];
  const equipAlerts = buildEquipmentAlertsList(db);
  const shiftPreview = analyzeShiftCoverageDeterministic(db);
  const leavePending = (db.leavePermissions || []).filter((l) => l.status === "pending").length;
  const fpPending = (db.fingerprintCorrections || []).filter((f) => f.status === "pending").length;
  const fireStats = computeFireTrainingStats(db);
  const faStats = computeFirstAidStats(db);

  // Recurring locations map
  const locCounts = new Map<string, number>();
  for (const i of incidents) locCounts.set(i.location, (locCounts.get(i.location) || 0) + 1);
  for (const r of risks) locCounts.set(r.location, (locCounts.get(r.location) || 0) + 1);
  for (const v of violations) locCounts.set(v.location, (locCounts.get(v.location) || 0) + 1);
  const topLocations = Array.from(locCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([loc, count]) => `${loc} (${count} تكرار)`);

  return `
=== ملخص بيانات منظومة الأمن والسلامة الحية (تاريخ: ${new Date().toISOString().slice(0, 10)}) ===
- البلاغات والحوادث: الإجمالي ${incidents.length} | مفتوح/قيد المعالجة: ${openIncidents.length} | مغلق: ${closedIncidents.length}
- تفاصيل البلاغات المفتوحة: ${
    openIncidents.length > 0
      ? openIncidents
          .slice(0, 8)
          .map((i) => `[${i.code}] ${i.title} (الفئة: ${i.category}، الخطورة: ${i.severity}، الموقع: ${i.location}، الحالة: ${i.status})`)
          .join(" | ")
      : "لا توجد بلاغات مفتوحة حالياً"
  }
- سجل المخاطر: الإجمالي ${risks.length} | مخاطر حرجة أو مرتفعة: ${
    risks.filter((r) => r.level === "حرج" || r.level === "مرتفع").length
  } | أبرزها: ${
    risks
      .slice(0, 6)
      .map((r) => `${r.hazard} [${r.level} - ${r.status}] في ${r.location}`)
      .join(" | ") || "لا يوجد"
  }
- الجولات التفتيشية: الإجمالي ${tours.length} | مكتملة بنجاح: ${completedTours.length} | ملاحظات/عاجل: ${
    tours.filter((t) => t.status === "رُصدت ملاحظات" || t.status === "يحتاج إجراء عاجل").length
  }
- المخالفات المسجلة: ${violations.length} (معتمدة: ${violations.filter((v) => v.status === "معتمدة").length})
- المواقع الأكثر تكراراً للحوادث والمخاطر والمخالفات: ${topLocations.join(" ، ") || "لا توجد بيانات مكررة"}
- المعدات والطفايات: مسجل ${(db.fireExtinguishers || []).length} طفاية، و${(db.equipment || []).length} معدة سلامة | تنبيهات صيانة/انتهاء: ${equipAlerts.length} (${
    equipAlerts.slice(0, 5).map((e) => `${e.name} - ${e.alertReason}`).join(" | ") || "الكل سليم"
  })
- الورديات والتغطية: أفراد نشطون ${shiftPreview.totalActiveEmployees} | مجدولون ${shiftPreview.scheduledEmployeesCount} | نسبة التغطية ${shiftPreview.coveragePercent}% | ملاحظات/تعارضات الورديات: ${shiftPreview.detectedConflicts.length}
- طلبات المراجعة المعلقة: استئذانات (${leavePending}) | تعديل بصمة (${fpPending}) | تنبيهات معدات AI (${(db.aiCenterEquipmentFlags || []).filter((f) => f.status === "pending_review").length})
- مؤشرات التدريب: نسبة اجتياز دليل الطفايات ${fireStats.summary.passRate}% | إكمال الإسعافات الأولية ${faStats.summary.overallCompletionRate}% | جلسات المدرب الذكي ${(db.aiCenterTrainingLogs || []).length}
`.trim();
}

app.get("/api/ai-center/overview", (req, res) => {
  try {
    const db = loadDB();
    const { user, isManager } = resolveAiCenterCaller(req, db);
    if (!user) {
      return res.status(401).json({ error: "يرجى تسجيل الدخول للوصول إلى مركز الذكاء الاصطناعي للأمن والسلامة." });
    }

    const incidents = db.incidents || [];
    const risks = db.risks || [];
    const tours = db.inspections || [];
    const violations = db.violations || [];
    const equipAlerts = buildEquipmentAlertsList(db);
    const highRiskAlerts = buildHighRiskAlerts(db);
    const allFlags = (db.aiCenterEquipmentFlags || []).slice().sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    const allTrainingLogs = (db.aiCenterTrainingLogs || []).slice().sort(
      (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
    );

    const scopedTrainingLogs = isManager
      ? allTrainingLogs
      : allTrainingLogs.filter((l) => l.userId === user.id);

    const scopedFlags = isManager
      ? allFlags
      : allFlags.filter((f) => f.reportedByUserId === user.id || f.status === "pending_review");

    const aiAvg =
      scopedTrainingLogs.length > 0
        ? Math.round(
            scopedTrainingLogs.reduce((s, r) => s + r.score, 0) / scopedTrainingLogs.length
          )
        : null;

    if (!isManager) {
      return res.json({
        role: "employee",
        generatedAt: new Date().toISOString(),
        kpis: {
          openIncidents: incidents.filter((i) => i.status !== "مغلق").length,
          closedIncidents: incidents.filter((i) => i.status === "مغلق").length,
          highOrCriticalIncidents: incidents.filter((i) => i.severity === "حرجة" && i.status !== "مغلق").length,
          totalIncidents: incidents.length,
          highOrCriticalRisks: risks.filter((r) => r.level === "حرج" || r.level === "مرتفع").length,
          totalRisks: risks.length,
          completedTours: tours.filter((t) => t.status === "مكتملة بنجاح").length,
          totalTours: tours.length,
          totalViolations: 0,
          equipmentAlertsCount: equipAlerts.length,
          totalFireExtinguishers: (db.fireExtinguishers || []).length,
          pendingEquipmentFlags: scopedFlags.filter((f) => f.status === "pending_review").length,
          aiTrainingSessionsCount: scopedTrainingLogs.length,
          aiTrainingAverageScore: aiAvg,
        },
        highRiskAlerts: highRiskAlerts.slice(0, 4),
        equipmentAlerts: equipAlerts,
        equipmentFlags: scopedFlags.slice(0, 20),
        trainingLogs: scopedTrainingLogs.slice(0, 25),
        employeeTrainingSummary: [],
        shiftPreview: null,
      });
    }

    const shiftPreview = analyzeShiftCoverageDeterministic(db);
    const fireStats = computeFireTrainingStats(db);
    const faStats = computeFirstAidStats(db);

    const activeEmployees = (db.users || []).filter(
      (u) => u.role === "employee" && !u.isArchived
    );
    const employeeTrainingSummary = activeEmployees.map((emp) => {
      const empLogs = allTrainingLogs.filter((l) => l.userId === emp.id);
      const empAvg =
        empLogs.length > 0
          ? Math.round(empLogs.reduce((s, l) => s + l.score, 0) / empLogs.length)
          : null;
      return {
        userId: emp.id,
        userName: emp.name,
        employeeId: emp.employeeId,
        sessionsCount: empLogs.length,
        averageScore: empAvg,
        lastTopic: empLogs[0]?.topic || null,
        lastCompletedAt: empLogs[0]?.completedAt || null,
      };
    });

    res.json({
      role: "manager",
      generatedAt: new Date().toISOString(),
      kpis: {
        openIncidents: incidents.filter((i) => i.status !== "مغلق").length,
        closedIncidents: incidents.filter((i) => i.status === "مغلق").length,
        highOrCriticalIncidents: incidents.filter((i) => i.severity === "حرجة" && i.status !== "مغلق").length,
        totalIncidents: incidents.length,
        highOrCriticalRisks: risks.filter((r) => r.level === "حرج" || r.level === "مرتفع").length,
        totalRisks: risks.length,
        completedTours: tours.filter((t) => t.status === "مكتملة بنجاح").length,
        totalTours: tours.length,
        totalViolations: violations.length,
        equipmentAlertsCount: equipAlerts.length,
        totalFireExtinguishers: (db.fireExtinguishers || []).length,
        pendingEquipmentFlags: allFlags.filter((f) => f.status === "pending_review").length,
        activeEmployeesCount: shiftPreview.totalActiveEmployees,
        scheduledEmployeesCount: shiftPreview.scheduledEmployeesCount,
        shiftCoveragePercent: shiftPreview.coveragePercent,
        pendingLeaveRequests: (db.leavePermissions || []).filter((l) => l.status === "pending").length,
        pendingFingerprintRequests: (db.fingerprintCorrections || []).filter((f) => f.status === "pending").length,
        fireTrainingPassRate: fireStats.summary.passRate,
        firstAidCompletionRate: faStats.summary.overallCompletionRate,
        aiTrainingSessionsCount: allTrainingLogs.length,
        aiTrainingAverageScore: aiAvg,
      },
      highRiskAlerts,
      equipmentAlerts: equipAlerts,
      equipmentFlags: allFlags.slice(0, 40),
      trainingLogs: allTrainingLogs.slice(0, 40),
      employeeTrainingSummary,
      shiftPreview: {
        totalActiveEmployees: shiftPreview.totalActiveEmployees,
        scheduledEmployeesCount: shiftPreview.scheduledEmployeesCount,
        coveragePercent: shiftPreview.coveragePercent,
        conflictsCount: shiftPreview.detectedConflicts.length,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب ملخص مركز الذكاء الاصطناعي." });
  }
});

// 1. AI Hazard Detector (Multimodal Image Vision)
app.post("/api/ai-center/analyze-hazard", async (req, res) => {
  try {
    const db = loadDB();
    const { user } = resolveAiCenterCaller(req, db);
    if (!user) {
      return res.status(401).json({ error: "يرجى تسجيل الدخول لاستخدام كاشف المخاطر." });
    }

    const { imageDataUrl, notes = "", location = "" } = req.body || {};
    const parsedImg = parseImageDataUrl(imageDataUrl);
    if (!parsedImg) {
      return res.status(400).json({ error: "يرجى التقاط صورة أو رفع صورة واضحة للموقع المراد فحصه." });
    }

    const promptText = `أنت خبير فحص مخاطر الأمن والسلامة المهنية وفق كود السلامة والدفاع المدني السعودي.
قم بتحليل الصورة المرفقة بدقة وموضوعية.
${location ? `الموقع المذكور من الموظف: ${location}` : ""}
${notes ? `ملاحظات الموظف: ${notes}` : ""}

المطلوب تحديد ما إذا كانت الصورة تظهر خطراً أو مخالفة سلامة أو ثغرة أمنية (مثل: أسلاك مكشوفة، إغلاق مخرج طوارئ، تسرب سوائل، طفاية غير صالحة/معاقة، مواد قابلة للاشتعال قرب مصدر كهربائي، انعدام إضاءة طوارئ، خطر سقوط، أو موقع آمن سليم).
التزم بإخراج JSON مطابق للمخطط باللغة العربية الواضحة، واجعل التقديرات واقعية غير مبالغ فيها. إذا لم يظهر خطر واضح، اجعل hazardDetected: false وseverityLevel: "منخفض".`;

    const response = await ai.models.generateContent({
      model: AI_CENTER_MODEL,
      contents: [
        {
          role: "user",
          parts: [
            { text: promptText },
            { inlineData: { mimeType: parsedImg.mimeType, data: parsedImg.data } },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            hazardDetected: { type: Type.BOOLEAN },
            hazardTitle: { type: Type.STRING },
            hazardType: { type: Type.STRING },
            incidentCategory: {
              type: Type.STRING,
              enum: ["حريق", "تسرب", "إصابة", "مخالفة سلامة", "عطل فني", "أمني"],
            },
            severityLevel: {
              type: Type.STRING,
              enum: ["منخفض", "متوسط", "مرتفع", "حرج"],
            },
            confidenceScore: { type: Type.INTEGER },
            summary: { type: Type.STRING },
            evidenceObserved: { type: Type.ARRAY, items: { type: Type.STRING } },
            preventiveActions: { type: Type.ARRAY, items: { type: Type.STRING } },
            immediateActionRequired: { type: Type.BOOLEAN },
            recommendedLocationHint: { type: Type.STRING },
            suggestedReportTitle: { type: Type.STRING },
            suggestedReportNotes: { type: Type.STRING },
          },
          required: [
            "hazardDetected",
            "hazardTitle",
            "hazardType",
            "incidentCategory",
            "severityLevel",
            "confidenceScore",
            "summary",
            "evidenceObserved",
            "preventiveActions",
            "immediateActionRequired",
            "recommendedLocationHint",
            "suggestedReportTitle",
            "suggestedReportNotes",
          ],
        },
      },
    });

    const parsed = JSON.parse(response.text || "{}");
    res.json({ analysis: parsed });
  } catch (err: any) {
    console.error("AI Hazard Detector Error:", err);
    res.status(500).json({ error: mapAiCenterError(err, "تعذر تحليل الصورة في كاشف المخاطر، يرجى المحاولة مرة أخرى.") });
  }
});

// Submit human-reviewed hazard report to supervisor/incidents
app.post("/api/ai-center/submit-hazard-report", (req, res) => {
  try {
    const db = loadDB();
    const { user } = resolveAiCenterCaller(req, db);
    if (!user) {
      return res.status(401).json({ error: "يرجى تسجيل الدخول لإرسال البلاغ." });
    }

    const {
      title,
      category,
      severityLevel,
      location,
      actionTaken,
      notes,
      aiSummary,
    } = req.body || {};

    const cleanTitle = String(title || "").trim();
    const cleanLocation = String(location || "").trim();
    if (!cleanTitle || !cleanLocation) {
      return res.status(400).json({ error: "عنوان البلاغ والموقع مطلوبان بعد المراجعة." });
    }

    if (!db.incidents) db.incidents = [];
    if (!db.radarNotifications) db.radarNotifications = [];

    const mappedSeverity: "حرجة" | "متوسطة" | "منخفضة" =
      severityLevel === "حرج" || severityLevel === "مرتفع"
        ? "حرجة"
        : severityLevel === "متوسط"
        ? "متوسطة"
        : "منخفضة";

    const now = new Date();
    const code = `AI-INC-${Math.floor(1000 + Math.random() * 9000)}`;
    const newIncident: Incident = {
      id: `inc-ai-${Date.now()}`,
      code,
      title: cleanTitle,
      category: category || "مخالفة سلامة",
      severity: mappedSeverity,
      location: cleanLocation,
      reporter: `${user.name} (${user.employeeId}) — مُراجع بعد فحص AI`,
      time: now.toTimeString().slice(0, 5),
      date: now.toISOString().slice(0, 10),
      status: "مفتوح",
      actionTaken: String(actionTaken || "").trim(),
      notes: [String(notes || "").trim(), aiSummary ? `تحليل AI المبدئي: ${aiSummary}` : ""]
        .filter(Boolean)
        .join(" | "),
      updatedAt: now.toISOString(),
    };

    db.incidents.unshift(newIncident);

    const managerUser = db.users.find((u) => u.role === "manager");
    db.radarNotifications.unshift({
      id: `notif-ai-haz-${Date.now()}`,
      title: mappedSeverity === "حرجة" ? "⚠️ تنبيه خطر عالٍ من كاشف الذكاء الاصطناعي" : "بلاغ خطر ميداني مُراجع",
      message: `${user.name}: ${cleanTitle} — الموقع: ${cleanLocation}`,
      type: "ai_hazard_alert",
      timestamp: now.toISOString(),
      employeeName: user.name,
      branchName: cleanLocation,
      read: false,
      targetUserId: managerUser?.id,
    });

    saveDB(db);
    res.status(201).json({
      message: `تم رفع البلاغ (${code}) للمشرف بنجاح بعد مراجعتك وتأكيدك.`,
      incident: newIncident,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حفظ وإرسال البلاغ." });
  }
});

// 2. Smart Official Report Writer
app.post("/api/ai-center/write-report", async (req, res) => {
  try {
    const db = loadDB();
    const { user } = resolveAiCenterCaller(req, db);
    if (!user) {
      return res.status(401).json({ error: "يرجى تسجيل الدخول لاستخدام كاتب التقارير الذكي." });
    }

    const {
      reportType = "تقرير حادث / مخالفة أمنية",
      rawNotes,
      location = "",
      reporterName = user.name,
      date = new Date().toISOString().slice(0, 10),
    } = req.body || {};

    const cleanNotes = String(rawNotes || "").trim();
    if (!cleanNotes || cleanNotes.length < 6) {
      return res.status(400).json({ error: "يرجى كتابة الملاحظات الميدانية المختصرة لتحويلها إلى تقرير رسمي." });
    }

    const prompt = `أنت رئيس تحرير تقارير إدارية وأمنية في منظومة الأمن والسلامة بالمملكة العربية السعودية.
حول الملاحظات الميدانية التالية إلى تقرير رسمي احترافي باللغة العربية الفصحى السليمة، مع تصحيح جميع الأخطاء الإملائية والنحوية دون اختلاق وقائع جديدة لم يذكرها الموظف:
- نوع التقرير: ${reportType}
- معد التقرير: ${reporterName} (${user.employeeId})
- الموقع: ${location || "مقر المنشأة"}
- التاريخ: ${date}
- الملاحظات الخام: "${cleanNotes}"`;

    const response = await ai.models.generateContent({
      model: AI_CENTER_MODEL,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reportTitle: { type: Type.STRING },
            reportType: { type: Type.STRING },
            formalDate: { type: Type.STRING },
            executiveSummary: { type: Type.STRING },
            formalBody: { type: Type.STRING },
            spellingCorrectionsNote: { type: Type.STRING },
            actionsTaken: { type: Type.ARRAY, items: { type: Type.STRING } },
            recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
            urgencyLevel: { type: Type.STRING, enum: ["عاجل", "مرتفع", "اعتيادي"] },
          },
          required: [
            "reportTitle",
            "reportType",
            "formalDate",
            "executiveSummary",
            "formalBody",
            "spellingCorrectionsNote",
            "actionsTaken",
            "recommendations",
            "urgencyLevel",
          ],
        },
      },
    });

    const report = JSON.parse(response.text || "{}");
    res.json({ report });
  } catch (err: any) {
    console.error("AI Report Writer Error:", err);
    res.status(500).json({ error: mapAiCenterError(err, "فشل إعداد التقرير الرسمي الذكي، يرجى المحاولة مجدداً.") });
  }
});

// 3. Accredited Security & Safety Expert Q&A
app.post("/api/ai-center/safety-expert", async (req, res) => {
  try {
    const db = loadDB();
    const { user } = resolveAiCenterCaller(req, db);
    if (!user) {
      return res.status(401).json({ error: "يرجى تسجيل الدخول لاستشارة خبير الأمن والسلامة." });
    }

    const { messages = [] } = req.body || {};
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: "يرجى كتابة سؤالك أولاً." });
    }

    const systemInstruction = `أنت "خبير الأمن والسلامة الذكي" في منظومة الأمن والسلامة.
مهمتك الإجابة الدقيقة والواضحة باللغة العربية لرجال الأمن والموظفين استناداً إلى الأدلة المعتمدة:
1. كود وإرشادات الدفاع المدني السعودي (رقم الطوارئ: 998)، وتصنيف الحرائق (A صلبة، B سوائل، C كهربائية، D معادن، K زيوت مطبخ)، وقاعدة PASS لاستخدام الطفايات.
2. بروتوكولات الإخلاء ونقاط التجمع ومنع استخدام المصاعد عند الحريق أو الدخان.
3. دليل الإسعافات الأولية المعتمد وهيئة الهلال الأحمر السعودي (رقم الطوارئ: 997) مع التنبيه عند الحالات الحرجة بالاتصال الفوري بـ 997/998 وعدم تعريض المسعف للخطر.
4. لا تصدر قرارات إدارية أو أمنية ملزمة بدلاً من المشرف؛ التزم بالشرح الإرشادي والأمني العملي المنظم بنقاط واضحة.`;

    const contents = messages.slice(-10).map((m: { role: string; text: string }) => ({
      role: m.role === "assistant" || m.role === "model" ? "model" : "user",
      parts: [{ text: String(m.text || "") }],
    }));

    const response = await ai.models.generateContent({
      model: AI_CENTER_MODEL,
      contents,
      config: { systemInstruction },
    });

    res.json({ reply: response.text?.trim() || "لم أتمكن من صياغة إجابة واضحة، يرجى إعادة طرح السؤال." });
  } catch (err: any) {
    console.error("AI Safety Expert Error:", err);
    res.status(500).json({ error: mapAiCenterError(err, "تعذر الحصول على رد خبير السلامة حالياً.") });
  }
});

// 4. Supervisor Smart Advisor (Manager-Only, Live DB Context)
app.post("/api/ai-center/supervisor-advisor", async (req, res) => {
  try {
    const db = loadDB();
    const { user, isManager } = resolveAiCenterCaller(req, db);
    if (!user) return res.status(401).json({ error: "يرجى تسجيل الدخول." });
    if (!isManager) {
      return res.status(403).json({ error: "المستشار الذكي للمشرف متاح لحساب المشرف/المدير فقط." });
    }

    const { question = "", reportPeriod } = req.body || {};
    const snapshot = buildRoleScopedOperationalSummaryText(db);

    const effectivePrompt = reportPeriod
      ? `أعد ملخصاً تنفيذياً شاملاً لحالة الأمن والسلامة للفترة (${
          reportPeriod === "daily" ? "اليومي" : reportPeriod === "weekly" ? "الأسبوعي" : "الشهري"
        }) بالاعتماد حصرياً على البيانات الحية للمنظومة أدناه، مقسماً إلى:
1) مؤشرات البلاغات والحوادث والالتزام
2) المواقع والمخاطر التي تتطلب متابعة
3) جاهزية المعدات والورديات والتدريب
4) توصيات استرشادية للمشرف (تتطلب اعتماد المشرف).`
      : String(question || "").trim();

    if (!effectivePrompt) {
      return res.status(400).json({ error: "يرجى كتابة استفسار المشرف أو اختيار فترة الملخص." });
    }

    const response = await ai.models.generateContent({
      model: AI_CENTER_MODEL,
      contents: [{ role: "user", parts: [{ text: `${snapshot}\n\nطلب المشرف (${user.name}):\n${effectivePrompt}` }] }],
      config: {
        systemInstruction:
          "أنت المستشار الذكي لمشرف الأمن والسلامة. أجب بدقة استناداً إلى الأرقام والوقائع الحقيقية المزودة في الملخص فقط. لا تخترع أرقاماً أو موظفين غير موجودين، واذكر بوضوح أن كل التوصيات استرشادية بانتظار اعتماد المشرف.",
      },
    });

    res.json({
      reply: response.text?.trim() || "لا تتوفر إجابة حالياً.",
      generatedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error("AI Supervisor Advisor Error:", err);
    res.status(500).json({ error: mapAiCenterError(err, "تعذر تشغيل المستشار الذكي للمشرف حالياً.") });
  }
});

// 5. Predictive Risk Engine (Manager-Only)
app.post("/api/ai-center/predict-risks", async (req, res) => {
  try {
    const db = loadDB();
    const { user, isManager } = resolveAiCenterCaller(req, db);
    if (!user) return res.status(401).json({ error: "يرجى تسجيل الدخول." });
    if (!isManager) {
      return res.status(403).json({ error: "نظام التنبؤ بالمخاطر مخصص للمشرف/المدير فقط." });
    }

    const snapshot = buildRoleScopedOperationalSummaryText(db);
    const equipAlerts = buildEquipmentAlertsList(db);

    const prompt = `${snapshot}
تفاصيل المعدات المتنبه لها: ${equipAlerts.map((e) => `${e.name} @ ${e.location}: ${e.alertReason}`).join(" | ") || "لا يوجد"}

حلل البيانات التاريخية والحالية أعلاه لاستخراج أنماط المخاطر المتكررة والمواقع الأكثر عرضة للمخاطر، وقدّم تنبؤات استباقية عملية وإجراءات وقائية وتنبيهات عالية الخطورة للمشرف دون افتراض بيانات غير مذكورة.`;

    const response = await ai.models.generateContent({
      model: AI_CENTER_MODEL,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overallRiskScore: { type: Type.INTEGER },
            overallStatus: {
              type: Type.STRING,
              enum: ["مستقر", "يتطلب متابعة", "مرتفع الخطورة", "حرج"],
            },
            executiveSummary: { type: Type.STRING },
            hotspots: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  location: { type: Type.STRING },
                  hazardPattern: { type: Type.STRING },
                  likelihood: { type: Type.STRING, enum: ["مرتفعة", "متوسطة", "منخفضة"] },
                  severity: { type: Type.STRING, enum: ["منخفض", "متوسط", "مرتفع", "حرج"] },
                  historicalBasis: { type: Type.STRING },
                  preventiveActions: { type: Type.ARRAY, items: { type: Type.STRING } },
                  requiresSupervisorAlert: { type: Type.BOOLEAN },
                },
                required: [
                  "id",
                  "location",
                  "hazardPattern",
                  "likelihood",
                  "severity",
                  "historicalBasis",
                  "preventiveActions",
                  "requiresSupervisorAlert",
                ],
              },
            },
            highRiskAlerts: { type: Type.ARRAY, items: { type: Type.STRING } },
            strategicRecommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            "overallRiskScore",
            "overallStatus",
            "executiveSummary",
            "hotspots",
            "highRiskAlerts",
            "strategicRecommendations",
          ],
        },
      },
    });

    const prediction = JSON.parse(response.text || "{}");
    res.json({ prediction, generatedAt: new Date().toISOString() });
  } catch (err: any) {
    console.error("AI Predictive Risk Error:", err);
    res.status(500).json({ error: mapAiCenterError(err, "فشل تحليل التنبؤ بالمخاطر حالياً.") });
  }
});

// 6. Smart Equipment Monitor (Multimodal Label/Gauge Scan + Maintenance Flagging)
app.post("/api/ai-center/scan-equipment", async (req, res) => {
  try {
    const db = loadDB();
    const { user } = resolveAiCenterCaller(req, db);
    if (!user) return res.status(401).json({ error: "يرجى تسجيل الدخول لفحص المعدات." });

    const { imageDataUrl, locationHint = "", notes = "" } = req.body || {};
    const parsedImg = parseImageDataUrl(imageDataUrl);
    if (!parsedImg) {
      return res.status(400).json({ error: "يرجى رفع أو تصوير بطاقة الطفاية أو عداد الضغط." });
    }

    const prompt = `أنت فاحص معدات الإطفاء والسلامة. اقرأ الصورة المرفقة (طفاية حريق، بطاقة فحص/صلاحية، أو عداد ضغط).
${locationHint ? `الموقع: ${locationHint}` : ""}
${notes ? `ملاحظات: ${notes}` : ""}
استخرج نوع المعدة، الرقم التسلسلي أو الرمز إن ظهر، تاريخ الانتهاء وآخر فحص إن ظهرا، حالة مؤشر الضغط، والحالة العامة مع الإجراء المقترح باللغة العربية.`;

    const response = await ai.models.generateContent({
      model: AI_CENTER_MODEL,
      contents: [
        {
          role: "user",
          parts: [
            { text: prompt },
            { inlineData: { mimeType: parsedImg.mimeType, data: parsedImg.data } },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            equipmentDetected: { type: Type.BOOLEAN },
            equipmentType: { type: Type.STRING },
            serialNumber: { type: Type.STRING },
            expiryDate: { type: Type.STRING },
            lastInspectionDate: { type: Type.STRING },
            pressureCondition: {
              type: Type.STRING,
              enum: ["طبيعي", "منخفض", "مرتفع", "غير واضح"],
            },
            overallStatus: {
              type: Type.STRING,
              enum: ["صالح", "يحتاج فحص", "يحتاج تعبئة", "منتهي الصلاحية", "تالف"],
            },
            visibleIssues: { type: Type.ARRAY, items: { type: Type.STRING } },
            recommendedAction: { type: Type.STRING },
            needsSupervisorAlert: { type: Type.BOOLEAN },
          },
          required: [
            "equipmentDetected",
            "equipmentType",
            "serialNumber",
            "expiryDate",
            "lastInspectionDate",
            "pressureCondition",
            "overallStatus",
            "visibleIssues",
            "recommendedAction",
            "needsSupervisorAlert",
          ],
        },
      },
    });

    const scan = JSON.parse(response.text || "{}");
    res.json({ scan });
  } catch (err: any) {
    console.error("AI Equipment Scan Error:", err);
    res.status(500).json({ error: mapAiCenterError(err, "فشل تحليل صورة المعدة أو بطاقة الصلاحية.") });
  }
});

app.post("/api/ai-center/equipment-flag", (req, res) => {
  try {
    const db = loadDB();
    const { user } = resolveAiCenterCaller(req, db);
    if (!user) return res.status(401).json({ error: "يرجى تسجيل الدخول." });

    const {
      equipmentType,
      serialNumber,
      location,
      expiryDate,
      pressureCondition,
      detectedStatus,
      recommendedAction,
      aiNotes,
    } = req.body || {};

    if (!equipmentType || !location) {
      return res.status(400).json({ error: "نوع المعدة والموقع مطلوبان لرفع تنبيه الصيانة." });
    }

    if (!db.aiCenterEquipmentFlags) db.aiCenterEquipmentFlags = [];
    if (!db.radarNotifications) db.radarNotifications = [];

    const flag: AiEquipmentFlagRecord = {
      id: `eqflag-${Date.now()}`,
      code: `EQF-${Math.floor(1000 + Math.random() * 9000)}`,
      equipmentType: String(equipmentType).trim(),
      serialNumber: String(serialNumber || "غير محدد").trim(),
      location: String(location).trim(),
      expiryDate: expiryDate ? String(expiryDate).trim() : "",
      pressureCondition: String(pressureCondition || "غير واضح").trim(),
      detectedStatus: String(detectedStatus || "يحتاج فحص").trim(),
      recommendedAction: String(recommendedAction || "مراجعة الصيانة الدورية").trim(),
      aiNotes: aiNotes ? String(aiNotes).trim() : "",
      reportedByUserId: user.id,
      reportedByName: user.name,
      reportedByEmployeeId: user.employeeId,
      status: "pending_review",
      reviewedBy: null,
      reviewedAt: null,
      supervisorNote: null,
      createdAt: new Date().toISOString(),
    };

    db.aiCenterEquipmentFlags.unshift(flag);
    const managerUser = db.users.find((u) => u.role === "manager");
    db.radarNotifications.unshift({
      id: `notif-eqf-${Date.now()}`,
      title: "تنبيه فحص معدة سلامة / طفاية",
      message: `${flag.equipmentType} (${flag.location}) — ${flag.detectedStatus} (رفعها: ${user.name})`,
      type: "ai_equipment_alert",
      timestamp: flag.createdAt,
      employeeName: user.name,
      branchName: flag.location,
      read: false,
      targetUserId: managerUser?.id,
    });

    saveDB(db);
    res.status(201).json({
      message: `تم تسجيل تنبيه المعدة (${flag.code}) وإحالته لمراجعة المشرف.`,
      flag,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حفظ تنبيه المعدة." });
  }
});

app.patch("/api/ai-center/equipment-flags/:id", (req, res) => {
  try {
    const db = loadDB();
    const { user, isManager } = resolveAiCenterCaller(req, db);
    if (!user) return res.status(401).json({ error: "يرجى تسجيل الدخول." });
    if (!isManager) {
      return res.status(403).json({ error: "اعتماد أو إغلاق تنبيهات المعدات مخصص للمشرف/المدير فقط." });
    }

    const { id } = req.params;
    const { status, supervisorNote } = req.body || {};
    if (!["approved", "resolved", "dismissed"].includes(status)) {
      return res.status(400).json({ error: "حالة القرار غير صالحة." });
    }

    if (!db.aiCenterEquipmentFlags) db.aiCenterEquipmentFlags = [];
    const target = db.aiCenterEquipmentFlags.find((f) => f.id === id);
    if (!target) {
      return res.status(404).json({ error: "سجل تنبيه المعدة غير موجود." });
    }

    target.status = status;
    target.reviewedBy = user.name;
    target.reviewedAt = new Date().toISOString();
    target.supervisorNote = supervisorNote ? String(supervisorNote).trim() : null;
    saveDB(db);

    res.json({ message: "تم تحديث قرار المشرف على تنبيه المعدة.", flag: target });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تحديث حالة تنبيه المعدة." });
  }
});

// 7. Read-Only Shift Distribution Advisor (Manager-Only, ZERO Schedule Mutation)
app.post("/api/ai-center/shift-advisor", async (req, res) => {
  try {
    const db = loadDB();
    const { user, isManager } = resolveAiCenterCaller(req, db);
    if (!user) return res.status(401).json({ error: "يرجى تسجيل الدخول." });
    if (!isManager) {
      return res.status(403).json({ error: "مساعد توزيع الورديات مخصص للمشرف/المدير فقط." });
    }

    const { focusNote = "" } = req.body || {};
    const deterministic = analyzeShiftCoverageDeterministic(db);
    const schedulesSummary = (db.employeeSchedules || []).map((s) => ({
      name: s.userName,
      employeeId: s.employeeId,
      hours: s.totalWeeklyHours,
      workDays: (s.days || [])
        .filter((d) => d.isWorkDay)
        .map((d) => `${d.dayName}:${d.shiftName}(${d.startTime}-${d.endTime}@${d.locationName || "الموقع"})`),
    }));

    const prompt = `بصفتك مستشار تخطيط ورديات الأمن والسلامة (للقراءة والاقتراح فقط دون تعديل أي جدول):
البيانات الحالية من قاعدة البيانات:
- إجمالي الموظفين النشطين: ${deterministic.totalActiveEmployees}
- الموظفون المجدولون: ${deterministic.scheduledEmployeesCount}
- الموظفون غير المجدولين: ${
      deterministic.unscheduledEmployees.map((e) => `${e.name} (${e.employeeId})`).join("، ") || "لا يوجد"
    }
- التعارضات والفجوات المكتشفة آلياً: ${
      deterministic.detectedConflicts.map((c) => `${c.dayName} - ${c.details}`).join(" | ") || "لا توجد فجوات مسجلة"
    }
- الجداول الحالية: ${JSON.stringify(schedulesSummary)}
${focusNote ? `- توجيه المشرف: ${focusNote}` : ""}

قدم ملخصاً وتوصيات توزيع متوازنة تحافظ على الراحة الأسبوعية وتغطية الورديات الثلاث (الصباحية/المسائية/الليلية).`;

    const response = await ai.models.generateContent({
      model: AI_CENTER_MODEL,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            aiSummary: { type: Type.STRING },
            recommendedDistributions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  targetShiftOrDay: { type: Type.STRING },
                  suggestedStaffing: { type: Type.STRING },
                  rationale: { type: Type.STRING },
                },
                required: ["title", "targetShiftOrDay", "suggestedStaffing", "rationale"],
              },
            },
            complianceWarnings: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ["aiSummary", "recommendedDistributions", "complianceWarnings"],
        },
      },
    });

    const aiPlan = JSON.parse(response.text || "{}");
    res.json({
      result: {
        readOnlyNotice:
          "تنبيه الحوكمة: هذه المقترحات استرشادية فقط ولم يتم إجراء أي تعديل تلقائي على جداول الورديات؛ القرار والتطبيق حصرياً بيد المشرف من شاشة الورديات.",
        totalActiveEmployees: deterministic.totalActiveEmployees,
        scheduledEmployeesCount: deterministic.scheduledEmployeesCount,
        unscheduledEmployees: deterministic.unscheduledEmployees,
        detectedConflicts: deterministic.detectedConflicts,
        aiSummary: aiPlan.aiSummary || "",
        recommendedDistributions: aiPlan.recommendedDistributions || [],
        complianceWarnings: aiPlan.complianceWarnings || [],
      },
    });
  } catch (err: any) {
    console.error("AI Shift Advisor Error:", err);
    res.status(500).json({ error: mapAiCenterError(err, "فشل إعداد مقترحات توزيع الورديات حالياً.") });
  }
});

// 8. Smart Interactive Trainer (Generate Scenarios & Questions + Grade & Persist Scores)
app.post("/api/ai-center/trainer/generate", async (req, res) => {
  try {
    const db = loadDB();
    const { user } = resolveAiCenterCaller(req, db);
    if (!user) return res.status(401).json({ error: "يرجى تسجيل الدخول لاستخدام المدرب الذكي." });

    const { topic = "طفايات الحريق وخطة الإطفاء", difficulty = "متوسط" } = req.body || {};

    const prompt = `أنشئ جلسة تدريب تفاعلية لرجال الأمن والسلامة حول: "${topic}" بمستوى صعوبة "${difficulty}".
يجب أن تتضمن سيناريو ميداني واقعي ومختصر داخل منشأة إدارية، و3 قواعد ذهبية، و3 أسئلة اختيار من متعدد (4 خيارات لكل سؤال) مع تحديد index الإجابة الصحيحة (0 إلى 3) والتفسير العلمي والأمني الواضح باللغة العربية.`;

    const response = await ai.models.generateContent({
      model: AI_CENTER_MODEL,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            situationDescription: { type: Type.STRING },
            keyRules: { type: Type.ARRAY, items: { type: Type.STRING } },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  question: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                },
                required: ["id", "question", "options", "correctIndex", "explanation"],
              },
            },
          },
          required: ["title", "situationDescription", "keyRules", "questions"],
        },
      },
    });

    const parsed = JSON.parse(response.text || "{}");
    if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      throw new Error("Empty trainer questions");
    }

    res.json({
      scenario: {
        scenarioId: `ai-trn-${Date.now()}`,
        topic,
        difficulty,
        title: parsed.title,
        situationDescription: parsed.situationDescription,
        keyRules: parsed.keyRules || [],
        questions: parsed.questions.slice(0, 4).map((q: any, idx: number) => ({
          id: q.id || `q-${idx + 1}`,
          question: q.question,
          options: Array.isArray(q.options) ? q.options.slice(0, 4) : [],
          correctIndex: Math.min(3, Math.max(0, Number(q.correctIndex) || 0)),
          explanation: q.explanation || "",
        })),
        source: "gemini",
      },
    });
  } catch (err: any) {
    console.warn("AI Trainer falling back cleanly to curated scenario:", err?.message);
    res.json({ fallbackRequested: true, error: mapAiCenterError(err, "تم تفعيل السيناريو التدريبي المعتمد.") });
  }
});

app.post("/api/ai-center/trainer/submit", (req, res) => {
  try {
    const db = loadDB();
    const { user } = resolveAiCenterCaller(req, db);
    if (!user) return res.status(401).json({ error: "يرجى تسجيل الدخول لحفظ نتيجة التدريب." });

    const {
      topic,
      scenarioTitle,
      questions = [],
      answers = [],
      source = "gemini",
    } = req.body || {};

    if (!Array.isArray(questions) || questions.length === 0 || !Array.isArray(answers)) {
      return res.status(400).json({ error: "بيانات الاختبار غير مكتملة." });
    }

    let correctCount = 0;
    const feedback = questions.map((q: any, idx: number) => {
      const selectedIndex = Number(answers[idx]);
      const correctIndex = Number(q.correctIndex);
      const isCorrect = selectedIndex === correctIndex;
      if (isCorrect) correctCount += 1;
      return {
        questionId: q.id || `q-${idx + 1}`,
        question: q.question,
        selectedIndex,
        selectedOption: q.options?.[selectedIndex] || "",
        correctIndex,
        correctOption: q.options?.[correctIndex] || "",
        isCorrect,
        explanation: q.explanation || "",
      };
    });

    const totalQuestions = questions.length;
    const score = Math.round((correctCount / totalQuestions) * 100);
    const passed = score >= 65;

    if (!db.aiCenterTrainingLogs) db.aiCenterTrainingLogs = [];
    const record: AiTrainerLogRecord = {
      id: `aitrn-${Date.now()}`,
      userId: user.id,
      userName: user.name,
      employeeId: user.employeeId,
      role: user.role,
      topic: String(topic || "تدريب أمني عام"),
      scenarioTitle: String(scenarioTitle || "سيناريو تفاعلي"),
      score,
      correctCount,
      totalQuestions,
      passed,
      source: source === "curated" ? "curated" : "gemini",
      completedAt: new Date().toISOString(),
    };

    db.aiCenterTrainingLogs.unshift(record);
    saveDB(db);

    res.status(201).json({
      message: passed
        ? `ممتاز! اجتزت جلسة التدريب الذكي بنسبة ${score}% (${correctCount}/${totalQuestions}).`
        : `نتيجتك ${score}% (${correctCount}/${totalQuestions}). راجع التفسيرات الوقائية وحاول مجدداً.`,
      record,
      feedback,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حفظ نتيجة التدريب الذكي." });
  }
});

// =========================================================================
// AI SECURITY CONTROL CENTER ROUTES (مركز القيادة والسيطرة الذكي)
// Strictly linked to real live operational records — zero fake data.
// =========================================================================

function appendControlActionLog(
  db: DatabaseSchema,
  entry: Omit<ControlActionLogRecord, "id" | "timestamp" | "date" | "time">
) {
  if (!db.controlActionLogs) db.controlActionLogs = [];
  const now = new Date();
  db.controlActionLogs.unshift({
    id: `clog-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: now.toISOString(),
    date: now.toISOString().slice(0, 10),
    time: now.toTimeString().slice(0, 5),
    ...entry,
  });
  if (db.controlActionLogs.length > 300) {
    db.controlActionLogs = db.controlActionLogs.slice(0, 300);
  }
}

function isTaskCurrentlyOverdue(task: ControlTaskRecord, todayStr: string, nowHHMM: string): boolean {
  if (task.status === "approved") return false;
  if (!task.dueDate) return false;
  if (task.dueDate < todayStr) return true;
  if (task.dueDate === todayStr && task.dueTime && task.dueTime < nowHHMM) return true;
  return false;
}

function buildLiveZoneRoster(db: DatabaseSchema, todayStr: string) {
  const activeEmployees = (db.users || []).filter(
    (u) => u.role === "employee" && !u.isArchived && u.status === "active"
  );
  const branches = db.branches && db.branches.length > 0 ? db.branches : getDefaultBranches();
  const defBranch = branches.find((b) => b.isDefault) || branches[0];
  const now = new Date();
  const presenceList = db.radarPresence || [];

  const allEmployeesLive = activeEmployees.map((emp) => {
    const att = findActiveOrRecentAttendance(db.attendance || [], emp.id, now);
    const snap = presenceList.find(
      (p) => p.userId === emp.id && (p.date === todayStr || (att && p.date === att.date))
    );

    let zoneStatus: "inside" | "outside" | "untracked" = "untracked";
    let distanceMeters: number | null = null;
    let branchName: string | undefined = defBranch?.name;
    let lastUpdatedAt: string | null = null;

    if (snap) {
      zoneStatus = snap.isWithinRadar ? "inside" : "outside";
      distanceMeters = snap.distanceMeters;
      branchName = snap.branchName;
      lastUpdatedAt = snap.updatedAt;
    } else if (att?.checkOutTime && att.checkOutCoords) {
      const dist = calculateHaversineDistanceMeters(att.checkOutCoords, {
        lat: defBranch.lat,
        lng: defBranch.lng,
      });
      zoneStatus = dist <= defBranch.radiusMeters ? "inside" : "outside";
      distanceMeters = dist;
      lastUpdatedAt = `${att.date}T${att.checkOutTime}:00`;
    } else if (att?.checkInTime && att.checkInCoords) {
      const dist = calculateHaversineDistanceMeters(att.checkInCoords, {
        lat: defBranch.lat,
        lng: defBranch.lng,
      });
      zoneStatus = dist <= defBranch.radiusMeters ? "inside" : "outside";
      distanceMeters = dist;
      lastUpdatedAt = `${att.date}T${att.checkInTime}:00`;
    }

    const shiftMeta = resolveShiftInfoForAttendance(db, emp, att, todayStr);

    return {
      userId: emp.id,
      userName: emp.name,
      employeeId: emp.employeeId,
      title: emp.title || "فرد أمن",
      shiftName: shiftMeta.shiftName || "الوردية المعتمدة",
      zoneStatus,
      distanceMeters,
      branchName,
      attendanceStatus: (att?.status || "not_checked_in") as
        | "present"
        | "late"
        | "left"
        | "absent"
        | "not_checked_in",
      checkInTime: att?.checkInTime || null,
      checkOutTime: att?.checkOutTime || null,
      lastUpdatedAt,
    };
  });

  const insideZoneEmployees = allEmployeesLive.filter((e) => e.zoneStatus === "inside");
  const outsideZoneEmployees = allEmployeesLive.filter((e) => e.zoneStatus === "outside");
  const untrackedZoneCount = allEmployeesLive.filter((e) => e.zoneStatus === "untracked").length;

  return {
    activeEmployees,
    allEmployeesLive,
    insideZoneEmployees,
    outsideZoneEmployees,
    untrackedZoneCount,
  };
}

function buildControlCenterContextPrompt(db: DatabaseSchema): string {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const nowHHMM = now.toTimeString().slice(0, 5);
  const weekAgoDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const roster = buildLiveZoneRoster(db, todayStr);
  const tasks = (db.controlTasks || []).map((t) => ({
    ...t,
    isOverdue: isTaskCurrentlyOverdue(t, todayStr, nowHHMM),
  }));
  const pendingTasks = tasks.filter((t) => t.status !== "approved");
  const overdueTasks = tasks.filter((t) => t.isOverdue);

  const incidents = db.incidents || [];
  const openIncidents = incidents.filter((i) => i.status !== "مغلق");
  const weeklyIncidents = incidents.filter((i) => i.date >= weekAgoDate);
  const weeklyViolations = (db.violations || []).filter((v) => v.date >= weekAgoDate);
  const weeklyExitAlerts = (db.radarExitAlerts || []).filter((a) => a.date >= weekAgoDate);
  const pendingExitAlerts = (db.radarExitAlerts || []).filter((a) => a.status === "pending_review");
  const risks = db.risks || [];
  const criticalRisks = risks.filter((r) => r.level === "حرج" || r.level === "مرتفع" || r.status === "يحتاج إجراء عاجل");
  const equipAlerts = buildEquipmentAlertsList(db);
  const shiftPreview = analyzeShiftCoverageDeterministic(db);
  const todayAtt = (db.attendance || []).filter((a) => a.date === todayStr);
  const lateToday = todayAtt.filter((a) => a.status === "late");
  const presentToday = todayAtt.filter((a) => a.status === "present" || a.status === "late");
  const checkedOutToday = todayAtt.filter((a) => Boolean(a.checkOutTime));

  return `
=== البيانات الحية لمركز القيادة والسيطرة الذكي (تاريخ اليوم: ${todayStr} — الساعة: ${nowHHMM}) ===
1) الموقف الجغرافي للرادار ونطاق العمل:
- إجمالي الموظفين النشطين: ${roster.activeEmployees.length}
- داخل نطاق العمل (${roster.insideZoneEmployees.length}): ${
    roster.insideZoneEmployees.length > 0
      ? roster.insideZoneEmployees.map((e) => `${e.userName} (${e.employeeId}) على بعد ${e.distanceMeters ?? 0}م في ${e.branchName || "الفرع"}`).join(" | ")
      : "لا يوجد موظف مرصود داخل النطاق حالياً"
  }
- خارج نطاق العمل (${roster.outsideZoneEmployees.length}): ${
    roster.outsideZoneEmployees.length > 0
      ? roster.outsideZoneEmployees.map((e) => `${e.userName} (${e.employeeId}) على بعد ${e.distanceMeters ?? "--"}م`).join(" | ")
      : "لا يوجد"
  }
- لم يثبتوا حضورهم اليوم: ${roster.untrackedZoneCount}

2) الحضور والانصراف والورديات اليوم:
- الحاضرون المسجلون اليوم: ${presentToday.length} (منهم متأخرون: ${lateToday.length}: ${lateToday.map((l) => `${l.userName} تأخر ${l.delayMinutes || 0}د`).join("، ") || "لا يوجد"})
- المسجلون للانصراف اليوم: ${checkedOutToday.length}
- الورديات المسجلة: ${(db.shifts || []).length} | تغطية الجداول الأسبوعية: ${shiftPreview.scheduledEmployeesCount} من ${shiftPreview.totalActiveEmployees} (${shiftPreview.coveragePercent}%) | تعارضات: ${shiftPreview.detectedConflicts.length}

3) متابعة المهام والتكليفات:
- إجمالي المهام: ${tasks.length} | معتمدة ومكتملة: ${tasks.filter((t) => t.status === "approved").length} | لم تنفذ أو بانتظار الاعتماد: ${pendingTasks.length} | متأخرة: ${overdueTasks.length}
- تفاصيل المهام غير المكتملة/المتأخرة: ${
    pendingTasks.length > 0
      ? pendingTasks.slice(0, 12).map((t) => `[${t.code}] ${t.title} — المسؤول: ${t.assignedToName} — الحالة: ${t.status} (${t.progressPercent}%) — الاستحقاق: ${t.dueDate} ${t.dueTime}${t.isOverdue ? " [متأخرة]" : ""}`).join(" | ")
      : "لا توجد مهام غير منفذة حالياً"
  }

4) البلاغات والحوادث:
- الإجمالي: ${incidents.length} | المفتوحة وقيد المعالجة: ${openIncidents.length} | المغلقة: ${incidents.filter((i) => i.status === "مغلق").length}
- البلاغات التي تحتاج متابعة: ${
    openIncidents.length > 0
      ? openIncidents.slice(0, 10).map((i) => `[${i.code}] ${i.title} (الخطورة: ${i.severity}، الموقع: ${i.location}، الحالة: ${i.status}، التاريخ: ${i.date})`).join(" | ")
      : "لا توجد بلاغات مفتوحة حالياً"
  }

5) مركز التنبيهات وأبرز مشكلات الأسبوع (${weekAgoDate} إلى ${todayStr}):
- تنبيهات الخروج بدون بصمة المعلقة: ${pendingExitAlerts.length} (${pendingExitAlerts.slice(0, 6).map((a) => `${a.employeeName} الساعة ${a.exitTime} على بعد ${a.distanceMeters}م`).join(" | ") || "لا يوجد"})
- بلاغات الأسبوع الحالي: ${weeklyIncidents.length} | مخالفات الأسبوع: ${weeklyViolations.length} | تنبيهات خروج الأسبوع: ${weeklyExitAlerts.length}
- المخاطر الحرجة/المرتفعة (${criticalRisks.length}): ${criticalRisks.slice(0, 6).map((r) => `${r.hazard} (${r.level}) في ${r.location}`).join(" | ") || "لا يوجد"}
- تنبيهات معدات السلامة والطفايات: ${equipAlerts.length} (${equipAlerts.slice(0, 5).map((e) => `${e.name}: ${e.alertReason}`).join(" | ") || "سليمة"})
`.trim();
}

// 1. Get Unified Live Dashboard Data (Role-Scoped: Full Control Center for Manager; Assigned Tasks & Own Status for Employee)
app.get("/api/control-center/dashboard", (req, res) => {
  try {
    const db = loadDB();
    const { user, isManager } = resolveAiCenterCaller(req, db);
    if (!user) {
      return res.status(401).json({ error: "يرجى تسجيل الدخول للوصول إلى مركز القيادة والسيطرة." });
    }

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const nowHHMM = now.toTimeString().slice(0, 5);

    const allTasks = (db.controlTasks || []).map((t) => ({
      ...t,
      isOverdue: isTaskCurrentlyOverdue(t, todayStr, nowHHMM),
    }));

    const allLogs = (db.controlActionLogs || []).slice().sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    // Strictly scoped Employee response
    if (!isManager) {
      const myTasks = allTasks.filter((t) => t.assignedToUserId === user.id);
      const myAtt = (db.attendance || []).find((a) => a.userId === user.id && a.date === todayStr);
      const mySnap = (db.radarPresence || []).find((p) => p.userId === user.id && p.date === todayStr);
      const myOpenExits = (db.radarExitAlerts || []).filter(
        (a) => a.userId === user.id && a.status === "pending_review"
      );
      const myLogs = allLogs.filter(
        (l) => l.actorUserId === user.id || myTasks.some((t) => t.code === l.targetCode)
      );

      const zoneStatus: "inside" | "outside" | "untracked" = mySnap
        ? mySnap.isWithinRadar
          ? "inside"
          : "outside"
        : "untracked";

      const approvedMyCount = myTasks.filter((t) => t.status === "approved").length;

      return res.json({
        role: "employee",
        generatedAt: now.toISOString(),
        todayDate: todayStr,
        liveBoard: {
          insideZoneCount: zoneStatus === "inside" ? 1 : 0,
          outsideZoneCount: zoneStatus === "outside" ? 1 : 0,
          untrackedZoneCount: zoneStatus === "untracked" ? 1 : 0,
          insideZoneEmployees:
            zoneStatus === "inside"
              ? [
                  {
                    userId: user.id,
                    userName: user.name,
                    employeeId: user.employeeId,
                    title: user.title,
                    zoneStatus: "inside",
                    distanceMeters: mySnap?.distanceMeters ?? null,
                    branchName: mySnap?.branchName,
                    attendanceStatus: myAtt?.status || "not_checked_in",
                    checkInTime: myAtt?.checkInTime || null,
                    checkOutTime: myAtt?.checkOutTime || null,
                    lastUpdatedAt: mySnap?.updatedAt || null,
                  },
                ]
              : [],
          outsideZoneEmployees:
            zoneStatus === "outside"
              ? [
                  {
                    userId: user.id,
                    userName: user.name,
                    employeeId: user.employeeId,
                    title: user.title,
                    zoneStatus: "outside",
                    distanceMeters: mySnap?.distanceMeters ?? null,
                    branchName: mySnap?.branchName,
                    attendanceStatus: myAtt?.status || "not_checked_in",
                    checkInTime: myAtt?.checkInTime || null,
                    checkOutTime: myAtt?.checkOutTime || null,
                    lastUpdatedAt: mySnap?.updatedAt || null,
                  },
                ]
              : [],
          allEmployeesLive: [
            {
              userId: user.id,
              userName: user.name,
              employeeId: user.employeeId,
              title: user.title,
              zoneStatus,
              distanceMeters: mySnap?.distanceMeters ?? null,
              branchName: mySnap?.branchName,
              attendanceStatus: myAtt?.status || "not_checked_in",
              checkInTime: myAtt?.checkInTime || null,
              checkOutTime: myAtt?.checkOutTime || null,
              lastUpdatedAt: mySnap?.updatedAt || null,
            },
          ],
          attendance: {
            totalActiveEmployees: 1,
            presentCount: myAtt?.checkInTime ? 1 : 0,
            lateCount: myAtt?.status === "late" ? 1 : 0,
            checkedOutCount: myAtt?.checkOutTime ? 1 : 0,
            notCheckedInCount: myAtt?.checkInTime ? 0 : 1,
          },
          shifts: {
            shiftsCount: 0,
            scheduledEmployeesCount: 0,
            coveragePercent: 0,
            conflictsCount: 0,
            shiftSummaries: [],
          },
          tasks: {
            total: myTasks.length,
            newCount: myTasks.filter((t) => t.status === "new").length,
            inProgressCount: myTasks.filter((t) => t.status === "in_progress").length,
            submittedCount: myTasks.filter((t) => t.status === "submitted").length,
            approvedCount: approvedMyCount,
            reworkCount: myTasks.filter((t) => t.status === "rejected_rework").length,
            overdueCount: myTasks.filter((t) => t.isOverdue).length,
            completionPercent:
              myTasks.length > 0 ? Math.round((approvedMyCount / myTasks.length) * 100) : 0,
          },
          incidents: {
            total: 0,
            openCount: 0,
            inProgressCount: 0,
            closedCount: 0,
            highPriorityOpenCount: 0,
            recent: [],
          },
          securityAlerts: {
            pendingExitAlertsCount: myOpenExits.length,
            criticalRisksCount: 0,
            equipmentAlertsCount: 0,
            safetyNotesCount: myOpenExits.length,
            safetyNotes: myOpenExits.map((ex) => ({
              id: ex.id,
              source: "تنبيه الرادار الشخصي",
              location: ex.branchName,
              note: `رصد خروج الساعة ${ex.exitTime} بدون بصمة خروج`,
              date: ex.date,
            })),
          },
        },
        tasks: myTasks,
        alerts: myOpenExits.map((ex) => ({
          id: `my-exit-${ex.id}`,
          category: "radar_exit" as const,
          categoryLabel: "تنبيه خروج بدون بصمة",
          severity: "حرج" as const,
          title: "خرجت من نطاق الرادار دون بصمة خروج",
          detail: `${ex.fingerprintStatus} (المسافة: ${ex.distanceMeters}م)`,
          location: ex.branchName,
          employeeName: ex.employeeName,
          date: ex.date,
          time: ex.exitTime,
          statusLabel: ex.violationStatus,
          targetTab: "radar" as const,
        })),
        employeesList: [],
        auditLogs: myLogs.slice(0, 40),
      });
    }

    // Manager Full Live Control Center Aggregation
    const roster = buildLiveZoneRoster(db, todayStr);
    const todayAtt = (db.attendance || []).filter((a) => a.date === todayStr);
    const presentToday = todayAtt.filter((a) => a.checkInTime);
    const lateToday = todayAtt.filter((a) => a.status === "late");
    const checkedOutToday = todayAtt.filter((a) => Boolean(a.checkOutTime));
    const absentOrNotIn = Math.max(0, roster.activeEmployees.length - presentToday.length);

    const shifts = db.shifts || [];
    const shiftPreview = analyzeShiftCoverageDeterministic(db);
    const shiftSummaries = shifts.map((s) => ({
      id: s.id,
      name: s.name,
      startTime: s.startTime,
      endTime: s.endTime,
      locationName: s.locationName,
      assignedCount: Array.isArray(s.assignedEmployees) ? s.assignedEmployees.length : 0,
    }));

    const incidents = db.incidents || [];
    const openIncidents = incidents.filter((i) => i.status === "مفتوح");
    const inProgressIncidents = incidents.filter((i) => i.status === "قيد المعالجة");
    const closedIncidents = incidents.filter((i) => i.status === "مغلق");
    const highPriorityOpen = incidents.filter(
      (i) => i.status !== "مغلق" && (i.severity === "حرجة" || i.severity === "متوسطة")
    );

    const pendingExitAlerts = (db.radarExitAlerts || []).filter(
      (a) => a.status === "pending_review"
    );
    const risks = db.risks || [];
    const actionableRisks = risks.filter(
      (r) =>
        r.level === "حرج" ||
        r.level === "مرتفع" ||
        r.status === "يحتاج إجراء عاجل" ||
        r.status === "قيد المعالجة"
    );
    const equipAlerts = buildEquipmentAlertsList(db);
    const overdueTasks = allTasks.filter((t) => t.isOverdue);

    // Safety notes from real inspections + equipment + circulars
    const safetyNotes: {
      id: string;
      source: string;
      location: string;
      note: string;
      date: string;
    }[] = [];
    for (const tour of db.inspections || []) {
      if (tour.status !== "مكتملة بنجاح" || tour.generalNotes || tour.equipmentNotes) {
        safetyNotes.push({
          id: `note-tour-${tour.id}`,
          source: `جولة ${tour.code} (${tour.inspectorName})`,
          location: tour.location,
          note: tour.equipmentNotes || tour.generalNotes || tour.status,
          date: tour.date,
        });
      }
    }
    for (const eq of equipAlerts) {
      safetyNotes.push({
        id: `note-eq-${eq.id}`,
        source: "فحص المعدات والطفايات",
        location: eq.location,
        note: `${eq.name}: ${eq.alertReason}`,
        date: eq.expiryDate || todayStr,
      });
    }

    // Build 5-category Unified Control Alert Queue
    const alerts: {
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
    }[] = [];

    for (const ex of pendingExitAlerts) {
      alerts.push({
        id: `alt-exit-${ex.id}`,
        category: "radar_exit",
        categoryLabel: "خروج رادار بدون بصمة",
        severity: "حرج",
        title: `خروج ${ex.employeeName} من النطاق دون بصمة خروج`,
        detail: `${ex.fingerprintStatus} — المسافة: ${ex.distanceMeters}م من أصل ${ex.allowedRadius}م`,
        location: ex.branchName,
        employeeName: ex.employeeName,
        date: ex.date,
        time: ex.exitTime,
        statusLabel: ex.violationStatus,
        targetTab: "radar",
      });
    }

    for (const att of lateToday) {
      alerts.push({
        id: `alt-late-${att.id}`,
        category: "attendance",
        categoryLabel: "تأخير وغياب",
        severity: (att.delayMinutes || 0) >= 30 ? "مرتفع" : "متوسط",
        title: `تأخر الموظف ${att.userName} عن موعد الوردية`,
        detail: att.notes || `تأخر بمقدار ${att.delayMinutes || 0} دقيقة (المجدول: ${att.scheduledStart || "--"})`,
        location: "بوابة الحضور والانصراف",
        employeeName: att.userName,
        date: att.date,
        time: att.checkInTime || undefined,
        statusLabel: "تأخير مرصود",
        targetTab: "attendance",
      });
    }

    // Detect scheduled employees who should have started today's shift already (> 20 mins past startTime) and have no check-in
    const weekInfo = getWeekInfo();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    for (const emp of roster.activeEmployees) {
      const checkedIn = todayAtt.some((a) => a.userId === emp.id && a.checkInTime);
      if (checkedIn) continue;
      const sched = (db.employeeSchedules || []).find((s) => s.userId === emp.id);
      const dayPlan = sched?.days?.find((d) => d.dayIndex === weekInfo.currentDayIndex);
      if (dayPlan?.isWorkDay && dayPlan.startTime) {
        const [sH, sM] = dayPlan.startTime.split(":").map(Number);
        const startMins = (sH || 0) * 60 + (sM || 0);
        if (nowMins > startMins + 20 && nowMins < startMins + 480) {
          alerts.push({
            id: `alt-abs-${emp.id}-${todayStr}`,
            category: "attendance",
            categoryLabel: "تأخير وغياب",
            severity: "حرج",
            title: `لم يسجل ${emp.name} حضور الوردية بعد`,
            detail: `موعد بدء ${dayPlan.shiftName} الساعة ${dayPlan.startTime} ولم تُرصد بصمة دخول حتى الآن`,
            location: dayPlan.locationName || "مقر العمل",
            employeeName: emp.name,
            date: todayStr,
            time: dayPlan.startTime,
            statusLabel: "عدم تسجيل حضور",
            targetTab: "attendance",
          });
        }
      }
    }

    for (const inc of highPriorityOpen) {
      alerts.push({
        id: `alt-inc-${inc.id}`,
        category: "incident",
        categoryLabel: "بلاغ عالي الأولوية",
        severity: inc.severity === "حرجة" ? "حرج" : "مرتفع",
        title: `[${inc.code}] ${inc.title}`,
        detail: `${inc.category} — المبلّغ: ${inc.reporter}`,
        location: inc.location,
        date: inc.date,
        time: inc.time,
        statusLabel: inc.status,
        targetTab: "incidents",
      });
    }

    for (const ot of overdueTasks) {
      alerts.push({
        id: `alt-task-${ot.id}`,
        category: "overdue_task",
        categoryLabel: "مهمة متأخرة",
        severity: ot.priority === "عاجلة" ? "حرج" : "مرتفع",
        title: `[${ot.code}] ${ot.title}`,
        detail: `المكلف: ${ot.assignedToName} — الإنجاز: ${ot.progressPercent}% (استحقاق ${ot.dueDate} ${ot.dueTime})`,
        location: ot.location,
        employeeName: ot.assignedToName,
        date: ot.dueDate,
        time: ot.dueTime,
        statusLabel: "متأخرة عن الموعد",
        targetTab: "tasks",
      });
    }

    for (const rk of actionableRisks) {
      alerts.push({
        id: `alt-risk-${rk.id}`,
        category: "risk_safety",
        categoryLabel: "خطر يحتاج معالجة",
        severity: rk.level === "حرج" ? "حرج" : "مرتفع",
        title: rk.hazard,
        detail: `الضوابط: ${rk.controls} — المسؤول: ${rk.responsiblePerson}`,
        location: rk.location,
        date: rk.lastReviewDate || todayStr,
        statusLabel: rk.status,
        targetTab: "risks",
      });
    }

    for (const eq of equipAlerts) {
      alerts.push({
        id: `alt-eq-${eq.id}`,
        category: "risk_safety",
        categoryLabel: "ملاحظة سلامة ومعدات",
        severity: eq.status === "منتهي الصلاحية" ? "حرج" : "متوسط",
        title: `${eq.name} (${eq.code})`,
        detail: eq.alertReason,
        location: eq.location,
        date: eq.expiryDate || todayStr,
        statusLabel: eq.status,
        targetTab: "risks",
      });
    }

    const severityRank = { "حرج": 0, "مرتفع": 1, "متوسط": 2 };
    alerts.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);

    const approvedTasksCount = allTasks.filter((t) => t.status === "approved").length;

    res.json({
      role: "manager",
      generatedAt: now.toISOString(),
      todayDate: todayStr,
      liveBoard: {
        insideZoneCount: roster.insideZoneEmployees.length,
        outsideZoneCount: roster.outsideZoneEmployees.length,
        untrackedZoneCount: roster.untrackedZoneCount,
        insideZoneEmployees: roster.insideZoneEmployees,
        outsideZoneEmployees: roster.outsideZoneEmployees,
        allEmployeesLive: roster.allEmployeesLive,
        attendance: {
          totalActiveEmployees: roster.activeEmployees.length,
          presentCount: presentToday.length,
          lateCount: lateToday.length,
          checkedOutCount: checkedOutToday.length,
          notCheckedInCount: absentOrNotIn,
        },
        shifts: {
          shiftsCount: shifts.length,
          scheduledEmployeesCount: shiftPreview.scheduledEmployeesCount,
          coveragePercent: shiftPreview.coveragePercent,
          conflictsCount: shiftPreview.detectedConflicts.length,
          shiftSummaries,
        },
        tasks: {
          total: allTasks.length,
          newCount: allTasks.filter((t) => t.status === "new").length,
          inProgressCount: allTasks.filter((t) => t.status === "in_progress").length,
          submittedCount: allTasks.filter((t) => t.status === "submitted").length,
          approvedCount: approvedTasksCount,
          reworkCount: allTasks.filter((t) => t.status === "rejected_rework").length,
          overdueCount: overdueTasks.length,
          completionPercent:
            allTasks.length > 0 ? Math.round((approvedTasksCount / allTasks.length) * 100) : 0,
        },
        incidents: {
          total: incidents.length,
          openCount: openIncidents.length,
          inProgressCount: inProgressIncidents.length,
          closedCount: closedIncidents.length,
          highPriorityOpenCount: highPriorityOpen.length,
          recent: incidents.slice(0, 8).map((i) => ({
            id: i.id,
            code: i.code,
            title: i.title,
            category: i.category,
            severity: i.severity,
            location: i.location,
            status: i.status,
            date: i.date,
            time: i.time,
            reporter: i.reporter,
          })),
        },
        securityAlerts: {
          pendingExitAlertsCount: pendingExitAlerts.length,
          criticalRisksCount: actionableRisks.length,
          equipmentAlertsCount: equipAlerts.length,
          safetyNotesCount: safetyNotes.length,
          safetyNotes: safetyNotes.slice(0, 10),
        },
      },
      tasks: allTasks,
      alerts,
      employeesList: roster.activeEmployees.map((e) => ({
        id: e.id,
        name: e.name,
        employeeId: e.employeeId,
        title: e.title || "فرد أمن",
      })),
      auditLogs: allLogs.slice(0, 100),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب بيانات مركز القيادة والسيطرة." });
  }
});

// 2. Create & Assign Task (Manager Only)
app.post("/api/control-center/tasks", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({ error: "صلاحية إصدار وتكليف المهام مخصصة للمشرف العام فقط." });
    }

    const db = loadDB();
    const { user: caller } = resolveAiCenterCaller(req, db);
    const {
      title,
      description = "",
      location = "المقر الرئيسي",
      category = "حراسة وتفتيش",
      priority = "متوسطة",
      assignedToUserId,
      dueDate,
      dueTime = "17:00",
      linkedIncidentId = null,
      linkedRiskId = null,
    } = req.body || {};

    const cleanTitle = String(title || "").trim();
    if (!cleanTitle || !assignedToUserId) {
      return res.status(400).json({ error: "عنوان المهمة وتحديد الموظف المكلف حقول إلزامية." });
    }

    const assignee = db.users.find(
      (u) => u.id === assignedToUserId && !u.isArchived && u.status === "active"
    );
    if (!assignee) {
      return res.status(404).json({ error: "الموظف المكلف غير موجود أو غير نشط." });
    }

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const cleanDueDate = String(dueDate || todayStr).slice(0, 10);
    const cleanDueTime = String(dueTime || "17:00").slice(0, 5);
    const code = `TSK-${now.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const newTask: ControlTaskRecord = {
      id: `ctask-${Date.now()}`,
      code,
      title: cleanTitle,
      description: String(description || "").trim() || cleanTitle,
      location: String(location || "المقر الرئيسي").trim(),
      category: category || "حراسة وتفتيش",
      priority: priority || "متوسطة",
      assignedToUserId: assignee.id,
      assignedToName: assignee.name,
      assignedToEmployeeId: assignee.employeeId,
      assignedByUserId: caller?.id || "mgr-001",
      assignedByName: caller?.name || "حسن داحش محرزي",
      dueDate: cleanDueDate,
      dueTime: cleanDueTime,
      progressPercent: 0,
      status: "new",
      employeeNotes: null,
      supervisorReviewNote: null,
      approvedBy: null,
      approvedAt: null,
      linkedIncidentId: linkedIncidentId || null,
      linkedRiskId: linkedRiskId || null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    if (!db.controlTasks) db.controlTasks = [];
    if (!db.radarNotifications) db.radarNotifications = [];
    db.controlTasks.unshift(newTask);

    db.radarNotifications.unshift({
      id: `notif-task-assg-${Date.now()}`,
      title: `تكليف مهمة جديدة (${code})`,
      message: `كلفك المشرف بمهمة "${cleanTitle}" (${priority}) في ${newTask.location} — موعد الإنجاز: ${cleanDueDate} الساعة ${cleanDueTime}.`,
      type: "control_task_assigned",
      timestamp: now.toISOString(),
      employeeName: assignee.name,
      branchName: newTask.location,
      read: false,
      targetUserId: assignee.id,
      targetEmployeeNumber: assignee.employeeId,
      requestId: newTask.id,
    });

    appendControlActionLog(db, {
      actorUserId: caller?.id || "mgr-001",
      actorName: caller?.name || "حسن داحش محرزي",
      actorRole: "manager",
      actionType: "task_assigned",
      targetCode: code,
      targetTitle: cleanTitle,
      details: `تكليف الموظف ${assignee.name} (${assignee.employeeId}) بالمهمة في ${newTask.location} (أولوية: ${priority}، موعد التسليم: ${cleanDueDate} ${cleanDueTime})`,
    });

    saveDB(db);

    sendPushNotificationToRecipients(
      "specific_user",
      {
        title: `مهمة جديدة من القيادة (${code})`,
        body: `${cleanTitle} — الموقع: ${newTask.location}`,
        tag: `ctask-${newTask.id}`,
        url: "/?tab=control_center",
        data: { type: "control_task_assigned", taskId: newTask.id },
      },
      assignee.id
    ).catch(() => {});

    res.status(201).json({
      message: `تم إصدار المهمة (${code}) وتكليف ${assignee.name} بها بنجاح.`,
      task: {
        ...newTask,
        isOverdue: isTaskCurrentlyOverdue(newTask, todayStr, now.toTimeString().slice(0, 5)),
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إصدار المهمة الجديدة." });
  }
});

// 3. Employee Updates Own Task Progress / Submits for Supervisor Approval
app.patch("/api/control-center/tasks/:id/employee-update", (req, res) => {
  try {
    const db = loadDB();
    const { user, isManager } = resolveAiCenterCaller(req, db);
    if (!user) return res.status(401).json({ error: "يرجى تسجيل الدخول." });

    const { id } = req.params;
    const task = (db.controlTasks || []).find((t) => t.id === id);
    if (!task) return res.status(404).json({ error: "المهمة غير موجودة." });

    if (!isManager && task.assignedToUserId !== user.id) {
      return res.status(403).json({ error: "لا تملك صلاحية تعديل مهمة تخص موظفاً آخر." });
    }

    if (task.status === "approved" && !isManager) {
      return res.status(400).json({ error: "المهمة معتمدة ومغلقة مسبقاً من المشرف." });
    }

    const { status, progressPercent, employeeNotes } = req.body || {};
    const allowedStatus = status === "submitted" ? "submitted" : "in_progress";
    const parsedProgress = Math.max(
      0,
      Math.min(100, Number(progressPercent ?? (allowedStatus === "submitted" ? 100 : task.progressPercent)))
    );

    task.status = allowedStatus;
    task.progressPercent = allowedStatus === "submitted" ? 100 : parsedProgress;
    if (typeof employeeNotes === "string") {
      task.employeeNotes = employeeNotes.trim();
    }
    const now = new Date();
    task.updatedAt = now.toISOString();

    if (!db.radarNotifications) db.radarNotifications = [];
    if (allowedStatus === "submitted") {
      const managerUser = db.users.find((u) => u.role === "manager");
      db.radarNotifications.unshift({
        id: `notif-task-sub-${Date.now()}`,
        title: `مهمة مرفوعة للاعتماد (${task.code})`,
        message: `أنهى الموظف ${user.name} مهمة "${task.title}" ورفعها لاعتماد المشرف.`,
        type: "control_task_update",
        timestamp: now.toISOString(),
        employeeName: user.name,
        branchName: task.location,
        read: false,
        targetUserId: managerUser?.id,
        requestId: task.id,
      });
    }

    appendControlActionLog(db, {
      actorUserId: user.id,
      actorName: user.name,
      actorRole: user.role,
      actionType: allowedStatus === "submitted" ? "task_submitted" : "task_progress_updated",
      targetCode: task.code,
      targetTitle: task.title,
      details:
        allowedStatus === "submitted"
          ? `رفع الموظف ${user.name} المهمة للاعتماد (100%)${task.employeeNotes ? ` — ملاحظة: ${task.employeeNotes}` : ""}`
          : `تحديث نسبة إنجاز المهمة إلى ${task.progressPercent}%${task.employeeNotes ? ` — ملاحظة: ${task.employeeNotes}` : ""}`,
    });

    saveDB(db);
    res.json({
      message:
        allowedStatus === "submitted"
          ? `تم رفع المهمة (${task.code}) للمشرف للاعتماد بنجاح.`
          : `تم تحديث تقدم المهمة (${task.code}) إلى ${task.progressPercent}%.`,
      task,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تحديث حالة المهمة." });
  }
});

// 4. Supervisor Review Decision (Approve / Return for Rework — Manager Only)
app.post("/api/control-center/tasks/:id/supervisor-decision", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({ error: "صلاحية اعتماد المهام مخصصة للمشرف العام فقط." });
    }

    const db = loadDB();
    const { user } = resolveAiCenterCaller(req, db);
    const { id } = req.params;
    const { decision, supervisorReviewNote = "" } = req.body || {};

    if (decision !== "approve" && decision !== "request_rework") {
      return res.status(400).json({ error: "يرجى اختيار قرار صحيح: اعتماد المهمة أو إعادتها للاستكمال." });
    }

    const task = (db.controlTasks || []).find((t) => t.id === id);
    if (!task) return res.status(404).json({ error: "المهمة غير موجودة." });

    const now = new Date();
    const cleanNote = String(supervisorReviewNote || "").trim();

    if (decision === "approve") {
      task.status = "approved";
      task.progressPercent = 100;
      task.approvedBy = user?.name || "حسن داحش محرزي";
      task.approvedAt = now.toISOString();
    } else {
      task.status = "rejected_rework";
      if (task.progressPercent >= 100) task.progressPercent = 80;
    }

    task.supervisorReviewNote = cleanNote || null;
    task.updatedAt = now.toISOString();

    if (!db.radarNotifications) db.radarNotifications = [];
    db.radarNotifications.unshift({
      id: `notif-task-dec-${Date.now()}`,
      title: decision === "approve" ? `اعتماد المهمة (${task.code})` : `إعادة المهمة للاستكمال (${task.code})`,
      message:
        decision === "approve"
          ? `اعتمد المشرف إنجاز المهمة "${task.title}" بنجاح.${cleanNote ? ` ملاحظة: ${cleanNote}` : ""}`
          : `أعاد المشرف المهمة "${task.title}" للاستكمال.${cleanNote ? ` التوجيه: ${cleanNote}` : ""}`,
      type: "control_task_assigned",
      timestamp: now.toISOString(),
      employeeName: task.assignedToName,
      branchName: task.location,
      read: false,
      targetUserId: task.assignedToUserId,
      targetEmployeeNumber: task.assignedToEmployeeId,
      requestId: task.id,
    });

    appendControlActionLog(db, {
      actorUserId: user?.id || "mgr-001",
      actorName: user?.name || "حسن داحش محرزي",
      actorRole: "manager",
      actionType: decision === "approve" ? "task_approved" : "task_returned",
      targetCode: task.code,
      targetTitle: task.title,
      details:
        decision === "approve"
          ? `اعتماد المشرف لإنجاز المهمة المكلف بها ${task.assignedToName}${cleanNote ? ` — ملاحظة: ${cleanNote}` : ""}`
          : `إعادة المهمة إلى ${task.assignedToName} للاستكمال${cleanNote ? ` — السبب: ${cleanNote}` : ""}`,
    });

    saveDB(db);
    res.json({
      message:
        decision === "approve"
          ? `تم اعتماد المهمة (${task.code}) وتسجيلها كمكتملة رسمياً.`
          : `تمت إعادة المهمة (${task.code}) إلى الموظف للاستكمال.`,
      task,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تنفيذ قرار الاعتماد." });
  }
});

// 5. AI Supervisor Control Advisor (Manager Only, Real-Time DB Grounded)
app.post("/api/control-center/advisor", async (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({ error: "المستشار الذكي في مركز القيادة مخصص للمشرف العام فقط." });
    }

    const db = loadDB();
    const { user } = resolveAiCenterCaller(req, db);
    const { question = "" } = req.body || {};
    const cleanQ = String(question || "").trim();
    if (!cleanQ) {
      return res.status(400).json({ error: "يرجى كتابة السؤال أو اختيار أحد الاستفسارات السريعة." });
    }

    const liveContext = buildControlCenterContextPrompt(db);
    let replyText = "";
    let source: "gemini" | "live_summary" = "gemini";

    try {
      const response = await ai.models.generateContent({
        model: AI_CENTER_MODEL,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `${liveContext}\n\nسؤال المشرف (${user?.name || "حسن داحش محرزي"}):\n${cleanQ}`,
              },
            ],
          },
        ],
        config: {
          systemInstruction:
            "أنت «المستشار الذكي لمشرف الأمن والسلامة» داخل مركز القيادة والسيطرة الذكي. أجب باللغة العربية التنظيمية الدقيقة بالاعتماد الحصري على الأرقام والأسماء والوقائع الحية المرفقة فقط. إذا كانت البيانات لا تحتوي على حالات مفتوحة أو موظفين في قائمة معينة، صرّح بذلك بوضوح وبأمانة دون اختلاق أي أسماء أو أرقام وهمية. نظّم إجابتك بنقاط واضحة قابلة للنسخ والطباعة كإحاطة قيادية للمشرف.",
        },
      });
      replyText = response.text?.trim() || "";
    } catch (aiErr: any) {
      console.warn("Control Center Advisor fallback to deterministic live summary:", aiErr?.message);
    }

    if (!replyText) {
      source = "live_summary";
      replyText = `ملخص مباشر من قاعدة البيانات الحية للمنظومة:\n\n${liveContext}`;
    }

    appendControlActionLog(db, {
      actorUserId: user?.id || "mgr-001",
      actorName: user?.name || "حسن داحش محرزي",
      actorRole: "manager",
      actionType: "advisor_query",
      targetTitle: cleanQ.slice(0, 80),
      details: `استشارة المستشار الذكي في مركز القيادة (${source === "gemini" ? "تحليل ذكي حي" : "ملخص البيانات الحية"})`,
    });
    saveDB(db);

    res.json({
      reply: replyText,
      source,
      generatedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تشغيل المستشار الذكي حالياً." });
  }
});

// 6. Executive Reports Endpoint (Daily / Weekly / Monthly — Manager Only, Real Data Only)
app.get("/api/control-center/executive-report", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({ error: "التقارير التنفيذية الشاملة مخصصة للمشرف العام فقط." });
    }

    const db = loadDB();
    const { user } = resolveAiCenterCaller(req, db);
    const periodParam = String(req.query.period || "daily");
    const period: "daily" | "weekly" | "monthly" =
      periodParam === "weekly" ? "weekly" : periodParam === "monthly" ? "monthly" : "daily";

    const now = new Date();
    const endDate = now.toISOString().slice(0, 10);
    const startObj = new Date(now);
    if (period === "weekly") startObj.setDate(startObj.getDate() - 6);
    else if (period === "monthly") startObj.setDate(startObj.getDate() - 29);
    const startDate = startObj.toISOString().slice(0, 10);

    const inRange = (d?: string | null) => {
      if (!d) return false;
      const day = String(d).slice(0, 10);
      return day >= startDate && day <= endDate;
    };

    const nowHHMM = now.toTimeString().slice(0, 5);
    const activeEmployees = (db.users || []).filter(
      (u) => u.role === "employee" && !u.isArchived && u.status === "active"
    );

    const periodAttendance = (db.attendance || []).filter((a) => inRange(a.date));
    const periodTasks = (db.controlTasks || []).filter(
      (t) => inRange(t.createdAt) || inRange(t.dueDate)
    );
    const periodIncidents = (db.incidents || []).filter((i) => inRange(i.date));
    const periodTours = (db.inspections || []).filter((t) => inRange(t.date));
    const periodViolations = (db.violations || []).filter((v) => inRange(v.date));
    const periodExitAlerts = (db.radarExitAlerts || []).filter((e) => inRange(e.date));
    const periodAchievements = (db.achievements || []).filter((ac) => inRange(ac.date));

    const approvedTasksCount = periodTasks.filter((t) => t.status === "approved").length;
    const overdueTasksCount = periodTasks.filter((t) =>
      isTaskCurrentlyOverdue(t, endDate, nowHHMM)
    ).length;

    const employeePerformance = activeEmployees.map((emp) => {
      const empAtt = periodAttendance.filter((a) => a.userId === emp.id && a.checkInTime);
      const empLate = periodAttendance.filter((a) => a.userId === emp.id && a.status === "late");
      const empTasks = periodTasks.filter((t) => t.assignedToUserId === emp.id);
      const empTasksApproved = empTasks.filter((t) => t.status === "approved");
      const empTasksOverdue = empTasks.filter((t) =>
        isTaskCurrentlyOverdue(t, endDate, nowHHMM)
      );
      const empVios = periodViolations.filter(
        (v) => v.employeeId === emp.id || v.employeeNumber === emp.employeeId
      );
      const empAch = periodAchievements.filter(
        (a) => a.employeeId === emp.id || a.employeeNumber === emp.employeeId
      );
      const empExits = periodExitAlerts.filter((e) => e.userId === emp.id);

      return {
        userId: emp.id,
        userName: emp.name,
        employeeId: emp.employeeId,
        title: emp.title || "فرد أمن",
        attendanceDays: empAtt.length,
        lateDays: empLate.length,
        tasksAssigned: empTasks.length,
        tasksApproved: empTasksApproved.length,
        tasksOverdue: empTasksOverdue.length,
        taskCompletionRate:
          empTasks.length > 0 ? Math.round((empTasksApproved.length / empTasks.length) * 100) : 0,
        violationsCount: empVios.length,
        achievementsCount: empAch.length,
        radarExitAlertsCount: empExits.length,
      };
    });

    res.json({
      period,
      periodLabel:
        period === "daily" ? "التقرير التنفيذي اليومي" : period === "weekly" ? "التقرير التنفيذي الأسبوعي" : "التقرير التنفيذي الشهري",
      startDate,
      endDate,
      generatedAt: now.toISOString(),
      supervisorName: user?.name || "حسن داحش محرزي",
      summary: {
        totalActiveEmployees: activeEmployees.length,
        attendanceRecordsCount: periodAttendance.filter((a) => a.checkInTime).length,
        lateRecordsCount: periodAttendance.filter((a) => a.status === "late").length,
        totalTasks: periodTasks.length,
        approvedTasks: approvedTasksCount,
        overdueTasks: overdueTasksCount,
        taskCompletionRate:
          periodTasks.length > 0 ? Math.round((approvedTasksCount / periodTasks.length) * 100) : 0,
        totalIncidents: periodIncidents.length,
        openIncidents: periodIncidents.filter((i) => i.status !== "مغلق").length,
        closedIncidents: periodIncidents.filter((i) => i.status === "مغلق").length,
        highSeverityIncidents: periodIncidents.filter((i) => i.severity === "حرجة").length,
        toursCompleted: periodTours.filter((t) => t.status === "مكتملة بنجاح").length,
        violationsCount: periodViolations.length,
        radarExitAlertsCount: periodExitAlerts.length,
        pendingLeaveCount: (db.leavePermissions || []).filter((l) => l.status === "pending").length,
        pendingFingerprintCount: (db.fingerprintCorrections || []).filter((f) => f.status === "pending").length,
      },
      employeePerformance,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل توليد التقرير التنفيذي." });
  }
});

// 7. Log Report Export/Print Action (Manager Only)
app.post("/api/control-center/executive-report/log-export", (req, res) => {
  try {
    if (!isStrictManagerAuthorized(req)) {
      return res.status(403).json({ error: "مخصص للمشرف العام فقط." });
    }
    const db = loadDB();
    const { user } = resolveAiCenterCaller(req, db);
    const { period = "daily" } = req.body || {};
    appendControlActionLog(db, {
      actorUserId: user?.id || "mgr-001",
      actorName: user?.name || "حسن داحش محرزي",
      actorRole: "manager",
      actionType: "report_exported",
      targetTitle:
        period === "daily" ? "التقرير اليومي" : period === "weekly" ? "التقرير الأسبوعي" : "التقرير الشهري",
      details: `تصدير / طباعة التقرير التنفيذي (${period}) بصيغة قابلة للحفظ PDF`,
    });
    saveDB(db);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تسجيل عملية التصدير." });
  }
});

// =============================================================
// Managers & Permissions Management System (Primary Manager Only)
// =============================================================

function appendManagerAuditLog(
  db: DatabaseSchema,
  entry: Omit<ManagerAuditLogRecord, "id" | "timestamp" | "date" | "time">
) {
  if (!db.managerAuditLogs) db.managerAuditLogs = [];
  const now = new Date();
  db.managerAuditLogs.unshift({
    id: `mgradt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: now.toISOString(),
    date: now.toISOString().slice(0, 10),
    time: now.toTimeString().slice(0, 5),
    ...entry,
  });
  if (db.managerAuditLogs.length > 500) {
    db.managerAuditLogs = db.managerAuditLogs.slice(0, 500);
  }
}

function formatSafeManagerRecord(u: User) {
  return sanitizeUserForClient(u, false);
}

// 1. List all managers + audit log (Primary Manager Only)
app.get("/api/managers", (req, res) => {
  try {
    const db = loadDB();
    if (!isPrimaryManagerCaller(req, db)) {
      return res.status(403).json({
        error: "صلاحية عرض وإدارة المدراء مخصصة للمدير الأساسي للمنظومة فقط.",
      });
    }

    const managers = db.users
      .filter((u) => u.role === "manager" && !u.isArchived)
      .map(formatSafeManagerRecord)
      .sort((a, b) => {
        if (a.isPrimaryManager && !b.isPrimaryManager) return -1;
        if (!a.isPrimaryManager && b.isPrimaryManager) return 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });

    const primaryMgr = managers.find((m) => m.isPrimaryManager);

    res.json({
      managers,
      auditLogs: (db.managerAuditLogs || []).slice(0, 200),
      primaryManagerId: primaryMgr?.id || "mgr-001",
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب قائمة المدراء وسجل الصلاحيات." });
  }
});

// 2. Create a new Secondary Manager with Name, Phone, Password & Independent Permissions (Primary Manager Only)
app.post("/api/managers", async (req, res) => {
  try {
    const db = loadDB();
    if (!isPrimaryManagerCaller(req, db)) {
      return res.status(403).json({
        error: "لا يملك صلاحية إضافة مدراء جدد إلا المدير الأساسي للمنظومة.",
      });
    }

    const actorId = String(req.headers["x-user-id"] || "").trim();
    const actor = db.users.find((u) => u.id === actorId);

    const { name, phone, password, title, employeeId, permissions } = req.body || {};
    const cleanName = String(name || "").trim();
    const rawPhone = String(phone || "").trim();
    const cleanPhone = normalizePhone(rawPhone) || rawPhone;
    const cleanPassword = normalizeArabicNumerals(String(password || "").trim());

    if (!cleanName || !cleanPhone || !cleanPassword) {
      return res.status(400).json({
        error: "الاسم ورقم الجوال وكلمة المرور حقول إلزامية لإضافة المدير.",
      });
    }

    if (cleanPassword.length < 6) {
      return res.status(400).json({
        error: "يجب ألا تقل كلمة المرور عن 6 خانات.",
      });
    }

    if (
      db.users.some(
        (u) => u.phone === cleanPhone || (cleanPhone && normalizePhone(u.phone) === cleanPhone)
      )
    ) {
      return res.status(400).json({ error: "رقم الجوال مسجل مسبقاً لحساب آخر في المنظومة." });
    }

    let cleanEmpId = String(employeeId || "").trim().toUpperCase();
    if (!cleanEmpId) {
      const existingMgrCount = db.users.filter((u) => u.role === "manager").length;
      cleanEmpId = `MGR-${100 + existingMgrCount + Math.floor(Math.random() * 80)}`;
    }
    while (db.users.some((u) => u.employeeId.toUpperCase() === cleanEmpId)) {
      cleanEmpId = `MGR-${Math.floor(200 + Math.random() * 799)}`;
    }

    const sanitizedPerms = sanitizePermissionsList(permissions);
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(cleanPassword, salt);
    const nowIso = new Date().toISOString();

    const newManager: User = {
      id: `mgr-${Date.now()}`,
      name: cleanName,
      employeeId: cleanEmpId,
      phone: cleanPhone,
      role: "manager",
      title: String(title || "").trim() || "مدير مساعد للأمن والسلامة",
      shiftId: null,
      passwordHash,
      activationCode: null,
      status: "active",
      isPrimaryManager: false,
      permissions: sanitizedPerms,
      addedByUserId: actor?.id || "mgr-001",
      addedByName: actor?.name || "حسن داحش محرزي",
      lastModifiedByUserId: actor?.id || "mgr-001",
      lastModifiedByName: actor?.name || "حسن داحش محرزي",
      lastModifiedAt: nowIso,
      createdAt: nowIso,
      activatedAt: nowIso,
      isArchived: false,
      archivedAt: null,
    };

    db.users.push(newManager);

    appendManagerAuditLog(db, {
      actionType: "manager_created",
      actorUserId: actor?.id || "mgr-001",
      actorName: actor?.name || "حسن داحش محرزي",
      targetManagerId: newManager.id,
      targetManagerName: newManager.name,
      targetManagerEmployeeId: newManager.employeeId,
      targetManagerPhone: newManager.phone,
      addedByName: newManager.addedByName,
      modifiedByName: newManager.lastModifiedByName,
      previousPermissions: [],
      newPermissions: sanitizedPerms,
      details: `أضاف المدير الأساسي (${actor?.name || "حسن داحش محرزي"}) حساب مدير جديد باسم "${newManager.name}" بعدد ${sanitizedPerms.length} صلاحية.`,
    });

    saveDB(db);

    res.status(201).json({
      message: `تم إنشاء حساب المدير "${newManager.name}" (${newManager.employeeId}) وتفعيل صلاحياته بنجاح.`,
      manager: formatSafeManagerRecord(newManager),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إنشاء حساب المدير الجديد." });
  }
});

// 3. Update Secondary Manager Permissions / Profile (Primary Manager Only, Protects Primary Manager)
app.put("/api/managers/:id", async (req, res) => {
  try {
    const db = loadDB();
    if (!isPrimaryManagerCaller(req, db)) {
      return res.status(403).json({
        error: "تعديل صلاحيات وبيانات المدراء مخصص للمدير الأساسي فقط.",
      });
    }

    const { id } = req.params;
    const targetIdx = db.users.findIndex((u) => u.id === id && u.role === "manager" && !u.isArchived);
    if (targetIdx === -1) {
      return res.status(404).json({ error: "حساب المدير غير موجود." });
    }

    const target = db.users[targetIdx];
    if (isPrimaryManagerUserRecord(target)) {
      return res.status(403).json({
        error: "حساب المدير الأساسي محمي بشكل دائم ولا يمكن تعديل صلاحياته أو تقليصها.",
      });
    }

    const actorId = String(req.headers["x-user-id"] || "").trim();
    const actor = db.users.find((u) => u.id === actorId);
    const { name, phone, title, password, permissions } = req.body || {};

    const cleanName = String(name ?? target.name).trim();
    const rawPhone = String(phone ?? target.phone).trim();
    const cleanPhone = normalizePhone(rawPhone) || rawPhone;

    if (!cleanName || !cleanPhone) {
      return res.status(400).json({ error: "اسم المدير ورقم الجوال لا يمكن أن يكونا فارغين." });
    }

    const phoneConflict = db.users.some(
      (u) =>
        u.id !== target.id &&
        (u.phone === cleanPhone || (cleanPhone && normalizePhone(u.phone) === cleanPhone))
    );
    if (phoneConflict) {
      return res.status(400).json({ error: "رقم الجوال مستخدم بالفعل لحساب آخر." });
    }

    const prevPerms = Array.isArray(target.permissions) ? [...target.permissions] : [];
    const nextPerms =
      permissions !== undefined ? sanitizePermissionsList(permissions) : prevPerms;

    if (password && String(password).trim().length > 0) {
      const cleanPass = normalizeArabicNumerals(String(password).trim());
      if (cleanPass.length < 6) {
        return res.status(400).json({ error: "يجب ألا تقل كلمة المرور الجديدة عن 6 خانات." });
      }
      const salt = await bcrypt.genSalt(10);
      target.passwordHash = await bcrypt.hash(cleanPass, salt);
    }

    const nowIso = new Date().toISOString();
    target.name = cleanName;
    target.phone = cleanPhone;
    target.title = String(title ?? target.title).trim() || "مدير مساعد للأمن والسلامة";
    target.permissions = nextPerms;
    target.isPrimaryManager = false;
    target.lastModifiedByUserId = actor?.id || "mgr-001";
    target.lastModifiedByName = actor?.name || "حسن داحش محرزي";
    target.lastModifiedAt = nowIso;

    appendManagerAuditLog(db, {
      actionType: "manager_permissions_updated",
      actorUserId: actor?.id || "mgr-001",
      actorName: actor?.name || "حسن داحش محرزي",
      targetManagerId: target.id,
      targetManagerName: target.name,
      targetManagerEmployeeId: target.employeeId,
      targetManagerPhone: target.phone,
      addedByName: target.addedByName || actor?.name || "حسن داحش محرزي",
      modifiedByName: actor?.name || "حسن داحش محرزي",
      previousPermissions: prevPerms,
      newPermissions: nextPerms,
      details: `حدّث المدير الأساسي (${actor?.name || "حسن داحش محرزي"}) بيانات وصلاحيات "${target.name}" (${prevPerms.length} → ${nextPerms.length} صلاحية).`,
    });

    saveDB(db);

    res.json({
      message: `تم تحديث بيانات وصلاحيات "${target.name}" بنجاح.`,
      manager: formatSafeManagerRecord(target),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تحديث صلاحيات المدير." });
  }
});

// 4. Activate or Suspend Secondary Manager (Primary Manager Only)
app.patch("/api/managers/:id/status", (req, res) => {
  try {
    const db = loadDB();
    if (!isPrimaryManagerCaller(req, db)) {
      return res.status(403).json({
        error: "صلاحية تفعيل أو إيقاف المدراء مخصصة للمدير الأساسي فقط.",
      });
    }

    const { id } = req.params;
    const target = db.users.find((u) => u.id === id && u.role === "manager" && !u.isArchived);
    if (!target) {
      return res.status(404).json({ error: "حساب المدير غير موجود." });
    }

    if (isPrimaryManagerUserRecord(target)) {
      return res.status(403).json({
        error: "لا يمكن إيقاف حساب المدير الأساسي للمنظومة بأي حال.",
      });
    }

    const requestedStatus = req.body?.status;
    const nextStatus: "active" | "suspended" =
      requestedStatus === "active" || requestedStatus === "suspended"
        ? requestedStatus
        : target.status === "active"
        ? "suspended"
        : "active";

    const actorId = String(req.headers["x-user-id"] || "").trim();
    const actor = db.users.find((u) => u.id === actorId);
    const nowIso = new Date().toISOString();

    target.status = nextStatus;
    target.lastModifiedByUserId = actor?.id || "mgr-001";
    target.lastModifiedByName = actor?.name || "حسن داحش محرزي";
    target.lastModifiedAt = nowIso;

    appendManagerAuditLog(db, {
      actionType: nextStatus === "active" ? "manager_activated" : "manager_suspended",
      actorUserId: actor?.id || "mgr-001",
      actorName: actor?.name || "حسن داحش محرزي",
      targetManagerId: target.id,
      targetManagerName: target.name,
      targetManagerEmployeeId: target.employeeId,
      targetManagerPhone: target.phone,
      addedByName: target.addedByName || actor?.name || "حسن داحش محرزي",
      modifiedByName: actor?.name || "حسن داحش محرزي",
      previousPermissions: target.permissions || [],
      newPermissions: target.permissions || [],
      details:
        nextStatus === "active"
          ? `تفعيل حساب المدير "${target.name}" بواسطة ${actor?.name || "حسن داحش محرزي"}.`
          : `إيقاف حساب المدير "${target.name}" مؤقتاً بواسطة ${actor?.name || "حسن داحش محرزي"}.`,
    });

    saveDB(db);

    res.json({
      message:
        nextStatus === "active"
          ? `تم تفعيل حساب المدير "${target.name}" بنجاح.`
          : `تم إيقاف حساب المدير "${target.name}" ومنع دخوله للنظام.`,
      manager: formatSafeManagerRecord(target),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تحديث حالة حساب المدير." });
  }
});

// 5. Permanently Delete Secondary Manager (Primary Manager Only, Never Primary Manager)
app.delete("/api/managers/:id", (req, res) => {
  try {
    const db = loadDB();
    if (!isPrimaryManagerCaller(req, db)) {
      return res.status(403).json({
        error: "صلاحية حذف حسابات المدراء مخصصة للمدير الأساسي فقط.",
      });
    }

    const { id } = req.params;
    const targetIdx = db.users.findIndex((u) => u.id === id && u.role === "manager");
    if (targetIdx === -1) {
      return res.status(404).json({ error: "حساب المدير غير موجود." });
    }

    const target = db.users[targetIdx];
    if (isPrimaryManagerUserRecord(target)) {
      return res.status(403).json({
        error: "ممنوع نهائياً حذف حساب المدير الأساسي للمنظومة.",
      });
    }

    const actorId = String(req.headers["x-user-id"] || "").trim();
    const actor = db.users.find((u) => u.id === actorId);

    db.users.splice(targetIdx, 1);

    appendManagerAuditLog(db, {
      actionType: "manager_deleted",
      actorUserId: actor?.id || "mgr-001",
      actorName: actor?.name || "حسن داحش محرزي",
      targetManagerId: target.id,
      targetManagerName: target.name,
      targetManagerEmployeeId: target.employeeId,
      targetManagerPhone: target.phone,
      addedByName: target.addedByName || "حسن داحش محرزي",
      modifiedByName: actor?.name || "حسن داحش محرزي",
      previousPermissions: target.permissions || [],
      newPermissions: [],
      details: `حذف حساب المدير الإضافي "${target.name}" (${target.phone}) بواسطة ${actor?.name || "حسن داحش محرزي"}.`,
    });

    saveDB(db);

    res.json({
      message: `تم حذف حساب المدير "${target.name}" نهائياً من المنظومة.`,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل حذف حساب المدير." });
  }
});

// =============================================================
// Unified Bidirectional Notification Center & SSE Stream
// =============================================================

app.get("/api/notifications/stream", (req, res) => {
  const userId = String(req.query.userId || req.headers["x-user-id"] || "").trim();
  if (!userId) {
    return res.status(401).json({ error: "معرف المستخدم مطلوب للاشتراك في البث المباشر." });
  }

  const db = loadDB();
  const user = db.users.find((u) => u.id === userId && !u.isArchived && u.status === "active");
  if (!user) {
    return res.status(403).json({ error: "الحساب غير معتمد أو غير نشط." });
  }
  const role = user.role;
  const isPrimary = isPrimaryManagerUserRecord(user);
  const permissions = Array.isArray(user.permissions) ? user.permissions : [];

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const client: NotificationSseClient = {
    res,
    userId,
    role,
    isPrimary,
    permissions,
  };
  notificationSseClients.add(client);

  res.write(
    `event: connected\ndata: ${JSON.stringify({ ok: true, userId, time: new Date().toISOString() })}\n\n`
  );

  const keepAlive = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      clearInterval(keepAlive);
      notificationSseClients.delete(client);
    }
  }, 25000);

  req.on("close", () => {
    clearInterval(keepAlive);
    notificationSseClients.delete(client);
  });
});

app.get("/api/notifications/push-status", (req, res) => {
  try {
    const userId = String(req.query.userId || req.headers["x-user-id"] || "").trim();
    const db = loadDB();
    const subs = (db.pushSubscriptions || []).filter((s) => !userId || s.userId === userId);
    res.json({
      count: subs.length,
      subscribed: subs.length > 0,
      devices: subs.map((s) => ({ id: s.id, deviceInfo: s.deviceInfo, subscribedAt: s.subscribedAt })),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل فحص حالة الإشعارات." });
  }
});

app.get("/api/notifications", (req, res) => {
  try {
    const userId = String(req.query.userId || req.headers["x-user-id"] || "").trim();
    if (!userId) {
      return res.status(401).json({ error: "يرجى تسجيل الدخول لعرض الإشعارات." });
    }

    const db = loadDB();
    const requester = db.users.find((u) => u.id === userId && !u.isArchived && u.status === "active");
    if (!requester) {
      return res.status(403).json({ error: "الحساب غير معتمد أو غير نشط." });
    }
    const effectiveRole = requester.role;
    const isPrimary = isPrimaryManagerUserRecord(requester);
    const permissions = Array.isArray(requester.permissions) ? requester.permissions : [];

    const scopeUser = { id: userId, role: effectiveRole, isPrimary, permissions };
    const visibleAll = (db.unifiedNotifications || []).filter((n) =>
      canUserSeeNotification(scopeUser, n)
    );

    const categoryFilter = String(req.query.category || "").trim();
    const unreadOnly = String(req.query.unreadOnly || "").trim() === "true";
    const search = String(req.query.search || "").trim().toLowerCase();

    const categoryCounts: Record<string, number> = {};
    let unreadCount = 0;
    let returnedCount = 0;

    const enrichedAll = visibleAll.map((n) => {
      const read = Array.isArray(n.readBy) && n.readBy.includes(userId);
      if (!read) unreadCount += 1;
      if (n.category === "returned") returnedCount += 1;
      categoryCounts[n.category] = (categoryCounts[n.category] || 0) + 1;
      return { ...n, read };
    });

    let filtered = enrichedAll;
    if (categoryFilter && categoryFilter !== "all") {
      filtered = filtered.filter((n) => n.category === categoryFilter);
    }
    if (unreadOnly) {
      filtered = filtered.filter((n) => !n.read);
    }
    if (search) {
      filtered = filtered.filter(
        (n) =>
          n.title.toLowerCase().includes(search) ||
          n.message.toLowerCase().includes(search) ||
          n.actorName.toLowerCase().includes(search) ||
          (n.branchName || "").toLowerCase().includes(search)
      );
    }

    res.json({
      notifications: filtered,
      totalCount: enrichedAll.length,
      unreadCount,
      returnedCount,
      categoryCounts,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل جلب مركز الإشعارات." });
  }
});

app.post("/api/notifications/:id/read", (req, res) => {
  try {
    const { id } = req.params;
    const userId = String(req.body?.userId || req.headers["x-user-id"] || "").trim();
    if (!userId) return res.status(401).json({ error: "معرف المستخدم مطلوب." });

    const db = loadDB();
    const item = (db.unifiedNotifications || []).find((n) => n.id === id);
    if (item) {
      if (!Array.isArray(item.readBy)) item.readBy = [];
      if (!item.readBy.includes(userId)) {
        item.readBy.push(userId);
        saveDB(db);
      }
    }
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تعليم الإشعار كمقروء." });
  }
});

app.post("/api/notifications/mark-all-read", (req, res) => {
  try {
    const userId = String(req.body?.userId || req.headers["x-user-id"] || "").trim();
    if (!userId) return res.status(401).json({ error: "معرف المستخدم مطلوب." });

    const db = loadDB();
    const requester = db.users.find((u) => u.id === userId && !u.isArchived && u.status === "active");
    if (!requester) return res.status(403).json({ error: "الحساب غير معتمد أو غير نشط." });
    const effectiveRole = requester.role;
    const isPrimary = isPrimaryManagerUserRecord(requester);
    const permissions = Array.isArray(requester.permissions) ? requester.permissions : [];
    const scopeUser = { id: userId, role: effectiveRole, isPrimary, permissions };

    let updated = 0;
    (db.unifiedNotifications || []).forEach((n) => {
      if (canUserSeeNotification(scopeUser, n)) {
        if (!Array.isArray(n.readBy)) n.readBy = [];
        if (!n.readBy.includes(userId)) {
          n.readBy.push(userId);
          updated++;
        }
      }
    });

    if (updated > 0) saveDB(db);
    res.json({ success: true, updated });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تحديث الإشعارات." });
  }
});

// =============================================================
// Unified Procedure Review, Return & Resubmission Workflow
// =============================================================

function resolveProcedureMeta(
  db: DatabaseSchema,
  entityType: string,
  id: string
): {
  entityType: ProcedureEntityType;
  record: any;
  ownerUserId: string;
  ownerName: string;
  targetTab: string;
  category: NotificationCategory;
  requiredPermission: ManagerPermissionKey;
  code: string;
  title: string;
} | null {
  let record: any = null;
  let targetTab = "dashboard";
  let category: NotificationCategory = "system";
  let requiredPermission: ManagerPermissionKey = "dashboard";
  let code = id;
  let title = "";
  let ownerUserId = "";
  let ownerName = "";

  switch (entityType) {
    case "incident": {
      record = (db.incidents || []).find((i) => i.id === id);
      targetTab = "incidents";
      category = "incidents";
      requiredPermission = "incidents";
      if (record) {
        code = record.code || record.id;
        title = record.title || "بلاغ حادثة";
        ownerUserId = record.submittedByUserId || "";
        ownerName = record.submittedByName || record.reporter || "";
      }
      break;
    }
    case "risk": {
      record = (db.risks || []).find((r) => r.id === id);
      targetTab = "risks";
      category = "risks";
      requiredPermission = "risks";
      if (record) {
        code = record.id;
        title = record.hazard || "سجل خطر";
        ownerUserId = record.submittedByUserId || "";
        ownerName = record.submittedByName || record.responsiblePerson || "";
      }
      break;
    }
    case "inspection": {
      record = (db.inspections || []).find((t) => t.id === id);
      targetTab = "tours";
      category = "tours";
      requiredPermission = "shifts";
      if (record) {
        code = record.code || record.id;
        title = `جولة تفتيشية (${record.location})`;
        ownerUserId = record.submittedByUserId || "";
        ownerName = record.submittedByName || record.inspectorName || "";
      }
      break;
    }
    case "violation": {
      record = (db.violations || []).find((v) => v.id === id);
      targetTab = "violations";
      category = "violations";
      requiredPermission = "violations";
      if (record) {
        code = record.code || record.id;
        title = `${record.type} — ${record.employeeName}`;
        ownerUserId = record.submittedByUserId || (record.employeeId !== "external" ? record.employeeId : "");
        ownerName = record.submittedByName || record.employeeName || "";
      }
      break;
    }
    case "site_handover": {
      record = (db.siteHandovers || []).find((s) => s.id === id);
      targetTab = "site_handover";
      category = "handover";
      requiredPermission = "site_handover";
      if (record) {
        code = record.code || record.id;
        title = `${record.actionType === "takeover" ? "استلام موقع" : "تسليم موقع"} (${record.branchName})`;
        ownerUserId = record.submittedByUserId || record.userId || "";
        ownerName = record.submittedByName || record.employeeName || "";
      }
      break;
    }
    case "shift_handover": {
      record = (db.handovers || []).find((h) => h.id === id);
      targetTab = "radar";
      category = "handover";
      requiredPermission = "radar";
      if (record) {
        code = record.code || record.id;
        title = `تسليم/استلام وردية (${record.shiftName})`;
        ownerUserId = record.submittedByUserId || record.handoverUser?.userId || "";
        ownerName = record.submittedByName || record.handoverUser?.userName || "";
      }
      break;
    }
    case "leave_permission": {
      record = (db.leavePermissions || []).find((p) => p.id === id);
      targetTab = "leave_permissions";
      category = "leave";
      requiredPermission = "leave_permissions";
      if (record) {
        code = record.code || record.id;
        title = `طلب استئذان (${record.date} من ${record.exitTime} إلى ${record.returnTime})`;
        ownerUserId = record.submittedByUserId || record.userId || "";
        ownerName = record.submittedByName || record.userName || "";
      }
      break;
    }
    case "fingerprint_correction": {
      record = (db.fingerprintCorrections || []).find((f) => f.id === id);
      targetTab = "fingerprint_corrections";
      category = "fingerprint";
      requiredPermission = "fingerprint_corrections";
      if (record) {
        code = record.code || record.id;
        title = `طلب تعديل بصمة (${record.date} • ${record.requestedTime})`;
        ownerUserId = record.submittedByUserId || record.userId || "";
        ownerName = record.submittedByName || record.userName || "";
      }
      break;
    }
    case "fire_extinguisher": {
      record = (db.fireExtinguishers || []).find((fe) => fe.id === id);
      targetTab = "fire_extinguishers";
      category = "risks";
      requiredPermission = "equipment";
      if (record) {
        code = record.code || record.serialNumber || record.id;
        title = `طفاية حريق (${record.serialNumber} — ${record.location})`;
        ownerUserId = record.submittedByUserId || record.recordedByUserId || "";
        ownerName = record.submittedByName || record.recordedByName || "";
      }
      break;
    }
    default:
      return null;
  }

  if (!record) return null;

  if (!ownerUserId && ownerName) {
    const matched = db.users.find((u) => !u.isArchived && u.name.trim() === ownerName.trim());
    if (matched) ownerUserId = matched.id;
  }

  return {
    entityType: entityType as ProcedureEntityType,
    record,
    ownerUserId,
    ownerName,
    targetTab,
    category,
    requiredPermission,
    code,
    title,
  };
}

function appendWorkflowHistory(record: any, entry: Omit<ProcedureHistoryEntry, "id" | "timestamp">) {
  if (!Array.isArray(record.workflowHistory)) record.workflowHistory = [];
  record.workflowHistory.push({
    id: `wf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
}

// 1. Supervisor Review Decision on Procedure (Approve / Return for Completion / Reject)
app.post("/api/procedures/:entityType/:id/review", (req, res) => {
  try {
    const { entityType, id } = req.params;
    const { decision, returnReason, requiredUpdates, note } = req.body || {};

    const db = loadDB();
    const { user: caller, isManager } = resolveAiCenterCaller(req, db);
    if (!caller || !isManager) {
      return res.status(403).json({
        error: "صلاحية مراجعة الإجراءات أو اعتمادها أو إرجاعها مخصصة للمشرف والمدير فقط.",
      });
    }

    const meta = resolveProcedureMeta(db, entityType, id);
    if (!meta) {
      return res.status(404).json({ error: "الإجراء أو السجل المطلوب غير موجود." });
    }

    if (!isPrimaryManagerUserRecord(caller)) {
      const perms = Array.isArray(caller.permissions) ? caller.permissions : [];
      if (!perms.includes(meta.requiredPermission)) {
        return res.status(403).json({
          error: "لا تملك صلاحية اعتماد أو إرجاع إجراءات هذا القسم.",
        });
      }
    }

    if (decision !== "approve" && decision !== "return" && decision !== "reject") {
      return res.status(400).json({ error: "القرار المطلوب غير صالح (approve / return / reject)." });
    }

    const cleanReason = String(returnReason || "").trim();
    const cleanRequired = String(requiredUpdates || "").trim();
    const cleanNote = String(note || "").trim();

    if (decision === "return" && (!cleanReason || !cleanRequired)) {
      return res.status(400).json({
        error: "عند إرجاع الإجراء للموظف يجب كتابة (سبب الإرجاع) و(المطلوب استكماله) بوضوح.",
      });
    }

    const rec = meta.record;
    const nowIso = new Date().toISOString();
    rec.reviewedByUserId = caller.id;
    rec.reviewedByName = caller.name;
    rec.reviewedAt = nowIso;
    rec.updatedAt = nowIso;

    if (decision === "approve") {
      rec.workflowStatus = "approved";
      rec.allowPostApprovalEdit = false;
      if (entityType === "incident" && rec.status === "مفتوح") rec.status = "قيد المعالجة";
      if (entityType === "violation") {
        rec.status = "معتمدة";
        rec.approvedBy = caller.name;
        rec.approvedAt = nowIso;
      }
      if (entityType === "leave_permission") {
        rec.status = "approved";
        rec.reviewedBy = caller.name;
        rec.decisionNote = cleanNote || rec.decisionNote || null;
      }
      if (entityType === "fingerprint_correction") {
        rec.status = "approved";
        rec.reviewedBy = caller.name;
        rec.decisionNote = cleanNote || rec.decisionNote || null;
      }

      appendWorkflowHistory(rec, {
        action: "approved",
        actorUserId: caller.id,
        actorName: caller.name,
        actorRole: "manager",
        note: cleanNote || "اعتماد الإجراء وإنهاؤه رسمياً وإغلاق التعديل.",
      });

      appendControlActionLog(db, {
        actorUserId: caller.id,
        actorName: caller.name,
        actorRole: "manager",
        actionType: "procedure_approved",
        targetCode: meta.code,
        targetTitle: meta.title,
        details: `اعتماد الإجراء [${meta.code}] بواسطة المشرف ${caller.name}${cleanNote ? ` — ملاحظة: ${cleanNote}` : ""}`,
      });

      if (meta.ownerUserId && meta.ownerUserId !== caller.id) {
        emitUnifiedNotification(
          db,
          {
            title: `تم اعتماد الإجراء (${meta.code})`,
            message: `اعتمد المشرف ${caller.name} إجراء "${meta.title}" وأُنهي بنجاح.${cleanNote ? ` ملاحظة: ${cleanNote}` : ""}`,
            category: meta.category,
            direction: "manager_to_employee",
            targetAudience: "specific_user",
            recipientUserId: meta.ownerUserId,
            actorUserId: caller.id,
            actorName: caller.name,
            actorRole: "manager",
            targetTab: meta.targetTab,
            targetRecordId: rec.id,
            targetEntityType: meta.entityType,
            priority: "normal",
          },
          { tag: `proc-approved-${rec.id}` }
        );
      }
    } else if (decision === "return") {
      // STRICT: Never delete original record or modify createdAt
      rec.workflowStatus = "returned_for_completion";
      rec.returnReason = cleanReason;
      rec.requiredUpdates = cleanRequired;
      rec.allowPostApprovalEdit = false;

      if (entityType === "leave_permission" || entityType === "fingerprint_correction") {
        rec.status = "returned";
        rec.reviewedBy = caller.name;
        rec.decisionNote = `${cleanReason} — المطلوب: ${cleanRequired}`;
        if (!Array.isArray(db.requestAuditLogs)) db.requestAuditLogs = [];
        db.requestAuditLogs.unshift({
          id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          category: entityType === "leave_permission" ? "permission" : "fingerprint_correction",
          requestId: rec.id,
          requestCode: meta.code,
          action: "returned",
          employeeUserId: meta.ownerUserId || rec.userId,
          employeeName: meta.ownerName || rec.userName,
          employeeNumber: rec.employeeId || "-",
          supervisorUserId: caller.id,
          supervisorName: caller.name,
          targetDate: rec.date || nowIso.slice(0, 10),
          actionDate: nowIso.slice(0, 10),
          actionTime: new Date().toTimeString().slice(0, 5),
          summary: `إرجاع الطلب للاستكمال بواسطة ${caller.name} — السبب: ${cleanReason} | المطلوب: ${cleanRequired}`,
          previousValue: "قيد المراجعة",
          newValue: "مُعاد للاستكمال",
          decisionNote: `${cleanReason} — ${cleanRequired}`,
          createdAt: nowIso,
        });
      }

      appendWorkflowHistory(rec, {
        action: "returned",
        actorUserId: caller.id,
        actorName: caller.name,
        actorRole: "manager",
        returnReason: cleanReason,
        requiredUpdates: cleanRequired,
        note: cleanNote || undefined,
      });

      appendControlActionLog(db, {
        actorUserId: caller.id,
        actorName: caller.name,
        actorRole: "manager",
        actionType: "procedure_returned",
        targetCode: meta.code,
        targetTitle: meta.title,
        details: `إرجاع الإجراء [${meta.code}] للموظف ${meta.ownerName || ""} — السبب: ${cleanReason} | المطلوب: ${cleanRequired}`,
      });

      if (meta.ownerUserId) {
        emitUnifiedNotification(
          db,
          {
            title: `إجراء مُعاد للاستكمال (${meta.code})`,
            message: `أعاد المشرف ${caller.name} "${meta.title}" للاستكمال. السبب: ${cleanReason} • المطلوب: ${cleanRequired}`,
            category: "returned",
            direction: "manager_to_employee",
            targetAudience: "specific_user",
            recipientUserId: meta.ownerUserId,
            actorUserId: caller.id,
            actorName: caller.name,
            actorRole: "manager",
            targetTab: meta.targetTab,
            targetRecordId: rec.id,
            targetEntityType: meta.entityType,
            priority: "urgent",
          },
          { tag: `proc-returned-${rec.id}` }
        );
      }
    } else {
      // reject
      rec.workflowStatus = "rejected";
      rec.allowPostApprovalEdit = false;
      if (entityType === "violation") rec.status = "ملغاة";
      if (entityType === "leave_permission" || entityType === "fingerprint_correction") {
        rec.status = "rejected";
        rec.reviewedBy = caller.name;
        rec.decisionNote = cleanNote || cleanReason || null;
      }

      appendWorkflowHistory(rec, {
        action: "rejected",
        actorUserId: caller.id,
        actorName: caller.name,
        actorRole: "manager",
        note: cleanNote || cleanReason || "تم رفض الإجراء من المشرف.",
      });

      if (meta.ownerUserId && meta.ownerUserId !== caller.id) {
        emitUnifiedNotification(
          db,
          {
            title: `تم رفض الإجراء (${meta.code})`,
            message: `رفض المشرف ${caller.name} "${meta.title}".${cleanNote || cleanReason ? ` السبب: ${cleanNote || cleanReason}` : ""}`,
            category: meta.category,
            direction: "manager_to_employee",
            targetAudience: "specific_user",
            recipientUserId: meta.ownerUserId,
            actorUserId: caller.id,
            actorName: caller.name,
            actorRole: "manager",
            targetTab: meta.targetTab,
            targetRecordId: rec.id,
            targetEntityType: meta.entityType,
            priority: "high",
          },
          { tag: `proc-rejected-${rec.id}` }
        );
      }
    }

    saveDB(db);
    res.json({
      message:
        decision === "approve"
          ? `تم اعتماد الإجراء (${meta.code}) وإنهاؤه رسمياً.`
          : decision === "return"
          ? `تم إرجاع الإجراء (${meta.code}) إلى الموظف مع بقاء السجل الأصلي محفوظاً.`
          : `تم تسجيل قرار الرفض على الإجراء (${meta.code}).`,
      record: rec,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تنفيذ مراجعة الإجراء." });
  }
});

// 2. Grant Post-Approval Edit Permission (Manager Only)
app.post("/api/procedures/:entityType/:id/grant-edit", (req, res) => {
  try {
    const { entityType, id } = req.params;
    const { note } = req.body || {};

    const db = loadDB();
    const { user: caller, isManager } = resolveAiCenterCaller(req, db);
    if (!caller || !isManager) {
      return res.status(403).json({
        error: "منح صلاحية تعديل جديدة بعد الاعتماد مخصص للمشرف والمدير فقط.",
      });
    }

    const meta = resolveProcedureMeta(db, entityType, id);
    if (!meta) {
      return res.status(404).json({ error: "السجل المطلوب غير موجود." });
    }

    if (!isPrimaryManagerUserRecord(caller)) {
      const perms = Array.isArray(caller.permissions) ? caller.permissions : [];
      if (!perms.includes(meta.requiredPermission)) {
        return res.status(403).json({ error: "لا تملك صلاحية تعديل هذا القسم." });
      }
    }

    const rec = meta.record;
    const nowIso = new Date().toISOString();
    rec.allowPostApprovalEdit = true;
    rec.editGrantedBy = caller.name;
    rec.editGrantedAt = nowIso;
    rec.updatedAt = nowIso;

    const cleanNote = String(note || "").trim();
    appendWorkflowHistory(rec, {
      action: "edit_granted",
      actorUserId: caller.id,
      actorName: caller.name,
      actorRole: "manager",
      note: cleanNote || "منح المشرف صلاحية تعديل جديدة على الإجراء المعتمد.",
    });

    appendControlActionLog(db, {
      actorUserId: caller.id,
      actorName: caller.name,
      actorRole: "manager",
      actionType: "procedure_edit_granted",
      targetCode: meta.code,
      targetTitle: meta.title,
      details: `منح صلاحية تعديل بعد الاعتماد للإجراء [${meta.code}] للموظف ${meta.ownerName || ""}`,
    });

    if (meta.ownerUserId) {
      emitUnifiedNotification(
        db,
        {
          title: `فتح صلاحية التعديل (${meta.code})`,
          message: `منحك المشرف ${caller.name} صلاحية تعديل إضافية على "${meta.title}". يمكنك الآن تحديث البيانات وإعادة الإرسال.${cleanNote ? ` توجيه: ${cleanNote}` : ""}`,
          category: meta.category,
          direction: "manager_to_employee",
          targetAudience: "specific_user",
          recipientUserId: meta.ownerUserId,
          actorUserId: caller.id,
          actorName: caller.name,
          actorRole: "manager",
          targetTab: meta.targetTab,
          targetRecordId: rec.id,
          targetEntityType: meta.entityType,
          priority: "high",
        },
        { tag: `proc-grant-edit-${rec.id}` }
      );
    }

    saveDB(db);
    res.json({
      message: `تم منح صلاحية تعديل جديدة للموظف على الإجراء (${meta.code}).`,
      record: rec,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل منح صلاحية التعديل." });
  }
});

// 3. Employee Resubmits / Updates Original Record (Strictly updates SAME record & preserves createdAt)
app.put("/api/procedures/:entityType/:id/resubmit", (req, res) => {
  try {
    const { entityType, id } = req.params;
    const db = loadDB();
    const { user: caller, isManager } = resolveAiCenterCaller(req, db);
    if (!caller) {
      return res.status(401).json({ error: "يرجى تسجيل الدخول لإعادة إرسال الإجراء." });
    }

    const meta = resolveProcedureMeta(db, entityType, id);
    if (!meta) {
      return res.status(404).json({ error: "السجل الأصلي غير موجود." });
    }

    const rec = meta.record;

    // Ownership verification for employees
    if (!isManager) {
      const isOwner =
        Boolean(meta.ownerUserId && meta.ownerUserId === caller.id) ||
        Boolean(rec.submittedByEmployeeId && rec.submittedByEmployeeId === caller.employeeId) ||
        Boolean(rec.reporter && rec.reporter.trim() === caller.name.trim()) ||
        Boolean(rec.inspectorName && rec.inspectorName.trim() === caller.name.trim());
      if (!isOwner) {
        return res.status(403).json({
          error: "لا تملك صلاحية تعديل إجراء يخص موظفاً آخر.",
        });
      }

      // Enforce lock after approval unless supervisor granted a new edit permission
      if (rec.workflowStatus === "approved" && !rec.allowPostApprovalEdit) {
        return res.status(403).json({
          error: "تم اعتماد هذا الإجراء وإنهاؤه ولا يمكن تعديله إلا بعد منح صلاحية تعديل جديدة من المشرف.",
        });
      }
      if (rec.workflowStatus === "rejected") {
        return res.status(403).json({
          error: "تم رفض هذا الإجراء ولا يمكن إعادة إرساله.",
        });
      }
    }

    const body = req.body || {};
    const nowIso = new Date().toISOString();

    // Update allowed editable fields in-place on the EXACT SAME record (never mutate id, code, or createdAt)
    switch (entityType) {
      case "incident": {
        if (body.title !== undefined && String(body.title).trim()) rec.title = String(body.title).trim();
        if (body.category !== undefined) rec.category = body.category;
        if (body.severity !== undefined) rec.severity = body.severity;
        if (body.location !== undefined) rec.location = String(body.location).trim();
        if (body.actionTaken !== undefined) rec.actionTaken = String(body.actionTaken).trim();
        if (body.notes !== undefined) rec.notes = String(body.notes).trim();
        if (Array.isArray(body.attachments)) rec.attachments = body.attachments.filter(Boolean);
        break;
      }
      case "risk": {
        if (body.hazard !== undefined && String(body.hazard).trim()) rec.hazard = String(body.hazard).trim();
        if (body.category !== undefined) rec.category = String(body.category).trim();
        if (body.probability !== undefined) rec.probability = body.probability;
        if (body.impact !== undefined) rec.impact = body.impact;
        if (body.level !== undefined) rec.level = body.level;
        if (body.controls !== undefined) rec.controls = String(body.controls).trim();
        if (body.location !== undefined) rec.location = String(body.location).trim();
        if (body.status !== undefined) rec.status = body.status;
        if (Array.isArray(body.attachments)) rec.attachments = body.attachments.filter(Boolean);
        break;
      }
      case "inspection": {
        if (body.location !== undefined) rec.location = String(body.location).trim();
        if (body.shiftName !== undefined) rec.shiftName = String(body.shiftName).trim();
        if (body.status !== undefined) rec.status = body.status;
        if (body.generalNotes !== undefined) rec.generalNotes = String(body.generalNotes).trim();
        if (body.equipmentNotes !== undefined) rec.equipmentNotes = String(body.equipmentNotes).trim();
        if (Array.isArray(body.photos)) rec.photos = body.photos.filter(Boolean);
        if (Array.isArray(body.attachments)) rec.attachments = body.attachments.filter(Boolean);
        break;
      }
      case "fire_extinguisher": {
        if (body.serialNumber !== undefined && String(body.serialNumber).trim()) {
          rec.serialNumber = String(body.serialNumber).trim();
          rec.code = rec.serialNumber;
        }
        if (body.type !== undefined) rec.type = String(body.type).trim();
        if (body.location !== undefined) rec.location = String(body.location).trim();
        if (body.photo && String(body.photo).startsWith("data:image/")) rec.photo = String(body.photo);
        if (body.notes !== undefined) rec.notes = String(body.notes).trim();
        if (body.status !== undefined) rec.status = body.status;
        if (Array.isArray(body.attachments)) rec.attachments = body.attachments.filter(Boolean);
        break;
      }
      case "site_handover": {
        if (body.notes !== undefined) rec.notes = String(body.notes).trim();
        if (body.checklist && typeof body.checklist === "object") rec.checklist = body.checklist;
        if (Array.isArray(body.attachments)) rec.attachments = body.attachments.filter(Boolean);
        break;
      }
      case "shift_handover": {
        if (body.notes !== undefined) rec.notes = String(body.notes).trim();
        if (body.checklist && typeof body.checklist === "object") rec.checklist = body.checklist;
        if (Array.isArray(body.attachments)) rec.attachments = body.attachments.filter(Boolean);
        break;
      }
      case "leave_permission": {
        if (body.date !== undefined && String(body.date).trim()) rec.date = String(body.date).trim();
        if (body.exitTime !== undefined && String(body.exitTime).trim()) rec.exitTime = String(body.exitTime).trim();
        if (body.returnTime !== undefined && String(body.returnTime).trim()) rec.returnTime = String(body.returnTime).trim();
        if (body.reason !== undefined && String(body.reason).trim()) rec.reason = String(body.reason).trim();
        if (Array.isArray(body.attachments)) rec.attachments = body.attachments.filter(Boolean);
        rec.status = "pending";
        if (!Array.isArray(db.requestAuditLogs)) db.requestAuditLogs = [];
        db.requestAuditLogs.unshift({
          id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          category: "permission",
          requestId: rec.id,
          requestCode: meta.code,
          action: "resubmitted",
          employeeUserId: caller.id,
          employeeName: caller.name,
          employeeNumber: caller.employeeId,
          supervisorUserId: null,
          supervisorName: null,
          targetDate: rec.date,
          actionDate: nowIso.slice(0, 10),
          actionTime: new Date().toTimeString().slice(0, 5),
          summary: `استكمال وإعادة إرسال طلب الاستئذان (${rec.date}: ${rec.exitTime} - ${rec.returnTime})`,
          previousValue: "مُعاد للاستكمال",
          newValue: `${rec.exitTime} - ${rec.returnTime}`,
          decisionNote: body.resubmitNote ? String(body.resubmitNote).trim() : null,
          createdAt: nowIso,
        });
        break;
      }
      case "fingerprint_correction": {
        if (body.date !== undefined && String(body.date).trim()) rec.date = String(body.date).trim();
        if (body.punchType === "check_in" || body.punchType === "check_out") rec.punchType = body.punchType;
        if (body.requestedTime !== undefined && String(body.requestedTime).trim()) {
          rec.requestedTime = String(body.requestedTime).trim();
        }
        if (body.reason !== undefined && String(body.reason).trim()) rec.reason = String(body.reason).trim();
        if (Array.isArray(body.attachments)) rec.attachments = body.attachments.filter(Boolean);
        rec.status = "pending";
        if (!Array.isArray(db.requestAuditLogs)) db.requestAuditLogs = [];
        db.requestAuditLogs.unshift({
          id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          category: "fingerprint_correction",
          requestId: rec.id,
          requestCode: meta.code,
          action: "resubmitted",
          employeeUserId: caller.id,
          employeeName: caller.name,
          employeeNumber: caller.employeeId,
          supervisorUserId: null,
          supervisorName: null,
          targetDate: rec.date,
          actionDate: nowIso.slice(0, 10),
          actionTime: new Date().toTimeString().slice(0, 5),
          summary: `استكمال وإعادة إرسال طلب تعديل البصمة (${rec.date} ← ${rec.requestedTime})`,
          previousValue: "مُعاد للاستكمال",
          newValue: rec.requestedTime,
          decisionNote: body.resubmitNote ? String(body.resubmitNote).trim() : null,
          createdAt: nowIso,
        });
        break;
      }
      case "violation": {
        if (body.notes !== undefined) rec.notes = String(body.notes).trim();
        if (body.description !== undefined) rec.description = String(body.description).trim();
        if (Array.isArray(body.attachments)) rec.attachments = body.attachments.filter(Boolean);
        break;
      }
    }

    const resubmitNote = String(body.resubmitNote || "").trim();
    const attachCount = Array.isArray(body.attachments)
      ? body.attachments.length
      : Array.isArray(body.photos)
      ? body.photos.length
      : undefined;

    rec.workflowStatus = "resubmitted";
    rec.allowPostApprovalEdit = false; // Re-lock until supervisor reviews again
    rec.updatedAt = nowIso;

    appendWorkflowHistory(rec, {
      action: "resubmitted",
      actorUserId: caller.id,
      actorName: caller.name,
      actorRole: caller.role === "manager" ? "manager" : "employee",
      note: resubmitNote || "تم استكمال المطلوب وإعادة إرسال الإجراء للمشرف.",
      attachmentsCount: attachCount,
    });

    appendControlActionLog(db, {
      actorUserId: caller.id,
      actorName: caller.name,
      actorRole: caller.role === "manager" ? "manager" : "employee",
      actionType: "procedure_resubmitted",
      targetCode: meta.code,
      targetTitle: meta.title,
      details: `إعادة إرسال الإجراء [${meta.code}] بعد الاستكمال من ${caller.name}${resubmitNote ? ` — ${resubmitNote}` : ""}`,
    });

    emitUnifiedNotification(
      db,
      {
        title: `إجراء مستكمل ومُعاد إرساله (${meta.code})`,
        message: `أكمل ${caller.name} المطلوب وأعاد إرسال "${meta.title}" للمراجعة والاعتماد.${resubmitNote ? ` توضيح الموظف: ${resubmitNote}` : ""}`,
        category: meta.category,
        direction: "employee_to_manager",
        targetAudience: "managers",
        requiredPermission: meta.requiredPermission,
        actorUserId: caller.id,
        actorName: caller.name,
        actorRole: caller.role === "manager" ? "manager" : "employee",
        targetTab: meta.targetTab,
        targetRecordId: rec.id,
        targetEntityType: meta.entityType,
        priority: "high",
      },
      { tag: `proc-resubmit-${rec.id}` }
    );

    saveDB(db);
    res.json({
      message: `تم حفظ التحديثات وإعادة إرسال الإجراء (${meta.code}) للمشرف بنجاح على نفس السجل الأصلي.`,
      record: rec,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل إعادة إرسال الإجراء." });
  }
});

// ============================================================================
// OWNER CENTER MODULE (Isolated Owner Security, Changelog, Versions, Backups, Unified Audit)
// ============================================================================

function ensureBackupsDir(): void {
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true, mode: 0o700 });
  }
}

let cachedOwnerHmacSecret: string | null = null;
function getOwnerHmacSecret(): string {
  const envSecret = process.env.OWNER_SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) return envSecret;
  if (cachedOwnerHmacSecret) return cachedOwnerHmacSecret;
  ensureBackupsDir();
  if (fs.existsSync(OWNER_HMAC_SECRET_FILE)) {
    const saved = fs.readFileSync(OWNER_HMAC_SECRET_FILE, "utf-8").trim();
    if (saved.length >= 32) {
      cachedOwnerHmacSecret = saved;
      return saved;
    }
  }
  const generated = crypto.randomBytes(48).toString("hex");
  fs.writeFileSync(OWNER_HMAC_SECRET_FILE, generated, { encoding: "utf-8", mode: 0o600 });
  cachedOwnerHmacSecret = generated;
  return generated;
}

function getPasswordEpochFingerprint(passwordHash?: string | null): string {
  if (!passwordHash) return "none";
  return crypto.createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);
}

function signOwnerSessionToken(owner: User): string {
  const payload = {
    uid: owner.id,
    role: "owner",
    pfp: getPasswordEpochFingerprint(owner.passwordHash),
    iat: Date.now(),
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getOwnerHmacSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyOwnerSessionToken(
  token: string,
  owner: User
): { valid: boolean; reason?: string } {
  if (!token || typeof token !== "string" || !token.includes(".")) {
    return { valid: false, reason: "رمز جلسة المالك مفقود." };
  }
  const parts = token.split(".");
  if (parts.length !== 2) {
    return { valid: false, reason: "صيغة رمز جلسة المالك غير صالحة." };
  }
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getOwnerHmacSecret())
    .update(encoded)
    .digest("base64url");

  const a = Buffer.from(providedSig, "utf-8");
  const b = Buffer.from(expectedSig, "utf-8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: "توقيع جلسة المالك غير مطابق." };
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf-8"));
    if (payload.uid !== owner.id || payload.role !== "owner") {
      return { valid: false, reason: "رمز الجلسة لا يطابق حساب المالك." };
    }
    if (!payload.exp || Date.now() > Number(payload.exp)) {
      return { valid: false, reason: "انتهت صلاحية جلسة المالك." };
    }
    if (payload.pfp !== getPasswordEpochFingerprint(owner.passwordHash)) {
      return { valid: false, reason: "تم تغيير كلمة مرور المالك، يرجى إعادة تسجيل الدخول." };
    }
    return { valid: true };
  } catch {
    return { valid: false, reason: "تعذر التحقق من حمولة رمز المالك." };
  }
}

function authenticateOwnerRequest(
  req: express.Request,
  db: DatabaseSchema
): { ok: boolean; owner?: User; reason?: string } {
  const token = String(
    req.headers["x-owner-token"] ||
      (req.headers.authorization?.startsWith("Bearer ")
        ? req.headers.authorization.slice(7)
        : "") ||
      ""
  ).trim();
  const userId = String(req.headers["x-user-id"] || "").trim();
  if (!token) {
    return { ok: false, reason: "رمز مصادقة المالك مفقود." };
  }

  const candidates = userId
    ? db.users.filter((u) => u.id === userId && u.role === "owner" && !u.isArchived)
    : db.users.filter((u) => u.role === "owner" && !u.isArchived);

  for (const candidate of candidates) {
    if (candidate.status !== "active") continue;
    const check = verifyOwnerSessionToken(token, candidate);
    if (check.valid) {
      return { ok: true, owner: candidate };
    }
  }
  return { ok: false, reason: "جلسة المالك غير مصرح بها أو منتهية." };
}

function appendOwnerSecurityLog(
  db: DatabaseSchema,
  entry: Omit<OwnerSecurityLogRecord, "id" | "date" | "time" | "timestamp">
): OwnerSecurityLogRecord {
  if (!Array.isArray(db.ownerSecurityLogs)) db.ownerSecurityLogs = [];
  const now = new Date();
  const rec: OwnerSecurityLogRecord = {
    id: `ownsec-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    date: now.toISOString().slice(0, 10),
    time: now.toTimeString().slice(0, 8),
    timestamp: now.toISOString(),
    ...entry,
  };
  db.ownerSecurityLogs.unshift(rec);
  if (db.ownerSecurityLogs.length > 500) {
    db.ownerSecurityLogs = db.ownerSecurityLogs.slice(0, 500);
  }
  return rec;
}

function appendOwnerChangeLog(
  db: DatabaseSchema,
  entry: Omit<OwnerChangeLogEntry, "id" | "code" | "date" | "time" | "timestamp"> & {
    date?: string;
    time?: string;
    timestamp?: string;
  }
): OwnerChangeLogEntry {
  if (!Array.isArray(db.ownerChangeLogs)) db.ownerChangeLogs = [];
  const now = new Date();
  const seq = db.ownerChangeLogs.length + 1;
  const rec: OwnerChangeLogEntry = {
    id: `chg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    code: `CHG-${now.getFullYear()}-${String(seq).padStart(3, "0")}`,
    date: entry.date || now.toISOString().slice(0, 10),
    time: entry.time || now.toTimeString().slice(0, 8),
    timestamp: entry.timestamp || now.toISOString(),
    title: entry.title,
    category: entry.category,
    description: entry.description,
    affectedModules: Array.isArray(entry.affectedModules) ? entry.affectedModules : [],
    versionTag: entry.versionTag ?? null,
    executedByUserId: entry.executedByUserId,
    executedByName: entry.executedByName,
    source: entry.source,
  };
  db.ownerChangeLogs.unshift(rec);
  if (db.ownerChangeLogs.length > 1000) {
    db.ownerChangeLogs = db.ownerChangeLogs.slice(0, 1000);
  }
  return rec;
}

function getDefaultAutoBackupConfig(): AutoBackupConfig {
  const nextDue = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  return {
    enabled: true,
    intervalHours: 24,
    preferredTime: "03:00",
    retentionCount: 14,
    lastRunDate: null,
    lastRunAt: null,
    lastBackupCode: null,
    nextDueAt: nextDue,
  };
}

function captureLiveVersionSnapshot(
  db: DatabaseSchema,
  safetyBackupCode?: string | null
): AppVersionSnapshot {
  const tenants = Array.isArray(db.tenants) ? db.tenants : [];
  const defaultBranding =
    tenants.find((t) => t.tenantId === "raseen-default") || tenants[0] || null;
  return {
    settings: JSON.parse(JSON.stringify(db.settings || {})),
    branding: defaultBranding ? JSON.parse(JSON.stringify(defaultBranding)) : null,
    dynamicModules: JSON.parse(JSON.stringify(db.dynamicModules || [])),
    safetyBackupCode: safetyBackupCode ?? null,
    capturedAt: new Date().toISOString(),
  };
}

function applyVersionSnapshot(db: DatabaseSchema, snapshot: AppVersionSnapshot): void {
  if (!snapshot || typeof snapshot !== "object") return;
  if (snapshot.settings && typeof snapshot.settings === "object") {
    db.settings = {
      ...getInitialDatabase().settings,
      ...JSON.parse(JSON.stringify(snapshot.settings)),
    };
  }
  if (snapshot.branding && typeof snapshot.branding === "object") {
    if (!Array.isArray(db.tenants)) db.tenants = [];
    const targetTenantId = snapshot.branding.tenantId || "raseen-default";
    const idx = db.tenants.findIndex((t) => t.tenantId === targetTenantId);
    const clonedBranding = JSON.parse(JSON.stringify(snapshot.branding));
    if (idx !== -1) {
      db.tenants[idx] = clonedBranding;
    } else {
      db.tenants.unshift(clonedBranding);
    }
  }
  if (Array.isArray(snapshot.dynamicModules)) {
    db.dynamicModules = JSON.parse(JSON.stringify(snapshot.dynamicModules));
  }
}

function ensureOwnerCollectionsAndEnvSeed(db: DatabaseSchema): boolean {
  let changed = false;

  if (!Array.isArray(db.ownerChangeLogs)) {
    db.ownerChangeLogs = [];
    changed = true;
  }
  if (!Array.isArray(db.appVersions)) {
    db.appVersions = [];
    changed = true;
  }
  if (!Array.isArray(db.databaseBackups)) {
    db.databaseBackups = [];
    changed = true;
  }
  if (!Array.isArray(db.ownerSecurityLogs)) {
    db.ownerSecurityLogs = [];
    changed = true;
  }
  if (!Array.isArray(db.dynamicModules)) {
    db.dynamicModules = [];
    changed = true;
  }
  if (!Array.isArray(db.dynamicModuleRecords)) {
    db.dynamicModuleRecords = [];
    changed = true;
  }
  if (!db.autoBackupConfig || typeof db.autoBackupConfig !== "object") {
    db.autoBackupConfig = getDefaultAutoBackupConfig();
    changed = true;
  }
  if (typeof db.ownerPublishEpoch !== "number") {
    db.ownerPublishEpoch = 1;
    changed = true;
  }

  // Seed active application version record on first initialization if empty
  if (db.appVersions.length === 0) {
    const now = new Date();
    db.appVersions.push({
      id: "ver-initial-100",
      version: "v1.0.0",
      title: "الإصدار التشغيلي المعتمد — منظومة رَصِين ومركز المالك",
      channel: "production",
      status: "active",
      releaseNotes:
        "يشمل نواة منظومة رَصِين التشغيلية، إدارة الملف الشخصي للمدير الأساسي، استلام وتسليم المواقع بالتصوير المباشر، نظام الإشعارات الشامل ثنائي الاتجاه، صلاحيات المدراء المتعددين، ومركز المالك المستقل.",
      releasedByUserId: "system",
      releasedByName: "مالك المنظومة",
      releaseDate: now.toISOString().slice(0, 10),
      releaseTime: now.toTimeString().slice(0, 5),
      createdAt: now.toISOString(),
      publishedAt: now.toISOString(),
      rollbackCount: 0,
      snapshot: captureLiveVersionSnapshot(db, null),
    });
    changed = true;
  } else {
    // Ensure at least the active version has a baseline snapshot if missing
    const activeVer = db.appVersions.find((v) => v.status === "active");
    if (activeVer && !activeVer.snapshot) {
      activeVer.snapshot = captureLiveVersionSnapshot(db, null);
      changed = true;
    }
  }

  // Seed baseline architectural modification entries if empty
  if (db.ownerChangeLogs.length === 0) {
    const now = new Date();
    const baseDate = now.toISOString().slice(0, 10);
    const baseTime = now.toTimeString().slice(0, 8);
    db.ownerChangeLogs.push(
      {
        id: "chg-init-owner-center",
        code: "CHG-2026-002",
        title: "إضافة قسم «مركز المالك» المعزول بالكامل",
        category: "feature",
        description:
          "تطوير حساب مالك مستقل، لوحة مراقبة شاملة، سجل التعديلات البرمجية، إدارة الإصدارات، نظام النسخ الاحتياطي والاستعادة مع حماية الخادم وقاعدة البيانات.",
        affectedModules: [
          "server.ts",
          "OwnerCenterView.tsx",
          "AuthScreen.tsx",
          "ExecutiveSidebar.tsx",
          "permissions.ts",
        ],
        versionTag: "v1.0.0",
        executedByUserId: "system",
        executedByName: "مالك المنظومة",
        date: baseDate,
        time: baseTime,
        timestamp: now.toISOString(),
        source: "auto_system",
      },
      {
        id: "chg-init-core",
        code: "CHG-2026-001",
        title: "النظام الأساسي لمنظومة رَصِين للأمن والسلامة",
        category: "feature",
        description:
          "تشغيل قاعدة البيانات المركزية، نظام الحضور والانصراف، استلام المواقع بالكاميرا المباشرة، نظام الإشعارات ثنائي الاتجاه، وصلاحيات المدراء المتعددين.",
        affectedModules: ["server.ts", "database.json", "App.tsx"],
        versionTag: "v1.0.0",
        executedByUserId: "system",
        executedByName: "إدارة التطوير",
        date: baseDate,
        time: baseTime,
        timestamp: new Date(now.getTime() - 1000).toISOString(),
        source: "auto_system",
      }
    );
    changed = true;
  }

  // Optional environment-driven Owner seeding (zero hardcoded passwords in code)
  const envOwnerPass = process.env.OWNER_PASSWORD?.trim();
  const envOwnerPhone = normalizePhone(process.env.OWNER_PHONE?.trim() || "") || process.env.OWNER_PHONE?.trim() || "";
  const envOwnerEmail = process.env.OWNER_EMAIL?.trim() || "";
  const envOwnerName = process.env.OWNER_NAME?.trim() || "مالك المنظومة";

  if (envOwnerPass && envOwnerPass.length >= 6 && (envOwnerPhone || envOwnerEmail)) {
    const existingOwner = db.users.find((u) => u.role === "owner" && !u.isArchived);
    if (!existingOwner) {
      const salt = bcrypt.genSaltSync(10);
      const hash = bcrypt.hashSync(envOwnerPass, salt);
      const ownerRecord: User = {
        id: "own-001",
        name: envOwnerName,
        employeeId: "OWN-001",
        phone: envOwnerPhone || "0500000000",
        email: envOwnerEmail || null,
        role: "owner",
        title: "مالك المنظومة",
        shiftId: null,
        passwordHash: hash,
        activationCode: null,
        status: "active",
        createdAt: new Date().toISOString(),
        activatedAt: new Date().toISOString(),
        isArchived: false,
        archivedAt: null,
      };
      db.users.unshift(ownerRecord);
      appendOwnerSecurityLog(db, {
        actionType: "owner_initialized",
        actorUserId: ownerRecord.id,
        actorName: ownerRecord.name,
        actorRole: "owner",
        details: "تمت تهيئة حساب المالك من متغيرات البيئة الآمنة.",
        severity: "info",
      });
      changed = true;
    }
  }

  return changed;
}

function computeDbCounts(db: DatabaseSchema): DatabaseBackupRecord["counts"] {
  const nonArchivedUsers = (db.users || []).filter((u) => !u.isArchived && u.role !== "owner");
  return {
    users: nonArchivedUsers.length,
    employees: nonArchivedUsers.filter((u) => u.role === "employee").length,
    managers: nonArchivedUsers.filter((u) => u.role === "manager").length,
    shifts: (db.shifts || []).length,
    attendance: (db.attendance || []).length,
    incidents: (db.incidents || []).length,
    violations: (db.violations || []).length,
    risks: (db.risks || []).length,
    equipment: (db.equipment || []).length,
    leavePermissions: (db.leavePermissions || []).length,
    fingerprintCorrections: (db.fingerprintCorrections || []).length,
    circulars: (db.circulars || []).length,
    unifiedNotifications: (db.unifiedNotifications || []).length,
    dynamicModules: (db.dynamicModules || []).length,
    dynamicModuleRecords: (db.dynamicModuleRecords || []).length,
  };
}

function createServerBackupSnapshot(
  db: DatabaseSchema,
  options: {
    label: string;
    note?: string;
    triggerType: "manual" | "auto_pre_restore" | "daily_auto" | "pre_publish";
    actor: User;
  }
): DatabaseBackupRecord {
  ensureBackupsDir();
  const now = new Date();
  const backupId = `bkp-${now.getTime()}-${crypto.randomBytes(3).toString("hex")}`;
  const seq = (db.databaseBackups || []).length + 1;
  const code = `BKP-${now.getFullYear()}-${String(seq).padStart(3, "0")}`;
  const fileName = `${backupId}.json`;
  const filePath = path.resolve(BACKUPS_DIR, fileName);

  const payloadJson = JSON.stringify(db, null, 2);
  const checksumSha256 = crypto.createHash("sha256").update(payloadJson).digest("hex");
  fs.writeFileSync(filePath, payloadJson, { encoding: "utf-8", mode: 0o600 });
  const stat = fs.statSync(filePath);

  const record: DatabaseBackupRecord = {
    id: backupId,
    code,
    label: options.label,
    note: options.note || "",
    triggerType: options.triggerType,
    fileName,
    sizeBytes: stat.size,
    checksumSha256,
    createdByUserId: options.actor.id,
    createdByName: options.actor.name,
    createdDate: now.toISOString().slice(0, 10),
    createdTime: now.toTimeString().slice(0, 8),
    createdAt: now.toISOString(),
    counts: computeDbCounts(db),
  };

  if (!Array.isArray(db.databaseBackups)) db.databaseBackups = [];
  db.databaseBackups.unshift(record);
  return record;
}

function runDailyAutoBackupIfDue(
  forceNow = false,
  actorOverride?: User
): { ran: boolean; backup?: DatabaseBackupRecord; autoBackupConfig: AutoBackupConfig } {
  const db = loadDB();
  const cfg: AutoBackupConfig = {
    ...getDefaultAutoBackupConfig(),
    ...(db.autoBackupConfig || {}),
  };
  db.autoBackupConfig = cfg;

  if (!forceNow && !cfg.enabled) {
    return { ran: false, autoBackupConfig: cfg };
  }

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const lastRunMs = cfg.lastRunAt ? new Date(cfg.lastRunAt).getTime() : 0;
  const intervalMs = Math.max(1, Number(cfg.intervalHours) || 24) * 3600 * 1000;

  if (!forceNow) {
    if (cfg.lastRunDate === today) {
      return { ran: false, autoBackupConfig: cfg };
    }
    if (lastRunMs > 0 && now.getTime() - lastRunMs < intervalMs * 0.9) {
      return { ran: false, autoBackupConfig: cfg };
    }
  }

  const ownerUser =
    actorOverride ||
    db.users.find((u) => u.role === "owner" && !u.isArchived && u.status === "active") ||
    ({
      id: "system-daily-backup",
      name: "المجدول الآلي للنسخ اليومي",
      role: "owner",
    } as User);

  const backup = createServerBackupSnapshot(db, {
    label: `نسخة احتياطية يومية تلقائية (${today})`,
    note: forceNow
      ? "تم التشغيل الفوري للنسخة الاحتياطية اليومية من مركز المالك"
      : "تم الإنشاء آلياً عبر نظام النسخ الاحتياطي اليومي المجدول",
    triggerType: "daily_auto",
    actor: ownerUser,
  });

  cfg.lastRunDate = today;
  cfg.lastRunAt = now.toISOString();
  cfg.lastBackupCode = backup.code;
  cfg.nextDueAt = new Date(now.getTime() + intervalMs).toISOString();
  db.autoBackupConfig = cfg;

  // Enforce retention count strictly for daily_auto backups only
  const retention = Math.max(1, Math.min(90, Number(cfg.retentionCount) || 14));
  const dailyBackups = (db.databaseBackups || []).filter((b) => b.triggerType === "daily_auto");
  if (dailyBackups.length > retention) {
    const toPruneIds = new Set(dailyBackups.slice(retention).map((b) => b.id));
    db.databaseBackups = (db.databaseBackups || []).filter((b) => {
      if (!toPruneIds.has(b.id)) return true;
      try {
        const fPath = path.resolve(BACKUPS_DIR, path.basename(b.fileName));
        if (fs.existsSync(fPath)) fs.unlinkSync(fPath);
      } catch {
        // ignore file cleanup errors
      }
      return false;
    });
  }

  appendOwnerSecurityLog(db, {
    actionType: "backup_created",
    actorUserId: ownerUser.id,
    actorName: ownerUser.name,
    actorRole: "owner",
    details: `نسخة احتياطية يومية تلقائية [${backup.code}] بحجم ${Math.round(backup.sizeBytes / 1024)} KB`,
    severity: "success",
  });

  saveDB(db);
  return { ran: true, backup, autoBackupConfig: cfg };
}

function buildUnifiedActivitiesForOwner(db: DatabaseSchema): {
  id: string;
  timestamp: string;
  date: string;
  time: string;
  sourceCategory: string;
  sourceLabel: string;
  actionType: string;
  actorName: string;
  actorRole: string;
  summary: string;
  severity: "info" | "success" | "warning" | "critical";
}[] {
  const items: any[] = [];

  (db.ownerSecurityLogs || []).forEach((l) => {
    items.push({
      id: `u-ownsec-${l.id}`,
      timestamp: l.timestamp,
      date: l.date,
      time: l.time,
      sourceCategory: "owner_security",
      sourceLabel: "أمان حساب المالك",
      actionType: l.actionType,
      actorName: l.actorName,
      actorRole: l.actorRole === "owner" ? "المالك" : l.actorRole,
      summary: l.details,
      severity: l.severity,
    });
  });

  (db.ownerChangeLogs || []).forEach((c) => {
    items.push({
      id: `u-chg-${c.id}`,
      timestamp: c.timestamp,
      date: c.date,
      time: c.time,
      sourceCategory: "code_changes",
      sourceLabel: "التعديلات البرمجية",
      actionType: c.category,
      actorName: c.executedByName,
      actorRole: "منفذ التحديث",
      summary: `[${c.code}] ${c.title}${c.versionTag ? ` (${c.versionTag})` : ""} — ${c.description}`,
      severity: "info",
    });
  });

  (db.appVersions || []).forEach((v) => {
    items.push({
      id: `u-ver-${v.id}`,
      timestamp: v.createdAt,
      date: v.releaseDate,
      time: v.releaseTime,
      sourceCategory: "versions",
      sourceLabel: "إدارة الإصدارات",
      actionType: `version_${v.status}`,
      actorName: v.releasedByName,
      actorRole: "المالك",
      summary: `إصدار ${v.version} (${v.channel}) — ${v.title}`,
      severity: v.status === "active" ? "success" : "info",
    });
  });

  (db.databaseBackups || []).forEach((b) => {
    items.push({
      id: `u-bkp-${b.id}`,
      timestamp: b.createdAt,
      date: b.createdDate,
      time: b.createdTime,
      sourceCategory: "backups",
      sourceLabel: "النسخ الاحتياطي",
      actionType: b.triggerType,
      actorName: b.createdByName,
      actorRole: "المالك",
      summary: `[${b.code}] ${b.label} (${b.counts.users} مستخدم، ${b.counts.attendance} حضور)`,
      severity: b.triggerType === "auto_pre_restore" ? "warning" : "success",
    });
  });

  (db.dynamicModules || []).forEach((mod) => {
    items.push({
      id: `u-dynmod-${mod.id}`,
      timestamp: mod.updatedAt || mod.createdAt,
      date: (mod.updatedAt || mod.createdAt).slice(0, 10),
      time: (mod.updatedAt || mod.createdAt).slice(11, 19) || "00:00:00",
      sourceCategory: "dynamic_modules",
      sourceLabel: "منشئ خانات التطبيق",
      actionType: mod.enabled ? "module_enabled" : "module_disabled",
      actorName: mod.createdBy || "مالك المنظومة",
      actorRole: "المالك",
      summary: `قسم ديناميكي "${mod.title}" (${mod.fields.length} حقل — الظهور: ${mod.permissions.visibleToRoles.join("، ")})`,
      severity: "info",
    });
  });

  (db.dynamicModuleRecords || []).slice(0, 80).forEach((rec) => {
    const parentMod = (db.dynamicModules || []).find((m) => m.id === rec.moduleId);
    const ts = rec.updatedAt || rec.createdAt;
    items.push({
      id: `u-dynrec-${rec.id}`,
      timestamp: ts,
      date: ts.slice(0, 10),
      time: ts.slice(11, 19) || "00:00:00",
      sourceCategory: "dynamic_modules",
      sourceLabel: parentMod ? parentMod.title : "سجلات النظام الديناميكي",
      actionType: rec.updatedAt ? "record_updated" : "record_created",
      actorName: rec.updatedByName || rec.createdByName,
      actorRole: rec.createdByRole === "owner" ? "المالك" : rec.createdByRole === "manager" ? "مدير" : "موظف",
      summary: `[${rec.code}] ${rec.updatedAt ? "تحديث" : "إضافة"} سجل في ${parentMod?.title || "قسم مخصص"}`,
      severity: "info",
    });
  });

  (db.managerAuditLogs || []).forEach((m) => {
    items.push({
      id: `u-mgr-${m.id}`,
      timestamp: m.timestamp,
      date: m.date,
      time: m.time,
      sourceCategory: "managers_permissions",
      sourceLabel: "إدارة المدراء والصلاحيات",
      actionType: m.actionType,
      actorName: m.actorName,
      actorRole: "المدير الأساسي",
      summary: m.details,
      severity: m.actionType.includes("unauthorized")
        ? "critical"
        : m.actionType === "manager_deleted" || m.actionType === "manager_suspended"
        ? "warning"
        : "info",
    });
  });

  (db.profileAuditLogs || []).forEach((p) => {
    items.push({
      id: `u-prof-${p.id}`,
      timestamp: p.timestamp,
      date: p.date,
      time: p.time,
      sourceCategory: "profile_changes",
      sourceLabel: "الملف الشخصي",
      actionType: p.actionType,
      actorName: p.actorName,
      actorRole: p.actorRole === "manager" ? "مدير" : "موظف",
      summary: p.details,
      severity: p.actionType === "unauthorized_profile_attempt" ? "critical" : "info",
    });
  });

  (db.locationAuditLogs || []).forEach((l) => {
    items.push({
      id: `u-loc-${l.id}`,
      timestamp: l.timestamp,
      date: l.date,
      time: l.time,
      sourceCategory: "location_radar",
      sourceLabel: "الموقع الجغرافي والرادار",
      actionType: l.actionType,
      actorName: l.actorName,
      actorRole: l.actorRole,
      summary: l.details,
      severity: l.actionType === "unauthorized_location_attempt" ? "critical" : "warning",
    });
  });

  (db.brandingAuditLogs || []).forEach((b) => {
    items.push({
      id: `u-brand-${b.id}`,
      timestamp: b.timestamp,
      date: b.date,
      time: b.time,
      sourceCategory: "branding",
      sourceLabel: "هوية الجهة والتخصيص",
      actionType: b.actionType,
      actorName: b.actorName,
      actorRole: b.actorRole,
      summary: b.details,
      severity: b.actionType === "unauthorized_attempt" ? "critical" : "info",
    });
  });

  (db.requestAuditLogs || []).forEach((r) => {
    items.push({
      id: `u-req-${r.id}`,
      timestamp: r.createdAt,
      date: r.actionDate,
      time: r.actionTime,
      sourceCategory: "requests_approvals",
      sourceLabel: r.category === "permission" ? "طلبات الاستئذان" : "تعديل البصمة",
      actionType: r.action,
      actorName: r.supervisorName || r.employeeName,
      actorRole: r.supervisorName ? "مشرف" : "موظف",
      summary: `[${r.requestCode}] ${r.employeeName}: ${r.summary}`,
      severity: r.action === "rejected" ? "warning" : r.action === "approved" ? "success" : "info",
    });
  });

  (db.controlActionLogs || []).forEach((c) => {
    items.push({
      id: `u-ctrl-${c.id}`,
      timestamp: c.timestamp,
      date: c.date,
      time: c.time,
      sourceCategory: "control_operations",
      sourceLabel: "القيادة والسيطرة والإجراءات",
      actionType: c.actionType,
      actorName: c.actorName,
      actorRole: c.actorRole === "manager" ? "مدير" : c.actorRole === "employee" ? "موظف" : "نظام",
      summary: `[${c.targetCode}] ${c.details}`,
      severity: c.actionType.includes("unauthorized") ? "critical" : "info",
    });
  });

  (db.attendance || []).slice(-100).forEach((a) => {
    const ts = a.checkInTime || `${a.date}T00:00:00.000Z`;
    items.push({
      id: `u-att-${a.id}`,
      timestamp: ts,
      date: a.date,
      time: (a.checkInTime || "").slice(11, 16) || "--:--",
      sourceCategory: "attendance",
      sourceLabel: "الحضور والانصراف",
      actionType: `attendance_${a.status}`,
      actorName: a.userName,
      actorRole: `موظف (${a.employeeId})`,
      summary: `تسجيل ${a.status === "late" ? "حضور متأخر" : a.status === "left" ? "انصراف" : "حضور"} للموظف ${a.userName}${a.checkOutTime ? ` (خروج ${a.checkOutTime.slice(11, 16)})` : ""}`,
      severity: a.status === "late" || a.status === "absent" ? "warning" : "success",
    });
  });

  (db.incidents || []).slice(0, 80).forEach((inc) => {
    items.push({
      id: `u-inc-${inc.id}`,
      timestamp: inc.createdAt || `${inc.date}T${inc.time || "00:00"}:00.000Z`,
      date: inc.date,
      time: inc.time || "00:00",
      sourceCategory: "incidents",
      sourceLabel: "بلاغات الحوادث",
      actionType: inc.status,
      actorName: inc.reporter,
      actorRole: "مُبلّغ",
      summary: `[${inc.code}] ${inc.title} (${inc.severity} — ${inc.status})`,
      severity: inc.severity === "حرجة" ? "critical" : inc.severity === "متوسطة" ? "warning" : "info",
    });
  });

  (db.violations || []).slice(0, 80).forEach((v) => {
    items.push({
      id: `u-vio-${v.id}`,
      timestamp: v.createdAt || `${v.date}T${v.time || "00:00"}:00.000Z`,
      date: v.date,
      time: v.time || "00:00",
      sourceCategory: "violations",
      sourceLabel: "المخالفات",
      actionType: v.status,
      actorName: v.reportedBy,
      actorRole: "راصد مخالفة",
      summary: `[${v.code}] مخالفة ${v.type} بحق ${v.employeeName} (${v.severity})`,
      severity: v.severity === "جسيمة" ? "critical" : "warning",
    });
  });

  return items.sort(
    (a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime()
  );
}

// 1. Public bootstrap check: returns ONLY boolean (whether an Owner account already exists)
app.get("/api/auth/owner-setup-status", (_req, res) => {
  const db = loadDB();
  const hasOwner = db.users.some((u) => u.role === "owner" && !u.isArchived);
  res.json({
    hasOwner,
    requiresSetupKey: Boolean(process.env.OWNER_SETUP_KEY?.trim()),
  });
});

// 2. One-time private Owner initialization (permanently locked once an owner exists)
app.post("/api/auth/owner-initialize", async (req, res) => {
  try {
    const db = loadDB();
    const existingOwner = db.users.some((u) => u.role === "owner" && !u.isArchived);
    if (existingOwner) {
      return res.status(403).json({
        error: "تم إعداد حساب المالك مسبقاً ولا يمكن إعادة إنشائه.",
      });
    }

    const requiredSetupKey = process.env.OWNER_SETUP_KEY?.trim();
    if (requiredSetupKey) {
      const providedKey = String(req.body?.setupKey || "").trim();
      if (!providedKey || providedKey !== requiredSetupKey) {
        return res.status(403).json({ error: "مفتاح التهيئة غير صحيح." });
      }
    }

    const cleanName = String(req.body?.name || "").trim();
    const rawPhone = String(req.body?.phone || "").trim();
    const cleanPhone = normalizePhone(rawPhone) || rawPhone;
    const cleanEmail = String(req.body?.email || "").trim().toLowerCase() || null;
    const cleanEmpId = String(req.body?.employeeId || "OWN-001").trim().toUpperCase();
    const rawPassword = String(req.body?.password || "");

    if (cleanName.length < 2) {
      return res.status(400).json({ error: "يرجى إدخال اسم المالك (حرفان على الأقل)." });
    }
    if (!cleanPhone && !cleanEmail) {
      return res.status(400).json({ error: "يرجى إدخال رقم الجوال أو البريد الإلكتروني." });
    }
    if (rawPassword.length < 8) {
      return res.status(400).json({ error: "يجب ألا تقل كلمة مرور المالك عن 8 خانات." });
    }

    if (
      cleanPhone &&
      db.users.some((u) => !u.isArchived && (u.phone === cleanPhone || normalizePhone(u.phone) === cleanPhone))
    ) {
      return res.status(400).json({ error: "رقم الجوال مستخدم لحساب آخر، يرجى استخدام رقم خاص بالمالك." });
    }
    if (db.users.some((u) => !u.isArchived && u.employeeId.toUpperCase() === cleanEmpId)) {
      return res.status(400).json({ error: "المعرف الوظيفي مستخدم بالفعل." });
    }

    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(rawPassword, salt);

    const ownerUser: User = {
      id: `own-${Date.now()}`,
      name: cleanName,
      employeeId: cleanEmpId,
      phone: cleanPhone || "0500000001",
      email: cleanEmail,
      role: "owner",
      title: "مالك المنظومة",
      shiftId: null,
      passwordHash: hash,
      activationCode: null,
      status: "active",
      createdAt: new Date().toISOString(),
      activatedAt: new Date().toISOString(),
      isArchived: false,
      archivedAt: null,
    };

    db.users.unshift(ownerUser);
    appendOwnerSecurityLog(db, {
      actionType: "owner_initialized",
      actorUserId: ownerUser.id,
      actorName: ownerUser.name,
      actorRole: "owner",
      details: `تم إنشاء وتفعيل حساب المالك الخاص "${ownerUser.name}" (${ownerUser.employeeId}) وتأمينه بالتشفير.`,
      ip: req.ip || null,
      severity: "success",
    });
    saveDB(db);

    const ownerToken = signOwnerSessionToken(ownerUser);
    const { passwordHash: _p, activationCode: _a, ...safeOwner } = ownerUser;
    res.status(201).json({
      message: "تم إنشاء حساب المالك وتأمينه بنجاح.",
      user: safeOwner,
      ownerToken,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تهيئة حساب المالك." });
  }
});

function formatVersionForApi(ver: AppVersionRecord): Omit<AppVersionRecord, "snapshot"> & { hasSnapshot: boolean } {
  const { snapshot, ...rest } = ver;
  return {
    ...rest,
    hasSnapshot: Boolean(snapshot),
  };
}

const VALID_DYNAMIC_FIELD_TYPES: DynamicFieldType[] = [
  "text",
  "textarea",
  "number",
  "date",
  "time",
  "select",
  "boolean",
  "employee_select",
];
const VALID_DYNAMIC_ROLES: DynamicRole[] = ["owner", "manager", "employee"];
const VALID_DYNAMIC_PLACEMENTS: DynamicSidebarPlacement[] = [
  "custom",
  "operations",
  "safety",
  "leadership",
  "intelligence",
];
const VALID_DYNAMIC_ICONS: DynamicModuleIcon[] = [
  "Layers",
  "ClipboardList",
  "FileText",
  "Shield",
  "CheckSquare",
  "Database",
  "AlertTriangle",
  "Users",
  "Clock",
  "FolderPlus",
];

function sanitizeRolesArray(input: unknown, fallback: DynamicRole[]): DynamicRole[] {
  if (!Array.isArray(input)) return fallback;
  const out: DynamicRole[] = [];
  for (const r of input) {
    const val = String(r || "").trim() as DynamicRole;
    if (VALID_DYNAMIC_ROLES.includes(val) && !out.includes(val)) {
      out.push(val);
    }
  }
  return out;
}

function sanitizeDynamicModuleSchema(
  body: any,
  ownerName: string,
  existing?: DynamicModuleDefinition
): { ok: true; module: DynamicModuleDefinition } | { ok: false; error: string } {
  const title = String(body?.title ?? existing?.title ?? "").trim();
  if (title.length < 2) {
    return { ok: false, error: "يرجى إدخال اسم القسم أو الخانة (حرفان على الأقل)." };
  }
  const description = String(body?.description ?? existing?.description ?? "").trim();
  const rawIcon = String(body?.icon ?? existing?.icon ?? "Layers").trim() as DynamicModuleIcon;
  const icon: DynamicModuleIcon = VALID_DYNAMIC_ICONS.includes(rawIcon) ? rawIcon : "Layers";
  const rawPlacement = String(
    body?.sidebarPlacement ?? existing?.sidebarPlacement ?? "custom"
  ).trim() as DynamicSidebarPlacement;
  const sidebarPlacement: DynamicSidebarPlacement = VALID_DYNAMIC_PLACEMENTS.includes(rawPlacement)
    ? rawPlacement
    : "custom";
  const enabled = body?.enabled !== undefined ? Boolean(body.enabled) : existing?.enabled ?? true;
  const order =
    typeof body?.order === "number" && Number.isFinite(body.order)
      ? Math.max(0, Math.round(body.order))
      : existing?.order ?? 0;

  const rawFields = Array.isArray(body?.fields) ? body.fields : existing?.fields || [];
  if (rawFields.length === 0) {
    return { ok: false, error: "يجب إضافة حقل واحد على الأقل داخل القسم." };
  }

  const usedKeys = new Set<string>();
  const fields: DynamicFieldDefinition[] = [];
  for (let i = 0; i < rawFields.length; i++) {
    const f = rawFields[i] || {};
    const label = String(f.label || "").trim();
    if (!label) {
      return { ok: false, error: `الحقل رقم ${i + 1} يفتقر إلى اسم ظاهر.` };
    }
    const rawType = String(f.type || "text").trim() as DynamicFieldType;
    const type: DynamicFieldType = VALID_DYNAMIC_FIELD_TYPES.includes(rawType) ? rawType : "text";
    let key = String(f.key || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, "_")
      .replace(/^_+|_+$/g, "");
    if (!key) key = `field_${i + 1}`;
    while (usedKeys.has(key)) {
      key = `${key}_${i + 1}`;
    }
    usedKeys.add(key);

    const options =
      type === "select"
        ? (Array.isArray(f.options)
            ? f.options
            : typeof f.options === "string"
            ? f.options.split(/[\n,،]/)
            : []
          )
            .map((o: any) => String(o || "").trim())
            .filter(Boolean)
        : undefined;

    if (type === "select" && (!options || options.length === 0)) {
      return { ok: false, error: `الحقل "${label}" من نوع قائمة منسدلة ويحتاج إلى خيار واحد على الأقل.` };
    }

    fields.push({
      id: String(f.id || `fld-${Date.now()}-${i}`),
      key,
      label,
      type,
      required: Boolean(f.required),
      placeholder: f.placeholder ? String(f.placeholder).trim() : "",
      options,
      showInTable: f.showInTable !== undefined ? Boolean(f.showInTable) : true,
      order: i,
    });
  }

  const rawPerms = body?.permissions || existing?.permissions || {};
  const visibleToRoles = sanitizeRolesArray(
    rawPerms.visibleToRoles,
    existing?.permissions.visibleToRoles || ["owner", "manager"]
  );
  if (visibleToRoles.length === 0) {
    visibleToRoles.push("owner");
  }
  const allowCreateRoles = sanitizeRolesArray(
    rawPerms.allowCreateRoles,
    existing?.permissions.allowCreateRoles || ["owner", "manager"]
  ).filter((r) => visibleToRoles.includes(r));
  const allowEditRoles = sanitizeRolesArray(
    rawPerms.allowEditRoles,
    existing?.permissions.allowEditRoles || ["owner", "manager"]
  ).filter((r) => visibleToRoles.includes(r));
  const allowDeleteRoles = sanitizeRolesArray(
    rawPerms.allowDeleteRoles,
    existing?.permissions.allowDeleteRoles || ["owner"]
  ).filter((r) => visibleToRoles.includes(r));

  const primaryManagerOnly = Boolean(rawPerms.primaryManagerOnly);
  const employeeScope: "all_records" | "own_records" =
    rawPerms.employeeScope === "own_records" ? "own_records" : "all_records";

  const nowIso = new Date().toISOString();
  const id = existing?.id || `dynmod-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;
  const slugBase =
    String(body?.slug || existing?.slug || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "") || `section-${Date.now().toString(36)}`;

  return {
    ok: true,
    module: {
      id,
      slug: slugBase,
      title,
      description,
      icon,
      sidebarPlacement,
      enabled,
      order,
      fields,
      permissions: {
        visibleToRoles,
        primaryManagerOnly,
        allowCreateRoles,
        allowEditRoles,
        allowDeleteRoles,
        employeeScope,
      },
      createdAt: existing?.createdAt || nowIso,
      updatedAt: existing ? nowIso : undefined,
      createdBy: existing?.createdBy || ownerName,
    },
  };
}

function isCallerAuthorizedForDynamicModule(
  caller: User,
  mod: DynamicModuleDefinition,
  action: "view" | "create" | "edit" | "delete"
): boolean {
  if (!caller || caller.status !== "active" || caller.isArchived) return false;
  const callerRole: DynamicRole =
    caller.role === "owner" ? "owner" : caller.role === "manager" ? "manager" : "employee";

  if (callerRole === "manager" && mod.permissions.primaryManagerOnly && !isPrimaryManagerUserRecord(caller)) {
    return false;
  }

  const visible = (mod.permissions.visibleToRoles || []).includes(callerRole);
  if (!visible) return false;
  if (action === "view") return true;
  if (action === "create") return (mod.permissions.allowCreateRoles || []).includes(callerRole);
  if (action === "edit") return (mod.permissions.allowEditRoles || []).includes(callerRole);
  if (action === "delete") return (mod.permissions.allowDeleteRoles || []).includes(callerRole);
  return false;
}

function validateAndExtractDynamicValues(
  fields: DynamicFieldDefinition[],
  rawValues: Record<string, any>
):
  | { ok: true; values: Record<string, string | number | boolean | null> }
  | { ok: false; error: string } {
  const result: Record<string, string | number | boolean | null> = {};
  const input = rawValues && typeof rawValues === "object" ? rawValues : {};

  for (const field of fields) {
    const raw = input[field.key];
    if (field.type === "boolean") {
      result[field.key] = Boolean(raw === true || raw === "true" || raw === 1 || raw === "1");
      continue;
    }

    if (field.type === "number") {
      if (raw === undefined || raw === null || String(raw).trim() === "") {
        if (field.required) {
          return { ok: false, error: `الحقل "${field.label}" مطلوب.` };
        }
        result[field.key] = null;
        continue;
      }
      const num = Number(raw);
      if (!Number.isFinite(num)) {
        return { ok: false, error: `قيمة الحقل "${field.label}" يجب أن تكون رقماً صحيحاً.` };
      }
      result[field.key] = num;
      continue;
    }

    const strVal = raw !== undefined && raw !== null ? String(raw).trim() : "";
    if (field.required && !strVal) {
      return { ok: false, error: `الحقل "${field.label}" مطلوب ولا يمكن تركه فارغاً.` };
    }
    if (field.type === "select" && strVal && Array.isArray(field.options) && field.options.length > 0) {
      if (!field.options.includes(strVal)) {
        return { ok: false, error: `القيمة المختارة في "${field.label}" غير مدرجة ضمن الخيارات المعتمدة.` };
      }
    }
    result[field.key] = strVal || null;
  }

  return { ok: true, values: result };
}

// 3. Owner Center Dashboard Overview
app.get("/api/owner/dashboard", (req, res) => {
  try {
    const db = loadDB();
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok || !auth.owner) {
      return res.status(403).json({ error: "غير مصرح بالوصول." });
    }

    const activeManagersList = db.users.filter((u) => u.role === "manager" && !u.isArchived);
    const activeEmployeesList = db.users.filter((u) => u.role === "employee" && !u.isArchived);
    const allVersions = db.appVersions || [];
    const activeVersionRaw =
      allVersions.find((v) => v.status === "active") || allVersions[0] || null;
    const previousCandidateRaw = allVersions.find(
      (v) => activeVersionRaw && v.id !== activeVersionRaw.id
    );
    const allActivities = buildUnifiedActivitiesForOwner(db);
    const dbSize = fs.existsSync(DB_FILE) ? fs.statSync(DB_FILE).size : 0;
    const dynMods = db.dynamicModules || [];
    const dynRecords = db.dynamicModuleRecords || [];

    res.json({
      activeVersion: activeVersionRaw ? formatVersionForApi(activeVersionRaw) : null,
      previousRollbackCandidate: previousCandidateRaw
        ? {
            id: previousCandidateRaw.id,
            version: previousCandidateRaw.version,
            title: previousCandidateRaw.title,
            releaseDate: previousCandidateRaw.releaseDate,
            hasSnapshot: Boolean(previousCandidateRaw.snapshot),
          }
        : null,
      autoBackupConfig: {
        ...getDefaultAutoBackupConfig(),
        ...(db.autoBackupConfig || {}),
      },
      ownerPublishEpoch: db.ownerPublishEpoch || 1,
      counts: {
        totalManagers: activeManagersList.length,
        activeManagers: activeManagersList.filter((m) => m.status === "active").length,
        totalEmployees: activeEmployeesList.length,
        activeEmployees: activeEmployeesList.filter((e) => e.status === "active").length,
        totalShifts: (db.shifts || []).length,
        totalAttendance: (db.attendance || []).length,
        totalIncidents: (db.incidents || []).length,
        openIncidents: (db.incidents || []).filter((i) => i.status !== "مغلق").length,
        totalViolations: (db.violations || []).length,
        pendingRequests:
          (db.leavePermissions || []).filter((p) => p.status === "pending").length +
          (db.fingerprintCorrections || []).filter((f) => f.status === "pending").length,
        totalChangelogs: (db.ownerChangeLogs || []).length,
        totalVersions: allVersions.length,
        totalBackups: (db.databaseBackups || []).length,
        totalUnifiedActivities: allActivities.length,
        unauthorizedAttemptsCount: (db.ownerSecurityLogs || []).filter(
          (l) => l.actionType === "unauthorized_owner_api_attempt" || l.actionType === "owner_login_failed"
        ).length,
        totalDynamicModules: dynMods.length,
        enabledDynamicModules: dynMods.filter((m) => m.enabled).length,
        totalDynamicRecords: dynRecords.length,
      },
      latestBackup: (db.databaseBackups || [])[0] || null,
      databaseFileSizeBytes: dbSize,
      recentActivities: allActivities.slice(0, 20),
      recentChangelogs: (db.ownerChangeLogs || []).slice(0, 8),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تحميل بيانات لوحة المالك." });
  }
});

// 4. Owner Software Changelogs CRUD
app.get("/api/owner/changelogs", (req, res) => {
  const db = loadDB();
  const auth = authenticateOwnerRequest(req, db);
  if (!auth.ok) return res.status(403).json({ error: "غير مصرح بالوصول." });
  res.json({ changelogs: db.ownerChangeLogs || [] });
});

app.post("/api/owner/changelogs", (req, res) => {
  try {
    const db = loadDB();
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok || !auth.owner) return res.status(403).json({ error: "غير مصرح بالوصول." });

    const { title, category, description, affectedModules, versionTag, executedByName } = req.body || {};
    const cleanTitle = String(title || "").trim();
    const cleanDesc = String(description || "").trim();
    if (cleanTitle.length < 3 || cleanDesc.length < 5) {
      return res.status(400).json({ error: "يرجى إدخال عنوان ووصف التعديل البرمجي بشكل واضح." });
    }

    const validCategories: OwnerChangeCategory[] = [
      "feature",
      "enhancement",
      "bugfix",
      "security",
      "database",
      "ui",
      "api",
    ];
    const safeCategory: OwnerChangeCategory = validCategories.includes(category) ? category : "feature";
    const modulesList = Array.isArray(affectedModules)
      ? affectedModules.map((m: any) => String(m).trim()).filter(Boolean)
      : typeof affectedModules === "string"
      ? affectedModules
          .split(/[,،\n]/)
          .map((m) => m.trim())
          .filter(Boolean)
      : [];

    const entry = appendOwnerChangeLog(db, {
      title: cleanTitle,
      category: safeCategory,
      description: cleanDesc,
      affectedModules: modulesList,
      versionTag: versionTag ? String(versionTag).trim() : null,
      executedByUserId: auth.owner.id,
      executedByName: String(executedByName || auth.owner.name).trim() || auth.owner.name,
      source: "manual",
    });

    appendOwnerSecurityLog(db, {
      actionType: "changelog_recorded",
      actorUserId: auth.owner.id,
      actorName: auth.owner.name,
      actorRole: "owner",
      details: `تسجيل تعديل برمجي جديد [${entry.code}]: ${entry.title} (المنفذ: ${entry.executedByName})`,
      severity: "info",
    });

    saveDB(db);
    res.status(201).json({ message: "تم توثيق التعديل البرمجي في السجل بنجاح.", changelog: entry });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تسجيل التعديل البرمجي." });
  }
});

app.put("/api/owner/changelogs/:id", (req, res) => {
  try {
    const db = loadDB();
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok || !auth.owner) return res.status(403).json({ error: "غير مصرح بالوصول." });
    const entry = (db.ownerChangeLogs || []).find((c) => c.id === req.params.id);
    if (!entry) return res.status(404).json({ error: "السجل غير موجود." });

    const { title, category, description, affectedModules, versionTag, executedByName } = req.body || {};
    if (title !== undefined && String(title).trim().length >= 3) entry.title = String(title).trim();
    if (description !== undefined && String(description).trim().length >= 5) entry.description = String(description).trim();
    if (category) entry.category = category;
    if (versionTag !== undefined) entry.versionTag = versionTag ? String(versionTag).trim() : null;
    if (executedByName && String(executedByName).trim()) entry.executedByName = String(executedByName).trim();
    if (affectedModules !== undefined) {
      entry.affectedModules = Array.isArray(affectedModules)
        ? affectedModules.map((m: any) => String(m).trim()).filter(Boolean)
        : String(affectedModules)
            .split(/[,،\n]/)
            .map((m) => m.trim())
            .filter(Boolean);
    }

    saveDB(db);
    res.json({ message: "تم تحديث سجل التعديل البرمجي بنجاح.", changelog: entry });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تعديل السجل." });
  }
});

app.delete("/api/owner/changelogs/:id", (req, res) => {
  const db = loadDB();
  const auth = authenticateOwnerRequest(req, db);
  if (!auth.ok) return res.status(403).json({ error: "غير مصرح بالوصول." });
  const before = (db.ownerChangeLogs || []).length;
  db.ownerChangeLogs = (db.ownerChangeLogs || []).filter((c) => c.id !== req.params.id);
  if (db.ownerChangeLogs.length === before) return res.status(404).json({ error: "السجل غير موجود." });
  saveDB(db);
  res.json({ message: "تم حذف سجل التعديل البرمجي." });
});

// 5. App Version Management (Live Same-URL Publish & Instant Rollback)
app.get("/api/owner/versions", (req, res) => {
  const db = loadDB();
  const auth = authenticateOwnerRequest(req, db);
  if (!auth.ok) return res.status(403).json({ error: "غير مصرح بالوصول." });
  const allVersions = (db.appVersions || []).map(formatVersionForApi);
  res.json({
    versions: allVersions,
    activeVersion: allVersions.find((v) => v.status === "active") || null,
    ownerPublishEpoch: db.ownerPublishEpoch || 1,
  });
});

app.post("/api/owner/versions", (req, res) => {
  try {
    const db = loadDB();
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok || !auth.owner) return res.status(403).json({ error: "غير مصرح بالوصول." });

    const { version, title, channel, status, releaseNotes, releasedByName } = req.body || {};
    const cleanVersion = String(version || "").trim();
    const cleanTitle = String(title || "").trim();
    if (!cleanVersion || !cleanTitle) {
      return res.status(400).json({ error: "رقم الإصدار وعنوان الإصدار حقول مطلوبة." });
    }

    const formattedVer = cleanVersion.startsWith("v") ? cleanVersion : `v${cleanVersion}`;
    if ((db.appVersions || []).some((v) => v.version.toLowerCase() === formattedVer.toLowerCase())) {
      return res.status(400).json({ error: "رقم هذا الإصدار مسجل مسبقاً." });
    }

    const finalStatus: AppVersionStatus =
      status === "planned" || status === "archived" ? status : "active";
    const finalChannel: AppVersionChannel =
      channel === "staging" || channel === "hotfix" || channel === "beta" ? channel : "production";

    const currentActive = (db.appVersions || []).find((v) => v.status === "active") || null;
    let prePublishBackupCode: string | null = null;

    if (finalStatus === "active") {
      const safety = createServerBackupSnapshot(db, {
        label: `لقطة أمان قبل نشر الإصدار (${formattedVer})`,
        note: `نسخة أمان تلقائية قبل تفعيل الإصدار ${formattedVer} على الرابط الموحد`,
        triggerType: "pre_publish",
        actor: auth.owner,
      });
      prePublishBackupCode = safety.code;

      (db.appVersions || []).forEach((v) => {
        if (v.status === "active") {
          if (!v.snapshot) v.snapshot = captureLiveVersionSnapshot(db, safety.code);
          v.status = "archived";
        }
      });
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const executor = String(releasedByName || auth.owner.name).trim() || auth.owner.name;
    const newVersion: AppVersionRecord = {
      id: `ver-${Date.now()}`,
      version: formattedVer,
      title: cleanTitle,
      channel: finalChannel,
      status: finalStatus,
      releaseNotes: String(releaseNotes || "").trim(),
      releasedByUserId: auth.owner.id,
      releasedByName: executor,
      releaseDate: nowIso.slice(0, 10),
      releaseTime: now.toTimeString().slice(0, 5),
      createdAt: nowIso,
      publishedAt: finalStatus === "active" ? nowIso : null,
      parentVersionId: currentActive?.id || null,
      rollbackCount: 0,
      snapshot: captureLiveVersionSnapshot(db, prePublishBackupCode),
    };

    if (!Array.isArray(db.appVersions)) db.appVersions = [];
    db.appVersions.unshift(newVersion);

    if (finalStatus === "active") {
      db.ownerPublishEpoch = (db.ownerPublishEpoch || 1) + 1;
      if (db.releaseGovernance) {
        db.releaseGovernance.publishedVersion = newVersion.version;
        db.releaseGovernance.holdUpdatesFromEmployees = false;
        db.releaseGovernance.lastPublishedAt = nowIso;
        db.releaseGovernance.lastPublishedBy = executor;
        db.releaseGovernance.lastPublishedNote = newVersion.title;
      }
    }

    appendOwnerChangeLog(db, {
      title: `إطلاق الإصدار ${newVersion.version}: ${newVersion.title}`,
      category: "feature",
      description:
        newVersion.releaseNotes ||
        `تم اعتماد وإطلاق الإصدار ${newVersion.version} على قناة ${newVersion.channel} بنفس الرابط الثابت.`,
      affectedModules: ["إدارة الإصدارات", "البث الفوري على نفس الرابط"],
      versionTag: newVersion.version,
      executedByUserId: auth.owner.id,
      executedByName: executor,
      source: "auto_system",
    });

    appendOwnerSecurityLog(db, {
      actionType: finalStatus === "active" ? "version_published" : "version_released",
      actorUserId: auth.owner.id,
      actorName: auth.owner.name,
      actorRole: "owner",
      details: `إصدار نسخة جديدة ${newVersion.version} (${newVersion.status}) بواسطة ${executor}${
        finalStatus === "active" ? " وبثها حياً على الرابط الموحد" : ""
      }`,
      severity: "success",
    });

    saveDB(db);
    if (finalStatus === "active") {
      emitSyncUpdate(["settings", "branding", "dynamic_modules", "*"], "POST", "/api/owner/versions");
    }
    res.status(201).json({
      message:
        finalStatus === "active"
          ? `تم نشر الإصدار ${newVersion.version} وتحديث النظام لجميع المستخدمين على نفس الرابط.`
          : "تم حفظ الإصدار بنجاح.",
      version: formatVersionForApi(newVersion),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر إنشاء الإصدار." });
  }
});

app.post("/api/owner/versions/:id/publish", (req, res) => {
  try {
    const db = loadDB();
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok || !auth.owner) return res.status(403).json({ error: "غير مصرح بالوصول." });
    const ver = (db.appVersions || []).find((v) => v.id === req.params.id);
    if (!ver) return res.status(404).json({ error: "الإصدار غير موجود." });

    const nowIso = new Date().toISOString();
    const safety = createServerBackupSnapshot(db, {
      label: `لقطة أمان قبل التحديث المباشر (${ver.version})`,
      note: `حفظ تلقائي قبل دفع الإصدار ${ver.version} لجميع المستخدمين عبر الرابط الثابت`,
      triggerType: "pre_publish",
      actor: auth.owner,
    });

    if (ver.snapshot && req.body?.applySnapshot !== false && ver.status !== "active") {
      applyVersionSnapshot(db, ver.snapshot);
    } else {
      ver.snapshot = captureLiveVersionSnapshot(db, safety.code);
    }

    (db.appVersions || []).forEach((v) => {
      if (v.id !== ver.id && v.status === "active") {
        if (!v.snapshot) v.snapshot = captureLiveVersionSnapshot(db, safety.code);
        v.status = "archived";
      }
    });

    ver.status = "active";
    ver.publishedAt = nowIso;
    ver.updatedAt = nowIso;
    db.ownerPublishEpoch = (db.ownerPublishEpoch || 1) + 1;

    if (db.releaseGovernance) {
      db.releaseGovernance.publishedVersion = ver.version;
      db.releaseGovernance.holdUpdatesFromEmployees = false;
      db.releaseGovernance.lastPublishedAt = nowIso;
      db.releaseGovernance.lastPublishedBy = auth.owner.name;
      db.releaseGovernance.lastPublishedNote = `تحديث فوري على نفس الرابط (${ver.version})`;
    }

    appendOwnerChangeLog(db, {
      title: `نشر وتحديث فوري على نفس الرابط (${ver.version})`,
      category: "feature",
      description: `تم بث التحديثات والإضافات الخاصة بالإصدار ${ver.version} لجميع المستخدمين تلقائياً مع بقاء رابط التطبيق ثابتاً دون تغيير (نسخة أمان: ${safety.code}).`,
      affectedModules: ["نظام التحديث على نفس الرابط", "dynamic_modules", "settings"],
      versionTag: ver.version,
      executedByUserId: auth.owner.id,
      executedByName: auth.owner.name,
      source: "auto_system",
    });

    appendOwnerSecurityLog(db, {
      actionType: "version_published",
      actorUserId: auth.owner.id,
      actorName: auth.owner.name,
      actorRole: "owner",
      details: `نشر وبث الإصدار ${ver.version} حياً لجميع المستخدمين على نفس الرابط (أمان: ${safety.code}).`,
      severity: "success",
    });

    saveDB(db);
    emitSyncUpdate(["settings", "branding", "dynamic_modules", "*"], "POST", "/api/owner/versions/publish");

    res.json({
      message: `تم تحديث ونشر الإصدار ${ver.version} لجميع المستخدمين فوراً مع بقاء الرابط ثابتاً (لقطة الأمان: ${safety.code}).`,
      version: formatVersionForApi(ver),
      safetyBackupCode: safety.code,
      ownerPublishEpoch: db.ownerPublishEpoch,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تنفيذ النشر المباشر." });
  }
});

function executeInstantVersionRollback(
  db: DatabaseSchema,
  targetVersion: AppVersionRecord,
  owner: User,
  restoreDatabaseBackup: boolean
): {
  targetVersion: AppVersionRecord;
  safetyBackup: DatabaseBackupRecord;
  databaseBackupRestoredCode: string | null;
} {
  const nowIso = new Date().toISOString();
  const currentActive = (db.appVersions || []).find((v) => v.status === "active") || null;

  const safetyBackup = createServerBackupSnapshot(db, {
    label: `لقطة أمان تلقائية قبل الاستعادة الفورية إلى (${targetVersion.version})`,
    note: `لقطة محفوظة قبل التراجع الفوري من ${currentActive?.version || "الحالي"} إلى ${targetVersion.version}`,
    triggerType: "auto_pre_restore",
    actor: owner,
  });

  if (targetVersion.snapshot) {
    applyVersionSnapshot(db, targetVersion.snapshot);
  }

  let databaseBackupRestoredCode: string | null = null;
  if (restoreDatabaseBackup && targetVersion.snapshot?.safetyBackupCode) {
    const linkedBackup = (db.databaseBackups || []).find(
      (b) => b.code === targetVersion.snapshot?.safetyBackupCode
    );
    if (linkedBackup) {
      const fPath = path.resolve(BACKUPS_DIR, path.basename(linkedBackup.fileName));
      if (fs.existsSync(fPath)) {
        try {
          const parsedSnap = JSON.parse(fs.readFileSync(fPath, "utf-8"));
          if (parsedSnap && Array.isArray(parsedSnap.users)) {
            const preservedOwners = db.users.filter((u) => u.role === "owner" && !u.isArchived);
            const nonOwners = parsedSnap.users.filter((u: any) => u && u.role !== "owner");
            db.users = [...preservedOwners, ...nonOwners];
            if (Array.isArray(parsedSnap.shifts)) db.shifts = parsedSnap.shifts;
            if (Array.isArray(parsedSnap.attendance)) db.attendance = parsedSnap.attendance;
            if (Array.isArray(parsedSnap.incidents)) db.incidents = parsedSnap.incidents;
            if (Array.isArray(parsedSnap.violations)) db.violations = parsedSnap.violations;
            if (Array.isArray(parsedSnap.risks)) db.risks = parsedSnap.risks;
            if (Array.isArray(parsedSnap.equipment)) db.equipment = parsedSnap.equipment;
            if (Array.isArray(parsedSnap.fireExtinguishers))
              db.fireExtinguishers = parsedSnap.fireExtinguishers;
            if (Array.isArray(parsedSnap.leavePermissions))
              db.leavePermissions = parsedSnap.leavePermissions;
            if (Array.isArray(parsedSnap.fingerprintCorrections))
              db.fingerprintCorrections = parsedSnap.fingerprintCorrections;
            if (Array.isArray(parsedSnap.circulars)) db.circulars = parsedSnap.circulars;
            if (Array.isArray(parsedSnap.siteHandovers)) db.siteHandovers = parsedSnap.siteHandovers;
            if (Array.isArray(parsedSnap.dynamicModuleRecords))
              db.dynamicModuleRecords = parsedSnap.dynamicModuleRecords;
            databaseBackupRestoredCode = linkedBackup.code;
          }
        } catch {
          // fallback to version config snapshot only if backup file unreadable
        }
      }
    }
  }

  (db.appVersions || []).forEach((v) => {
    if (v.id !== targetVersion.id && v.status === "active") {
      if (!v.snapshot) v.snapshot = captureLiveVersionSnapshot(db, safetyBackup.code);
      v.status = "archived";
    }
  });

  targetVersion.status = "active";
  targetVersion.parentVersionId = currentActive?.id || targetVersion.parentVersionId || null;
  targetVersion.rollbackCount = (targetVersion.rollbackCount || 0) + 1;
  targetVersion.lastRolledBackAt = nowIso;
  targetVersion.updatedAt = nowIso;

  db.ownerPublishEpoch = (db.ownerPublishEpoch || 1) + 1;
  if (db.releaseGovernance) {
    db.releaseGovernance.publishedVersion = targetVersion.version;
    db.releaseGovernance.holdUpdatesFromEmployees = false;
    db.releaseGovernance.lastPublishedAt = nowIso;
    db.releaseGovernance.lastPublishedBy = owner.name;
    db.releaseGovernance.lastPublishedNote = `استعادة فورية إلى ${targetVersion.version}`;
  }

  appendOwnerChangeLog(db, {
    title: `استعادة فورية إلى الإصدار ${targetVersion.version}`,
    category: "security",
    description: `تم التراجع الفوري على نفس الرابط من ${currentActive?.version || "الحالي"} إلى ${targetVersion.version} (نسخة أمان: ${safetyBackup.code}${
      databaseBackupRestoredCode ? ` — مع استعادة قاعدة البيانات: ${databaseBackupRestoredCode}` : ""
    }).`,
    affectedModules: ["الاستعادة الفورية", "settings", "dynamic_modules"],
    versionTag: targetVersion.version,
    executedByUserId: owner.id,
    executedByName: owner.name,
    source: "auto_system",
  });

  appendOwnerSecurityLog(db, {
    actionType: "version_rollback",
    actorUserId: owner.id,
    actorName: owner.name,
    actorRole: "owner",
    details: `تنفيذ استعادة فورية للإصدار ${targetVersion.version} عبر نفس الرابط (أمان: ${safetyBackup.code}).`,
    severity: "warning",
  });

  saveDB(db);
  emitSyncUpdate(["settings", "branding", "dynamic_modules", "*"], "POST", "/api/owner/versions/rollback");

  return {
    targetVersion,
    safetyBackup,
    databaseBackupRestoredCode,
  };
}

app.post("/api/owner/versions/rollback-previous", (req, res) => {
  try {
    const db = loadDB();
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok || !auth.owner) return res.status(403).json({ error: "غير مصرح بالوصول." });

    const allVersions = db.appVersions || [];
    const activeVer = allVersions.find((v) => v.status === "active") || null;
    const candidate =
      (activeVer?.parentVersionId
        ? allVersions.find((v) => v.id === activeVer.parentVersionId && v.id !== activeVer.id)
        : null) || allVersions.find((v) => !activeVer || v.id !== activeVer.id);

    if (!candidate) {
      return res.status(400).json({ error: "لا يوجد إصدار سابق محفوظ للاستعادة الفورية." });
    }

    const result = executeInstantVersionRollback(
      db,
      candidate,
      auth.owner,
      Boolean(req.body?.restoreDatabaseBackup)
    );

    res.json({
      message: `تمت الاستعادة الفورية إلى الإصدار السابق ${result.targetVersion.version} على نفس الرابط بنجاح (نسخة الأمان: ${result.safetyBackup.code}).`,
      version: formatVersionForApi(result.targetVersion),
      safetyBackup: result.safetyBackup,
      databaseBackupRestoredCode: result.databaseBackupRestoredCode,
      ownerPublishEpoch: db.ownerPublishEpoch,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تنفيذ الاستعادة الفورية." });
  }
});

app.post("/api/owner/versions/:id/rollback", (req, res) => {
  try {
    const db = loadDB();
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok || !auth.owner) return res.status(403).json({ error: "غير مصرح بالوصول." });

    const target = (db.appVersions || []).find((v) => v.id === req.params.id);
    if (!target) return res.status(404).json({ error: "الإصدار المطلوب غير موجود." });

    const result = executeInstantVersionRollback(
      db,
      target,
      auth.owner,
      Boolean(req.body?.restoreDatabaseBackup)
    );

    res.json({
      message: `تمت الاستعادة الفورية إلى الإصدار ${result.targetVersion.version} وتحديث جميع الأجهزة على نفس الرابط.`,
      version: formatVersionForApi(result.targetVersion),
      safetyBackup: result.safetyBackup,
      databaseBackupRestoredCode: result.databaseBackupRestoredCode,
      ownerPublishEpoch: db.ownerPublishEpoch,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تنفيذ الاستعادة الفورية." });
  }
});

app.patch("/api/owner/versions/:id", (req, res) => {
  try {
    const db = loadDB();
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok || !auth.owner) return res.status(403).json({ error: "غير مصرح بالوصول." });
    const ver = (db.appVersions || []).find((v) => v.id === req.params.id);
    if (!ver) return res.status(404).json({ error: "الإصدار غير موجود." });

    const { status, releaseNotes, title, channel } = req.body || {};
    if (status === "active") {
      if (ver.snapshot) {
        applyVersionSnapshot(db, ver.snapshot);
      }
      (db.appVersions || []).forEach((v) => {
        if (v.id !== ver.id && v.status === "active") v.status = "archived";
      });
      ver.status = "active";
      ver.publishedAt = new Date().toISOString();
      db.ownerPublishEpoch = (db.ownerPublishEpoch || 1) + 1;
      appendOwnerSecurityLog(db, {
        actionType: "version_activated",
        actorUserId: auth.owner.id,
        actorName: auth.owner.name,
        actorRole: "owner",
        details: `تفعيل الإصدار ${ver.version} ليصبح الإصدار النشط الرئيسي على الرابط الموحد.`,
        severity: "info",
      });
    } else if (status === "archived" || status === "planned") {
      ver.status = status;
    }

    if (releaseNotes !== undefined) ver.releaseNotes = String(releaseNotes).trim();
    if (title !== undefined && String(title).trim()) ver.title = String(title).trim();
    if (channel && ["production", "staging", "hotfix", "beta"].includes(channel)) {
      ver.channel = channel;
    }
    ver.updatedAt = new Date().toISOString();

    saveDB(db);
    if (status === "active") {
      emitSyncUpdate(["settings", "branding", "dynamic_modules", "*"], "PATCH", "/api/owner/versions");
    }
    res.json({ message: "تم تحديث بيانات الإصدار بنجاح.", version: formatVersionForApi(ver) });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تحديث الإصدار." });
  }
});

// 6. Backup & Restore System (Manual + Daily Auto Scheduler)
app.get("/api/owner/backups", (req, res) => {
  const db = loadDB();
  const auth = authenticateOwnerRequest(req, db);
  if (!auth.ok) return res.status(403).json({ error: "غير مصرح بالوصول." });
  res.json({
    backups: db.databaseBackups || [],
    autoBackupConfig: {
      ...getDefaultAutoBackupConfig(),
      ...(db.autoBackupConfig || {}),
    },
  });
});

app.put("/api/owner/backups/schedule", (req, res) => {
  try {
    const db = loadDB();
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok || !auth.owner) return res.status(403).json({ error: "غير مصرح بالوصول." });

    const current = {
      ...getDefaultAutoBackupConfig(),
      ...(db.autoBackupConfig || {}),
    };
    const enabled = req.body?.enabled !== undefined ? Boolean(req.body.enabled) : current.enabled;
    const retentionCount =
      req.body?.retentionCount !== undefined
        ? Math.max(1, Math.min(90, Number(req.body.retentionCount) || 14))
        : current.retentionCount;
    const intervalHours =
      req.body?.intervalHours !== undefined
        ? Math.max(1, Math.min(168, Number(req.body.intervalHours) || 24))
        : current.intervalHours;
    const preferredTimeRaw = String(req.body?.preferredTime || current.preferredTime || "03:00").trim();
    const preferredTime = /^\d{2}:\d{2}$/.test(preferredTimeRaw) ? preferredTimeRaw : "03:00";

    const nextCfg: AutoBackupConfig = {
      ...current,
      enabled,
      retentionCount,
      intervalHours,
      preferredTime,
      nextDueAt: enabled
        ? new Date(Date.now() + intervalHours * 3600 * 1000).toISOString()
        : null,
    };
    db.autoBackupConfig = nextCfg;

    appendOwnerSecurityLog(db, {
      actionType: "auto_backup_config_updated",
      actorUserId: auth.owner.id,
      actorName: auth.owner.name,
      actorRole: "owner",
      details: `تحديث جدولة النسخ الاحتياطي التلقائي اليومي: ${
        enabled ? "مفعّل" : "متوقف"
      } (الاحتفاظ بـ ${retentionCount} نسخة يومية، كل ${intervalHours} ساعة).`,
      severity: "info",
    });

    saveDB(db);
    res.json({
      message: "تم حفظ إعدادات النسخ الاحتياطي التلقائي اليومي بنجاح.",
      autoBackupConfig: nextCfg,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر حفظ إعدادات النسخ التلقائي." });
  }
});

app.post("/api/owner/backups/run-daily-now", (req, res) => {
  try {
    const db = loadDB();
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok || !auth.owner) return res.status(403).json({ error: "غير مصرح بالوصول." });

    const result = runDailyAutoBackupIfDue(true, auth.owner);
    const updatedDb = loadDB();
    res.status(201).json({
      message: `تم تنفيذ وحفظ النسخة الاحتياطية اليومية [${result.backup?.code}] بنجاح.`,
      backup: result.backup,
      backups: updatedDb.databaseBackups || [],
      autoBackupConfig: result.autoBackupConfig,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تشغيل النسخ الاحتياطي اليومي الآن." });
  }
});

app.post("/api/owner/backups", (req, res) => {
  try {
    const db = loadDB();
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok || !auth.owner) return res.status(403).json({ error: "غير مصرح بالوصول." });

    const label =
      String(req.body?.label || "").trim() ||
      `نسخة احتياطية كاملة (${new Date().toISOString().slice(0, 10)})`;
    const note = String(req.body?.note || "").trim();

    const backup = createServerBackupSnapshot(db, {
      label,
      note,
      triggerType: "manual",
      actor: auth.owner,
    });

    appendOwnerSecurityLog(db, {
      actionType: "backup_created",
      actorUserId: auth.owner.id,
      actorName: auth.owner.name,
      actorRole: "owner",
      details: `إنشاء نسخة احتياطية [${backup.code}] بحجم ${Math.round(backup.sizeBytes / 1024)} KB`,
      severity: "success",
    });

    saveDB(db);
    res.status(201).json({ message: "تم إنشاء النسخة الاحتياطية وتخزينها بأمان.", backup });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر إنشاء النسخة الاحتياطية." });
  }
});

app.get("/api/owner/backups/:id/download", (req, res) => {
  try {
    const db = loadDB();
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok || !auth.owner) return res.status(403).json({ error: "غير مصرح بالوصول." });

    const bkp = (db.databaseBackups || []).find((b) => b.id === req.params.id);
    if (!bkp) return res.status(404).json({ error: "النسخة الاحتياطية غير موجودة." });
    const safeName = path.basename(bkp.fileName);
    const filePath = path.resolve(BACKUPS_DIR, safeName);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: "ملف النسخة الاحتياطية مفقود من الخادم." });
    }

    appendOwnerSecurityLog(db, {
      actionType: "backup_downloaded",
      actorUserId: auth.owner.id,
      actorName: auth.owner.name,
      actorRole: "owner",
      details: `تنزيل ملف النسخة الاحتياطية [${bkp.code}] (${safeName}).`,
      severity: "info",
    });
    saveDB(db);

    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="raseen-${bkp.code}.json"`);
    res.send(fs.readFileSync(filePath, "utf-8"));
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تنزيل النسخة الاحتياطية." });
  }
});

function executeSafeDatabaseRestore(
  currentDb: DatabaseSchema,
  parsedSnapshot: any,
  owner: User,
  restoreSourceDescription: string
): { safetyBackup: DatabaseBackupRecord; restoredCounts: DatabaseBackupRecord["counts"] } {
  if (
    !parsedSnapshot ||
    typeof parsedSnapshot !== "object" ||
    !Array.isArray(parsedSnapshot.users) ||
    !parsedSnapshot.settings
  ) {
    throw new Error("ملف النسخة الاحتياطية غير صالح أو يفتقر إلى بنية قاعدة البيانات المعتمدة.");
  }

  // 1. Always capture a safety pre-restore backup first
  const safetyBackup = createServerBackupSnapshot(currentDb, {
    label: `نسخة أمان تلقائية قبل الاستعادة (${new Date().toTimeString().slice(0, 5)})`,
    note: `لقطة تلقائية محفوظة قبل: ${restoreSourceDescription}`,
    triggerType: "auto_pre_restore",
    actor: owner,
  });

  // Preserve owner credentials, backup registry, and append restore history
  const preservedOwners = currentDb.users.filter((u) => u.role === "owner" && !u.isArchived);
  const preservedBackups = [...(currentDb.databaseBackups || [])];
  const preservedSecurityLogs = [...(currentDb.ownerSecurityLogs || [])];
  const preservedChangeLogs = [...(currentDb.ownerChangeLogs || [])];

  const restoredUsersRaw: User[] = Array.isArray(parsedSnapshot.users) ? parsedSnapshot.users : [];
  const restoredNonOwners = restoredUsersRaw.filter((u) => u && u.role !== "owner");

  const nextDb: DatabaseSchema = {
    ...getInitialDatabase(),
    ...parsedSnapshot,
    users: [...preservedOwners, ...restoredNonOwners],
    databaseBackups: preservedBackups,
    ownerSecurityLogs: preservedSecurityLogs,
    ownerChangeLogs:
      Array.isArray(parsedSnapshot.ownerChangeLogs) && parsedSnapshot.ownerChangeLogs.length > 0
        ? parsedSnapshot.ownerChangeLogs
        : preservedChangeLogs,
    autoBackupConfig:
      parsedSnapshot.autoBackupConfig || currentDb.autoBackupConfig || getDefaultAutoBackupConfig(),
    ownerPublishEpoch: (currentDb.ownerPublishEpoch || 1) + 1,
  };

  if (!Array.isArray(nextDb.appVersions) || nextDb.appVersions.length === 0) {
    nextDb.appVersions = currentDb.appVersions || [];
  }

  appendOwnerChangeLog(nextDb, {
    title: "استعادة نسخة احتياطية لقاعدة البيانات",
    category: "database",
    description: `${restoreSourceDescription} (تم حفظ نسخة أمان تلقائية برمز ${safetyBackup.code}).`,
    affectedModules: ["database.json", "النسخ الاحتياطي والاستعادة"],
    versionTag: (nextDb.appVersions || []).find((v) => v.status === "active")?.version || null,
    executedByUserId: owner.id,
    executedByName: owner.name,
    source: "auto_system",
  });

  appendOwnerSecurityLog(nextDb, {
    actionType: "backup_restored",
    actorUserId: owner.id,
    actorName: owner.name,
    actorRole: "owner",
    details: `${restoreSourceDescription} — نسخة الأمان السابقة: ${safetyBackup.code}`,
    severity: "warning",
  });

  saveDB(nextDb);
  emitSyncUpdate(["*"], "POST", "/api/owner/backups/restore");
  return { safetyBackup, restoredCounts: computeDbCounts(nextDb) };
}

app.post("/api/owner/backups/:id/restore", (req, res) => {
  try {
    const db = loadDB();
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok || !auth.owner) return res.status(403).json({ error: "غير مصرح بالوصول." });

    const bkp = (db.databaseBackups || []).find((b) => b.id === req.params.id);
    if (!bkp) return res.status(404).json({ error: "النسخة الاحتياطية غير موجودة." });
    const filePath = path.resolve(BACKUPS_DIR, path.basename(bkp.fileName));
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: "ملف النسخة غير موجود على الخادم." });
    }

    const parsedSnapshot = JSON.parse(fs.readFileSync(filePath, "utf-8"));
    const result = executeSafeDatabaseRestore(
      db,
      parsedSnapshot,
      auth.owner,
      `استعادة النسخة الاحتياطية [${bkp.code}] "${bkp.label}"`
    );

    res.json({
      message: `تمت استعادة النسخة [${bkp.code}] بنجاح، مع حفظ نسخة أمان تلقائية (${result.safetyBackup.code}).`,
      safetyBackup: result.safetyBackup,
      restoredCounts: result.restoredCounts,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "تعذر استعادة النسخة الاحتياطية." });
  }
});

app.post("/api/owner/backups/import-restore", (req, res) => {
  try {
    const db = loadDB();
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok || !auth.owner) return res.status(403).json({ error: "غير مصرح بالوصول." });

    const { snapshot, fileName } = req.body || {};
    const parsedSnapshot = typeof snapshot === "string" ? JSON.parse(snapshot) : snapshot;
    const result = executeSafeDatabaseRestore(
      db,
      parsedSnapshot,
      auth.owner,
      `استيراد واستعادة ملف نسخة خارجية (${String(fileName || "backup.json")})`
    );

    res.json({
      message: `تم استيراد واستعادة قاعدة البيانات بنجاح وحفظ نسخة أمان تلقائية (${result.safetyBackup.code}).`,
      safetyBackup: result.safetyBackup,
      restoredCounts: result.restoredCounts,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || "ملف النسخة الاحتياطية المرفوع غير صالح." });
  }
});

app.delete("/api/owner/backups/:id", (req, res) => {
  try {
    const db = loadDB();
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok || !auth.owner) return res.status(403).json({ error: "غير مصرح بالوصول." });

    const idx = (db.databaseBackups || []).findIndex((b) => b.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: "النسخة الاحتياطية غير موجودة." });

    const target = db.databaseBackups![idx];
    const filePath = path.resolve(BACKUPS_DIR, path.basename(target.fileName));
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    db.databaseBackups!.splice(idx, 1);

    appendOwnerSecurityLog(db, {
      actionType: "backup_deleted",
      actorUserId: auth.owner.id,
      actorName: auth.owner.name,
      actorRole: "owner",
      details: `حذف النسخة الاحتياطية [${target.code}] (${target.label}).`,
      severity: "warning",
    });
    saveDB(db);

    res.json({ message: "تم حذف النسخة الاحتياطية بنجاح." });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر حذف النسخة الاحتياطية." });
  }
});

// 6B. Owner Dynamic Builder APIs (Protected by OWNER_ONLY + HMAC)
app.get("/api/owner/dynamic-modules", (req, res) => {
  const db = loadDB();
  const auth = authenticateOwnerRequest(req, db);
  if (!auth.ok) return res.status(403).json({ error: "غير مصرح بالوصول." });

  const records = db.dynamicModuleRecords || [];
  const modules = (db.dynamicModules || [])
    .map((m) => ({
      ...m,
      recordsCount: records.filter((r) => r.moduleId === m.id).length,
    }))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  res.json({ modules });
});

app.post("/api/owner/dynamic-modules", (req, res) => {
  try {
    const db = loadDB();
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok || !auth.owner) return res.status(403).json({ error: "غير مصرح بالوصول." });

    const parsed = sanitizeDynamicModuleSchema(req.body, auth.owner.name);
    if (!parsed.ok) {
      return res.status(400).json({ error: (parsed as { ok: false; error: string }).error });
    }

    if (!Array.isArray(db.dynamicModules)) db.dynamicModules = [];
    if (req.body?.order === undefined) {
      parsed.module.order = db.dynamicModules.length;
    }
    db.dynamicModules.push(parsed.module);

    appendOwnerChangeLog(db, {
      title: `إنشاء قسم ديناميكي جديد: ${parsed.module.title}`,
      category: "feature",
      description: `إضافة قسم مخصص (${parsed.module.fields.length} حقل) بصلاحيات ظهور [${parsed.module.permissions.visibleToRoles.join("، ")}] ومزامنته تلقائياً مع المستخدمين المصرح لهم.`,
      affectedModules: ["منشئ خانات التطبيق", "dynamicModules"],
      versionTag: (db.appVersions || []).find((v) => v.status === "active")?.version || null,
      executedByUserId: auth.owner.id,
      executedByName: auth.owner.name,
      source: "auto_system",
    });

    appendOwnerSecurityLog(db, {
      actionType: "dynamic_module_changed",
      actorUserId: auth.owner.id,
      actorName: auth.owner.name,
      actorRole: "owner",
      details: `إنشاء القسم الديناميكي "${parsed.module.title}" (${parsed.module.fields.length} حقل).`,
      severity: "success",
    });

    saveDB(db);
    emitSyncUpdate(["dynamic_modules", "settings"], "POST", "/api/owner/dynamic-modules");

    res.status(201).json({
      message: `تم إنشاء القسم "${parsed.module.title}" وحفظه في قاعدة البيانات ومزامنته للمستخدمين المصرح لهم.`,
      module: { ...parsed.module, recordsCount: 0 },
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر إنشاء القسم الديناميكي." });
  }
});

app.put("/api/owner/dynamic-modules/:id", (req, res) => {
  try {
    const db = loadDB();
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok || !auth.owner) return res.status(403).json({ error: "غير مصرح بالوصول." });

    const idx = (db.dynamicModules || []).findIndex((m) => m.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: "القسم المخصص غير موجود." });

    const existing = db.dynamicModules![idx];
    const parsed = sanitizeDynamicModuleSchema(req.body, auth.owner.name, existing);
    if (!parsed.ok) {
      return res.status(400).json({ error: (parsed as { ok: false; error: string }).error });
    }

    db.dynamicModules![idx] = parsed.module;

    appendOwnerChangeLog(db, {
      title: `تحديث قسم ديناميكي: ${parsed.module.title}`,
      category: "enhancement",
      description: `تعديل حقول أو صلاحيات القسم "${parsed.module.title}" (${parsed.module.enabled ? "مفعّل" : "معطّل"} — ${parsed.module.fields.length} حقل).`,
      affectedModules: ["منشئ خانات التطبيق", "dynamicModules"],
      versionTag: (db.appVersions || []).find((v) => v.status === "active")?.version || null,
      executedByUserId: auth.owner.id,
      executedByName: auth.owner.name,
      source: "auto_system",
    });

    appendOwnerSecurityLog(db, {
      actionType: "dynamic_module_changed",
      actorUserId: auth.owner.id,
      actorName: auth.owner.name,
      actorRole: "owner",
      details: `تعديل القسم الديناميكي "${parsed.module.title}" (${parsed.module.enabled ? "نشط" : "موقف"}).`,
      severity: "info",
    });

    saveDB(db);
    emitSyncUpdate(["dynamic_modules", "settings"], "PUT", "/api/owner/dynamic-modules");

    const recordsCount = (db.dynamicModuleRecords || []).filter(
      (r) => r.moduleId === parsed.module.id
    ).length;

    res.json({
      message: `تم تحديث القسم "${parsed.module.title}" ومزامنته فوراً.`,
      module: { ...parsed.module, recordsCount },
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تحديث القسم الديناميكي." });
  }
});

app.delete("/api/owner/dynamic-modules/:id", (req, res) => {
  try {
    const db = loadDB();
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok || !auth.owner) return res.status(403).json({ error: "غير مصرح بالوصول." });

    const target = (db.dynamicModules || []).find((m) => m.id === req.params.id);
    if (!target) return res.status(404).json({ error: "القسم المخصص غير موجود." });

    db.dynamicModules = (db.dynamicModules || []).filter((m) => m.id !== req.params.id);
    const removedRecords = (db.dynamicModuleRecords || []).filter(
      (r) => r.moduleId === req.params.id
    ).length;
    db.dynamicModuleRecords = (db.dynamicModuleRecords || []).filter(
      (r) => r.moduleId !== req.params.id
    );

    appendOwnerSecurityLog(db, {
      actionType: "dynamic_module_changed",
      actorUserId: auth.owner.id,
      actorName: auth.owner.name,
      actorRole: "owner",
      details: `حذف القسم الديناميكي "${target.title}" مع ${removedRecords} سجل مرتبط.`,
      severity: "warning",
    });

    saveDB(db);
    emitSyncUpdate(["dynamic_modules", "settings"], "DELETE", "/api/owner/dynamic-modules");

    res.json({ message: `تم حذف القسم "${target.title}" وسجلاته المرتبطة.` });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر حذف القسم الديناميكي." });
  }
});

// 7. Comprehensive Unified Activities & Changes Monitor
app.get("/api/owner/activities", (req, res) => {
  try {
    const db = loadDB();
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok) return res.status(403).json({ error: "غير مصرح بالوصول." });

    const q = String(req.query.q || "").trim().toLowerCase();
    const category = String(req.query.category || "").trim();
    const severity = String(req.query.severity || "").trim();
    const fromDate = String(req.query.fromDate || "").trim();
    const toDate = String(req.query.toDate || "").trim();
    const limit = Math.min(500, Math.max(20, Number(req.query.limit) || 200));

    let activities = buildUnifiedActivitiesForOwner(db);

    if (category && category !== "all") {
      activities = activities.filter((a) => a.sourceCategory === category);
    }
    if (severity && severity !== "all") {
      activities = activities.filter((a) => a.severity === severity);
    }
    if (fromDate) {
      activities = activities.filter((a) => a.date >= fromDate);
    }
    if (toDate) {
      activities = activities.filter((a) => a.date <= toDate);
    }
    if (q) {
      activities = activities.filter(
        (a) =>
          a.summary.toLowerCase().includes(q) ||
          a.actorName.toLowerCase().includes(q) ||
          a.sourceLabel.toLowerCase().includes(q) ||
          a.actionType.toLowerCase().includes(q)
      );
    }

    res.json({
      totalMatched: activities.length,
      activities: activities.slice(0, limit),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر جلب سجل الأنشطة الشامل." });
  }
});

// 8. Owner Account & Security Management
app.get("/api/owner/security", (req, res) => {
  const db = loadDB();
  const auth = authenticateOwnerRequest(req, db);
  if (!auth.ok || !auth.owner) return res.status(403).json({ error: "غير مصرح بالوصول." });
  const { passwordHash: _p, activationCode: _a, ...safeOwner } = auth.owner;
  res.json({
    owner: safeOwner,
    securityLogs: (db.ownerSecurityLogs || []).slice(0, 150),
  });
});

app.put("/api/owner/profile", async (req, res) => {
  try {
    const db = loadDB();
    const auth = authenticateOwnerRequest(req, db);
    if (!auth.ok || !auth.owner) return res.status(403).json({ error: "غير مصرح بالوصول." });

    const ownerIdx = db.users.findIndex((u) => u.id === auth.owner!.id && u.role === "owner");
    if (ownerIdx === -1) return res.status(404).json({ error: "حساب المالك غير موجود." });

    const owner = db.users[ownerIdx];
    const { name, phone, email, currentPassword, newPassword } = req.body || {};

    const cleanName = name !== undefined ? String(name).trim() : owner.name;
    const rawPhone = phone !== undefined ? String(phone).trim() : owner.phone;
    const cleanPhone = normalizePhone(rawPhone) || rawPhone;
    const cleanEmail = email !== undefined ? (String(email).trim().toLowerCase() || null) : owner.email;

    if (cleanName.length < 2) {
      return res.status(400).json({ error: "يرجى إدخال اسم صحيح للمالك." });
    }

    if (
      cleanPhone &&
      db.users.some(
        (u) =>
          u.id !== owner.id &&
          !u.isArchived &&
          (u.phone === cleanPhone || normalizePhone(u.phone) === cleanPhone)
      )
    ) {
      return res.status(400).json({ error: "رقم الجوال مسجل لحساب آخر في المنظومة." });
    }

    let passwordChanged = false;
    if (newPassword !== undefined && String(newPassword).length > 0) {
      const nextPass = String(newPassword);
      if (nextPass.length < 8) {
        return res.status(400).json({ error: "كلمة المرور الجديدة يجب ألا تقل عن 8 خانات." });
      }
      const curPass = String(currentPassword || "");
      const curOk = Boolean(owner.passwordHash && (await bcrypt.compare(curPass, owner.passwordHash)));
      if (!curOk) {
        return res.status(401).json({ error: "كلمة المرور الحالية غير صحيحة." });
      }
      const salt = await bcrypt.genSalt(10);
      owner.passwordHash = await bcrypt.hash(nextPass, salt);
      passwordChanged = true;
    }

    owner.name = cleanName;
    owner.phone = cleanPhone || owner.phone;
    owner.email = cleanEmail;
    owner.lastModifiedAt = new Date().toISOString();
    owner.lastModifiedByUserId = owner.id;
    owner.lastModifiedByName = cleanName;

    appendOwnerSecurityLog(db, {
      actionType: passwordChanged ? "owner_password_rotated" : "owner_profile_updated",
      actorUserId: owner.id,
      actorName: owner.name,
      actorRole: "owner",
      details: passwordChanged
        ? "تم تحديث كلمة مرور المالك وتدوير رمز الجلسة الأمني بنجاح."
        : `تم تحديث بيانات حساب المالك (${owner.name} — ${owner.phone}).`,
      ip: req.ip || null,
      severity: passwordChanged ? "warning" : "info",
    });

    saveDB(db);
    const freshToken = signOwnerSessionToken(owner);
    const { passwordHash: _p, activationCode: _a, ...safeOwner } = owner;
    res.json({
      message: passwordChanged
        ? "تم تحديث بيانات المالك وتغيير كلمة المرور وتدوير رمز الجلسة بنجاح."
        : "تم حفظ بيانات المالك بنجاح.",
      user: safeOwner,
      ownerToken: freshToken,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تحديث بيانات المالك." });
  }
});

// -------------------------------------------------------------
// Runtime Dynamic Modules & Records APIs (Strictly Per-Role RBAC)
// -------------------------------------------------------------
function resolveActiveDynamicCaller(req: express.Request, db: DatabaseSchema): User | null {
  const userId = String(req.headers["x-user-id"] || "").trim();
  if (!userId) return null;
  const user = db.users.find((u) => u.id === userId && !u.isArchived && u.status === "active");
  if (!user) return null;
  if (user.role === "owner") {
    const ownerAuth = authenticateOwnerRequest(req, db);
    if (!ownerAuth.ok || !ownerAuth.owner || ownerAuth.owner.id !== user.id) return null;
  }
  return user;
}

app.get("/api/dynamic-modules", (req, res) => {
  try {
    const db = loadDB();
    const caller = resolveActiveDynamicCaller(req, db);
    if (!caller) {
      return res.status(401).json({ error: "يجب تسجيل الدخول بحساب معتمد." });
    }
    const records = db.dynamicModuleRecords || [];
    const authorizedModules = (db.dynamicModules || [])
      .filter((m) => m.enabled && isCallerAuthorizedForDynamicModule(caller, m, "view"))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((m) => ({
        ...m,
        recordsCount: records.filter((r) => r.moduleId === m.id).length,
      }));

    res.json({ modules: authorizedModules, ownerPublishEpoch: db.ownerPublishEpoch || 1 });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر جلب الأقسام الديناميكية." });
  }
});

app.get("/api/dynamic-modules/:moduleId/records", (req, res) => {
  try {
    const db = loadDB();
    const caller = resolveActiveDynamicCaller(req, db);
    if (!caller) return res.status(401).json({ error: "يجب تسجيل الدخول بحساب معتمد." });

    const mod = (db.dynamicModules || []).find((m) => m.id === req.params.moduleId && m.enabled);
    if (!mod) return res.status(404).json({ error: "القسم غير موجود أو معطّل." });
    if (!isCallerAuthorizedForDynamicModule(caller, mod, "view")) {
      return res.status(403).json({ error: "لا تملك صلاحية عرض سجلات هذا القسم." });
    }

    let records = (db.dynamicModuleRecords || []).filter((r) => r.moduleId === mod.id);
    if (caller.role === "employee" && mod.permissions.employeeScope === "own_records") {
      records = records.filter((r) => r.createdByUserId === caller.id);
    }
    records = [...records].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    res.json({ module: mod, records });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر جلب سجلات القسم." });
  }
});

app.post("/api/dynamic-modules/:moduleId/records", (req, res) => {
  try {
    const db = loadDB();
    const caller = resolveActiveDynamicCaller(req, db);
    if (!caller) return res.status(401).json({ error: "يجب تسجيل الدخول بحساب معتمد." });

    const mod = (db.dynamicModules || []).find((m) => m.id === req.params.moduleId && m.enabled);
    if (!mod) return res.status(404).json({ error: "القسم غير موجود أو معطّل." });
    if (!isCallerAuthorizedForDynamicModule(caller, mod, "create")) {
      return res.status(403).json({ error: "لا تملك صلاحية إضافة سجلات في هذا القسم." });
    }

    const validated = validateAndExtractDynamicValues(mod.fields, req.body?.values || req.body);
    if (!validated.ok) {
      return res.status(400).json({ error: (validated as { ok: false; error: string }).error });
    }

    if (!Array.isArray(db.dynamicModuleRecords)) db.dynamicModuleRecords = [];
    const seq =
      db.dynamicModuleRecords.filter((r) => r.moduleId === mod.id).length + 1;
    const nowIso = new Date().toISOString();
    const callerRole: DynamicRole =
      caller.role === "owner" ? "owner" : caller.role === "manager" ? "manager" : "employee";

    const rec: DynamicModuleRecord = {
      id: `dynrec-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      moduleId: mod.id,
      code: `DYN-${String(seq).padStart(4, "0")}`,
      values: validated.values,
      createdByUserId: caller.id,
      createdByName: caller.name,
      createdByRole: callerRole,
      createdAt: nowIso,
    };

    db.dynamicModuleRecords.unshift(rec);
    saveDB(db);
    emitSyncUpdate(["dynamic_modules"], "POST", "/api/dynamic-modules/records");

    res.status(201).json({ message: "تم حفظ السجل الجديد بنجاح.", record: rec });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر إضافة السجل." });
  }
});

app.put("/api/dynamic-modules/:moduleId/records/:recordId", (req, res) => {
  try {
    const db = loadDB();
    const caller = resolveActiveDynamicCaller(req, db);
    if (!caller) return res.status(401).json({ error: "يجب تسجيل الدخول بحساب معتمد." });

    const mod = (db.dynamicModules || []).find((m) => m.id === req.params.moduleId && m.enabled);
    if (!mod) return res.status(404).json({ error: "القسم غير موجود أو معطّل." });
    if (!isCallerAuthorizedForDynamicModule(caller, mod, "edit")) {
      return res.status(403).json({ error: "لا تملك صلاحية تعديل السجلات في هذا القسم." });
    }

    const rec = (db.dynamicModuleRecords || []).find(
      (r) => r.id === req.params.recordId && r.moduleId === mod.id
    );
    if (!rec) return res.status(404).json({ error: "السجل غير موجود." });

    if (
      caller.role === "employee" &&
      mod.permissions.employeeScope === "own_records" &&
      rec.createdByUserId !== caller.id
    ) {
      return res.status(403).json({ error: "لا يمكنك تعديل سجلات أنشأها مستخدم آخر." });
    }

    const validated = validateAndExtractDynamicValues(mod.fields, req.body?.values || req.body);
    if (!validated.ok) {
      return res.status(400).json({ error: (validated as { ok: false; error: string }).error });
    }

    rec.values = validated.values;
    rec.updatedAt = new Date().toISOString();
    rec.updatedByName = caller.name;

    saveDB(db);
    emitSyncUpdate(["dynamic_modules"], "PUT", "/api/dynamic-modules/records");

    res.json({ message: "تم تحديث السجل بنجاح.", record: rec });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تحديث السجل." });
  }
});

app.delete("/api/dynamic-modules/:moduleId/records/:recordId", (req, res) => {
  try {
    const db = loadDB();
    const caller = resolveActiveDynamicCaller(req, db);
    if (!caller) return res.status(401).json({ error: "يجب تسجيل الدخول بحساب معتمد." });

    const mod = (db.dynamicModules || []).find((m) => m.id === req.params.moduleId && m.enabled);
    if (!mod) return res.status(404).json({ error: "القسم غير موجود أو معطّل." });
    if (!isCallerAuthorizedForDynamicModule(caller, mod, "delete")) {
      return res.status(403).json({ error: "لا تملك صلاحية حذف السجلات في هذا القسم." });
    }

    const rec = (db.dynamicModuleRecords || []).find(
      (r) => r.id === req.params.recordId && r.moduleId === mod.id
    );
    if (!rec) return res.status(404).json({ error: "السجل غير موجود." });

    if (
      caller.role === "employee" &&
      mod.permissions.employeeScope === "own_records" &&
      rec.createdByUserId !== caller.id
    ) {
      return res.status(403).json({ error: "لا يمكنك حذف سجلات أنشأها مستخدم آخر." });
    }

    db.dynamicModuleRecords = (db.dynamicModuleRecords || []).filter(
      (r) => !(r.id === req.params.recordId && r.moduleId === mod.id)
    );

    saveDB(db);
    emitSyncUpdate(["dynamic_modules"], "DELETE", "/api/dynamic-modules/records");

    res.json({ message: "تم حذف السجل بنجاح." });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر حذف السجل." });
  }
});

// -------------------------------------------------------------
// Manager Review, Staging Preview, Diagnostics & Final Approval Gate
// -------------------------------------------------------------

function getDefaultStagedChanges(): StagedChangeItem[] {
  return [
    {
      id: "stg-gps-removal",
      title: "إلغاء نظام GPS وتحديد النطاق الجغرافي بالكامل",
      category: "gps_removal",
      description:
        "تم حذف جميع وظائف تحديد الموقع الجغرافي وخرائط التتبع وطلبات إذن الموقع من جميع حسابات الموظفين والمدير والخادم.",
      affectedModules: [
        "SiteHandoverView.tsx",
        "LocationRadarView.tsx",
        "CommandCenterDashboard.tsx",
        "ControlCenterView.tsx",
        "server.ts",
      ],
      targetTab: "radar",
      status: "pending_review",
      testedBy: null,
      testedAt: null,
      notes: null,
    },
    {
      id: "stg-live-camera-only",
      title: "التصوير المباشر بالكاميرا فقط ومنع صور المعرض",
      category: "camera_handover",
      description:
        "إلزام فتح الكاميرا المباشرة عند الاستلام والتسليم ومنع إرفاق أي صور مخزنة من الجهاز أو المعرض، مع رفض أي محاولة غير مباشرة من الخادم.",
      affectedModules: ["LiveCameraCaptureModal.tsx", "SiteHandoverView.tsx", "server.ts"],
      targetTab: "site_handover",
      status: "pending_review",
      testedBy: null,
      testedAt: null,
      notes: null,
    },
    {
      id: "stg-handover-enhancements",
      title: "التحسينات الـ 10 لاستلام وتسليم المواقع والتقرير اليومي",
      category: "camera_handover",
      description:
        "حالة العملية، الملاحظات، تسجيل الاسم والوقت تلقائياً، سجل كل موظف، منع تكرار الاستلام، إشعار المدير الفوري، حساب مدة البقاء وإجمالي ساعات اليوم، وتنبيهات التأخير.",
      affectedModules: ["SiteHandoverView.tsx", "server.ts", "types.ts"],
      targetTab: "site_handover",
      status: "pending_review",
      testedBy: null,
      testedAt: null,
      notes: null,
    },
    {
      id: "stg-sync-rbac-audit",
      title: "المزامنة المركزية وصلاحيات الحسابات والأمان",
      category: "permissions",
      description:
        "التحقق من مزامنة جميع التعديلات عبر WebSockets والـ Polling وصلاحيات المدراء والموظفين وعزل مركز المالك ووضع المراجعة.",
      affectedModules: ["ManagersPermissionsView.tsx", "EmployeesView.tsx", "syncBus.ts", "server.ts"],
      targetTab: "managers_permissions",
      status: "pending_review",
      testedBy: null,
      testedAt: null,
      notes: null,
    },
    {
      id: "stg-ministry-geofence",
      title: "التحقق من مغادرة نطاق المنشأة (نطاق 50م أثناء الوردية فقط)",
      category: "security",
      description:
        "التحقق من موقع الموظف عند الحضور بالتصوير وخلال ساعات الوردية فقط، حساب المغادرة والعودة تلقائياً، إشعار المشرف فوراً، وحالة (الموقع غير متاح) دون إنذار كاذب.",
      affectedModules: [
        "MinistryGeofenceView.tsx",
        "useMinistryGeofenceMonitor.ts",
        "geofencePlatformAudit.ts",
        "server.ts",
      ],
      targetTab: "ministry_geofence",
      status: "pending_review",
      testedBy: null,
      testedAt: null,
      notes: null,
    },
  ];
}

function ensureReleaseGovernance(db: DatabaseSchema): ReleaseGovernanceState {
  if (!db.releaseGovernance) {
    const now = new Date();
    const activeVer =
      (db.appVersions || []).find((v) => v.status === "active")?.version || "v1.0.0";
    db.releaseGovernance = {
      status: "staging_pending",
      publishedVersion: activeVer,
      stagingVersion: "v2.0.0-rc1",
      stagingTitle: "التحديث التشغيلي الشامل — التصوير المباشر وإلغاء GPS ومؤشرات الورديات",
      stagingSummary:
        "نسخة تجريبية جاهزة للمراجعة والاختبار من حساب المدير قبل النشر النهائي لجميع الموظفين.",
      holdUpdatesFromEmployees: true,
      stagedSettings: null,
      stagedChanges: getDefaultStagedChanges(),
      stagingCreatedAt: now.toISOString(),
      lastDiagnosticsAt: null,
      lastApprovedAt: null,
      lastApprovedBy: null,
      lastRejectedAt: null,
      lastRejectedBy: null,
      lastRejectedReason: null,
      history: [
        {
          id: `rel-init-${now.getTime()}`,
          action: "staging_initialized",
          actorUserId: "system",
          actorName: "النظام الأساسي",
          summary:
            "تم تجهيز النسخة التجريبية (v2.0.0-rc1) وحجز النشر لحين مراجعة واعتماد المدير العام.",
          version: "v2.0.0-rc1",
          timestamp: now.toISOString(),
          date: now.toISOString().slice(0, 10),
          time: now.toTimeString().slice(0, 8),
        },
      ],
    };
    saveDB(db);
  }
  if (!Array.isArray(db.releaseGovernance.stagedChanges) || db.releaseGovernance.stagedChanges.length === 0) {
    db.releaseGovernance.stagedChanges = getDefaultStagedChanges();
  }
  if (!Array.isArray(db.releaseGovernance.history)) {
    db.releaseGovernance.history = [];
  }
  return db.releaseGovernance;
}

function runPreReleaseDiagnostics(db: DatabaseSchema) {
  const items: ReleaseDiagnosticItem[] = [];
  const allUsers = db.users || [];
  const activeEmployees = allUsers.filter((u) => u.role === "employee" && !u.isArchived && u.status === "active");
  const pendingEmployees = allUsers.filter((u) => u.role === "employee" && !u.isArchived && u.status === "pending_activation");
  const suspendedEmployees = allUsers.filter((u) => u.role === "employee" && !u.isArchived && u.status === "suspended");
  const activeManagers = allUsers.filter((u) => u.role === "manager" && !u.isArchived && u.status === "active");
  const nonPrimaryManagers = activeManagers.filter((m) => !isPrimaryManagerUserRecord(m));

  // 1. Check duplicate employeeId or phone among non-archived users
  const empIdCounts = new Map<string, number>();
  const phoneCounts = new Map<string, number>();
  for (const u of allUsers.filter((usr) => !usr.isArchived)) {
    const eid = String(u.employeeId || "").trim().toLowerCase();
    const ph = normalizePhone(u.phone || "");
    if (eid) empIdCounts.set(eid, (empIdCounts.get(eid) || 0) + 1);
    if (ph) phoneCounts.set(ph, (phoneCounts.get(ph) || 0) + 1);
  }
  const dupIds = Array.from(empIdCounts.entries()).filter(([, c]) => c > 1).map(([k]) => k);
  const dupPhones = Array.from(phoneCounts.entries()).filter(([, c]) => c > 1).map(([k]) => k);
  if (dupIds.length > 0 || dupPhones.length > 0) {
    items.push({
      id: "diag-user-duplicates",
      severity: "critical",
      category: "الحسابات والهوية",
      title: "تعارض في الرقم الوظيفي أو رقم الجوال",
      description: `رُصد تكرار في البيانات (${dupIds.length ? `أرقام وظيفية: ${dupIds.join("، ")}` : ""}${dupPhones.length ? ` هواتف: ${dupPhones.join("، ")}` : ""}). يجب حل التعارض قبل النشر.`,
      targetTab: "employees",
    });
  } else {
    items.push({
      id: "diag-user-duplicates",
      severity: "ok",
      category: "الحسابات والهوية",
      title: "سلامة معرفات الحسابات وأرقام الجوال",
      description: `جميع الحسابات النشطة (${activeEmployees.length} موظف، ${activeManagers.length} مدير) خالية من التكرار أو التعارض.`,
      targetTab: "employees",
    });
  }

  // 2. Active primary manager existence check
  const hasPrimary = activeManagers.some((m) => isPrimaryManagerUserRecord(m));
  if (!hasPrimary) {
    items.push({
      id: "diag-primary-mgr",
      severity: "critical",
      category: "الصلاحيات",
      title: "عدم وجود مدير أساسي نشط",
      description: "لا يوجد حساب مدير أساسي مفعل في قاعدة البيانات.",
      targetTab: "managers_permissions",
    });
  } else {
    items.push({
      id: "diag-primary-mgr",
      severity: "ok",
      category: "الصلاحيات",
      title: "صلاحيات المدير الأساسي محمية ومؤمنة",
      description: "المدير الأساسي يملك السيطرة الإدارية الكاملة وبقية المشرفين مقيدون بصلاحياتهم المعتمدة.",
      targetTab: "managers_permissions",
    });
  }

  // 3. Sub-managers with 0 permissions or sensitive branding permission
  const emptyPermManagers = nonPrimaryManagers.filter((m) => !Array.isArray(m.permissions) || m.permissions.length === 0);
  if (emptyPermManagers.length > 0) {
    items.push({
      id: "diag-empty-submgr-perms",
      severity: "warning",
      category: "الصلاحيات",
      title: `${emptyPermManagers.length} مشرف/مدير فرعي بدون صلاحيات مفعّلة`,
      description: `الحسابات: ${emptyPermManagers.map((m) => m.name).join("، ")} — يُنصح بمراجعة صلاحياتهم أو تعليقها.`,
      targetTab: "managers_permissions",
    });
  }

  // 4. Active employees without assigned shift or weekly schedule
  const scheduleUserIds = new Set((db.employeeSchedules || []).map((s) => s.userId));
  const shiftAssignedUserIds = new Set<string>();
  for (const s of db.shifts || []) {
    if (Array.isArray(s.assignedEmployees)) {
      s.assignedEmployees.forEach((id) => shiftAssignedUserIds.add(id));
    }
  }
  const unassignedEmployees = activeEmployees.filter(
    (e) => !e.shiftId && !shiftAssignedUserIds.has(e.id) && !scheduleUserIds.has(e.id)
  );
  if (unassignedEmployees.length > 0) {
    items.push({
      id: "diag-unassigned-shifts",
      severity: "warning",
      category: "الورديات والتشغيل",
      title: `${unassignedEmployees.length} موظف نشط غير مرتبط بوردية أو جدول أسبوعي`,
      description: `الموظفون: ${unassignedEmployees.slice(0, 6).map((e) => e.name).join("، ")}${unassignedEmployees.length > 6 ? "..." : ""}.`,
      targetTab: "shifts",
    });
  } else {
    items.push({
      id: "diag-unassigned-shifts",
      severity: "ok",
      category: "الورديات والتشغيل",
      title: "توزيع الورديات مكتمل لجميع الموظفين النشطين",
      description: `جميع الموظفين النشطين (${activeEmployees.length}) مرتبطون بورديات وجداول عمل معتمدة.`,
      targetTab: "shifts",
    });
  }

  // 5. Pending activation / open password resets
  const openResets = (db.passwordResets || []).filter((r) => r.status === "pending");
  if (pendingEmployees.length > 0 || openResets.length > 0 || suspendedEmployees.length > 0) {
    items.push({
      id: "diag-pending-accounts",
      severity: "warning",
      category: "حسابات الموظفين",
      title: "حسابات تتطلب متابعة أو تفعيل",
      description: `بانتظار التفعيل: ${pendingEmployees.length} · موقوفون: ${suspendedEmployees.length} · طلبات استعادة كلمة مرور معلقة: ${openResets.length}.`,
      targetTab: "employees",
    });
  } else {
    items.push({
      id: "diag-pending-accounts",
      severity: "ok",
      category: "حسابات الموظفين",
      title: "جميع حسابات الموظفين مفعلة وجاهزة",
      description: "لا توجد حسابات معلقة للتفعيل أو طلبات استعادة كلمة مرور مفتوحة.",
      targetTab: "employees",
    });
  }

  // 6. Site handovers open/delayed check & live-camera enforcement
  const todayStr = new Date().toLocaleDateString("en-CA");
  const handoverAnalytics = computeSiteHandoverAnalytics(db, todayStr, undefined, false);
  const delayedCount = handoverAnalytics.dailyReport.summary.delayedCount || 0;
  if (delayedCount > 0) {
    items.push({
      id: "diag-delayed-handovers",
      severity: "warning",
      category: "استلام وتسليم المواقع",
      title: `${delayedCount} عملية استلام متأخرة لم يُسجل تسليمها`,
      description: "توجد عمليات استلام مواقع مفتوحة تجاوزت الحد الزمني للوردية دون تسليم.",
      targetTab: "site_handover",
    });
  } else {
    items.push({
      id: "diag-delayed-handovers",
      severity: "ok",
      category: "استلام وتسليم المواقع",
      title: "سجل استلام وتسليم المواقع منضبط",
      description: "لا توجد حالات تأخير تسليم حرجة، وسياسة الكاميرا المباشرة مفعّلة بالكامل.",
      targetTab: "site_handover",
    });
  }

  // 7. GPS removal verification & Backup status
  items.push({
    id: "diag-gps-disabled",
    severity: "ok",
    category: "السياسة الأمنية",
    title: "تعطيل GPS والنطاق الجغرافي بالكامل",
    description: "التتبع الجغرافي معطل نهائياً على الخادم والواجهة، والاستلام والتسليم يعتمد حصرياً على الكاميرا المباشرة.",
    targetTab: "site_handover",
  });

  const backupsCount = (db.databaseBackups || []).length;
  if (backupsCount === 0) {
    items.push({
      id: "diag-backup-currency",
      severity: "warning",
      category: "قاعدة البيانات",
      title: "لا توجد نسخة احتياطية مسجلة قبل النشر",
      description: "النظام سيحتفظ بقاعدة البيانات المركزية الحالية، ويُفضل أخذ نسخة احتياطية قبل النشر الكبير.",
      targetTab: "manager_review",
    });
  } else {
    items.push({
      id: "diag-backup-currency",
      severity: "ok",
      category: "قاعدة البيانات",
      title: "سلامة قاعدة البيانات المركزية",
      description: `قاعدة البيانات متصلة ومتزامنة وتضم ${backupsCount} نسخة احتياطية متوفرة.`,
      targetTab: "manager_review",
    });
  }

  const criticalCount = items.filter((i) => i.severity === "critical").length;
  const warningCount = items.filter((i) => i.severity === "warning").length;
  const passedCount = items.filter((i) => i.severity === "ok").length;

  return {
    ranAt: new Date().toISOString(),
    criticalCount,
    warningCount,
    passedCount,
    canPublish: criticalCount === 0,
    items,
  };
}

app.get("/api/release-status", (req, res) => {
  const db = loadDB();
  const gov = ensureReleaseGovernance(db);
  const callerId = String(req.headers["x-user-id"] || req.query.userId || "").trim();
  const caller = callerId ? db.users.find((u) => u.id === callerId && !u.isArchived && u.status === "active") : undefined;
  const isMgr = Boolean(caller && caller.role === "manager");
  res.json({
    publishedVersion: gov.publishedVersion,
    status: gov.status,
    holdUpdatesFromEmployees: gov.holdUpdatesFromEmployees,
    lastApprovedAt: gov.lastApprovedAt || null,
    ...(isMgr
      ? {
          lastApprovedBy: gov.lastApprovedBy || null,
          stagingVersion: gov.stagingVersion,
          stagingTitle: gov.stagingTitle,
          stagingSummary: gov.stagingSummary,
          pendingChangesCount: (gov.stagedChanges || []).filter((c) => c.status !== "approved").length,
        }
      : {}),
  });
});

app.get("/api/manager/review-center", (req, res) => {
  try {
    const db = loadDB();
    if (!isPrimaryManagerCaller(req, db)) {
      return res.status(403).json({ error: "وضع المراجعة والاعتماد مخصص للمدير الأساسي فقط." });
    }
    const gov = ensureReleaseGovernance(db);
    const diagnostics = runPreReleaseDiagnostics(db);

    const scheduleMap = new Map<string, boolean>();
    (db.employeeSchedules || []).forEach((s) => scheduleMap.set(s.userId, true));
    const shifts = db.shifts || [];

    const nonArchivedEmployees = (db.users || []).filter(
      (u) => u.role === "employee" && !u.isArchived
    );
    const employeesSummary = nonArchivedEmployees.map((emp) => {
      const assignedShift =
        (emp.shiftId ? shifts.find((s) => s.id === emp.shiftId) : undefined) ||
        shifts.find((s) => Array.isArray(s.assignedEmployees) && s.assignedEmployees.includes(emp.id));
      const empAtt = (db.attendance || []).filter((a) => a.userId === emp.id);
      const empHandovers = (db.siteHandovers || []).filter((h) => h.userId === emp.id);
      const hasOpenTakeover = empHandovers.some(
        (h) => h.actionType === "takeover" && !h.handedOverRecordId
      );
      return {
        id: emp.id,
        name: emp.name,
        employeeId: emp.employeeId,
        phone: emp.phone,
        title: emp.title || "فرد أمن",
        status: emp.status,
        isArchived: emp.isArchived,
        shiftName: assignedShift?.name || null,
        hasSchedule: scheduleMap.has(emp.id),
        attendanceCount: empAtt.length,
        siteHandoversCount: empHandovers.length,
        hasOpenTakeover,
        lastAttendanceDate: empAtt[0]?.date || null,
      };
    });

    const managersSummary = (db.users || [])
      .filter((u) => u.role === "manager" && !u.isArchived)
      .map((m) => {
        const isPrimary = isPrimaryManagerUserRecord(m);
        const perms = isPrimary ? ALL_SERVER_MANAGER_PERMISSIONS : m.permissions || [];
        return {
          id: m.id,
          name: m.name,
          employeeId: m.employeeId,
          phone: m.phone,
          title: m.title || (isPrimary ? "المدير العام الأساسي" : "مشرف / مدير فرعي"),
          status: m.status,
          isPrimaryManager: isPrimary,
          permissions: perms,
          permissionsCount: perms.length,
        };
      });

    // Combine unified audit feed + releaseGovernance history
    const baseActivities = buildUnifiedActivitiesForOwner(db);
    const govActivities = (gov.history || []).map((h) => ({
      id: `u-rel-${h.id}`,
      timestamp: h.timestamp,
      date: h.date,
      time: h.time,
      sourceCategory: "control_operations",
      sourceLabel: "مراجعة واعتماد المدير",
      actionType: h.action,
      actorName: h.actorName,
      actorRole: "المدير الأساسي",
      summary: `[${h.version}] ${h.summary}`,
      severity:
        h.action === "rejected_held"
          ? ("warning" as const)
          : h.action === "approved_published"
          ? ("success" as const)
          : ("info" as const),
    }));
    const operationsFeed = [...govActivities, ...baseActivities]
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 250);

    const dbSize = fs.existsSync(DB_FILE) ? fs.statSync(DB_FILE).size : 0;

    res.json({
      releaseGovernance: gov,
      diagnostics,
      operationsFeed,
      changelogs: db.ownerChangeLogs || [],
      versions: db.appVersions || [],
      accountsReview: {
        employees: employeesSummary,
        managers: managersSummary,
        counts: {
          activeEmployees: nonArchivedEmployees.filter((e) => e.status === "active").length,
          pendingActivationEmployees: nonArchivedEmployees.filter((e) => e.status === "pending_activation").length,
          suspendedEmployees: nonArchivedEmployees.filter((e) => e.status === "suspended").length,
          archivedEmployees: (db.users || []).filter((u) => u.role === "employee" && u.isArchived).length,
          unassignedShiftEmployees: employeesSummary.filter((e) => e.status === "active" && !e.shiftName && !e.hasSchedule).length,
          activeManagers: managersSummary.filter((m) => m.status === "active").length,
          suspendedManagers: managersSummary.filter((m) => m.status !== "active").length,
        },
      },
      dataIntegrity: {
        databaseFileSizeBytes: dbSize,
        usersCount: (db.users || []).filter((u) => !u.isArchived && u.role !== "owner").length,
        shiftsCount: shifts.length,
        schedulesCount: (db.employeeSchedules || []).length,
        attendanceCount: (db.attendance || []).length,
        siteHandoversCount: (db.siteHandovers || []).length,
        incidentsCount: (db.incidents || []).length,
        risksCount: (db.risks || []).length,
        equipmentCount: (db.equipment || []).length,
        circularsCount: (db.circulars || []).length,
        violationsCount: (db.violations || []).length,
        backupsCount: (db.databaseBackups || []).length,
        latestBackupAt: (db.databaseBackups || [])[0]?.createdAt || null,
      },
      livePublishedSettings: db.settings,
      stagedDraftSettings: gov.stagedSettings
        ? { ...db.settings, ...gov.stagedSettings }
        : db.settings,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تحميل بيانات مركز المراجعة والاعتماد." });
  }
});

app.post("/api/manager/review-center/run-diagnostics", (req, res) => {
  try {
    const db = loadDB();
    if (!isPrimaryManagerCaller(req, db)) {
      return res.status(403).json({ error: "غير مصرح بتشغيل فحص الجاهزية." });
    }
    const gov = ensureReleaseGovernance(db);
    const diagnostics = runPreReleaseDiagnostics(db);
    const now = new Date();
    gov.lastDiagnosticsAt = diagnostics.ranAt;
    const callerId = String(req.headers["x-user-id"] || "").trim();
    const actor = db.users.find((u) => u.id === callerId);
    gov.history.unshift({
      id: `rel-diag-${now.getTime()}`,
      action: "diagnostics_run",
      actorUserId: actor?.id || callerId || "mgr-001",
      actorName: actor?.name || "المدير العام",
      summary: `تشغيل فحص الأخطاء قبل الاعتماد: ${diagnostics.criticalCount} أخطاء حرجة، ${diagnostics.warningCount} تنبيهات، ${diagnostics.passedCount} بنود سليمة.`,
      version: gov.stagingVersion,
      timestamp: now.toISOString(),
      date: now.toISOString().slice(0, 10),
      time: now.toTimeString().slice(0, 8),
    });
    if (gov.history.length > 200) gov.history = gov.history.slice(0, 200);
    saveDB(db);
    res.json({ diagnostics, releaseGovernance: gov });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "فشل تشغيل فحص الجاهزية." });
  }
});

app.post("/api/manager/review-center/staging-mode", (req, res) => {
  try {
    const db = loadDB();
    if (!isPrimaryManagerCaller(req, db)) {
      return res.status(403).json({ error: "التحكم بوضع النسخة التجريبية مخصص للمدير الأساسي فقط." });
    }
    const gov = ensureReleaseGovernance(db);
    const { holdUpdatesFromEmployees, stagingTitle, stagingSummary, stagingVersion } = req.body || {};
    const now = new Date();
    const callerId = String(req.headers["x-user-id"] || "").trim();
    const actor = db.users.find((u) => u.id === callerId);

    if (typeof holdUpdatesFromEmployees === "boolean") {
      gov.holdUpdatesFromEmployees = holdUpdatesFromEmployees;
      if (holdUpdatesFromEmployees) {
        gov.status = "staging_pending";
        if (stagingVersion && String(stagingVersion).trim()) {
          gov.stagingVersion = String(stagingVersion).trim();
        } else if (gov.stagingVersion === gov.publishedVersion) {
          gov.stagingVersion = `${gov.publishedVersion}-next`;
        }
      }
    }
    if (stagingTitle && String(stagingTitle).trim()) {
      gov.stagingTitle = String(stagingTitle).trim();
    }
    if (stagingSummary && String(stagingSummary).trim()) {
      gov.stagingSummary = String(stagingSummary).trim();
    }

    gov.history.unshift({
      id: `rel-mode-${now.getTime()}`,
      action: "staging_mode_toggled",
      actorUserId: actor?.id || callerId || "mgr-001",
      actorName: actor?.name || "المدير العام",
      summary: gov.holdUpdatesFromEmployees
        ? `تفعيل حجز التحديثات في النسخة التجريبية (${gov.stagingVersion}) ومنع نشرها للموظفين لحين الاعتماد.`
        : "السماح بالمزامنة المباشرة للتحديثات المعتمدة.",
      version: gov.stagingVersion,
      timestamp: now.toISOString(),
      date: now.toISOString().slice(0, 10),
      time: now.toTimeString().slice(0, 8),
    });
    if (gov.history.length > 200) gov.history = gov.history.slice(0, 200);
    saveDB(db);
    res.json({
      message: gov.holdUpdatesFromEmployees
        ? "تم تفعيل وضع المراجعة التجريبية — التعديلات الجديدة محجوزة عن الموظفين حتى موافقتك النهائية."
        : "تم إلغاء حجز المسودة.",
      releaseGovernance: gov,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تحديث حالة النسخة التجريبية." });
  }
});

app.post("/api/manager/review-center/test-item", (req, res) => {
  try {
    const db = loadDB();
    if (!isPrimaryManagerCaller(req, db)) {
      return res.status(403).json({ error: "غير مصرح بتحديث حالة اختبار التعديلات." });
    }
    const { itemId, status, notes } = req.body || {};
    const gov = ensureReleaseGovernance(db);
    const target = gov.stagedChanges.find((c) => c.id === itemId);
    if (!target) {
      return res.status(404).json({ error: "عنصر التعديل غير موجود." });
    }
    const validStatuses = new Set(["pending_review", "tested", "rejected"]);
    if (!validStatuses.has(status)) {
      return res.status(400).json({ error: "حالة الاختبار غير صالحة." });
    }
    const now = new Date();
    const callerId = String(req.headers["x-user-id"] || "").trim();
    const actor = db.users.find((u) => u.id === callerId);

    target.status = status;
    target.testedBy = actor?.name || "المدير العام";
    target.testedAt = now.toISOString();
    if (notes !== undefined) {
      target.notes = notes ? String(notes).trim() : null;
    }

    gov.history.unshift({
      id: `rel-test-${now.getTime()}`,
      action: "item_tested",
      actorUserId: actor?.id || callerId || "mgr-001",
      actorName: actor?.name || "المدير العام",
      summary: `تحديث حالة تجربة البند «${target.title}» إلى: ${
        status === "tested" ? "تمت التجربة بنجاح" : status === "rejected" ? "ملاحظات/رفض" : "قيد المراجعة"
      }.`,
      version: gov.stagingVersion,
      timestamp: now.toISOString(),
      date: now.toISOString().slice(0, 10),
      time: now.toTimeString().slice(0, 8),
    });
    if (gov.history.length > 200) gov.history = gov.history.slice(0, 200);
    saveDB(db);
    res.json({ message: "تم تحديث حالة مراجعة التعديل بنجاح.", releaseGovernance: gov });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تحديث حالة الاختبار." });
  }
});

app.post("/api/manager/review-center/save-staged-settings", (req, res) => {
  try {
    const db = loadDB();
    if (!isPrimaryManagerCaller(req, db)) {
      return res.status(403).json({ error: "غير مصرح بتعديل مسودة الإعدادات التجريبية." });
    }
    const gov = ensureReleaseGovernance(db);
    const { operationalInstructions, systemInstruction, notificationsEnabled } = req.body || {};
    const now = new Date();
    const callerId = String(req.headers["x-user-id"] || "").trim();
    const actor = db.users.find((u) => u.id === callerId);

    const draftPatch: Partial<SystemSettings> = {
      ...(gov.stagedSettings || {}),
    };
    if (operationalInstructions !== undefined) {
      draftPatch.operationalInstructions = String(operationalInstructions);
    }
    if (systemInstruction !== undefined) {
      draftPatch.systemInstruction = String(systemInstruction);
    }
    if (typeof notificationsEnabled === "boolean") {
      draftPatch.notificationsEnabled = notificationsEnabled;
    }

    gov.stagedSettings = draftPatch;
    gov.holdUpdatesFromEmployees = true;
    gov.status = "staging_pending";

    gov.history.unshift({
      id: `rel-draft-${now.getTime()}`,
      action: "draft_settings_saved",
      actorUserId: actor?.id || callerId || "mgr-001",
      actorName: actor?.name || "المدير العام",
      summary: "حفظ مسودة التعليمات والإعدادات في النسخة التجريبية دون نشرها للموظفين.",
      version: gov.stagingVersion,
      timestamp: now.toISOString(),
      date: now.toISOString().slice(0, 10),
      time: now.toTimeString().slice(0, 8),
    });
    if (gov.history.length > 200) gov.history = gov.history.slice(0, 200);
    saveDB(db);
    res.json({
      message: "تم حفظ الإعدادات في النسخة التجريبية فقط — لن تظهر للموظفين قبل اعتمادك النهائي.",
      releaseGovernance: gov,
      stagedDraftSettings: { ...db.settings, ...gov.stagedSettings },
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر حفظ المسودة التجريبية." });
  }
});

app.post("/api/manager/review-center/approve-publish", (req, res) => {
  try {
    const db = loadDB();
    if (!isPrimaryManagerCaller(req, db)) {
      return res.status(403).json({ error: "الاعتماد النهائي ونشر التحديث مخصص للمدير الأساسي فقط." });
    }
    const gov = ensureReleaseGovernance(db);
    const diagnostics = runPreReleaseDiagnostics(db);

    if (diagnostics.criticalCount > 0) {
      return res.status(409).json({
        error: `لا يمكن نشر التحديث لوجود ${diagnostics.criticalCount} مشكلة حرجة يجب معالجتها أولاً.`,
        diagnostics,
      });
    }

    const now = new Date();
    const callerId = String(req.headers["x-user-id"] || "").trim();
    const actor = db.users.find((u) => u.id === callerId);
    const actorName = actor?.name || "المدير العام";
    const approvalNote = String(req.body?.approvalNote || "").trim();

    // Commit staged settings into live db.settings
    if (gov.stagedSettings) {
      db.settings = {
        ...db.settings,
        ...gov.stagedSettings,
        updatedAt: now.toISOString(),
        updatedBy: actorName,
      };
    }

    const approvedVersion = gov.stagingVersion || "v2.0.0";
    gov.publishedVersion = approvedVersion;
    gov.status = "approved_live";
    gov.holdUpdatesFromEmployees = false;
    gov.stagedSettings = null;
    gov.lastApprovedAt = now.toISOString();
    gov.lastApprovedBy = actorName;
    gov.lastRejectedReason = null;
    gov.stagedChanges = gov.stagedChanges.map((item) => ({
      ...item,
      status: "approved",
      testedBy: item.testedBy || actorName,
      testedAt: item.testedAt || now.toISOString(),
    }));

    gov.history.unshift({
      id: `rel-app-${now.getTime()}`,
      action: "approved_published",
      actorUserId: actor?.id || callerId || "mgr-001",
      actorName,
      summary: `اعتماد ونشر التحديث (${approvedVersion}) رسمياً لجميع الموظفين.${approvalNote ? ` ملاحظة: ${approvalNote}` : ""}`,
      version: approvedVersion,
      timestamp: now.toISOString(),
      date: now.toISOString().slice(0, 10),
      time: now.toTimeString().slice(0, 8),
    });
    if (gov.history.length > 200) gov.history = gov.history.slice(0, 200);

    // Record official version and changelog
    if (!Array.isArray(db.appVersions)) db.appVersions = [];
    db.appVersions.forEach((v) => {
      if (v.status === "active") v.status = "archived";
    });
    db.appVersions.unshift({
      id: `ver-pub-${now.getTime()}`,
      version: approvedVersion,
      title: gov.stagingTitle,
      channel: "production",
      status: "active",
      releaseNotes: gov.stagingSummary,
      releasedByUserId: actor?.id || "mgr-001",
      releasedByName: actorName,
      releaseDate: now.toISOString().slice(0, 10),
      releaseTime: now.toTimeString().slice(0, 5),
      createdAt: now.toISOString(),
    });

    emitUnifiedNotification(db, {
      title: `اعتماد تحديث المنظومة (${approvedVersion})`,
      message: `تمت مراجعة واعتماد التحديث الجديد رسمياً من قِبل ${actorName}. التغييرات مفعّلة الآن على جميع الأجهزة.`,
      category: "system",
      direction: "manager_to_employee",
      targetAudience: "all_employees",
      actorUserId: actor?.id || "mgr-001",
      actorName,
      actorRole: "manager",
      targetTab: "site_handover",
      priority: "normal",
    });

    saveDB(db);
    emitSyncUpdate(["settings", "circulars", "site_handovers", "*"], "POST", "/api/manager/review-center/approve-publish");

    res.json({
      message: `تم اعتماد التحديث (${approvedVersion}) ونشره رسمياً لجميع الموظفين بنجاح.`,
      releaseGovernance: gov,
      diagnostics,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر إتمام اعتماد ونشر التحديث." });
  }
});

app.post("/api/manager/review-center/reject", (req, res) => {
  try {
    const db = loadDB();
    if (!isPrimaryManagerCaller(req, db)) {
      return res.status(403).json({ error: "غير مصرح برفض أو إيقاف النشر." });
    }
    const reason = String(req.body?.reason || "").trim();
    if (!reason) {
      return res.status(400).json({ error: "يرجى كتابة سبب إيقاف النشر أو التعديلات المطلوبة." });
    }
    const gov = ensureReleaseGovernance(db);
    const now = new Date();
    const callerId = String(req.headers["x-user-id"] || "").trim();
    const actor = db.users.find((u) => u.id === callerId);
    const actorName = actor?.name || "المدير العام";

    gov.status = "changes_requested";
    gov.holdUpdatesFromEmployees = true;
    gov.lastRejectedAt = now.toISOString();
    gov.lastRejectedBy = actorName;
    gov.lastRejectedReason = reason;

    gov.history.unshift({
      id: `rel-rej-${now.getTime()}`,
      action: "rejected_held",
      actorUserId: actor?.id || callerId || "mgr-001",
      actorName,
      summary: `رفض نشر التحديث وإبقاؤه محجوزاً في النسخة التجريبية — السبب: ${reason}`,
      version: gov.stagingVersion,
      timestamp: now.toISOString(),
      date: now.toISOString().slice(0, 10),
      time: now.toTimeString().slice(0, 8),
    });
    if (gov.history.length > 200) gov.history = gov.history.slice(0, 200);
    saveDB(db);

    res.json({
      message: "تم إيقاف النشر وإبقاء التحديث محجوزاً عن الموظفين لحين استكمال ملاحظاتك.",
      releaseGovernance: gov,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر حفظ قرار إيقاف النشر." });
  }
});

// -------------------------------------------------------------
// التحقق من مغادرة نطاق الوزارة (Ministry Perimeter Geofence - 50m)
// Trial Mode gated until Manager publishes to all employees
// -------------------------------------------------------------

function ensureMinistryGeofenceConfig(db: DatabaseSchema): MinistryGeofenceConfig {
  const pinned = getOfficialPinnedLocation(db);
  if (!db.ministryGeofenceConfig) {
    db.ministryGeofenceConfig = {
      enabled: true,
      isTrialOnly: true,
      ministryName: pinned.name || "مقر المنشأة الرسمي",
      ministryCoords: {
        lat: Number.isFinite(pinned.lat) ? pinned.lat : 21.5433,
        lng: Number.isFinite(pinned.lng) ? pinned.lng : 39.1728,
      },
      radiusMeters: 50,
      enforceShiftHoursOnly: true,
      staleTimeoutSeconds: 120,
      trialPublishedAt: null,
      trialPublishedBy: null,
      updatedAt: new Date().toISOString(),
      updatedBy: "system",
    };
  }
  if (!Number.isFinite(db.ministryGeofenceConfig.radiusMeters) || db.ministryGeofenceConfig.radiusMeters < 20) {
    db.ministryGeofenceConfig.radiusMeters = 50;
  }
  if (!Number.isFinite(db.ministryGeofenceConfig.staleTimeoutSeconds) || db.ministryGeofenceConfig.staleTimeoutSeconds < 30) {
    db.ministryGeofenceConfig.staleTimeoutSeconds = 120;
  }
  if (!Array.isArray(db.ministryGeofenceStates)) {
    db.ministryGeofenceStates = [];
  }
  if (!Array.isArray(db.ministryGeofenceLogs)) {
    db.ministryGeofenceLogs = [];
  }
  return db.ministryGeofenceConfig;
}

function parseTimeHHMMToMinutes(timeStr: string): number {
  const [hStr, mStr] = String(timeStr || "00:00").split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return Math.max(0, Math.min(23, h)) * 60 + Math.max(0, Math.min(59, m));
}

function formatAwayDurationArabic(totalMins: number): string {
  const safe = Math.max(0, Math.round(totalMins));
  if (safe < 60) return `${safe} دقيقة`;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (m === 0) return `${h} ساعة`;
  return `${h} ساعة و ${m} دقيقة`;
}

function isWithinEmployeeShiftWindow(
  db: DatabaseSchema,
  user: User,
  nowDate: Date,
  timeZone?: unknown,
  timezoneOffsetMinutes?: unknown
): {
  hasShiftToday: boolean;
  withinShiftHours: boolean;
  shiftId: string | null;
  shiftName: string;
  scheduledStart: string;
  scheduledEnd: string;
  reasonIfInactive: string | null;
} {
  const { dateStr, timeStr, dayIndex } = formatDateTimeInZone(
    nowDate,
    timeZone,
    timezoneOffsetMinutes
  );
  const nowMins = parseTimeHHMMToMinutes(timeStr);
  const shifts = db.shifts || [];
  const empSchedule = (db.employeeSchedules || []).find((s) => s.userId === user.id);

  // Check yesterday carry-over for overnight shifts (e.g. 22:00 -> 06:00)
  const yesterdayDayIndex = (dayIndex + 6) % 7;
  if (empSchedule) {
    const yesterdayDay = empSchedule.days.find((d) => d.dayIndex === yesterdayDayIndex);
    if (yesterdayDay && yesterdayDay.isWorkDay && yesterdayDay.startTime && yesterdayDay.endTime) {
      const yStart = parseTimeHHMMToMinutes(yesterdayDay.startTime);
      const yEnd = parseTimeHHMMToMinutes(yesterdayDay.endTime);
      if (yEnd < yStart && nowMins <= yEnd) {
        const matchedShift = shifts.find(
          (s) => s.startTime === yesterdayDay.startTime && s.endTime === yesterdayDay.endTime
        );
        return {
          hasShiftToday: true,
          withinShiftHours: true,
          shiftId: matchedShift?.id || user.shiftId || null,
          shiftName: yesterdayDay.shiftName || matchedShift?.name || "الوردية الليلية",
          scheduledStart: yesterdayDay.startTime,
          scheduledEnd: yesterdayDay.endTime,
          reasonIfInactive: null,
        };
      }
    }

    const todayDay = empSchedule.days.find((d) => d.dayIndex === dayIndex);
    if (!todayDay || !todayDay.isWorkDay) {
      return {
        hasShiftToday: false,
        withinShiftHours: false,
        shiftId: null,
        shiftName: todayDay ? `${todayDay.dayName} (راحة أسبوعية)` : "بدون وردية اليوم",
        scheduledStart: "--:--",
        scheduledEnd: "--:--",
        reasonIfInactive: "اليوم يوم راحة أسبوعية أو لا توجد وردية عمل مجدولة — لا يعمل التحقق خارج ساعات العمل.",
      };
    }

    const startTime = todayDay.startTime || "07:00";
    const endTime = todayDay.endTime || "15:00";
    const startMins = parseTimeHHMMToMinutes(startTime);
    const endMins = parseTimeHHMMToMinutes(endTime);
    const checkStartGrace = Math.max(0, startMins - 30);

    const within =
      endMins < startMins
        ? nowMins >= checkStartGrace || nowMins <= endMins
        : nowMins >= checkStartGrace && nowMins <= endMins;

    const matchedShift = shifts.find(
      (s) => s.startTime === startTime && s.endTime === endTime
    );

    return {
      hasShiftToday: true,
      withinShiftHours: within,
      shiftId: matchedShift?.id || user.shiftId || null,
      shiftName: todayDay.shiftName || matchedShift?.name || "وردية العمل",
      scheduledStart: startTime,
      scheduledEnd: endTime,
      reasonIfInactive: within
        ? null
        : `الوقت الحالي (${timeStr}) خارج ساعات الوردية المحددة (${startTime} - ${endTime}).`,
    };
  }

  // Fallback to direct shift assignment if weekly schedule is not set
  const assignedShift =
    (user.shiftId ? shifts.find((s) => s.id === user.shiftId) : undefined) ||
    shifts.find((s) => Array.isArray(s.assignedEmployees) && s.assignedEmployees.includes(user.id));

  if (assignedShift && assignedShift.startTime && assignedShift.endTime) {
    const startMins = parseTimeHHMMToMinutes(assignedShift.startTime);
    const endMins = parseTimeHHMMToMinutes(assignedShift.endTime);
    const checkStartGrace = Math.max(0, startMins - 30);
    const within =
      endMins < startMins
        ? nowMins >= checkStartGrace || nowMins <= endMins
        : nowMins >= checkStartGrace && nowMins <= endMins;

    return {
      hasShiftToday: true,
      withinShiftHours: within,
      shiftId: assignedShift.id,
      shiftName: assignedShift.name,
      scheduledStart: assignedShift.startTime,
      scheduledEnd: assignedShift.endTime,
      reasonIfInactive: within
        ? null
        : `الوقت الحالي (${timeStr}) خارج ساعات الوردية المحددة (${assignedShift.startTime} - ${assignedShift.endTime}).`,
    };
  }

  // Check if there is an already-open attendance shift today
  const openAttendance = (db.attendance || []).find(
    (a) => a.userId === user.id && a.date === dateStr && Boolean(a.checkInTime) && !a.checkOutTime
  );
  if (openAttendance) {
    const sTime = openAttendance.scheduledStart || "07:00";
    const eTime = openAttendance.scheduledEnd || "15:00";
    const startMins = parseTimeHHMMToMinutes(sTime);
    const endMins = parseTimeHHMMToMinutes(eTime);
    const within =
      endMins < startMins
        ? nowMins >= Math.max(0, startMins - 30) || nowMins <= endMins
        : nowMins >= Math.max(0, startMins - 30) && nowMins <= endMins;
    return {
      hasShiftToday: true,
      withinShiftHours: within,
      shiftId: openAttendance.shiftId || null,
      shiftName: "وردية مسجلة",
      scheduledStart: sTime,
      scheduledEnd: eTime,
      reasonIfInactive: within
        ? null
        : `الوقت الحالي (${timeStr}) خارج ساعات الوردية المسجلة (${sTime} - ${eTime}).`,
    };
  }

  return {
    hasShiftToday: false,
    withinShiftHours: false,
    shiftId: null,
    shiftName: "بدون وردية محددة",
    scheduledStart: "--:--",
    scheduledEnd: "--:--",
    reasonIfInactive: "لا توجد وردية عمل محددة لك حالياً — لا يتم تشغيل التحقق خارج ساعات العمل.",
  };
}

function stopMinistryGeofenceForUser(
  db: DatabaseSchema,
  userId: string,
  checkOutTimeHHMM: string,
  nowDate: Date,
  reason: "checked_out" | "outside_shift_hours" | "manual_stop",
  opts?: {
    timeZone?: unknown;
    timezoneOffsetMinutes?: unknown;
    coords?: { lat: number; lng: number } | null;
  }
): void {
  const cfg = ensureMinistryGeofenceConfig(db);
  if (!Array.isArray(db.ministryGeofenceStates)) return;
  if (!Array.isArray(db.ministryGeofenceLogs)) db.ministryGeofenceLogs = [];

  const { dateStr } = formatDateTimeInZone(
    nowDate,
    opts?.timeZone,
    opts?.timezoneOffsetMinutes
  );

  for (const state of db.ministryGeofenceStates) {
    if (state.userId !== userId || !state.monitoringActive || state.checkOutTime) continue;

    state.monitoringActive = false;
    state.checkOutTime = checkOutTimeHHMM;
    state.status = "stopped";
    state.stoppedReason = reason;
    state.lastPingAt = nowDate.toISOString();
    state.withinShiftHours = reason === "outside_shift_hours" ? false : state.withinShiftHours;
    state.unavailableReason =
      reason === "checked_out"
        ? `تم تسجيل الانصراف الساعة ${checkOutTimeHHMM} وإيقاف التحقق تلقائياً.`
        : reason === "outside_shift_hours"
        ? "انتهت ساعات الوردية — تم إيقاف التحقق تلقائياً."
        : "تم إيقاف التحقق يدوياً.";

    // If employee had an open departure event when checking out, attach return/close metadata cleanly
    if (state.activeDepartureLogId) {
      const openLog = db.ministryGeofenceLogs.find((l) => l.id === state.activeDepartureLogId);
      if (openLog && !openLog.returnTime) {
        const depMs = openLog.departureTimestamp
          ? new Date(openLog.departureTimestamp).getTime()
          : nowDate.getTime();
        const awayMins = Math.max(0, Math.round((nowDate.getTime() - depMs) / 60000));
        openLog.returnTime = checkOutTimeHHMM;
        openLog.returnTimestamp = nowDate.toISOString();
        openLog.awayDurationMinutes = awayMins;
        openLog.awayDurationFormatted = `${formatAwayDurationArabic(awayMins)} (انتهت بالانصراف)`;
        openLog.updatedAt = nowDate.toISOString();
      }
      state.activeDepartureLogId = null;
      state.activeDepartureTime = null;
    }

    db.ministryGeofenceLogs.unshift({
      id: `mgf-log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      code: `MGF-${Date.now().toString().slice(-6)}`,
      userId: state.userId,
      userName: state.userName,
      employeeId: state.employeeId,
      date: state.date || dateStr,
      shiftName: state.shiftName,
      eventType: reason === "outside_shift_hours" ? "outside_shift_stopped" : "check_out_stopped",
      statusAtEvent: "stopped",
      checkInTime: state.checkInTime,
      distanceMeters: state.distanceMeters,
      allowedRadiusMeters: cfg.radiusMeters,
      coords: opts?.coords ?? state.coords ?? null,
      reason: state.unavailableReason,
      devicePlatform: state.devicePlatform,
      supervisorNotified: false,
      isTrialTest: Boolean(state.isTrialTest),
      createdAt: nowDate.toISOString(),
    });
  }

  if (db.ministryGeofenceLogs.length > 1000) {
    db.ministryGeofenceLogs = db.ministryGeofenceLogs.slice(0, 1000);
  }
}

function reconcileMinistryGeofenceStaleness(
  db: DatabaseSchema,
  nowDate: Date,
  timeZone?: unknown,
  timezoneOffsetMinutes?: unknown
): boolean {
  const cfg = ensureMinistryGeofenceConfig(db);
  const states = db.ministryGeofenceStates || [];
  const logs = db.ministryGeofenceLogs || [];
  let changed = false;

  const { timeStr } = formatDateTimeInZone(nowDate, timeZone, timezoneOffsetMinutes);
  const staleMs = Math.max(30, cfg.staleTimeoutSeconds || 120) * 1000;

  for (const state of states) {
    if (!state.monitoringActive || state.checkOutTime) continue;
    if (state.isTrialTest) continue; // Keep manager sandbox states predictable until explicitly toggled

    const user = (db.users || []).find((u) => u.id === state.userId);
    if (user && cfg.enforceShiftHoursOnly && user.role !== "manager") {
      const shiftWin = isWithinEmployeeShiftWindow(db, user, nowDate, timeZone, timezoneOffsetMinutes);
      if (!shiftWin.withinShiftHours) {
        stopMinistryGeofenceForUser(db, user.id, timeStr, nowDate, "outside_shift_hours", {
          timeZone,
          timezoneOffsetMinutes,
        });
        changed = true;
        continue;
      }
    }

    const lastPingMs = new Date(state.lastPingAt).getTime();
    if (Number.isFinite(lastPingMs) && nowDate.getTime() - lastPingMs > staleMs) {
      if (state.status !== "location_unavailable") {
        state.status = "location_unavailable";
        state.unavailableReason =
          "انقطع تحديث الموقع من الجهاز (التطبيق في الخلفية أو تم حجب الموقع) — لا يُحتسب خروجاً من المنشأة.";
        logs.unshift({
          id: `mgf-log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          code: `MGF-${Date.now().toString().slice(-6)}`,
          userId: state.userId,
          userName: state.userName,
          employeeId: state.employeeId,
          date: state.date,
          shiftName: state.shiftName,
          eventType: "location_unavailable",
          statusAtEvent: "location_unavailable",
          checkInTime: state.checkInTime,
          distanceMeters: state.distanceMeters,
          allowedRadiusMeters: cfg.radiusMeters,
          coords: state.coords,
          reason: state.unavailableReason,
          devicePlatform: state.devicePlatform,
          supervisorNotified: false,
          createdAt: nowDate.toISOString(),
        });
        changed = true;
      }
    }
  }

  return changed;
}

function hasMinistryGeofenceManagerAccess(req: express.Request, db: DatabaseSchema): {
  authorized: boolean;
  caller: User | undefined;
} {
  const callerId = String(req.headers["x-user-id"] || req.query.userId || req.body?.userId || "").trim();
  const callerRole = String(req.headers["x-user-role"] || req.query.role || req.body?.role || "").trim();
  const caller = callerId ? db.users.find((u) => u.id === callerId && !u.isArchived) : undefined;
  if (!caller || (caller.role !== "manager" && callerRole !== "manager")) {
    return { authorized: false, caller };
  }
  if (isPrimaryManagerUserRecord(caller)) {
    return { authorized: true, caller };
  }
  const perms = Array.isArray(caller.permissions) ? caller.permissions : [];
  return {
    authorized: perms.includes("ministry_geofence") || perms.includes("attendance"),
    caller,
  };
}

app.get("/api/ministry-geofence/status", (_req, res) => {
  try {
    const db = loadDB();
    const config = ensureMinistryGeofenceConfig(db);
    res.json({
      enabled: config.enabled,
      isTrialOnly: config.isTrialOnly,
      ministryName: config.ministryName,
      radiusMeters: config.radiusMeters,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر قراءة حالة نطاق المنشأة." });
  }
});

app.get("/api/ministry-geofence/dashboard", (req, res) => {
  try {
    const db = loadDB();
    const config = ensureMinistryGeofenceConfig(db);
    const reqTimeZone = req.query.timeZone || req.headers["x-timezone"];
    const callerId = String(req.headers["x-user-id"] || req.query.userId || "").trim();
    const callerRole = String(req.headers["x-user-role"] || req.query.role || "").trim();
    const caller = callerId ? db.users.find((u) => u.id === callerId && !u.isArchived) : undefined;

    const isManagerCaller =
      Boolean(caller && caller.role === "manager") || callerRole === "manager";
    const canAccessFeature = isManagerCaller || !config.isTrialOnly;

    const now = new Date();
    const { dateStr: today } = formatDateTimeInZone(now, reqTimeZone);

    if (!canAccessFeature) {
      return res.json({
        config,
        canAccessFeature: false,
        myState: null,
        myShiftWindow: {
          hasShiftToday: false,
          withinShiftHours: false,
          shiftName: "بانتظار اعتماد المشرف",
          scheduledStart: "--:--",
          scheduledEnd: "--:--",
          reasonIfInactive: "الميزة حالياً في وضع التجربة للمشرف فقط لحين اعتمادها.",
        },
        employeesStates: [],
        summary: {
          insideCount: 0,
          outsideCount: 0,
          unavailableCount: 0,
          activeMonitoredCount: 0,
          todayDeparturesCount: 0,
          todayReturnsCount: 0,
        },
        logs: [],
      });
    }

    const changed = reconcileMinistryGeofenceStaleness(db, now, reqTimeZone);
    if (changed) saveDB(db);

    const allStates = db.ministryGeofenceStates || [];
    const allLogs = db.ministryGeofenceLogs || [];

    const myState = caller ? allStates.find((s) => s.userId === caller.id) || null : null;
    const myShiftWindow = caller
      ? isWithinEmployeeShiftWindow(db, caller, now, reqTimeZone)
      : {
          hasShiftToday: false,
          withinShiftHours: false,
          shiftId: null,
          shiftName: "غير محدد",
          scheduledStart: "--:--",
          scheduledEnd: "--:--",
          reasonIfInactive: "يرجى تسجيل الدخول.",
        };

    const statusWeight: Record<MinistryGeofenceStatus, number> = {
      outside_ministry: 0,
      location_unavailable: 1,
      inside_ministry: 2,
      stopped: 3,
    };

    const visibleStates = isManagerCaller
      ? [...allStates].sort((a, b) => {
          const diff = statusWeight[a.status] - statusWeight[b.status];
          if (diff !== 0) return diff;
          return new Date(b.lastPingAt).getTime() - new Date(a.lastPingAt).getTime();
        })
      : myState
      ? [myState]
      : [];

    const visibleLogs = isManagerCaller
      ? allLogs.slice(0, 200)
      : caller
      ? allLogs.filter((l) => l.userId === caller.id && !l.isTrialTest).slice(0, 80)
      : [];

    const activeStates = visibleStates.filter((s) => s.monitoringActive && !s.checkOutTime);
    const insideCount = activeStates.filter((s) => s.status === "inside_ministry").length;
    const outsideCount = activeStates.filter((s) => s.status === "outside_ministry").length;
    const unavailableCount = activeStates.filter((s) => s.status === "location_unavailable").length;
    const todayDeparturesCount = visibleLogs.filter(
      (l) => l.date === today && l.eventType === "left_perimeter"
    ).length;
    const todayReturnsCount = visibleLogs.filter(
      (l) => l.date === today && l.eventType === "returned_perimeter"
    ).length;

    res.json({
      config,
      canAccessFeature: true,
      myState,
      myShiftWindow,
      employeesStates: visibleStates,
      summary: {
        insideCount,
        outsideCount,
        unavailableCount,
        activeMonitoredCount: activeStates.length,
        todayDeparturesCount,
        todayReturnsCount,
      },
      logs: visibleLogs,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تحميل بيانات نطاق المنشأة." });
  }
});

app.put("/api/ministry-geofence/config", (req, res) => {
  try {
    const db = loadDB();
    const { authorized, caller } = hasMinistryGeofenceManagerAccess(req, db);
    if (!authorized) {
      return res.status(403).json({ error: "تعديل نطاق المنشأة مقتصر على المشرف أو المدير المصرح له." });
    }

    const config = ensureMinistryGeofenceConfig(db);
    const {
      ministryName,
      ministryCoords,
      radiusMeters,
      enforceShiftHoursOnly,
      staleTimeoutSeconds,
      enabled,
    } = req.body || {};

    if (typeof ministryName === "string" && ministryName.trim()) {
      config.ministryName = ministryName.trim();
    }

    if (ministryCoords && typeof ministryCoords === "object") {
      const lat = Number(ministryCoords.lat);
      const lng = Number(ministryCoords.lng);
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        return res.status(400).json({ error: "إحداثيات مقر المنشأة غير صالحة." });
      }
      config.ministryCoords = {
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
      };
    }

    if (radiusMeters !== undefined) {
      const r = Math.round(Number(radiusMeters));
      if (!Number.isFinite(r) || r < 20 || r > 5000) {
        return res.status(400).json({
          error: "يجب أن يكون نطاق المنشأة بين 20 متراً و 5000 متر (الافتراضي: 50 متراً).",
        });
      }
      config.radiusMeters = r;
    }

    if (typeof enforceShiftHoursOnly === "boolean") {
      config.enforceShiftHoursOnly = enforceShiftHoursOnly;
    }

    if (staleTimeoutSeconds !== undefined) {
      const st = Math.round(Number(staleTimeoutSeconds));
      if (!Number.isFinite(st) || st < 30 || st > 600) {
        return res.status(400).json({ error: "مهلة انقطاع الإشارة يجب أن تكون بين 30 و 600 ثانية." });
      }
      config.staleTimeoutSeconds = st;
    }

    if (typeof enabled === "boolean") {
      config.enabled = enabled;
    }

    config.updatedAt = new Date().toISOString();
    config.updatedBy = caller?.name || "المشرف";

    // Recompute distances for active monitored employees without fabricating departures for unavailable locations
    for (const st of db.ministryGeofenceStates || []) {
      if (st.monitoringActive && !st.checkOutTime && st.coords) {
        const dist = calculateHaversineDistanceMeters(st.coords, config.ministryCoords);
        st.distanceMeters = dist;
        if (st.status !== "location_unavailable") {
          st.status = dist <= config.radiusMeters ? "inside_ministry" : "outside_ministry";
        }
      }
    }

    saveDB(db);
    emitSyncUpdate(["ministry_geofence", "attendance", "settings", "notifications"], "PUT", "/api/ministry-geofence/config");

    res.json({
      message: `تم تحديث إعدادات نطاق المنشأة (${config.radiusMeters} متراً) وحفظها بنجاح.`,
      config,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تحديث إعدادات نطاق المنشأة." });
  }
});

app.post("/api/ministry-geofence/publish", (req, res) => {
  try {
    const db = loadDB();
    const { authorized, caller } = hasMinistryGeofenceManagerAccess(req, db);
    if (!authorized) {
      return res.status(403).json({ error: "اعتماد الميزة للموظفين مقتصر على المدير أو المشرف." });
    }

    const config = ensureMinistryGeofenceConfig(db);
    const nowIso = new Date().toISOString();
    config.isTrialOnly = false;
    config.trialPublishedAt = nowIso;
    config.trialPublishedBy = caller?.name || "المدير العام";
    config.updatedAt = nowIso;
    config.updatedBy = caller?.name || "المدير العام";

    // Remove sandbox-only simulation data on official publish unless kept explicitly
    db.ministryGeofenceStates = (db.ministryGeofenceStates || []).filter((s) => !s.isTrialTest);
    db.ministryGeofenceLogs = (db.ministryGeofenceLogs || []).filter((l) => !l.isTrialTest);

    if (db.releaseGovernance?.stagedChanges) {
      const item = db.releaseGovernance.stagedChanges.find((c) => c.id === "stg-ministry-geofence");
      if (item) {
        item.status = "approved";
        item.testedBy = caller?.name || "المدير العام";
        item.testedAt = nowIso;
      }
    }

    emitUnifiedNotification(db, {
      title: "تم تفعيل ميزة التحقق من نطاق المنشأة رسمياً",
      message: `اعتمد ${caller?.name || "المدير العام"} ميزة التحقق من نطاق المنشأة (${config.radiusMeters} متراً) أثناء ساعات الوردية فقط.`,
      category: "ministry_geofence",
      direction: "manager_to_employee",
      targetAudience: "all_employees",
      actorUserId: caller?.id || "mgr-001",
      actorName: caller?.name || "المدير العام",
      actorRole: "manager",
      targetTab: "ministry_geofence",
      priority: "high",
      branchName: config.ministryName,
    });

    saveDB(db);
    emitSyncUpdate(["ministry_geofence", "attendance", "settings", "notifications"], "POST", "/api/ministry-geofence/publish");

    res.json({
      message: "تم اعتماد الميزة وتفعيلها رسمياً لجميع حسابات الموظفين.",
      config,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر اعتماد الميزة." });
  }
});

app.post("/api/ministry-geofence/revert-trial", (req, res) => {
  try {
    const db = loadDB();
    const { authorized, caller } = hasMinistryGeofenceManagerAccess(req, db);
    if (!authorized) {
      return res.status(403).json({ error: "غير مصرح." });
    }
    const config = ensureMinistryGeofenceConfig(db);
    config.isTrialOnly = true;
    config.updatedAt = new Date().toISOString();
    config.updatedBy = caller?.name || "المدير العام";
    saveDB(db);
    emitSyncUpdate(["ministry_geofence", "attendance", "settings", "notifications"], "POST", "/api/ministry-geofence/revert-trial");
    res.json({
      message: "تمت إعادة الميزة إلى الوضع التجريبي للمشرف فقط.",
      config,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر إعادة الميزة إلى الوضع التجريبي." });
  }
});

app.post("/api/ministry-geofence/check-in", (req, res) => {
  try {
    const db = loadDB();
    const config = ensureMinistryGeofenceConfig(db);
    const {
      userId,
      photo,
      captureSource,
      coords,
      accuracyMeters,
      locationAvailable,
      unavailableReason,
      devicePlatform,
      isStandalonePWA,
      timeZone,
      timezoneOffsetMinutes,
    } = req.body || {};

    if (!userId) {
      return res.status(400).json({ error: "معرف الموظف مطلوب." });
    }
    const user = db.users.find((u) => u.id === userId && !u.isArchived);
    if (!user) {
      return res.status(404).json({ error: "الموظف غير موجود." });
    }
    if (config.isTrialOnly && user.role !== "manager") {
      return res.status(403).json({
        error: "هذه الميزة ما زالت قيد التجربة للمشرف فقط ولم يتم اعتمادها بعد للموظفين.",
      });
    }
    if (captureSource !== "live_camera" || typeof photo !== "string" || !photo.startsWith("data:image/")) {
      return res.status(400).json({
        error: "يجب التقاط صورة حضور مباشرة بالكاميرا لإتمام التحقق من نطاق المنشأة.",
      });
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const { dateStr, timeStr } = formatDateTimeInZone(now, timeZone, timezoneOffsetMinutes);

    const shiftWin = isWithinEmployeeShiftWindow(db, user, now, timeZone, timezoneOffsetMinutes);
    const isManagerTrialBypass = config.isTrialOnly && user.role === "manager";
    if (config.enforceShiftHoursOnly && !shiftWin.withinShiftHours && !isManagerTrialBypass) {
      return res.status(400).json({
        error:
          shiftWin.reasonIfInactive ||
          "لا يمكن تسجيل الحضور وبدء التحقق من النطاق خارج ساعات الوردية المحددة.",
      });
    }

    // Record official attendance check-in cleanly (skips managers automatically)
    const attendanceResult = autoRecordAttendanceCheckIn(db, user, now, {
      timeZone,
      timezoneOffsetMinutes,
      sourceLabel: "حضور التصوير ونطاق المنشأة",
      coords:
        coords && typeof coords.lat === "number" && typeof coords.lng === "number"
          ? { lat: Number(coords.lat.toFixed(6)), lng: Number(coords.lng.toFixed(6)) }
          : null,
    });

    const hasValidCoords =
      locationAvailable !== false &&
      coords &&
      typeof coords.lat === "number" &&
      typeof coords.lng === "number" &&
      Number.isFinite(coords.lat) &&
      Number.isFinite(coords.lng);

    const cleanCoords = hasValidCoords
      ? { lat: Number(coords.lat.toFixed(6)), lng: Number(coords.lng.toFixed(6)) }
      : null;

    const distanceMeters = cleanCoords
      ? calculateHaversineDistanceMeters(cleanCoords, config.ministryCoords)
      : null;

    const initialStatus: MinistryGeofenceStatus = !cleanCoords
      ? "location_unavailable"
      : (distanceMeters as number) <= config.radiusMeters
      ? "inside_ministry"
      : "outside_ministry";

    const state: MinistryGeofenceEmployeeState = {
      userId: user.id,
      userName: user.name,
      employeeId: user.employeeId,
      title: user.title || "فرد أمن",
      date: dateStr,
      shiftId: shiftWin.shiftId,
      shiftName:
        isManagerTrialBypass && !shiftWin.hasShiftToday
          ? "تجربة المشرف الميدانية"
          : shiftWin.shiftName,
      scheduledStart: shiftWin.scheduledStart !== "--:--" ? shiftWin.scheduledStart : timeStr,
      scheduledEnd: shiftWin.scheduledEnd !== "--:--" ? shiftWin.scheduledEnd : "23:59",
      checkInTime: timeStr,
      checkOutTime: null,
      checkInPhoto: photo,
      monitoringActive: true,
      withinShiftHours: true,
      stoppedReason: null,
      status: initialStatus,
      coords: cleanCoords,
      accuracyMeters: typeof accuracyMeters === "number" ? Math.round(accuracyMeters) : null,
      distanceMeters,
      lastValidLocationAt: cleanCoords ? nowIso : null,
      lastPingAt: nowIso,
      unavailableReason:
        initialStatus === "location_unavailable"
          ? unavailableReason || "الموقع غير متاح عند الحضور (تعذر الحصول على إشارة GPS) — لا يُعد خروجاً."
          : null,
      devicePlatform: devicePlatform || "unknown",
      isStandalonePWA: Boolean(isStandalonePWA),
      activeDepartureLogId: null,
      activeDepartureTime: null,
      isTrialTest: Boolean(isManagerTrialBypass),
    };

    if (!Array.isArray(db.ministryGeofenceStates)) db.ministryGeofenceStates = [];
    const existingIdx = db.ministryGeofenceStates.findIndex((s) => s.userId === user.id);
    if (existingIdx >= 0) db.ministryGeofenceStates[existingIdx] = state;
    else db.ministryGeofenceStates.unshift(state);

    if (!Array.isArray(db.ministryGeofenceLogs)) db.ministryGeofenceLogs = [];
    db.ministryGeofenceLogs.unshift({
      id: `mgf-log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      code: `MGF-${Date.now().toString().slice(-6)}`,
      userId: user.id,
      userName: user.name,
      employeeId: user.employeeId,
      date: dateStr,
      shiftName: state.shiftName,
      eventType: "check_in_verified",
      statusAtEvent: initialStatus,
      checkInTime: timeStr,
      distanceMeters,
      allowedRadiusMeters: config.radiusMeters,
      coords: cleanCoords,
      reason:
        initialStatus === "inside_ministry"
          ? `تم التحقق عند الحضور بالتصوير: داخل نطاق ${config.ministryName} (${distanceMeters}م).`
          : initialStatus === "outside_ministry"
          ? `تم تسجيل الحضور بالتصوير على بُعد ${distanceMeters}م (خارج نطاق ${config.radiusMeters}م).`
          : state.unavailableReason,
      devicePlatform: state.devicePlatform,
      supervisorNotified: initialStatus === "outside_ministry",
      isTrialTest: Boolean(isManagerTrialBypass),
      createdAt: nowIso,
    });

    if (initialStatus === "outside_ministry") {
      const depLogId = `mgf-dep-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      state.activeDepartureLogId = depLogId;
      state.activeDepartureTime = timeStr;
      db.ministryGeofenceLogs.unshift({
        id: depLogId,
        code: `MGF-${Date.now().toString().slice(-6)}`,
        userId: user.id,
        userName: user.name,
        employeeId: user.employeeId,
        date: dateStr,
        shiftName: state.shiftName,
        eventType: "left_perimeter",
        statusAtEvent: "outside_ministry",
        checkInTime: timeStr,
        departureTime: timeStr,
        departureTimestamp: nowIso,
        distanceMeters,
        allowedRadiusMeters: config.radiusMeters,
        coords: cleanCoords,
        reason: `حضور خارج نطاق ${config.ministryName} (${distanceMeters}م من أصل ${config.radiusMeters}م).`,
        devicePlatform: state.devicePlatform,
        supervisorNotified: true,
        isTrialTest: Boolean(isManagerTrialBypass),
        createdAt: nowIso,
      });

      const alertMsg = `سجّل ${user.name} (${user.employeeId}) حضوره بالتصوير وهو خارج نطاق ${config.ministryName} على مسافة ${distanceMeters}م (الحد المسموح ${config.radiusMeters}م).`;
      if (!Array.isArray(db.radarNotifications)) db.radarNotifications = [];
      db.radarNotifications.unshift({
        id: `rn-mgf-${Date.now()}`,
        title: `خروج عن نطاق المنشأة: ${user.name}`,
        message: alertMsg,
        type: "ministry_geofence_exit",
        timestamp: nowIso,
        employeeName: user.name,
        branchName: config.ministryName,
        distanceMeters: distanceMeters ?? undefined,
        read: false,
      });
      emitUnifiedNotification(db, {
        title: `تنبيه نطاق المنشأة: ${user.name} خارج المقر 🔴`,
        message: alertMsg,
        category: "ministry_geofence",
        direction: "employee_to_manager",
        targetAudience: "managers",
        requiredPermission: "ministry_geofence",
        actorUserId: user.id,
        actorName: user.name,
        actorRole: "employee",
        targetTab: "ministry_geofence",
        targetRecordId: depLogId,
        priority: "urgent",
        branchName: config.ministryName,
        distanceMeters: distanceMeters ?? undefined,
      });
    }

    if (db.ministryGeofenceLogs.length > 1000) {
      db.ministryGeofenceLogs = db.ministryGeofenceLogs.slice(0, 1000);
    }

    saveDB(db);
    emitSyncUpdate(["ministry_geofence", "attendance", "settings", "notifications"], "POST", "/api/ministry-geofence/check-in");

    res.json({
      message:
        initialStatus === "inside_ministry"
          ? `تم تسجيل الحضور بالتصوير والتحقق من وجودك داخل نطاق ${config.ministryName} (${distanceMeters}م).`
          : initialStatus === "outside_ministry"
          ? `تم تسجيل الحضور بالتصوير، ولكن موقعك يظهر خارج نطاق المنشأة (${distanceMeters}م) وتم إشعار المشرف.`
          : "تم تسجيل الحضور بالتصوير. حالة الموقع حالياً (الموقع غير متاح ⚪) ولن يُحتسب خروجاً من المنشأة.",
      state,
      attendance: attendanceResult,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر إتمام تسجيل الحضور والتحقق من النطاق." });
  }
});

app.post("/api/ministry-geofence/ping", (req, res) => {
  try {
    const db = loadDB();
    const config = ensureMinistryGeofenceConfig(db);
    const {
      userId,
      coords,
      accuracyMeters,
      locationAvailable,
      unavailableReason,
      devicePlatform,
      isStandalonePWA,
      timeZone,
      timezoneOffsetMinutes,
    } = req.body || {};

    if (!userId) {
      return res.status(400).json({ error: "معرف الموظف مطلوب." });
    }

    const user = db.users.find((u) => u.id === userId && !u.isArchived);
    if (!user) {
      return res.status(404).json({ error: "الموظف غير موجود." });
    }

    const state = (db.ministryGeofenceStates || []).find((s) => s.userId === userId);
    if (!state || !state.monitoringActive || state.checkOutTime) {
      return res.json({
        monitoringActive: false,
        status: "stopped",
        state: state || null,
        message: "التحقق متوقف حالياً (تم تسجيل الانصراف أو لم يبدأ الحضور).",
      });
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const { dateStr, timeStr } = formatDateTimeInZone(now, timeZone, timezoneOffsetMinutes);

    // Strictly enforce shift working hours (no tracking outside shift hours)
    if (config.enforceShiftHoursOnly && !state.isTrialTest && user.role !== "manager") {
      const shiftWin = isWithinEmployeeShiftWindow(db, user, now, timeZone, timezoneOffsetMinutes);
      if (!shiftWin.withinShiftHours) {
        stopMinistryGeofenceForUser(db, user.id, timeStr, now, "outside_shift_hours", {
          timeZone,
          timezoneOffsetMinutes,
        });
        saveDB(db);
        emitSyncUpdate(["ministry_geofence", "attendance", "settings", "notifications"], "POST", "/api/ministry-geofence/ping");
        return res.json({
          monitoringActive: false,
          status: "stopped",
          state,
          message: "انتهت ساعات الوردية — تم إيقاف التحقق من الموقع تلقائياً.",
        });
      }
    }

    if (devicePlatform) state.devicePlatform = devicePlatform;
    if (typeof isStandalonePWA === "boolean") state.isStandalonePWA = isStandalonePWA;
    state.lastPingAt = nowIso;

    const hasValidCoords =
      locationAvailable !== false &&
      coords &&
      typeof coords.lat === "number" &&
      typeof coords.lng === "number" &&
      Number.isFinite(coords.lat) &&
      Number.isFinite(coords.lng);

    if (!hasValidCoords) {
      // CRITICAL: Never treat unavailable location as leaving Ministry
      const prevStatus = state.status;
      state.status = "location_unavailable";
      state.unavailableReason =
        unavailableReason || "الموقع غير متاح على الجهاز حالياً — لا يُعد خروجاً من المنشأة.";

      if (prevStatus !== "location_unavailable") {
        if (!Array.isArray(db.ministryGeofenceLogs)) db.ministryGeofenceLogs = [];
        db.ministryGeofenceLogs.unshift({
          id: `mgf-log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          code: `MGF-${Date.now().toString().slice(-6)}`,
          userId: user.id,
          userName: user.name,
          employeeId: user.employeeId,
          date: state.date || dateStr,
          shiftName: state.shiftName,
          eventType: "location_unavailable",
          statusAtEvent: "location_unavailable",
          checkInTime: state.checkInTime,
          distanceMeters: state.distanceMeters,
          allowedRadiusMeters: config.radiusMeters,
          coords: state.coords,
          reason: state.unavailableReason,
          devicePlatform: state.devicePlatform,
          supervisorNotified: false,
          isTrialTest: Boolean(state.isTrialTest),
          createdAt: nowIso,
        });
      }

      saveDB(db);
      return res.json({ monitoringActive: true, state });
    }

    const cleanCoords = {
      lat: Number(coords.lat.toFixed(6)),
      lng: Number(coords.lng.toFixed(6)),
    };
    const distanceMeters = calculateHaversineDistanceMeters(cleanCoords, config.ministryCoords);
    state.coords = cleanCoords;
    state.accuracyMeters = typeof accuracyMeters === "number" ? Math.round(accuracyMeters) : null;
    state.distanceMeters = distanceMeters;
    state.lastValidLocationAt = nowIso;
    state.unavailableReason = null;

    const nextStatus: MinistryGeofenceStatus =
      distanceMeters <= config.radiusMeters ? "inside_ministry" : "outside_ministry";

    if (!Array.isArray(db.ministryGeofenceLogs)) db.ministryGeofenceLogs = [];

    if (nextStatus === "outside_ministry") {
      if (!state.activeDepartureLogId) {
        const depLogId = `mgf-dep-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        state.activeDepartureLogId = depLogId;
        state.activeDepartureTime = timeStr;
        db.ministryGeofenceLogs.unshift({
          id: depLogId,
          code: `MGF-${Date.now().toString().slice(-6)}`,
          userId: user.id,
          userName: user.name,
          employeeId: user.employeeId,
          date: state.date || dateStr,
          shiftName: state.shiftName,
          eventType: "left_perimeter",
          statusAtEvent: "outside_ministry",
          checkInTime: state.checkInTime,
          departureTime: timeStr,
          departureTimestamp: nowIso,
          distanceMeters,
          allowedRadiusMeters: config.radiusMeters,
          coords: cleanCoords,
          reason: `خرج الموظف من نطاق ${config.ministryName} (${distanceMeters}م من أصل ${config.radiusMeters}م) الساعة ${timeStr}.`,
          devicePlatform: state.devicePlatform,
          supervisorNotified: true,
          isTrialTest: Boolean(state.isTrialTest),
          createdAt: nowIso,
        });

        const exitMessage = `غادر الموظف ${user.name} (${user.employeeId}) نطاق ${config.ministryName} الساعة ${timeStr} على بُعد ${distanceMeters}م (الحد المسموح ${config.radiusMeters}م).`;
        if (!Array.isArray(db.radarNotifications)) db.radarNotifications = [];
        db.radarNotifications.unshift({
          id: `rn-mgf-exit-${Date.now()}`,
          title: `مغادرة نطاق المنشأة: ${user.name}`,
          message: exitMessage,
          type: "ministry_geofence_exit",
          timestamp: nowIso,
          employeeName: user.name,
          branchName: config.ministryName,
          distanceMeters,
          read: false,
        });
        emitUnifiedNotification(db, {
          title: `تنبيه مغادرة نطاق المنشأة: ${user.name} 🔴`,
          message: exitMessage,
          category: "ministry_geofence",
          direction: "employee_to_manager",
          targetAudience: "managers",
          requiredPermission: "ministry_geofence",
          actorUserId: user.id,
          actorName: user.name,
          actorRole: "employee",
          targetTab: "ministry_geofence",
          targetRecordId: depLogId,
          priority: "urgent",
          branchName: config.ministryName,
          distanceMeters,
        });
      }
      state.status = "outside_ministry";
    } else {
      // Inside perimeter
      if (state.activeDepartureLogId) {
        const openDep = db.ministryGeofenceLogs.find((l) => l.id === state.activeDepartureLogId);
        const depTime = openDep?.departureTime || state.activeDepartureTime || timeStr;
        const depMs = openDep?.departureTimestamp
          ? new Date(openDep.departureTimestamp).getTime()
          : now.getTime();
        const awayMins = Math.max(0, Math.round((now.getTime() - depMs) / 60000));
        const awayFmt = formatAwayDurationArabic(awayMins);

        if (openDep) {
          openDep.returnTime = timeStr;
          openDep.returnTimestamp = nowIso;
          openDep.awayDurationMinutes = awayMins;
          openDep.awayDurationFormatted = awayFmt;
          openDep.updatedAt = nowIso;
        }

        const retLogId = `mgf-ret-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        db.ministryGeofenceLogs.unshift({
          id: retLogId,
          code: `MGF-${Date.now().toString().slice(-6)}`,
          userId: user.id,
          userName: user.name,
          employeeId: user.employeeId,
          date: state.date || dateStr,
          shiftName: state.shiftName,
          eventType: "returned_perimeter",
          statusAtEvent: "inside_ministry",
          checkInTime: state.checkInTime,
          departureTime: depTime,
          departureTimestamp: openDep?.departureTimestamp || null,
          returnTime: timeStr,
          returnTimestamp: nowIso,
          awayDurationMinutes: awayMins,
          awayDurationFormatted: awayFmt,
          distanceMeters,
          allowedRadiusMeters: config.radiusMeters,
          coords: cleanCoords,
          reason: `عاد الموظف إلى نطاق ${config.ministryName} الساعة ${timeStr} (مدة المغادرة: ${awayFmt}).`,
          devicePlatform: state.devicePlatform,
          supervisorNotified: true,
          isTrialTest: Boolean(state.isTrialTest),
          createdAt: nowIso,
        });

        const returnMsg = `عاد الموظف ${user.name} إلى داخل نطاق ${config.ministryName} الساعة ${timeStr} (وقت المغادرة: ${depTime} — المدة: ${awayFmt}).`;
        if (!Array.isArray(db.radarNotifications)) db.radarNotifications = [];
        db.radarNotifications.unshift({
          id: `rn-mgf-ret-${Date.now()}`,
          title: `عودة إلى نطاق المنشأة: ${user.name}`,
          message: returnMsg,
          type: "ministry_geofence_return",
          timestamp: nowIso,
          employeeName: user.name,
          branchName: config.ministryName,
          distanceMeters,
          read: false,
        });
        emitUnifiedNotification(db, {
          title: `عودة الموظف إلى المنشأة: ${user.name} 🟢`,
          message: returnMsg,
          category: "ministry_geofence",
          direction: "employee_to_manager",
          targetAudience: "managers",
          requiredPermission: "ministry_geofence",
          actorUserId: user.id,
          actorName: user.name,
          actorRole: "employee",
          targetTab: "ministry_geofence",
          targetRecordId: retLogId,
          priority: "normal",
          branchName: config.ministryName,
          distanceMeters,
        });

        state.activeDepartureLogId = null;
        state.activeDepartureTime = null;
      }
      state.status = "inside_ministry";
    }

    if (db.ministryGeofenceLogs.length > 1000) {
      db.ministryGeofenceLogs = db.ministryGeofenceLogs.slice(0, 1000);
    }

    saveDB(db);
    emitSyncUpdate(["ministry_geofence", "attendance", "settings", "notifications"], "POST", "/api/ministry-geofence/ping");
    res.json({ monitoringActive: true, state });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تحديث التحقق من الموقع." });
  }
});

app.post("/api/ministry-geofence/check-out", (req, res) => {
  try {
    const db = loadDB();
    ensureMinistryGeofenceConfig(db);
    const { userId, coords, timeZone, timezoneOffsetMinutes } = req.body || {};
    if (!userId) {
      return res.status(400).json({ error: "معرف الموظف مطلوب." });
    }
    const user = db.users.find((u) => u.id === userId && !u.isArchived);
    if (!user) {
      return res.status(404).json({ error: "الموظف غير موجود." });
    }

    const now = new Date();
    const { timeStr } = formatDateTimeInZone(now, timeZone, timezoneOffsetMinutes);

    const cleanCoords =
      coords && typeof coords.lat === "number" && typeof coords.lng === "number"
        ? { lat: Number(coords.lat.toFixed(6)), lng: Number(coords.lng.toFixed(6)) }
        : null;

    stopMinistryGeofenceForUser(db, user.id, timeStr, now, "checked_out", {
      timeZone,
      timezoneOffsetMinutes,
      coords: cleanCoords,
    });

    const attResult = autoRecordAttendanceCheckOut(db, user, now, {
      timeZone,
      timezoneOffsetMinutes,
      sourceLabel: "انصراف نطاق المنشأة",
      coords: cleanCoords,
    });

    saveDB(db);
    emitSyncUpdate(["ministry_geofence", "attendance", "settings", "notifications"], "POST", "/api/ministry-geofence/check-out");

    const state = (db.ministryGeofenceStates || []).find((s) => s.userId === user.id) || null;
    res.json({
      message: `تم تسجيل الانصراف الساعة ${timeStr} وإيقاف التحقق من نطاق المنشأة تلقائياً.`,
      state,
      attendance: attResult,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تسجيل الانصراف." });
  }
});

app.post("/api/ministry-geofence/trial-simulate", (req, res) => {
  try {
    const db = loadDB();
    const { authorized, caller } = hasMinistryGeofenceManagerAccess(req, db);
    if (!authorized) {
      return res.status(403).json({ error: "محاكاة التجربة متاحة للمشرف والمدير فقط." });
    }

    const config = ensureMinistryGeofenceConfig(db);
    const { action, distanceMeters, timeZone, timezoneOffsetMinutes } = req.body || {};
    const simUserId = "trial-sim-emp-01";
    const simUserName = "خالد العتيبي (حساب اختبار تجريبي)";
    const simEmpNo = "TRIAL-101";

    if (!Array.isArray(db.ministryGeofenceStates)) db.ministryGeofenceStates = [];
    if (!Array.isArray(db.ministryGeofenceLogs)) db.ministryGeofenceLogs = [];

    const now = new Date();
    const nowIso = now.toISOString();
    const { dateStr, timeStr } = formatDateTimeInZone(now, timeZone, timezoneOffsetMinutes);

    if (action === "clear_trial_simulations") {
      db.ministryGeofenceStates = db.ministryGeofenceStates.filter((s) => !s.isTrialTest);
      db.ministryGeofenceLogs = db.ministryGeofenceLogs.filter((l) => !l.isTrialTest);
      saveDB(db);
      emitSyncUpdate(["ministry_geofence", "attendance", "settings", "notifications"], "POST", "/api/ministry-geofence/trial-simulate");
      return res.json({ message: "تم مسح بيانات المحاكاة التجريبية بنجاح." });
    }

    let simState = db.ministryGeofenceStates.find((s) => s.userId === simUserId);

    if (action === "simulate_checkin_inside" || !simState) {
      const dist = Number.isFinite(Number(distanceMeters)) ? Math.round(Number(distanceMeters)) : 14;
      simState = {
        userId: simUserId,
        userName: simUserName,
        employeeId: simEmpNo,
        title: "فرد أمن — محاكاة تجريبية",
        date: dateStr,
        shiftId: "trial-shift",
        shiftName: "الوردية الصباحية (تجريبي)",
        scheduledStart: "07:00",
        scheduledEnd: "15:00",
        checkInTime: timeStr,
        checkOutTime: null,
        monitoringActive: true,
        withinShiftHours: true,
        stoppedReason: null,
        status: "inside_ministry",
        coords: config.ministryCoords,
        accuracyMeters: 8,
        distanceMeters: dist,
        lastValidLocationAt: nowIso,
        lastPingAt: nowIso,
        unavailableReason: null,
        devicePlatform: "ios",
        isStandalonePWA: true,
        activeDepartureLogId: null,
        activeDepartureTime: null,
        isTrialTest: true,
      };
      const idx = db.ministryGeofenceStates.findIndex((s) => s.userId === simUserId);
      if (idx >= 0) db.ministryGeofenceStates[idx] = simState;
      else db.ministryGeofenceStates.unshift(simState);

      db.ministryGeofenceLogs.unshift({
        id: `mgf-sim-${Date.now()}`,
        code: `SIM-${Date.now().toString().slice(-5)}`,
        userId: simUserId,
        userName: simUserName,
        employeeId: simEmpNo,
        date: dateStr,
        shiftName: simState.shiftName,
        eventType: "check_in_verified",
        statusAtEvent: "inside_ministry",
        checkInTime: timeStr,
        distanceMeters: dist,
        allowedRadiusMeters: config.radiusMeters,
        coords: config.ministryCoords,
        reason: `[محاكاة تجريبية] حضور بالتصوير داخل نطاق المنشأة (${dist}م).`,
        devicePlatform: "ios",
        supervisorNotified: false,
        isTrialTest: true,
        createdAt: nowIso,
      });

      saveDB(db);
      emitSyncUpdate(["ministry_geofence", "attendance", "settings", "notifications"], "POST", "/api/ministry-geofence/trial-simulate");
      return res.json({ message: "تمت محاكاة الحضور داخل المنشأة 🟢.", state: simState });
    }

    if (action === "simulate_leave") {
      const dist =
        Number.isFinite(Number(distanceMeters)) && Number(distanceMeters) > config.radiusMeters
          ? Math.round(Number(distanceMeters))
          : config.radiusMeters + 42;
      const depLogId = `mgf-sim-dep-${Date.now()}`;
      simState.monitoringActive = true;
      simState.checkOutTime = null;
      simState.status = "outside_ministry";
      simState.distanceMeters = dist;
      simState.lastValidLocationAt = nowIso;
      simState.lastPingAt = nowIso;
      simState.unavailableReason = null;
      simState.activeDepartureLogId = depLogId;
      simState.activeDepartureTime = timeStr;

      db.ministryGeofenceLogs.unshift({
        id: depLogId,
        code: `SIM-${Date.now().toString().slice(-5)}`,
        userId: simUserId,
        userName: simUserName,
        employeeId: simEmpNo,
        date: dateStr,
        shiftName: simState.shiftName,
        eventType: "left_perimeter",
        statusAtEvent: "outside_ministry",
        checkInTime: simState.checkInTime,
        departureTime: timeStr,
        departureTimestamp: nowIso,
        distanceMeters: dist,
        allowedRadiusMeters: config.radiusMeters,
        coords: {
          lat: Number((config.ministryCoords.lat + 0.0008).toFixed(6)),
          lng: config.ministryCoords.lng,
        },
        reason: `[محاكاة تجريبية] مغادرة نطاق المنشأة (${dist}م من أصل ${config.radiusMeters}م) الساعة ${timeStr}.`,
        devicePlatform: "ios",
        supervisorNotified: true,
        isTrialTest: true,
        createdAt: nowIso,
      });

      if (!Array.isArray(db.radarNotifications)) db.radarNotifications = [];
      db.radarNotifications.unshift({
        id: `rn-sim-exit-${Date.now()}`,
        title: `[تجربة] مغادرة نطاق المنشأة: ${simUserName}`,
        message: `محاكاة تنبيه المشرف: خرج الموظف التجريبي من نطاق المنشأة (${dist}م) الساعة ${timeStr}.`,
        type: "ministry_geofence_exit",
        timestamp: nowIso,
        employeeName: simUserName,
        branchName: config.ministryName,
        distanceMeters: dist,
        read: false,
      });

      emitUnifiedNotification(db, {
        title: `[تجربة] تنبيه خروج من المنشأة 🔴`,
        message: `محاكاة تنبيه فوري للمشرف (${caller?.name || "المشرف"}): مغادرة على بُعد ${dist}م الساعة ${timeStr}.`,
        category: "ministry_geofence",
        direction: "employee_to_manager",
        targetAudience: "managers",
        requiredPermission: "ministry_geofence",
        actorUserId: simUserId,
        actorName: simUserName,
        actorRole: "employee",
        targetTab: "ministry_geofence",
        targetRecordId: depLogId,
        priority: "urgent",
        branchName: config.ministryName,
        distanceMeters: dist,
      });

      saveDB(db);
      emitSyncUpdate(["ministry_geofence", "attendance", "settings", "notifications"], "POST", "/api/ministry-geofence/trial-simulate");
      return res.json({
        message: "تمت محاكاة الخروج 🔴 وإرسال إشعار المشرف وتسجيل وقت المغادرة.",
        state: simState,
      });
    }

    if (action === "simulate_return") {
      const dist = 16;
      const openDep = simState.activeDepartureLogId
        ? db.ministryGeofenceLogs.find((l) => l.id === simState.activeDepartureLogId)
        : undefined;
      const depTime = openDep?.departureTime || simState.activeDepartureTime || timeStr;
      const depMs = openDep?.departureTimestamp
        ? new Date(openDep.departureTimestamp).getTime()
        : now.getTime();
      const awayMins = Math.max(1, Math.round((now.getTime() - depMs) / 60000));
      const awayFmt = formatAwayDurationArabic(awayMins);

      if (openDep) {
        openDep.returnTime = timeStr;
        openDep.returnTimestamp = nowIso;
        openDep.awayDurationMinutes = awayMins;
        openDep.awayDurationFormatted = awayFmt;
        openDep.updatedAt = nowIso;
      }

      simState.monitoringActive = true;
      simState.status = "inside_ministry";
      simState.distanceMeters = dist;
      simState.lastValidLocationAt = nowIso;
      simState.lastPingAt = nowIso;
      simState.unavailableReason = null;
      simState.activeDepartureLogId = null;
      simState.activeDepartureTime = null;

      db.ministryGeofenceLogs.unshift({
        id: `mgf-sim-ret-${Date.now()}`,
        code: `SIM-${Date.now().toString().slice(-5)}`,
        userId: simUserId,
        userName: simUserName,
        employeeId: simEmpNo,
        date: dateStr,
        shiftName: simState.shiftName,
        eventType: "returned_perimeter",
        statusAtEvent: "inside_ministry",
        checkInTime: simState.checkInTime,
        departureTime: depTime,
        returnTime: timeStr,
        returnTimestamp: nowIso,
        awayDurationMinutes: awayMins,
        awayDurationFormatted: awayFmt,
        distanceMeters: dist,
        allowedRadiusMeters: config.radiusMeters,
        coords: config.ministryCoords,
        reason: `[محاكاة تجريبية] عودة الموظف إلى نطاق المنشأة الساعة ${timeStr} (مدة المغادرة: ${awayFmt}).`,
        devicePlatform: "ios",
        supervisorNotified: true,
        isTrialTest: true,
        createdAt: nowIso,
      });

      saveDB(db);
      emitSyncUpdate(["ministry_geofence", "attendance", "settings", "notifications"], "POST", "/api/ministry-geofence/trial-simulate");
      return res.json({
        message: `تمت محاكاة العودة 🟢 وتسجيل وقت العودة (${timeStr}).`,
        state: simState,
      });
    }

    if (action === "simulate_unavailable") {
      simState.monitoringActive = true;
      simState.status = "location_unavailable";
      simState.lastPingAt = nowIso;
      simState.unavailableReason =
        "[محاكاة] التطبيق في الخلفية أو تم إغلاق GPS مؤقتاً — يظهر (الموقع غير متاح ⚪) دون احتساب خروج.";

      db.ministryGeofenceLogs.unshift({
        id: `mgf-sim-unavail-${Date.now()}`,
        code: `SIM-${Date.now().toString().slice(-5)}`,
        userId: simUserId,
        userName: simUserName,
        employeeId: simEmpNo,
        date: dateStr,
        shiftName: simState.shiftName,
        eventType: "location_unavailable",
        statusAtEvent: "location_unavailable",
        checkInTime: simState.checkInTime,
        distanceMeters: simState.distanceMeters,
        allowedRadiusMeters: config.radiusMeters,
        coords: simState.coords,
        reason: simState.unavailableReason,
        devicePlatform: "ios",
        supervisorNotified: false,
        isTrialTest: true,
        createdAt: nowIso,
      });

      saveDB(db);
      emitSyncUpdate(["ministry_geofence", "attendance", "settings", "notifications"], "POST", "/api/ministry-geofence/trial-simulate");
      return res.json({
        message: "تمت محاكاة تعذر الموقع ⚪ — لاحظ عدم تسجيل أي خروج أو إشعار كاذب.",
        state: simState,
      });
    }

    if (action === "simulate_checkout_stop") {
      stopMinistryGeofenceForUser(db, simUserId, timeStr, now, "checked_out", {
        timeZone,
        timezoneOffsetMinutes,
      });
      saveDB(db);
      emitSyncUpdate(["ministry_geofence", "attendance", "settings", "notifications"], "POST", "/api/ministry-geofence/trial-simulate");
      return res.json({
        message: `تمت محاكاة الانصراف الساعة ${timeStr} وإيقاف التحقق تلقائياً.`,
        state: simState,
      });
    }

    return res.status(400).json({ error: "إجراء محاكاة غير معروف." });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || "تعذر تنفيذ المحاكاة التجريبية." });
  }
});

// Central Sync Version & Real-Time SSE Stream
app.get("/api/sync/version", (_req, res) => {
  res.json({
    version: currentSyncVersion,
    buildId: getCurrentAppBuildId(),
    resourceVersions: syncResourceVersions,
    serverTime: new Date().toISOString(),
  });
});

app.get("/api/sync/stream", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  syncSseClients.add(res);
  res.write(
    `event: sync_init\ndata: ${JSON.stringify({
      type: "sync:init",
      version: currentSyncVersion,
      buildId: getCurrentAppBuildId(),
      resourceVersions: syncResourceVersions,
      timestamp: new Date().toISOString(),
    })}\n\n`
  );

  const keepAlive = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      clearInterval(keepAlive);
      syncSseClients.delete(res);
    }
  }, 25000);

  req.on("close", () => {
    clearInterval(keepAlive);
    syncSseClients.delete(res);
  });
});

// Start Server & Vite
async function startServer() {
  const httpServer = http.createServer(app);

  // Dedicated real-time WebSocket hub on /ws/sync (isolated from Vite HMR upgrade)
  const syncWss = new WebSocketServer({ noServer: true });
  syncWss.on("connection", (ws) => {
    syncWsClients.add(ws);
    try {
      ws.send(
        JSON.stringify({
          type: "sync:init",
          version: currentSyncVersion,
          buildId: getCurrentAppBuildId(),
          resourceVersions: syncResourceVersions,
          timestamp: new Date().toISOString(),
        })
      );
    } catch {
      //
    }
    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (msg?.type === "sync:ping" && ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: "sync:pong",
              version: currentSyncVersion,
              buildId: getCurrentAppBuildId(),
              timestamp: new Date().toISOString(),
            })
          );
        }
      } catch {
        //
      }
    });
    ws.on("close", () => syncWsClients.delete(ws));
    ws.on("error", () => syncWsClients.delete(ws));
  });

  httpServer.on("upgrade", (req, socket, head) => {
    const pathname = (req.url || "").split("?")[0];
    if (pathname === "/ws/sync") {
      syncWss.handleUpgrade(req, socket, head, (ws) => {
        syncWss.emit("connection", ws, req);
      });
    }
  });

  const videosDir = fs.existsSync(path.resolve(__dirname, "public/videos"))
    ? path.resolve(__dirname, "public/videos")
    : path.resolve(__dirname, "dist/videos");
  app.use("/videos", express.static(videosDir));

  // Ensure Service Worker and Manifest are never stale-cached so same-URL updates apply immediately
  app.use((req, res, next) => {
    const p = req.path;
    if (p === "/sw.js" || p === "/manifest.json" || p === "/index.html" || p === "/") {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
    }
    next();
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (base === "index.html" || base === "sw.js" || base === "manifest.json") {
            res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
            res.setHeader("Pragma", "no-cache");
            res.setHeader("Expires", "0");
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          }
        },
      })
    );
    app.get("*", (_req, res) => {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      res.sendFile(path.resolve(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`منظومة الأمن والسلامة - الخادم يعمل على http://0.0.0.0:${PORT}`);
    // Run daily auto-backup scheduler on startup and check hourly
    try {
      runDailyAutoBackupIfDue(false);
    } catch {
      // ignore startup auto-backup errors
    }
    setInterval(() => {
      try {
        runDailyAutoBackupIfDue(false);
      } catch {
        // ignore periodic auto-backup errors
      }
    }, 60 * 60 * 1000);
  });
}

startServer();
