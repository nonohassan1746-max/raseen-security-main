import { useState, useEffect, useCallback } from "react";
import { useAuth } from "../context/AuthContext";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function useWebPush() {
  const { user } = useAuth();
  const [isSupported, setIsSupported] = useState<boolean>(false);
  const [isSubscribed, setIsSubscribed] = useState<boolean>(false);
  const [isIOS, setIsIOS] = useState<boolean>(false);
  const [isStandalonePWA, setIsStandalonePWA] = useState<boolean>(false);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [loading, setLoading] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const checkExistingSubscription = useCallback(async () => {
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
      let reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
      }
      if (!reg) return;

      let sub = await reg.pushManager.getSubscription();
      if (
        !sub &&
        "Notification" in window &&
        Notification.permission === "granted" &&
        user &&
        user.status === "active" &&
        !user.isArchived &&
        user.role !== "owner"
      ) {
        try {
          const vapidRes = await fetch("/api/notifications/vapid-public-key");
          const { publicKey } = await vapidRes.json();
          if (publicKey) {
            const applicationServerKey = urlBase64ToUint8Array(publicKey);
            sub = await reg.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: applicationServerKey as unknown as BufferSource,
            });
          }
        } catch (autoSubErr) {
          console.warn("Silent push auto-subscribe skipped:", autoSubErr);
        }
      }

      setIsSubscribed(Boolean(sub));

      if (sub && user && user.status === "active" && !user.isArchived && user.role !== "owner") {
        const subJson = sub.toJSON();
        fetch("/api/notifications/subscribe", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-user-id": user.id,
            "x-user-role": user.role,
          },
          body: JSON.stringify({
            userId: user.id,
            userName: user.name,
            role: user.role,
            subscription: {
              endpoint: sub.endpoint,
              keys: {
                p256dh: subJson.keys?.p256dh || "",
                auth: subJson.keys?.auth || "",
              },
            },
            deviceInfo: navigator.userAgent.slice(0, 100),
          }),
        }).catch((err) => console.warn("Auto-sync push subscription warning:", err));
      }
    } catch (err) {
      console.warn("Could not check push subscription:", err);
    }
  }, [user]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const ua = navigator.userAgent.toLowerCase();
    const iosDetected = /iphone|ipad|ipod/.test(ua);
    const standalone =
      window.matchMedia?.("(display-mode: standalone)")?.matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);

    setIsIOS(iosDetected);
    setIsStandalonePWA(standalone);

    if ("serviceWorker" in navigator && "PushManager" in window) {
      setIsSupported(true);
      if ("Notification" in window) {
        setPermission(Notification.permission);
      }
      checkExistingSubscription();
    } else {
      setIsSupported(false);
    }
  }, [checkExistingSubscription]);

  const subscribeToPush = useCallback(async (): Promise<boolean> => {
    if (!user?.id || user.status !== "active" || user.isArchived) {
      setStatusMessage("يرجى تسجيل الدخول بحساب مفعّل أولاً لتفعيل إشعارات الجوال.");
      return false;
    }
    if (!isSupported) {
      if (isIOS && !isStandalonePWA) {
        setStatusMessage(
          "على أجهزة iPhone: لإتاحة الإشعارات الخارجية على شاشة القفل، افتح الموقع في Safari ثم اضغط مشاركة ⬆ واختر «إضافة إلى الشاشة الرئيسية» ثم افتح التطبيق من الأيقونة الجديدة."
        );
      } else {
        setStatusMessage(
          "متصفحك الحالي لا يدعم إشعارات الويب المباشرة (Web Push). يرجى استخدام Chrome على أندرويد أو تثبيت تطبيق رَصِين الأمنية على الشاشة الرئيسية في الآيفون."
        );
      }
      return false;
    }

    try {
      setLoading(true);
      setStatusMessage(null);

      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== "granted") {
        setStatusMessage("يرجى السماح بالإشعارات من إعدادات المتصفح أو الجوال لتصلك التنبيهات حتى عند إغلاق التطبيق.");
        setLoading(false);
        return false;
      }

      let reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        await navigator.serviceWorker.ready;
      }

      const vapidRes = await fetch("/api/notifications/vapid-public-key");
      const { publicKey } = await vapidRes.json();
      if (!publicKey) {
        throw new Error("مفتاح VAPID العام غير متوفر.");
      }

      const applicationServerKey = urlBase64ToUint8Array(publicKey);
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey as unknown as BufferSource,
        });
      }

      const subJson = sub.toJSON();
      const res = await fetch("/api/notifications/subscribe", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({
          userId: user.id,
          userName: user.name,
          role: user.role,
          subscription: {
            endpoint: sub.endpoint,
            keys: {
              p256dh: subJson.keys?.p256dh || "",
              auth: subJson.keys?.auth || "",
            },
          },
          deviceInfo: navigator.userAgent.slice(0, 100),
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "فشل تسجيل الإشعارات في السيرفر.");
      }

      setIsSubscribed(true);
      setStatusMessage("تم تفعيل إشعارات الجوال الخارجية بنجاح! ستصلك التنبيهات الفورية على شاشة القفل حتى عند إغلاق التطبيق.");
      setLoading(false);
      return true;
    } catch (err: any) {
      console.error("Push subscribe error:", err);
      setStatusMessage(err?.message || "حدث خطأ أثناء تفعيل الإشعارات.");
      setLoading(false);
      return false;
    }
  }, [isSupported, isIOS, isStandalonePWA, user]);

  const sendTestPush = useCallback(async (): Promise<boolean> => {
    if (!user?.id || user.status !== "active" || user.isArchived) {
      setStatusMessage("يرجى تسجيل الدخول بحساب مفعّل أولاً لإرسال إشعار تجريبي.");
      return false;
    }
    try {
      setLoading(true);
      const res = await fetch("/api/notifications/test-push", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(user ? { "x-user-id": user.id, "x-user-role": user.role } : {}),
        },
        body: JSON.stringify({
          userId: user?.id,
          role: user?.role,
          title: "رَصِين الأمنية • تجربة الإشعار الفوري",
          message: "تم استقبال إشعار رَصِين الأمنية بنجاح! التطبيق متصل بإشعارات شاشة القفل لنظام Android وiPhone.",
        }),
      });
      const data = await res.json();
      setLoading(false);
      if (res.ok) {
        setStatusMessage(data.message || "تم إرسال الإشعار التجريبي لجهازك!");
        return true;
      } else {
        setStatusMessage(data.error || "تعذر إرسال الإشعار التجريبي.");
        return false;
      }
    } catch (err: any) {
      setLoading(false);
      setStatusMessage(err?.message || "فشل إرسال الإشعار التجريبي.");
      return false;
    }
  }, [user]);

  return {
    isSupported,
    isSubscribed,
    isIOS,
    isStandalonePWA,
    permission,
    loading,
    statusMessage,
    subscribeToPush,
    sendTestPush,
    refreshSubscription: checkExistingSubscription,
    clearStatusMessage: () => setStatusMessage(null),
  };
}
