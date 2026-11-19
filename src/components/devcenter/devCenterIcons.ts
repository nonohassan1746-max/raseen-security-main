import React from "react";
import {
  Activity,
  Blocks,
  Code2,
  Cpu,
  Database,
  Eye,
  FlaskConical,
  GitBranch,
  HeartPulse,
  History,
  Lock,
  Plug,
  ShieldCheck,
  Terminal,
  TestTubes,
  Workflow,
} from "lucide-react";
import type { DevCenterModuleId } from "../../types";

export const DEV_CENTER_TITLES: Record<DevCenterModuleId, string> = {
  code_explorer: "مستعرض الشيفرة ومقترحات التعديل الآمن",
  ai_architect: "المهندس المعماري والمحلل الذكي",
  staging_sandbox: "بيئة الاختبار المعزولة ومعاينة التعديلات",
  release_governance: "بوابة موافقة المالك والنشر والتراجع",
  compatibility_qa: "محرك اختبارات التوافق والجودة التلقائي",
  db_backup_guardian: "حارس قواعد البيانات والنسخ الاحتياطي",
  perf_error_monitor: "مراقب الأخطاء والأداء الحي",
  security_secrets_vault: "خزينة الحماية ومفاتيح API والتدقيق الأمني",
  api_workbench: "مختبر واجهات البرمجة والربط التقني",
  module_registry: "سجل الوحدات والمكونات القابلة للتوسعة",
  audit_changelog_hub: "السجل الشامل للتعديلات والنشر ودراسة الجدوى",
  smart_command_center: "مركز الأوامر الذكي",
  nocode_builder: "البرمجة بدون كود",
  visual_assistant: "المساعد المرئي",
  safe_experiment_lab: "بيئة التجارب الآمنة",
  predictive_maintenance: "الصيانة التنبؤية",
};

export const DEV_CENTER_SHORT_TITLES: Record<DevCenterModuleId, string> = {
  code_explorer: "مستعرض الشيفرة",
  ai_architect: "المهندس الذكي",
  staging_sandbox: "بيئة الاختبار",
  release_governance: "النشر والتراجع",
  compatibility_qa: "اختبارات التوافق",
  db_backup_guardian: "النسخ الاحتياطي",
  perf_error_monitor: "الأداء والأخطاء",
  security_secrets_vault: "خزينة الحماية",
  api_workbench: "مختبر API",
  module_registry: "سجل الوحدات",
  audit_changelog_hub: "السجل والجدوى",
  smart_command_center: "مركز الأوامر",
  nocode_builder: "البرمجة بدون كود",
  visual_assistant: "المساعد المرئي",
  safe_experiment_lab: "بيئة التجارب",
  predictive_maintenance: "الصيانة التنبؤية",
};

export function getDevCenterModuleIcon(moduleId: DevCenterModuleId): React.ElementType {
  switch (moduleId) {
    case "code_explorer":
      return Code2;
    case "ai_architect":
      return Cpu;
    case "staging_sandbox":
      return FlaskConical;
    case "release_governance":
      return GitBranch;
    case "compatibility_qa":
      return ShieldCheck;
    case "db_backup_guardian":
      return Database;
    case "perf_error_monitor":
      return Activity;
    case "security_secrets_vault":
      return Lock;
    case "api_workbench":
      return Plug;
    case "module_registry":
      return Blocks;
    case "audit_changelog_hub":
      return History;
    case "smart_command_center":
      return Terminal;
    case "nocode_builder":
      return Workflow;
    case "visual_assistant":
      return Eye;
    case "safe_experiment_lab":
      return TestTubes;
    case "predictive_maintenance":
      return HeartPulse;
    default:
      return Code2;
  }
}
