import React from "react";
import {
  Activity,
  Briefcase,
  Building2,
  Cpu,
  IdCard,
  Mic,
  PackageCheck,
  PenTool,
  ShieldCheck,
} from "lucide-react";
import type { RaseenAddonId } from "../../types";

export const RASEEN_ADDON_TITLES: Record<RaseenAddonId, string> = {
  digital_twin: "التوأم الرقمي للمبنى",
  voice_assistant: "المساعد الصوتي الذكي",
  smart_automation: "محرك الأتمتة الذكية",
  account_protection: "الحماية الذكية للحسابات",
  smart_profile: "الملف المهني الذكي",
  digital_id: "الهوية الرقمية للموظف",
  custody_center: "مركز إدارة العهد",
  building_efficiency: "مراقب كفاءة المبنى",
  esignature_center: "التوقيع والاعتماد الإلكتروني",
};

export const RASEEN_ADDON_SHORT_TITLES: Record<RaseenAddonId, string> = {
  digital_twin: "التوأم الرقمي",
  voice_assistant: "المساعد الصوتي",
  smart_automation: "الأتمتة الذكية",
  account_protection: "حماية الحسابات",
  smart_profile: "الملف المهني",
  digital_id: "الهوية الرقمية",
  custody_center: "إدارة العهد",
  building_efficiency: "كفاءة المبنى",
  esignature_center: "التوقيع الإلكتروني",
};

export function getRaseenAddonIcon(addonId: RaseenAddonId): React.ElementType {
  switch (addonId) {
    case "digital_twin":
      return Building2;
    case "voice_assistant":
      return Mic;
    case "smart_automation":
      return Cpu;
    case "account_protection":
      return ShieldCheck;
    case "smart_profile":
      return Briefcase;
    case "digital_id":
      return IdCard;
    case "custody_center":
      return PackageCheck;
    case "building_efficiency":
      return Activity;
    case "esignature_center":
      return PenTool;
    default:
      return Building2;
  }
}
