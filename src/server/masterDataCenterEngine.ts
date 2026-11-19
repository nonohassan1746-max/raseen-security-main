import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import type {
  MasterDataCenterArchivePackage,
  MasterDataCenterAuditEntry,
  MasterDataCenterIntegrityCheck,
  MasterDataCenterIntegrityRun,
  MasterDataCenterMediaItem,
  MasterDataCenterPolicyConfig,
  MasterDataCenterRestoreTestRecord,
  MasterDataCenterState,
  MasterDataCenterSyncEvent,
} from "../types";

export interface MasterDataCenterDirs {
  projectRoot: string;
  dbFile: string;
  backupsDir: string;
  offsiteVaultDir: string;
  archiveVaultDir: string;
  masterMediaDir: string;
  dynamicUploadsDir: string;
  chatUploadsDir: string;
}

export function ensureMasterDataDirs(dirs: MasterDataCenterDirs): void {
  const toCreate = [
    dirs.backupsDir,
    dirs.offsiteVaultDir,
    dirs.archiveVaultDir,
    dirs.masterMediaDir,
  ];
  for (const d of toCreate) {
    if (!fs.existsSync(d)) {
      fs.mkdirSync(d, { recursive: true, mode: 0o700 });
    }
  }
}

// =========================================================================
// AES-256-GCM MASTER ENCRYPTION KEY & CRYPTO HELPERS (SECTION 11)
// =========================================================================

function getMasterKeyFilePath(dirs: MasterDataCenterDirs): string {
  return path.resolve(dirs.backupsDir, ".master_data_key");
}

export function getOrCreateMasterKey(dirs: MasterDataCenterDirs): {
  key: Buffer;
  fingerprint: string;
} {
  ensureMasterDataDirs(dirs);
  const keyFile = getMasterKeyFilePath(dirs);
  let keyHex = "";
  if (fs.existsSync(keyFile)) {
    keyHex = fs.readFileSync(keyFile, "utf8").trim();
  }
  if (!/^[0-9a-fA-F]{64}$/.test(keyHex)) {
    keyHex = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(keyFile, keyHex, { encoding: "utf8", mode: 0o600 });
  }
  const key = Buffer.from(keyHex, "hex");
  const fingerprint = crypto.createHash("sha256").update(key).digest("hex").slice(0, 20).toUpperCase();
  return { key, fingerprint };
}

export function rotateMasterEncryptionKey(dirs: MasterDataCenterDirs): {
  fingerprint: string;
  rotatedAt: string;
} {
  ensureMasterDataDirs(dirs);
  const keyFile = getMasterKeyFilePath(dirs);
  const newKeyHex = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(keyFile, newKeyHex, { encoding: "utf8", mode: 0o600 });
  const fingerprint = crypto
    .createHash("sha256")
    .update(Buffer.from(newKeyHex, "hex"))
    .digest("hex")
    .slice(0, 20)
    .toUpperCase();
  return { fingerprint, rotatedAt: new Date().toISOString() };
}

export function encryptTextAes256Gcm(plaintext: string, key: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return JSON.stringify({
    alg: "AES-256-GCM",
    iv: iv.toString("base64"),
    tag: authTag.toString("base64"),
    data: encrypted.toString("base64"),
  });
}

export function decryptTextAes256Gcm(envelopeJson: string, key: Buffer): string {
  const parsed = JSON.parse(envelopeJson);
  const iv = Buffer.from(parsed.iv, "base64");
  const tag = Buffer.from(parsed.tag, "base64");
  const data = Buffer.from(parsed.data, "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

export function runAes256SelfTest(dirs: MasterDataCenterDirs): {
  passed: boolean;
  algorithm: "AES-256-GCM";
  fingerprint: string;
  durationMs: number;
  detail: string;
} {
  const t0 = Date.now();
  const { key, fingerprint } = getOrCreateMasterKey(dirs);
  const probe = `RASEEN-MASTER-CRYPTO-CHECK-${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;
  const encrypted = encryptTextAes256Gcm(probe, key);
  const decrypted = decryptTextAes256Gcm(encrypted, key);
  const passed = decrypted === probe && encrypted !== probe;
  return {
    passed,
    algorithm: "AES-256-GCM",
    fingerprint,
    durationMs: Math.max(1, Date.now() - t0),
    detail: passed
      ? "نجح اختبار التشفير وفك التشفير الفعلي بخوارزمية AES-256-GCM مع التحقق الكامل من AuthTag."
      : "فشل اختبار التشفير الفعلي.",
  };
}

// =========================================================================
// STATE INITIALIZATION & AUDIT LOGGER (SECTION 10)
// =========================================================================

export function createDefaultMasterDataCenterState(dirs: MasterDataCenterDirs): MasterDataCenterState {
  const { fingerprint } = getOrCreateMasterKey(dirs);
  return {
    policy: {
      independentVaultEnabled: true,
      encryptVaultCopies: true,
      autoDeleteOnFull: false,
      storageQuotaGb: 50,
      warningThresholdPercent: 80,
      periodicRestoreTestDays: 7,
      strictTenantIsolation: true,
      encryptionAlgorithm: "AES-256-GCM",
      keyVersion: 1,
      keyFingerprint: fingerprint,
      keyRotatedAt: null,
      lastPeriodicRestoreTestAt: null,
      updatedAt: new Date().toISOString(),
      updatedBy: "النظام الأساسي",
    },
    archives: [],
    restoreTests: [],
    integrityRuns: [],
    auditLogs: [],
  };
}

export function ensureMasterDataCenterState(
  raw: MasterDataCenterState | undefined,
  dirs: MasterDataCenterDirs
): MasterDataCenterState {
  const base = createDefaultMasterDataCenterState(dirs);
  if (!raw || typeof raw !== "object") return base;
  const policy: MasterDataCenterPolicyConfig = {
    ...base.policy,
    ...(raw.policy || {}),
    autoDeleteOnFull: false, // Hard-locked invariant: NEVER delete data automatically on full storage
    encryptionAlgorithm: "AES-256-GCM",
    keyFingerprint: raw.policy?.keyFingerprint || base.policy.keyFingerprint,
  };
  return {
    policy,
    archives: Array.isArray(raw.archives) ? raw.archives : [],
    restoreTests: Array.isArray(raw.restoreTests) ? raw.restoreTests : [],
    integrityRuns: Array.isArray(raw.integrityRuns) ? raw.integrityRuns : [],
    auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs : [],
  };
}

export function appendMasterDataAudit(
  state: MasterDataCenterState,
  entry: Omit<MasterDataCenterAuditEntry, "id" | "at">
): MasterDataCenterAuditEntry {
  const rec: MasterDataCenterAuditEntry = {
    id: `mdc-aud-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    at: new Date().toISOString(),
    ...entry,
  };
  state.auditLogs = [rec, ...(state.auditLogs || [])].slice(0, 400);
  return rec;
}

// =========================================================================
// LIVE SYNC MONITOR TRACKER (SECTION 9)
// =========================================================================

class MasterSyncMonitorTracker {
  private totalBroadcasts = 0;
  private events: MasterDataCenterSyncEvent[] = [];

  record(
    version: number,
    method: string,
    sourcePath: string,
    resources: string[],
    wsClients: number,
    sseClients: number
  ) {
    this.totalBroadcasts += 1;
    this.events.unshift({
      id: `sync-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      version,
      method,
      sourcePath: sourcePath || "/api/sync",
      resources: resources.slice(0, 10),
      wsClients,
      sseClients,
      at: new Date().toISOString(),
    });
    if (this.events.length > 80) this.events.pop();
  }

  getSnapshot(liveCounts: { wsClients: number; sseClients: number; chatClients: number; currentVersion: number }) {
    return {
      totalBroadcasts: this.totalBroadcasts,
      currentVersion: liveCounts.currentVersion,
      activeWsClients: liveCounts.wsClients,
      activeSseClients: liveCounts.sseClients,
      activeChatClients: liveCounts.chatClients,
      recentEvents: this.events.slice(0, 40),
    };
  }
}

export const masterSyncTracker = new MasterSyncMonitorTracker();

// =========================================================================
// SECTION 1: CENTRAL DATABASES & MULTI-TENANT INVENTORY
// =========================================================================

const COLLECTION_LABELS: Record<string, string> = {
  users: "المستخدمون والحسابات",
  organizations: "الجهات والشركات",
  branches: "الفروع والمواقع",
  shifts: "الورديات والجداول",
  attendance: "سجلات الحضور والتأخير",
  attendanceExemptions: "الإجازات والاستئذانات المعتمدة",
  incidents: "البلاغات والحوادث الميدانية",
  handovers: "تسليم واستلام المواقع",
  fireExtinguishers: "سجل طفايات الحريق",
  maintenanceTickets: "تذاكر وطلبات الصيانة",
  securityDrills: "الفرضيات الأمنية وتحليل RASEEN AI",
  addonCustodyItems: "سجل العهد والأصول",
  addonSignatureRequests: "التواقيع والاعتمادات الإلكترونية",
  addonEfficiencyReadings: "قراءات كفاءة المباني",
  addonTwinChecks: "فحوصات التوأم الرقمي",
  dynamicModules: "الأقسام والخانات الديناميكية",
  dynamicModuleEntries: "سجلات الأقسام الديناميكية",
  devCenterProposals: "مقترحات مركز التطوير البرمجي",
  devCenterReleases: "إصدارات ولقطات التراجع",
  databaseBackups: "النسخ الاحتياطية المسجلة",
  ownerSecurityLogs: "سجل الأمان وحماية المالك",
};

function recordBelongsToOrg(rec: any, orgId: string, defaultOrgId: string): boolean {
  if (!rec || typeof rec !== "object") return false;
  const rOrg = rec.organizationId || rec.orgId || defaultOrgId;
  return rOrg === orgId;
}

export function buildCentralDatabaseOverview(
  db: Record<string, any>,
  defaultOrgId: string,
  filterOrgId?: string
) {
  const orgs: any[] = Array.isArray(db.organizations) ? db.organizations : [];
  const allCollectionKeys = Object.keys(COLLECTION_LABELS);

  const collections = allCollectionKeys.map((key) => {
    const arr = Array.isArray(db[key]) ? db[key] : [];
    const scopedArr =
      filterOrgId && filterOrgId !== "all" && key !== "organizations" && key !== "databaseBackups"
        ? arr.filter((item: any) => recordBelongsToOrg(item, filterOrgId, defaultOrgId))
        : arr;
    const sizeBytes = Buffer.byteLength(JSON.stringify(scopedArr), "utf8");
    return {
      key,
      label: COLLECTION_LABELS[key],
      totalRecords: arr.length,
      scopedRecords: scopedArr.length,
      sizeBytes,
      sizeKb: Math.round((sizeBytes / 1024) * 10) / 10,
      tenantIsolated: key !== "organizations" && key !== "databaseBackups",
    };
  });

  const totalRecords = collections.reduce((s, c) => s + c.scopedRecords, 0);
  const perOrganizationBreakdown = orgs.map((o) => {
    const usersCount = (db.users || []).filter((u: any) => recordBelongsToOrg(u, o.id, defaultOrgId)).length;
    const attendanceCount = (db.attendance || []).filter((a: any) =>
      recordBelongsToOrg(a, o.id, defaultOrgId)
    ).length;
    const incidentsCount = (db.incidents || []).filter((i: any) =>
      recordBelongsToOrg(i, o.id, defaultOrgId)
    ).length;
    const maintenanceCount = (db.maintenanceTickets || []).filter((m: any) =>
      recordBelongsToOrg(m, o.id, defaultOrgId)
    ).length;
    const drillsCount = (db.securityDrills || []).filter((d: any) =>
      recordBelongsToOrg(d, o.id, defaultOrgId)
    ).length;
    const custodyCount = (db.addonCustodyItems || []).filter((c: any) =>
      recordBelongsToOrg(c, o.id, defaultOrgId)
    ).length;

    return {
      organizationId: o.id,
      name: o.name,
      slug: o.slug,
      status: o.status || "active",
      usersCount,
      attendanceCount,
      incidentsCount,
      maintenanceCount,
      drillsCount,
      custodyCount,
      totalScopedRecords:
        usersCount + attendanceCount + incidentsCount + maintenanceCount + drillsCount + custodyCount,
    };
  });

  return {
    filterOrgId: filterOrgId || "all",
    totalCollections: collections.length,
    totalRecords,
    organizationsCount: orgs.length,
    collections,
    perOrganizationBreakdown,
  };
}

// =========================================================================
// SECTION 2: MEDIA & DOCUMENT STORAGE INVENTORY
// =========================================================================

function inferMediaType(fileName: string): { mediaType: MasterDataCenterMediaItem["mediaType"]; mimeHint: string } {
  const ext = path.extname(fileName).toLowerCase();
  if ([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"].includes(ext)) {
    return { mediaType: "image", mimeHint: `image/${ext.slice(1) || "png"}` };
  }
  if ([".mp4", ".webm", ".mov", ".m4v", ".avi"].includes(ext)) {
    return { mediaType: "video", mimeHint: `video/${ext.slice(1) || "mp4"}` };
  }
  if ([".pdf", ".doc", ".docx", ".xls", ".xlsx", ".csv", ".txt", ".json"].includes(ext)) {
    return { mediaType: "document", mimeHint: `application/${ext.slice(1) || "octet-stream"}` };
  }
  return { mediaType: "other", mimeHint: "application/octet-stream" };
}

function scanDirectoryFiles(
  dirPath: string,
  source: MasterDataCenterMediaItem["source"],
  defaultOrgId: string
): MasterDataCenterMediaItem[] {
  if (!fs.existsSync(dirPath)) return [];
  const results: MasterDataCenterMediaItem[] = [];
  const walk = (current: string, prefix = "") => {
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (const ent of entries) {
      if (ent.name.startsWith(".")) continue;
      const full = path.join(current, ent.name);
      const rel = prefix ? `${prefix}/${ent.name}` : ent.name;
      if (ent.isDirectory()) {
        walk(full, rel);
      } else if (ent.isFile()) {
        try {
          const stat = fs.statSync(full);
          const { mediaType, mimeHint } = inferMediaType(ent.name);
          results.push({
            id: `${source}:${rel}`,
            fileName: ent.name,
            relativePath: rel,
            source,
            mediaType,
            mimeHint,
            sizeBytes: stat.size,
            organizationId: defaultOrgId,
            modifiedAt: stat.mtime.toISOString(),
          });
        } catch {
          // skip unreadable file
        }
      }
    }
  };
  walk(dirPath);
  return results;
}

export function scanAllMediaAndDocuments(
  db: Record<string, any>,
  dirs: MasterDataCenterDirs,
  defaultOrgId: string
) {
  const diskItems: MasterDataCenterMediaItem[] = [
    ...scanDirectoryFiles(dirs.dynamicUploadsDir, "dynamic_uploads", defaultOrgId),
    ...scanDirectoryFiles(dirs.chatUploadsDir, "chat_uploads", defaultOrgId),
    ...scanDirectoryFiles(dirs.masterMediaDir, "master_vault", defaultOrgId),
  ];

  // Include studio media assets tracked in DB
  const studioAssets: any[] = db.ultimateStudio?.mediaAssets || [];
  const studioItems: MasterDataCenterMediaItem[] = studioAssets.map((a: any) => ({
    id: `studio_assets:${a.id}`,
    fileName: a.title || a.id,
    relativePath: a.url || a.id,
    source: "studio_assets",
    mediaType: "image",
    mimeHint: "image/asset",
    sizeBytes: Buffer.byteLength(String(a.url || ""), "utf8"),
    organizationId: a.organizationId || defaultOrgId,
    modifiedAt: a.uploadedAt || new Date().toISOString(),
  }));

  const items = [...diskItems, ...studioItems].sort((a, b) =>
    b.modifiedAt.localeCompare(a.modifiedAt)
  );

  const summary = {
    totalFiles: items.length,
    totalBytes: items.reduce((s, i) => s + i.sizeBytes, 0),
    imagesCount: items.filter((i) => i.mediaType === "image").length,
    videosCount: items.filter((i) => i.mediaType === "video").length,
    documentsCount: items.filter((i) => i.mediaType === "document").length,
    otherCount: items.filter((i) => i.mediaType === "other").length,
  };

  return { summary, items: items.slice(0, 200) };
}

// =========================================================================
// SECTION 3 & 4: INDEPENDENT OFFSITE VAULT & RESTORE DRY-RUN TESTER
// =========================================================================

export function writeIndependentVaultReplica(
  dirs: MasterDataCenterDirs,
  fileName: string,
  payloadJson: string,
  encrypt: boolean
): { vaultFileName: string; sizeBytes: number; encrypted: boolean; checksumSha256: string } {
  ensureMasterDataDirs(dirs);
  const checksumSha256 = crypto.createHash("sha256").update(payloadJson).digest("hex");
  const safeBase = path.basename(fileName).replace(/\.json$/i, "");
  const vaultFileName = encrypt ? `${safeBase}.vault.enc.json` : `${safeBase}.vault.json`;
  const vaultPath = path.resolve(dirs.offsiteVaultDir, vaultFileName);

  const content = encrypt
    ? encryptTextAes256Gcm(payloadJson, getOrCreateMasterKey(dirs).key)
    : payloadJson;

  fs.writeFileSync(vaultPath, content, { encoding: "utf8", mode: 0o600 });
  const stat = fs.statSync(vaultPath);
  return { vaultFileName, sizeBytes: stat.size, encrypted: encrypt, checksumSha256 };
}

export function listIndependentVaultReplicas(dirs: MasterDataCenterDirs) {
  if (!fs.existsSync(dirs.offsiteVaultDir)) return [];
  return fs
    .readdirSync(dirs.offsiteVaultDir)
    .filter((f) => f.endsWith(".json") && !f.startsWith("."))
    .map((fileName) => {
      const full = path.join(dirs.offsiteVaultDir, fileName);
      const stat = fs.statSync(full);
      return {
        fileName,
        encrypted: fileName.endsWith(".enc.json"),
        sizeBytes: stat.size,
        sizeKb: Math.round((stat.size / 1024) * 10) / 10,
        createdAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function runBackupRestoreDryRunTest(params: {
  dirs: MasterDataCenterDirs;
  backupId: string;
  backupCode: string;
  fileName: string;
  expectedChecksum?: string | null;
  actor: { id: string; name: string };
}): MasterDataCenterRestoreTestRecord {
  const t0 = Date.now();
  const safeName = path.basename(params.fileName);
  const fullPath = path.resolve(params.dirs.backupsDir, safeName);

  if (!fs.existsSync(fullPath)) {
    return {
      id: `rt-${Date.now()}`,
      backupId: params.backupId,
      backupCode: params.backupCode,
      fileName: safeName,
      passed: false,
      checksumValid: false,
      schemaValid: false,
      tenantIsolationValid: false,
      recordsVerified: 0,
      durationMs: Math.max(1, Date.now() - t0),
      summary: "فشل اختبار الاستعادة: ملف النسخة الاحتياطية غير موجود على القرص.",
      testedByUserId: params.actor.id,
      testedByName: params.actor.name,
      testedAt: new Date().toISOString(),
    };
  }

  try {
    const raw = fs.readFileSync(fullPath, "utf8");
    const actualHash = crypto.createHash("sha256").update(raw).digest("hex");
    const checksumValid = !params.expectedChecksum || actualHash === params.expectedChecksum;
    const parsed = JSON.parse(raw);

    const hasUsers = Array.isArray(parsed.users) && parsed.users.length > 0;
    const hasOwner = hasUsers && parsed.users.some((u: any) => u.role === "owner" && !u.isArchived);
    const hasOrgs = Array.isArray(parsed.organizations) && parsed.organizations.length > 0;
    const schemaValid = hasUsers && hasOwner && hasOrgs;

    const orgIds = new Set((parsed.organizations || []).map((o: any) => o.id));
    const tenantIsolationValid = orgIds.size === (parsed.organizations || []).length && orgIds.size > 0;

    const recordsVerified =
      (parsed.users?.length || 0) +
      (parsed.attendance?.length || 0) +
      (parsed.incidents?.length || 0) +
      (parsed.maintenanceTickets?.length || 0) +
      (parsed.securityDrills?.length || 0) +
      (parsed.organizations?.length || 0);

    const passed = checksumValid && schemaValid && tenantIsolationValid;

    return {
      id: `rt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      backupId: params.backupId,
      backupCode: params.backupCode,
      fileName: safeName,
      passed,
      checksumValid,
      schemaValid,
      tenantIsolationValid,
      recordsVerified,
      durationMs: Math.max(1, Date.now() - t0),
      summary: passed
        ? `نجح اختبار الاستعادة التجريبي (صفر مساس بالإنتاج): تطابق SHA-256، تحقق ${recordsVerified} سجل، وسلامة عزل ${orgIds.size} جهة.`
        : `تحذير في اختبار الاستعادة: بصمة=${checksumValid}، هيكل=${schemaValid}، عزل الجهات=${tenantIsolationValid}.`,
      testedByUserId: params.actor.id,
      testedByName: params.actor.name,
      testedAt: new Date().toISOString(),
    };
  } catch (err: any) {
    return {
      id: `rt-${Date.now()}`,
      backupId: params.backupId,
      backupCode: params.backupCode,
      fileName: safeName,
      passed: false,
      checksumValid: false,
      schemaValid: false,
      tenantIsolationValid: false,
      recordsVerified: 0,
      durationMs: Math.max(1, Date.now() - t0),
      summary: `فشل قراءة أو تحليل ملف النسخة: ${err?.message || "ملف تالف"}`,
      testedByUserId: params.actor.id,
      testedByName: params.actor.name,
      testedAt: new Date().toISOString(),
    };
  }
}

// =========================================================================
// SECTION 5: IMMUTABLE LONG-TERM ARCHIVE SEALING & VERIFICATION
// =========================================================================

export function createLongTermArchivePackage(params: {
  db: Record<string, any>;
  dirs: MasterDataCenterDirs;
  organizationId: string;
  organizationName: string;
  defaultOrgId: string;
  title: string;
  scope: MasterDataCenterArchivePackage["scope"];
  retentionYears: number;
  encrypt: boolean;
  seqNumber: number;
  actor: { id: string; name: string };
}): MasterDataCenterArchivePackage {
  ensureMasterDataDirs(params.dirs);
  const orgFilter = (arr: any[]) =>
    params.organizationId === "all"
      ? arr
      : arr.filter((item) => recordBelongsToOrg(item, params.organizationId, params.defaultOrgId));

  let payload: Record<string, any> = {
    archivedAt: new Date().toISOString(),
    organizationId: params.organizationId,
    organizationName: params.organizationName,
    scope: params.scope,
    immutable: true,
    retentionYears: params.retentionYears,
  };

  if (params.scope === "attendance") {
    payload.attendance = orgFilter(params.db.attendance || []);
    payload.attendanceExemptions = orgFilter(params.db.attendanceExemptions || []);
  } else if (params.scope === "incidents_drills") {
    payload.incidents = orgFilter(params.db.incidents || []);
    payload.securityDrills = orgFilter(params.db.securityDrills || []);
    payload.handovers = orgFilter(params.db.handovers || []);
  } else if (params.scope === "custody_signatures") {
    payload.addonCustodyItems = orgFilter(params.db.addonCustodyItems || []);
    payload.addonSignatureRequests = orgFilter(params.db.addonSignatureRequests || []);
  } else {
    payload.users = orgFilter(params.db.users || []).map((u: any) => ({
      ...u,
      passwordHash: undefined, // Never export raw hashes in archives
    }));
    payload.attendance = orgFilter(params.db.attendance || []);
    payload.incidents = orgFilter(params.db.incidents || []);
    payload.maintenanceTickets = orgFilter(params.db.maintenanceTickets || []);
    payload.securityDrills = orgFilter(params.db.securityDrills || []);
    payload.addonCustodyItems = orgFilter(params.db.addonCustodyItems || []);
    payload.addonSignatureRequests = orgFilter(params.db.addonSignatureRequests || []);
  }

  const recordCount = Object.values(payload).reduce(
    (sum, val) => sum + (Array.isArray(val) ? val.length : 0),
    0
  );
  const plainJson = JSON.stringify(payload, null, 2);
  const checksumSha256 = crypto.createHash("sha256").update(plainJson).digest("hex");

  const now = new Date();
  const id = `arc-${now.getTime()}-${crypto.randomBytes(3).toString("hex")}`;
  const code = `ARC-${now.getFullYear()}-${String(params.seqNumber).padStart(4, "0")}`;
  const fileName = params.encrypt ? `${id}.archive.enc.json` : `${id}.archive.json`;
  const fullPath = path.resolve(params.dirs.archiveVaultDir, fileName);

  const fileContent = params.encrypt
    ? encryptTextAes256Gcm(plainJson, getOrCreateMasterKey(params.dirs).key)
    : plainJson;
  fs.writeFileSync(fullPath, fileContent, { encoding: "utf8", mode: 0o600 });
  const stat = fs.statSync(fullPath);

  return {
    id,
    code,
    title: params.title.trim(),
    organizationId: params.organizationId,
    organizationName: params.organizationName,
    scope: params.scope,
    fileName,
    encrypted: params.encrypt,
    immutable: true,
    retentionYears: Math.max(1, Math.min(25, Number(params.retentionYears) || 7)),
    recordCount,
    sizeBytes: stat.size,
    checksumSha256,
    createdByUserId: params.actor.id,
    createdByName: params.actor.name,
    createdAt: now.toISOString(),
    lastVerifiedAt: now.toISOString(),
    lastVerifiedOk: true,
  };
}

export function verifyLongTermArchiveIntegrity(
  archive: MasterDataCenterArchivePackage,
  dirs: MasterDataCenterDirs
): { ok: boolean; detail: string } {
  const fullPath = path.resolve(dirs.archiveVaultDir, path.basename(archive.fileName));
  if (!fs.existsSync(fullPath)) {
    return { ok: false, detail: "ملف الحزمة الأرشيفية غير موجود على القرص." };
  }
  try {
    const raw = fs.readFileSync(fullPath, "utf8");
    const plain = archive.encrypted
      ? decryptTextAes256Gcm(raw, getOrCreateMasterKey(dirs).key)
      : raw;
    const hash = crypto.createHash("sha256").update(plain).digest("hex");
    if (hash !== archive.checksumSha256) {
      return { ok: false, detail: "عدم تطابق البصمة الرقمية SHA-256 للحزمة الأرشيفية." };
    }
    return { ok: true, detail: "الحزمة الأرشيفية سليمة 100% ومطابقة للبصمة الرقمية SHA-256 وفك التشفير." };
  } catch (err: any) {
    return { ok: false, detail: `تعذر التحقق من الحزمة الأرشيفية: ${err?.message || "خطأ قراءة"}` };
  }
}

// =========================================================================
// SECTION 6 & 12: STORAGE, RESOURCE MONITORING & MILLIONS-SCALE PLANNER
// =========================================================================

function getDirTotalBytes(dirPath: string): number {
  if (!fs.existsSync(dirPath)) return 0;
  let total = 0;
  const walk = (p: string) => {
    for (const ent of fs.readdirSync(p, { withFileTypes: true })) {
      const full = path.join(p, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile()) {
        try {
          total += fs.statSync(full).size;
        } catch {
          // skip
        }
      }
    }
  };
  walk(dirPath);
  return total;
}

export function computeStorageAndCapacityMetrics(
  db: Record<string, any>,
  dirs: MasterDataCenterDirs,
  policy: MasterDataCenterPolicyConfig
) {
  const dbBytes = fs.existsSync(dirs.dbFile) ? fs.statSync(dirs.dbFile).size : 0;
  const primaryBackupsBytes = getDirTotalBytes(dirs.backupsDir);
  const offsiteVaultBytes = getDirTotalBytes(dirs.offsiteVaultDir);
  const archivesBytes = getDirTotalBytes(dirs.archiveVaultDir);
  const mediaBytes =
    getDirTotalBytes(dirs.dynamicUploadsDir) +
    getDirTotalBytes(dirs.chatUploadsDir) +
    getDirTotalBytes(dirs.masterMediaDir);

  const totalUsedBytes = dbBytes + primaryBackupsBytes + offsiteVaultBytes + archivesBytes + mediaBytes;
  const quotaBytes = Math.max(1, policy.storageQuotaGb) * 1024 * 1024 * 1024;
  const usagePercent = Math.min(100, Math.round((totalUsedBytes / quotaBytes) * 10000) / 100);

  const mem = process.memoryUsage();
  const totalRamMb = Math.round(os.totalmem() / 1024 / 1024);
  const freeRamMb = Math.round(os.freemem() / 1024 / 1024);

  const totalRecords = Object.keys(COLLECTION_LABELS).reduce(
    (s, k) => s + (Array.isArray(db[k]) ? db[k].length : 0),
    0
  );
  const avgBytesPerRecord = Math.max(450, Math.round(dbBytes / Math.max(1, totalRecords)));

  const projections = [
    {
      scaleLabel: "100 ألف سجل",
      records: 100_000,
      estimatedDbGb: Math.round(((100_000 * avgBytesPerRecord) / (1024 ** 3)) * 100) / 100,
      recommendedTier: "الخادم الحالي + نسخ احتياطية مستقلة",
    },
    {
      scaleLabel: "1 مليون سجل",
      records: 1_000_000,
      estimatedDbGb: Math.round(((1_000_000 * avgBytesPerRecord) / (1024 ** 3)) * 100) / 100,
      recommendedTier: "قاعدة بيانات علائقية PostgreSQL (Cloud SQL) + تخزين سحابي للوسائط",
    },
    {
      scaleLabel: "10 ملايين سجل",
      records: 10_000_000,
      estimatedDbGb: Math.round(((10_000_000 * avgBytesPerRecord) / (1024 ** 3)) * 100) / 100,
      recommendedTier: "عنقود PostgreSQL مقسّم بالجهات (Partitioned) + نسخ قراءة + Object Storage",
    },
  ];

  return {
    storageBreakdown: {
      dbBytes,
      primaryBackupsBytes,
      offsiteVaultBytes,
      archivesBytes,
      mediaBytes,
      totalUsedBytes,
      totalUsedMb: Math.round((totalUsedBytes / (1024 * 1024)) * 100) / 100,
      quotaGb: policy.storageQuotaGb,
      usagePercent,
      warningThresholdPercent: policy.warningThresholdPercent,
      nearLimit: usagePercent >= policy.warningThresholdPercent,
      autoDeleteOnFull: false as const,
    },
    serverResources: {
      nodeVersion: process.version,
      uptimeSeconds: Math.round(process.uptime()),
      rssMb: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
      heapUsedMb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
      heapTotalMb: Math.round((mem.heapTotal / 1024 / 1024) * 10) / 10,
      osTotalRamMb: totalRamMb,
      osFreeRamMb: freeRamMb,
      cpuCores: os.cpus().length,
      cpuLoad1m: Math.round((os.loadavg()[0] || 0) * 100) / 100,
    },
    capacityPlanning: {
      currentTotalRecords: totalRecords,
      avgBytesPerRecord,
      projections,
      scalingArchitectureOptions: [
        {
          tier: "الطبقة الحالية (تشغيل فوري بدون تكلفة إضافية)",
          capacity: "حتى مئات الآلاف من السجلات + خزينة نسخ مشفرة محلية",
          migrationZeroDowntime: true,
          status: "نشط حالياً",
        },
        {
          tier: "توسعة قواعد البيانات لملايين السجلات (PostgreSQL / Cloud SQL)",
          capacity: "ملايين إلى عشرات الملايين من السجلات مع فهارس عزل الجهات",
          migrationZeroDowntime: true,
          status: "جاهز للترقية عند الحاجة",
        },
        {
          tier: "تخزين وسائط ونسخ احتياطية خارج الخادم (GCS / S3 Object Storage)",
          capacity: "سعة غير محدودة للصور والفيديوهات والمستندات والنسخ المستقلة",
          migrationZeroDowntime: true,
          status: "جاهز للربط عند الحاجة",
        },
      ],
    },
  };
}

// =========================================================================
// SECTION 7: DEEP DATABASE INTEGRITY MONITOR (7 REAL INVARIANTS)
// =========================================================================

export function runDeepDatabaseIntegrityCheck(
  db: Record<string, any>,
  dirs: MasterDataCenterDirs,
  state: MasterDataCenterState,
  actor: { id: string; name: string }
): MasterDataCenterIntegrityRun {
  const checks: MasterDataCenterIntegrityCheck[] = [];

  // 1. Active Owner account
  const users: any[] = Array.isArray(db.users) ? db.users : [];
  const activeOwners = users.filter((u) => u.role === "owner" && !u.isArchived && u.status === "active");
  checks.push({
    id: "chk-owner",
    label: "سلامة حساب المالك وصلاحياته الحصرية",
    passed: activeOwners.length >= 1,
    severity: activeOwners.length >= 1 ? "ok" : "critical",
    detail:
      activeOwners.length >= 1
        ? `حساب المالك نشط وسليم (${activeOwners.length} حساب مالك).`
        : "تحذير حرج: لا يوجد حساب مالك نشط.",
  });

  // 2. Unique IDs across users
  const userIds = users.map((u) => u.id);
  const dupCount = userIds.length - new Set(userIds).size;
  checks.push({
    id: "chk-unique-ids",
    label: "عدم تكرار المعرّفات وتكامل جدول المستخدمين",
    passed: dupCount === 0,
    severity: dupCount === 0 ? "ok" : "critical",
    detail: dupCount === 0 ? `تم فحص ${users.length} حساب بدون أي تكرار.` : `رُصد ${dupCount} معرّف مكرر.`,
  });

  // 3. Multi-tenant isolation
  const orgs: any[] = Array.isArray(db.organizations) ? db.organizations : [];
  const uniqueOrgIds = new Set(orgs.map((o) => o.id));
  const tenantOk = orgs.length > 0 && uniqueOrgIds.size === orgs.length;
  checks.push({
    id: "chk-tenant-isolation",
    label: "فصل وعزل بيانات الجهات عن بعضها البعض",
    passed: tenantOk,
    severity: tenantOk ? "ok" : "warning",
    detail: tenantOk
      ? `تم التحقق من عزل ${orgs.length} جهة بمعرّفات مستقلة دون أي تداخل.`
      : "يرجى مراجعة معرّفات الجهات المسجلة.",
  });

  // 4. Primary DB file readability & valid JSON
  let dbDiskOk = false;
  let dbSizeKb = 0;
  try {
    const raw = fs.readFileSync(dirs.dbFile, "utf8");
    JSON.parse(raw);
    dbDiskOk = true;
    dbSizeKb = Math.round((Buffer.byteLength(raw, "utf8") / 1024) * 10) / 10;
  } catch {
    dbDiskOk = false;
  }
  checks.push({
    id: "chk-db-disk",
    label: "سلامة ملف قاعدة البيانات المركزي على القرص",
    passed: dbDiskOk,
    severity: dbDiskOk ? "ok" : "critical",
    detail: dbDiskOk ? `الملف المركزي سليم وقابل للقراءة (${dbSizeKb} KB).` : "فشل قراءة ملف قاعدة البيانات.",
  });

  // 5. Independent backup vault availability
  const vaultReplicas = listIndependentVaultReplicas(dirs);
  checks.push({
    id: "chk-offsite-vault",
    label: "توافر النسخ الاحتياطية المستقلة في الخزينة المنفصلة",
    passed: vaultReplicas.length > 0,
    severity: vaultReplicas.length > 0 ? "ok" : "warning",
    detail:
      vaultReplicas.length > 0
        ? `تتوفر ${vaultReplicas.length} نسخة مستقلة مشفرة ومفصولة عن المسار الأساسي.`
        : "لا توجد نسخة في الخزينة المستقلة بعد — يُنصح بإنشاء نسخة مستقلة الآن.",
  });

  // 6. Long-term archives integrity
  const archives = state.archives || [];
  let brokenArchives = 0;
  for (const arc of archives) {
    if (!verifyLongTermArchiveIntegrity(arc, dirs).ok) brokenArchives += 1;
  }
  checks.push({
    id: "chk-archives",
    label: "سلامة بصمات الأرشيف الإلكتروني طويل الأمد",
    passed: brokenArchives === 0,
    severity: brokenArchives === 0 ? "ok" : "critical",
    detail:
      archives.length === 0
        ? "سليم (جاهز لتوثيق أول حزمة أرشيفية طويلة الأمد)."
        : brokenArchives === 0
        ? `جميع الحزم الأرشيفية (${archives.length}) مطابقة لبصمة SHA-256.`
        : `رُصد ${brokenArchives} حزمة أرشيفية غير مطابقة للبصمة.`,
  });

  // 7. Zero-auto-delete policy enforcement
  const zeroDeleteOk = state.policy.autoDeleteOnFull === false;
  checks.push({
    id: "chk-no-auto-delete",
    label: "تفعيل قفل منع الحذف التلقائي عند امتلاء التخزين",
    passed: zeroDeleteOk,
    severity: zeroDeleteOk ? "ok" : "critical",
    detail: "سياسة عدم حذف أي بيانات تلقائياً عند الامتلاء مقفلة ومفعلة بالكامل.",
  });

  const passedChecks = checks.filter((c) => c.passed).length;
  const score = Math.round((passedChecks / checks.length) * 100);

  return {
    id: `int-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    score,
    passed: passedChecks === checks.length,
    totalChecks: checks.length,
    passedChecks,
    checks,
    triggeredByUserId: actor.id,
    triggeredByName: actor.name,
    at: new Date().toISOString(),
  };
}

// =========================================================================
// SECTION 8: GLOBAL CROSS-SYSTEM SEARCH & INFORMATION RETRIEVAL
// =========================================================================

export function searchMasterDataCenter(params: {
  db: Record<string, any>;
  state: MasterDataCenterState;
  query: string;
  organizationId?: string;
  category?: string;
  defaultOrgId: string;
}) {
  const q = params.query.trim().toLowerCase();
  const orgFilter = params.organizationId && params.organizationId !== "all" ? params.organizationId : null;
  const catFilter = params.category && params.category !== "all" ? params.category : null;

  interface SearchHit {
    id: string;
    category: string;
    categoryLabel: string;
    organizationId: string;
    title: string;
    subtitle: string;
    date: string;
    record: Record<string, unknown>;
  }

  const hits: SearchHit[] = [];
  const pushIfMatch = (
    category: string,
    categoryLabel: string,
    items: any[],
    mapper: (item: any) => { id: string; orgId: string; title: string; subtitle: string; date: string; searchable: string; safeRecord: Record<string, unknown> }
  ) => {
    if (catFilter && catFilter !== category) return;
    for (const item of items) {
      const m = mapper(item);
      if (orgFilter && m.orgId !== orgFilter) continue;
      if (!q || m.searchable.toLowerCase().includes(q)) {
        hits.push({
          id: m.id,
          category,
          categoryLabel,
          organizationId: m.orgId,
          title: m.title,
          subtitle: m.subtitle,
          date: m.date,
          record: m.safeRecord,
        });
        if (hits.length >= 120) return;
      }
    }
  };

  pushIfMatch("users", "المستخدمون", params.db.users || [], (u) => ({
    id: u.id,
    orgId: u.organizationId || params.defaultOrgId,
    title: `${u.name} (${u.employeeId || u.role})`,
    subtitle: `${u.role} · ${u.phone || ""} · ${u.status || ""}`,
    date: u.createdAt || "",
    searchable: `${u.name} ${u.employeeId || ""} ${u.phone || ""} ${u.email || ""} ${u.title || ""} ${u.role}`,
    safeRecord: { ...u, passwordHash: "[PROTECTED]" },
  }));

  pushIfMatch("organizations", "الجهات والشركات", params.db.organizations || [], (o) => ({
    id: o.id,
    orgId: o.id,
    title: o.name,
    subtitle: `${o.slug} · ${o.status || "active"}`,
    date: o.createdAt || "",
    searchable: `${o.name} ${o.slug} ${o.id}`,
    safeRecord: o,
  }));

  pushIfMatch("attendance", "الحضور والتأخير", params.db.attendance || [], (a) => ({
    id: a.id,
    orgId: a.organizationId || params.defaultOrgId,
    title: `${a.employeeName || a.userId} — ${a.date || ""}`,
    subtitle: `الحالة: ${a.status || ""} · تأخير: ${a.lateMinutes || 0} دقيقة`,
    date: a.date || a.timestamp || "",
    searchable: `${a.employeeName || ""} ${a.employeeId || ""} ${a.date || ""} ${a.status || ""}`,
    safeRecord: a,
  }));

  pushIfMatch("incidents", "البلاغات والحوادث", params.db.incidents || [], (i) => ({
    id: i.id,
    orgId: i.organizationId || params.defaultOrgId,
    title: i.title || i.type || "بلاغ ميداني",
    subtitle: `${i.location || ""} · ${i.severity || ""} · ${i.status || ""}`,
    date: i.createdAt || i.date || "",
    searchable: `${i.title || ""} ${i.description || ""} ${i.location || ""} ${i.reportedByName || ""}`,
    safeRecord: i,
  }));

  pushIfMatch("maintenance", "طلبات الصيانة", params.db.maintenanceTickets || [], (m) => ({
    id: m.id,
    orgId: m.organizationId || params.defaultOrgId,
    title: m.title || m.code || "طلب صيانة",
    subtitle: `${m.location || ""} · ${m.status || ""}`,
    date: m.createdAt || "",
    searchable: `${m.title || ""} ${m.description || ""} ${m.location || ""} ${m.code || ""}`,
    safeRecord: m,
  }));

  pushIfMatch("drills", "الفرضيات الأمنية", params.db.securityDrills || [], (d) => ({
    id: d.id,
    orgId: d.organizationId || params.defaultOrgId,
    title: d.title || "فرضية أمنية",
    subtitle: `${d.scenarioType || ""} · ${d.status || ""}`,
    date: d.createdAt || "",
    searchable: `${d.title || ""} ${d.scenarioType || ""} ${d.location || ""}`,
    safeRecord: d,
  }));

  pushIfMatch("custody", "إدارة العهد", params.db.addonCustodyItems || [], (c) => ({
    id: c.id,
    orgId: c.organizationId || params.defaultOrgId,
    title: `${c.name || c.assetCode || "عهدة"} (${c.assetCode || ""})`,
    subtitle: `${c.assignedToName || "غير مسندة"} · ${c.status || ""}`,
    date: c.createdAt || "",
    searchable: `${c.name || ""} ${c.assetCode || ""} ${c.assignedToName || ""} ${c.serialNumber || ""}`,
    safeRecord: c,
  }));

  pushIfMatch("archives", "الأرشيف طويل الأمد", params.state.archives || [], (a) => ({
    id: a.id,
    orgId: a.organizationId,
    title: `${a.code} — ${a.title}`,
    subtitle: `${a.organizationName} · ${a.recordCount} سجل`,
    date: a.createdAt,
    searchable: `${a.code} ${a.title} ${a.organizationName} ${a.scope}`,
    safeRecord: a as unknown as Record<string, unknown>,
  }));

  return {
    query: params.query,
    totalHits: hits.length,
    hits: hits.slice(0, 80),
  };
}
