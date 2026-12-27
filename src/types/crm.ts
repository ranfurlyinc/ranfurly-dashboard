export type UserRole =
  | 'Administrator'
  | 'Management'
  | 'Business Development Manager'
  | 'Research Analyst'
  | 'Business Development Executive'
  | 'Technical Lead'
  | 'Project Manager'
  | 'Finance';

export type UserAccountStatus = 'Invited' | 'Active' | 'Suspended' | 'Revoked';

export type InvitationStatus = 'Pending' | 'Accepted' | 'Expired' | 'Revoked';

export type ServicePillar =
  | 'Web Products & Custom Software'
  | 'AI & Intelligent Workflows'
  | 'Cloud & Delivery Engineering';

export type PipelineStage =
  | 'New Prospect'
  | 'Researching'
  | 'Assessment'
  | 'Qualified'
  | 'Stakeholder Mapping'
  | 'Outreach'
  | 'Discovery'
  | 'Solution Design'
  | 'Proposal Preparation'
  | 'Proposal Submitted'
  | 'Negotiation'
  | 'Won'
  | 'Lost'
  | 'Nurture';

export type EvidenceClassification =
  | 'Verified'
  | 'Observed'
  | 'Inferred'
  | 'Unverified'
  | 'Opportunity';

export type PriorityLevel = 'Critical' | 'High' | 'Medium' | 'Low';
export type ComplexityLevel = 'Low' | 'Medium' | 'High' | 'Enterprise';
export type OpportunityClassification = 'Immediate' | 'Strategic' | 'Future';
export type QualificationRecommendation = 'Go' | 'Conditional Go' | 'Nurture' | 'No-Go';

export type ResearchStatus = 'Not Started' | 'In Progress' | 'Completed' | 'Approved' | 'Needs Update';
export type RelationshipStatus = 'Prospect' | 'Engaged' | 'Active Opportunity' | 'Active Client' | 'Former Client' | 'Dormant';
export type StakeholderRole =
  | 'Economic Buyer'
  | 'Decision Maker'
  | 'Technical Evaluator'
  | 'Business Influencer'
  | 'Department Head'
  | 'Procurement'
  | 'End User'
  | 'Gatekeeper'
  | 'Other';
export type InfluenceLevel = 'High' | 'Medium' | 'Low';
export type RelationshipStrength = 'Strong' | 'Warm' | 'Developing' | 'Neutral' | 'Unestablished';

export type OutreachType =
  | 'LinkedIn Connection'
  | 'LinkedIn Message'
  | 'Email'
  | 'Phone Call'
  | 'Meeting'
  | 'Referral'
  | 'Follow-up'
  | 'Event'
  | 'Other';

export type ProposalType =
  | 'Digital & Business Assessment'
  | 'Technical Assessment'
  | 'Solution & Implementation Proposal'
  | 'Software Development Proposal'
  | 'AI & Automation Proposal'
  | 'Cloud & Infrastructure Proposal'
  | 'Maintenance & Support Proposal'
  | 'Consulting Proposal'
  | 'Other';

export type ProposalStatus =
  | 'Draft'
  | 'Internal Review'
  | 'Approved'
  | 'Submitted'
  | 'Under Review'
  | 'Revision Requested'
  | 'Negotiation'
  | 'Accepted'
  | 'Rejected'
  | 'Expired'
  | 'Withdrawn';

export type ContractStatus =
  | 'Draft'
  | 'Legal Review'
  | 'Pending Signature'
  | 'Active'
  | 'Completed'
  | 'Terminated';

export type TaskStatus = 'Not Started' | 'In Progress' | 'Waiting' | 'Completed' | 'Cancelled';
export type HandoverStatus = 'Draft' | 'Pending Acceptance' | 'Accepted' | 'In Delivery';
export type ClientHealth = 'Healthy' | 'Watch' | 'At Risk';

export type LossReason =
  | 'Price'
  | 'Competitor selected'
  | 'Budget unavailable'
  | 'Timing'
  | 'No decision'
  | 'Scope mismatch'
  | 'Technical limitations'
  | 'Internal cancellation'
  | 'Other';

export type DateFilterPreset = 'today' | '7d' | '30d' | '90d' | 'year' | 'all';

export type NavRouteId =
  | 'exec-dashboard'
  | 'my-dashboard'
  | 'activity-feed'
  | 'prospects'
  | 'companies'
  | 'contacts'
  | 'research-reports'
  | 'assessments'
  | 'opportunities'
  | 'stakeholder-maps'
  | 'engagement-plans'
  | 'outreach'
  | 'discovery-meetings'
  | 'proposals'
  | 'proposal-documents'
  | 'negotiations'
  | 'contracts'
  | 'won-opportunities'
  | 'lost-opportunities'
  | 'active-clients'
  | 'project-handover'
  | 'client-accounts'
  | 'account-development'
  | 'renewals-expansion'
  | 'my-tasks'
  | 'team-tasks'
  | 'follow-ups'
  | 'task-calendar'
  | 'deadlines'
  | 'analytics-bd'
  | 'analytics-pipeline'
  | 'analytics-proposals'
  | 'analytics-team'
  | 'analytics-revenue'
  | 'analytics-conversion'
  | 'admin-team'
  | 'admin-roles'
  | 'admin-services'
  | 'admin-pipeline'
  | 'admin-templates'
  | 'admin-settings'
  | 'admin-audit'
  | 'documents';

export interface PermissionSet {
  viewExecutiveDashboard: boolean;
  manageProspects: boolean;
  manageResearch: boolean;
  manageOpportunities: boolean;
  approveQualification: boolean;
  approveCommercial: boolean;
  manageContracts: boolean;
  manageDelivery: boolean;
  manageTeamAndConfig: boolean;
  viewFinanceAnalytics: boolean;
}

export interface TeamMember {
  id: string;
  uid: string;
  fullName: string;
  email?: string;
  emailNormalized?: string;
  title: string;
  department: string;
  role: UserRole;
  initials: string;
  active: boolean;
  status?: UserAccountStatus;
  invitedBy?: string;
  invitationHash?: string;
  acceptedAt?: string;
  lastLoginAt?: string;
  suspendedAt?: string;
  revokedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvitationRecord {
  id: string;
  tokenHash: string;
  fullName: string;
  emailNormalized: string;
  role: UserRole;
  department: string;
  title?: string;
  status: InvitationStatus;
  invitedBy: string;
  invitedByName: string;
  expiresAt: string;
  acceptedAt?: string;
  acceptedByUid?: string;
  revokedAt?: string;
  revokedBy?: string;
  resentCount?: number;
  lastSentAt?: string;
  emailDeliveryStatus?: 'not_configured' | 'sent' | 'failed';
  createdAt: string;
  updatedAt: string;
}

export interface Company {
  id: string;
  companyCode: string;
  name: string;
  website: string;
  domainNormalized: string;
  industry: string;
  subIndustry: string;
  country: string;
  city: string;
  operatingRegions: string[];
  companySize: string;
  employeeCount: number;
  parentOrg: string;
  subsidiaries: string;
  businessDescription: string;
  businessModel: string;
  linkedIn: string;
  socialProfiles: string;
  researchStatus: ResearchStatus;
  relationshipStatus: RelationshipStatus;
  accountOwnerId: string;
  notes: string;
  isClient: boolean;
  archived: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Contact {
  id: string;
  companyId: string;
  fullName: string;
  jobTitle: string;
  department: string;
  linkedIn: string;
  email: string;
  phone: string;
  country: string;
  location: string;
  decisionRole: StakeholderRole;
  influenceLevel: InfluenceLevel;
  relationshipStrength: RelationshipStrength;
  source: string;
  lastInteractionAt: string;
  ownerId: string;
  notes: string;
  archived: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResearchFinding {
  id: string;
  title: string;
  summary: string;
  evidence: string;
  classification: EvidenceClassification;
  sourceUrl?: string;
}

export interface ResearchSource {
  id: string;
  label: string;
  url: string;
  type: 'Website' | 'Filing' | 'News' | 'LinkedIn' | 'Interview' | 'Other';
}

export interface ResearchReport {
  id: string;
  reportCode: string;
  companyId: string;
  title: string;
  ownerId: string;
  reportDate: string;
  status: 'Draft' | 'In Review' | 'Approved' | 'Archived';
  summary: string;
  businessProfile: string;
  businessModel: string;
  operations: string;
  industryOverview: string;
  competitorAnalysis: string;
  digitalPresence: string;
  technologyLandscape: string;
  leadershipNotes: string;
  challenges: string;
  opportunitiesIdentified: string;
  limitations: string;
  recommendations: string;
  sources: ResearchSource[];
  findings: ResearchFinding[];
  attachments: string[];
  approvedBy?: string;
  archived: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AssessmentFinding {
  id: string;
  title: string;
  description: string;
  evidence: string;
  classification: EvidenceClassification;
  businessImplication: string;
  potentialImpact: string;
  confidence: 'High' | 'Medium' | 'Low';
  priority: PriorityLevel;
  recommendedAction: string;
  serviceCategory: ServicePillar;
  convertedOpportunityId?: string;
}

export interface Assessment {
  id: string;
  assessmentCode: string;
  companyId: string;
  researchReportId?: string;
  title: string;
  ownerId: string;
  assessmentDate: string;
  scope: string;
  audience: 'Internal' | 'Client-Facing';
  implications: string;
  recommendations: string;
  limitations: string;
  overallConfidence: 'High' | 'Medium' | 'Low';
  priority: PriorityLevel;
  findings: AssessmentFinding[];
  archived: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface QualificationScores {
  businessNeed: number;
  strategicFit: number;
  technicalFeasibility: number;
  commercialViability: number;
  stakeholderAccess: number;
  timing: number;
  deliveryCapability: number;
  reasoning?: string;
}

export interface StageHistoryEntry {
  fromStage: PipelineStage | null;
  toStage: PipelineStage;
  changedBy: string;
  changedByName: string;
  changedAt: string;
  note?: string;
}

export interface Opportunity {
  id: string;
  oppCode: string;
  title: string;
  companyId: string;
  relatedFindingId?: string;
  description: string;
  businessProblem: string;
  proposedSolution: string;
  industry: string;
  serviceCategory: ServicePillar;
  estimatedValue: number;
  currency: string;
  probability: number;
  weightedValue: number;
  classification: OpportunityClassification;
  priority: PriorityLevel;
  complexity: ComplexityLevel;
  ownerId: string;
  technicalOwnerId: string;
  expectedCloseDate: string;
  source: string;
  stage: PipelineStage;
  nextAction: string;
  nextActionDate: string;
  competitors: string;
  risks: string;
  dependencies: string;
  notes: string;
  lossReason?: LossReason;
  lossNotes?: string;
  isExpansion: boolean;
  qualificationScores: QualificationScores;
  qualificationRecommendation: QualificationRecommendation;
  managementApprovedBy?: string;
  stageHistory: StageHistoryEntry[];
  archived: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface OutreachActivity {
  id: string;
  companyId: string;
  contactId?: string;
  opportunityId?: string;
  activityType: OutreachType;
  date: string;
  ownerId: string;
  subject: string;
  message: string;
  outcome: string;
  nextAction: string;
  nextActionDate: string;
  sequenceStep: number;
  archived: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface DiscoveryMeeting {
  id: string;
  title: string;
  companyId: string;
  opportunityId?: string;
  participants: string[];
  scheduledAt: string;
  format: 'Video Call' | 'On-Site' | 'Phone' | 'Workshop';
  ownerId: string;
  status: 'Scheduled' | 'Completed' | 'Rescheduled' | 'Cancelled';
  agenda: string;
  notes: string;
  requirements: string;
  existingSystems: string;
  challenges: string;
  desiredOutcomes: string;
  budget: string;
  timeline: string;
  decisionProcess: string;
  risks: string;
  followUpActions: string;
  questionnaire: Record<string, string>;
  archived: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProposalSections {
  executiveSummary: string;
  clientRequirements: string;
  currentSituation: string;
  businessChallenges: string;
  proposedSolution: string;
  technicalApproach: string;
  scopeOfWork: string;
  deliverables: string;
  timeline: string;
  projectPhases: string;
  responsibilities: string;
  assumptions: string;
  exclusions: string;
  acceptanceCriteria: string;
  commercialTerms: string;
  paymentMilestones: string;
  optionalFutureOpportunities: string;
  nextSteps: string;
}

export interface ProposalVersionSnapshot {
  version: number;
  amount: number;
  status: ProposalStatus;
  savedAt: string;
  savedBy: string;
  summary: string;
  sections: ProposalSections;
}

export interface Proposal {
  id: string;
  proposalCode: string;
  title: string;
  companyId: string;
  opportunityId: string;
  ownerId: string;
  proposalType: ProposalType;
  version: number;
  prepDate: string;
  submissionDate: string;
  validityDate: string;
  expectedCloseDate: string;
  currency: string;
  amount: number;
  status: ProposalStatus;
  sections: ProposalSections;
  versionHistory: ProposalVersionSnapshot[];
  approvedBy?: string;
  approvedAt?: string;
  archived: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Negotiation {
  id: string;
  companyId: string;
  opportunityId: string;
  proposalId: string;
  clientFeedback: string;
  requestedChanges: string;
  scopeChanges: string;
  budgetDiscussion: string;
  discountPercent: number;
  revisedPricing: number;
  notes: string;
  pendingApprovals: string;
  expectedDecisionDate: string;
  finalAgreedAmount?: number;
  status: 'Active' | 'Pending Approval' | 'Agreed' | 'Stalled' | 'Closed';
  ownerId: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Contract {
  id: string;
  contractCode: string;
  companyId: string;
  opportunityId: string;
  proposalId: string;
  value: number;
  currency: string;
  startDate: string;
  endDate: string;
  paymentTerms: string;
  status: ContractStatus;
  signedDocName: string;
  purchaseOrder: string;
  approvedBy: string;
  ownerId: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CrmTask {
  id: string;
  title: string;
  description: string;
  assignedToId: string;
  companyId?: string;
  contactId?: string;
  opportunityId?: string;
  proposalId?: string;
  priority: PriorityLevel;
  status: TaskStatus;
  dueDate: string;
  completedAt?: string;
  isFollowUp: boolean;
  archived: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface HandoverChecklistItem {
  id: string;
  label: string;
  completed: boolean;
}

export interface ProjectHandover {
  id: string;
  companyId: string;
  opportunityId: string;
  contractId?: string;
  background: string;
  objectives: string;
  discoveryNotes: string;
  approvedRequirements: string;
  finalScope: string;
  deliverables: string;
  technicalArchitecture: string;
  timeline: string;
  dependencies: string;
  risks: string;
  commercialCommitments: string;
  stakeholders: string;
  communicationPlan: string;
  checklist: HandoverChecklistItem[];
  acceptedBy?: string;
  status: HandoverStatus;
  ownerId: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClientAccount {
  id: string;
  companyId: string;
  accountOwnerId: string;
  activeEngagementCount: number;
  healthStatus: ClientHealth;
  renewalDate: string;
  maintenanceOpportunityValue: number;
  expansionOpportunityValue: number;
  satisfactionScore: number;
  feedbackNotes: string;
  lastReviewDate: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PipelineStageConfig {
  stage: PipelineStage;
  order: number;
  description: string;
  entryCriteria: string;
  exitCriteria: string;
  defaultOwnerRole: UserRole;
  expectedNextAction: string;
  defaultProbability: number;
}

export interface ServiceCategoryConfig {
  id: string;
  pillar: ServicePillar;
  offerings: string[];
  description: string;
}

export interface DocumentTemplate {
  id: string;
  name: string;
  category: 'LinkedIn Connection' | 'Initial Email' | 'Follow-up' | 'Meeting Request' | 'Post-Meeting' | 'Proposal Executive Summary' | 'Discovery Questionnaire';
  subject: string;
  body: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string;
  entityName: string;
  details: string;
  createdAt: string;
}

export type DocumentExtension = 'docx' | 'md' | 'txt' | 'pdf';

export type DocumentProcessingStatus = 'Pending' | 'Processing' | 'Completed' | 'Failed';

export type DocumentModuleType =
  | 'company'
  | 'research'
  | 'assessment'
  | 'opportunity'
  | 'proposal'
  | 'meeting'
  | 'outreach'
  | 'handover'
  | 'client'
  | 'task';

export type DocumentAccessClassification = 'Standard' | 'Commercial' | 'Delivery' | 'Restricted';

export interface DocumentAssociation {
  entityType: DocumentModuleType;
  entityId: string;
  entityLabel: string;
  companyId?: string;
}

export interface CrmDocument {
  id: string;
  documentGroupId: string;
  fileName: string;
  originalFileName: string;
  fileExtension: DocumentExtension;
  mimeType: string;
  fileSize: number;
  storagePath: string;
  category: string;
  description: string;
  tags: string[];
  uploadedBy: string;
  uploadedByName: string;
  uploadedAt: string;
  updatedAt: string;
  versionNumber: number;
  parentDocumentId?: string;
  isLatest: boolean;
  associatedEntityType: DocumentModuleType;
  associatedEntityId: string;
  associatedEntityLabel: string;
  companyId?: string;
  associations: DocumentAssociation[];
  accessClassification: DocumentAccessClassification;
  processingStatus: DocumentProcessingStatus;
  processingError?: string;
  extractedText?: string;
  archived: boolean;
  createdBy: string;
  createdAt: string;
}

export interface CrmState {
  teamMembers: TeamMember[];
  invitations?: InvitationRecord[];
  rolePermissionOverrides?: Partial<Record<UserRole, Partial<PermissionSet>>>;
  companies: Company[];
  contacts: Contact[];
  researchReports: ResearchReport[];
  assessments: Assessment[];
  opportunities: Opportunity[];
  outreach: OutreachActivity[];
  meetings: DiscoveryMeeting[];
  proposals: Proposal[];
  negotiations: Negotiation[];
  contracts: Contract[];
  tasks: CrmTask[];
  handovers: ProjectHandover[];
  clientAccounts: ClientAccount[];
  documents: CrmDocument[];
  documentCategories: string[];
  auditLogs: AuditLog[];
  pipelineConfig: PipelineStageConfig[];
  serviceCategories: ServiceCategoryConfig[];
  templates: DocumentTemplate[];
  settings: {
    companyName: string;
    website: string;
    defaultCurrency: string;
    stalledDealDays: number;
    fiscalYearStart: string;
    requireMgmtApprovalForWon: boolean;
  };
}
