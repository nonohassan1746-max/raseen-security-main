export type GeofenceDevicePlatform = "ios" | "android" | "desktop";

export interface PlatformGeofenceAuditResult {
  platform: GeofenceDevicePlatform;
  platformLabelAr: string;
  isStandalonePWA: boolean;
  hasGeolocationApi: boolean;
  isSecureContext: boolean;
  geolocationPermission: "granted" | "prompt" | "denied" | "unknown";
  notificationPermission: NotificationPermission | "unsupported";
  foregroundTrackingSupported: boolean;
  trueClosedBackgroundTrackingSupported: boolean;
  backgroundCapabilityLabelAr: string;
  technicalSummaryAr: string;
  iosNoteAr: string;
  androidNoteAr: string;
}

export interface GeoFixResult {
  ok: boolean;
  coords: { lat: number; lng: number } | null;
  accuracyMeters: number | null;
  unavailableReason: string | null;
  permissionDenied: boolean;
}

export function detectDevicePlatform(): GeofenceDevicePlatform {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent.toLowerCase();
  const isIpadDesktopUa =
    navigator.platform === "MacIntel" &&
    typeof navigator.maxTouchPoints === "number" &&
    navigator.maxTouchPoints > 1;
  if (/iphone|ipad|ipod/.test(ua) || isIpadDesktopUa) return "ios";
  if (/android/.test(ua)) return "android";
  return "desktop";
}

export function isRunningStandalonePWA(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    Boolean((window.navigator as unknown as { standalone?: boolean }).standalone)
  );
}

export function haversineDistanceMeters(
  p1: { lat: number; lng: number },
  p2: { lat: number; lng: number }
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(p2.lat - p1.lat);
  const dLng = toRad(p2.lng - p1.lng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(p1.lat)) *
      Math.cos(toRad(p2.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export async function queryGeolocationPermissionState(): Promise<
  "granted" | "prompt" | "denied" | "unknown"
> {
  if (typeof navigator === "undefined") return "unknown";
  try {
    if ("permissions" in navigator && typeof navigator.permissions.query === "function") {
      const status = await navigator.permissions.query({ name: "geolocation" });
      if (status.state === "granted" || status.state === "prompt" || status.state === "denied") {
        return status.state;
      }
    }
  } catch {
    // Safari / older WebViews may not support Permissions API for geolocation
  }
  return "unknown";
}

export async function inspectBackgroundLocationCapabilities(): Promise<PlatformGeofenceAuditResult> {
  const platform = detectDevicePlatform();
  const isStandalonePWA = isRunningStandalonePWA();
  const hasGeolocationApi =
    typeof navigator !== "undefined" && "geolocation" in navigator;
  const isSecureContext =
    typeof window !== "undefined" ? Boolean(window.isSecureContext) : true;
  const geolocationPermission = await queryGeolocationPermissionState();
  const notificationPermission: NotificationPermission | "unsupported" =
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "unsupported";

  const platformLabelAr =
    platform === "ios"
      ? "iPhone / iPad (iOS)"
      : platform === "android"
      ? "جهاز Android"
      : "جهاز كمبيوتر / متصفح سطح مكتب";

  const iosNoteAr =
    "على iPhone (Safari وPWA): يعمل التحقق بدقة GPS عالية فور تسجيل الحضور وأثناء فتح التطبيق. عند قفل الشاشة أو تصغير التطبيق يجمّد نظام iOS التتبع البرمجي مؤقتاً (وللتتبع المستمر والشاشة مقفلة يلزم تغليف أصلي Native iOS عبر Capacitor)، لذلك يعرض النظام تلقائياً حالة «الموقع غير متاح ⚪» ولا يُحسب الموظف خارج المنشأة أبداً.";

  const androidNoteAr =
    "على Android (Chrome وPWA): يعمل التحقق بدقة عالية أثناء النشاط ويستمر لفترة محدودة في الخلفية عند استمرار التبويب، لكنه يتأثر بموفّر البطارية عند إغلاق التطبيق كلياً (لضمان استمرار دائم يتطلب تغليف Android APK بخدمة Foreground Location). عند انقطاع الإشارة تُعرض الحالة «الموقع غير متاح ⚪» فوراً.";

  const backgroundCapabilityLabelAr =
    platform === "ios"
      ? "متاح أثناء فتح التطبيق والرجوع من الخلفية (iOS يجمّد الويب عند قفل الشاشة)"
      : platform === "android"
      ? "متاح أثناء فتح التطبيق وبصلاحية محدودة في الخلفية (تتحول الحالة لغير متاح عند التوقف)"
      : "متاح أثناء فتح المتصفح على الجوال أو الحاسب";

  const technicalSummaryAr =
    "تطبيق رَصِين يعمل كتطبيق ويب تقدمي (PWA): يدعم التحقق الحي من النطاق على iPhone وAndroid خلال ساعات الوردية، ويعاود الفحص فوراً عند فتح الشاشة. في حال توقف GPS أو تجميد الخلفية أو رفض الإذن، لا يُسجل خروج من المنشأة بل تظهر حالة «الموقع غير متاح ⚪» لحماية الموظف من الإنذارات الخاطئة.";

  return {
    platform,
    platformLabelAr,
    isStandalonePWA,
    hasGeolocationApi,
    isSecureContext,
    geolocationPermission,
    notificationPermission,
    foregroundTrackingSupported: hasGeolocationApi && isSecureContext,
    trueClosedBackgroundTrackingSupported: false,
    backgroundCapabilityLabelAr,
    technicalSummaryAr,
    iosNoteAr,
    androidNoteAr,
  };
}

export function mapGeolocationErrorToArabic(err: GeolocationPositionError | Error | unknown): {
  reason: string;
  permissionDenied: boolean;
} {
  if (err && typeof err === "object" && "code" in err) {
    const code = Number((err as GeolocationPositionError).code);
    if (code === 1) {
      return {
        reason: "صلاحية الموقع غير مفعلة أو تم رفض الإذن على الجهاز",
        permissionDenied: true,
      };
    }
    if (code === 2) {
      return {
        reason: "إشارة الموقع (GPS / الشبكة) غير متوفرة حالياً",
        permissionDenied: false,
      };
    }
    if (code === 3) {
      return {
        reason: "انتهت مهلة قراءة الموقع — تعذر التقاط الإحداثيات",
        permissionDenied: false,
      };
    }
  }
  return {
    reason: "تعذر الوصول إلى خدمة تحديد الموقع على هذا الجهاز",
    permissionDenied: false,
  };
}

export function acquireSingleGeofenceFix(timeoutMs = 12000): Promise<GeoFixResult> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      resolve({
        ok: false,
        coords: null,
        accuracyMeters: null,
        unavailableReason: "المتصفح أو الجهاز الحالي لا يدعم خدمة تحديد الموقع",
        permissionDenied: false,
      });
      return;
    }
    if (typeof window !== "undefined" && !window.isSecureContext) {
      resolve({
        ok: false,
        coords: null,
        accuracyMeters: null,
        unavailableReason: "يتطلب تحديد الموقع اتصالاً آمناً (HTTPS)",
        permissionDenied: false,
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          ok: true,
          coords: {
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
          },
          accuracyMeters: Number.isFinite(pos.coords.accuracy)
            ? Math.round(pos.coords.accuracy)
            : null,
          unavailableReason: null,
          permissionDenied: false,
        });
      },
      (err) => {
        const mapped = mapGeolocationErrorToArabic(err);
        resolve({
          ok: false,
          coords: null,
          accuracyMeters: null,
          unavailableReason: mapped.reason,
          permissionDenied: mapped.permissionDenied,
        });
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 0,
      }
    );
  });
}
