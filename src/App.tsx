/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import type { NavRouteId } from './types/crm';
import { CrmProvider, useCrm } from './store/crm-context';
import { canAccessRoute } from './lib/security-auth';
import { ErrorBoundary } from './components/ui/Primitives';
import { SignInGate } from './components/SignInGate';
import { Shell } from './components/Shell';
import { LoadingSkeleton, RanFurlyLogo } from './components/ui/DesignSystem';
import type { QuickCreateKind } from './components/QuickCreateDrawer';
import {
  ActivityFeedView,
  ExecutiveDashboardView,
  MyDashboardView,
} from './components/views/OverviewViews';
import { CompaniesListView, CompanyProfileView } from './components/views/CompanyViews';
import {
  AssessmentsView,
  ContactsView,
  ResearchReportsView,
  StakeholderMapsView,
} from './components/views/ContactsAndIntelViews';
import {
  OpportunitiesView,
  WonLostOpportunitiesView,
} from './components/views/OpportunitiesViews';
import {
  DiscoveryMeetingsView,
  EngagementPlansView,
  OutreachView,
} from './components/views/EngagementViews';
import {
  ContractsView,
  NegotiationsView,
  ProposalsView,
} from './components/views/SalesProposalViews';
import {
  ActiveClientsView,
  ProjectHandoverView,
} from './components/views/DeliveryClientViews';
import { TasksView } from './components/views/TasksViews';
import { AnalyticsView } from './components/views/AnalyticsViews';
import {
  AdminAuditLogsView,
  AdminPipelineView,
  AdminRolesView,
  AdminServicesView,
  AdminSettingsView,
  AdminTeamView,
  AdminTemplatesView,
} from './components/views/AdminViews';
import { DocumentsLibraryView } from './components/views/DocumentsLibraryView';

function RouteDeniedState({ role }: { role: string }) {
  return (
    <div className="max-w-lg mx-auto mt-16 bg-white border border-[#e0e0e0] rounded-[9px] p-8 text-center">
      <div className="w-10 h-10 rounded-[7px] bg-[#fbf1f0] border border-[#e6c2be] text-[#9a2f2a] flex items-center justify-center mx-auto mb-4">
        <Lock className="w-4 h-4" />
      </div>
      <h2 className="font-display text-lg font-bold text-[#212121]">Restricted Module</h2>
      <p className="text-xs text-[#505050] mt-2 leading-relaxed">
        Your current role (<span className="font-semibold text-[#212121]">{role}</span>) does not have permission to access this module. Contact a RanFurly administrator if you require elevated access.
      </p>
    </div>
  );
}

function CrmWorkspace() {
  const { mode, authReady, loadingData, currentUser, permissions } = useCrm();
  const [route, setRoute] = useState<NavRouteId>('exec-dashboard');
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [designSystemOpen, setDesignSystemOpen] = useState(false);
  const [quickCreateKind, setQuickCreateKind] = useState<QuickCreateKind | null>(null);

  // Move non-executive roles off Executive Dashboard automatically on login or role change
  useEffect(() => {
    if (mode === 'authorized' && route === 'exec-dashboard' && !permissions.viewExecutiveDashboard) {
      setRoute('my-dashboard');
    }
  }, [mode, route, permissions.viewExecutiveDashboard]);

  // Never mount the CRM shell or expose data until authorization succeeds
  if (!authReady || mode === 'loading') {
    return (
      <div className="min-h-screen bg-[#f7f5f2] flex flex-col items-center justify-center gap-4 px-6">
        <RanFurlyLogo variant="light" height={28} />
        <p className="text-xs font-medium text-[#505050]">Verifying workspace authorization...</p>
      </div>
    );
  }

  if (mode !== 'authorized') {
    return <SignInGate />;
  }

  const navigate = (nextRoute: NavRouteId) => {
    setSelectedCompanyId(null);
    setRoute(nextRoute);
  };

  const openCompany = (companyId: string) => {
    setSelectedCompanyId(companyId);
    setRoute('companies');
  };

  const renderPage = () => {
    if (loadingData) {
      return <LoadingSkeleton rows={4} />;
    }

    if (!canAccessRoute(currentUser.role, route, permissions)) {
      return <RouteDeniedState role={currentUser.role} />;
    }

    if (selectedCompanyId) {
      return (
        <CompanyProfileView
          companyId={selectedCompanyId}
          onBack={() => setSelectedCompanyId(null)}
        />
      );
    }

    switch (route) {
      case 'exec-dashboard':
        return (
          <ExecutiveDashboardView
            onNavigate={navigate}
            onOpenCompany={openCompany}
            onNewOpportunity={() => setQuickCreateKind('opportunity')}
            onOpenDesignSystem={() => setDesignSystemOpen(true)}
          />
        );
      case 'my-dashboard':
        return <MyDashboardView onNavigate={navigate} onOpenCompany={openCompany} />;
      case 'activity-feed':
        return <ActivityFeedView />;
      case 'prospects':
        return <CompaniesListView prospectsOnly onOpenCompany={openCompany} />;
      case 'companies':
        return <CompaniesListView onOpenCompany={openCompany} />;
      case 'contacts':
        return <ContactsView onOpenCompany={openCompany} />;
      case 'research-reports':
        return <ResearchReportsView />;
      case 'assessments':
        return <AssessmentsView />;
      case 'documents':
        return <DocumentsLibraryView onNavigate={navigate} onOpenCompany={openCompany} />;
      case 'opportunities':
        return <OpportunitiesView onOpenCompany={openCompany} />;
      case 'stakeholder-maps':
        return <StakeholderMapsView />;
      case 'engagement-plans':
        return <EngagementPlansView />;
      case 'outreach':
        return <OutreachView />;
      case 'discovery-meetings':
        return <DiscoveryMeetingsView />;
      case 'proposals':
        return <ProposalsView />;
      case 'proposal-documents':
        return <ProposalsView documentsMode />;
      case 'negotiations':
        return <NegotiationsView />;
      case 'contracts':
        return <ContractsView />;
      case 'won-opportunities':
        return <WonLostOpportunitiesView mode="won" />;
      case 'lost-opportunities':
        return <WonLostOpportunitiesView mode="lost" />;
      case 'active-clients':
        return <ActiveClientsView mode="clients" onOpenCompany={openCompany} />;
      case 'project-handover':
        return <ProjectHandoverView />;
      case 'client-accounts':
        return <ActiveClientsView mode="accounts" onOpenCompany={openCompany} />;
      case 'account-development':
        return <ActiveClientsView mode="development" onOpenCompany={openCompany} />;
      case 'renewals-expansion':
        return <ActiveClientsView mode="renewals" onOpenCompany={openCompany} />;
      case 'my-tasks':
        return <TasksView mode="mine" />;
      case 'team-tasks':
        return <TasksView mode="team" />;
      case 'follow-ups':
        return <TasksView mode="follow-ups" />;
      case 'task-calendar':
        return <TasksView mode="calendar" />;
      case 'deadlines':
        return <TasksView mode="deadlines" />;
      case 'analytics-bd':
        return <AnalyticsView mode="bd" />;
      case 'analytics-pipeline':
        return <AnalyticsView mode="pipeline" />;
      case 'analytics-proposals':
        return <AnalyticsView mode="proposals" />;
      case 'analytics-team':
        return <AnalyticsView mode="team" />;
      case 'analytics-revenue':
        return <AnalyticsView mode="revenue" />;
      case 'analytics-conversion':
        return <AnalyticsView mode="conversion" />;
      case 'admin-team':
        return <AdminTeamView />;
      case 'admin-roles':
        return <AdminRolesView />;
      case 'admin-services':
        return <AdminServicesView />;
      case 'admin-pipeline':
        return <AdminPipelineView />;
      case 'admin-templates':
        return <AdminTemplatesView />;
      case 'admin-settings':
        return <AdminSettingsView />;
      case 'admin-audit':
        return <AdminAuditLogsView />;
      default:
        return (
          <MyDashboardView onNavigate={navigate} onOpenCompany={openCompany} />
        );
    }
  };

  return (
    <Shell
      route={route}
      onNavigate={navigate}
      onOpenCompany={openCompany}
      onOpenDesignSystem={() => setDesignSystemOpen(true)}
      onQuickCreate={(k) => setQuickCreateKind(k)}
      designSystemOpen={designSystemOpen}
      onCloseDesignSystem={() => setDesignSystemOpen(false)}
      quickCreateKind={quickCreateKind}
      onCloseQuickCreate={() => setQuickCreateKind(null)}
    >
      {renderPage()}
    </Shell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CrmProvider>
        <CrmWorkspace />
      </CrmProvider>
    </ErrorBoundary>
  );
}
