import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  UserCheck,
  Activity,
  Target,
  Building2,
  Users,
  FileSearch,
  ClipboardCheck,
  Briefcase,
  Network,
  Compass,
  Send,
  CalendarClock,
  FileText,
  Files,
  Scale,
  FileSignature,
  Trophy,
  XCircle,
  Building,
  ArrowRightLeft,
  Wallet,
  TrendingUp,
  RefreshCw,
  CheckSquare,
  ListTodo,
  BellRing,
  Calendar,
  Clock,
  BarChart3,
  PieChart,
  Award,
  LineChart,
  Filter,
  Shield,
  Layers,
  GitBranch,
  BookOpen,
  Settings,
  History,
  Search,
  Bell,
  HelpCircle,
  PanelLeftClose,
  PanelLeft,
  Menu,
  X,
  LogOut,
  Database,
  Plus,
  ChevronDown,
  ChevronRight,
  CornerDownLeft,
  Palette,
} from 'lucide-react';
import type { NavRouteId } from '../types/crm';
import { useCrm } from '../store/crm-context';
import { computeManagementAlerts } from '../lib/crm-logic';
import { canAccessRoute } from '../lib/security-auth';
import { Modal } from './ui/Primitives';
import { Breadcrumbs, DesignSystemModal, RanFurlyLogo, UserAvatar } from './ui/DesignSystem';
import { QuickCreateDrawer, type QuickCreateKind } from './QuickCreateDrawer';

interface NavGroup {
  id: string;
  title: string;
  items: { id: NavRouteId; label: string; icon: React.ComponentType<{ className?: string }> }[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    title: 'Overview',
    items: [
      { id: 'exec-dashboard', label: 'Executive Dashboard', icon: LayoutDashboard },
      { id: 'my-dashboard', label: 'My Dashboard', icon: UserCheck },
      { id: 'activity-feed', label: 'Activity Feed', icon: Activity },
    ],
  },
  {
    id: 'bd',
    title: 'Business Development',
    items: [
      { id: 'companies', label: 'Companies', icon: Building2 },
      { id: 'prospects', label: 'Prospects', icon: Target },
      { id: 'contacts', label: 'Contacts', icon: Users },
      { id: 'opportunities', label: 'Opportunities', icon: Briefcase },
      { id: 'research-reports', label: 'Research Reports', icon: FileSearch },
      { id: 'assessments', label: 'Assessments', icon: ClipboardCheck },
      { id: 'documents', label: 'Documents', icon: Files },
      { id: 'stakeholder-maps', label: 'Stakeholders', icon: Network },
      { id: 'engagement-plans', label: 'Engagement Plans', icon: Compass },
      { id: 'outreach', label: 'Outreach', icon: Send },
      { id: 'discovery-meetings', label: 'Discovery Meetings', icon: CalendarClock },
    ],
  },
  {
    id: 'sales',
    title: 'Sales & Proposals',
    items: [
      { id: 'proposals', label: 'Proposals', icon: FileText },
      { id: 'proposal-documents', label: 'Proposal Documents', icon: Files },
      { id: 'negotiations', label: 'Negotiations', icon: Scale },
      { id: 'contracts', label: 'Contracts', icon: FileSignature },
      { id: 'won-opportunities', label: 'Won Deals', icon: Trophy },
      { id: 'lost-opportunities', label: 'Lost Deals', icon: XCircle },
    ],
  },
  {
    id: 'delivery',
    title: 'Delivery & Clients',
    items: [
      { id: 'active-clients', label: 'Active Clients', icon: Building },
      { id: 'project-handover', label: 'Project Handover', icon: ArrowRightLeft },
      { id: 'client-accounts', label: 'Client Accounts', icon: Wallet },
      { id: 'account-development', label: 'Account Development', icon: TrendingUp },
      { id: 'renewals-expansion', label: 'Renewals & Expansion', icon: RefreshCw },
    ],
  },
  {
    id: 'tasks',
    title: 'Tasks & Schedule',
    items: [
      { id: 'my-tasks', label: 'My Tasks', icon: CheckSquare },
      { id: 'team-tasks', label: 'Team Tasks', icon: ListTodo },
      { id: 'follow-ups', label: 'Follow-ups', icon: BellRing },
      { id: 'task-calendar', label: 'Calendar', icon: Calendar },
      { id: 'deadlines', label: 'Deadlines', icon: Clock },
    ],
  },
  {
    id: 'analytics',
    title: 'Analytics',
    items: [
      { id: 'analytics-bd', label: 'BD Analytics', icon: BarChart3 },
      { id: 'analytics-pipeline', label: 'Pipeline Analytics', icon: Filter },
      { id: 'analytics-proposals', label: 'Proposal Performance', icon: FileText },
      { id: 'analytics-team', label: 'Team Performance', icon: Award },
      { id: 'analytics-revenue', label: 'Revenue Analytics', icon: LineChart },
      { id: 'analytics-conversion', label: 'Conversion Analytics', icon: PieChart },
    ],
  },
  {
    id: 'admin',
    title: 'Administration',
    items: [
      { id: 'admin-team', label: 'Team Management', icon: Users },
      { id: 'admin-roles', label: 'Roles & Permissions', icon: Shield },
      { id: 'admin-services', label: 'Services & Categories', icon: Layers },
      { id: 'admin-pipeline', label: 'Pipeline Configuration', icon: GitBranch },
      { id: 'admin-templates', label: 'Document Templates', icon: BookOpen },
      { id: 'admin-settings', label: 'System Settings', icon: Settings },
      { id: 'admin-audit', label: 'Audit Logs', icon: History },
    ],
  },
];

interface CommandHit {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  meta: string;
  onSelect: () => void;
}

export function Shell({
  route,
  onNavigate,
  onOpenCompany,
  onOpenDesignSystem,
  onQuickCreate,
  designSystemOpen,
  onCloseDesignSystem,
  quickCreateKind,
  onCloseQuickCreate,
  children,
}: {
  route: NavRouteId;
  onNavigate: (r: NavRouteId) => void;
  onOpenCompany: (companyId: string) => void;
  onOpenDesignSystem: () => void;
  onQuickCreate: (kind: QuickCreateKind) => void;
  designSystemOpen: boolean;
  onCloseDesignSystem: () => void;
  quickCreateKind: QuickCreateKind | null;
  onCloseQuickCreate: () => void;
  children: React.ReactNode;
}) {
  const {
    state,
    currentUser,
    permissions,
    signOutWorkspace,
    syncSeedToFirestore,
    toast,
    clearToast,
  } = useCrm();

  const visibleNavGroups = useMemo(() => {
    return NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => canAccessRoute(currentUser.role, item.id, permissions)),
    })).filter((group) => group.items.length > 0);
  }, [currentUser.role, permissions]);

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    overview: true,
    bd: true,
    sales: true,
    delivery: false,
    tasks: true,
    analytics: false,
    admin: false,
  });
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [cmdIndex, setCmdIndex] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const createRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const alerts = useMemo(() => computeManagementAlerts(state), [state]);

  const navCounts = useMemo(() => {
    const activeOpps = state.opportunities.filter(
      (o) => !o.archived && !['Won', 'Lost', 'Nurture'].includes(o.stage)
    ).length;
    const overdueTasks = state.tasks.filter(
      (t) => !t.archived && t.status !== 'Completed' && t.status !== 'Cancelled' && t.dueDate < '2026-12-21'
    ).length;
    const openProposals = state.proposals.filter(
      (p) => !p.archived && ['Submitted', 'Under Review', 'Internal Review'].includes(p.status)
    ).length;
    return {
      opportunities: activeOpps,
      'follow-ups': overdueTasks,
      proposals: openProposals,
    } as Partial<Record<NavRouteId, number>>;
  }, [state.opportunities, state.tasks, state.proposals]);

  // Ensure active route's group stays expanded
  useEffect(() => {
    const ownerGroup = NAV_GROUPS.find((g) => g.items.some((i) => i.id === route));
    if (ownerGroup) {
      setOpenGroups((prev) => (prev[ownerGroup.id] ? prev : { ...prev, [ownerGroup.id]: true }));
    }
  }, [route]);

  // Close popovers on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (createRef.current && !createRef.current.contains(target)) setCreateOpen(false);
      if (notifRef.current && !notifRef.current.contains(target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Global keyboard shortcuts (⌘K / Ctrl+K)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
        setCmdIndex(0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const activeItemLabel = useMemo(() => {
    for (const g of NAV_GROUPS) {
      const found = g.items.find((i) => i.id === route);
      if (found) return { group: g.title, label: found.label };
    }
    return { group: 'Overview', label: 'Executive Dashboard' };
  }, [route]);

  const commandHits = useMemo<CommandHit[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    const hits: CommandHit[] = [];

    if (!q) {
      hits.push(
        { id: 'qc-opp', group: 'Quick Actions', title: 'New Opportunity', subtitle: 'Create a pipeline deal with weighted value', meta: 'Create', onSelect: () => onQuickCreate('opportunity') },
        { id: 'qc-co', group: 'Quick Actions', title: 'New Company', subtitle: 'Add a prospect or account with dedupe check', meta: 'Create', onSelect: () => onQuickCreate('company') },
        { id: 'qc-task', group: 'Quick Actions', title: 'New Follow-up Task', subtitle: 'Assign a due date and owner', meta: 'Create', onSelect: () => onQuickCreate('task') },
        { id: 'qc-ds', group: 'Workspace', title: 'Design System Tokens', subtitle: 'Inspect palette, typography, and components', meta: 'Preview', onSelect: onOpenDesignSystem },
        { id: 'nav-co', group: 'Jump To', title: 'Companies / Accounts', subtitle: 'Open full account directory and 360° profiles', meta: 'Page', onSelect: () => onNavigate('companies') },
        { id: 'nav-op', group: 'Jump To', title: 'Opportunities Pipeline', subtitle: 'Kanban board, table view, and qualification', meta: 'Page', onSelect: () => onNavigate('opportunities') },
        { id: 'nav-docs', group: 'Jump To', title: 'Documents Library', subtitle: 'Centralized repository for .docx, .md, .txt, and .pdf files', meta: 'Page', onSelect: () => onNavigate('documents') },
        { id: 'nav-pr', group: 'Jump To', title: 'Proposals', subtitle: 'Structured proposals and version history', meta: 'Page', onSelect: () => onNavigate('proposals') }
      );
      return hits;
    }

    state.companies
      .filter((c) => !c.archived && (c.name.toLowerCase().includes(q) || c.industry.toLowerCase().includes(q) || c.domainNormalized.includes(q)))
      .slice(0, 5)
      .forEach((c) =>
        hits.push({
          id: `co-${c.id}`,
          group: 'Companies',
          title: c.name,
          subtitle: `${c.industry} · ${c.country}`,
          meta: c.companyCode,
          onSelect: () => onOpenCompany(c.id),
        })
      );
    state.contacts
      .filter((c) => !c.archived && (c.fullName.toLowerCase().includes(q) || c.jobTitle.toLowerCase().includes(q) || c.email.toLowerCase().includes(q)))
      .slice(0, 4)
      .forEach((c) =>
        hits.push({
          id: `ct-${c.id}`,
          group: 'Contacts',
          title: c.fullName,
          subtitle: `${c.jobTitle} · ${c.decisionRole}`,
          meta: 'Contact',
          onSelect: () => onNavigate('contacts'),
        })
      );
    state.opportunities
      .filter((o) => !o.archived && (o.title.toLowerCase().includes(q) || o.oppCode.toLowerCase().includes(q)))
      .slice(0, 5)
      .forEach((o) =>
        hits.push({
          id: `op-${o.id}`,
          group: 'Opportunities',
          title: o.title,
          subtitle: `${o.stage} · $${o.estimatedValue.toLocaleString()}`,
          meta: o.oppCode,
          onSelect: () => onNavigate('opportunities'),
        })
      );
    state.researchReports
      .filter((r) => !r.archived && r.title.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((r) =>
        hits.push({
          id: `rr-${r.id}`,
          group: 'Research Reports',
          title: r.title,
          subtitle: `${r.status}`,
          meta: r.reportCode,
          onSelect: () => onNavigate('research-reports'),
        })
      );
    state.proposals
      .filter((p) => !p.archived && (p.title.toLowerCase().includes(q) || p.proposalCode.toLowerCase().includes(q)))
      .slice(0, 4)
      .forEach((p) =>
        hits.push({
          id: `pr-${p.id}`,
          group: 'Proposals',
          title: p.title,
          subtitle: `${p.status} · $${p.amount.toLocaleString()}`,
          meta: p.proposalCode,
          onSelect: () => onNavigate('proposals'),
        })
      );
    state.tasks
      .filter((t) => !t.archived && t.title.toLowerCase().includes(q))
      .slice(0, 4)
      .forEach((t) =>
        hits.push({
          id: `tk-${t.id}`,
          group: 'Tasks',
          title: t.title,
          subtitle: `${t.status} · Due ${t.dueDate}`,
          meta: t.priority,
          onSelect: () => onNavigate('team-tasks'),
        })
      );

    // Matching pages
    for (const g of NAV_GROUPS) {
      for (const item of g.items) {
        if (item.label.toLowerCase().includes(q)) {
          hits.push({
            id: `nav-${item.id}`,
            group: 'Pages',
            title: item.label,
            subtitle: g.title,
            meta: 'Jump',
            onSelect: () => onNavigate(item.id),
          });
        }
      }
    }

    return hits.slice(0, 14);
  }, [searchQuery, state, onNavigate, onOpenCompany, onOpenDesignSystem, onQuickCreate]);

  useEffect(() => {
    setCmdIndex(0);
  }, [searchQuery, searchOpen]);

  const groupedCommandHits = useMemo(() => {
    const groups: { name: string; items: { hit: CommandHit; flatIndex: number }[] }[] = [];
    commandHits.forEach((hit, flatIndex) => {
      let existing = groups.find((g) => g.name === hit.group);
      if (!existing) {
        existing = { name: hit.group, items: [] };
        groups.push(existing);
      }
      existing.items.push({ hit, flatIndex });
    });
    return groups;
  }, [commandHits]);

  const handleCommandKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCmdIndex((i) => (commandHits.length ? (i + 1) % commandHits.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCmdIndex((i) => (commandHits.length ? (i - 1 + commandHits.length) % commandHits.length : 0));
    } else if (e.key === 'Enter' && commandHits[cmdIndex]) {
      e.preventDefault();
      commandHits[cmdIndex].onSelect();
      setSearchOpen(false);
      setSearchQuery('');
    }
  };

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const quickCreateItems: { label: string; desc: string; onSelect: () => void }[] = [
    { label: 'New Company', desc: 'Prospect or account with dedupe check', onSelect: () => onQuickCreate('company') },
    { label: 'New Contact', desc: 'Stakeholder or decision maker', onSelect: () => onQuickCreate('contact') },
    { label: 'New Opportunity', desc: 'Deal with weighted forecast', onSelect: () => onQuickCreate('opportunity') },
    { label: 'New Task', desc: 'Follow-up or action item', onSelect: () => onQuickCreate('task') },
    { label: 'Log Activity', desc: 'Email, call, or LinkedIn touchpoint', onSelect: () => onQuickCreate('outreach') },
    { label: 'Schedule Meeting', desc: 'Discovery session record', onSelect: () => onQuickCreate('meeting') },
    { label: 'New Research Report', desc: 'Open research workspace', onSelect: () => onNavigate('research-reports') },
    { label: 'New Assessment', desc: 'Open analytical assessments', onSelect: () => onNavigate('assessments') },
    { label: 'New Proposal', desc: 'Open proposal builder', onSelect: () => onNavigate('proposals') },
  ];

  const navContent = (isMobile: boolean) => {
    const isNarrow = collapsed && !isMobile;
    return (
      <div className="flex flex-col h-full">
        {/* Brand header */}
        <div className={`flex items-center ${isNarrow ? 'justify-center px-2' : 'justify-between px-4'} h-[54px] border-b border-[#e0e0e0] shrink-0 bg-white`}>
          {isNarrow ? (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              className="p-1.5 text-[#505050] hover:text-[#b7472a] hover:bg-[#eeece9] rounded-[7px] transition-colors cursor-pointer"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onNavigate('exec-dashboard');
                setMobileOpen(false);
              }}
              aria-label="RanFurly Systems CRM home"
              className="flex items-center min-w-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b7472a]/30 rounded-[6px] py-1"
            >
              <RanFurlyLogo variant="light" height={23} />
            </button>
          )}
          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="p-1.5 text-[#505050] hover:text-[#212121] rounded-[7px] hover:bg-[#eeece9]"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            !collapsed && (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                aria-label="Collapse sidebar"
                className="p-1.5 text-[#6e6c69] hover:text-[#b7472a] rounded-[7px] hover:bg-[#eeece9] transition-colors cursor-pointer"
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </button>
            )
          )}
        </div>

        {/* Nav groups */}
        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-3" aria-label="Main navigation">
          {visibleNavGroups.map((group) => {
            const isOpen = isNarrow ? true : Boolean(openGroups[group.id]);
            const hasActiveChild = group.items.some((i) => i.id === route);
            return (
              <div key={group.id}>
                {!isNarrow && (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center justify-between px-2 py-1 mb-0.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#6e6c69] hover:text-[#b7472a] transition-colors cursor-pointer"
                  >
                    <span className={hasActiveChild && !isOpen ? 'text-[#b7472a]' : ''}>
                      {group.title}
                    </span>
                    {isOpen ? (
                      <ChevronDown className="w-3 h-3 opacity-70" />
                    ) : (
                      <ChevronRight className="w-3 h-3 opacity-70" />
                    )}
                  </button>
                )}
                {isOpen && (
                  <ul className="space-y-0.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = route === item.id;
                      const count = navCounts[item.id];
                      return (
                        <li key={item.id} className="relative group/nav">
                          <button
                            type="button"
                            onClick={() => {
                              onNavigate(item.id);
                              setMobileOpen(false);
                            }}
                            aria-label={item.label}
                            className={`w-full flex items-center gap-2.5 px-2.5 py-[6.5px] rounded-[7px] text-[12px] transition-colors duration-150 cursor-pointer whitespace-nowrap border ${
                              active
                                ? 'bg-[#f8ece8] border-[#e6c8bf] text-[#b7472a] font-semibold'
                                : 'border-transparent text-[#505050] font-medium hover:bg-[#eeece9] hover:text-[#212121]'
                            } ${isNarrow ? 'justify-center px-0' : ''}`}
                          >
                            <Icon className={`w-[14px] h-[14px] shrink-0 ${active ? 'text-[#b7472a]' : 'text-[#6e6c69] group-hover/nav:text-[#b7472a]'}`} />
                            {!isNarrow && (
                              <>
                                <span className="truncate flex-1 text-left">{item.label}</span>
                                {typeof count === 'number' && count > 0 && (
                                  <span
                                    className={`text-[10px] font-bold tabular-nums ${
                                      item.id === 'follow-ups'
                                        ? 'text-[#9a2f2a]'
                                        : active
                                          ? 'text-[#b7472a]'
                                          : 'text-[#6e6c69]'
                                    }`}
                                  >
                                    {count}
                                  </span>
                                )}
                              </>
                            )}
                          </button>
                          {isNarrow && (
                            <span
                              role="tooltip"
                              className="pointer-events-none fixed left-[68px] z-50 hidden group-hover/nav:inline-flex items-center px-2.5 py-1 rounded-[7px] bg-[#1f1e1c] border border-[#35322e] text-[11px] font-semibold text-white whitespace-nowrap -translate-y-7 shadow-[0_10px_24px_rgba(15,14,13,0.22)]"
                            >
                              {item.label}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </nav>

        {/* Bottom User Profile */}
        <div className="p-2.5 border-t border-[#e0e0e0] bg-[#faf9f7] shrink-0">
          <button
            type="button"
            onClick={() => {
              setProfileOpen(true);
              setNotifOpen(false);
              setCreateOpen(false);
            }}
            aria-label="Manage workspace profile"
            className={`w-full flex items-center gap-2.5 p-2 rounded-[7px] hover:bg-[#eeece9] transition-colors cursor-pointer ${
              isNarrow ? 'justify-center' : ''
            }`}
          >
            <UserAvatar initials={currentUser.initials} name={currentUser.fullName} size="sm" />
            {!isNarrow && (
              <div className="min-w-0 text-left flex-1">
                <p className="text-[12px] font-semibold text-[#212121] truncate leading-tight">
                  {currentUser.fullName}
                </p>
                <p className="text-[10px] font-medium text-[#6e6c69] truncate mt-0.5">{currentUser.role}</p>
              </div>
            )}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="h-screen w-full overflow-hidden flex bg-[#f7f5f2] text-[#212121]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-[#e0e0e0] bg-white transition-[width] duration-200 ${
          collapsed ? 'w-[60px]' : 'w-[244px]'
        }`}
      >
        {navContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-[#171615]/35 backdrop-blur-[2px] flex"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <aside className="w-[256px] max-w-[85vw] h-full bg-white border-r border-[#e0e0e0] shadow-[0_18px_44px_rgba(23,22,21,0.14)]">
            {navContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Bar (54px) */}
        <header className="h-[54px] border-b border-[#e0e0e0] bg-white px-4 lg:px-7 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 rounded-[7px] text-[#505050] hover:text-[#212121] hover:bg-[#eeece9]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="hidden sm:block min-w-0">
              <Breadcrumbs
                items={[
                  { label: activeItemLabel.group, onClick: () => onNavigate('exec-dashboard') },
                  { label: activeItemLabel.label },
                ]}
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Command Search Trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Open global search"
              className="flex items-center gap-2 px-2.5 py-[6px] text-xs font-medium text-[#505050] bg-[#faf9f7] border border-[#d6d3cf] rounded-[7px] hover:border-[#b3b1ae] hover:text-[#212121] transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-[#6e6c69]" />
              <span className="hidden md:inline whitespace-nowrap">Search or jump...</span>
              <span className="hidden md:inline text-[10px] font-mono text-[#6e6c69] bg-[#eeece9] border border-[#e0e0e0] px-1 rounded ml-2">⌘K</span>
            </button>

            {/* Quick Create Dropdown */}
            <div className="relative" ref={createRef}>
              <button
                type="button"
                onClick={() => {
                  setCreateOpen((v) => !v);
                  setNotifOpen(false);
                  setProfileOpen(false);
                }}
                aria-label="Quick create menu"
                className="flex items-center gap-1 px-2.5 py-[6px] text-xs font-bold rounded-[7px] border border-[#b7472a] bg-[#b7472a] text-white hover:bg-[#963820] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-white" />
                <span className="hidden sm:inline">New</span>
              </button>
              {createOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white border border-[#e0e0e0] rounded-[9px] shadow-[0_12px_28px_rgba(33,33,33,0.08)] z-40 overflow-hidden py-1 rf-enter">
                  <p className="px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#6e6c69]">Quick Create</p>
                  {quickCreateItems.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setCreateOpen(false);
                        item.onSelect();
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-[#eeece9] transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-[#212121]">{item.label}</p>
                      <p className="text-[11px] text-[#6e6c69] mt-0.5">{item.desc}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Alerts Bell */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setCreateOpen(false);
                  setProfileOpen(false);
                }}
                aria-label="View notifications and alerts"
                className="relative p-1.5 rounded-[7px] text-[#505050] hover:text-[#b7472a] hover:bg-[#eeece9] transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {alerts.length > 0 && (
                  <span className="absolute top-0 right-0 min-w-[15px] h-[15px] px-1 rounded-full text-[9px] font-bold bg-[#9a2f2a] text-white flex items-center justify-center leading-none">
                    {alerts.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-[#e0e0e0] rounded-[9px] shadow-[0_12px_28px_rgba(33,33,33,0.08)] z-40 overflow-hidden rf-enter">
                  <div className="px-4 py-2.5 border-b border-[#e0e0e0] bg-[#faf9f7] flex items-center justify-between">
                    <span className="text-xs font-bold text-[#212121]">Attention Required</span>
                    <span className="text-[11px] font-semibold text-[#505050] tabular-nums">{alerts.length} open</span>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#e0e0e0]">
                    {alerts.length === 0 ? (
                      <p className="p-4 text-xs text-[#6e6c69]">No overdue tasks or stalled opportunities.</p>
                    ) : (
                      alerts.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            if (a.entityType === 'task') onNavigate('follow-ups');
                            else if (a.entityType === 'proposal') onNavigate('proposals');
                            else onNavigate('opportunities');
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-[#f7f5f2] transition-colors cursor-pointer"
                        >
                          <p className={`text-[11px] font-bold ${a.severity === 'High' ? 'text-[#9a2f2a]' : 'text-[#8a6128]'}`}>
                            {a.category}
                          </p>
                          <p className="text-xs text-[#212121] mt-0.5 leading-snug">{a.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Help */}
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="Open help guide"
              className="p-1.5 rounded-[7px] text-[#505050] hover:text-[#b7472a] hover:bg-[#eeece9] transition-colors cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            {/* User Avatar Menu */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                  setCreateOpen(false);
                }}
                aria-label="Open user profile menu"
                className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-[7px] border border-[#e0e0e0] bg-white hover:bg-[#eeece9] hover:border-[#b3b1ae] transition-colors cursor-pointer"
              >
                <UserAvatar initials={currentUser.initials} name={currentUser.fullName} size="xs" />
                <span className="hidden xl:inline text-xs font-semibold text-[#212121] whitespace-nowrap">
                  {currentUser.fullName}
                </span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-white border border-[#e0e0e0] rounded-[9px] shadow-[0_12px_28px_rgba(33,33,33,0.08)] z-40 overflow-hidden rf-enter">
                  <div className="px-4 py-3 border-b border-[#e0e0e0] bg-[#faf9f7]">
                    <p className="text-xs font-bold text-[#212121]">{currentUser.fullName}</p>
                    <p className="text-[11px] font-medium text-[#505050] mt-0.5">{currentUser.role}</p>
                    {currentUser.email && (
                      <p className="text-[11px] text-[#6e6c69] mt-1 truncate">{currentUser.email}</p>
                    )}
                    <p className="text-[10px] font-semibold text-[#2f684e] mt-1.5">
                      Verified invitation-only session
                    </p>
                  </div>

                  <div className="p-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onOpenDesignSystem();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-[#35322e] hover:bg-[#eeece9] hover:text-[#b7472a] rounded-[7px] cursor-pointer"
                    >
                      <Palette className="w-3.5 h-3.5 text-[#b7472a]" />
                      <span>View Design System</span>
                    </button>
                    {currentUser.role === 'Administrator' && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          void syncSeedToFirestore();
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-[#212121] hover:bg-[#eeece9] rounded-[7px] cursor-pointer"
                      >
                        <Database className="w-3.5 h-3.5 text-[#b7472a]" />
                        <span>Initialize Firestore Sample Data</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        void signOutWorkspace();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-semibold text-[#9a2f2a] hover:bg-[#fbf1f0] rounded-[7px] cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Workspace Content */}
        <main className="flex-1 overflow-y-auto px-4 py-6 lg:px-8 lg:py-6">
          <div className="max-w-[1440px] mx-auto rf-enter">{children}</div>
        </main>
      </div>

      {/* Command Palette (⌘K) */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-start justify-center pt-[12vh] bg-[#171615]/35 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Global Command Search"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSearchOpen(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setSearchOpen(false);
          }}
        >
          <div className="w-full max-w-xl bg-white border border-[#e0e0e0] rounded-[11px] shadow-[0_18px_44px_rgba(23,22,21,0.14)] overflow-hidden rf-enter">
            <div className="flex items-center gap-3 px-4 py-3 border-b border-[#e0e0e0]">
              <Search className="w-4 h-4 text-[#6e6c69] shrink-0" />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleCommandKeyDown}
                placeholder="Search companies, contacts, deals, proposals, or jump to a page..."
                className="flex-1 bg-transparent text-sm font-medium text-[#212121] placeholder:text-[#6e6c69] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="text-[10px] font-mono text-[#6e6c69] border border-[#d6d3cf] bg-[#eeece9] px-1.5 py-0.5 rounded hover:text-[#212121] cursor-pointer"
              >
                ESC
              </button>
            </div>
            <div className="max-h-[55vh] overflow-y-auto p-2 space-y-3">
              {groupedCommandHits.length === 0 ? (
                <p className="text-xs text-[#6e6c69] py-8 text-center">
                  No matching records found for “{searchQuery}”.
                </p>
              ) : (
                groupedCommandHits.map((group) => (
                  <div key={group.name}>
                    <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-[0.08em] text-[#6e6c69]">{group.name}</p>
                    <div className="space-y-0.5">
                      {group.items.map(({ hit, flatIndex }) => {
                        const active = flatIndex === cmdIndex;
                        return (
                          <button
                            key={hit.id}
                            type="button"
                            onMouseEnter={() => setCmdIndex(flatIndex)}
                            onClick={() => {
                              hit.onSelect();
                              setSearchOpen(false);
                              setSearchQuery('');
                            }}
                            className={`w-full flex items-center justify-between gap-4 px-2.5 py-2 rounded-[7px] text-left transition-colors cursor-pointer ${
                              active ? 'bg-[#f8ece8] text-[#b7472a]' : 'text-[#212121] hover:bg-[#eeece9]'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold truncate">{hit.title}</p>
                              <p className="text-[11px] text-[#6e6c69] truncate">{hit.subtitle}</p>
                            </div>
                            <span className="flex items-center gap-2 shrink-0">
                              <span className="text-[10px] font-mono text-[#6e6c69]">{hit.meta}</span>
                              {active && <CornerDownLeft className="w-3 h-3 text-[#b7472a]" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="px-4 py-2 border-t border-[#e0e0e0] bg-[#eeece9] flex items-center justify-between text-[10px] font-medium text-[#505050]">
              <span>↑↓ Navigate · Enter Select</span>
              <span>RanFurly Command</span>
            </div>
          </div>
        </div>
      )}

      {/* Help Modal */}
      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="RanFurly CRM Workspace Guide"
        subtitle="Business-first lifecycle methodology and keyboard shortcuts"
      >
        <div className="space-y-4 text-xs text-[#505050] leading-relaxed">
          <p>
            This workspace manages RanFurly Systems’ end-to-end business development process—from initial company research and evidence-classified assessments through 14-stage opportunity qualification, versioned proposals, negotiations, contracts, and delivery handovers.
          </p>
          <div className="border-t border-[#e0e0e0] pt-3 space-y-1.5">
            <p className="font-bold text-[#212121]">Operational Safeguards</p>
            <p>Company deduplication checks normalized domain and corporate name before creation.</p>
            <p>Research findings distinguish Verified, Observed, Inferred, Unverified, and Opportunity evidence.</p>
            <p>Proposal revisions retain immutable prior versions automatically.</p>
            <p>Marking opportunities Won requires Management, Finance, or Administrator authorization.</p>
          </div>
          <div className="border-t border-[#e0e0e0] pt-3 flex items-center justify-between">
            <p>Press <span className="font-mono font-bold text-[#b7472a]">⌘K</span> or <span className="font-mono font-bold text-[#b7472a]">Ctrl+K</span> to open Command Search.</p>
            <button
              type="button"
              onClick={() => {
                setHelpOpen(false);
                onOpenDesignSystem();
              }}
              className="font-bold text-[#b7472a] hover:underline cursor-pointer"
            >
              Open Design System
            </button>
          </div>
        </div>
      </Modal>

      {/* Design System Preview Sheet */}
      <DesignSystemModal open={designSystemOpen} onClose={onCloseDesignSystem} />

      {/* Global Quick Create Slide-Over Drawer */}
      <QuickCreateDrawer
        kind={quickCreateKind}
        onClose={onCloseQuickCreate}
        onNavigate={onNavigate}
        onOpenCompany={onOpenCompany}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-[90] flex items-center gap-3 px-4 py-2.5 rounded-[7px] border text-xs font-semibold shadow-[0_10px_24px_rgba(23,22,21,0.09)] rf-enter ${
            toast.tone === 'error'
              ? 'bg-[#fbf1f0] border-[#e6c2be] text-[#9a2f2a]'
              : toast.tone === 'info'
                ? 'bg-[#edf1f4] border-[#c9d4dc] text-[#465f6e]'
                : 'bg-[#eef5f1] border-[#cde0d6] text-[#2f684e]'
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={clearToast}
            aria-label="Dismiss notification"
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
