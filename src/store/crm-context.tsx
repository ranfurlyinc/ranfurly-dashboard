import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import type {
  Assessment,
  AssessmentFinding,
  AuditLog,
  ClientAccount,
  Company,
  Contact,
  Contract,
  CrmState,
  CrmTask,
  DiscoveryMeeting,
  DocumentTemplate,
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
  ServiceCategoryConfig,
  TeamMember,
  UserRole,
} from '../types/crm';
import { createSeedState } from '../data/seed';
import {
  ROLE_PERMISSIONS,
  calculateQualificationScore,
  calculateWeightedValue,
  normalizeDomain,
} from '../lib/crm-logic';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  testConnection,
} from '../lib/firebase';

const LOCAL_STORAGE_KEY = 'ranfurly_crm_workspace_v1';

export type WorkspaceMode = 'unauthenticated' | 'preview' | 'firebase';

interface CrmContextValue {
  mode: WorkspaceMode;
  authReady: boolean;
  firebaseUser: User | null;
  loadingData: boolean;
  toast: { message: string; tone: 'success' | 'info' | 'error' } | null;
  clearToast: () => void;
  showToast: (message: string, tone?: 'success' | 'info' | 'error') => void;
  state: CrmState;
  currentUser: TeamMember;
  permissions: PermissionSet;
  switchPreviewUser: (memberId: string) => void;
  enterPreviewMode: () => void;
  signInGoogle: () => Promise<void>;
  signOutWorkspace: () => Promise<void>;
  syncSeedToFirestore: () => Promise<void>;
  resetPreviewData: () => void;
  // CRUD Mutations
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
  addTeamMember: (input: Omit<TeamMember, 'id' | 'uid' | 'createdAt' | 'updatedAt'>) => void;
  updateTeamMemberRole: (memberId: string, role: UserRole) => void;
  updatePipelineStageConfig: (stage: PipelineStage, patch: Partial<PipelineStageConfig>) => void;
  addServiceOffering: (serviceId: string, offering: string) => void;
  addTemplate: (template: Omit<DocumentTemplate, 'id'>) => void;
  updateSettings: (patch: Partial<CrmState['settings']>) => void;
}

const CrmContext = createContext<CrmContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function loadLocalState(): CrmState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CrmState;
      if (parsed && Array.isArray(parsed.companies) && Array.isArray(parsed.opportunities)) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupt local state
  }
  return createSeedState();
}

export function CrmProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [mode, setMode] = useState<WorkspaceMode>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return 'preview';
    try {
      if (sessionStorage.getItem('ranfurly_preview_active') === '1') return 'preview';
    } catch {
      // ignore
    }
    return 'unauthenticated';
  });
  const [state, setState] = useState<CrmState>(() => loadLocalState());
  const [currentUserId, setCurrentUserId] = useState<string>('tm-admin');
  const [loadingData, setLoadingData] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'info' | 'error' } | null>(null);

  const showToast = useCallback((message: string, tone: 'success' | 'info' | 'error' = 'success') => {
    setToast({ message, tone });
  }, []);

  const clearToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(t);
  }, [toast]);

  // Persist preview mutations cleanly to localStorage
  useEffect(() => {
    if (mode !== 'preview') return;
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // quota exceeded fallback ignored
    }
  }, [state, mode]);

  // Startup Firestore connectivity probe + Auth listener
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        setMode('firebase');
        setLoadingData(true);
        try {
          const [compSnap, oppSnap, contactSnap, taskSnap, propSnap, resSnap, asmSnap, auditSnap] = await Promise.all([
            getDocs(query(collection(db, 'companies'), limit(100))),
            getDocs(query(collection(db, 'opportunities'), limit(100))),
            getDocs(query(collection(db, 'contacts'), limit(100))),
            getDocs(query(collection(db, 'tasks'), limit(100))),
            getDocs(query(collection(db, 'proposals'), limit(100))),
            getDocs(query(collection(db, 'research_reports'), limit(100))),
            getDocs(query(collection(db, 'assessments'), limit(100))),
            getDocs(query(collection(db, 'audit_logs'), limit(100))),
          ]);

          // Ensure signed-in user has team member entry in state
          const base = createSeedState();
          const hydratedCompanies = compSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Company, 'id'>) }));
          const hydratedOpps = oppSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Opportunity, 'id'>) }));
          const hydratedContacts = contactSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Contact, 'id'>) }));
          const hydratedTasks = taskSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CrmTask, 'id'>) }));
          const hydratedProps = propSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Proposal, 'id'>) }));
          const hydratedResearch = resSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ResearchReport, 'id'>) }));
          const hydratedAsm = asmSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Assessment, 'id'>) }));
          const hydratedAudit = auditSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }));

          if (hydratedCompanies.length > 0 || hydratedOpps.length > 0) {
            setState((prev) => ({
              ...prev,
              companies: hydratedCompanies,
              opportunities: hydratedOpps,
              contacts: hydratedContacts,
              tasks: hydratedTasks,
              proposals: hydratedProps,
              researchReports: hydratedResearch,
              assessments: hydratedAsm,
              auditLogs: hydratedAudit,
            }));
          } else {
            // Check local cached records before showing empty/seed option
            setState(base);
          }

          // Match user identity in team members
          const userMemberId = `uid-${user.uid.slice(0, 12)}`;
          setState((prev) => {
            const exists = prev.teamMembers.some((m) => m.uid === user.uid || m.id === userMemberId);
            if (exists) return prev;
            const initials = (user.displayName || user.email || 'RF')
              .split(/\s+/)
              .map((w) => w[0]?.toUpperCase() || '')
              .join('')
              .slice(0, 2);
            return {
              ...prev,
              teamMembers: [
                {
                  id: userMemberId,
                  uid: user.uid,
                  fullName: user.displayName || user.email?.split('@')[0] || 'Workspace User',
                  email: user.email || '',
                  title: 'Administrator',
                  department: 'Executive',
                  role: 'Administrator',
                  initials,
                  active: true,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                },
                ...prev.teamMembers,
              ],
            };
          });
          setCurrentUserId(userMemberId);
        } catch (err) {
          // Non-fatal fallback: keep interactive local view while surfacing rule status clearly
          console.warn('Firestore initial sync skipped or denied:', err);
          showToast('Signed in. Workspace running locally until team profile is provisioned.', 'info');
        } finally {
          setLoadingData(false);
        }
      }
    });
    return unsub;
  }, [showToast]);

  const currentUser = useMemo(() => {
    return (
      state.teamMembers.find((m) => m.id === currentUserId) ||
      state.teamMembers[0]
    );
  }, [state.teamMembers, currentUserId]);

  const permissions = useMemo(
    () => ROLE_PERMISSIONS[currentUser?.role || 'Administrator'],
    [currentUser?.role]
  );

  // Best-effort Firestore mirror when signed in
  const persistDoc = useCallback(
    async (collectionName: string, docId: string, data: Record<string, unknown>, isCreate: boolean) => {
      if (mode !== 'firebase' || !firebaseUser) return;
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
        try {
          handleFirestoreError(err, isCreate ? OperationType.CREATE : OperationType.UPDATE, `${collectionName}/${docId}`);
        } catch {
          // Logged with full structured context; keep UI responsive
        }
      }
    },
    [mode, firebaseUser]
  );

  const appendAudit = useCallback(
    (action: string, entityType: string, entityId: string, entityName: string, details: string) => {
      const log: AuditLog = {
        id: makeId('aud'),
        actorId: currentUser.id,
        actorName: currentUser.fullName,
        action,
        entityType,
        entityId,
        entityName,
        details,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        auditLogs: [log, ...prev.auditLogs].slice(0, 120),
      }));
      if (mode === 'firebase' && firebaseUser) {
        void setDoc(doc(db, 'audit_logs', log.id), {
          actorId: firebaseUser.uid,
          actorName: log.actorName,
          action: log.action,
          entityType: log.entityType,
          entityId: log.entityId,
          entityName: log.entityName,
          details: log.details,
          createdAt: serverTimestamp(),
        }).catch(() => undefined);
      }
    },
    [currentUser, mode, firebaseUser]
  );

  const enterPreviewMode = useCallback(() => {
    try {
      sessionStorage.setItem('ranfurly_preview_active', '1');
    } catch {
      // ignore
    }
    setMode('preview');
  }, []);

  const signInGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in with Google');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to complete sign-in.';
      showToast(msg, 'error');
    }
  }, [showToast]);

  const signOutWorkspace = useCallback(async () => {
    try {
      sessionStorage.removeItem('ranfurly_preview_active');
    } catch {
      // ignore
    }
    if (firebaseUser) {
      await signOut(auth);
    }
    setMode('unauthenticated');
  }, [firebaseUser]);

  const syncSeedToFirestore = useCallback(async () => {
    if (!firebaseUser) {
      showToast('Sign in with Google first to sync records to Firestore.', 'info');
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
      // Guarded seed: <= 10 docs across primary collections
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
      showToast('Synced initial dataset to Cloud Firestore');
    } catch (err) {
      showToast('Firestore sync denied by security rules. Verify admin profile.', 'error');
      try {
        handleFirestoreError(err, OperationType.WRITE, 'config/seed_meta');
      } catch {
        // already logged
      }
    }
  }, [firebaseUser, showToast]);

  const resetPreviewData = useCallback(() => {
    const fresh = createSeedState();
    setState(fresh);
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // ignore
    }
    showToast('Workspace reset to default RanFurly dataset', 'info');
  }, [showToast]);

  const switchPreviewUser = useCallback(
    (memberId: string) => {
      setCurrentUserId(memberId);
      const member = state.teamMembers.find((m) => m.id === memberId);
      if (member) showToast(`Active view switched to ${member.fullName} (${member.role})`, 'info');
    },
    [state.teamMembers, showToast]
  );

  // ---- CRUD Implementations ----
  const addCompany: CrmContextValue['addCompany'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      const record: Company = {
        ...input,
        id: makeId('comp'),
        companyCode: `RF-ACC-${1001 + state.companies.length}`,
        domainNormalized: normalizeDomain(input.website),
        archived: false,
        createdBy: currentUser.id,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({ ...prev, companies: [record, ...prev.companies] }));
      appendAudit('Prospect Created', 'Company', record.id, record.name, `Added ${record.industry} account in ${record.country}.`);
      void persistDoc('companies', record.id, record as unknown as Record<string, unknown>, true);
      showToast(`Created ${record.name}`);
      return record;
    },
    [state.companies.length, currentUser.id, appendAudit, persistDoc, showToast]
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
          accountOwnerId: currentUser.id,
          notes: row.notes || 'Imported via CSV',
          isClient: false,
          archived: false,
          createdBy: currentUser.id,
          createdAt: now,
          updatedAt: now,
        };
        newRecords.push(record);
        added++;
      }
      if (newRecords.length > 0) {
        setState((prev) => ({ ...prev, companies: [...newRecords, ...prev.companies] }));
        appendAudit('CSV Import', 'Company', 'batch', `${newRecords.length} Companies`, `Imported ${newRecords.length} prospects from CSV.`);
        showToast(`Imported ${newRecords.length} companies from CSV`);
      }
      return added;
    },
    [state.companies.length, currentUser.id, appendAudit, showToast]
  );

  const addContact: CrmContextValue['addContact'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      const record: Contact = { ...input, id: makeId('cnt'), archived: false, createdBy: currentUser.id, createdAt: now, updatedAt: now };
      setState((prev) => ({ ...prev, contacts: [record, ...prev.contacts] }));
      appendAudit('Contact Added', 'Contact', record.id, record.fullName, `Mapped as ${record.decisionRole} (${record.influenceLevel} influence).`);
      void persistDoc('contacts', record.id, record as unknown as Record<string, unknown>, true);
      showToast(`Added contact ${record.fullName}`);
      return record;
    },
    [currentUser.id, appendAudit, persistDoc, showToast]
  );

  const updateContact = useCallback(
    (id: string, patch: Partial<Contact>) => {
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        contacts: prev.contacts.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: now } : c)),
      }));
      showToast('Contact updated');
    },
    [showToast]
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
        createdBy: currentUser.id,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({ ...prev, researchReports: [record, ...prev.researchReports] }));
      appendAudit('Research Report Created', 'ResearchReport', record.id, record.title, `Status: ${record.status}`);
      void persistDoc('research_reports', record.id, record as unknown as Record<string, unknown>, true);
      showToast(`Saved report ${record.reportCode}`);
      return record;
    },
    [state.researchReports.length, currentUser.id, appendAudit, persistDoc, showToast]
  );

  const updateResearchReport = useCallback(
    (id: string, patch: Partial<ResearchReport>) => {
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        researchReports: prev.researchReports.map((r) => (r.id === id ? { ...r, ...patch, updatedAt: now } : r)),
      }));
      showToast('Research report updated');
    },
    [showToast]
  );

  const addAssessment: CrmContextValue['addAssessment'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      const record: Assessment = {
        ...input,
        id: makeId('asm'),
        assessmentCode: `RF-ASM-${301 + state.assessments.length}`,
        archived: false,
        createdBy: currentUser.id,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({ ...prev, assessments: [record, ...prev.assessments] }));
      appendAudit('Assessment Created', 'Assessment', record.id, record.title, `${record.audience} assessment with ${record.findings.length} findings.`);
      showToast(`Created assessment ${record.assessmentCode}`);
      return record;
    },
    [state.assessments.length, currentUser.id, appendAudit, showToast]
  );

  const updateAssessment = useCallback(
    (id: string, patch: Partial<Assessment>) => {
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        assessments: prev.assessments.map((a) => (a.id === id ? { ...a, ...patch, updatedAt: now } : a)),
      }));
      showToast('Assessment updated');
    },
    [showToast]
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
            changedBy: currentUser.id,
            changedByName: currentUser.fullName,
            changedAt: now,
            note: 'Opportunity created',
          },
        ],
        archived: false,
        createdBy: currentUser.id,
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
        ownerId: currentUser.id,
        technicalOwnerId: 'tm-tl',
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
      setState((prev) => ({
        ...prev,
        assessments: prev.assessments.map((a) =>
          a.id === assessmentId
            ? {
                ...a,
                findings: a.findings.map((f) =>
                  f.id === finding.id ? { ...f, convertedOpportunityId: opp.id } : f
                ),
              }
            : a
        ),
      }));
      return opp;
    },
    [state.assessments, state.companies, state.settings.defaultCurrency, addOpportunity, currentUser.id]
  );

  const updateOpportunity = useCallback(
    (id: string, patch: Partial<Opportunity>) => {
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        opportunities: prev.opportunities.map((o) => {
          if (o.id !== id) return o;
          const nextVal = patch.estimatedValue ?? o.estimatedValue;
          const nextProb = patch.probability ?? o.probability;
          const nextScores = patch.qualificationScores ?? o.qualificationScores;
          return {
            ...o,
            ...patch,
            weightedValue: calculateWeightedValue(nextVal, nextProb),
            qualificationRecommendation: calculateQualificationScore(nextScores).recommendation,
            updatedAt: now,
          };
        }),
      }));
      showToast('Opportunity updated');
    },
    [showToast]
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
      setState((prev) => ({
        ...prev,
        opportunities: prev.opportunities.map((o) =>
          o.id === id
            ? {
                ...o,
                stage: toStage,
                probability: nextProb,
                weightedValue: calculateWeightedValue(o.estimatedValue, nextProb),
                lossReason: toStage === 'Lost' ? extra?.lossReason : o.lossReason,
                lossNotes: toStage === 'Lost' ? extra?.lossNotes : o.lossNotes,
                managementApprovedBy: toStage === 'Won' ? extra?.approvedBy || currentUser.id : o.managementApprovedBy,
                stageHistory: [
                  ...o.stageHistory,
                  {
                    fromStage: o.stage,
                    toStage,
                    changedBy: currentUser.id,
                    changedByName: currentUser.fullName,
                    changedAt: now,
                    note: note || `Moved from ${o.stage} to ${toStage}`,
                  },
                ],
                updatedAt: now,
              }
            : o
        ),
      }));
      appendAudit('Stage Changed', 'Opportunity', id, opp.title, `${opp.stage} → ${toStage}${note ? ` (${note})` : ''}`);
      showToast(`${opp.oppCode} moved to ${toStage}`);
      return true;
    },
    [state.opportunities, state.pipelineConfig, state.settings.requireMgmtApprovalForWon, permissions.approveCommercial, currentUser, appendAudit, showToast]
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
        ownerId: 'tm-pm',
        createdBy: currentUser.id,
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
                createdBy: currentUser.id,
                createdAt: now,
                updatedAt: now,
              },
              ...prev.clientAccounts,
            ],
      }));
      appendAudit('Client Handover Created', 'Handover', handover.id, opp.title, 'Converted Won opportunity to active client account & handover dossier.');
      showToast('Converted to Active Client & created Project Handover');
    },
    [state.opportunities, state.handovers, state.companies, state.contacts, currentUser.id, appendAudit, showToast]
  );

  const addOutreach: CrmContextValue['addOutreach'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      const record: OutreachActivity = { ...input, id: makeId('out'), archived: false, createdBy: currentUser.id, createdAt: now, updatedAt: now };
      setState((prev) => ({ ...prev, outreach: [record, ...prev.outreach] }));
      appendAudit('Outreach Logged', 'Outreach', record.id, record.subject, `${record.activityType} · ${record.outcome}`);
      showToast(`Logged ${record.activityType}`);
      return record;
    },
    [currentUser.id, appendAudit, showToast]
  );

  const addMeeting: CrmContextValue['addMeeting'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      const record: DiscoveryMeeting = { ...input, id: makeId('mtg'), archived: false, createdBy: currentUser.id, createdAt: now, updatedAt: now };
      setState((prev) => ({ ...prev, meetings: [record, ...prev.meetings] }));
      appendAudit('Meeting Scheduled', 'Meeting', record.id, record.title, `${record.format} on ${record.scheduledAt.slice(0, 10)}`);
      showToast(`Saved meeting "${record.title}"`);
      return record;
    },
    [currentUser.id, appendAudit, showToast]
  );

  const updateMeeting = useCallback(
    (id: string, patch: Partial<DiscoveryMeeting>) => {
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        meetings: prev.meetings.map((m) => (m.id === id ? { ...m, ...patch, updatedAt: now } : m)),
      }));
      showToast('Meeting updated');
    },
    [showToast]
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
        createdBy: currentUser.id,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({ ...prev, proposals: [record, ...prev.proposals] }));
      appendAudit('Proposal Created', 'Proposal', record.id, record.title, `${record.proposalType} · $${record.amount.toLocaleString()}`);
      void persistDoc('proposals', record.id, record as unknown as Record<string, unknown>, true);
      showToast(`Created proposal ${record.proposalCode}`);
      return record;
    },
    [state.proposals.length, currentUser.id, appendAudit, persistDoc, showToast]
  );

  const updateProposal = useCallback(
    (id: string, patch: Partial<Proposal>, saveNewVersion = false, changeSummary?: string) => {
      const now = new Date().toISOString();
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
            return {
              ...p,
              ...patch,
              version: p.version + 1,
              versionHistory: [snapshot, ...p.versionHistory].slice(0, 20),
              updatedAt: now,
            };
          }
          return { ...p, ...patch, updatedAt: now };
        }),
      }));
      if (saveNewVersion) {
        appendAudit('Proposal Version Saved', 'Proposal', id, patch.title || id, changeSummary || 'Published new version preserving prior snapshot.');
      }
      showToast(saveNewVersion ? 'Saved new proposal version (prior version retained)' : 'Proposal updated');
    },
    [currentUser.fullName, appendAudit, showToast]
  );

  const addNegotiation: CrmContextValue['addNegotiation'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      const record: Negotiation = { ...input, id: makeId('neg'), createdBy: currentUser.id, createdAt: now, updatedAt: now };
      setState((prev) => ({ ...prev, negotiations: [record, ...prev.negotiations] }));
      appendAudit('Negotiation Logged', 'Negotiation', record.id, `Pricing $${record.revisedPricing.toLocaleString()}`, record.clientFeedback.slice(0, 120));
      showToast('Negotiation entry saved');
      return record;
    },
    [currentUser.id, appendAudit, showToast]
  );

  const updateNegotiation = useCallback(
    (id: string, patch: Partial<Negotiation>) => {
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        negotiations: prev.negotiations.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: now } : n)),
      }));
      showToast('Negotiation updated');
    },
    [showToast]
  );

  const addContract: CrmContextValue['addContract'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      const record: Contract = {
        ...input,
        id: makeId('ctr'),
        contractCode: `RF-CTR-${601 + state.contracts.length}`,
        createdBy: currentUser.id,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({ ...prev, contracts: [record, ...prev.contracts] }));
      appendAudit('Contract Created', 'Contract', record.id, record.contractCode, `Value $${record.value.toLocaleString()} · ${record.status}`);
      showToast(`Created contract ${record.contractCode}`);
      return record;
    },
    [state.contracts.length, currentUser.id, appendAudit, showToast]
  );

  const updateContract = useCallback(
    (id: string, patch: Partial<Contract>) => {
      if (!permissions.manageContracts && !permissions.approveCommercial) {
        showToast('Contract status changes require Finance, Management, or Administrator role.', 'error');
        return;
      }
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        contracts: prev.contracts.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: now } : c)),
      }));
      appendAudit('Contract Updated', 'Contract', id, id, `Updated fields: ${Object.keys(patch).join(', ')}`);
      showToast('Contract updated');
    },
    [permissions, appendAudit, showToast]
  );

  const addTask: CrmContextValue['addTask'] = useCallback(
    (input) => {
      const now = new Date().toISOString();
      const record: CrmTask = { ...input, id: makeId('tsk'), archived: false, createdBy: currentUser.id, createdAt: now, updatedAt: now };
      setState((prev) => ({ ...prev, tasks: [record, ...prev.tasks] }));
      appendAudit('Task Created', 'Task', record.id, record.title, `Due ${record.dueDate}`);
      void persistDoc('tasks', record.id, record as unknown as Record<string, unknown>, true);
      showToast(`Task "${record.title}" added`);
      return record;
    },
    [currentUser.id, appendAudit, persistDoc, showToast]
  );

  const updateTask = useCallback(
    (id: string, patch: Partial<CrmTask>) => {
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === id
            ? {
                ...t,
                ...patch,
                completedAt: patch.status === 'Completed' ? now : t.completedAt,
                updatedAt: now,
              }
            : t
        ),
      }));
      if (patch.status) {
        const task = state.tasks.find((t) => t.id === id);
        if (task) appendAudit('Task Status Changed', 'Task', id, task.title, `${task.status} → ${patch.status}`);
      }
      showToast('Task updated');
    },
    [state.tasks, appendAudit, showToast]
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
      setState((prev) => ({
        ...prev,
        handovers: prev.handovers.map((h) => (h.id === id ? { ...h, ...patch, updatedAt: now } : h)),
      }));
      showToast('Handover dossier updated');
    },
    [showToast]
  );

  const updateClientAccount = useCallback(
    (id: string, patch: Partial<ClientAccount>) => {
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        clientAccounts: prev.clientAccounts.map((ca) => (ca.id === id ? { ...ca, ...patch, updatedAt: now } : ca)),
      }));
      showToast('Client account updated');
    },
    [showToast]
  );

  const addTeamMember = useCallback(
    (input: Omit<TeamMember, 'id' | 'uid' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const id = makeId('tm');
      const member: TeamMember = { ...input, id, uid: id, createdAt: now, updatedAt: now };
      setState((prev) => ({ ...prev, teamMembers: [...prev.teamMembers, member] }));
      appendAudit('Team Member Added', 'TeamMember', id, member.fullName, `Assigned role: ${member.role}`);
      showToast(`Added ${member.fullName} to team`);
    },
    [appendAudit, showToast]
  );

  const updateTeamMemberRole = useCallback(
    (memberId: string, role: UserRole) => {
      const now = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        teamMembers: prev.teamMembers.map((m) => (m.id === memberId ? { ...m, role, updatedAt: now } : m)),
      }));
      const member = state.teamMembers.find((m) => m.id === memberId);
      if (member) appendAudit('Role Updated', 'TeamMember', memberId, member.fullName, `Changed role to ${role}`);
      showToast(`Updated role to ${role}`);
    },
    [state.teamMembers, appendAudit, showToast]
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

  const value: CrmContextValue = {
    mode,
    authReady,
    firebaseUser,
    loadingData,
    toast,
    clearToast,
    showToast,
    state,
    currentUser,
    permissions,
    switchPreviewUser,
    enterPreviewMode,
    signInGoogle,
    signOutWorkspace,
    syncSeedToFirestore,
    resetPreviewData,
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
    addTeamMember,
    updateTeamMemberRole,
    updatePipelineStageConfig,
    addServiceOffering,
    addTemplate,
    updateSettings,
  };

  return <CrmContext.Provider value={value}>{children}</CrmContext.Provider>;
}

export function useCrm(): CrmContextValue {
  const ctx = useContext(CrmContext);
  if (!ctx) throw new Error('useCrm must be used inside CrmProvider');
  return ctx;
}
