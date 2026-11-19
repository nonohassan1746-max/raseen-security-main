import type {
  AttendanceExemptionRecord,
  AttendanceExemptionType,
  AttendancePolicyConfig,
  AttendanceRecord,
  Shift,
} from "../types";

export interface LeavePermissionLike {
  id: string;
  userId: string;
  date: string;
  status: string;
  exitTime?: string;
  returnTime?: string;
  reason?: string;
}

export interface EmployeeLike {
  id: string;
  name: string;
  employeeId: string;
  title?: string;
  shiftId?: string | null;
  organizationId?: string;
}

export const DEFAULT_GRACE_PERIOD_MINUTES = 10;

export function createDefaultAttendancePolicy(
  organizationId = "raseen-default",
  updatedBy = "مركز المالك"
): AttendancePolicyConfig {
  return {
    organizationId,
    enabled: true,
    gracePeriodMinutes: DEFAULT_GRACE_PERIOD_MINUTES,
    applyToAllShifts: true,
    autoProvisionalAbsenceEnabled: true,
    neverAbsentIfCheckedIn: true,
    exemptApprovedLeaves: true,
    exemptApprovedPermissions: true,
    exemptApprovedAssignments: true,
    countProvisionalAbsenceInEvaluation: false,
    lateDeductionPoints: 3,
    absenceDeductionPoints: 10,
    updatedAt: new Date().toISOString(),
    updatedBy,
  };
}

export function sanitizeAttendancePolicy(
  patch: Partial<AttendancePolicyConfig> | undefined,
  organizationId: string,
  actorName: string,
  existing?: AttendancePolicyConfig
): AttendancePolicyConfig {
  const base = existing || createDefaultAttendancePolicy(organizationId, actorName);
  const clamp = (val: unknown, min: number, max: number, fallback: number): number => {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, Math.round(num)));
  };

  return {
    organizationId,
    enabled: patch?.enabled !== undefined ? Boolean(patch.enabled) : base.enabled,
    gracePeriodMinutes: clamp(
      patch?.gracePeriodMinutes,
      0,
      120,
      base.gracePeriodMinutes ?? DEFAULT_GRACE_PERIOD_MINUTES
    ),
    applyToAllShifts:
      patch?.applyToAllShifts !== undefined ? Boolean(patch.applyToAllShifts) : true,
    autoProvisionalAbsenceEnabled:
      patch?.autoProvisionalAbsenceEnabled !== undefined
        ? Boolean(patch.autoProvisionalAbsenceEnabled)
        : base.autoProvisionalAbsenceEnabled,
    // Rule #4 is a mandatory invariant: an employee is NEVER marked absent if they checked in
    neverAbsentIfCheckedIn: true,
    exemptApprovedLeaves:
      patch?.exemptApprovedLeaves !== undefined
        ? Boolean(patch.exemptApprovedLeaves)
        : base.exemptApprovedLeaves,
    exemptApprovedPermissions:
      patch?.exemptApprovedPermissions !== undefined
        ? Boolean(patch.exemptApprovedPermissions)
        : base.exemptApprovedPermissions,
    exemptApprovedAssignments:
      patch?.exemptApprovedAssignments !== undefined
        ? Boolean(patch.exemptApprovedAssignments)
        : base.exemptApprovedAssignments,
    countProvisionalAbsenceInEvaluation:
      patch?.countProvisionalAbsenceInEvaluation !== undefined
        ? Boolean(patch.countProvisionalAbsenceInEvaluation)
        : base.countProvisionalAbsenceInEvaluation,
    lateDeductionPoints: clamp(
      patch?.lateDeductionPoints,
      0,
      15,
      base.lateDeductionPoints ?? 3
    ),
    absenceDeductionPoints: clamp(
      patch?.absenceDeductionPoints,
      0,
      30,
      base.absenceDeductionPoints ?? 10
    ),
    updatedAt: new Date().toISOString(),
    updatedBy: actorName || base.updatedBy || "مركز المالك",
  };
}

export function parseTimeToMinutes(hhmm?: string | null): number | null {
  if (!hhmm || typeof hhmm !== "string") return null;
  const match = hhmm.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

export function formatMinutesAsHHMM(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function computeGraceCutoffHHMM(
  scheduledStart: string,
  gracePeriodMinutes: number
): string {
  const startMins = parseTimeToMinutes(scheduledStart);
  if (startMins === null) return scheduledStart;
  return formatMinutesAsHHMM(startMins + Math.max(0, gracePeriodMinutes));
}

export function isOvernightShift(scheduledStart?: string, scheduledEnd?: string): boolean {
  const startMins = parseTimeToMinutes(scheduledStart);
  const endMins = parseTimeToMinutes(scheduledEnd);
  if (startMins === null || endMins === null) return false;
  return endMins <= startMins;
}

/**
 * Computes signed delta in minutes between check-in time and scheduled shift start.
 * Positive = minutes after shift start; 0 or negative = on-time or early.
 * Properly supports overnight shifts (e.g., 23:00–07:00 where check-in at 00:15 is +75m late,
 * and check-in at 22:50 is -10m early).
 */
export function computeShiftDelayMinutes(
  checkInHHMM: string,
  scheduledStart: string,
  scheduledEnd?: string
): number {
  const checkMins = parseTimeToMinutes(checkInHHMM);
  const startMins = parseTimeToMinutes(scheduledStart);
  if (checkMins === null || startMins === null) return 0;

  const overnight = isOvernightShift(scheduledStart, scheduledEnd);
  if (!overnight) {
    return checkMins - startMins;
  }

  // Overnight shift (e.g., 23:00 -> 07:00):
  // If employee checks in after midnight (e.g., 00:05..11:59) for a shift starting late evening (>= 16:00),
  // elapsed minutes = (1440 - startMins) + checkMins.
  const endMins = parseTimeToMinutes(scheduledEnd) ?? 420;
  if (checkMins <= endMins + 180 && startMins >= 12 * 60) {
    return 1440 - startMins + checkMins;
  }
  return checkMins - startMins;
}

/**
 * Evaluates a check-in against the configurable Owner grace period (default 10 minutes).
 * Rules:
 * - diff <= gracePeriodMinutes => status "present", arrivalStatus "present", delayMinutes = 0
 * - diff > gracePeriodMinutes  => status "late", arrivalStatus "late", delayMinutes = diff (actual elapsed minutes)
 */
export function evaluateCheckInStatus(
  checkInHHMM: string,
  scheduledStart: string,
  scheduledEnd: string | undefined,
  policy: AttendancePolicyConfig
): {
  status: "present" | "late";
  arrivalStatus: "present" | "late";
  delayMinutes: number;
  rawDiffMinutes: number;
  gracePeriodAppliedMinutes: number;
  note: string;
} {
  const grace = Math.max(0, Number(policy.gracePeriodMinutes ?? DEFAULT_GRACE_PERIOD_MINUTES));
  const rawDiff = computeShiftDelayMinutes(checkInHHMM, scheduledStart, scheduledEnd);

  if (!policy.enabled || rawDiff <= 0) {
    return {
      status: "present",
      arrivalStatus: "present",
      delayMinutes: 0,
      rawDiffMinutes: rawDiff,
      gracePeriodAppliedMinutes: grace,
      note: `حضور مبكر أو منضبط في موعد المناوبة (${scheduledStart})`,
    };
  }

  if (rawDiff <= grace) {
    return {
      status: "present",
      arrivalStatus: "present",
      delayMinutes: 0,
      rawDiffMinutes: rawDiff,
      gracePeriodAppliedMinutes: grace,
      note: `حضور دون تأخير ضمن مهلة السماح المعتمدة (${grace} دقائق — تسجيل بعد ${rawDiff} د من ${scheduledStart})`,
    };
  }

  return {
    status: "late",
    arrivalStatus: "late",
    delayMinutes: rawDiff,
    rawDiffMinutes: rawDiff,
    gracePeriodAppliedMinutes: grace,
    note: `حاضر متأخر بمقدار ${rawDiff} دقيقة عن بداية المناوبة (${scheduledStart}) بعد تجاوز مهلة السماح (${grace} د)`,
  };
}

/**
 * Determines whether a shift scheduled on `shiftDateStr` has fully ended relative to `nowDateStr` + `nowHHMM`.
 * For standard shifts (e.g. 07:00–15:00): ended on same day once nowMins >= endMins.
 * For overnight shifts (e.g. 23:00–07:00): ended only on the following day (or later) once nowMins >= endMins.
 * For any date strictly before today (`shiftDateStr < nowDateStr`), standard shifts are always ended;
 * overnight shifts from yesterday are ended once today's nowMins >= endMins.
 */
export function hasShiftPeriodEnded(
  shiftDateStr: string,
  nowDateStr: string,
  nowHHMM: string,
  scheduledStart: string,
  scheduledEnd: string
): boolean {
  const startMins = parseTimeToMinutes(scheduledStart);
  const endMins = parseTimeToMinutes(scheduledEnd);
  const nowMins = parseTimeToMinutes(nowHHMM);
  if (startMins === null || endMins === null || nowMins === null) return false;

  const overnight = endMins <= startMins;

  if (shiftDateStr > nowDateStr) return false;

  if (!overnight) {
    if (shiftDateStr < nowDateStr) return true;
    return nowMins >= endMins;
  }

  // Overnight shift starting on shiftDateStr and ending next calendar day at endMins
  if (shiftDateStr === nowDateStr) {
    // Still same day as shift start; shift ends tomorrow morning!
    return false;
  }

  // Compare day gap
  const shiftDateMs = Date.parse(`${shiftDateStr}T00:00:00Z`);
  const nowDateMs = Date.parse(`${nowDateStr}T00:00:00Z`);
  const dayDiff = Math.round((nowDateMs - shiftDateMs) / 86400000);
  if (dayDiff >= 2) return true;
  if (dayDiff === 1) return nowMins >= endMins;
  return false;
}

export interface DetectedExemption {
  type: AttendanceExemptionType;
  refId: string | null;
  reason: string;
  label: string;
}

/**
 * Checks whether an employee has an approved leave, approved leave permission,
 * or approved official assignment/mission covering `dateStr`.
 */
export function findApprovedExemptionForEmployeeDate(params: {
  userId: string;
  dateStr: string;
  policy: AttendancePolicyConfig;
  leavePermissions?: LeavePermissionLike[];
  attendanceExemptions?: AttendanceExemptionRecord[];
  controlTasks?: any[];
}): DetectedExemption | null {
  const { userId, dateStr, policy, leavePermissions, attendanceExemptions, controlTasks } = params;

  // 1. Explicit approved leaves / assignments / permissions in attendanceExemptions
  if (Array.isArray(attendanceExemptions)) {
    const matched = attendanceExemptions.find((ex) => {
      if (ex.userId !== userId || ex.status !== "approved") return false;
      if (ex.type === "leave" && !policy.exemptApprovedLeaves) return false;
      if (ex.type === "permission" && !policy.exemptApprovedPermissions) return false;
      if (ex.type === "assignment" && !policy.exemptApprovedAssignments) return false;
      return dateStr >= ex.startDate && dateStr <= ex.endDate;
    });
    if (matched) {
      const labelMap: Record<"leave" | "permission" | "assignment", string> = {
        leave: "إجازة معتمدة",
        permission: "استئذان معتمد",
        assignment: "تكليف رسمي معتمد",
      };
      return {
        type: matched.type,
        refId: matched.id,
        label: labelMap[matched.type],
        reason: `${labelMap[matched.type]}: ${matched.title}${matched.notes ? ` (${matched.notes})` : ""}`,
      };
    }
  }

  // 2. Approved leave permissions in db.leavePermissions
  if (policy.exemptApprovedPermissions && Array.isArray(leavePermissions)) {
    const approvedPerm = leavePermissions.find(
      (p) => p.userId === userId && p.date === dateStr && p.status === "approved"
    );
    if (approvedPerm) {
      return {
        type: "permission",
        refId: approvedPerm.id,
        label: "استئذان معتمد",
        reason: `استئذان معتمد (${approvedPerm.exitTime} - ${approvedPerm.returnTime}): ${approvedPerm.reason}`,
      };
    }
  }

  // 3. Approved official field assignment/mission in controlTasks (if explicitly tagged as official assignment/mission)
  if (policy.exemptApprovedAssignments && Array.isArray(controlTasks)) {
    const mission = controlTasks.find((t: any) => {
      if (!t || t.assignedToUserId !== userId) return false;
      const taskDate = String(t.dueDate || t.createdAt || "").slice(0, 10);
      if (taskDate !== dateStr) return false;
      const isOfficialMission =
        t.isOfficialAssignment === true ||
        t.category === "official_assignment" ||
        t.category === "تكليف رسمي";
      return isOfficialMission && t.status !== "cancelled" && t.status !== "rejected";
    });
    if (mission) {
      return {
        type: "assignment",
        refId: mission.id || null,
        label: "تكليف رسمي معتمد",
        reason: `تكليف رسمي معتمد: ${mission.title || "مهمة ميدانية"}`,
      };
    }
  }

  return null;
}

/**
 * Helper to determine if an attendance record counts as late (even after checkout sets status = "left").
 */
export function isRecordCountedAsLate(record: AttendanceRecord): boolean {
  if (!record) return false;
  if (record.status === "excused" || record.status === "absent" || record.status === "provisional_absent") {
    return false;
  }
  if (record.reviewStatus === "corrected" && record.status === "present" && (record.delayMinutes || 0) === 0) {
    return false;
  }
  if (record.status === "late") return true;
  if (record.arrivalStatus === "late") return true;
  if (record.status === "left" && (record.delayMinutes || 0) > 0) return true;
  return false;
}

/**
 * Helper to determine if an attendance record has registered attendance (Rule #4: NEVER absent if checked in).
 */
export function hasEmployeeCheckedIn(record?: AttendanceRecord | null): boolean {
  return Boolean(record && record.checkInTime && String(record.checkInTime).trim().length > 0);
}

export interface ScheduledEmployeeSlot {
  userId: string;
  userName: string;
  employeeId: string;
  title: string;
  organizationId: string;
  shiftId: string | null;
  scheduledStart: string;
  scheduledEnd: string;
  shiftName: string;
}

export function resolveScheduledEmployeesForDay<T extends EmployeeLike>(params: {
  activeEmployees: T[];
  employeeSchedules: any[];
  shifts: Shift[];
  dayIndex: number;
  getUserOrgId: (u: T) => string;
}): { scheduled: ScheduledEmployeeSlot[]; totalOffToday: number } {
  const { activeEmployees, employeeSchedules, shifts, dayIndex, getUserOrgId } = params;
  const scheduled: ScheduledEmployeeSlot[] = [];
  let totalOffToday = 0;

  for (const emp of activeEmployees) {
    const empSchedule = (employeeSchedules || []).find((s) => s.userId === emp.id);
    if (empSchedule && Array.isArray(empSchedule.days)) {
      const day = empSchedule.days.find((d: any) => d.dayIndex === dayIndex);
      if (day && day.isWorkDay) {
        const matchedShift =
          (emp.shiftId ? shifts.find((s) => s.id === emp.shiftId) : undefined) ||
          shifts.find((s) => s.name === day.shiftName);
        scheduled.push({
          userId: emp.id,
          userName: emp.name,
          employeeId: emp.employeeId,
          title: emp.title || "فرد أمن",
          organizationId: getUserOrgId(emp),
          shiftId: matchedShift?.id || emp.shiftId || null,
          scheduledStart: day.startTime || matchedShift?.startTime || "07:00",
          scheduledEnd: day.endTime || matchedShift?.endTime || "15:00",
          shiftName: day.shiftName || matchedShift?.name || "وردية عمل",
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
      scheduled.push({
        userId: emp.id,
        userName: emp.name,
        employeeId: emp.employeeId,
        title: emp.title || "فرد أمن",
        organizationId: getUserOrgId(emp),
        shiftId: assignedShift.id,
        scheduledStart: assignedShift.startTime || "07:00",
        scheduledEnd: assignedShift.endTime || "15:00",
        shiftName: assignedShift.name || "وردية عمل",
      });
    }
  }

  return { scheduled, totalOffToday };
}

/**
 * Reconciles automatic provisional absences for a date once each employee's shift period has ended.
 * Guarantees:
 * - Rule #4: NEVER marks an employee absent if they have a checkInTime!
 * - Rule #5: Auto-creates `provisional_absent` if shift ended and no check-in occurred.
 * - Rule #6: Automatically excludes employees with approved leaves / permissions / assignments.
 * - Preserves manager-reviewed/corrected records untouched.
 */
export function reconcileProvisionalAbsencesForDate(params: {
  attendance: AttendanceRecord[];
  scheduledSlots: ScheduledEmployeeSlot[];
  targetDateStr: string;
  nowDateStr: string;
  nowHHMM: string;
  getPolicyForOrg: (orgId: string) => AttendancePolicyConfig;
  leavePermissions?: LeavePermissionLike[];
  attendanceExemptions?: AttendanceExemptionRecord[];
  controlTasks?: any[];
}): {
  mutated: boolean;
  createdRecords: AttendanceRecord[];
  exemptSlots: (ScheduledEmployeeSlot & { exemption: DetectedExemption })[];
  waitingSlots: ScheduledEmployeeSlot[];
  provisionalAbsentSlots: (ScheduledEmployeeSlot & { recordId: string })[];
  confirmedAbsentSlots: (ScheduledEmployeeSlot & { recordId: string })[];
} {
  const {
    attendance,
    scheduledSlots,
    targetDateStr,
    nowDateStr,
    nowHHMM,
    getPolicyForOrg,
    leavePermissions,
    attendanceExemptions,
    controlTasks,
  } = params;

  let mutated = false;
  const createdRecords: AttendanceRecord[] = [];
  const exemptSlots: (ScheduledEmployeeSlot & { exemption: DetectedExemption })[] = [];
  const waitingSlots: ScheduledEmployeeSlot[] = [];
  const provisionalAbsentSlots: (ScheduledEmployeeSlot & { recordId: string })[] = [];
  const confirmedAbsentSlots: (ScheduledEmployeeSlot & { recordId: string })[] = [];

  for (const slot of scheduledSlots) {
    const policy = getPolicyForOrg(slot.organizationId);
    const existing = attendance.find(
      (a) => a.userId === slot.userId && a.date === targetDateStr
    );

    // Rule #4: If employee has checked in, NEVER mark absent (even if late!)
    if (hasEmployeeCheckedIn(existing)) {
      if (existing && (existing.status === "absent" || existing.status === "provisional_absent")) {
        const evalRes = evaluateCheckInStatus(
          existing.checkInTime!,
          existing.scheduledStart || slot.scheduledStart,
          existing.scheduledEnd || slot.scheduledEnd,
          policy
        );
        existing.status = existing.checkOutTime ? "left" : evalRes.status;
        existing.arrivalStatus = evalRes.arrivalStatus;
        existing.delayMinutes = evalRes.delayMinutes;
        existing.isProvisionalAbsence = false;
        mutated = true;
      }
      continue;
    }

    // Check manager-reviewed records first (never overwrite human manager decision)
    if (existing && (existing.reviewStatus === "corrected" || existing.reviewStatus === "reviewed_confirmed")) {
      if (existing.status === "excused") {
        exemptSlots.push({
          ...slot,
          exemption: {
            type: existing.exemptionType || "manager_override",
            refId: existing.exemptionRefId || null,
            label: "استثناء معتمد من الإدارة",
            reason: existing.exemptionReason || existing.reviewNote || "تم الاعتماد والتصحيح من المدير",
          },
        });
      } else if (existing.status === "absent") {
        confirmedAbsentSlots.push({ ...slot, recordId: existing.id });
      } else if (existing.status === "provisional_absent") {
        provisionalAbsentSlots.push({ ...slot, recordId: existing.id });
      }
      continue;
    }

    // Rule #6: Check approved exemptions (leave, permission, assignment)
    const exemption = findApprovedExemptionForEmployeeDate({
      userId: slot.userId,
      dateStr: targetDateStr,
      policy,
      leavePermissions,
      attendanceExemptions,
      controlTasks,
    });

    if (exemption) {
      exemptSlots.push({ ...slot, exemption });
      // If an unreviewed provisional_absent existed previously before approval, convert it cleanly to excused!
      if (existing && existing.status === "provisional_absent") {
        existing.status = "excused";
        existing.isProvisionalAbsence = false;
        existing.exemptionType = exemption.type;
        existing.exemptionRefId = exemption.refId;
        existing.exemptionReason = exemption.reason;
        existing.notes = `استثناء تلقائي — ${exemption.reason}`;
        mutated = true;
      }
      continue;
    }

    // Existing unreviewed record without check-in
    if (existing) {
      if (existing.status === "absent") {
        confirmedAbsentSlots.push({ ...slot, recordId: existing.id });
        continue;
      }
      if (existing.status === "provisional_absent") {
        provisionalAbsentSlots.push({ ...slot, recordId: existing.id });
        continue;
      }
      if (existing.status === "excused") {
        exemptSlots.push({
          ...slot,
          exemption: {
            type: existing.exemptionType || "manager_override",
            refId: existing.exemptionRefId || null,
            label: "مستثنى",
            reason: existing.exemptionReason || existing.notes || "مستثنى من الغياب",
          },
        });
        continue;
      }
    }

    // Rule #5: Has the shift period ended without any check-in?
    const shiftEnded = hasShiftPeriodEnded(
      targetDateStr,
      nowDateStr,
      nowHHMM,
      slot.scheduledStart,
      slot.scheduledEnd
    );

    if (policy.enabled && policy.autoProvisionalAbsenceEnabled && shiftEnded) {
      const autoRecord: AttendanceRecord = {
        id: `att-auto-abs-${slot.userId}-${targetDateStr}`,
        userId: slot.userId,
        userName: slot.userName,
        employeeId: slot.employeeId,
        shiftId: slot.shiftId,
        shiftName: slot.shiftName,
        organizationId: slot.organizationId,
        date: targetDateStr,
        checkInTime: null,
        checkInCoords: null,
        checkOutTime: null,
        checkOutCoords: null,
        status: "provisional_absent",
        scheduledStart: slot.scheduledStart,
        scheduledEnd: slot.scheduledEnd,
        delayMinutes: 0,
        gracePeriodAppliedMinutes: policy.gracePeriodMinutes,
        isOffDayAttendance: false,
        isProvisionalAbsence: true,
        exemptionType: null,
        exemptionRefId: null,
        exemptionReason: null,
        reviewStatus: "pending_review",
        reviewedByUserId: null,
        reviewedByName: null,
        reviewedAt: null,
        reviewNote: null,
        correctionHistory: [],
        verificationMethod: "manual",
        notes: `غياب مبدئي تلقائي — لم تُسجّل بصمة حضور طوال فترة المناوبة (${slot.shiftName}: ${slot.scheduledStart} - ${slot.scheduledEnd})، بانتظار مراجعة المدير`,
      };
      attendance.unshift(autoRecord);
      createdRecords.push(autoRecord);
      provisionalAbsentSlots.push({ ...slot, recordId: autoRecord.id });
      mutated = true;
    } else {
      waitingSlots.push(slot);
    }
  }

  return {
    mutated,
    createdRecords,
    exemptSlots,
    waitingSlots,
    provisionalAbsentSlots,
    confirmedAbsentSlots,
  };
}
