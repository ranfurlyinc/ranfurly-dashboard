import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  deleteObject,
  getBytes,
  ref as storageRef,
  uploadBytesResumable,
} from 'firebase/storage';
import type {
  Assessment,
  AssessmentFinding,
  AuditLog,
  ClientAccount,
  Company,
  Contact,
  Contract,
  CrmDocument,
  CrmState,
  CrmTask,
  DiscoveryMeeting,
  DocumentAssociation,
  DocumentExtension,
  DocumentModuleType,
  DocumentTemplate,
  InvitationRecord,
  InvitationStatus,
  LossReason,
  Negotiation,
  Opportunity,
  OutreachActivity,
  PermissionSet,
  PipelineStage,
  PipelineStageConfig,
  ProjectHandover,
  Proposal,
  ResearchReport,
  TeamMember,
  UserAccountStatus,
  UserRole,
} from '../types/crm';
import { createSeedState } from '../data/seed';
import {
  calculateQualificationScore,
  calculateWeightedValue,
  normalizeDomain,
} from '../lib/crm-logic';
import {
  buildInvitationLink,
  evaluateAccountAccess,
  evaluateInvitationAcceptance,
  generateInvitationToken,
  hashInvitationToken,
  isValidEmailFormat,
  isValidTokenFormat,
  normalizeEmail,
  resolveAccountStatus,
  resolveRolePermissions,
  sanitizeAuditDetails,
  type AccessDenialReason,
  type SecurityAuditEventType,
} from '../lib/security-auth';
import {
  INITIAL_DOCUMENT_CATEGORIES,
  MAX_ASSOCIATIONS_PER_DOCUMENT,
  MAX_TAGS_PER_DOCUMENT,
  buildDocumentStoragePath,
  canDeleteDocument,
  canEditDocument,
  canUploadToModule,
  classifyModuleAccess,
  validateDocumentFile,
} from '../lib/documents';
import { extractDocumentText } from '../lib/document-extract';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  storage,
  testConnection,
} from '../lib/firebase';

export type WorkspaceMode =
  | 'loading'
  | 'unauthenticated'
  | 'denied'
  | 'authorized';

export interface CreateInvitationInput {
  fullName: string;
  email: string;
  role: UserRole;
  department: string;
  title?: string;
  expiresAt: string; // YYYY-MM-DD or ISO
}

export interface IssuedInvitationResult {
  invitation: InvitationRecord;
  inviteLink: string;
  emailConfigured: boolean;
  emailStatus: 'sent' | 'failed' | 'not_configured';
  emailError?: string;
}

const DEFAULT_PIPELINE_SETTINGS = {
  companyName: 'RanFurly Systems, Inc.',
  website: 'https://www.ranfurly.us/',
  defaultCurrency: 'USD',
  stalledDealDays: 14,
  fiscalYearStart: 'January',
  requireMgmtApprovalForWon: true,
};

function createEmptyState(): CrmState {
  const seedMeta = createSeedState();
  return {
    teamMembers: [],
    invitations: [],
    rolePermissionOverrides: {},
    companies: [],
    contacts: [],
    researchReports: [],
    assessments: [],
    opportunities: [],
    outreach: [],
    meetings: [],
    proposals: [],
    negotiations: [],
    contracts: [],
    tasks: [],
    handovers: [],
    clientAccounts: [],
    documents: [],
    documentCategories: [...INITIAL_DOCUMENT_CATEGORIES],
    auditLogs: [],
    pipelineConfig: seedMeta.pipelineConfig,
    serviceCategories: seedMeta.serviceCategories,
    templates: [],
    settings: DEFAULT_PIPELINE_SETTINGS,
  };
}

function makeId(prefix: string): string {
  const rand = new Uint8Array(4);
  globalThis.crypto.getRandomValues(rand);
  const hex = Array.from(rand)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}-${Date.now().toString(36)}-${hex}`;
}

function toIsoString(val: unknown, fallback = ''): string {
  if (!val) return fallback;
  if (typeof val === 'string') return val;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? fallback : val.toISOString();
  if (typeof val === 'number') {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? fallback : d.toISOString();
  }
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'object' && val !== null) {
    if ('toDate' in val && typeof (val as { toDate: unknown }).toDate === 'function') {
      const d = (val as { toDate: () => Date }).toDate();
      return d instanceof Date && !Number.isNaN(d.getTime()) ? d.toISOString() : fallback;
    }
    if ('seconds' in val && typeof (val as { seconds: unknown }).seconds === 'number') {
      const secs = (val as { seconds: number }).seconds;
      const nanos =
        'nanoseconds' in val && typeof (val as { nanoseconds: unknown }).nanoseconds === 'number'
          ? (val as { nanoseconds: number }).nanoseconds
          : 0;
      return new Date(secs * 1000 + Math.floor(nanos / 1_000_000)).toISOString();
    }
  }
  return fallback;
}

function normalizeFirestoreValue(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (typeof val !== 'object') return val;
  if (
    val instanceof Timestamp ||
    val instanceof Date ||
    ('toDate' in val && typeof (val as { toDate: unknown }).toDate === 'function') ||
    (Object.keys(val).every((k) => k === 'seconds' || k === 'nanoseconds' || k === '_seconds' || k === '_nanoseconds') &&
      ('seconds' in val || '_seconds' in val))
  ) {
    if ('_seconds' in val && typeof (val as { _seconds: unknown })._seconds === 'number') {
      const s = (val as { _seconds: number })._seconds;
      const n = '_nanoseconds' in val && typeof (val as { _nanoseconds: unknown })._nanoseconds === 'number'
        ? (val as { _nanoseconds: number })._nanoseconds
        : 0;
      return new Date(s * 1000 + Math.floor(n / 1_000_000)).toISOString();
    }
    return toIsoString(val, '');
  }
  if (Array.isArray(val)) return val.map(normalizeFirestoreValue);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    out[k] = normalizeFirestoreValue(v);
  }
  return out;
}

function initialsOf(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'RF'
  );
}

interface CrmContextValue {
  mode: WorkspaceMode;
  authReady: boolean;
  firebaseUser: User | null;
  loadingData: boolean;
  hasPendingInviteToken: boolean;
  denialReason: AccessDenialReason | null;
  denialMessage: string | null;
  deniedEmail: string | null;
  emailProviderConfigured: boolean;
  emailProviderStatus: 'checking' | 'configured' | 'not_configured';
  refreshEmailProviderStatus: () => Promise<void>;
  toast: { message: string; tone: 'success' | 'info' | 'error' } | null;
  clearToast: () => void;
  showToast: (message: string, tone?: 'success' | 'info' | 'error') => void;
  state: CrmState;
  currentUser: TeamMember;
  permissions: PermissionSet;
  signInGoogle: () => Promise<void>;
  signOutWorkspace: () => Promise<void>;
  syncSeedToFirestore: () => Promise<void>;
  // Invitation & Team Access Management (Admin only)
  createInvitation: (input: CreateInvitationInput) => Promise<IssuedInvitationResult>;
  resendInvitation: (invitationId: string, newExpiresAt?: string) => Promise<IssuedInvitationResult>;
  revokeInvitation: (invitationId: string) => Promise<void>;
  updateTeamMemberRole: (memberId: string, role: UserRole) => Promise<void>;
  suspendTeamMember: (memberId: string) => Promise<void>;
  reactivateTeamMember: (memberId: string) => Promise<void>;
  revokeTeamMember: (memberId: string) => Promise<void>;
  approveLegacyMember: (memberId: string, role: UserRole) => Promise<void>;
  updateRolePermission: (role: UserRole, key: keyof PermissionSet, value: boolean) => Promise<void>;
  refreshWorkspaceData: () => Promise<void>;
  // CRM Mutations
  addCompany: (input: Omit<Company, 'id' | 'companyCode' | 'domainNormalized' | 'archived' | 'createdBy' | 'createdAt' | 'updatedAt'>) => Company;
  updateCompany: (id: string, patch: Partial<Company>) => void;
  archiveCompany: (id: string) => void;
  importCompanies: (rows: Partial<Company>[]) => number;
  addContact: (input: Omit<Contact, 'id' | 'archived' | 'createdBy' | 'createdAt' | 'updatedAt'>) => Contact;
  updateContact: (id: string, patch: Partial<Contact>) => void;
  archiveContact: (id: string) => void;
  addResearchReport: (input: Omit<ResearchReport, 'id' | 'reportCode' | 'archived' | 'createdBy' | 'createdAt' | 'updatedAt'>) => ResearchReport;
  updateResearchReport: (id: string, patch: Partial<ResearchReport>) => void;
  addAssessment: (input: Omit<Assessment, 'id' | 'assessmentCode' | 'archived' | 'createdBy' | 'createdAt' | 'updatedAt'>) => Assessment;
  updateAssessment: (id: string, patch: Partial<Assessment>) => void;
  convertFindingToOpportunity: (assessmentId: string, finding: AssessmentFinding) => Opportunity | null;
  addOpportunity: (input: Omit<Opportunity, 'id' | 'oppCode' | 'weightedValue' | 'qualificationRecommendation' | 'stageHistory' | 'archived' | 'createdBy' | 'createdAt' | 'updatedAt'>) => Opportunity;
  updateOpportunity: (id: string, patch: Partial<Opportunity>) => void;
  moveOpportunityStage: (id: string, toStage: PipelineStage, note?: string, extra?: { lossReason?: LossReason; lossNotes?: string; approvedBy?: string }) => boolean;
  archiveOpportunity: (id: string) => void;
  convertWonToClientHandover: (oppId: string) => void;
  addOutreach: (input: Omit<OutreachActivity, 'id' | 'archived' | 'createdBy' | 'createdAt' | 'updatedAt'>) => OutreachActivity;
  addMeeting: (input: Omit<DiscoveryMeeting, 'id' | 'archived' | 'createdBy' | 'createdAt' | 'updatedAt'>) => DiscoveryMeeting;
  updateMeeting: (id: string, patch: Partial<DiscoveryMeeting>) => void;
  addProposal: (input: Omit<Proposal, 'id' | 'proposalCode' | 'versionHistory' | 'archived' | 'createdBy' | 'createdAt' | 'updatedAt'>) => Proposal;
  updateProposal: (id: string, patch: Partial<Proposal>, saveNewVersion?: boolean, changeSummary?: string) => void;
  addNegotiation: (input: Omit<Negotiation, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>) => Negotiation;
  updateNegotiation: (id: string, patch: Partial<Negotiation>) => void;
  addContract: (input: Omit<Contract, 'id' | 'contractCode' | 'createdBy' | 'createdAt' | 'updatedAt'>) => Contract;
  updateContract: (id: string, patch: Partial<Contract>) => void;
  addTask: (input: Omit<CrmTask, 'id' | 'archived' | 'createdBy' | 'createdAt' | 'updatedAt'>) => CrmTask;
  updateTask: (id: string, patch: Partial<CrmTask>) => void;
  archiveTask: (id: string) => void;
  updateHandover: (id: string, patch: Partial<ProjectHandover>) => void;
  updateClientAccount: (id: string, patch: Partial<ClientAccount>) => void;
  updatePipelineStageConfig: (stage: PipelineStage, patch: Partial<PipelineStageConfig>) => void;
  addServiceOffering: (serviceId: string, offering: string) => void;
  addTemplate: (template: Omit<DocumentTemplate, 'id'>) => void;
  updateSettings: (patch: Partial<CrmState['settings']>) => void;
  // Document Management
  uploadDocument: (input: UploadDocumentInput) => Promise<CrmDocument>;
  updateDocumentMetadata: (
    docId: string,
    patch: {
      category?: string;
      description?: string;
      tags?: string[];
      associations?: DocumentAssociation[];
    }
  ) => Promise<void>;
  archiveDocumentRecord: (docId: string) => Promise<void>;
  deleteDocumentRecord: (docId: string) => Promise<void>;
  fetchDocumentBytes: (docRecord: CrmDocument) => Promise<Uint8Array>;
  downloadDocumentFile: (docRecord: CrmDocument) => Promise<void>;
  logDocumentAccessDenied: (docLabel: string, docId: string, reason: string) => Promise<void>;
  updateDocumentCategories: (categories: string[]) => Promise<void>;
}

export interface UploadDocumentInput {
  file: File;
  category: string;
  description: string;
  tags: string[];
  associatedEntityType: DocumentModuleType;
  associatedEntityId: string;
  associatedEntityLabel: string;
  companyId?: string;
  associations?: DocumentAssociation[];
  previousVersion?: CrmDocument;
  onProgress?: (percent: number) => void;
}

const CrmContext = createContext<CrmContextValue | null>(null);

const ANONYMOUS_PLACEHOLDER_USER: TeamMember = {
  id: 'unauthenticated',
  uid: 'unauthenticated',
  fullName: 'Restricted Session',
  email: '',
  emailNormalized: '',
  title: '',
  department: '',
  role: 'Research Analyst',
  initials: 'RF',
  active: false,
  status: 'Revoked',
  createdAt: '',
  updatedAt: '',
};

function mapDocToTeamMember(id: string, data: Record<string, unknown>): TeamMember {
  const status = resolveAccountStatus({
    status: data.status as UserAccountStatus | undefined,
    active: data.active as boolean | undefined,
  });
  return {
    id,
    uid: String(data.uid || id),
    fullName: String(data.fullName || 'Team Member'),
    email: typeof data.emailNormalized === 'string' ? data.emailNormalized : undefined,
    emailNormalized: typeof data.emailNormalized === 'string' ? data.emailNormalized : undefined,
    title: String(data.title || ''),
    department: String(data.department || ''),
    role: (data.role as UserRole) || 'Research Analyst',
    initials: String(data.initials || initialsOf(String(data.fullName || 'RF'))),
    active: status === 'Active' && data.active === true,
    status: (data.status as UserAccountStatus | undefined) || undefined,
    invitedBy: typeof data.invitedBy === 'string' ? data.invitedBy : undefined,
    invitationHash: typeof data.invitationHash === 'string' ? data.invitationHash : undefined,
    acceptedAt: toIsoString(data.acceptedAt) || undefined,
    lastLoginAt: toIsoString(data.lastLoginAt) || undefined,
    suspendedAt: toIsoString(data.suspendedAt) || undefined,
    revokedAt: toIsoString(data.revokedAt) || undefined,
    createdAt: toIsoString(data.createdAt, new Date().toISOString()),
    updatedAt: toIsoString(data.updatedAt, new Date().toISOString()),
  };
}

function mapDocToInvitation(id: string, data: Record<string, unknown>): InvitationRecord {
  return {
    id,
    tokenHash: String(data.tokenHash || id),
    fullName: String(data.fullName || ''),
    emailNormalized: normalizeEmail(String(data.emailNormalized || '')),
    role: (data.role as UserRole) || 'Research Analyst',
    department: String(data.department || ''),
    title: typeof data.title === 'string' ? data.title : '',
    status: (data.status as InvitationStatus) || 'Pending',
    invitedBy: String(data.invitedBy || ''),
    invitedByName: String(data.invitedByName || 'Administrator'),
    expiresAt: toIsoString(data.expiresAt, ''),
    acceptedAt: toIsoString(data.acceptedAt) || undefined,
    acceptedByUid: typeof data.acceptedByUid === 'string' ? data.acceptedByUid : undefined,
    revokedAt: toIsoString(data.revokedAt) || undefined,
    revokedBy: typeof data.revokedBy === 'string' ? data.revokedBy : undefined,
    resentCount: typeof data.resentCount === 'number' ? data.resentCount : 0,
    lastSentAt: toIsoString(data.lastSentAt) || undefined,
    emailDeliveryStatus: (data.emailDeliveryStatus as InvitationRecord['emailDeliveryStatus']) || 'not_configured',
    createdAt: toIsoString(data.createdAt, new Date().toISOString()),
    updatedAt: toIsoString(data.updatedAt, new Date().toISOString()),
  };
}

function readInviteTokenFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('invite');
    if (token && token.trim().length > 0) return token.trim();
  } catch {
    // ignore
  }
  return null;
}

function clearInviteTokenFromUrl(): void {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('invite')) {
      url.searchParams.delete('invite');
      window.history.replaceState({}, '', url.pathname + (url.search ? url.search : '') + url.hash);
    }
  } catch {
    // ignore
  }
}

export function CrmProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [mode, setMode] = useState<WorkspaceMode>('loading');
  const [loadingData, setLoadingData] = useState(false);
  const [state, setState] = useState<CrmState>(() => createEmptyState());
  const [currentUser, setCurrentUser] = useState<TeamMember>(ANONYMOUS_PLACEHOLDER_USER);
  const [denialReason, setDenialReason] = useState<AccessDenialReason | null>(null);
  const [denialMessage, setDenialMessage] = useState<string | null>(null);
  const [deniedEmail, setDeniedEmail] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'info' | 'error' } | null>(null);

  // Hold optional invite token ONLY in JS memory (never localStorage/sessionStorage)
  const pendingInviteTokenRef = useRef<string | null>(readInviteTokenFromUrl());
  const [hasPendingInviteToken, setHasPendingInviteToken] = useState<boolean>(
    Boolean(pendingInviteTokenRef.current)
  );
  const profileUnsubRef = useRef<(() => void) | null>(null);

  const [emailProviderStatus, setEmailProviderStatus] = useState<
    'checking' | 'configured' | 'not_configured'
  >('not_configured');
  const emailProviderConfigured = emailProviderStatus === 'configured';

  const showToast = useCallback((message: string, tone: 'success' | 'info' | 'error' = 'success') => {
    setToast({ message, tone });
  }, []);

  const clearToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  const wipeWorkspaceMemory = useCallback(() => {
    setState(createEmptyState());
    setCurrentUser(ANONYMOUS_PLACEHOLDER_USER);
    if (profileUnsubRef.current) {
      profileUnsubRef.current();
      profileUnsubRef.current = null;
    }
  }, []);

  const writeSecurityAuditLog = useCallback(
    async (params: {
      actorId: string;
      actorName: string;
      action: SecurityAuditEventType | string;
      entityType: string;
      entityId: string;
      entityName: string;
      details: string;
      rawTokenToRedact?: string;
    }) => {
      const logId = makeId('aud');
      const safeDetails = sanitizeAuditDetails(params.details, params.rawTokenToRedact);
      const logRecord: AuditLog = {
        id: logId,
        actorId: params.actorId,
        actorName: params.actorName.slice(0, 120),
        action: params.action.slice(0, 80),
        entityType: params.entityType.slice(0, 60),
        entityId: params.entityId.slice(0, 128),
        entityName: params.entityName.slice(0, 200),
        details: safeDetails,
        createdAt: new Date().toISOString(),
      };
      try {
        await setDoc(doc(db, 'audit_logs', logId), {
          actorId: logRecord.actorId,
          actorName: logRecord.actorName,
          action: logRecord.action,
          entityType: logRecord.entityType,
          entityId: logRecord.entityId,
          entityName: logRecord.entityName,
          details: logRecord.details,
          createdAt: serverTimestamp(),
        });
        setState((prev) => ({
          ...prev,
          auditLogs: [logRecord, ...prev.auditLogs].slice(0, 200),
        }));
      } catch {
        // Non-blocking for denied sessions or users without audit write privileges
      }
    },
    []
  );

  const loadAuthorizedWorkspace = useCallback(
    async (user: User, activeMember: TeamMember) => {
      setLoadingData(true);
      const role = activeMember.role;
      const isAdminRole = role === 'Administrator';
      const isMgmtOrAdminRole = isAdminRole || role === 'Management';
      const canReadOpps =
        isMgmtOrAdminRole ||
        role === 'Business Development Manager' ||
        role === 'Technical Lead' ||
        role === 'Finance';
      const canReadResearch =
        isMgmtOrAdminRole ||
        role === 'Business Development Manager' ||
        role === 'Research Analyst' ||
        role === 'Technical Lead' ||
        role === 'Business Development Executive';
      const canReadProposals =
        isMgmtOrAdminRole ||
        role === 'Business Development Manager' ||
        role === 'Business Development Executive' ||
        role === 'Technical Lead' ||
        role === 'Finance';
      const canReadNegotiations = isMgmtOrAdminRole || role === 'Finance' || role === 'Business Development Manager';
      const canReadContracts = isMgmtOrAdminRole || role === 'Finance';
      const canReadDelivery =
        isMgmtOrAdminRole ||
        role === 'Project Manager' ||
        role === 'Technical Lead' ||
        role === 'Business Development Manager' ||
        role === 'Finance';
      const canReadOutreach = isMgmtOrAdminRole || role === 'Business Development Manager' || role === 'Business Development Executive';
      const canReadMeetings = canReadOutreach || role === 'Technical Lead';

      const safeGetDocs = async (q: ReturnType<typeof query>): Promise<Record<string, unknown>[]> => {
        try {
          const snap = await getDocs(q);
          return snap.docs.map((d) => {
            const normalized = normalizeFirestoreValue(d.data() as Record<string, unknown>) as Record<string, unknown>;
            return { id: d.id, ...normalized };
          });
        } catch {
          return [];
        }
      };

      try {
        const oppQuery = canReadOpps
          ? query(collection(db, 'opportunities'), where('archived', '==', false), limit(100))
          : role === 'Business Development Executive'
            ? query(collection(db, 'opportunities'), where('ownerId', '==', user.uid), where('archived', '==', false), limit(100))
            : role === 'Project Manager'
              ? query(collection(db, 'opportunities'), where('stage', '==', 'Won'), where('archived', '==', false), limit(100))
              : null;

        const outreachQuery =
          isMgmtOrAdminRole || role === 'Business Development Manager'
            ? query(collection(db, 'outreach'), where('archived', '==', false), limit(100))
            : role === 'Business Development Executive'
              ? query(collection(db, 'outreach'), where('ownerId', '==', user.uid), where('archived', '==', false), limit(100))
              : null;

        const meetingQuery =
          isMgmtOrAdminRole || role === 'Business Development Manager' || role === 'Technical Lead'
            ? query(collection(db, 'meetings'), where('archived', '==', false), limit(100))
            : role === 'Business Development Executive'
              ? query(collection(db, 'meetings'), where('ownerId', '==', user.uid), where('archived', '==', false), limit(100))
              : null;

        const taskQuery =
          isMgmtOrAdminRole || role === 'Business Development Manager'
            ? query(collection(db, 'tasks'), where('archived', '==', false), limit(100))
            : query(collection(db, 'tasks'), where('assignedToId', '==', user.uid), where('archived', '==', false), limit(100));

        const allowedDocModules: DocumentModuleType[] = ['company'];
        if (canReadResearch) allowedDocModules.push('research', 'assessment');
        if (canReadOpps) allowedDocModules.push('opportunity');
        if (canReadProposals) allowedDocModules.push('proposal');
        if (isMgmtOrAdminRole || role === 'Business Development Manager') {
          allowedDocModules.push('outreach', 'task');
        }
        if (isMgmtOrAdminRole || role === 'Business Development Manager' || role === 'Technical Lead') {
          allowedDocModules.push('meeting');
        }
        if (canReadDelivery) allowedDocModules.push('handover', 'client');

        const docQueries = isAdminRole
          ? [query(collection(db, 'documents'), limit(250))]
          : isMgmtOrAdminRole
            ? [query(collection(db, 'documents'), where('archived', '==', false), limit(250))]
            : [
                query(
                  collection(db, 'documents'),
                  where('archived', '==', false),
                  where('associatedEntityType', 'in', allowedDocModules.slice(0, 10)),
                  limit(200)
                ),
                query(
                  collection(db, 'documents'),
                  where('archived', '==', false),
                  where('uploadedBy', '==', user.uid),
                  limit(100)
                ),
              ];

        const [
          compDocs,
          contactDocs,
          oppDocs,
          resDocs,
          asmDocs,
          outreachDocs,
          meetingDocs,
          propDocs,
          negDocs,
          contractDocs,
          taskDocs,
          handoverDocs,
          clientDocs,
          teamDocs,
          inviteDocs,
          auditDocs,
          roleCfgSnap,
          docCatSnap,
          ...docResultSets
        ] = await Promise.all([
          safeGetDocs(isAdminRole ? query(collection(db, 'companies'), limit(100)) : query(collection(db, 'companies'), where('archived', '==', false), limit(100))),
          safeGetDocs(isAdminRole ? query(collection(db, 'contacts'), limit(100)) : query(collection(db, 'contacts'), where('archived', '==', false), limit(100))),
          oppQuery ? safeGetDocs(oppQuery) : Promise.resolve([]),
          canReadResearch ? safeGetDocs(query(collection(db, 'research_reports'), where('archived', '==', false), limit(100))) : Promise.resolve([]),
          canReadResearch ? safeGetDocs(query(collection(db, 'assessments'), where('archived', '==', false), limit(100))) : Promise.resolve([]),
          canReadOutreach && outreachQuery ? safeGetDocs(outreachQuery) : Promise.resolve([]),
          canReadMeetings && meetingQuery ? safeGetDocs(meetingQuery) : Promise.resolve([]),
          canReadProposals ? safeGetDocs(query(collection(db, 'proposals'), where('archived', '==', false), limit(100))) : Promise.resolve([]),
          canReadNegotiations ? safeGetDocs(query(collection(db, 'negotiations'), limit(100))) : Promise.resolve([]),
          canReadContracts ? safeGetDocs(query(collection(db, 'contracts'), limit(100))) : Promise.resolve([]),
          safeGetDocs(taskQuery),
          canReadDelivery ? safeGetDocs(query(collection(db, 'handovers'), limit(100))) : Promise.resolve([]),
          canReadDelivery ? safeGetDocs(query(collection(db, 'client_accounts'), limit(100))) : Promise.resolve([]),
          safeGetDocs(isAdminRole ? query(collection(db, 'team_members'), limit(100)) : query(collection(db, 'team_members'), where('active', '==', true), limit(100))),
          isAdminRole ? safeGetDocs(query(collection(db, 'invitations'), limit(100))) : Promise.resolve([]),
          isMgmtOrAdminRole ? safeGetDocs(query(collection(db, 'audit_logs'), limit(150))) : Promise.resolve([]),
          getDoc(doc(db, 'config', 'role_permissions')).catch(() => null),
          getDoc(doc(db, 'config', 'document_categories')).catch(() => null),
          ...docQueries.map((dq) => safeGetDocs(dq)),
        ]);

        const rolePermissionOverrides =
          roleCfgSnap && roleCfgSnap.exists()
            ? ((roleCfgSnap.data().overrides as Partial<Record<UserRole, Partial<PermissionSet>>>) || {})
            : {};

        const rawCategories =
          docCatSnap && docCatSnap.exists() && Array.isArray(docCatSnap.data().categories)
            ? (docCatSnap.data().categories as unknown[])
                .map((c) => String(c || '').trim())
                .filter(Boolean)
            : [];
        const documentCategories =
          rawCategories.length > 0 ? rawCategories : [...INITIAL_DOCUMENT_CATEGORIES];

        const docById = new Map<string, CrmDocument>();
        for (const resultSet of docResultSets) {
          for (const d of resultSet) {
            const id = String(d.id);
            if (!docById.has(id)) {
              docById.set(id, {
                id,
                documentGroupId: String(d.documentGroupId || id),
                fileName: String(d.fileName || 'document'),
                originalFileName: String(d.originalFileName || d.fileName || 'document'),
                fileExtension: (d.fileExtension as DocumentExtension) || 'txt',
                mimeType: String(d.mimeType || 'application/octet-stream'),
                fileSize: Number(d.fileSize || 0),
                storagePath: String(d.storagePath || ''),
                category: String(d.category || 'Other'),
                description: String(d.description || ''),
                tags: Array.isArray(d.tags) ? d.tags.map((t) => String(t)) : [],
                uploadedBy: String(d.uploadedBy || ''),
                uploadedByName: String(d.uploadedByName || 'Team Member'),
                uploadedAt: toIsoString(d.uploadedAt, toIsoString(d.createdAt, new Date().toISOString())),
                updatedAt: toIsoString(d.updatedAt, new Date().toISOString()),
                versionNumber: Number(d.versionNumber || 1),
                parentDocumentId: typeof d.parentDocumentId === 'string' ? d.parentDocumentId : undefined,
                isLatest: d.isLatest !== false,
                associatedEntityType: (d.associatedEntityType as DocumentModuleType) || 'company',
                associatedEntityId: String(d.associatedEntityId || ''),
                associatedEntityLabel: String(d.associatedEntityLabel || ''),
                companyId: typeof d.companyId === 'string' ? d.companyId : undefined,
                associations: Array.isArray(d.associations)
                  ? (d.associations as DocumentAssociation[])
                  : [],
                accessClassification: (d.accessClassification as CrmDocument['accessClassification']) || 'Standard',
                processingStatus: (d.processingStatus as CrmDocument['processingStatus']) || 'Completed',
                processingError: typeof d.processingError === 'string' ? d.processingError : undefined,
                extractedText: typeof d.extractedText === 'string' ? d.extractedText : undefined,
                archived: Boolean(d.archived),
                createdBy: String(d.createdBy || d.uploadedBy || ''),
                createdAt: toIsoString(d.createdAt, new Date().toISOString()),
              });
            }
          }
        }
        const documents = Array.from(docById.values()).sort(
          (a, b) => Date.parse(b.uploadedAt) - Date.parse(a.uploadedAt)
        );

        const teamMembers = teamDocs.map((d) => mapDocToTeamMember(String(d.id), d));
        if (!teamMembers.some((m) => m.uid === activeMember.uid)) {
          teamMembers.unshift(activeMember);
        }

        const invitations = inviteDocs
          .map((d) => mapDocToInvitation(String(d.id), d))
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

        const auditLogs: AuditLog[] = auditDocs
          .map((d) => ({
            id: String(d.id),
            actorId: String(d.actorId || ''),
            actorName: String(d.actorName || ''),
            action: String(d.action || ''),
            entityType: String(d.entityType || ''),
            entityId: String(d.entityId || ''),
            entityName: String(d.entityName || ''),
            details: String(d.details || ''),
            createdAt: toIsoString(d.createdAt, new Date().toISOString()),
          }))
          .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

        setState((prev) => ({
          ...prev,
          teamMembers,
          invitations,
          rolePermissionOverrides,
          companies: compDocs as unknown as Company[],
          contacts: contactDocs as unknown as Contact[],
          opportunities: oppDocs as unknown as Opportunity[],
          researchReports: resDocs as unknown as ResearchReport[],
          assessments: asmDocs as unknown as Assessment[],
          outreach: outreachDocs as unknown as OutreachActivity[],
          meetings: meetingDocs as unknown as DiscoveryMeeting[],
          proposals: propDocs as unknown as Proposal[],
          negotiations: negDocs as unknown as Negotiation[],
          contracts: contractDocs as unknown as Contract[],
          tasks: taskDocs as unknown as CrmTask[],
          handovers: handoverDocs as unknown as ProjectHandover[],
          clientAccounts: clientDocs as unknown as ClientAccount[],
          documents,
          documentCategories,
          auditLogs,
        }));
      } finally {
        setLoadingData(false);
      }
    },
    []
  );

  const denyAndSignOut = useCallback(
    async (
      user: User,
      reason: AccessDenialReason,
      message: string,
      auditDetails: string,
      rawToken?: string
    ) => {
      const email = normalizeEmail(user.email);
      setDeniedEmail(email || null);
      setDenialReason(reason);
      setDenialMessage(message);
      wipeWorkspaceMemory();
      setMode('denied');

      // Log unauthorized access attempt BEFORE signing out so Firestore verifies request.auth.uid
      await writeSecurityAuditLog({
        actorId: user.uid,
        actorName: user.displayName || email || 'Unknown User',
        action: 'UNAUTHORIZED_ACCESS_ATTEMPT',
        entityType: 'SecurityAccess',
        entityId: user.uid,
        entityName: email || 'unverified-account',
        details: auditDetails,
        rawTokenToRedact: rawToken,
      });

      try {
        await signOut(auth);
      } catch {
        // ignore signOut errors
      }
    },
    [wipeWorkspaceMemory, writeSecurityAuditLog]
  );

  const attachLiveProfileGuard = useCallback(
    (user: User) => {
      if (profileUnsubRef.current) {
        profileUnsubRef.current();
      }
      profileUnsubRef.current = onSnapshot(
        doc(db, 'team_members', user.uid),
        (snap) => {
          const data = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
          const decision = evaluateAccountAccess({
            authEmail: user.email,
            emailVerified: Boolean(user.emailVerified),
            memberRecord: data
              ? {
                  role: data.role as UserRole,
                  status: data.status as UserAccountStatus | undefined,
                  active: data.active as boolean | undefined,
                }
              : null,
          });
          if (!decision.allowed) {
            void denyAndSignOut(
              user,
              decision.reason,
              decision.message,
              `Live session revoked or suspended (${decision.reason}).`
            );
            return;
          }
          if (data) {
            const liveMember = mapDocToTeamMember(snap.id, data);
            setCurrentUser((prev) => {
              if (prev.role !== liveMember.role) {
                // Immediately refresh role-scoped data when role changes
                void loadAuthorizedWorkspace(user, liveMember);
              }
              return liveMember;
            });
          }
        },
        () => {
          // If reading own profile becomes denied, fail closed immediately
          void denyAndSignOut(
            user,
            'revoked',
            'Your workspace permissions changed or could not be verified.',
            'Live profile listener denied; session closed fail-closed.'
          );
        }
      );
    },
    [denyAndSignOut, loadAuthorizedWorkspace]
  );

  // Strict Invitation-Only Firebase Auth Listener
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);

      if (!user) {
        wipeWorkspaceMemory();
        setMode((prev) => (prev === 'denied' ? 'denied' : 'unauthenticated'));
        setAuthReady(true);
        return;
      }

      setMode('loading');
      setDenialReason(null);
      setDenialMessage(null);
      const email = normalizeEmail(user.email);
      const rawToken = pendingInviteTokenRef.current;

      try {
        // Check existing team_members/{uid} record first
        const memberRef = doc(db, 'team_members', user.uid);
        let memberSnap = null;
        try {
          memberSnap = await getDoc(memberRef);
        } catch {
          memberSnap = null;
        }
        const existingMemberData =
          memberSnap && memberSnap.exists() ? (memberSnap.data() as Record<string, unknown>) : null;

        // Branch A: User opened an invitation link (?invite=<token>)
        if (rawToken && !existingMemberData) {
          if (!user.emailVerified) {
            await denyAndSignOut(
              user,
              'email_unverified',
              'Your Google account email must be verified before accepting an invitation.',
              'Unverified Google account attempted invitation acceptance.',
              rawToken
            );
            setAuthReady(true);
            return;
          }

          if (!isValidTokenFormat(rawToken)) {
            pendingInviteTokenRef.current = null;
            setHasPendingInviteToken(false);
            clearInviteTokenFromUrl();
            await denyAndSignOut(
              user,
              'not_invited',
              'This invitation link is malformed or invalid.',
              'Malformed invitation token submitted.',
              rawToken
            );
            setAuthReady(true);
            return;
          }

          const tokenHash = await hashInvitationToken(rawToken);
          const inviteRef = doc(db, 'invitations', tokenHash);
          let inviteSnap;
          try {
            inviteSnap = await getDoc(inviteRef);
          } catch {
            // Firestore denied read -> wrong email OR invalid/non-existent token
            pendingInviteTokenRef.current = null;
            setHasPendingInviteToken(false);
            clearInviteTokenFromUrl();
            await denyAndSignOut(
              user,
              'not_invited',
              'This invitation is invalid, unavailable, or was issued for a different Google email address.',
              'Invitation lookup denied (mismatched email or unknown token hash).',
              rawToken
            );
            setAuthReady(true);
            return;
          }

          if (!inviteSnap.exists()) {
            pendingInviteTokenRef.current = null;
            setHasPendingInviteToken(false);
            clearInviteTokenFromUrl();
            await denyAndSignOut(
              user,
              'not_invited',
              'This invitation link is no longer valid.',
              'Invitation token hash not found.',
              rawToken
            );
            setAuthReady(true);
            return;
          }

          const inviteData = inviteSnap.data() as Record<string, unknown>;
          const inviteRecord = mapDocToInvitation(inviteSnap.id, inviteData);
          const validation = evaluateInvitationAcceptance({
            invitation: inviteRecord,
            authEmail: user.email,
            emailVerified: Boolean(user.emailVerified),
            existingMember: null,
          });

          if (!validation.allowed) {
            pendingInviteTokenRef.current = null;
            setHasPendingInviteToken(false);
            clearInviteTokenFromUrl();
            await denyAndSignOut(
              user,
              'not_invited',
              validation.message,
              `Invitation rejected (${validation.code}) for ${email}.`,
              rawToken
            );
            setAuthReady(true);
            return;
          }

          // Execute atomic batch: mark invitation Accepted + create Active team_members/{uid} + private PII + audit log
          const nowIso = new Date().toISOString();
          const fullName = inviteRecord.fullName || user.displayName || email.split('@')[0];
          const audId = makeId('aud');
          const batch = writeBatch(db);
          batch.update(inviteRef, {
            status: 'Accepted',
            acceptedAt: serverTimestamp(),
            acceptedByUid: user.uid,
            updatedAt: serverTimestamp(),
          });
          batch.set(memberRef, {
            uid: user.uid,
            emailNormalized: email,
            fullName,
            title: inviteRecord.title || inviteRecord.role,
            department: inviteRecord.department || 'Business Development',
            role: inviteRecord.role,
            initials: initialsOf(fullName),
            status: 'Active',
            active: true,
            invitedBy: inviteRecord.invitedBy,
            invitationHash: tokenHash,
            acceptedAt: nowIso,
            lastLoginAt: nowIso,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'users', user.uid, 'private', 'info'), {
            uid: user.uid,
            email,
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'audit_logs', audId), {
            actorId: user.uid,
            actorName: fullName,
            action: 'INVITATION_ACCEPTED',
            entityType: 'Invitation',
            entityId: tokenHash,
            entityName: email,
            details: `Accepted invitation and activated ${inviteRecord.role} account.`,
            createdAt: serverTimestamp(),
          });
          await batch.commit();

          pendingInviteTokenRef.current = null;
          setHasPendingInviteToken(false);
          clearInviteTokenFromUrl();

          const activatedMember: TeamMember = {
            id: user.uid,
            uid: user.uid,
            email,
            emailNormalized: email,
            fullName,
            title: inviteRecord.title || inviteRecord.role,
            department: inviteRecord.department || 'Business Development',
            role: inviteRecord.role,
            initials: initialsOf(fullName),
            status: 'Active',
            active: true,
            invitedBy: inviteRecord.invitedBy,
            invitationHash: tokenHash,
            acceptedAt: nowIso,
            lastLoginAt: nowIso,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          setCurrentUser(activatedMember);
          setMode('authorized');
          attachLiveProfileGuard(user);
          await loadAuthorizedWorkspace(user, activatedMember);
          showToast(`Welcome to RanFurly CRM, ${fullName}`);
          setAuthReady(true);
          return;
        }

        // Clear any leftover invite query param once an existing account signs in
        if (rawToken) {
          pendingInviteTokenRef.current = null;
          setHasPendingInviteToken(false);
          clearInviteTokenFromUrl();
        }

        // Branch B: Existing profile OR bootstrapped administrator check
        const access = evaluateAccountAccess({
          authEmail: user.email,
          emailVerified: Boolean(user.emailVerified),
          memberRecord: existingMemberData
            ? {
                role: existingMemberData.role as UserRole,
                status: existingMemberData.status as UserAccountStatus | undefined,
                active: existingMemberData.active as boolean | undefined,
              }
            : null,
        });

        if (!access.allowed || !access.effectiveRole) {
          await denyAndSignOut(
            user,
            access.reason,
            access.message,
            `Denied CRM access (${access.reason}) for ${email || 'unknown email'}.`
          );
          setAuthReady(true);
          return;
        }

        // Authorized! Ensure bootstrapped admin has a persisted active profile document
        const nowIso = new Date().toISOString();
        let activeMember: TeamMember;
        if (existingMemberData) {
          activeMember = mapDocToTeamMember(user.uid, existingMemberData);
          void updateDoc(memberRef, {
            lastLoginAt: nowIso,
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        } else {
          // Only reachable by verified bootstrapped admin
          const fullName = user.displayName || 'RanFurly Administrator';
          activeMember = {
            id: user.uid,
            uid: user.uid,
            email,
            emailNormalized: email,
            fullName,
            title: 'Managing Director',
            department: 'Executive',
            role: 'Administrator',
            initials: initialsOf(fullName),
            status: 'Active',
            active: true,
            acceptedAt: nowIso,
            lastLoginAt: nowIso,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          await setDoc(memberRef, {
            uid: user.uid,
            emailNormalized: email,
            fullName,
            title: activeMember.title,
            department: activeMember.department,
            role: 'Administrator',
            initials: activeMember.initials,
            status: 'Active',
            active: true,
            acceptedAt: nowIso,
            lastLoginAt: nowIso,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await setDoc(
            doc(db, 'users', user.uid, 'private', 'info'),
            { uid: user.uid, email, updatedAt: serverTimestamp() },
            { merge: true }
          );
        }

        setCurrentUser(activeMember);
        setMode('authorized');
        attachLiveProfileGuard(user);
        await loadAuthorizedWorkspace(user, activeMember);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to verify authorization.';
        await denyAndSignOut(
          user,
          'not_invited',
          'Authorization could not be verified. Contact your RanFurly administrator.',
          `Authorization error: ${msg.slice(0, 200)}`
        );
      } finally {
        setAuthReady(true);
      }
    });

    return () => {
      unsub();
      if (profileUnsubRef.current) {
        profileUnsubRef.current();
        profileUnsubRef.current = null;
      }
    };
  }, [attachLiveProfileGuard, denyAndSignOut, loadAuthorizedWorkspace, showToast, wipeWorkspaceMemory]);

  const permissions = useMemo(
    () => resolveRolePermissions(currentUser.role, state.rolePermissionOverrides),
    [currentUser.role, state.rolePermissionOverrides]
  );

  // Best-effort Firestore write when authorized
  const persistDoc = useCallback(
    async (collectionName: string, docId: string, data: Record<string, unknown>, isCreate: boolean) => {
      if (mode !== 'authorized' || !firebaseUser) return;
      const sanitized: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(data)) {
        if (k === 'id' || v === undefined) continue;
        sanitized[k] = v;
      }
      sanitized.createdBy = isCreate ? firebaseUser.uid : sanitized.createdBy || firebaseUser.uid;
      sanitized.updatedAt = serverTimestamp();
      if (isCreate) sanitized.createdAt = serverTimestamp();
      try {
        await setDoc(doc(db, collectionName, docId), sanitized, { merge: !isCreate });
      } catch (err) {
        showToast('Permission denied or validation failed when saving record.', 'error');
        try {
          handleFirestoreError(err, isCreate ? OperationType.CREATE : OperationType.UPDATE, `${collectionName}/${docId}`);
        } catch {
          // structured error already logged
        }
      }
    },
    [mode, firebaseUser, showToast]
  );

  const appendAudit = useCallback(
    (action: string, entityType: string, entityId: string, entityName: string, details: string) => {
      if (mode !== 'authorized' || !firebaseUser) return;
      void writeSecurityAuditLog({
        actorId: firebaseUser.uid,
        actorName: currentUser.fullName,
        action,
        entityType,
        entityId,
        entityName,
        details,
      });
    },
    [mode, firebaseUser, currentUser.fullName, writeSecurityAuditLog]
  );

  const signInGoogle = useCallback(async () => {
    try {
      setDenialReason(null);
      setDenialMessage(null);
      setDeniedEmail(null);
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to complete sign-in.';
      showToast(msg, 'error');
    }
  }, [showToast]);

  const signOutWorkspace = useCallback(async () => {
    wipeWorkspaceMemory();
    setDenialReason(null);
    setDenialMessage(null);
    setDeniedEmail(null);
    try {
      await signOut(auth);
    } catch {
      // ignore
    }
    setMode('unauthenticated');
  }, [wipeWorkspaceMemory]);

  const refreshWorkspaceData = useCallback(async () => {
    if (mode !== 'authorized' || !firebaseUser) return;
    await loadAuthorizedWorkspace(firebaseUser, currentUser);
  }, [mode, firebaseUser, currentUser, loadAuthorizedWorkspace]);

  const refreshEmailProviderStatus = useCallback(async () => {
    if (mode !== 'authorized' || !firebaseUser || currentUser.role !== 'Administrator') {
      setEmailProviderStatus('not_configured');
      return;
    }
    setEmailProviderStatus('checking');
    try {
      const idToken = await firebaseUser.getIdToken();
      const resp = await fetch('/api/email-status', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      });
      if (!resp.ok) {
        setEmailProviderStatus('not_configured');
        return;
      }
      const data = (await resp.json()) as { configured?: boolean };
      setEmailProviderStatus(data.configured ? 'configured' : 'not_configured');
    } catch {
      setEmailProviderStatus('not_configured');
    }
  }, [mode, firebaseUser, currentUser.role]);

  useEffect(() => {
    if (mode === 'authorized' && firebaseUser && currentUser.role === 'Administrator') {
      void refreshEmailProviderStatus();
    } else {
      setEmailProviderStatus('not_configured');
    }
  }, [mode, firebaseUser, currentUser.role, refreshEmailProviderStatus]);

  const dispatchInvitationEmail = useCallback(
    async (params: {
      rawToken: string;
      tokenHash: string;
      recipientEmail: string;
      recipientName: string;
      role: UserRole;
      department: string;
    }): Promise<{ status: 'sent' | 'failed' | 'not_configured'; error?: string }> => {
      if (!firebaseUser) {
        return { status: 'not_configured' };
      }
      try {
        const idToken = await firebaseUser.getIdToken();
        const resp = await fetch('/api/send-invitation-email', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${idToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(params),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          status?: 'sent' | 'failed' | 'not_configured';
          error?: string;
        };
        if (resp.ok && data.ok && data.status === 'sent') {
          setEmailProviderStatus('configured');
          return { status: 'sent' };
        }
        if (resp.status === 503 || data.status === 'not_configured') {
          setEmailProviderStatus('not_configured');
          return { status: 'not_configured', error: data.error };
        }
        return {
          status: 'failed',
          error: data.error || `Email delivery failed (HTTP ${resp.status}).`,
        };
      } catch {
        return {
          status: 'failed',
          error: 'Could not reach the email delivery endpoint. Share the link manually.',
        };
      }
    },
    [firebaseUser]
  );

  // ---- Administrator Invitation & Lifecycle Management ----
  const createInvitation = useCallback(
    async (input: CreateInvitationInput): Promise<IssuedInvitationResult> => {
      if (!firebaseUser || currentUser.role !== 'Administrator') {
        throw new Error('Only Administrators can create team invitations.');
      }
      const emailNormalized = normalizeEmail(input.email);
      if (!isValidEmailFormat(emailNormalized)) {
        throw new Error('Enter a valid work email address.');
      }
      const fullName = input.fullName.trim();
      if (!fullName) {
        throw new Error('Full name is required.');
      }
      const expDate = new Date(input.expiresAt.length === 10 ? `${input.expiresAt}T23:59:59.000Z` : input.expiresAt);
      if (Number.isNaN(expDate.getTime()) || expDate.getTime() <= Date.now()) {
        throw new Error('Invitation expiry date must be in the future.');
      }

      const rawToken = generateInvitationToken();
      const tokenHash = await hashInvitationToken(rawToken);
      const nowIso = new Date().toISOString();
      const department = input.department.trim() || 'Business Development';
      const title = (input.title || '').trim();

      const payload: Record<string, unknown> = {
        tokenHash,
        fullName,
        emailNormalized,
        role: input.role,
        department,
        title,
        status: 'Pending',
        invitedBy: firebaseUser.uid,
        invitedByName: currentUser.fullName,
        expiresAt: Timestamp.fromDate(expDate),
        resentCount: 0,
        lastSentAt: serverTimestamp(),
        emailDeliveryStatus: 'not_configured',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'invitations', tokenHash), payload);

      const emailResult = await dispatchInvitationEmail({
        rawToken,
        tokenHash,
        recipientEmail: emailNormalized,
        recipientName: fullName,
        role: input.role,
        department,
      });

      if (emailResult.status !== 'not_configured') {
        await updateDoc(doc(db, 'invitations', tokenHash), {
          emailDeliveryStatus: emailResult.status,
          lastSentAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      const invitation: InvitationRecord = {
        id: tokenHash,
        tokenHash,
        fullName,
        emailNormalized,
        role: input.role,
        department,
        title,
        status: 'Pending',
        invitedBy: firebaseUser.uid,
        invitedByName: currentUser.fullName,
        expiresAt: expDate.toISOString(),
        resentCount: 0,
        lastSentAt: nowIso,
        emailDeliveryStatus: emailResult.status,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setState((prev) => ({
        ...prev,
        invitations: [invitation, ...(prev.invitations || [])],
      }));

      const deliveryDetail =
        emailResult.status === 'sent'
          ? 'Invitation email sent automatically via Resend.'
          : emailResult.status === 'failed'
          ? `Automated email failed (${emailResult.error || 'unknown error'}); manual link copy required.`
          : 'Email provider not configured; manual link copy required.';

      await writeSecurityAuditLog({
        actorId: firebaseUser.uid,
        actorName: currentUser.fullName,
        action: 'INVITATION_CREATED',
        entityType: 'Invitation',
        entityId: tokenHash,
        entityName: emailNormalized,
        details: `Created ${input.role} invitation expiring ${expDate.toISOString().slice(0, 10)}. ${deliveryDetail}`,
        rawTokenToRedact: rawToken,
      });

      const inviteLink = buildInvitationLink(rawToken, window.location.origin);
      if (emailResult.status === 'sent') {
        showToast(`Invitation email sent to ${emailNormalized}.`);
      } else if (emailResult.status === 'failed') {
        showToast('Invitation saved, but email delivery failed. Copy the link manually.', 'error');
      } else {
        showToast('Invitation created. Copy the secure link to share with the invitee.');
      }
      return {
        invitation,
        inviteLink,
        emailConfigured: emailResult.status !== 'not_configured',
        emailStatus: emailResult.status,
        emailError: emailResult.error,
      };
    },
    [firebaseUser, currentUser, dispatchInvitationEmail, writeSecurityAuditLog, showToast]
  );

  const resendInvitation = useCallback(
    async (invitationId: string, newExpiresAt?: string): Promise<IssuedInvitationResult> => {
      if (!firebaseUser || currentUser.role !== 'Administrator') {
        throw new Error('Only Administrators can resend invitations.');
      }
      const existing = (state.invitations || []).find((i) => i.id === invitationId);
      if (!existing) {
        throw new Error('Invitation record not found.');
      }
      if (existing.status === 'Accepted') {
        throw new Error('Accepted invitations cannot be resent.');
      }

      // Because raw tokens are NEVER stored in Firestore, resending safely revokes the prior
      // hashed token and issues a brand-new 256-bit single-use token.
      const expDate = newExpiresAt
        ? new Date(newExpiresAt.length === 10 ? `${newExpiresAt}T23:59:59.000Z` : newExpiresAt)
        : new Date(Date.now() + 7 * 86_400_000);
      const rawToken = generateInvitationToken();
      const newHash = await hashInvitationToken(rawToken);
      const nowIso = new Date().toISOString();
      const nextCount = (existing.resentCount || 0) + 1;

      const batch = writeBatch(db);
      if (existing.status === 'Pending' || existing.status === 'Expired') {
        batch.update(doc(db, 'invitations', existing.id), {
          status: 'Revoked',
          revokedAt: serverTimestamp(),
          revokedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'invitations', newHash), {
        tokenHash: newHash,
        fullName: existing.fullName,
        emailNormalized: existing.emailNormalized,
        role: existing.role,
        department: existing.department,
        title: existing.title || '',
        status: 'Pending',
        invitedBy: firebaseUser.uid,
        invitedByName: currentUser.fullName,
        expiresAt: Timestamp.fromDate(expDate),
        resentCount: nextCount,
        lastSentAt: serverTimestamp(),
        emailDeliveryStatus: 'not_configured',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      const emailResult = await dispatchInvitationEmail({
        rawToken,
        tokenHash: newHash,
        recipientEmail: existing.emailNormalized,
        recipientName: existing.fullName,
        role: existing.role,
        department: existing.department,
      });

      if (emailResult.status !== 'not_configured') {
        await updateDoc(doc(db, 'invitations', newHash), {
          emailDeliveryStatus: emailResult.status,
          lastSentAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      const freshInvite: InvitationRecord = {
        ...existing,
        id: newHash,
        tokenHash: newHash,
        status: 'Pending',
        expiresAt: expDate.toISOString(),
        resentCount: nextCount,
        lastSentAt: nowIso,
        revokedAt: undefined,
        revokedBy: undefined,
        emailDeliveryStatus: emailResult.status,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setState((prev) => ({
        ...prev,
        invitations: [
          freshInvite,
          ...(prev.invitations || []).map((i) =>
            i.id === existing.id ? { ...i, status: 'Revoked' as const, revokedAt: nowIso } : i
          ),
        ],
      }));

      const deliveryDetail =
        emailResult.status === 'sent'
          ? 'Fresh invitation email sent automatically via Resend.'
          : emailResult.status === 'failed'
          ? `Automated email failed (${emailResult.error || 'unknown error'}); manual link copy required.`
          : 'Email provider not configured.';

      await writeSecurityAuditLog({
        actorId: firebaseUser.uid,
        actorName: currentUser.fullName,
        action: 'INVITATION_RESENT',
        entityType: 'Invitation',
        entityId: newHash,
        entityName: existing.emailNormalized,
        details: `Rotated token and issued fresh link (resend #${nextCount}). ${deliveryDetail}`,
        rawTokenToRedact: rawToken,
      });

      const inviteLink = buildInvitationLink(rawToken, window.location.origin);
      if (emailResult.status === 'sent') {
        showToast(`Fresh invitation email sent to ${existing.emailNormalized}.`);
      } else if (emailResult.status === 'failed') {
        showToast('Token rotated, but email delivery failed. Copy the link manually.', 'error');
      } else {
        showToast('Previous token revoked and new invitation link generated.');
      }
      return {
        invitation: freshInvite,
        inviteLink,
        emailConfigured: emailResult.status !== 'not_configured',
        emailStatus: emailResult.status,
        emailError: emailResult.error,
      };
    },
    [firebaseUser, currentUser, state.invitations, dispatchInvitationEmail, writeSecurityAuditLog, showToast]
  );

  const revokeInvitation = useCallback(
    async (invitationId: string) => {
      if (!firebaseUser || currentUser.role !== 'Administrator') return;
      const existing = (state.invitations || []).find((i) => i.id === invitationId);
      if (!existing) return;
      const nowIso = new Date().toISOString();
      await updateDoc(doc(db, 'invitations', invitationId), {
        status: 'Revoked',
        revokedAt: serverTimestamp(),
        revokedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      });
      setState((prev) => ({
        ...prev,
        invitations: (prev.invitations || []).map((i) =>
          i.id === invitationId ? { ...i, status: 'Revoked', revokedAt: nowIso, revokedBy: firebaseUser.uid } : i
        ),
      }));
      await writeSecurityAuditLog({
        actorId: firebaseUser.uid,
        actorName: currentUser.fullName,
        action: 'INVITATION_REVOKED',
        entityType: 'Invitation',
        entityId: invitationId,
        entityName: existing.emailNormalized,
        details: `Revoked ${existing.role} invitation.`,
      });
      showToast(`Revoked invitation for ${existing.emailNormalized}`, 'info');
    },
    [firebaseUser, currentUser, state.invitations, writeSecurityAuditLog, showToast]
  );

  const updateTeamMemberRole = useCallback(
    async (memberId: string, role: UserRole) => {
      if (!firebaseUser || currentUser.role !== 'Administrator') return;
      const member = state.teamMembers.find((m) => m.id === memberId);
      if (!member) return;
      const prevRole = member.role;
      const nowIso = new Date().toISOString();
      await updateDoc(doc(db, 'team_members', memberId), {
        role,
        updatedAt: serverTimestamp(),
      });
      setState((prev) => ({
        ...prev,
        teamMembers: prev.teamMembers.map((m) => (m.id === memberId ? { ...m, role, updatedAt: nowIso } : m)),
      }));
      await writeSecurityAuditLog({
        actorId: firebaseUser.uid,
        actorName: currentUser.fullName,
        action: 'ROLE_CHANGED',
        entityType: 'TeamMember',
        entityId: memberId,
        entityName: member.fullName,
        details: `Role changed from ${prevRole} to ${role}.`,
      });
      showToast(`Updated ${member.fullName} to ${role}`);
    },
    [firebaseUser, currentUser, state.teamMembers, writeSecurityAuditLog, showToast]
  );

  const suspendTeamMember = useCallback(
    async (memberId: string) => {
      if (!firebaseUser || currentUser.role !== 'Administrator') return;
      if (memberId === firebaseUser.uid) {
        showToast('You cannot suspend your own active administrator session.', 'error');
        return;
      }
      const member = state.teamMembers.find((m) => m.id === memberId);
      if (!member) return;
      const nowIso = new Date().toISOString();
      const batch = writeBatch(db);
      batch.update(doc(db, 'team_members', memberId), {
        status: 'Suspended',
        active: false,
        suspendedAt: nowIso,
        updatedAt: serverTimestamp(),
      });
      batch.delete(doc(db, 'admins', memberId));
      await batch.commit().catch(async () => {
        await updateDoc(doc(db, 'team_members', memberId), {
          status: 'Suspended',
          active: false,
          suspendedAt: nowIso,
          updatedAt: serverTimestamp(),
        });
      });
      setState((prev) => ({
        ...prev,
        teamMembers: prev.teamMembers.map((m) =>
          m.id === memberId ? { ...m, status: 'Suspended', active: false, suspendedAt: nowIso, updatedAt: nowIso } : m
        ),
      }));
      await writeSecurityAuditLog({
        actorId: firebaseUser.uid,
        actorName: currentUser.fullName,
        action: 'USER_SUSPENDED',
        entityType: 'TeamMember',
        entityId: memberId,
        entityName: member.fullName,
        details: 'Account suspended; live Firestore rules and listener block access immediately.',
      });
      showToast(`Suspended ${member.fullName}`, 'info');
    },
    [firebaseUser, currentUser, state.teamMembers, writeSecurityAuditLog, showToast]
  );

  const reactivateTeamMember = useCallback(
    async (memberId: string) => {
      if (!firebaseUser || currentUser.role !== 'Administrator') return;
      const member = state.teamMembers.find((m) => m.id === memberId);
      if (!member) return;
      const nowIso = new Date().toISOString();
      await updateDoc(doc(db, 'team_members', memberId), {
        status: 'Active',
        active: true,
        updatedAt: serverTimestamp(),
      });
      setState((prev) => ({
        ...prev,
        teamMembers: prev.teamMembers.map((m) =>
          m.id === memberId ? { ...m, status: 'Active', active: true, updatedAt: nowIso } : m
        ),
      }));
      await writeSecurityAuditLog({
        actorId: firebaseUser.uid,
        actorName: currentUser.fullName,
        action: 'USER_REACTIVATED',
        entityType: 'TeamMember',
        entityId: memberId,
        entityName: member.fullName,
        details: `Reactivated account with role ${member.role}.`,
      });
      showToast(`Reactivated ${member.fullName}`);
    },
    [firebaseUser, currentUser, state.teamMembers, writeSecurityAuditLog, showToast]
  );

  const revokeTeamMember = useCallback(
    async (memberId: string) => {
      if (!firebaseUser || currentUser.role !== 'Administrator') return;
      if (memberId === firebaseUser.uid) {
        showToast('You cannot revoke your own active administrator account.', 'error');
        return;
      }
      const member = state.teamMembers.find((m) => m.id === memberId);
      if (!member) return;
      const nowIso = new Date().toISOString();
      const batch = writeBatch(db);
      batch.update(doc(db, 'team_members', memberId), {
        status: 'Revoked',
        active: false,
        revokedAt: nowIso,
        updatedAt: serverTimestamp(),
      });
      batch.delete(doc(db, 'admins', memberId));
      await batch.commit().catch(async () => {
        await updateDoc(doc(db, 'team_members', memberId), {
          status: 'Revoked',
          active: false,
          revokedAt: nowIso,
          updatedAt: serverTimestamp(),
        });
      });
      setState((prev) => ({
        ...prev,
        teamMembers: prev.teamMembers.map((m) =>
          m.id === memberId ? { ...m, status: 'Revoked', active: false, revokedAt: nowIso, updatedAt: nowIso } : m
        ),
      }));
      await writeSecurityAuditLog({
        actorId: firebaseUser.uid,
        actorName: currentUser.fullName,
        action: 'USER_REVOKED',
        entityType: 'TeamMember',
        entityId: memberId,
        entityName: member.fullName,
        details: 'Account access permanently revoked by administrator.',
      });
      showToast(`Revoked access for ${member.fullName}`, 'info');
    },
    [firebaseUser, currentUser, state.teamMembers, writeSecurityAuditLog, showToast]
  );

  const approveLegacyMember = useCallback(
    async (memberId: string, role: UserRole) => {
      if (!firebaseUser || currentUser.role !== 'Administrator') return;
      const member = state.teamMembers.find((m) => m.id === memberId);
      if (!member) return;
      const nowIso = new Date().toISOString();
      await updateDoc(doc(db, 'team_members', memberId), {
        role,
        status: 'Active',
        active: true,
        acceptedAt: member.acceptedAt || nowIso,
        updatedAt: serverTimestamp(),
      });
      setState((prev) => ({
        ...prev,
        teamMembers: prev.teamMembers.map((m) =>
          m.id === memberId
            ? { ...m, role, status: 'Active', active: true, acceptedAt: m.acceptedAt || nowIso, updatedAt: nowIso }
            : m
        ),
      }));
      await writeSecurityAuditLog({
        actorId: firebaseUser.uid,
        actorName: currentUser.fullName,
        action: 'MIGRATION_USER_APPROVED',
        entityType: 'TeamMember',
        entityId: memberId,
        entityName: member.fullName,
        details: `Explicitly approved legacy account with role ${role}.`,
      });
      showToast(`Approved ${member.fullName} (${role})`);
    },
    [firebaseUser, currentUser, state.teamMembers, writeSecurityAuditLog, showToast]
  );

  const updateRolePermission = useCallback(
    async (role: UserRole, key: keyof PermissionSet, value: boolean) => {
      if (!firebaseUser || currentUser.role !== 'Administrator') return;
      if (key === 'manageTeamAndConfig' && role !== 'Administrator') {
        showToast('System Administration permission is locked strictly to Administrators.', 'error');
        return;
      }
      const nextOverrides: Partial<Record<UserRole, Partial<PermissionSet>>> = {
        ...(state.rolePermissionOverrides || {}),
        [role]: {
          ...((state.rolePermissionOverrides || {})[role] || {}),
          [key]: value,
        },
      };
      await setDoc(
        doc(db, 'config', 'role_permissions'),
        {
          configKey: 'role_permissions',
          overrides: nextOverrides,
          updatedBy: firebaseUser.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setState((prev) => ({ ...prev, rolePermissionOverrides: nextOverrides }));
      await writeSecurityAuditLog({
        actorId: firebaseUser.uid,
        actorName: currentUser.fullName,
        action: 'PERMISSIONS_UPDATED',
        entityType: 'RoleConfig',
        entityId: role,
        entityName: role,
        details: `Set ${key} = ${value} for role ${role}.`,
      });
      showToast(`Updated ${role} permission`);
    },
    [firebaseUser, currentUser, state.rolePermissionOverrides, writeSecurityAuditLog, showToast]
  );

  const syncSeedToFirestore = useCallback(async () => {
    if (!firebaseUser || currentUser.role !== 'Administrator') {
      showToast('Only Administrators can initialize sample records.', 'error');
      return;
    }
    try {
      const flagRef = doc(db, 'config', 'seed_meta');
      const flagSnap = await getDoc(flagRef);
      if (flagSnap.exists()) {
        showToast('Sample dataset was already initialized in Firestore.', 'info');
        return;
      }
      const batch = writeBatch(db);
      const seed = createSeedState();
      for (const comp of seed.companies.slice(0, 4)) {
        const { id, ...rest } = comp;
        batch.set(doc(db, 'companies', id), {
          ...rest,
          accountOwnerId: firebaseUser.uid,
          createdBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const opp of seed.opportunities.slice(0, 4)) {
        const { id, ...rest } = opp;
        batch.set(doc(db, 'opportunities', id), {
          ...rest,
          ownerId: firebaseUser.uid,
          technicalOwnerId: firebaseUser.uid,
          createdBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      batch.set(flagRef, {
        configKey: 'seed_meta',
        seeded: true,
        updatedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await loadAuthorizedWorkspace(firebaseUser, currentUser);
      showToast('Synced initial dataset to Cloud Firestore');
    } catch (err) {
      showToast('Firestore sync denied by security rules.', 'error');
      try {
        handleFirestoreError(err, OperationType.WRITE, 'config/seed_meta');
      } catch {
        // logged
      }
    }
  }, [firebaseUser, currentUser, loadAuthorizedWorkspace, showToast]);

  // ---- CRM CRUD Implementations ----
  const addCompany: CrmContextValue['addCompany'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      const record: Company = {
        ...input,
        id: makeId('comp'),
        companyCode: `RF-ACC-${1001 + state.companies.length}`,
        domainNormalized: normalizeDomain(input.website),
        archived: false,
        createdBy: currentUser.uid,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({ ...prev, companies: [record, ...prev.companies] }));
      appendAudit('Prospect Created', 'Company', record.id, record.name, `Added ${record.industry} account in ${record.country}.`);
      void persistDoc('companies', record.id, record as unknown as Record<string, unknown>, true);
      showToast(`Created ${record.name}`);
      return record;
    },
    [state.companies.length, currentUser.uid, appendAudit, persistDoc, showToast]
  );

  const updateCompany = useCallback(
    (id: string, patch: Partial<Company>) => {
      const now = new Date().toISOString();
      let updated: Company | undefined;
      setState((prev) => ({
        ...prev,
        companies: prev.companies.map((c) => {
          if (c.id !== id) return c;
          updated = {
            ...c,
            ...patch,
            domainNormalized: patch.website !== undefined ? normalizeDomain(patch.website) : c.domainNormalized,
            updatedAt: now,
          };
          return updated;
        }),
      }));
      if (updated) {
        appendAudit('Company Updated', 'Company', id, updated.name, 'Updated account record fields.');
        void persistDoc('companies', id, updated as unknown as Record<string, unknown>, false);
      }
      showToast('Company record updated');
    },
    [appendAudit, persistDoc, showToast]
  );

  const archiveCompany = useCallback(
    (id: string) => {
      const target = state.companies.find((c) => c.id === id);
      if (!target) return;
      updateCompany(id, { archived: true });
      appendAudit('Company Archived', 'Company', id, target.name, 'Soft-archived account preserving historical records.');
      showToast(`Archived ${target.name}`, 'info');
    },
    [state.companies, updateCompany, appendAudit, showToast]
  );

  const importCompanies = useCallback(
    (rows: Partial<Company>[]) => {
      const now = new Date().toISOString();
      let added = 0;
      const newRecords: Company[] = [];
      for (const row of rows) {
        if (!row.name?.trim()) continue;
        const record: Company = {
          id: makeId('comp'),
          companyCode: `RF-ACC-${1001 + state.companies.length + added}`,
          name: row.name.trim(),
          website: row.website?.trim() || '',
          domainNormalized: normalizeDomain(row.website || ''),
          industry: row.industry?.trim() || 'Technology',
          subIndustry: row.subIndustry?.trim() || '',
          country: row.country?.trim() || 'United States',
          city: row.city?.trim() || '',
          operatingRegions: row.operatingRegions || [row.country?.trim() || 'North America'],
          companySize: row.companySize || 'Mid-Market',
          employeeCount: Number(row.employeeCount) || 100,
          parentOrg: '',
          subsidiaries: '',
          businessDescription: row.businessDescription || '',
          businessModel: row.businessModel || '',
          linkedIn: row.linkedIn || '',
          socialProfiles: '',
          researchStatus: 'Not Started',
          relationshipStatus: 'Prospect',
          accountOwnerId: currentUser.uid,
          notes: row.notes || 'Imported via CSV',
          isClient: false,
          archived: false,
          createdBy: currentUser.uid,
          createdAt: now,
          updatedAt: now,
        };
        newRecords.push(record);
        void persistDoc('companies', record.id, record as unknown as Record<string, unknown>, true);
        added++;
      }
      if (newRecords.length > 0) {
        setState((prev) => ({ ...prev, companies: [...newRecords, ...prev.companies] }));
        appendAudit('CSV Import', 'Company', 'batch', `${newRecords.length} Companies`, `Imported ${newRecords.length} prospects from CSV.`);
        showToast(`Imported ${newRecords.length} companies from CSV`);
      }
      return added;
    },
    [state.companies.length, currentUser.uid, appendAudit, persistDoc, showToast]
  );

  const addContact: CrmContextValue['addContact'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      const record: Contact = { ...input, id: makeId('cnt'), archived: false, createdBy: currentUser.uid, createdAt: now, updatedAt: now };
      setState((prev) => ({ ...prev, contacts: [record, ...prev.contacts] }));
      appendAudit('Contact Added', 'Contact', record.id, record.fullName, `Mapped as ${record.decisionRole} (${record.influenceLevel} influence).`);
      void persistDoc('contacts', record.id, record as unknown as Record<string, unknown>, true);
      showToast(`Added contact ${record.fullName}`);
      return record;
    },
    [currentUser.uid, appendAudit, persistDoc, showToast]
  );

  const updateContact = useCallback(
    (id: string, patch: Partial<Contact>) => {
      const now = new Date().toISOString();
      let updated: Contact | undefined;
      setState((prev) => ({
        ...prev,
        contacts: prev.contacts.map((c) => {
          if (c.id !== id) return c;
          updated = { ...c, ...patch, updatedAt: now };
          return updated;
        }),
      }));
      if (updated) void persistDoc('contacts', id, updated as unknown as Record<string, unknown>, false);
      showToast('Contact updated');
    },
    [persistDoc, showToast]
  );

  const archiveContact = useCallback(
    (id: string) => {
      updateContact(id, { archived: true });
      showToast('Contact archived', 'info');
    },
    [updateContact, showToast]
  );

  const addResearchReport: CrmContextValue['addResearchReport'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      const record: ResearchReport = {
        ...input,
        id: makeId('res'),
        reportCode: `RF-RES-${201 + state.researchReports.length}`,
        archived: false,
        createdBy: currentUser.uid,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({ ...prev, researchReports: [record, ...prev.researchReports] }));
      appendAudit('Research Report Created', 'ResearchReport', record.id, record.title, `Status: ${record.status}`);
      void persistDoc('research_reports', record.id, record as unknown as Record<string, unknown>, true);
      showToast(`Saved report ${record.reportCode}`);
      return record;
    },
    [state.researchReports.length, currentUser.uid, appendAudit, persistDoc, showToast]
  );

  const updateResearchReport = useCallback(
    (id: string, patch: Partial<ResearchReport>) => {
      const now = new Date().toISOString();
      let updated: ResearchReport | undefined;
      setState((prev) => ({
        ...prev,
        researchReports: prev.researchReports.map((r) => {
          if (r.id !== id) return r;
          updated = { ...r, ...patch, updatedAt: now };
          return updated;
        }),
      }));
      if (updated) void persistDoc('research_reports', id, updated as unknown as Record<string, unknown>, false);
      showToast('Research report updated');
    },
    [persistDoc, showToast]
  );

  const addAssessment: CrmContextValue['addAssessment'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      const record: Assessment = {
        ...input,
        id: makeId('asm'),
        assessmentCode: `RF-ASM-${301 + state.assessments.length}`,
        archived: false,
        createdBy: currentUser.uid,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({ ...prev, assessments: [record, ...prev.assessments] }));
      appendAudit('Assessment Created', 'Assessment', record.id, record.title, `${record.audience} assessment with ${record.findings.length} findings.`);
      void persistDoc('assessments', record.id, record as unknown as Record<string, unknown>, true);
      showToast(`Created assessment ${record.assessmentCode}`);
      return record;
    },
    [state.assessments.length, currentUser.uid, appendAudit, persistDoc, showToast]
  );

  const updateAssessment = useCallback(
    (id: string, patch: Partial<Assessment>) => {
      const now = new Date().toISOString();
      let updated: Assessment | undefined;
      setState((prev) => ({
        ...prev,
        assessments: prev.assessments.map((a) => {
          if (a.id !== id) return a;
          updated = { ...a, ...patch, updatedAt: now };
          return updated;
        }),
      }));
      if (updated) void persistDoc('assessments', id, updated as unknown as Record<string, unknown>, false);
      showToast('Assessment updated');
    },
    [persistDoc, showToast]
  );

  const addOpportunity: CrmContextValue['addOpportunity'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      const { recommendation } = calculateQualificationScore(input.qualificationScores);
      const record: Opportunity = {
        ...input,
        id: makeId('opp'),
        oppCode: `RF-OPP-${401 + state.opportunities.length}`,
        weightedValue: calculateWeightedValue(input.estimatedValue, input.probability),
        qualificationRecommendation: recommendation,
        stageHistory: [
          {
            fromStage: null,
            toStage: input.stage,
            changedBy: currentUser.uid,
            changedByName: currentUser.fullName,
            changedAt: now,
            note: 'Opportunity created',
          },
        ],
        archived: false,
        createdBy: currentUser.uid,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({ ...prev, opportunities: [record, ...prev.opportunities] }));
      appendAudit('Opportunity Created', 'Opportunity', record.id, record.title, `${record.serviceCategory} · $${record.estimatedValue.toLocaleString()}`);
      void persistDoc('opportunities', record.id, record as unknown as Record<string, unknown>, true);
      showToast(`Created opportunity ${record.oppCode}`);
      return record;
    },
    [state.opportunities.length, currentUser, appendAudit, persistDoc, showToast]
  );

  const convertFindingToOpportunity = useCallback(
    (assessmentId: string, finding: AssessmentFinding) => {
      const asm = state.assessments.find((a) => a.id === assessmentId);
      if (!asm) return null;
      const comp = state.companies.find((c) => c.id === asm.companyId);
      const opp = addOpportunity({
        title: `${comp ? comp.name.split(' ')[0] + ' — ' : ''}${finding.title}`,
        companyId: asm.companyId,
        relatedFindingId: finding.id,
        description: finding.description,
        businessProblem: finding.businessImplication,
        proposedSolution: finding.recommendedAction,
        industry: comp?.industry || 'Technology',
        serviceCategory: finding.serviceCategory,
        estimatedValue: 95000,
        currency: state.settings.defaultCurrency,
        probability: 25,
        classification: 'Strategic',
        priority: finding.priority,
        complexity: 'Medium',
        ownerId: currentUser.uid,
        technicalOwnerId: currentUser.uid,
        expectedCloseDate: new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10),
        source: 'Assessment Conversion',
        stage: 'Qualified',
        nextAction: 'Schedule stakeholder mapping review',
        nextActionDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
        competitors: '',
        risks: '',
        dependencies: '',
        notes: `Converted from ${asm.assessmentCode}: ${finding.evidence}`,
        isExpansion: Boolean(comp?.isClient),
        qualificationScores: {
          businessNeed: 4,
          strategicFit: 4,
          technicalFeasibility: 4,
          commercialViability: 4,
          stakeholderAccess: 3,
          timing: 3,
          deliveryCapability: 5,
          reasoning: 'Initial score populated from assessment finding; requires management review.',
        },
      });
      updateAssessment(assessmentId, {
        findings: asm.findings.map((f) =>
          f.id === finding.id ? { ...f, convertedOpportunityId: opp.id } : f
        ),
      });
      return opp;
    },
    [state.assessments, state.companies, state.settings.defaultCurrency, addOpportunity, updateAssessment, currentUser.uid]
  );

  const updateOpportunity = useCallback(
    (id: string, patch: Partial<Opportunity>) => {
      const now = new Date().toISOString();
      let updated: Opportunity | undefined;
      setState((prev) => ({
        ...prev,
        opportunities: prev.opportunities.map((o) => {
          if (o.id !== id) return o;
          const nextVal = patch.estimatedValue ?? o.estimatedValue;
          const nextProb = patch.probability ?? o.probability;
          const nextScores = patch.qualificationScores ?? o.qualificationScores;
          updated = {
            ...o,
            ...patch,
            weightedValue: calculateWeightedValue(nextVal, nextProb),
            qualificationRecommendation: calculateQualificationScore(nextScores).recommendation,
            updatedAt: now,
          };
          return updated;
        }),
      }));
      if (updated) void persistDoc('opportunities', id, updated as unknown as Record<string, unknown>, false);
      showToast('Opportunity updated');
    },
    [persistDoc, showToast]
  );

  const moveOpportunityStage: CrmContextValue['moveOpportunityStage'] = useCallback(
    (id, toStage, note, extra) => {
      const opp = state.opportunities.find((o) => o.id === id);
      if (!opp) return false;
      if (toStage === 'Won' && state.settings.requireMgmtApprovalForWon && !permissions.approveCommercial) {
        showToast('Only Management, Administrator, or Finance can mark an opportunity Won.', 'error');
        return false;
      }
      const now = new Date().toISOString();
      const stageCfg = state.pipelineConfig.find((s) => s.stage === toStage);
      const nextProb = toStage === 'Won' ? 100 : toStage === 'Lost' ? 0 : stageCfg?.defaultProbability ?? opp.probability;
      const updatedOpp: Opportunity = {
        ...opp,
        stage: toStage,
        probability: nextProb,
        weightedValue: calculateWeightedValue(opp.estimatedValue, nextProb),
        lossReason: toStage === 'Lost' ? extra?.lossReason : opp.lossReason,
        lossNotes: toStage === 'Lost' ? extra?.lossNotes : opp.lossNotes,
        managementApprovedBy: toStage === 'Won' ? extra?.approvedBy || currentUser.uid : opp.managementApprovedBy,
        stageHistory: [
          ...opp.stageHistory,
          {
            fromStage: opp.stage,
            toStage,
            changedBy: currentUser.uid,
            changedByName: currentUser.fullName,
            changedAt: now,
            note: note || `Moved from ${opp.stage} to ${toStage}`,
          },
        ],
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        opportunities: prev.opportunities.map((o) => (o.id === id ? updatedOpp : o)),
      }));
      void persistDoc('opportunities', id, updatedOpp as unknown as Record<string, unknown>, false);
      appendAudit('Stage Changed', 'Opportunity', id, opp.title, `${opp.stage} → ${toStage}${note ? ` (${note})` : ''}`);
      showToast(`${opp.oppCode} moved to ${toStage}`);
      return true;
    },
    [state.opportunities, state.pipelineConfig, state.settings.requireMgmtApprovalForWon, permissions.approveCommercial, currentUser, persistDoc, appendAudit, showToast]
  );

  const archiveOpportunity = useCallback(
    (id: string) => {
      updateOpportunity(id, { archived: true });
      showToast('Opportunity archived', 'info');
    },
    [updateOpportunity, showToast]
  );

  const convertWonToClientHandover = useCallback(
    (oppId: string) => {
      const opp = state.opportunities.find((o) => o.id === oppId);
      if (!opp || opp.stage !== 'Won') {
        showToast('Only Won opportunities can be converted to client delivery handover.', 'error');
        return;
      }
      const existingHandover = state.handovers.find((h) => h.opportunityId === oppId);
      if (existingHandover) {
        showToast('Project handover already exists for this opportunity.', 'info');
        return;
      }
      const now = new Date().toISOString();
      const comp = state.companies.find((c) => c.id === opp.companyId);
      const handover: ProjectHandover = {
        id: makeId('hnd'),
        companyId: opp.companyId,
        opportunityId: opp.id,
        background: comp?.businessDescription || '',
        objectives: opp.businessProblem,
        discoveryNotes: opp.notes,
        approvedRequirements: opp.proposedSolution,
        finalScope: opp.description,
        deliverables: 'Final deliverables synchronized from approved proposal.',
        technicalArchitecture: 'Pending technical lead final diagram link.',
        timeline: `Target close ${opp.expectedCloseDate}`,
        dependencies: opp.dependencies,
        risks: opp.risks,
        commercialCommitments: `${opp.currency} ${opp.estimatedValue.toLocaleString()} confirmed.`,
        stakeholders: state.contacts.filter((c) => c.companyId === opp.companyId).map((c) => `${c.fullName} (${c.decisionRole})`).join(', '),
        communicationPlan: 'Weekly delivery steering cadence.',
        checklist: [
          { id: 'c1', label: 'Signed contract / PO verified with Finance', completed: false },
          { id: 'c2', label: 'Discovery & architecture dossier reviewed by PM', completed: false },
          { id: 'c3', label: 'Kickoff call scheduled with client stakeholders', completed: false },
        ],
        status: 'Pending Acceptance',
        ownerId: currentUser.uid,
        createdBy: currentUser.uid,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        companies: prev.companies.map((c) =>
          c.id === opp.companyId ? { ...c, isClient: true, relationshipStatus: 'Active Client', updatedAt: now } : c
        ),
        handovers: [handover, ...prev.handovers],
        clientAccounts: prev.clientAccounts.some((ca) => ca.companyId === opp.companyId)
          ? prev.clientAccounts
          : [
              {
                id: makeId('cl'),
                companyId: opp.companyId,
                accountOwnerId: opp.ownerId,
                activeEngagementCount: 1,
                healthStatus: 'Healthy',
                renewalDate: new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
                maintenanceOpportunityValue: Math.round(opp.estimatedValue * 0.25),
                expansionOpportunityValue: 0,
                satisfactionScore: 8.5,
                feedbackNotes: 'Newly converted active client.',
                lastReviewDate: now.slice(0, 10),
                createdBy: currentUser.uid,
                createdAt: now,
                updatedAt: now,
              },
              ...prev.clientAccounts,
            ],
      }));
      void persistDoc('handovers', handover.id, handover as unknown as Record<string, unknown>, true);
      appendAudit('Client Handover Created', 'Handover', handover.id, opp.title, 'Converted Won opportunity to active client account & handover dossier.');
      showToast('Converted to Active Client & created Project Handover');
    },
    [state.opportunities, state.handovers, state.companies, state.contacts, currentUser.uid, persistDoc, appendAudit, showToast]
  );

  const addOutreach: CrmContextValue['addOutreach'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      const record: OutreachActivity = { ...input, id: makeId('out'), archived: false, createdBy: currentUser.uid, createdAt: now, updatedAt: now };
      setState((prev) => ({ ...prev, outreach: [record, ...prev.outreach] }));
      void persistDoc('outreach', record.id, record as unknown as Record<string, unknown>, true);
      appendAudit('Outreach Logged', 'Outreach', record.id, record.subject, `${record.activityType} · ${record.outcome}`);
      showToast(`Logged ${record.activityType}`);
      return record;
    },
    [currentUser.uid, persistDoc, appendAudit, showToast]
  );

  const addMeeting: CrmContextValue['addMeeting'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      const record: DiscoveryMeeting = { ...input, id: makeId('mtg'), archived: false, createdBy: currentUser.uid, createdAt: now, updatedAt: now };
      setState((prev) => ({ ...prev, meetings: [record, ...prev.meetings] }));
      void persistDoc('meetings', record.id, record as unknown as Record<string, unknown>, true);
      appendAudit('Meeting Scheduled', 'Meeting', record.id, record.title, `${record.format} on ${record.scheduledAt.slice(0, 10)}`);
      showToast(`Saved meeting "${record.title}"`);
      return record;
    },
    [currentUser.uid, persistDoc, appendAudit, showToast]
  );

  const updateMeeting = useCallback(
    (id: string, patch: Partial<DiscoveryMeeting>) => {
      const now = new Date().toISOString();
      let updated: DiscoveryMeeting | undefined;
      setState((prev) => ({
        ...prev,
        meetings: prev.meetings.map((m) => {
          if (m.id !== id) return m;
          updated = { ...m, ...patch, updatedAt: now };
          return updated;
        }),
      }));
      if (updated) void persistDoc('meetings', id, updated as unknown as Record<string, unknown>, false);
      showToast('Meeting updated');
    },
    [persistDoc, showToast]
  );

  const addProposal: CrmContextValue['addProposal'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      const record: Proposal = {
        ...input,
        id: makeId('prop'),
        proposalCode: `RF-PRP-${501 + state.proposals.length}`,
        versionHistory: [],
        archived: false,
        createdBy: currentUser.uid,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({ ...prev, proposals: [record, ...prev.proposals] }));
      appendAudit('Proposal Created', 'Proposal', record.id, record.title, `${record.proposalType} · $${record.amount.toLocaleString()}`);
      void persistDoc('proposals', record.id, record as unknown as Record<string, unknown>, true);
      showToast(`Created proposal ${record.proposalCode}`);
      return record;
    },
    [state.proposals.length, currentUser.uid, appendAudit, persistDoc, showToast]
  );

  const updateProposal = useCallback(
    (id: string, patch: Partial<Proposal>, saveNewVersion = false, changeSummary?: string) => {
      const now = new Date().toISOString();
      let updated: Proposal | undefined;
      setState((prev) => ({
        ...prev,
        proposals: prev.proposals.map((p) => {
          if (p.id !== id) return p;
          const mustVersion =
            saveNewVersion ||
            ((p.status === 'Approved' || p.status === 'Submitted') &&
              (patch.amount !== undefined || patch.sections !== undefined));
          if (mustVersion) {
            const snapshot = {
              version: p.version,
              amount: p.amount,
              status: p.status,
              savedAt: now,
              savedBy: currentUser.fullName,
              summary: changeSummary || `Archived v${p.version} before revision.`,
              sections: p.sections,
            };
            updated = {
              ...p,
              ...patch,
              version: p.version + 1,
              versionHistory: [snapshot, ...p.versionHistory].slice(0, 20),
              updatedAt: now,
            };
            return updated;
          }
          updated = { ...p, ...patch, updatedAt: now };
          return updated;
        }),
      }));
      if (updated) void persistDoc('proposals', id, updated as unknown as Record<string, unknown>, false);
      if (saveNewVersion) {
        appendAudit('Proposal Version Saved', 'Proposal', id, patch.title || id, changeSummary || 'Published new version preserving prior snapshot.');
      }
      showToast(saveNewVersion ? 'Saved new proposal version (prior version retained)' : 'Proposal updated');
    },
    [currentUser.fullName, persistDoc, appendAudit, showToast]
  );

  const addNegotiation: CrmContextValue['addNegotiation'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      const record: Negotiation = { ...input, id: makeId('neg'), createdBy: currentUser.uid, createdAt: now, updatedAt: now };
      setState((prev) => ({ ...prev, negotiations: [record, ...prev.negotiations] }));
      void persistDoc('negotiations', record.id, record as unknown as Record<string, unknown>, true);
      appendAudit('Negotiation Logged', 'Negotiation', record.id, `Pricing $${record.revisedPricing.toLocaleString()}`, record.clientFeedback.slice(0, 120));
      showToast('Negotiation entry saved');
      return record;
    },
    [currentUser.uid, persistDoc, appendAudit, showToast]
  );

  const updateNegotiation = useCallback(
    (id: string, patch: Partial<Negotiation>) => {
      const now = new Date().toISOString();
      let updated: Negotiation | undefined;
      setState((prev) => ({
        ...prev,
        negotiations: prev.negotiations.map((n) => {
          if (n.id !== id) return n;
          updated = { ...n, ...patch, updatedAt: now };
          return updated;
        }),
      }));
      if (updated) void persistDoc('negotiations', id, updated as unknown as Record<string, unknown>, false);
      showToast('Negotiation updated');
    },
    [persistDoc, showToast]
  );

  const addContract: CrmContextValue['addContract'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      const record: Contract = {
        ...input,
        id: makeId('ctr'),
        contractCode: `RF-CTR-${601 + state.contracts.length}`,
        createdBy: currentUser.uid,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({ ...prev, contracts: [record, ...prev.contracts] }));
      void persistDoc('contracts', record.id, record as unknown as Record<string, unknown>, true);
      appendAudit('Contract Created', 'Contract', record.id, record.contractCode, `Value $${record.value.toLocaleString()} · ${record.status}`);
      showToast(`Created contract ${record.contractCode}`);
      return record;
    },
    [state.contracts.length, currentUser.uid, persistDoc, appendAudit, showToast]
  );

  const updateContract = useCallback(
    (id: string, patch: Partial<Contract>) => {
      if (!permissions.manageContracts && !permissions.approveCommercial) {
        showToast('Contract status changes require Finance, Management, or Administrator role.', 'error');
        return;
      }
      const now = new Date().toISOString();
      let updated: Contract | undefined;
      setState((prev) => ({
        ...prev,
        contracts: prev.contracts.map((c) => {
          if (c.id !== id) return c;
          updated = { ...c, ...patch, updatedAt: now };
          return updated;
        }),
      }));
      if (updated) void persistDoc('contracts', id, updated as unknown as Record<string, unknown>, false);
      appendAudit('Contract Updated', 'Contract', id, id, `Updated fields: ${Object.keys(patch).join(', ')}`);
      showToast('Contract updated');
    },
    [permissions, persistDoc, appendAudit, showToast]
  );

  const addTask: CrmContextValue['addTask'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      const record: CrmTask = { ...input, id: makeId('tsk'), archived: false, createdBy: currentUser.uid, createdAt: now, updatedAt: now };
      setState((prev) => ({ ...prev, tasks: [record, ...prev.tasks] }));
      appendAudit('Task Created', 'Task', record.id, record.title, `Due ${record.dueDate}`);
      void persistDoc('tasks', record.id, record as unknown as Record<string, unknown>, true);
      showToast(`Task "${record.title}" added`);
      return record;
    },
    [currentUser.uid, appendAudit, persistDoc, showToast]
  );

  const updateTask = useCallback(
    (id: string, patch: Partial<CrmTask>) => {
      const now = new Date().toISOString();
      let updated: CrmTask | undefined;
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== id) return t;
          updated = {
            ...t,
            ...patch,
            completedAt: patch.status === 'Completed' ? now : t.completedAt,
            updatedAt: now,
          };
          return updated;
        }),
      }));
      if (updated) void persistDoc('tasks', id, updated as unknown as Record<string, unknown>, false);
      if (patch.status) {
        const task = state.tasks.find((t) => t.id === id);
        if (task) appendAudit('Task Status Changed', 'Task', id, task.title, `${task.status} → ${patch.status}`);
      }
      showToast('Task updated');
    },
    [state.tasks, persistDoc, appendAudit, showToast]
  );

  const archiveTask = useCallback(
    (id: string) => {
      updateTask(id, { archived: true });
      showToast('Task archived', 'info');
    },
    [updateTask, showToast]
  );

  const updateHandover = useCallback(
    (id: string, patch: Partial<ProjectHandover>) => {
      const now = new Date().toISOString();
      let updated: ProjectHandover | undefined;
      setState((prev) => ({
        ...prev,
        handovers: prev.handovers.map((h) => {
          if (h.id !== id) return h;
          updated = { ...h, ...patch, updatedAt: now };
          return updated;
        }),
      }));
      if (updated) void persistDoc('handovers', id, updated as unknown as Record<string, unknown>, false);
      showToast('Handover dossier updated');
    },
    [persistDoc, showToast]
  );

  const updateClientAccount = useCallback(
    (id: string, patch: Partial<ClientAccount>) => {
      const now = new Date().toISOString();
      let updated: ClientAccount | undefined;
      setState((prev) => ({
        ...prev,
        clientAccounts: prev.clientAccounts.map((ca) => {
          if (ca.id !== id) return ca;
          updated = { ...ca, ...patch, updatedAt: now };
          return updated;
        }),
      }));
      if (updated) void persistDoc('client_accounts', id, updated as unknown as Record<string, unknown>, false);
      showToast('Client account updated');
    },
    [persistDoc, showToast]
  );

  const updatePipelineStageConfig = useCallback(
    (stage: PipelineStage, patch: Partial<PipelineStageConfig>) => {
      setState((prev) => ({
        ...prev,
        pipelineConfig: prev.pipelineConfig.map((s) => (s.stage === stage ? { ...s, ...patch } : s)),
      }));
      appendAudit('Pipeline Config Updated', 'Config', stage, stage, 'Updated stage configuration.');
      showToast(`Updated ${stage} configuration`);
    },
    [appendAudit, showToast]
  );

  const addServiceOffering = useCallback(
    (serviceId: string, offering: string) => {
      const clean = offering.trim();
      if (!clean) return;
      setState((prev) => ({
        ...prev,
        serviceCategories: prev.serviceCategories.map((s) =>
          s.id === serviceId ? { ...s, offerings: [...s.offerings, clean] } : s
        ),
      }));
      showToast(`Added offering "${clean}"`);
    },
    [showToast]
  );

  const addTemplate = useCallback(
    (template: Omit<DocumentTemplate, 'id'>) => {
      setState((prev) => ({
        ...prev,
        templates: [{ ...template, id: makeId('tpl') }, ...prev.templates],
      }));
      showToast(`Created template "${template.name}"`);
    },
    [showToast]
  );

  const updateSettings = useCallback(
    (patch: Partial<CrmState['settings']>) => {
      setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
      appendAudit('Settings Updated', 'Config', 'settings', 'System Settings', `Updated: ${Object.keys(patch).join(', ')}`);
      showToast('System settings saved');
    },
    [appendAudit, showToast]
  );

  const uploadDocument = useCallback(
    async (input: UploadDocumentInput): Promise<CrmDocument> => {
      if (!firebaseUser || mode !== 'authorized') {
        throw new Error('Authentication required before uploading documents.');
      }
      if (!canUploadToModule(currentUser.role, input.associatedEntityType)) {
        appendAudit(
          'DOCUMENT_ACCESS_DENIED',
          'Document',
          input.associatedEntityId,
          input.file.name,
          `Role ${currentUser.role} attempted unauthorized upload to ${input.associatedEntityType}.`
        );
        throw new Error(`Your role (${currentUser.role}) is not authorized to upload documents to this module.`);
      }

      const arrayBuf = await input.file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      const validation = validateDocumentFile({
        name: input.file.name,
        mimeType: input.file.type,
        size: input.file.size,
        bytes,
      });
      if (!validation.valid || !validation.extension || !validation.canonicalMimeType || !validation.sanitizedFileName) {
        throw new Error(validation.error || 'File failed security validation.');
      }

      const isNewVersion = Boolean(input.previousVersion);
      const docId = makeId('doc');
      const documentGroupId = input.previousVersion
        ? input.previousVersion.documentGroupId
        : makeId('dgrp');
      const versionNumber = input.previousVersion
        ? Math.max(1, ...state.documents.filter((d) => d.documentGroupId === documentGroupId).map((d) => d.versionNumber)) + 1
        : 1;

      const storagePath = buildDocumentStoragePath({
        companyId: input.companyId,
        documentGroupId,
        versionNumber,
        sanitizedFileName: validation.sanitizedFileName,
      });

      // Upload original binary file unchanged to Firebase Storage (non-public path)
      const objectRef = storageRef(storage, storagePath);
      await new Promise<void>((resolve, reject) => {
        const task = uploadBytesResumable(objectRef, bytes, {
          contentType: validation.canonicalMimeType,
          customMetadata: {
            documentId: docId,
            documentGroupId,
            versionNumber: String(versionNumber),
            uploadedBy: firebaseUser.uid,
          },
        });
        task.on(
          'state_changed',
          (snap) => {
            if (snap.totalBytes > 0 && input.onProgress) {
              input.onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 85));
            }
          },
          (err) => {
            const msg = err.message || 'Storage upload failed.';
            if (msg.includes('storage/unauthorized')) {
              reject(new Error('Storage permission denied. Deploy storage.rules and confirm Firebase Storage is enabled for this project.'));
            } else {
              reject(new Error(msg));
            }
          },
          () => resolve()
        );
      });

      input.onProgress?.(90);

      const cleanTags = input.tags
        .map((t) => t.trim().slice(0, 32))
        .filter(Boolean)
        .slice(0, MAX_TAGS_PER_DOCUMENT);
      const primaryAssoc: DocumentAssociation = {
        entityType: input.associatedEntityType,
        entityId: input.associatedEntityId,
        entityLabel: input.associatedEntityLabel.slice(0, 180),
        ...(input.companyId ? { companyId: input.companyId } : {}),
      };
      const mergedAssociations: DocumentAssociation[] = [
        primaryAssoc,
        ...(input.associations || []).filter(
          (a) => !(a.entityType === primaryAssoc.entityType && a.entityId === primaryAssoc.entityId)
        ),
      ].slice(0, MAX_ASSOCIATIONS_PER_DOCUMENT);

      const accessClassification = classifyModuleAccess(input.associatedEntityType);

      // Write Firestore metadata with initial Processing status
      const baseFirestoreDoc: Record<string, unknown> = {
        documentGroupId,
        fileName: validation.sanitizedFileName,
        originalFileName: input.file.name.slice(0, 200),
        fileExtension: validation.extension,
        mimeType: validation.canonicalMimeType,
        fileSize: input.file.size,
        storagePath,
        category: (input.category || 'Other').trim().slice(0, 80),
        description: (input.description || '').trim().slice(0, 2000),
        tags: cleanTags,
        uploadedBy: firebaseUser.uid,
        uploadedByName: currentUser.fullName.slice(0, 120),
        uploadedAt: serverTimestamp(),
        versionNumber,
        ...(input.previousVersion ? { parentDocumentId: input.previousVersion.id } : {}),
        isLatest: true,
        associatedEntityType: input.associatedEntityType,
        associatedEntityId: input.associatedEntityId,
        associatedEntityLabel: input.associatedEntityLabel.slice(0, 200),
        ...(input.companyId ? { companyId: input.companyId } : {}),
        associations: mergedAssociations,
        accessClassification,
        processingStatus: 'Processing',
        archived: false,
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const batch = writeBatch(db);
      batch.set(doc(db, 'documents', docId), baseFirestoreDoc);
      if (isNewVersion) {
        const previousLatestDocs = state.documents.filter(
          (d) => d.documentGroupId === documentGroupId && d.isLatest
        );
        for (const old of previousLatestDocs) {
          batch.update(doc(db, 'documents', old.id), {
            isLatest: false,
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();

      // Run text extraction asynchronously without altering the original uploaded file
      const extraction = await extractDocumentText(validation.extension, bytes);
      const extractionPatch: Record<string, unknown> = {
        processingStatus: extraction.status,
        extractedText: extraction.text,
        updatedAt: serverTimestamp(),
        ...(extraction.error ? { processingError: extraction.error.slice(0, 400) } : {}),
      };
      try {
        await updateDoc(doc(db, 'documents', docId), extractionPatch);
      } catch {
        // Non-fatal; metadata record already persisted
      }

      input.onProgress?.(100);

      const nowIso = new Date().toISOString();
      const created: CrmDocument = {
        id: docId,
        documentGroupId,
        fileName: validation.sanitizedFileName,
        originalFileName: input.file.name.slice(0, 200),
        fileExtension: validation.extension,
        mimeType: validation.canonicalMimeType,
        fileSize: input.file.size,
        storagePath,
        category: (input.category || 'Other').trim().slice(0, 80),
        description: (input.description || '').trim().slice(0, 2000),
        tags: cleanTags,
        uploadedBy: firebaseUser.uid,
        uploadedByName: currentUser.fullName.slice(0, 120),
        uploadedAt: nowIso,
        updatedAt: nowIso,
        versionNumber,
        parentDocumentId: input.previousVersion?.id,
        isLatest: true,
        associatedEntityType: input.associatedEntityType,
        associatedEntityId: input.associatedEntityId,
        associatedEntityLabel: input.associatedEntityLabel.slice(0, 200),
        companyId: input.companyId,
        associations: mergedAssociations,
        accessClassification,
        processingStatus: extraction.status,
        processingError: extraction.error,
        extractedText: extraction.text,
        archived: false,
        createdBy: firebaseUser.uid,
        createdAt: nowIso,
      };

      setState((prev) => ({
        ...prev,
        documents: [
          created,
          ...prev.documents.map((d) =>
            d.documentGroupId === documentGroupId && d.isLatest
              ? { ...d, isLatest: false, updatedAt: nowIso }
              : d
          ),
        ],
      }));

      appendAudit(
        isNewVersion ? 'DOCUMENT_VERSION_UPLOADED' : 'DOCUMENT_UPLOADED',
        'Document',
        docId,
        created.fileName,
        `${isNewVersion ? `Uploaded v${versionNumber}` : 'Uploaded v1'} (${created.fileExtension.toUpperCase()}, ${created.category}) to ${input.associatedEntityType}:${input.associatedEntityLabel}.`
      );
      showToast(
        isNewVersion
          ? `Uploaded version v${versionNumber} of ${created.fileName}`
          : `Uploaded ${created.fileName}`
      );
      return created;
    },
    [firebaseUser, mode, currentUser, state.documents, appendAudit, showToast]
  );

  const updateDocumentMetadata = useCallback(
    async (
      docId: string,
      patch: {
        category?: string;
        description?: string;
        tags?: string[];
        associations?: DocumentAssociation[];
      }
    ) => {
      const target = state.documents.find((d) => d.id === docId);
      if (!target) throw new Error('Document not found.');
      if (!canEditDocument(currentUser.role, currentUser.uid, target)) {
        appendAudit('DOCUMENT_ACCESS_DENIED', 'Document', docId, target.fileName, 'Denied metadata update.');
        throw new Error('You do not have permission to update this document.');
      }

      const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (patch.category !== undefined) cleanPatch.category = patch.category.trim().slice(0, 80) || 'Other';
      if (patch.description !== undefined) cleanPatch.description = patch.description.trim().slice(0, 2000);
      if (patch.tags !== undefined) {
        cleanPatch.tags = patch.tags.map((t) => t.trim().slice(0, 32)).filter(Boolean).slice(0, MAX_TAGS_PER_DOCUMENT);
      }
      if (patch.associations !== undefined) {
        cleanPatch.associations = patch.associations.slice(0, MAX_ASSOCIATIONS_PER_DOCUMENT);
      }

      await updateDoc(doc(db, 'documents', docId), cleanPatch);
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        documents: prev.documents.map((d) =>
          d.id === docId
            ? {
                ...d,
                ...(patch.category !== undefined ? { category: String(cleanPatch.category) } : {}),
                ...(patch.description !== undefined ? { description: String(cleanPatch.description) } : {}),
                ...(patch.tags !== undefined ? { tags: cleanPatch.tags as string[] } : {}),
                ...(patch.associations !== undefined ? { associations: cleanPatch.associations as DocumentAssociation[] } : {}),
                updatedAt: nowIso,
              }
            : d
        ),
      }));
      appendAudit('DOCUMENT_UPDATED', 'Document', docId, target.fileName, 'Updated document metadata/associations.');
      showToast('Document details updated');
    },
    [state.documents, currentUser, appendAudit, showToast]
  );

  const archiveDocumentRecord = useCallback(
    async (docId: string) => {
      const target = state.documents.find((d) => d.id === docId);
      if (!target) return;
      if (!canEditDocument(currentUser.role, currentUser.uid, target)) {
        appendAudit('DOCUMENT_ACCESS_DENIED', 'Document', docId, target.fileName, 'Denied archive attempt.');
        throw new Error('You do not have permission to archive this document.');
      }
      await updateDoc(doc(db, 'documents', docId), { archived: true, updatedAt: serverTimestamp() });
      setState((prev) => ({
        ...prev,
        documents: prev.documents.map((d) => (d.id === docId ? { ...d, archived: true } : d)),
      }));
      appendAudit('DOCUMENT_DELETED', 'Document', docId, target.fileName, 'Archived document record.');
      showToast(`Archived ${target.fileName}`, 'info');
    },
    [state.documents, currentUser, appendAudit, showToast]
  );

  const deleteDocumentRecord = useCallback(
    async (docId: string) => {
      const target = state.documents.find((d) => d.id === docId);
      if (!target) return;
      if (!canDeleteDocument(currentUser.role)) {
        appendAudit('DOCUMENT_ACCESS_DENIED', 'Document', docId, target.fileName, 'Non-admin delete attempt denied.');
        throw new Error('Only Administrators can permanently delete documents.');
      }
      // Best-effort storage deletion followed by Firestore metadata cleanup
      try {
        await deleteObject(storageRef(storage, target.storagePath));
      } catch {
        // Proceed if object was already missing
      }
      const batch = writeBatch(db);
      batch.delete(doc(db, 'documents', docId));
      await batch.commit();
      setState((prev) => ({
        ...prev,
        documents: prev.documents.filter((d) => d.id !== docId),
      }));
      appendAudit('DOCUMENT_DELETED', 'Document', docId, target.fileName, `Permanently deleted v${target.versionNumber}.`);
      showToast(`Deleted ${target.fileName}`, 'info');
    },
    [state.documents, currentUser, appendAudit, showToast]
  );

  const fetchDocumentBytes = useCallback(async (docRecord: CrmDocument): Promise<Uint8Array> => {
    const objectRef = storageRef(storage, docRecord.storagePath);
    const buffer = await getBytes(objectRef);
    return new Uint8Array(buffer);
  }, []);

  const downloadDocumentFile = useCallback(
    async (docRecord: CrmDocument) => {
      try {
        const bytes = await fetchDocumentBytes(docRecord);
        const blob = new Blob([bytes.slice()], { type: docRecord.mimeType });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = docRecord.originalFileName || docRecord.fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        appendAudit(
          'DOCUMENT_DOWNLOADED',
          'Document',
          docRecord.id,
          docRecord.fileName,
          `Downloaded v${docRecord.versionNumber} (${docRecord.fileExtension.toUpperCase()}).`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to download file.';
        showToast(msg, 'error');
        throw err;
      }
    },
    [fetchDocumentBytes, appendAudit, showToast]
  );

  const logDocumentAccessDenied = useCallback(
    async (docLabel: string, docId: string, reason: string) => {
      appendAudit('DOCUMENT_ACCESS_DENIED', 'Document', docId, docLabel, reason);
    },
    [appendAudit]
  );

  const updateDocumentCategories = useCallback(
    async (categories: string[]) => {
      if (currentUser.role !== 'Administrator') {
        throw new Error('Only Administrators can manage document categories.');
      }
      const clean = Array.from(
        new Set(categories.map((c) => c.trim().slice(0, 60)).filter(Boolean))
      );
      if (clean.length === 0) {
        throw new Error('At least one document category is required.');
      }
      await setDoc(doc(db, 'config', 'document_categories'), {
        configKey: 'document_categories',
        categories: clean,
        updatedBy: currentUser.uid,
        updatedAt: serverTimestamp(),
      });
      setState((prev) => ({ ...prev, documentCategories: clean }));
      appendAudit('Settings Updated', 'Config', 'document_categories', 'Document Categories', `Updated ${clean.length} categories.`);
      showToast('Document categories updated');
    },
    [currentUser, appendAudit, showToast]
  );

  const value: CrmContextValue = {
    mode,
    authReady,
    firebaseUser,
    loadingData,
    hasPendingInviteToken,
    denialReason,
    denialMessage,
    deniedEmail,
    emailProviderConfigured,
    emailProviderStatus,
    refreshEmailProviderStatus,
    toast,
    clearToast,
    showToast,
    state,
    currentUser,
    permissions,
    signInGoogle,
    signOutWorkspace,
    syncSeedToFirestore,
    createInvitation,
    resendInvitation,
    revokeInvitation,
    updateTeamMemberRole,
    suspendTeamMember,
    reactivateTeamMember,
    revokeTeamMember,
    approveLegacyMember,
    updateRolePermission,
    refreshWorkspaceData,
    addCompany,
    updateCompany,
    archiveCompany,
    importCompanies,
    addContact,
    updateContact,
    archiveContact,
    addResearchReport,
    updateResearchReport,
    addAssessment,
    updateAssessment,
    convertFindingToOpportunity,
    addOpportunity,
    updateOpportunity,
    moveOpportunityStage,
    archiveOpportunity,
    convertWonToClientHandover,
    addOutreach,
    addMeeting,
    updateMeeting,
    addProposal,
    updateProposal,
    addNegotiation,
    updateNegotiation,
    addContract,
    updateContract,
    addTask,
    updateTask,
    archiveTask,
    updateHandover,
    updateClientAccount,
    updatePipelineStageConfig,
    addServiceOffering,
    addTemplate,
    updateSettings,
    uploadDocument,
    updateDocumentMetadata,
    archiveDocumentRecord,
    deleteDocumentRecord,
    fetchDocumentBytes,
    downloadDocumentFile,
    logDocumentAccessDenied,
    updateDocumentCategories,
  };

  return <CrmContext.Provider value={value}>{children}</CrmContext.Provider>;
}

export function useCrm(): CrmContextValue {
  const ctx = useContext(CrmContext);
  if (!ctx) throw new Error('useCrm must be used inside CrmProvider');
  return ctx;
}
