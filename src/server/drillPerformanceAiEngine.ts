import type {
  DepartmentReadinessReport,
  DrillAiDimensionBreakdown,
  DrillAiTrainingRecommendation,
  DrillDimensionKey,
  DrillExecutiveSummary,
  DrillParticipantAiAnalysis,
  DrillParticipantEvidence,
  DrillReadinessTier,
  DrillScenarioTemplate,
  DrillScenarioType,
  DrillsAiSystemConfig,
  EmployeeDrillProfileSummary,
  SecurityDrillRecord,
} from "../types";

export const RASEEN_DRILLS_AI_ENGINE_VERSION = "RASEEN-AI-DRILLS-v2.0 (Evidence-Grounded Local Engine)";

export const GOVERNANCE_NOTICE_AR =
  "تحليل RASEEN AI استشاري وتدريبي مبني حصراً على البيانات والأدلة الموثقة في سجل الفرضية، ولا يصدر عنه أي عقوبات أو قرارات إدارية تلقائية، ويخضع بالكامل لمراجعة واعتماد المدير المختص.";

export const DRILL_SCENARIO_LABELS: Record<DrillScenarioType, string> = {
  fire_evacuation: "فرضية إخلاء وحريق",
  intrusion_response: "فرضية اشتباه وتسلل أمني",
  medical_emergency: "فرضية طوارئ طبية وإسعاف",
  power_outage: "فرضية انقطاع كهرباء وتشغيل طوارئ",
  gate_lockdown: "فرضية إغلاق أمني للبوابات",
  vip_protection: "فرضية تأمين ومرافقة كبار الشخصيات",
  general_readiness: "فرضية جاهزية أمنية عامة",
};

export const DRILL_DIMENSION_LABELS: Record<DrillDimensionKey, string> = {
  response_speed: "سرعة الاستجابة",
  discipline: "الانضباط والالتزام",
  communication: "التواصل والتنسيق",
  instruction_execution: "تنفيذ التعليمات",
};

export const DRILL_SCENARIO_TEMPLATES: DrillScenarioTemplate[] = [
  {
    id: "tpl-fire-evacuation",
    scenarioType: "fire_evacuation",
    labelAr: DRILL_SCENARIO_LABELS.fire_evacuation,
    title: "فرضية إخلاء حريق طارئ للمبنى الرئيسي",
    description:
      "محاكاة انطلاق إنذار حريق في أحد الطوابق وقياس سرعة استجابة الحراس، توجيه المراجعين والموظفين لنقاط التجمع، وتأمين المسارات وإبلاغ الدفاع المدني (998).",
    defaultLocation: "المبنى الرئيسي — البوابات ومخارج الطوارئ",
    targetResponseSeconds: 90,
    instructions: [
      { title: "التحقق الأولي من موقع الإنذار وتأكيد حالة الطوارئ خلال الثواني الأولى", mandatory: true, expectedSeconds: 30 },
      { title: "إطلاق التوجيه الصوتي وتنظيم إخلاء الموظفين والمراجعين بهدوء", mandatory: true, expectedSeconds: 60 },
      { title: "إبلاغ غرفة العمليات والمدير المناوب والدفاع المدني (998) بالموقع الدقيق", mandatory: true, expectedSeconds: 60 },
      { title: "التأكد من خلو الممرات وإغلاق الأبواب المقاومة للحريق وتفقد نقطة التجمع", mandatory: true, expectedSeconds: 120 },
      { title: "توثيق التقرير الميداني الفوري وحصر المتواجدين في نقطة التجمع", mandatory: false, expectedSeconds: 180 },
    ],
  },
  {
    id: "tpl-intrusion-response",
    scenarioType: "intrusion_response",
    labelAr: DRILL_SCENARIO_LABELS.intrusion_response,
    title: "فرضية اشتباه وتسلل أمني غير مصرح به",
    description:
      "اختبار جاهزية أفراد الأمن في رصد محاولة دخول غير مصرح بها، التحقق من الهوية بهدوء واحترافية، وتنسيق الدعم الفوري مع غرفة العمليات دون تصعيد غير نظامي.",
    defaultLocation: "البوابة الرئيسية والمحيط الخارجي",
    targetResponseSeconds: 60,
    instructions: [
      { title: "رصد الحالة والانتقال الفوري إلى نقطة التماس الآمنة", mandatory: true, expectedSeconds: 30 },
      { title: "توجيه بلاغ فوري واضح لغرفة العمليات والمشرف المناوب مع تحديد الموقع", mandatory: true, expectedSeconds: 45 },
      { title: "تطبيق بروتوكول التحقق من التصريح وحفظ مسافة الأمان المهنية", mandatory: true, expectedSeconds: 60 },
      { title: "تأمين المداخل المجاورة ومنع دخول غير المصرح لهم لحين وصول المساندة", mandatory: true, expectedSeconds: 90 },
      { title: "تدوين وصف الحالة والتوقيت الدقيق في سجل الفرضية", mandatory: false, expectedSeconds: 150 },
    ],
  },
  {
    id: "tpl-medical-emergency",
    scenarioType: "medical_emergency",
    labelAr: DRILL_SCENARIO_LABELS.medical_emergency,
    title: "فرضية حالة طبية طارئة وإسعاف أولي",
    description:
      "قياس سرعة الاستجابة لإصابة أو حالة إغماء مفاجئة لمراجع أو موظف، تأمين محيط المصاب، استدعاء الهلال الأحمر (997)، وتسهيل مسار سيارة الإسعاف.",
    defaultLocation: "بهو الاستقبال ومركز الخدمة",
    targetResponseSeconds: 75,
    instructions: [
      { title: "الوصول الفوري وتأمين محيط المصاب وإبعاد التجمهر", mandatory: true, expectedSeconds: 35 },
      { title: "التواصل المباشر مع الهلال الأحمر (997) وغرفة العمليات بوصف دقيق للحالة", mandatory: true, expectedSeconds: 50 },
      { title: "إحضار حقيبة الإسعافات الأولية وتطبيق الإجراء الآمن دون تدخل طبي غير مختص", mandatory: true, expectedSeconds: 75 },
      { title: "توجيه فرد لتأمين مسار دخول سيارة الإسعاف من البوابة الرئيسية", mandatory: true, expectedSeconds: 90 },
    ],
  },
  {
    id: "tpl-power-outage",
    scenarioType: "power_outage",
    labelAr: DRILL_SCENARIO_LABELS.power_outage,
    title: "فرضية انقطاع التيار الكهربائي وتأمين المصاعد والمخارج",
    description:
      "اختبار سرعة التحرك عند انقطاع مفاجئ للكهرباء، فحص المصاعد والمحتجزين المحتملين، تفعيل إنارة الطوارئ، والتنسيق مع الصيانة وإدارة المبنى.",
    defaultLocation: "غرفة الكهرباء والمصاعد والممرات الداخلية",
    targetResponseSeconds: 100,
    instructions: [
      { title: "التأكد الفوري من عدم وجود محتجزين داخل المصاعد وتهدئة المتواجدين", mandatory: true, expectedSeconds: 45 },
      { title: "الإبلاغ السريع لقسم الصيانة والمدير المناوب بحالة المولد الاحتياطي", mandatory: true, expectedSeconds: 60 },
      { title: "تأمين المداخل ومخارج الطوارئ والتحقق من عمل إنارة الطوارئ", mandatory: true, expectedSeconds: 90 },
      { title: "توجيه المراجعين بأمان وتوثيق زمن عودة الخدمة", mandatory: false, expectedSeconds: 140 },
    ],
  },
  {
    id: "tpl-gate-lockdown",
    scenarioType: "gate_lockdown",
    labelAr: DRILL_SCENARIO_LABELS.gate_lockdown,
    title: "فرضية إغلاق أمني شامل للبوابات والتحكم بالدخول",
    description:
      "قياس الانضباط والالتزام بالتعليمات عند إصدار أمر إغلاق أمني فوري لجميع البوابات والتحقق من جميع المركبات والأفراد.",
    defaultLocation: "جميع البوابات ونقاط التفتيش",
    targetResponseSeconds: 60,
    instructions: [
      { title: "استلام أمر الإغلاق وتأكيد الاستجابة فوراً عبر جهاز الاتصال", mandatory: true, expectedSeconds: 20 },
      { title: "إغلاق البوابة وتأمين نقاط الدخول والخروج حسب الخطة المعتمدة", mandatory: true, expectedSeconds: 50 },
      { title: "تطبيق التفتيش والتحقق الكامل دون استثناءات غير مصرح بها", mandatory: true, expectedSeconds: 75 },
      { title: "رفع تقرير التمام لغرفة العمليات عند اكتمال الإغلاق", mandatory: true, expectedSeconds: 90 },
    ],
  },
];

export function createDefaultDrillsAiConfig(organizationId: string, updatedBy = "النظام"): DrillsAiSystemConfig {
  return {
    organizationId,
    enabled: true,
    autoAnalyzeOnComplete: true,
    requireManagerApprovalBeforeEmployeeView: true,
    allowEmployeeSelfCheckIn: true,
    weights: {
      responseSpeed: 30,
      discipline: 25,
      communication: 20,
      instructionExecution: 25,
    },
    thresholds: {
      excellentMin: 90,
      veryGoodMin: 80,
      goodMin: 70,
      needsDevelopmentMin: 55,
    },
    governanceLockNoPenalties: true,
    customTrainingNotes: "",
    updatedAt: new Date().toISOString(),
    updatedBy,
  };
}

export function sanitizeDrillsAiConfig(
  input: Partial<DrillsAiSystemConfig> | undefined,
  organizationId: string,
  actorName: string,
  existing?: DrillsAiSystemConfig
): DrillsAiSystemConfig {
  const base = existing || createDefaultDrillsAiConfig(organizationId, actorName);
  const rawW = input?.weights || base.weights;
  let wResp = Math.max(5, Math.min(70, Math.round(Number(rawW.responseSpeed ?? base.weights.responseSpeed))));
  let wDisc = Math.max(5, Math.min(70, Math.round(Number(rawW.discipline ?? base.weights.discipline))));
  let wComm = Math.max(5, Math.min(70, Math.round(Number(rawW.communication ?? base.weights.communication))));
  let wInst = Math.max(5, Math.min(70, Math.round(Number(rawW.instructionExecution ?? base.weights.instructionExecution))));

  const sum = wResp + wDisc + wComm + wInst;
  if (sum !== 100 && sum > 0) {
    wResp = Math.round((wResp / sum) * 100);
    wDisc = Math.round((wDisc / sum) * 100);
    wComm = Math.round((wComm / sum) * 100);
    wInst = Math.max(5, 100 - (wResp + wDisc + wComm));
  }

  const rawT = input?.thresholds || base.thresholds;
  const excellentMin = Math.max(85, Math.min(98, Math.round(Number(rawT.excellentMin ?? base.thresholds.excellentMin))));
  const veryGoodMin = Math.max(75, Math.min(excellentMin - 5, Math.round(Number(rawT.veryGoodMin ?? base.thresholds.veryGoodMin))));
  const goodMin = Math.max(60, Math.min(veryGoodMin - 5, Math.round(Number(rawT.goodMin ?? base.thresholds.goodMin))));
  const needsDevelopmentMin = Math.max(40, Math.min(goodMin - 5, Math.round(Number(rawT.needsDevelopmentMin ?? base.thresholds.needsDevelopmentMin))));

  return {
    organizationId,
    enabled: input?.enabled !== undefined ? Boolean(input.enabled) : base.enabled,
    autoAnalyzeOnComplete:
      input?.autoAnalyzeOnComplete !== undefined ? Boolean(input.autoAnalyzeOnComplete) : base.autoAnalyzeOnComplete,
    requireManagerApprovalBeforeEmployeeView:
      input?.requireManagerApprovalBeforeEmployeeView !== undefined
        ? Boolean(input.requireManagerApprovalBeforeEmployeeView)
        : base.requireManagerApprovalBeforeEmployeeView,
    allowEmployeeSelfCheckIn:
      input?.allowEmployeeSelfCheckIn !== undefined ? Boolean(input.allowEmployeeSelfCheckIn) : base.allowEmployeeSelfCheckIn,
    weights: {
      responseSpeed: wResp,
      discipline: wDisc,
      communication: wComm,
      instructionExecution: wInst,
    },
    thresholds: {
      excellentMin,
      veryGoodMin,
      goodMin,
      needsDevelopmentMin,
    },
    // Always strictly locked to true: RASEEN AI NEVER issues automatic penalties or administrative decisions
    governanceLockNoPenalties: true,
    customTrainingNotes:
      input?.customTrainingNotes !== undefined
        ? String(input.customTrainingNotes).slice(0, 800)
        : base.customTrainingNotes || "",
    updatedAt: new Date().toISOString(),
    updatedBy: actorName,
  };
}

export function classifyReadinessTier(
  score: number,
  config: DrillsAiSystemConfig
): { tier: DrillReadinessTier; labelAr: string } {
  const s = Math.round(score);
  if (s >= config.thresholds.excellentMin) {
    return { tier: "excellent", labelAr: "جاهزية ممتازة" };
  }
  if (s >= config.thresholds.veryGoodMin) {
    return { tier: "very_good", labelAr: "جاهزية عالية جداً" };
  }
  if (s >= config.thresholds.goodMin) {
    return { tier: "good", labelAr: "جاهزية جيدة" };
  }
  if (s >= config.thresholds.needsDevelopmentMin) {
    return { tier: "needs_development", labelAr: "يحتاج تطوير تدريبي" };
  }
  return { tier: "urgent_training", labelAr: "أولوية تدريب عاجلة" };
}

function classifyDimensionStatus(score: number): "strong" | "good" | "needs_improvement" | "critical" {
  if (score >= 88) return "strong";
  if (score >= 74) return "good";
  if (score >= 58) return "needs_improvement";
  return "critical";
}

function clampScore(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

function computeResponseSpeedScore(
  attended: boolean,
  responseTimeSeconds: number,
  targetResponseSeconds: number
): { score: number; evidence: string } {
  if (!attended) {
    return {
      score: 0,
      evidence: "لم يتم تسجيل حضور ومشاركة فعلية في الفرضية (0 ثانية استجابة موثقة).",
    };
  }
  const target = Math.max(15, Number(targetResponseSeconds || 90));
  const actual = Math.max(1, Math.round(Number(responseTimeSeconds || target)));
  const ratio = actual / target;

  let score: number;
  if (ratio <= 0.75) {
    score = 100;
  } else if (ratio <= 1.0) {
    // Smooth 92..100 within target
    score = Math.round(100 - ((ratio - 0.75) / 0.25) * 8);
  } else if (ratio <= 1.5) {
    // 68..92 when up to 50% slower than target
    score = Math.round(92 - ((ratio - 1.0) / 0.5) * 24);
  } else if (ratio <= 2.2) {
    // 40..68 when 1.5x..2.2x target
    score = Math.round(68 - ((ratio - 1.5) / 0.7) * 28);
  } else {
    score = Math.max(20, Math.round(40 - (ratio - 2.2) * 10));
  }

  const diff = actual - target;
  const diffText =
    diff <= 0
      ? `أسرع من الزمن المستهدف بـ ${Math.abs(diff)} ثانية`
      : `تأخر عن الزمن المستهدف بـ ${diff} ثانية`;

  return {
    score: clampScore(score),
    evidence: `زمن الاستجابة الموثق: ${actual} ثانية مقابل الزمن المستهدف ${target} ثانية (${diffText}).`,
  };
}

function computeInstructionScore(
  attended: boolean,
  completedStepIds: string[],
  instructions: SecurityDrillRecord["instructions"]
): { score: number; evidence: string; missedMandatoryCount: number } {
  if (!attended) {
    return {
      score: 0,
      evidence: "لم يتم تنفيذ أي خطوة لعدم تسجيل مشاركة فعلية في الفرضية.",
      missedMandatoryCount: instructions.filter((i) => i.mandatory).length,
    };
  }
  if (!instructions || instructions.length === 0) {
    return {
      score: 85,
      evidence: "لا توجد قائمة خطوات فرعية مفصّلة في هذه الفرضية (تم اعتماد التقييم القياسي).",
      missedMandatoryCount: 0,
    };
  }

  const completedSet = new Set(completedStepIds || []);
  let totalPoints = 0;
  let earnedPoints = 0;
  let completedTotal = 0;
  let mandatoryTotal = 0;
  let mandatoryCompleted = 0;

  for (const step of instructions) {
    const pts = step.mandatory ? 2 : 1;
    totalPoints += pts;
    if (step.mandatory) mandatoryTotal += 1;
    if (completedSet.has(step.id)) {
      earnedPoints += pts;
      completedTotal += 1;
      if (step.mandatory) mandatoryCompleted += 1;
    }
  }

  const score = totalPoints > 0 ? clampScore((earnedPoints / totalPoints) * 100) : 100;
  const missedMandatoryCount = Math.max(0, mandatoryTotal - mandatoryCompleted);
  const evidence = `نُفّذت ${completedTotal} من أصل ${instructions.length} خطوة معتمدة (منها ${mandatoryCompleted} من ${mandatoryTotal} خطوة إلزامية).`;

  return { score, evidence, missedMandatoryCount };
}

function buildRecommendationsForParticipant(
  drill: SecurityDrillRecord,
  participant: DrillParticipantEvidence,
  dimensions: DrillAiDimensionBreakdown[],
  missedMandatoryCount: number,
  config: DrillsAiSystemConfig
): DrillAiTrainingRecommendation[] {
  const recs: DrillAiTrainingRecommendation[] = [];
  const scenarioLabel = DRILL_SCENARIO_LABELS[drill.scenarioType] || "الفرضية الأمنية";

  if (!participant.attended) {
    recs.push({
      id: `rec-${drill.id}-${participant.userId}-attendance`,
      dimension: "discipline",
      dimensionLabel: DRILL_DIMENSION_LABELS.discipline,
      priority: "high",
      title: `جدولة فرضية تعويضية لـ ${scenarioLabel}`,
      actionPlan:
        "تنسيق جلسة محاكاة تعويضية مجدولة مع المشرف الميداني لضمان اكتساب الخبرة العملية في سيناريو الطوارئ دون أي إجراء عقابي.",
      evidenceBasis: "عدم تسجيل مشاركة فعلية في سجل حضور الفرضية الموثق.",
      suggestedDurationHours: 1.5,
    });
    return recs;
  }

  for (const dim of dimensions) {
    if (dim.score >= 85) continue;
    const priority: "high" | "medium" | "low" = dim.score < 65 ? "high" : dim.score < 78 ? "medium" : "low";

    if (dim.key === "response_speed") {
      recs.push({
        id: `rec-${drill.id}-${participant.userId}-speed`,
        dimension: "response_speed",
        dimensionLabel: dim.label,
        priority,
        title: `تمرين عملي على تقليص زمن الاستجابة في ${scenarioLabel}`,
        actionPlan: `تنفيذ تمرين ميداني قصير على مسارات الحركة السريعة والاستعداد المسبق للوصول ضمن الزمن المستهدف (${drill.targetResponseSeconds} ثانية).`,
        evidenceBasis: dim.evidence,
        suggestedDurationHours: priority === "high" ? 2 : 1,
      });
    } else if (dim.key === "discipline") {
      recs.push({
        id: `rec-${drill.id}-${participant.userId}-discipline`,
        dimension: "discipline",
        dimensionLabel: dim.label,
        priority,
        title: "ورشة تعزيز الانضباط الميداني والجاهزية التشغيلية",
        actionPlan:
          "مراجعة قائمة التحقق الميدانية قبل الوردية (الالتزام بالنقطة، الجاهزية بالزي والمعدات، والثبات الانفعالي أثناء الطوارئ).",
        evidenceBasis: dim.evidence,
        suggestedDurationHours: 1.5,
      });
    } else if (dim.key === "communication") {
      recs.push({
        id: `rec-${drill.id}-${participant.userId}-comms`,
        dimension: "communication",
        dimensionLabel: dim.label,
        priority,
        title: "تدريب بروتوكول التبليغ السريع والتنسيق مع غرفة العمليات",
        actionPlan:
          "التدرب على صياغة البلاغ الميداني المختصر (الموقع، نوع الحدث، عدد المتأثرين، الإجراء الفوري) والتنسيق عبر قنوات الاتصال المعتمدة.",
        evidenceBasis: dim.evidence,
        suggestedDurationHours: 1,
      });
    } else if (dim.key === "instruction_execution") {
      recs.push({
        id: `rec-${drill.id}-${participant.userId}-instructions`,
        dimension: "instruction_execution",
        dimensionLabel: dim.label,
        priority,
        title: `مراجعة تطبيقية للخطوات الإلزامية في ${scenarioLabel}`,
        actionPlan:
          missedMandatoryCount > 0
            ? `التركيز التطبيقي على استكمال الخطوات الإلزامية غير المكتملة (${missedMandatoryCount} خطوة) بالتسلسل القياسي المعتمد قبل إغلاق الفرضية.`
            : "إجراء مراجعة عملية لتسلسل خطوات خطة الطوارئ لضمان التنفيذ الكامل بنسبة 100%.",
        evidenceBasis: dim.evidence,
        suggestedDurationHours: priority === "high" ? 2 : 1,
      });
    }
  }

  if (recs.length === 0) {
    recs.push({
      id: `rec-${drill.id}-${participant.userId}-advanced`,
      dimension: "instruction_execution",
      dimensionLabel: "تطوير قيادي متقدم",
      priority: "low",
      title: "ترشيح لتدريب متقدم كقائد فريق إخلاء / قدوة ميدانية",
      actionPlan:
        "الاستفادة من الأداء المتميز في دعم تدريب الزملاء الجدد والمشاركة في قيادة الفرضيات المركّبة القادمة.",
      evidenceBasis: `تحقيق أداء متقدم ومتوازن عبر جميع المحاور الأربعة في ${scenarioLabel}.`,
      suggestedDurationHours: 1,
    });
  }

  if (config.customTrainingNotes && config.customTrainingNotes.trim()) {
    recs[0].actionPlan = `${recs[0].actionPlan} — توجيه إضافي معتمد من الإدارة: ${config.customTrainingNotes.trim()}`;
  }

  return recs;
}

export function analyzeParticipantPerformance(
  drill: SecurityDrillRecord,
  participant: DrillParticipantEvidence,
  priorAnalysesForUser: DrillParticipantAiAnalysis[],
  config: DrillsAiSystemConfig,
  existingAnalysis?: DrillParticipantAiAnalysis
): DrillParticipantAiAnalysis {
  const resp = computeResponseSpeedScore(
    participant.attended,
    participant.responseTimeSeconds,
    drill.targetResponseSeconds
  );
  const discScore = participant.attended ? clampScore(Number(participant.disciplineScoreInput ?? 80)) : 0;
  const commScore = participant.attended ? clampScore(Number(participant.communicationScoreInput ?? 80)) : 0;
  const inst = computeInstructionScore(participant.attended, participant.completedStepIds, drill.instructions);

  const noteSnippet = participant.documentedNotes?.trim()
    ? ` — ملاحظة موثقة: "${participant.documentedNotes.trim().slice(0, 120)}"`
    : "";

  const dimensions: DrillAiDimensionBreakdown[] = [
    {
      key: "response_speed",
      label: DRILL_DIMENSION_LABELS.response_speed,
      score: resp.score,
      weight: config.weights.responseSpeed,
      weightedContribution: Number(((resp.score * config.weights.responseSpeed) / 100).toFixed(1)),
      status: classifyDimensionStatus(resp.score),
      evidence: resp.evidence,
    },
    {
      key: "discipline",
      label: DRILL_DIMENSION_LABELS.discipline,
      score: discScore,
      weight: config.weights.discipline,
      weightedContribution: Number(((discScore * config.weights.discipline) / 100).toFixed(1)),
      status: classifyDimensionStatus(discScore),
      evidence: participant.attended
        ? `تقييم الانضباط الميداني والالتزام بالموقع والمعدات الموثق: ${discScore}/100${noteSnippet}.`
        : "غياب عن المشاركة الميدانية في الفرضية.",
    },
    {
      key: "communication",
      label: DRILL_DIMENSION_LABELS.communication,
      score: commScore,
      weight: config.weights.communication,
      weightedContribution: Number(((commScore * config.weights.communication) / 100).toFixed(1)),
      status: classifyDimensionStatus(commScore),
      evidence: participant.attended
        ? `جودة التبليغ والتواصل مع غرفة العمليات والفريق الموثقة: ${commScore}/100${
            participant.selfReportNote ? ` (تأكيد ميداني: "${participant.selfReportNote.slice(0, 80)}")` : ""
          }.`
        : "لم يُرصد تواصل ميداني لعدم حضور الفرضية.",
    },
    {
      key: "instruction_execution",
      label: DRILL_DIMENSION_LABELS.instruction_execution,
      score: inst.score,
      weight: config.weights.instructionExecution,
      weightedContribution: Number(((inst.score * config.weights.instructionExecution) / 100).toFixed(1)),
      status: classifyDimensionStatus(inst.score),
      evidence: inst.evidence,
    },
  ];

  const totalScore = clampScore(dimensions.reduce((acc, d) => acc + d.weightedContribution, 0));

  // Strengths & Weaknesses strictly backed by documented numbers
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const sortedDesc = [...dimensions].sort((a, b) => b.score - a.score);

  for (const d of sortedDesc) {
    if (d.score >= 85) {
      strengths.push(`${d.label} (${d.score}/100): ${d.evidence}`);
    } else if (d.score < 74) {
      weaknesses.push(`${d.label} (${d.score}/100): ${d.evidence}`);
    }
  }

  if (strengths.length === 0 && participant.attended && sortedDesc[0]) {
    strengths.push(`أعلى محور أداء للمشارك هو ${sortedDesc[0].label} بدرجة ${sortedDesc[0].score}/100 (${sortedDesc[0].evidence}).`);
  }
  if (weaknesses.length === 0 && participant.attended) {
    const lowest = sortedDesc[sortedDesc.length - 1];
    if (lowest && lowest.score < 95) {
      weaknesses.push(`فرصة تحسين طفيفة في ${lowest.label} (${lowest.score}/100) للوصول إلى الدرجة الكاملة.`);
    }
  }

  // Historical comparison against prior drills of this employee
  const priorSorted = [...priorAnalysesForUser]
    .filter((a) => a.drillId !== drill.id)
    .sort((a, b) => String(b.drillDate || b.analyzedAt).localeCompare(String(a.drillDate || a.analyzedAt)));

  const latestPrior = priorSorted[0] || null;
  const priorAvg =
    priorSorted.length > 0
      ? Number((priorSorted.reduce((s, p) => s + p.effectiveScore, 0) / priorSorted.length).toFixed(1))
      : null;

  const delta = latestPrior ? Number((totalScore - latestPrior.effectiveScore).toFixed(1)) : null;
  let trend: DrillParticipantAiAnalysis["comparison"]["trend"] = "first_assessment";
  if (delta !== null) {
    if (delta >= 3) trend = "improved";
    else if (delta <= -3) trend = "declined";
    else trend = "stable";
  }

  const recommendations = buildRecommendationsForParticipant(
    drill,
    participant,
    dimensions,
    inst.missedMandatoryCount,
    config
  );

  // Preserve manager approval if already reviewed, otherwise mark pending_review
  const reviewStatus = existingAnalysis?.reviewStatus || "pending_review";
  const managerAdjustedScore =
    reviewStatus === "adjusted" && typeof existingAnalysis?.managerAdjustedScore === "number"
      ? clampScore(existingAnalysis.managerAdjustedScore)
      : null;
  const effectiveScore = managerAdjustedScore !== null ? managerAdjustedScore : totalScore;
  const readiness = classifyReadinessTier(effectiveScore, config);

  const trendPhrase =
    trend === "first_assessment"
      ? "وهو أول تقييم مسجل للموظف في مركز الفرضيات."
      : trend === "improved"
      ? `بتحسّن واضح قدره (+${delta}) درجة مقارنة بالفرضية السابقة (${latestPrior?.drillTitle}).`
      : trend === "declined"
      ? `بتراجع قدره (${delta}) درجة مقارنة بالفرضية السابقة (${latestPrior?.drillTitle})، ما يستدعي دعماً تدريبياً موجّهاً.`
      : `بمستوى مستقر (${delta! >= 0 ? "+" : ""}${delta} درجة) مقارنة بالفرضية السابقة (${latestPrior?.drillTitle}).`;

  const executiveSummaryAr = `حقق ${participant.userName} تقييماً إجمالياً قدره ${effectiveScore}/100 (${readiness.labelAr}) في "${drill.title}"، ${trendPhrase}`;

  return {
    id: existingAnalysis?.id || `anl-${drill.id}-${participant.userId}`,
    drillId: drill.id,
    drillCode: drill.code,
    drillTitle: drill.title,
    drillDate: drill.scheduledDate,
    scenarioType: drill.scenarioType,
    userId: participant.userId,
    userName: participant.userName,
    employeeCode: participant.employeeCode,
    jobTitle: participant.jobTitle,
    totalScore,
    effectiveScore,
    readinessTier: readiness.tier,
    readinessLabelAr: readiness.labelAr,
    dimensions,
    strengths,
    weaknesses,
    recommendations,
    comparison: {
      previousDrillId: latestPrior?.drillId || null,
      previousDrillTitle: latestPrior?.drillTitle || null,
      previousDrillDate: latestPrior?.drillDate || null,
      previousScore: latestPrior ? latestPrior.effectiveScore : null,
      delta,
      trend,
      previousCount: priorSorted.length,
      personalAverageBefore: priorAvg,
    },
    executiveSummaryAr,
    governanceNotice: GOVERNANCE_NOTICE_AR,
    noAutomatedPenalties: true,
    reviewStatus,
    reviewedByUserId: existingAnalysis?.reviewedByUserId || null,
    reviewedByName: existingAnalysis?.reviewedByName || null,
    reviewedAt: existingAnalysis?.reviewedAt || null,
    managerReviewNotes: existingAnalysis?.managerReviewNotes || "",
    managerAdjustedScore,
    analyzedAt: new Date().toISOString(),
    engineVersion: RASEEN_DRILLS_AI_ENGINE_VERSION,
  };
}

export function buildDrillExecutiveSummary(
  drill: SecurityDrillRecord,
  analyses: DrillParticipantAiAnalysis[],
  config: DrillsAiSystemConfig
): DrillExecutiveSummary {
  const analyzedCount = analyses.length;
  const attendedParticipants = (drill.participants || []).filter((p) => p.attended);
  const attendedCount = attendedParticipants.length;

  const averageScore =
    analyzedCount > 0
      ? Number((analyses.reduce((s, a) => s + a.effectiveScore, 0) / analyzedCount).toFixed(1))
      : 0;

  const averageResponseSeconds =
    attendedCount > 0
      ? Math.round(attendedParticipants.reduce((s, p) => s + Number(p.responseTimeSeconds || 0), 0) / attendedCount)
      : 0;

  const dimensionAverages: Record<DrillDimensionKey, number> = {
    response_speed: 0,
    discipline: 0,
    communication: 0,
    instruction_execution: 0,
  };

  if (analyzedCount > 0) {
    (["response_speed", "discipline", "communication", "instruction_execution"] as DrillDimensionKey[]).forEach((k) => {
      const sum = analyses.reduce((acc, a) => {
        const d = a.dimensions.find((x) => x.key === k);
        return acc + (d ? d.score : 0);
      }, 0);
      dimensionAverages[k] = Number((sum / analyzedCount).toFixed(1));
    });
  }

  const topPerformers = [...analyses]
    .sort((a, b) => b.effectiveScore - a.effectiveScore)
    .slice(0, 3)
    .map((a) => ({ userId: a.userId, userName: a.userName, score: a.effectiveScore }));

  const focusAreas = (["response_speed", "discipline", "communication", "instruction_execution"] as DrillDimensionKey[])
    .map((key) => ({ key, label: DRILL_DIMENSION_LABELS[key], averageScore: dimensionAverages[key] }))
    .sort((a, b) => a.averageScore - b.averageScore)
    .slice(0, 2);

  const readiness = classifyReadinessTier(averageScore, config);
  const pendingReviewCount = analyses.filter((a) => a.reviewStatus === "pending_review").length;
  const approvedCount = analyses.length - pendingReviewCount;

  const weakest = focusAreas[0];
  const executiveBriefAr =
    analyzedCount === 0
      ? "لا توجد نتائج محلّلة بعد لهذه الفرضية."
      : `شارَك ${attendedCount} من أصل ${analyzedCount} فرد في "${drill.title}" بمتوسط جاهزية ${averageScore}/100 (${readiness.labelAr}) ومتوسط استجابة ${averageResponseSeconds} ثانية. أبرز محور للتطوير التدريبي: ${weakest?.label || "التحسين المستمر"} (${weakest?.averageScore ?? 0}/100).`;

  return {
    analyzedCount,
    attendedCount,
    averageScore,
    readinessTier: readiness.tier,
    readinessLabelAr: readiness.labelAr,
    averageResponseSeconds,
    dimensionAverages,
    topPerformers,
    focusAreas,
    executiveBriefAr,
    pendingReviewCount,
    approvedCount,
    generatedAt: new Date().toISOString(),
  };
}

export function runFullDrillAiAnalysis(
  drill: SecurityDrillRecord,
  allOrgDrills: SecurityDrillRecord[],
  config: DrillsAiSystemConfig
): { analyses: DrillParticipantAiAnalysis[]; summary: DrillExecutiveSummary } {
  const existingMap = new Map<string, DrillParticipantAiAnalysis>(
    (drill.aiAnalyses || []).map((a) => [a.userId, a])
  );

  // Collect all prior analyses from OTHER drills in chronological order
  const priorByUser = new Map<string, DrillParticipantAiAnalysis[]>();
  for (const other of allOrgDrills) {
    if (other.id === drill.id || other.status === "archived") continue;
    for (const anl of other.aiAnalyses || []) {
      const list = priorByUser.get(anl.userId) || [];
      list.push(anl);
      priorByUser.set(anl.userId, list);
    }
  }

  const analyses = (drill.participants || []).map((participant) =>
    analyzeParticipantPerformance(
      drill,
      participant,
      priorByUser.get(participant.userId) || [],
      config,
      existingMap.get(participant.userId)
    )
  );

  const summary = buildDrillExecutiveSummary(drill, analyses, config);
  return { analyses, summary };
}

export function buildEmployeePerformanceProfiles(
  drills: SecurityDrillRecord[],
  users: Array<{ id: string; name: string; employeeCode?: string; employeeId?: string; title?: string; department?: string }>,
  config: DrillsAiSystemConfig,
  options?: { onlyApprovedForUserId?: string | null }
): EmployeeDrillProfileSummary[] {
  const userMap = new Map(users.map((u) => [u.id, u]));
  const analysesByUser = new Map<string, Array<{ anl: DrillParticipantAiAnalysis; respSec: number }>>();

  for (const drill of drills) {
    if (drill.status === "archived") continue;
    const partMap = new Map((drill.participants || []).map((p) => [p.userId, p]));
    for (const anl of drill.aiAnalyses || []) {
      if (
        options?.onlyApprovedForUserId &&
        anl.userId === options.onlyApprovedForUserId &&
        config.requireManagerApprovalBeforeEmployeeView &&
        anl.reviewStatus === "pending_review"
      ) {
        continue;
      }
      const list = analysesByUser.get(anl.userId) || [];
      list.push({ anl, respSec: Number(partMap.get(anl.userId)?.responseTimeSeconds || 0) });
      analysesByUser.set(anl.userId, list);
    }
  }

  const profiles: EmployeeDrillProfileSummary[] = [];

  for (const [userId, entries] of analysesByUser.entries()) {
    const sortedAsc = [...entries].sort((a, b) =>
      String(a.anl.drillDate || a.anl.analyzedAt).localeCompare(String(b.anl.drillDate || b.anl.analyzedAt))
    );
    const latest = sortedAsc[sortedAsc.length - 1];
    const prev = sortedAsc.length >= 2 ? sortedAsc[sortedAsc.length - 2] : null;
    const scores = sortedAsc.map((e) => e.anl.effectiveScore);
    const avg = Number((scores.reduce((s, v) => s + v, 0) / scores.length).toFixed(1));
    const avgResp = Math.round(sortedAsc.reduce((s, e) => s + e.respSec, 0) / sortedAsc.length);

    const dimensionAverages: Record<DrillDimensionKey, number> = {
      response_speed: 0,
      discipline: 0,
      communication: 0,
      instruction_execution: 0,
    };
    (["response_speed", "discipline", "communication", "instruction_execution"] as DrillDimensionKey[]).forEach((k) => {
      const sum = sortedAsc.reduce((acc, e) => {
        const d = e.anl.dimensions.find((x) => x.key === k);
        return acc + (d ? d.score : 0);
      }, 0);
      dimensionAverages[k] = Number((sum / sortedAsc.length).toFixed(1));
    });

    const deltaFromPrevious = prev ? Number((latest.anl.effectiveScore - prev.anl.effectiveScore).toFixed(1)) : null;
    let overallTrend: EmployeeDrillProfileSummary["overallTrend"] = "first_assessment";
    if (deltaFromPrevious !== null) {
      if (deltaFromPrevious >= 3) overallTrend = "improved";
      else if (deltaFromPrevious <= -3) overallTrend = "declined";
      else overallTrend = "stable";
    }

    const readiness = classifyReadinessTier(avg, config);
    const u = userMap.get(userId);

    // Aggregate top strengths & recurring weaknesses from latest 3 drills
    const recent = sortedAsc.slice(-3).reverse();
    const topStrengths = Array.from(new Set(recent.flatMap((r) => r.anl.strengths))).slice(0, 4);
    const recurringWeaknesses = Array.from(new Set(recent.flatMap((r) => r.anl.weaknesses))).slice(0, 4);
    const activeRecommendations = latest.anl.recommendations.slice(0, 4);

    profiles.push({
      userId,
      userName: u?.name || latest.anl.userName,
      employeeCode: u?.employeeCode || u?.employeeId || latest.anl.employeeCode || userId,
      jobTitle: u?.title || latest.anl.jobTitle || "فرد أمن وسلامة",
      department: u?.department || "إدارة الأمن والسلامة",
      totalDrills: sortedAsc.length,
      approvedDrills: sortedAsc.filter((e) => e.anl.reviewStatus !== "pending_review").length,
      averageScore: avg,
      latestScore: latest.anl.effectiveScore,
      bestScore: Math.max(...scores),
      lowestScore: Math.min(...scores),
      averageResponseSeconds: avgResp,
      overallTrend,
      deltaFromPrevious,
      readinessTier: readiness.tier,
      readinessLabelAr: readiness.labelAr,
      dimensionAverages,
      topStrengths,
      recurringWeaknesses,
      activeRecommendations,
      history: sortedAsc.reverse().map((e) => ({
        drillId: e.anl.drillId,
        drillCode: e.anl.drillCode,
        drillTitle: e.anl.drillTitle,
        drillDate: e.anl.drillDate,
        scenarioType: e.anl.scenarioType,
        totalScore: e.anl.totalScore,
        effectiveScore: e.anl.effectiveScore,
        delta: e.anl.comparison.delta,
        reviewStatus: e.anl.reviewStatus,
        responseTimeSeconds: e.respSec,
        dimensions: e.anl.dimensions,
      })),
    });
  }

  return profiles.sort((a, b) => b.averageScore - a.averageScore);
}

export function buildDepartmentReadinessReport(
  drills: SecurityDrillRecord[],
  profiles: EmployeeDrillProfileSummary[],
  organizationId: string,
  organizationName: string,
  config: DrillsAiSystemConfig
): DepartmentReadinessReport {
  const activeDrills = drills.filter((d) => d.status !== "archived");
  const completedDrills = activeDrills.filter((d) => d.status === "completed");
  const allAnalyses = activeDrills.flatMap((d) => d.aiAnalyses || []);

  const totalEvaluationsCount = allAnalyses.length;
  const pendingReviewsCount = allAnalyses.filter((a) => a.reviewStatus === "pending_review").length;
  const approvedReviewsCount = totalEvaluationsCount - pendingReviewsCount;

  const overallReadinessScore =
    totalEvaluationsCount > 0
      ? Number((allAnalyses.reduce((s, a) => s + a.effectiveScore, 0) / totalEvaluationsCount).toFixed(1))
      : 0;

  const readiness = classifyReadinessTier(overallReadinessScore, config);

  const attendedEntries = activeDrills.flatMap((d) => (d.participants || []).filter((p) => p.attended));
  const averageResponseSeconds =
    attendedEntries.length > 0
      ? Math.round(attendedEntries.reduce((s, p) => s + Number(p.responseTimeSeconds || 0), 0) / attendedEntries.length)
      : 0;

  const dimensionAverages: Record<DrillDimensionKey, number> = {
    response_speed: 0,
    discipline: 0,
    communication: 0,
    instruction_execution: 0,
  };
  if (totalEvaluationsCount > 0) {
    (["response_speed", "discipline", "communication", "instruction_execution"] as DrillDimensionKey[]).forEach((k) => {
      const sum = allAnalyses.reduce((acc, a) => {
        const d = a.dimensions.find((x) => x.key === k);
        return acc + (d ? d.score : 0);
      }, 0);
      dimensionAverages[k] = Number((sum / totalEvaluationsCount).toFixed(1));
    });
  }

  // Breakdown by scenario type
  const scenarioMap = new Map<DrillScenarioType, { count: number; scores: number[] }>();
  for (const d of activeDrills) {
    if (!d.aiAnalyses || d.aiAnalyses.length === 0) continue;
    const item = scenarioMap.get(d.scenarioType) || { count: 0, scores: [] };
    item.count += 1;
    item.scores.push(d.aiSummary?.averageScore ?? 0);
    scenarioMap.set(d.scenarioType, item);
  }
  const scenarioBreakdown = Array.from(scenarioMap.entries()).map(([scenarioType, val]) => ({
    scenarioType,
    labelAr: DRILL_SCENARIO_LABELS[scenarioType] || scenarioType,
    drillsCount: val.count,
    averageScore: Number((val.scores.reduce((s, v) => s + v, 0) / val.scores.length).toFixed(1)),
  }));

  // Chronological trend across drills
  const drillTrendSeries = [...activeDrills]
    .filter((d) => (d.aiAnalyses || []).length > 0)
    .sort((a, b) => String(a.scheduledDate || a.createdAt).localeCompare(String(b.scheduledDate || b.createdAt)))
    .map((d) => ({
      drillId: d.id,
      drillCode: d.code,
      drillTitle: d.title,
      drillDate: d.scheduledDate,
      scenarioType: d.scenarioType,
      averageScore: d.aiSummary?.averageScore ?? 0,
      participantsCount: d.aiAnalyses.length,
      averageResponseSeconds: d.aiSummary?.averageResponseSeconds ?? 0,
    }));

  const topEmployees = profiles.slice(0, 5).map((p) => ({
    userId: p.userId,
    userName: p.userName,
    employeeCode: p.employeeCode,
    averageScore: p.averageScore,
    drillsCount: p.totalDrills,
    trend: p.overallTrend,
  }));

  const employeesNeedingTraining = profiles
    .filter((p) => p.averageScore < config.thresholds.veryGoodMin)
    .sort((a, b) => a.averageScore - b.averageScore)
    .slice(0, 6)
    .map((p) => {
      const weakestKey = (["response_speed", "discipline", "communication", "instruction_execution"] as DrillDimensionKey[])
        .sort((k1, k2) => p.dimensionAverages[k1] - p.dimensionAverages[k2])[0];
      return {
        userId: p.userId,
        userName: p.userName,
        employeeCode: p.employeeCode,
        averageScore: p.averageScore,
        weakestDimensionLabel: DRILL_DIMENSION_LABELS[weakestKey],
        weakestDimensionScore: p.dimensionAverages[weakestKey],
        primaryRecommendation: p.activeRecommendations[0]?.title || "برنامج تدريب ميداني موجّه",
      };
    });

  // Department-level evidence-grounded training recommendations
  const departmentRecommendations: string[] = [];
  const sortedDims = (["response_speed", "discipline", "communication", "instruction_execution"] as DrillDimensionKey[])
    .map((k) => ({ key: k, label: DRILL_DIMENSION_LABELS[k], avg: dimensionAverages[k] }))
    .sort((a, b) => a.avg - b.avg);

  if (totalEvaluationsCount === 0) {
    departmentRecommendations.push(
      "البدء بإنشاء أول فرضية أمنية (مثل إخلاء الحريق أو إغلاق البوابات) وتوثيق أداء المشاركين لتفعيل خط الأساس لمؤشر الجاهزية الأمنية."
    );
  } else {
    if (sortedDims[0] && sortedDims[0].avg < 82) {
      departmentRecommendations.push(
        `أولوية التطوير التدريبي للإدارة: محور "${sortedDims[0].label}" بمتوسط ${sortedDims[0].avg}/100 — يُوصى بتنظيم تمرين تطبيقي قصير لرفع الكفاءة الميدانية.`
      );
    }
    if (pendingReviewsCount > 0) {
      departmentRecommendations.push(
        `يوجد ${pendingReviewsCount} تحليل أداء بانتظار مراجعة واعتماد المدير المختص قبل الإتاحة النهائية ضمن ملفات الموظفين.`
      );
    }
    if (drillTrendSeries.length >= 2) {
      const first = drillTrendSeries[0].averageScore;
      const last = drillTrendSeries[drillTrendSeries.length - 1].averageScore;
      const diff = Number((last - first).toFixed(1));
      if (diff >= 2) {
        departmentRecommendations.push(
          `مسار إيجابي موثق: ارتفع متوسط جاهزية الإدارة بمقدار (+${diff}) درجة بين أول وآخر فرضية مسجلة.`
        );
      } else if (diff <= -2) {
        departmentRecommendations.push(
          `تنبيه تدريبي استباقي: لوحظ انخفاض قدره (${diff}) درجة بين أول وآخر فرضية، ويُوصى بفرضية إنعاشية خلال الأسبوع القادم.`
        );
      }
    }
    if (departmentRecommendations.length === 0) {
      departmentRecommendations.push(
        `مستوى الجاهزية الأمنية متميز (${overallReadinessScore}/100) — يُوصى بالحفاظ على دورية الفرضيات الشهرية وتنويع السيناريوهات.`
      );
    }
  }

  const executiveReportAr =
    totalEvaluationsCount === 0
      ? `لا توجد فرضيات محلّلة بعد لـ ${organizationName}. فور إتمام أول فرضية سيقوم محلل الأداء الأمني RASEEN AI باحتساب الجاهزية الأمنية الشاملة وتوليد ملفات الموظفين وتقارير التوصيات التدريبية تلقائياً.`
      : `يبلغ مستوى الجاهزية الأمنية الإجمالي لـ ${organizationName} (${overallReadinessScore}/100 — ${readiness.labelAr}) استناداً إلى ${totalEvaluationsCount} تقييم موثق عبر ${completedDrills.length} فرضية مكتملة بمتوسط استجابة ${averageResponseSeconds} ثانية. أعلى محور أداء هو "${sortedDims[sortedDims.length - 1]?.label}" (${sortedDims[sortedDims.length - 1]?.avg}/100)، بينما يمثل محور "${sortedDims[0]?.label}" (${sortedDims[0]?.avg}/100) أبرز فرصة للتطوير التدريبي. كافة التوصيات استشارية ومبنية على بيانات موثقة وخاضعة لمراجعة المدير دون أي قرارات إدارية تلقائية.`;

  return {
    organizationId,
    organizationName,
    overallReadinessScore,
    readinessTier: readiness.tier,
    readinessLabelAr: readiness.labelAr,
    totalDrillsCount: activeDrills.length,
    completedDrillsCount: completedDrills.length,
    activeDrillsCount: activeDrills.filter((d) => d.status === "active").length,
    totalEvaluationsCount,
    pendingReviewsCount,
    approvedReviewsCount,
    averageResponseSeconds,
    dimensionAverages,
    scenarioBreakdown,
    drillTrendSeries,
    topEmployees,
    employeesNeedingTraining,
    departmentRecommendations,
    executiveReportAr,
    governanceAudit: {
      noAutomatedPenaltiesEnforced: true,
      evidenceGroundedOnly: true,
      managerReviewRequired: config.requireManagerApprovalBeforeEmployeeView,
      engineVersion: RASEEN_DRILLS_AI_ENGINE_VERSION,
      generatedAt: new Date().toISOString(),
    },
  };
}
