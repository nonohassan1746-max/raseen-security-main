import { AiCenterServiceId, AiTrainerScenario } from "../types";
import svcHazardImg from "../assets/images/ai_svc_hazard.jpg";
import svcReportImg from "../assets/images/ai_svc_report.jpg";
import svcExpertImg from "../assets/images/ai_svc_expert.jpg";
import svcAdvisorImg from "../assets/images/ai_svc_advisor.jpg";
import svcPredictImg from "../assets/images/ai_svc_predict.jpg";
import svcEquipmentImg from "../assets/images/ai_svc_equipment.jpg";
import svcShiftsImg from "../assets/images/ai_svc_shifts.jpg";
import svcTrainerImg from "../assets/images/ai_svc_trainer.jpg";
import svcDashboardImg from "../assets/images/ai_svc_dashboard.jpg";

export interface AiCenterServiceMeta {
  id: AiCenterServiceId;
  title: string;
  englishTitle: string;
  shortTag: string;
  description: string;
  managerOnly: boolean;
  image: string;
}

export const AI_CENTER_SERVICES: AiCenterServiceMeta[] = [
  {
    id: "intelligence_dashboard",
    title: "لوحة القيادة الذكية",
    englishTitle: "Smart Command Intelligence",
    shortTag: "للمشرف",
    description:
      "مؤشرات الأداء الأمني والسلامة، البلاغات المفتوحة والمغلقة، نسب التدريب، تغطية الورديات، وتنبيهات المخاطر العالية.",
    managerOnly: true,
    image: svcDashboardImg,
  },
  {
    id: "hazard_detector",
    title: "كاشف المخاطر بالذكاء الاصطناعي",
    englishTitle: "AI Hazard Vision Detector",
    shortTag: "تحليل الصور",
    description:
      "تصوير الموقع أو رفع صورة لتحليل المخاطر المحتملة، تقدير درجة الخطورة، واقتراح الإجراءات الوقائية قبل رفع البلاغ للمشرف.",
    managerOnly: false,
    image: svcHazardImg,
  },
  {
    id: "report_writer",
    title: "كاتب التقارير الذكي",
    englishTitle: "Smart Official Report Writer",
    shortTag: "صياغة رسمية",
    description:
      "تحويل الملاحظات الميدانية المختصرة إلى تقارير رسمية مصححة إملائياً ومتكاملة مع التوصيات والإجراءات، جاهزة للنسخ والطباعة.",
    managerOnly: false,
    image: svcReportImg,
  },
  {
    id: "safety_expert",
    title: "خبير الأمن والسلامة الذكي",
    englishTitle: "Accredited Safety Expert",
    shortTag: "استشارات فورية",
    description:
      "الإجابة الفورية عن استفسارات الموظفين حول الطفايات، الإخلاء، الحرائق الكهربائية، وإجراءات الطوارئ وفق الأدلة المعتمدة.",
    managerOnly: false,
    image: svcExpertImg,
  },
  {
    id: "supervisor_advisor",
    title: "المستشار الذكي للمشرف",
    englishTitle: "Supervisor Live Advisor",
    shortTag: "بيانات حية",
    description:
      "مساعد خاص بالمشرف مربوط ببيانات المنظومة للإجابة عن البلاغات، المهام، الورديات، وإعداد ملخصات يومية وأسبوعية وشهرية.",
    managerOnly: true,
    image: svcAdvisorImg,
  },
  {
    id: "risk_prediction",
    title: "نظام التنبؤ بالمخاطر",
    englishTitle: "Predictive Risk Engine",
    shortTag: "تحليل استباقي",
    description:
      "قراءة سجلات البلاغات والمخاطر والتفتيش لتحديد المواقع عالية الخطورة، الأنماط المتكررة، وإصدار تنبيهات وقائية للمشرف.",
    managerOnly: true,
    image: svcPredictImg,
  },
  {
    id: "equipment_monitor",
    title: "المراقب الذكي للمعدات",
    englishTitle: "Smart Equipment Inspector",
    shortTag: "فحص وتنبيه",
    description:
      "قراءة بطاقات ومؤشرات طفايات الحريق بالصورة، تتبع تواريخ الانتهاء والصيانة، ورفع تنبيهات المعدات المتأخرة للمشرف.",
    managerOnly: false,
    image: svcEquipmentImg,
  },
  {
    id: "shift_assistant",
    title: "مساعد توزيع الورديات",
    englishTitle: "Read-Only Shift Advisor",
    shortTag: "اقتراحات فقط",
    description:
      "مراجعة جداول الورديات واكتشاف النقص أو التعارض واقتراح توزيع متوازن للمشرف — دون أي تعديل تلقائي على الجداول.",
    managerOnly: true,
    image: svcShiftsImg,
  },
  {
    id: "smart_trainer",
    title: "المدرب الذكي التفاعلي",
    englishTitle: "AI Safety Scenario Trainer",
    shortTag: "سيناريوهات واختبار",
    description:
      "توليد أسئلة توعوية وسيناريوهات أمنية تفاعلية، تقييم إجابات الموظفين مع التفسير الفوري، وحفظ درجات التدريب.",
    managerOnly: false,
    image: svcTrainerImg,
  },
];

export const SAFETY_EXPERT_QUICK_PROMPTS = [
  "ما نوع الطفاية المناسبة لحريق لوحة كهربائية؟",
  "ما خطوات إخلاء المراجعين عند انطلاق جرس إنذار الحريق؟",
  "كيف أتصرف عند ملاحظة اشتعال زيت في المطبخ؟",
  "ما مسافة الأمان والإجراءات عند الاشتباه بتسرب غاز؟",
  "كيف أفحص صلاحية طفاية البودرة الكيميائية خلال الجولة اليومية؟",
];

export const SUPERVISOR_QUICK_QUESTIONS = [
  "كم عدد البلاغات المفتوحة حالياً وما أولوياتها؟",
  "ما أكثر المخاطر أو المواقع تكراراً في السجلات؟",
  "كم نسبة تغطية الورديات وهل يوجد أفراد غير مجدولين؟",
  "ما حالة إكمال الموظفين لبرامج الطفايات والإسعافات الأولية؟",
  "هل توجد طلبات استئذان أو تعديل بصمة أو معدات بانتظار المراجعة؟",
];

export const AI_TRAINER_TOPICS = [
  { id: "طفايات الحريق وخطة الإطفاء", label: "طفايات الحريق وخطة الإطفاء (PASS)" },
  { id: "الإخلاء وإدارة الحشود في الطوارئ", label: "الإخلاء وإدارة الحشود في الطوارئ" },
  { id: "الحرائق الكهربائية والمحولات", label: "الحرائق الكهربائية وغرف الخوادم" },
  { id: "رصد المخاطر الميدانية والتبليغ الأمني", label: "رصد المخاطر الميدانية والتبليغ الأمني" },
  { id: "الإسعافات الأولية والتنسيق مع الهلال الأحمر", label: "الإسعافات الأولية والهلال الأحمر (997)" },
];

export const CURATED_AI_TRAINER_SCENARIOS: Record<string, AiTrainerScenario> = {
  "طفايات الحريق وخطة الإطفاء": {
    scenarioId: "curated-fire-pass",
    topic: "طفايات الحريق وخطة الإطفاء",
    difficulty: "متوسط",
    title: "سيناريو ميداني: تصاعد شرارة من جهاز مكتبي قرب ممر الطوارئ",
    situationDescription:
      "أثناء جولتك التفقدية الصباحية في الممر الإداري بالدور الأول، لاحظت تصاعد دخان خفيف وشرارة محدودة من مقبس كهربائي متصل بطابعة، والنار لم تنتشر بعد إلى السقف أو الممرات.",
    keyRules: [
      "فصل المصدر الكهربائي من القاطع القريب إن أمكن بأمان.",
      "اختيار طفاية ثاني أكسيد الكربون CO2 أو البودرة الجافة وعدم استخدام الماء مطلقاً.",
      "تطبيق خطوات PASS مع ضمان وجود مخرج طوارئ مفتوح خلفك طوال الوقت.",
    ],
    source: "curated",
    questions: [
      {
        id: "cq1",
        question: "ما أنسب طفاية حريق يجب حملها للتعامل مع الحريق الكهربائي المحدود دون إتلاف الأجهزة؟",
        options: [
          "طفاية الماء المضغوط",
          "طفاية ثاني أكسيد الكربون CO2",
          "طفاية الرغوة المائية",
          "طفاية المواد الكيميائية الرطبة (Class K)",
        ],
        correctIndex: 1,
        explanation:
          "طفاية CO2 لا توصل الكهرباء ولا تترك بقايا تتلف المعدات الإلكترونية، بينما الماء والرغوة موصلان خطيران للكهرباء.",
      },
      {
        id: "cq2",
        question: "ما الخطوة الثانية في قاعدة PASS عند تشغيل طفاية الحريق؟",
        options: [
          "سحب مسمار الأمان",
          "توجيه الخرطوم نحو قاعدة اللهب وليس أعلاه",
          "تحريك الفوهة يميناً ويساراً مباشرة نحو الدخان",
          "الضغط السريع على الأسطوانة من مسافة 8 أمتار",
        ],
        correctIndex: 1,
        explanation:
          "الترتيب الصحيح لـ PASS هو: سحب المسمار، توجيه الفوهة لقاعدة النار، الضغط على المقبض، ثم التحريك يميناً ويساراً.",
      },
      {
        id: "cq3",
        question: "متى يجب التوقف فوراً عن محاولة الإطفاء وتنفيذ الإخلاء والاتصال بـ 998؟",
        options: [
          "إذا امتد الدخان بسرعة أو تجاوز الحريق مرحلة البداية أو اقترب من قطع مسار الهروب",
          "فقط بعد تفريغ 3 طفايات كاملة في الغرفة المغلقة",
          "بعد جمع كافة الأوراق والملفات من المكاتب",
          "لا يُخلى المبنى إلا بعد وصول فريق الصيانة",
        ],
        correctIndex: 0,
        explanation:
          "سلامة الأرواح مقدمة دائماً: إذا تصاعد الدخان أو اتسع الحريق أو تهدد مخرج الهروب يجب الإخلاء الفوري وطلب الدفاع المدني (998).",
      },
    ],
  },
  default: {
    scenarioId: "curated-general-sec",
    topic: "رصد المخاطر الميدانية والتبليغ الأمني",
    difficulty: "متوسط",
    title: "سيناريو ميداني: إغلاق جزئي لمخرج الطوارئ وتجمع مواد تغليف",
    situationDescription:
      "خلال استلام الوردية المسائية، رصد رجل الأمن قيام شركة صيانة بوضع صناديق كرتونية وأدوات صيانة أمام باب الخروج الاحتياطي الشرقي مع وجود سلك تمديد كهربائي ممتد في ممر المشاة.",
    keyRules: [
      "منع إغلاق مخارج الطوارئ أو مسارات الإخلاء تحت أي ظرف تشغيلي.",
      "إزالة العوائق وتأمين الأسلاك المكشوفة لمنع التعثر أو التماس الكهربائي.",
      "توثيق المخالفة بالصور والملاحظات ورفعها لمشرف الأمن والسلامة للمراجعة.",
    ],
    source: "curated",
    questions: [
      {
        id: "gq1",
        question: "ما الإجراء الفوري الصحيح تجاه وجود كراتين تسد مخرج الطوارئ أثناء الوردية؟",
        options: [
          "تأجيل الموضوع لنهاية الأسبوع حتى ينتهي عمل الشركة",
          "توجيه المسؤولين لإزالة العوائق فوراً وإعادة فتح مسار الإخلاء وتوثيق البلاغ للمشرف",
          "الاكتفاء بإغلاق الباب بالمفتاح حتى لا يدخل أحد",
          "وضع شريط لاصق فوق الكراتين دون إبلاغ المشرف",
        ],
        correctIndex: 1,
        explanation:
          "مسارات ومخارج الطوارئ يجب أن تبقى سالكة 100% على مدار الساعة، مع رفع بلاغ موثق للمشرف لمتابعة منع التكرار.",
      },
      {
        id: "gq2",
        question: "ما الخطر المزدوج لمد سلك كهربائي مكشوف وسط ممر حركة الموظفين؟",
        options: [
          "ضعف إشارة الجوال فقط",
          "خطر التعثر والسقوط بالإضافة إلى احتمالية تلف العازل وحدوث صعق أو تماس كهربائي",
          "زيادة استهلاك المياه في المبنى",
          "لا يوجد خطر ما دام السلك لونه أسود",
        ],
        correctIndex: 1,
        explanation:
          "الأسلاك المكشوفة في الممرات تسبب إصابات تعثر وسقوط وقد يتلف غلافها مع الحركة مما يؤدي لتماس كهربائي.",
      },
      {
        id: "gq3",
        question: "ما الرقم الموحد للطوارئ في المملكة عند الحاجة العاجلة للدفاع المدني؟",
        options: ["998", "990", "940", "933"],
        correctIndex: 0,
        explanation:
          "رقم الدفاع المدني السعودي هو 998، ويجب إبلاغ مشرف الأمن بالتوازي وتسهيل وصول الفرق للموقع.",
      },
    ],
  },
};
