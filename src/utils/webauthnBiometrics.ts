import { AuthUser, BiometricModality } from "../types";

export interface BiometricDeviceCapabilities {
  platform: "ios" | "android" | "desktop";
  platformLabelAr: string;
  hasWebAuthn: boolean;
  isSecureContext: boolean;
  isCrossOriginIframe: boolean;
  platformAuthenticatorAvailable: boolean;
  supportsFaceIdOption: boolean;
  supportsFingerprintOption: boolean;
  defaultDeviceLabel: string;
  capabilitySummaryAr: string;
}

export interface LocalBiometricBinding {
  userId: string;
  identity: string;
  userName: string;
  modalities: BiometricModality[];
  credentialIds: string[];
  updatedAt: string;
}

const LOCAL_BINDING_KEY = "raseen_biometric_binding_v1";

export function uint8ArrayToBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (let i = 0; i < arr.length; i++) {
    binary += String.fromCharCode(arr[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function base64UrlToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padded = base64Url.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((base64Url.length + 3) % 4);
  const binary = atob(padded);
  const buf = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function detectClientPlatform(): "ios" | "android" | "desktop" {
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

export function getLocalBiometricBinding(): LocalBiometricBinding | null {
  try {
    const raw = localStorage.getItem(LOCAL_BINDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalBiometricBinding;
    if (!parsed?.userId || !Array.isArray(parsed.credentialIds)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveLocalBiometricBinding(binding: LocalBiometricBinding | null): void {
  try {
    if (!binding || binding.credentialIds.length === 0) {
      localStorage.removeItem(LOCAL_BINDING_KEY);
    } else {
      localStorage.setItem(LOCAL_BINDING_KEY, JSON.stringify(binding));
    }
  } catch {
    // ignore storage quota errors
  }
}

export async function inspectBiometricDeviceSupport(): Promise<BiometricDeviceCapabilities> {
  const platform = detectClientPlatform();
  const isSecureContext =
    typeof window !== "undefined" ? Boolean(window.isSecureContext) : true;
  const hasWebAuthn =
    typeof window !== "undefined" &&
    typeof window.PublicKeyCredential !== "undefined" &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.credentials?.create) &&
    Boolean(navigator.credentials?.get);

  let isCrossOriginIframe = false;
  try {
    if (typeof window !== "undefined" && window.self !== window.top) {
      // Accessing parent origin throws SecurityError if cross-origin iframe
      void window.top?.location?.href;
    }
  } catch {
    isCrossOriginIframe = true;
  }

  let platformAuthenticatorAvailable = false;
  if (hasWebAuthn && isSecureContext) {
    try {
      platformAuthenticatorAvailable =
        await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch {
      platformAuthenticatorAvailable = false;
    }
  }

  const ua = typeof navigator !== "undefined" ? navigator.userAgent.toLowerCase() : "";
  const isIphone = /iphone/.test(ua);
  const platformLabelAr =
    platform === "ios"
      ? isIphone
        ? "iPhone (iOS Face ID / Touch ID)"
        : "iPad (iOS Touch ID / Face ID)"
      : platform === "android"
      ? "Android (بصمة الإصبع / التعرف على الوجه)"
      : "جهاز حاسب / متصفح متوافق";

  const defaultDeviceLabel =
    platform === "ios"
      ? isIphone
        ? "iPhone — مصادقة الجهاز الآمنة"
        : "iPad — مصادقة الجهاز الآمنة"
      : platform === "android"
      ? "Android — مصادقة الجهاز الآمنة"
      : "متصفح الجهاز — مفتاح أمان المنصة";

  let capabilitySummaryAr = "";
  if (!isSecureContext) {
    capabilitySummaryAr =
      "تتطلب المصادقة البيومترية اتصالاً مشفراً آمناً (HTTPS).";
  } else if (!hasWebAuthn) {
    capabilitySummaryAr =
      "المتصفح الحالي لا يدعم واجهة المصادقة الحيوية WebAuthn. يُرجى استخدام Safari على iPhone أو Chrome على Android.";
  } else if (platformAuthenticatorAvailable) {
    capabilitySummaryAr =
      platform === "ios"
        ? "الجهاز جاهز ويدعم بصمة الوجه (Face ID) وبصمة الإصبع (Touch ID) عبر Secure Enclave دون مغادرة بياناتك الجهاز."
        : platform === "android"
        ? "الجهاز جاهز ويدعم بصمة الإصبع والتعرف على الوجه عبر نظام أمان Android دون حفظ أي بيانات حيوية في السيرفر."
        : "مصادقة الجهاز المدمجة (Windows Hello / Touch ID) متاحة وجاهزة للربط.";
  } else if (isCrossOriginIframe) {
    capabilitySummaryAr =
      "المتصفح داخل إطار معاينة مقيد بسياسة الإطارات. لفتح بصمة الوجه أو الإصبع الحقيقية على iPhone وAndroid، افتح التطبيق مباشرة في نافذة مستقلة.";
  } else {
    capabilitySummaryAr =
      "لم يتم تفعيل قفل بيومتري (Face ID أو بصمة إصبع أو رمز PIN) في إعدادات هذا الجهاز بعد.";
  }

  return {
    platform,
    platformLabelAr,
    hasWebAuthn,
    isSecureContext,
    isCrossOriginIframe,
    platformAuthenticatorAvailable,
    supportsFaceIdOption: platformAuthenticatorAvailable || platform === "ios" || platform === "android",
    supportsFingerprintOption: platformAuthenticatorAvailable || platform === "android" || platform === "ios" || platform === "desktop",
    defaultDeviceLabel,
    capabilitySummaryAr,
  };
}

export function mapWebAuthnErrorToArabic(err: unknown): string {
  const name = err instanceof Error ? err.name : "";
  const msg = err instanceof Error ? err.message : String(err || "");

  if (
    /permissions policy|publickey-credentials|not enabled in this document/i.test(msg)
  ) {
    return "متصفح المعاينة المدمج يقيّد استدعاء مستشعر البصمة داخل الإطار. افتح رابط التطبيق في نافذة متصفح مستقلة على جوالك iPhone أو Android لتشغيل Face ID وبصمة الإصبع مباشرة.";
  }
  if (name === "NotAllowedError") {
    return "تم إلغاء التحقق ببصمة الوجه/الإصبع أو انتهت مهلة القراءة. يرجى المحاولة مرة أخرى.";
  }
  if (name === "SecurityError") {
    return "يتطلب نظام البصمة اتصال HTTPS ونطاقاً موثقاً مطابقاً.";
  }
  if (name === "InvalidStateError") {
    return "هذا الجهاز مسجّل مسبقاً لهذه المصادقة.";
  }
  if (name === "NotSupportedError") {
    return "هذا الجهاز أو المتصفح لا يدعم خوارزمية المصادقة البيومترية المطلوبة.";
  }
  return msg || "تعذر إتمام المصادقة البيومترية على هذا الجهاز.";
}

export async function enrollDeviceBiometric(
  user: AuthUser,
  modality: BiometricModality,
  deviceLabel?: string
): Promise<{ ok: boolean; user?: AuthUser; message?: string; error?: string }> {
  if (typeof window === "undefined" || !window.PublicKeyCredential) {
    return {
      ok: false,
      error: "المتصفح الحالي لا يدعم مصادقة الجهاز (WebAuthn).",
    };
  }

  try {
    const optRes = await fetch("/api/auth/biometric/register/options", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-user-id": user.id,
        "x-user-role": user.role,
      },
      body: JSON.stringify({
        userId: user.id,
        modality,
        rpId: window.location.hostname,
      }),
    });
    const optData = await optRes.json().catch(() => ({}));
    if (!optRes.ok) {
      return {
        ok: false,
        error: optData.error || "غير مسموح بتفعيل البصمة لهذا الحساب حالياً.",
      };
    }

    const publicKey: PublicKeyCredentialCreationOptions = {
      challenge: base64UrlToUint8Array(optData.challenge),
      rp: {
        name: optData.rp?.name || "منظومة رَصِين للأمن والسلامة",
        id: optData.rp?.id || window.location.hostname,
      },
      user: {
        id: base64UrlToUint8Array(optData.user.id),
        name: optData.user.name,
        displayName: optData.user.displayName,
      },
      pubKeyCredParams: optData.pubKeyCredParams || [
        { type: "public-key", alg: -7 },
        { type: "public-key", alg: -257 },
      ],
      timeout: optData.timeout || 60000,
      attestation: "none",
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        userVerification: "required",
        residentKey: "preferred",
        requireResidentKey: false,
      },
      excludeCredentials: Array.isArray(optData.excludeCredentials)
        ? optData.excludeCredentials.map((c: { id: string }) => ({
            type: "public-key" as const,
            id: base64UrlToUint8Array(c.id),
            transports: ["internal"] as AuthenticatorTransport[],
          }))
        : [],
    };

    const credential = (await navigator.credentials.create({
      publicKey,
    })) as PublicKeyCredential | null;

    if (!credential) {
      return { ok: false, error: "لم يُعد الجهاز بيانات اعتماد صالحة." };
    }

    const response = credential.response as AuthenticatorAttestationResponse & {
      getPublicKey?: () => ArrayBuffer | null;
      getPublicKeyAlgorithm?: () => number;
    };

    const spkiBuffer =
      typeof response.getPublicKey === "function" ? response.getPublicKey() : null;
    const algorithm =
      typeof response.getPublicKeyAlgorithm === "function"
        ? response.getPublicKeyAlgorithm()
        : -7;

    const platform = detectClientPlatform();
    const modalityLabel =
      modality === "face_id"
        ? "بصمة الوجه (Face ID)"
        : modality === "fingerprint"
        ? "بصمة الإصبع"
        : "مصادقة الجهاز";
    const resolvedLabel =
      deviceLabel?.trim() ||
      `${platform === "ios" ? "iPhone / iPad" : platform === "android" ? "Android" : "جهاز"} • ${modalityLabel}`;

    const verifyRes = await fetch("/api/auth/biometric/register/verify", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-user-id": user.id,
        "x-user-role": user.role,
      },
      body: JSON.stringify({
        userId: user.id,
        challengeId: optData.challengeId,
        credentialId: credential.id,
        rawId: uint8ArrayToBase64Url(credential.rawId),
        clientDataJSON: uint8ArrayToBase64Url(response.clientDataJSON),
        attestationObject: uint8ArrayToBase64Url(response.attestationObject),
        publicKeySpkiBase64: spkiBuffer ? uint8ArrayToBase64Url(spkiBuffer) : null,
        algorithm,
        modality,
        deviceLabel: resolvedLabel,
        platform,
      }),
    });

    const verifyData = await verifyRes.json().catch(() => ({}));
    if (!verifyRes.ok) {
      return {
        ok: false,
        error: verifyData.error || "تعذر توثيق بصمة الجهاز على الخادم.",
      };
    }

    const updatedUser: AuthUser = verifyData.user;
    const existingBinding = getLocalBiometricBinding();
    const prevIds =
      existingBinding && existingBinding.userId === updatedUser.id
        ? existingBinding.credentialIds
        : [];
    const nextIds = Array.from(new Set([...prevIds, credential.id]));
    const nextModalities = Array.from(
      new Set([
        ...(updatedUser.biometricModalities || []),
        modality,
      ])
    ) as BiometricModality[];

    saveLocalBiometricBinding({
      userId: updatedUser.id,
      identity:
        updatedUser.username || updatedUser.phone || updatedUser.employeeId,
      userName: updatedUser.name,
      modalities: nextModalities,
      credentialIds: nextIds,
      updatedAt: new Date().toISOString(),
    });

    return {
      ok: true,
      user: updatedUser,
      message: verifyData.message || "تم ربط بصمة الجهاز الآمنة بالحساب بنجاح.",
    };
  } catch (err) {
    return {
      ok: false,
      error: mapWebAuthnErrorToArabic(err),
    };
  }
}

export async function authenticateWithDeviceBiometric(params: {
  identity: string;
  modality: BiometricModality;
}): Promise<{
  ok: boolean;
  user?: AuthUser;
  ownerToken?: string;
  message?: string;
  error?: string;
}> {
  if (typeof window === "undefined" || !window.PublicKeyCredential) {
    return {
      ok: false,
      error: "المتصفح أو الجهاز الحالي لا يدعم مصادقة البصمة/الوجه الآمنة (WebAuthn).",
    };
  }

  try {
    const cleanIdentity = params.identity.trim();
    const localBinding = getLocalBiometricBinding();
    const effectiveIdentity = cleanIdentity || localBinding?.identity || "";

    const optRes = await fetch("/api/auth/biometric/login/options", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identity: effectiveIdentity,
        modality: params.modality,
        rpId: window.location.hostname,
      }),
    });

    const optData = await optRes.json().catch(() => ({}));
    if (!optRes.ok) {
      return {
        ok: false,
        error:
          optData.error ||
          "يتعذر الدخول بالبصمة قبل إنشاء واعتماد الحساب من المشرف والدخول لأول مرة بكلمة المرور وتفعيل الخيار من إعدادات الحساب.",
      };
    }

    const allowCredentials: PublicKeyCredentialDescriptor[] = Array.isArray(
      optData.allowCredentials
    )
      ? optData.allowCredentials.map((c: { id: string }) => ({
          type: "public-key",
          id: base64UrlToUint8Array(c.id),
          transports: ["internal", "hybrid"],
        }))
      : [];

    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: base64UrlToUint8Array(optData.challenge),
        rpId: optData.rpId || window.location.hostname,
        timeout: optData.timeout || 60000,
        userVerification: "required",
        allowCredentials,
      },
    })) as PublicKeyCredential | null;

    if (!assertion) {
      return { ok: false, error: "لم يكتمل التحقق بالبصمة على الجهاز." };
    }

    const assertResp = assertion.response as AuthenticatorAssertionResponse;
    const verifyRes = await fetch("/api/auth/biometric/login/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        challengeId: optData.challengeId,
        credentialId: assertion.id,
        rawId: uint8ArrayToBase64Url(assertion.rawId),
        authenticatorData: uint8ArrayToBase64Url(assertResp.authenticatorData),
        clientDataJSON: uint8ArrayToBase64Url(assertResp.clientDataJSON),
        signature: uint8ArrayToBase64Url(assertResp.signature),
        userHandle: assertResp.userHandle
          ? uint8ArrayToBase64Url(assertResp.userHandle)
          : null,
        modality: params.modality,
      }),
    });

    const verifyData = await verifyRes.json().catch(() => ({}));
    if (!verifyRes.ok) {
      return {
        ok: false,
        error: verifyData.error || "فشل التحقق الآمن من بصمة الجهاز.",
      };
    }

    if (verifyData.user) {
      saveLocalBiometricBinding({
        userId: verifyData.user.id,
        identity:
          verifyData.user.username ||
          verifyData.user.phone ||
          verifyData.user.employeeId,
        userName: verifyData.user.name,
        modalities: verifyData.user.biometricModalities || [params.modality],
        credentialIds: Array.from(
          new Set([
            ...(localBinding && localBinding.userId === verifyData.user.id
              ? localBinding.credentialIds
              : []),
            assertion.id,
          ])
        ),
        updatedAt: new Date().toISOString(),
      });
    }

    return {
      ok: true,
      user: verifyData.user,
      ownerToken: verifyData.ownerToken,
      message: verifyData.message,
    };
  } catch (err) {
    return {
      ok: false,
      error: mapWebAuthnErrorToArabic(err),
    };
  }
}
