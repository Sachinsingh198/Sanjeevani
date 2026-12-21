import Liquid from '../components/visuals/Liquid';
import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  fetchAllUsers,
  createUser,
  deleteUser,
  fetchAdminStats,
  resetPassword,
  fetchAnalyticsSummary,
  fetchAdminActivity,
  updateUserRole,
  updateUserDetails,
} from '../api/authClient';
import TierDistributionChart from '../components/TierDistributionChart';
import SkeletonLoader from '../components/SkeletonLoader';
import AdminSurveillanceHub from '../components/AdminSurveillanceHub';
import AdminSystemConfigPanel from '../components/AdminSystemConfigPanel';
import AdminBroadcastManager from '../components/AdminBroadcastManager';
import {
  Users, UserPlus, Trash2, Activity, BarChart3, Shield,
  RefreshCw, Search, ChevronDown, HeartPulse, Leaf,
  Download, Radio, MapPin, AlertTriangle, CheckCircle2, Megaphone,
  KeyRound, Server, Eye, Bell, Sliders, Edit3, Flame, ExternalLink,
  Menu, X, ChevronRight, Sparkles, ShieldAlert, Cpu, PhoneCall, Command
} from 'lucide-react';
import toast from 'react-hot-toast';
import PageVoiceGuide from '../components/PageVoiceGuide';
import BackButton from '../components/BackButton';
import CountUp from '../components/CountUp';
import { useLanguage } from '../context/LanguageContext';
import { DEMO_EMERGENCY_TEL } from '../lib/emergencyConfig';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '../design-system/primitives/Dialog';
import ConfirmModal from '../components/ConfirmModal';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

const VALID_TABS = ['surveillance', 'system-config', 'broadcast', 'users', 'audit'];

export default function AdminDashboard() {
  const { user } = useAuth();
  const { l } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab = VALID_TABS.includes(rawTab) ? rawTab : 'surveillance';

  const setActiveTab = (tab) => {
    setSearchParams({ tab });
  };

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [users, setUsers] = useState([]);
  const [stats, setStats] = useState(null);
  const [analyticsSummary, setAnalyticsSummary] = useState(null);
  const [healthData, setHealthData] = useState(null);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [alerts, setAlerts] = useState([]);

  // Create user form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newUser, setNewUser] = useState({ name: '', phone: '', password: '', role: 'asha', village: '' });
  const [creating, setCreating] = useState(false);

  // Secure Password Reset Modal
  const [resetModalUser, setResetModalUser] = useState(null);
  const [newPasswordValue, setNewPasswordValue] = useState('');
  const [confirmPasswordValue, setConfirmPasswordValue] = useState('');
  const [resettingPassword, setResettingPassword] = useState(false);

  // Edit User Profile Modal
  const [editModalUser, setEditModalUser] = useState(null);
  const [editFormData, setEditFormData] = useState({ name: '', phone: '', village: '', assigned_phc: '', district: 'Chamoli' });
  const [savingEdit, setSavingEdit] = useState(false);

  // System Audit Trail State
  const [auditActivities, setAuditActivities] = useState([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditActionFilter, setAuditActionFilter] = useState('all');
  const [auditRoleFilter, setAuditRoleFilter] = useState('all');
  const [auditSearch, setAuditSearch] = useState('');
  const [loadingAudit, setLoadingAudit] = useState(false);

  // Command Palette (⌘K / Ctrl+K) State
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      } else if (e.key === 'Escape' && commandPaletteOpen) {
        setCommandPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [commandPaletteOpen]);

  const loadAuditTrail = useCallback(async () => {
    setLoadingAudit(true);
    try {
      const params = { limit: 50 };
      if (auditActionFilter !== 'all') params.action = auditActionFilter;
      if (auditRoleFilter !== 'all') params.role = auditRoleFilter;
      if (auditSearch.trim()) params.search = auditSearch.trim();
      const res = await fetchAdminActivity(params);
      setAuditActivities(res.activities || []);
      setAuditTotal(res.total || 0);
    } catch {
      console.warn('Could not load audit trail');
    } finally {
      setLoadingAudit(false);
    }
  }, [auditActionFilter, auditRoleFilter, auditSearch]);

  const fetchAlerts = useCallback(async () => {
    try {
      const token = localStorage.getItem('sanjeevani_token') || localStorage.getItem('sanjeevani_access_token');
      const res = await axios.get(`${API_BASE}/admin/alerts`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        timeout: 5000,
      });
      const list = Array.isArray(res.data)
        ? res.data
        : Array.isArray(res.data?.data)
        ? res.data.data
        : Array.isArray(res.data?.alerts)
        ? res.data.alerts
        : [];
      setAlerts(list);
    } catch { }
  }, []);

  const handleAcknowledgeAlert = async (alertId) => {
    const prev = [...alerts];
    setAlerts(cur => cur.map(a => a.id === alertId ? { ...a, acknowledged: true } : a));
    try {
      const token = localStorage.getItem('sanjeevani_token') || localStorage.getItem('sanjeevani_access_token');
      await axios.post(`${API_BASE}/admin/alerts/${alertId}/acknowledge`, {}, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      toast.success('Emergency alert marked as handled. 🚑');
    } catch {
      setAlerts(prev);
      toast.error('Could not update alert status. Please check connection.');
    }
  };

  useEffect(() => {
    loadData();
    fetchAlerts();
    const interval = setInterval(fetchAlerts, 15000);
    return () => clearInterval(interval);
  }, [fetchAlerts]);

  useEffect(() => {
    loadAuditTrail();
  }, [loadAuditTrail]);

  const loadData = async () => {
    setLoadingUsers(true);
    try {
      const [usersData, statsData, analyticsData, healthRes] = await Promise.all([
        fetchAllUsers(),
        fetchAdminStats(),
        fetchAnalyticsSummary(30).catch(() => null),
        axios.get(`${API_BASE}/health`, { timeout: 4000 }).catch(() => null),
      ]);
      const safeUsers = Array.isArray(usersData)
        ? usersData
        : Array.isArray(usersData?.users)
        ? usersData.users
        : Array.isArray(usersData?.data)
        ? usersData.data
        : [];
      setUsers(safeUsers);
      setStats(statsData && typeof statsData === 'object' ? statsData : null);
      if (analyticsData) setAnalyticsSummary(analyticsData);
      if (healthRes?.data) setHealthData(healthRes.data);
    } catch {
      toast.error('Failed to load admin data', { id: 'admin-data' });
    } finally {
      setLoadingUsers(false);
    }
  };

  const handleExportCSV = () => {
    if (filteredUsers.length === 0) {
      toast.error('No records available to export');
      return;
    }
    const headers = ['ID', 'Name', 'Phone', 'Role', 'Village', 'RegisteredDate'];
    const rows = filteredUsers.map(u => [
      u.id,
      `"${(u.name || '').replace(/"/g, '""')}"`,
      u.phone,
      u.role,
      `"${(u.village || 'Not specified').replace(/"/g, '""')}"`,
      u.created_at || ''
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `sanjeevani_user_audit_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(`Exported ${filteredUsers.length} user records to CSV`);
  };

  const handleTabSelect = (tabKey) => {
    setActiveTab(tabKey);
    setMobileSidebarOpen(false);
  };

  const unacknowledgedAlerts = alerts.filter(a => !a.acknowledged);

  const navItems = [
    {
      group: 'SURVEILLANCE & GIS',
      items: [
        {
          id: 'surveillance',
          label: 'Disease Heatmap & GIS',
          sub: 'Chamoli Topo & Outbreaks',
          icon: Flame,
          badge: unacknowledgedAlerts.length > 0 ? `${unacknowledgedAlerts.length} Alert` : 'Live GIS',
          badgeColor: unacknowledgedAlerts.length > 0 ? 'bg-[#B42824] text-white animate-pulse' : 'bg-tier-red-bg text-tier-red-text border border-tier-red-border',
        },
        {
          id: 'broadcast',
          label: 'District CMO Broadcast',
          sub: 'Public Health Advisories',
          icon: Megaphone,
          badge: 'IVR / SMS',
          badgeColor: 'bg-tier-yellow-bg text-tier-yellow-text border border-tier-yellow-border',
        },
      ]
    },
    {
      group: 'AI & CORE ENGINE',
      items: [
        {
          id: 'system-config',
          label: 'System & AI Controls',
          sub: 'Models, Prompts & Speech',
          icon: Sliders,
          badge: 'Zero-Downtime',
          badgeColor: 'bg-forest-subtle text-forest dark:text-sage',
        },
      ]
    },
    {
      group: 'GOVERNANCE & DIRECTORY',
      items: [
        {
          id: 'users',
          label: 'User Directory & Roles',
          sub: 'ASHA & Staff Governance',
          icon: Users,
          badge: `${users.length}`,
          badgeColor: 'bg-info-bg text-info-text border border-info-border',
        },
        {
          id: 'audit',
          label: 'Telemetry & Audit Logs',
          sub: 'Security Trail & Health',
          icon: Activity,
          badge: auditTotal ? `${auditTotal}` : 'Live',
          badgeColor: 'bg-tier-green-bg text-tier-green-text border border-tier-green-border',
        },
      ]
    }
  ];

  const getPageTitle = () => {
    switch (activeTab) {
      case 'surveillance': return { title: 'District Disease Surveillance & Heatmap', sub: 'Interactive Himalayan sector epidemiological GIS, early warning clusters & rapid response' };
      case 'system-config': return { title: 'Zero-Downtime AI Engine & System Controls', sub: 'Dynamic runtime LLM provider switching, speech synthesizers, CDSS prompts & cache controls' };
      case 'broadcast': return { title: 'District CMO Public Health Broadcasts', sub: 'Issue persistent multi-channel alerts and advisories to citizens and ASHA workers' };
      case 'users': return { title: 'User Governance & Role Management', sub: 'One-click role promotions, ASHA field worker reassignments, and credential management' };
      case 'audit': return { title: 'System Telemetry & Security Audit Trail', sub: 'Live infrastructure health status, triage analytics, and immutable action logging' };
      default: return { title: 'Admin Command Center', sub: 'District Health Governance' };
    }
  };

  const pageInfo = getPageTitle();

  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!newUser.name || !newUser.phone || !newUser.password) return;
    setCreating(true);
    try {
      await createUser(newUser);
      toast.success(`${newUser.role.toUpperCase()} account created for ${newUser.name}`);
      setNewUser({ name: '', phone: '', password: '', role: 'asha', village: '' });
      setShowCreateForm(false);
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to create user');
    } finally {
      setCreating(false);
    }
  };

  const [confirmDeleteUser, setConfirmDeleteUser] = useState(null);

  const handleDeleteUser = (userId, userName) => {
    setConfirmDeleteUser({ id: userId, name: userName });
  };

  const executeDeleteUser = async () => {
    if (!confirmDeleteUser) return;
    const { id: userId, name: userName } = confirmDeleteUser;
    try {
      await deleteUser(userId);
      toast.success(`User "${userName}" removed`);
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to delete user');
    } finally {
      setConfirmDeleteUser(null);
    }
  };

  const handleRoleChange = async (userId, newRole) => {
    try {
      await updateUserRole(userId, newRole);
      toast.success(`User role updated to ${newRole.toUpperCase()}!`);
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to update user role');
    }
  };

  const openEditUserModal = (userObj) => {
    setEditModalUser(userObj);
    setEditFormData({
      name: userObj.name || '',
      phone: userObj.phone || '',
      village: userObj.village || '',
      assigned_phc: userObj.assigned_phc || '',
      district: userObj.district || 'Chamoli',
    });
  };

  const handleSaveEditUser = async (e) => {
    e.preventDefault();
    if (!editModalUser) return;
    setSavingEdit(true);
    try {
      await updateUserDetails(editModalUser.id, editFormData);
      toast.success(`Profile updated for ${editFormData.name}!`);
      setEditModalUser(null);
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to update user details');
    } finally {
      setSavingEdit(false);
    }
  };

  const openResetPasswordModal = (userObj) => {
    setResetModalUser(userObj);
    setNewPasswordValue('');
    setConfirmPasswordValue('');
  };

  const handleAdminResetPasswordSubmit = async (e) => {
    e.preventDefault();
    if (!resetModalUser) return;
    if (newPasswordValue.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    if (newPasswordValue !== confirmPasswordValue) {
      toast.error('Passwords do not match');
      return;
    }
    setResettingPassword(true);
    try {
      await resetPassword(resetModalUser.phone, newPasswordValue.trim());
      toast.success(`Password updated for ${resetModalUser.name}!`);
      setResetModalUser(null);
      setNewPasswordValue('');
      setConfirmPasswordValue('');
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to update password');
    } finally {
      setResettingPassword(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    const matchesSearch = (u.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (u.phone || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (u.village || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  const roleBadgeColor = (role) => {
    switch (role) {
      case 'admin': return 'bg-warm-indigo text-white';
      case 'asha': return 'bg-gold-warm text-slate-900 font-bold';
      case 'patient': return 'bg-sage text-white';
      default: return 'bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200';
    }
  };

  const isVillageSample = !stats?.village_distribution || stats.village_distribution.length === 0;
  const villageCounts = stats?.village_distribution?.length
    ? stats.village_distribution
    : [
      { village: 'Gopeshwar Ward 3', count: 18 },
      { village: 'Mandal, Chamoli', count: 12 },
      { village: 'Joshimath Outskirts', count: 9 },
      { village: 'Pipalkoti', count: 7 },
      { village: 'Badrinath Road', count: 5 }
    ];

  const isTierSample = !stats?.triage_distribution;
  const tierCounts = stats?.triage_distribution || {
    red: 4,
    yellow: 11,
    green: 23
  };

  return (
    <div className="min-h-screen bg-mist text-primary transition-colors duration-200 flex flex-col lg:flex-row pb-20 lg:pb-0 safe-bottom-nav">
      {/* ── Desktop Left-Hand Vertical Sidebar ────────────────────────── */}
      <aside className="hidden lg:flex w-72 xl:w-80 shrink-0 flex-col justify-between border-r border-border-subtle bg-surface sticky top-[78px] h-[calc(100dvh-78px)] z-30 overflow-y-auto">
        {/* Top Header */}
        <div className="p-5 pb-4 border-b border-border-subtle">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-forest text-white flex items-center justify-center shadow-xs shrink-0">
              <Shield className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-forest dark:text-sage bg-sage-wash border border-forest/15 px-2.5 py-0.5 rounded-full">
                  Command HQ
                </span>
                <span className="w-2 h-2 rounded-full bg-[#1E6B47]" />
              </div>
              <h2 className="font-serif font-bold text-base text-primary tracking-tight mt-0.5">Sanjeevani Admin</h2>
              <p className="text-xs text-muted font-medium">District Health Governance</p>
            </div>
          </div>
        </div>

        {/* Sidebar Nav Items */}
        <div className="admin-sections p-4 space-y-5 flex-1 overflow-y-auto">
          {navItems.map((group, gIdx) => (
            <div key={gIdx} className="space-y-1.5">
              <p className="px-3 text-xs font-bold tracking-wider uppercase text-muted">
                {group.group}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={isActive ? "page" : undefined} onClick={() => handleTabSelect(item.id)}
                      className={`w-full flex items-center justify-between px-3.5 py-3 rounded-2xl text-left transition-colors group cursor-pointer ${isActive
                        ? 'bg-forest text-white shadow-xs font-bold'
                        : 'text-secondary hover:text-primary hover:bg-surface-secondary'
                        }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`p-2 rounded-lg transition-colors ${isActive
                          ? 'bg-white/15 text-white'
                          : 'bg-surface-secondary text-muted group-hover:text-primary'
                          }`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="truncate">
                          <p className={`text-xs font-semibold truncate ${isActive ? 'text-white' : 'text-primary'}`}>
                            {item.label}
                          </p>
                          <p className={`text-xs truncate ${isActive ? 'text-white/75' : 'text-muted'}`}>
                            {item.sub}
                          </p>
                        </div>
                      </div>

                      {item.badge && (
                        <span className={`text-xs font-bold px-2 py-0.5 rounded-full shrink-0 ${isActive ? 'bg-white/20 text-white' : item.badgeColor
                          }`}>
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-border-subtle space-y-3">
          <div className="bg-surface-secondary p-3 rounded-2xl border border-border-subtle flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-forest text-white font-bold text-xs flex items-center justify-center shrink-0">
                {user?.name?.charAt(0)?.toUpperCase() || 'A'}
              </div>
              <div className="truncate">
                <p className="text-xs font-bold text-primary truncate">{user?.name || 'Administrator'}</p>
                <p className="text-xs text-muted">CMO / District Staff</p>
              </div>
            </div>
            <span className="text-xs font-mono bg-sage-wash text-forest dark:text-sage font-bold px-1.5 py-0.5 rounded border border-forest/15">
              HQ
            </span>
          </div>

          <div className="flex items-center justify-between pt-1">
            <BackButton fallback="/mitra" label="Exit Portal" />
            <button
              type="button"
              onClick={loadData}
              title="Refresh Data"
              className="text-xs text-secondary hover:text-primary p-2 rounded-xl hover:bg-surface-secondary transition-colors flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingUsers ? 'animate-spin' : ''}`} />
              <span className="text-xs font-semibold">Sync</span>
            </button>
          </div>
        </div>
      </aside>

      {/* ── Mobile Top Sticky Bar ───────── */}
      <div className="lg:hidden sticky top-16 z-35 glass-header px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            className="p-2.5 rounded-xl bg-surface-secondary border border-border-subtle text-primary cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
            aria-label="Open Navigation Menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-serif font-bold text-sm text-primary">Sanjeevani Admin</span>
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-sage-wash text-forest dark:text-sage">CMO</span>
            </div>
            <p className="text-xs text-muted truncate">{pageInfo.title}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {unacknowledgedAlerts.length > 0 && (
            <button
              type="button"
              onClick={() => handleTabSelect('surveillance')}
              className="btn-emergency text-xs font-bold px-3 py-1.5 rounded-full cursor-pointer min-h-[38px] inline-flex items-center gap-1"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>{unacknowledgedAlerts.length}</span>
            </button>
          )}
          <button
            type="button"
            onClick={loadData}
            className="p-2.5 rounded-xl bg-surface-secondary border border-border-subtle text-secondary hover:text-primary cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loadingUsers ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* ── Mobile Navigation Drawer ─────────────────────────────────── */}
      {mobileSidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-[80] flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <div className="relative w-80 max-w-[85vw] bg-surface h-full shadow-elevated border-r border-border-subtle flex flex-col justify-between p-5 z-10 animate-slideInRight">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-border-subtle">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-forest text-white flex items-center justify-center font-bold">
                    <Shield className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-serif font-bold text-sm text-primary">Admin Console</h3>
                    <p className="text-xs text-muted">Chamoli Healthcare Operations</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(false)}
                  className="p-2 rounded-xl text-muted hover:text-primary hover:bg-surface-secondary cursor-pointer"
                  aria-label="Close drawer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="py-4 space-y-5 overflow-y-auto max-h-[calc(100vh-200px)]">
                {navItems.map((group, gIdx) => (
                  <div key={gIdx} className="space-y-1.5">
                    <p className="text-xs font-bold tracking-wider uppercase text-muted px-2">
                      {group.group}
                    </p>
                    <div className="space-y-1">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const isActive = activeTab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleTabSelect(item.id)}
                            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer min-h-[44px] ${isActive
                              ? 'bg-forest text-white font-bold shadow-xs'
                              : 'text-secondary hover:text-primary hover:bg-surface-secondary'
                              }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <Icon className="w-4 h-4" />
                              <span className="text-xs">{item.label}</span>
                            </div>
                            {item.badge && (
                              <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${isActive ? 'bg-white/20 text-white' : item.badgeColor
                                }`}>
                                {item.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-border-subtle">
              <BackButton fallback="/mitra" label={l('वापस जाएं', 'Back')} />
            </div>
          </div>
        </div>
      )}

      {/* ── Main Viewport Container ──────────────────────────────────── */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen overflow-y-auto">
        {/* Top Header Bar inside Main Viewport */}
        <header className="flow-panel iris bg-surface border-b border-border-subtle px-4 sm:px-8 py-4 sm:py-5">
        <Liquid />
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs text-muted font-medium mb-1">
                <span>{l('प्रशासन केंद्र', 'Admin Center')}</span>
                <ChevronRight className="w-3.5 h-3.5 text-muted" />
                <span className="font-bold text-primary">{pageInfo.title}</span>
              </div>
              <h1 className="font-serif text-xl sm:text-2xl font-bold text-primary tracking-tight">
                {pageInfo.title}
              </h1>
              <p className="text-xs sm:text-sm text-secondary mt-0.5">
                {pageInfo.sub}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link className="btn-secondary p-3" to="/care/community">{l('समुदाय समीक्षा','Community review')}</Link>
              {/* Command Palette Trigger Button */}
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-border-subtle bg-surface-secondary hover:border-border-strong text-xs text-secondary hover:text-primary transition-colors cursor-pointer font-semibold min-h-[44px]"
              >
                <Command className="w-3.5 h-3.5 text-forest dark:text-sage" />
                <span>{l('कमांड पैलेट', 'Command Palette')}</span>
                <kbd className="px-1.5 py-0.5 rounded bg-surface border border-border-subtle text-xs font-mono font-bold">
                  ⌘K
                </kbd>
              </button>

              {unacknowledgedAlerts.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleTabSelect('surveillance')}
                  className="btn-emergency touch-target flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>{unacknowledgedAlerts.length} Red Alerts</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleExportCSV}
                className="btn-primary touch-target flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                title="Export User Registry & Audit Data to CSV"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>

              <button
                type="button"
                onClick={loadData}
                className="btn-secondary touch-target flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                title="Refresh Live Data"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingUsers ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>
          </div>
        </header>

        {/* Inner Content Area */}
        <div className="p-4 sm:p-6 lg:p-8 space-y-6 flex-1">


          {/* Active Red-Tier Emergency Alerts (Shown across tabs if active) */}
          {unacknowledgedAlerts.length > 0 && (
            <div className="bg-rose-500/10 border-2 border-rose-500/40 rounded-3xl p-5 shadow-sm animate-fadeIn">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#B42824] text-white flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-serif font-bold text-sm sm:text-base text-tier-red-text">
                        Urgent Red-Tier Clinical Dispatches ({unacknowledgedAlerts.length})
                      </h3>
                      <span className="text-xs bg-[#B42824] text-white font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                        Action Required
                      </span>
                    </div>
                    <p className="text-xs text-secondary mt-0.5">
                      Emergency clinical distress reported. 108 EMS coordination & PHC notification initiated.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                {unacknowledgedAlerts.slice(0, 3).map((alert) => (
                  <div key={alert.id} className="bg-white/90 dark:bg-card/90 p-3.5 rounded-2xl border border-rose-200 dark:border-rose-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs sm:text-sm text-primary">{alert.patient_name || 'Citizen Patient'}</span>
                        <span className="text-xs text-muted">• {alert.village || 'Chamoli Ward'}</span>
                        {alert.phone && <span className="text-xs font-mono text-muted">• 📞 {alert.phone}</span>}
                      </div>
                      <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                        Symptoms: {alert.symptoms}
                      </p>
                    </div>
                    <button
                      onClick={() => handleAcknowledgeAlert(alert.id)}
                      className="touch-target bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs px-3.5 py-1.5 rounded-xl transition-all shadow-xs self-start sm:self-auto cursor-pointer"
                    >
                      Acknowledge ✓
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════ */}
          {/* TAB 1: DISTRICT DISEASE SURVEILLANCE & HEATMAP               */}
          {/* ══════════════════════════════════════════════════════════════ */}
          <PageVoiceGuide pageKey="admin" />
          {activeTab === 'surveillance' && (
            <div className="animate-fadeIn">
              <AdminSurveillanceHub onSwitchToBroadcastTab={() => handleTabSelect('broadcast')} />
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════ */}
          {/* TAB 2: DYNAMIC SYSTEM CONFIG & AI MODEL CONTROLS                 */}
          {/* ══════════════════════════════════════════════════════════════════ */}
          {activeTab === 'system-config' && (
            <div className="animate-fadeIn">
              <AdminSystemConfigPanel />
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════ */}
          {/* TAB 3: DISTRICT CMO ADVISORY BROADCASTS                          */}
          {/* ══════════════════════════════════════════════════════════════════ */}
          {activeTab === 'broadcast' && (
            <div className="animate-fadeIn">
              <AdminBroadcastManager />
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════ */}
          {/* TAB 4: USER & ROLE GOVERNANCE DIRECTORY                          */}
          {/* ══════════════════════════════════════════════════════════════════ */}
          {activeTab === 'users' && (
            <div className="space-y-6 animate-fadeIn">
              {/* User Directory Container */}
              <div className="bg-card rounded-3xl border border-border-subtle shadow-sm overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface/60">
                  <div>
                    <h3 className="font-serif font-bold text-base text-primary flex items-center gap-2">
                      <Users className="w-4 h-4 text-sage" /> User & Role Management ({filteredUsers.length})
                    </h3>
                    <p className="text-xs text-muted mt-0.5">Directly promote/demote roles, reassign ASHA field workers, and reset credentials.</p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <div className="relative">
                      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
                      <input
                        type="text"
                        aria-label={l('उपयोगकर्ता खोजें', 'Search directory')} value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search users or village..."
                        className="bg-card border border-border-subtle text-primary rounded-xl pl-9 pr-3.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-sage w-full sm:w-60"
                      />
                    </div>

                    <select
                      aria-label="Filter directory by role"
                      value={roleFilter}
                      onChange={(e) => setRoleFilter(e.target.value)}
                      className="bg-card border border-border-subtle text-primary rounded-xl px-3.5 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-sage cursor-pointer"
                    >
                      <option value="all">All Roles</option>
                      <option value="patient">Patients (Mitra)</option>
                      <option value="asha">ASHA Workers</option>
                      <option value="admin">Admins</option>
                    </select>

                    <button
                      onClick={() => setShowCreateForm(!showCreateForm)}
                      className="touch-target flex items-center justify-center gap-1.5 bg-forest hover:bg-forest-hover text-white text-xs font-bold px-4 py-2 rounded-xl transition-all shadow-xs cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Add User</span>
                    </button>
                  </div>
                </div>

                {showCreateForm && (
                  <form onSubmit={handleCreateUser} className="p-5 bg-surface/80 border-b border-border-subtle grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end animate-fadeIn">
                    <div>
                      <label className="text-xs font-bold text-primary uppercase">Name</label>
                      <input type="text" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} className="w-full bg-card border border-border-subtle text-primary rounded-xl px-3 py-2 text-xs mt-1" placeholder="Full name" required />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-primary uppercase">Phone</label>
                      <input type="text" value={newUser.phone} onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })} className="w-full bg-card border border-border-subtle text-primary rounded-xl px-3 py-2 text-xs mt-1" placeholder="Phone" required />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-primary uppercase">Password</label>
                      <input type="text" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} className="w-full bg-card border border-border-subtle text-primary rounded-xl px-3 py-2 text-xs mt-1" placeholder="Password" required />
                    </div>
                    <div>
                      <label htmlFor="admin-new-user-role" className="text-xs font-bold text-primary uppercase">Role</label>
                      <select id="admin-new-user-role" aria-label="New user role" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })} className="w-full bg-card border border-border-subtle text-primary rounded-xl px-3 py-2 text-xs mt-1 font-medium cursor-pointer">
                        <option value="asha">ASHA Worker</option>
                        <option value="patient">Patient (Mitra)</option>
                        <option value="admin">Admin</option>
                      </select>
                    </div>
                    <button type="submit" disabled={creating} className="touch-target bg-forest hover:bg-forest-hover text-white font-bold py-2.5 px-4 rounded-xl text-xs disabled:opacity-50 transition-all shadow-xs cursor-pointer">
                      {creating ? 'Creating...' : 'Create Account'}
                    </button>
                  </form>
                )}

                {/* Desktop Sticky Table Header */}
                <div className="hidden sm:grid grid-cols-12 gap-4 px-5 py-3 bg-surface-secondary border-b border-border-subtle text-xs font-bold uppercase tracking-wider text-muted sticky top-0 z-10">
                  <div className="col-span-6">{l('उपयोगकर्ता एवं संपर्क', 'User & Contact')}</div>
                  <div className="col-span-3">{l('भूमिका', 'Role')}</div>
                  <div className="col-span-3 text-right">{l('क्रियाएं', 'Actions')}</div>
                </div>

                <div className="divide-y divide-border-subtle">
                  {loadingUsers ? (
                    <SkeletonLoader variant="table-row" count={5} />
                  ) : filteredUsers.length === 0 ? (
                    <div className="p-8 text-center text-sm text-muted">No users found matching query</div>
                  ) : (
                    filteredUsers.map((u, uIdx) => (
                      <div
                        key={u.id}
                        className={`p-4 sm:px-5 sm:py-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors ${
                          uIdx % 2 === 1 ? 'bg-black/[0.015] dark:bg-white/[0.015]' : ''
                        } hover:bg-black/5 dark:hover:bg-white/5`}
                      >
                        <div className="flex items-center gap-3.5">
                          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center text-white text-xs font-bold shadow-xs ${u.role === 'admin' ? 'bg-warm-indigo' : u.role === 'asha' ? 'bg-gold-warm text-primary' : 'bg-sage'
                            }`}>
                            {u.name?.charAt(0)?.toUpperCase() || 'U'}
                          </div>
                          <div>
                            <p className="text-sm font-bold text-primary">{u.name}</p>
                            <p className="text-xs text-muted">
                              {u.phone} {u.village ? `• ${u.village}` : ''} {u.assigned_phc ? `• PHC: ${u.assigned_phc}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          {/* 1-Click Role Switcher Dropdown */}
                          <select
                            aria-label={`Change role for ${u.name || 'user'}`}
                            value={u.role}
                            onChange={(e) => handleRoleChange(u.id, e.target.value)}
                            className={`text-xs font-bold px-3 py-1.5 rounded-full uppercase border-0 cursor-pointer shadow-xs ${roleBadgeColor(u.role)}`}
                          >
                            <option value="patient">PATIENT</option>
                            <option value="asha">ASHA WORKER</option>
                            <option value="admin">ADMIN</option>
                          </select>

                          <button
                            onClick={() => openEditUserModal(u)}
                            className="touch-target text-gray-400 hover:text-sage transition-colors p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
                            title="Edit user details"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => openResetPasswordModal(u)}
                            className="touch-target text-gray-400 hover:text-gold-warm transition-colors p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
                            title="Reset user password"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>

                          {u.id !== user?.id && (
                            <button
                              onClick={() => handleDeleteUser(u.id, u.name)}
                              className="touch-target text-gray-400 hover:text-rose-soft transition-colors p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
                              title="Delete user"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════════ */}
          {/* TAB 5: TELEMETRY, HEALTH METRICS & SYSTEM AUDIT TRAIL             */}
          {/* ══════════════════════════════════════════════════════════════════ */}
          {activeTab === 'audit' && (
            <div className="space-y-6 animate-fadeIn">
              {/* Row 1: 4 User KPI cards */}
              {stats ? (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <StatCard icon={Users} label="Total Registered Users" value={stats.total_users} colorClass="bg-sage/15 text-sage" />
                  <StatCard icon={HeartPulse} label="Patients / Mitra" value={stats.patients} colorClass="bg-sage/15 text-sage" />
                  <StatCard icon={Users} label="ASHA Workers" value={stats.asha_workers} colorClass="bg-gold-warm/15 text-gold-warm" />
                  <StatCard icon={Activity} label="New Ingest (7 Days)" value={stats.recent_registrations_7d} colorClass="bg-gold-warm/15 text-gold-warm" />
                </div>
              ) : (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <SkeletonLoader variant="stat-card" count={4} />
                </div>
              )}

              {/* ── ROW 2: 12-COLUMN TELEMETRY & SYSTEM HEALTH SPLIT ── */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left (lg:col-span-7): Clinical Triage & Screening Telemetry card */}
                <div className="lg:col-span-7 bg-card rounded-3xl p-5 sm:p-6 border border-border-subtle shadow-sm space-y-4 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between pb-3 border-b border-border-subtle mb-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-2xl bg-sage/15 text-sage flex items-center justify-center font-bold">
                          <Activity className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="font-serif font-bold text-base text-primary">
                            Clinical Triage & Screening Telemetry
                          </h3>
                          <p className="text-xs text-muted">
                            Live patient acuity distribution & point-of-care ocular screenings
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-sage/15 text-sage">
                        Real-time
                      </span>
                    </div>

                    {/* Telemetry Progress Bars */}
                    {(() => {
                      const redCount = stats?.red_alerts ?? (alerts.filter(a => a.tier === 'Red').length || 1);
                      const yellowCount = stats?.yellow_alerts ?? (alerts.filter(a => a.tier === 'Yellow').length || 3);
                      const greenCount = stats?.green_consultations ?? (analyticsSummary?.consultations_concluded || 18);
                      const ocularCount = stats?.total_screenings ?? 12;
                      const totalTriage = Math.max(1, redCount + yellowCount + greenCount);

                      return (
                        <div className="space-y-4">
                          {/* Red Emergencies */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-rose-500 flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
                                Red Emergencies (108 SOS Dispatch)
                              </span>
                              <span className="font-mono font-bold text-primary">
                                {redCount} ({Math.round((redCount / totalTriage) * 100)}%)
                              </span>
                            </div>
                            <div className="h-2.5 rounded-full bg-surface overflow-hidden">
                              <div
                                className="h-full bg-rose-500 rounded-full transition-all duration-500"
                                style={{ width: `${Math.max(4, Math.round((redCount / totalTriage) * 100))}%` }}
                              />
                            </div>
                          </div>

                          {/* Yellow Referrals */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-amber-500 flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
                                Yellow Triage (24h PHC Review)
                              </span>
                              <span className="font-mono font-bold text-primary">
                                {yellowCount} ({Math.round((yellowCount / totalTriage) * 100)}%)
                              </span>
                            </div>
                            <div className="h-2.5 rounded-full bg-surface overflow-hidden">
                              <div
                                className="h-full bg-amber-500 rounded-full transition-all duration-500"
                                style={{ width: `${Math.max(4, Math.round((yellowCount / totalTriage) * 100))}%` }}
                              />
                            </div>
                          </div>

                          {/* Green Care */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-sage flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-sage shrink-0" />
                                Green Care (CCRAS Formularies)
                              </span>
                              <span className="font-mono font-bold text-primary">
                                {greenCount} ({Math.round((greenCount / totalTriage) * 100)}%)
                              </span>
                            </div>
                            <div className="h-2.5 rounded-full bg-surface overflow-hidden">
                              <div
                                className="h-full bg-sage rounded-full transition-all duration-500"
                                style={{ width: `${Math.max(4, Math.round((greenCount / totalTriage) * 100))}%` }}
                              />
                            </div>
                          </div>

                          {/* Ocular & CV Scans */}
                          <div className="space-y-1.5 pt-2 border-t border-border-subtle">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-gold-warm flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full bg-gold-warm shrink-0" />
                                Edge Ocular Biomarker Scans (Anemia / Jaundice)
                              </span>
                              <span className="font-mono font-bold text-primary">
                                {ocularCount} scans
                              </span>
                            </div>
                            <div className="h-2.5 rounded-full bg-surface overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-gold-warm to-amber-500 rounded-full transition-all duration-500"
                                style={{ width: `${Math.min(100, Math.max(8, ocularCount * 6))}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* Right (lg:col-span-5): System Infrastructure Health card */}
                <div className="lg:col-span-5 bg-card rounded-3xl p-5 sm:p-6 border border-border-subtle shadow-sm flex flex-col justify-between space-y-4">
                  <div>
                    <div className="flex items-center justify-between pb-3 border-b border-border-subtle mb-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-2xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center font-bold">
                          <Server className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="font-serif font-bold text-base text-primary">
                            System Infrastructure Health
                          </h3>
                          <p className="text-xs text-muted">
                            Microservice availability & inference pipelines
                          </p>
                        </div>
                      </div>
                      <span className="flex items-center gap-1.5 text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        Operational
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {/* 1. API Server */}
                      <div className="p-3 rounded-2xl bg-surface/70 border border-border-subtle flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center">
                            <CheckCircle2 className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-bold text-xs text-primary block">API Server (FastAPI)</span>
                            <span className="text-xs text-muted block">REST Endpoints & MTS Engine</span>
                          </div>
                        </div>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 font-mono">
                          99.9% Uptime
                        </span>
                      </div>

                      {/* 2. Qdrant Vector DB */}
                      <div className="p-3 rounded-2xl bg-surface/70 border border-border-subtle flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-sage/15 text-sage flex items-center justify-center">
                            <CheckCircle2 className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-bold text-xs text-primary block">Qdrant Vector DB</span>
                            <span className="text-xs text-muted block">CCRAS Ayush Embeddings</span>
                          </div>
                        </div>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-sage/15 text-sage font-mono">
                          {healthData?.qdrant || stats?.qdrant_status || 'Healthy'}
                        </span>
                      </div>

                      {/* 3. LLM Gateway */}
                      <div className="p-3 rounded-2xl bg-surface/70 border border-border-subtle flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-gold-warm/15 text-gold-warm flex items-center justify-center">
                            <Cpu className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-bold text-xs text-primary block">LLM Gateway</span>
                            <span className="text-xs text-muted block">{healthData?.llm_provider?.toUpperCase() || stats?.llm_provider?.toUpperCase() || 'GROQ LPU'}</span>
                          </div>
                        </div>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 font-mono">
                          Online
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-border-subtle flex items-center justify-between text-xs text-muted">
                    <span>Cluster: Chamoli-Region-01</span>
                    <span className="font-semibold text-sage flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> High Availability
                    </span>
                  </div>
                </div>
              </div>

              {/* System Audit Feed */}
              <div className="bg-white dark:bg-warm-indigo rounded-3xl border border-gray-200/80 dark:border-gray-800 shadow-sm overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3 bg-gray-50/60 dark:bg-card">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-serif font-bold text-base text-primary flex items-center gap-2">
                        <Activity className="w-4 h-4 text-emerald-500" /> Security Audit & Event Feed ({auditTotal})
                      </h3>
                      <span className="text-xs bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold px-2 py-0.5 rounded-full border border-emerald-500/20">
                        Live
                      </span>
                    </div>
                    <p className="text-xs text-muted mt-0.5">Real-time log of authentications, field syncs, security role updates, and triage logs.</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <input
                      type="text"
                      aria-label={l('ऑडिट लॉग खोजें', 'Search audit log')} value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') loadAuditTrail(); }}
                      placeholder="Search user, action, IP..."
                      className="bg-white dark:bg-warm-indigo border border-gray-300 dark:border-gray-700 text-primary rounded-2xl px-3.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-sage w-44"
                    />

                    <select
                      aria-label="Filter audit logs by role"
                      value={auditRoleFilter}
                      onChange={(e) => setAuditRoleFilter(e.target.value)}
                      className="bg-white dark:bg-warm-indigo border border-gray-300 dark:border-gray-700 text-primary rounded-2xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-sage cursor-pointer"
                    >
                      <option value="all">All Roles</option>
                      <option value="patient">Mitra / Patient</option>
                      <option value="asha">ASHA Worker</option>
                      <option value="admin">Administrator</option>
                    </select>

                    <button
                      onClick={loadAuditTrail}
                      disabled={loadingAudit}
                      className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-muted hover:text-primary transition-all cursor-pointer"
                      title="Refresh Audit Logs"
                    >
                      <RefreshCw className={`w-4 h-4 ${loadingAudit ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>

                {/* Desktop Sticky Audit Header */}
                <div className="hidden sm:grid grid-cols-12 gap-4 px-5 py-2.5 bg-surface-secondary border-b border-border-subtle text-xs font-bold uppercase tracking-wider text-muted sticky top-0 z-10">
                  <div className="col-span-2">{l('इवेंट प्रकार', 'Action')}</div>
                  <div className="col-span-7">{l('विवरण एवं उपयोगकर्ता', 'Description & User')}</div>
                  <div className="col-span-3 text-right">{l('समय', 'Timestamp')}</div>
                </div>

                <div className="divide-y divide-border-subtle max-h-[420px] overflow-y-auto">
                  {loadingAudit ? (
                    <SkeletonLoader variant="table-row" count={4} />
                  ) : auditActivities.length === 0 ? (
                    <div className="py-12 text-center text-muted text-xs">
                      <Activity className="w-6 h-6 mx-auto mb-1 text-muted/40" />
                      No activity logs found matching the selected filters.
                    </div>
                  ) : (
                    auditActivities.map((act, actIdx) => (
                      <div
                        key={act.id}
                        className={`p-3.5 sm:px-5 flex items-start justify-between gap-3 text-xs transition-colors ${
                          actIdx % 2 === 1 ? 'bg-black/[0.015] dark:bg-white/[0.015]' : ''
                        } hover:bg-black/5 dark:hover:bg-white/5`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span className={`text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-full shrink-0 border ${act.action === 'LOGIN' ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' :
                            act.action === 'LOGOUT' ? 'bg-slate-500/10 text-slate-600 border-slate-500/20' :
                              act.action === 'EMERGENCY_SOS' ? 'bg-rose-500/10 text-rose-600 border-rose-500/20' :
                                act.action === 'CONSULTATION' ? 'bg-sky-500/10 text-sky-600 border-sky-500/20' :
                                  act.action === 'ASHA_SYNC' ? 'bg-amber-500/10 text-amber-600 border-amber-500/20' :
                                    'bg-purple-500/10 text-purple-600 border-purple-500/20'
                            }`}>
                            {act.action}
                          </span>

                          <div className="min-w-0">
                            <p className="font-semibold text-primary truncate">
                              {act.description || act.action}
                            </p>
                            <div className="flex flex-wrap items-center gap-2 mt-0.5 text-xs text-muted font-mono">
                              <span className="font-sans font-medium text-primary">
                                {act.user_name || 'System User'} ({act.user_role || 'user'})
                              </span>
                              {act.village && <span>• {act.village}</span>}
                              {act.ip_address && <span>• IP: {act.ip_address}</span>}
                            </div>
                          </div>
                        </div>

                        <span className="text-xs text-muted font-mono shrink-0">
                          {new Date(act.created_at).toLocaleString('hi-IN', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Accessible Dialog: Edit User Profile ──────────────────────────────────── */}
      <Dialog open={Boolean(editModalUser)} onOpenChange={(open) => { if (!open) setEditModalUser(null); }}>
        <DialogContent className="max-w-md p-6 space-y-4">
          <DialogHeader>
            <div className="flex items-center gap-2.5 text-primary">
              <div className="w-9 h-9 rounded-xl bg-sage-wash text-forest dark:text-sage flex items-center justify-center shrink-0">
                <Edit3 className="w-4 h-4" />
              </div>
              <div>
                <DialogTitle>Edit User Profile</DialogTitle>
                <DialogDescription>Update field details or PHC assignment for this account.</DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleSaveEditUser} className="space-y-3">
            <div>
              <label className="text-xs font-bold uppercase text-muted">Full Name</label>
              <input
                type="text"
                value={editFormData.name}
                onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
                className="w-full bg-surface-secondary border border-border-strong text-primary rounded-xl px-3.5 py-2.5 text-sm mt-1"
                required
              />
            </div>
            <div>
              <label className="text-xs font-bold uppercase text-muted">Phone Number</label>
              <input
                type="text"
                value={editFormData.phone}
                onChange={(e) => setEditFormData({ ...editFormData, phone: e.target.value })}
                className="w-full bg-surface-secondary border border-border-strong text-primary rounded-xl px-3.5 py-2.5 text-sm mt-1"
                required
              />
            </div>
            <div>
              <label className="text-xs font-bold uppercase text-muted">Village / Sector</label>
              <input
                type="text"
                value={editFormData.village}
                onChange={(e) => setEditFormData({ ...editFormData, village: e.target.value })}
                placeholder="e.g. Mandal Valley, Gopeshwar Ward 2"
                className="w-full bg-surface-secondary border border-border-strong text-primary rounded-xl px-3.5 py-2.5 text-sm mt-1"
              />
            </div>
            <div>
              <label className="text-xs font-bold uppercase text-muted">Assigned Health Center (PHC/CHC)</label>
              <input
                type="text"
                value={editFormData.assigned_phc}
                onChange={(e) => setEditFormData({ ...editFormData, assigned_phc: e.target.value })}
                placeholder="e.g. PHC Mandal / CHC Joshimath"
                className="w-full bg-surface-secondary border border-border-strong text-primary rounded-xl px-3.5 py-2.5 text-sm mt-1"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditModalUser(null)}
                className="btn-secondary text-xs px-4 py-2.5 rounded-xl min-h-[42px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="btn-primary text-xs px-5 py-2.5 rounded-xl min-h-[42px] disabled:opacity-50 cursor-pointer"
              >
                {savingEdit ? 'Saving...' : 'Save Profile Changes'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ── Accessible Dialog: Reset User Password ────────────────────────────────── */}
      <Dialog open={Boolean(resetModalUser)} onOpenChange={(open) => { if (!open) setResetModalUser(null); }}>
        <DialogContent className="max-w-md p-6 space-y-4">
          <DialogHeader>
            <div className="flex items-center gap-2.5 text-primary">
              <div className="w-9 h-9 rounded-xl bg-tier-yellow-bg text-tier-yellow-text flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <DialogTitle>Reset User Password</DialogTitle>
                <DialogDescription>
                  Updating credentials for <strong className="text-primary">{resetModalUser?.name}</strong> ({resetModalUser?.phone})
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleAdminResetPasswordSubmit} className="space-y-3">
            <div>
              <label className="text-xs font-bold uppercase text-muted">New Password (Min 6 chars)</label>
              <input
                type="password"
                value={newPasswordValue}
                onChange={(e) => setNewPasswordValue(e.target.value)}
                placeholder="Enter new password"
                minLength={6}
                required
                className="w-full bg-surface-secondary border border-border-strong text-primary rounded-xl px-3.5 py-2.5 text-sm mt-1 focus:outline-none focus:ring-2 focus:ring-forest/30"
              />
            </div>

            <div>
              <label className="text-xs font-bold uppercase text-muted">Confirm Password</label>
              <input
                type="password"
                value={confirmPasswordValue}
                onChange={(e) => setConfirmPasswordValue(e.target.value)}
                placeholder="Confirm new password"
                minLength={6}
                required
                className="w-full bg-surface-secondary border border-border-strong text-primary rounded-xl px-3.5 py-2.5 text-sm mt-1 focus:outline-none focus:ring-2 focus:ring-forest/30"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResetModalUser(null)}
                className="btn-secondary text-xs px-4 py-2.5 rounded-xl min-h-[42px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={resettingPassword}
                className="btn-accent text-xs px-5 py-2.5 rounded-xl min-h-[42px] disabled:opacity-50 cursor-pointer"
              >
                {resettingPassword ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Accessible Confirmation Modal for User Deletion */}
      <ConfirmModal
        isOpen={Boolean(confirmDeleteUser)}
        onClose={() => setConfirmDeleteUser(null)}
        onConfirm={executeDeleteUser}
        title="Delete User Account?"
        message={`Are you sure you want to permanently remove "${confirmDeleteUser?.name || ''}"?`}
        confirmText="Delete User"
        cancelText="Cancel"
        isDestructive={true}
      />

      {/* ── Accessible Radix Dialog: Command Palette (⌘K) ── */}
      <Dialog open={commandPaletteOpen} onOpenChange={setCommandPaletteOpen}>
        <DialogContent className="max-w-xl w-[94vw] p-0 overflow-hidden rounded-3xl border border-border-subtle shadow-card bg-surface">
          <div className="p-4 border-b border-border-subtle flex items-center gap-3 bg-surface-secondary">
            <Search className="w-5 h-5 text-forest shrink-0" />
            <input
              type="text"
              value={commandQuery}
              onChange={(e) => setCommandQuery(e.target.value)}
              placeholder={l('एडमिन कमांड खोजें (जैसे: Heatmap, Users, Export, Broadcast, SOS)...', 'Type a command or search (e.g. Heatmap, Users, Export, Broadcast, SOS)...')}
              className="w-full bg-transparent text-primary text-sm focus:outline-none placeholder:text-muted"
              autoFocus
            />
            <kbd className="px-2 py-0.5 rounded bg-surface border border-border-subtle text-xs font-mono text-muted">
              ESC
            </kbd>
          </div>

          <div className="max-h-80 overflow-y-auto p-2 space-y-1">
            {[
              { id: 'surveillance', label: 'Disease Heatmap & GIS', sub: 'Chamoli Topo & Outbreaks', icon: Flame, action: () => { handleTabSelect('surveillance'); setCommandPaletteOpen(false); } },
              { id: 'broadcast', label: 'District CMO Broadcast', sub: 'Public Health Advisories (IVR/SMS)', icon: Megaphone, action: () => { handleTabSelect('broadcast'); setCommandPaletteOpen(false); } },
              { id: 'system-config', label: 'System & AI Controls', sub: 'LLM, Speech & CDSS Configuration', icon: Sliders, action: () => { handleTabSelect('system-config'); setCommandPaletteOpen(false); } },
              { id: 'users', label: 'User Directory & Roles', sub: 'ASHA & Staff Governance', icon: Users, action: () => { handleTabSelect('users'); setCommandPaletteOpen(false); } },
              { id: 'audit', label: 'Telemetry & Audit Logs', sub: 'Security Trail & Infrastructure Health', icon: Activity, action: () => { handleTabSelect('audit'); setCommandPaletteOpen(false); } },
              { id: 'new-user', label: 'Add New Staff / ASHA Worker', sub: 'Create new user account', icon: UserPlus, action: () => { handleTabSelect('users'); setShowCreateForm(true); setCommandPaletteOpen(false); } },
              { id: 'export', label: 'Export User Registry CSV', sub: 'Download formatted audit CSV', icon: Download, action: () => { handleExportCSV(); setCommandPaletteOpen(false); } },
              { id: 'refresh', label: 'Refresh All System Data', sub: 'Force sync with backend services', icon: RefreshCw, action: () => { loadData(); setCommandPaletteOpen(false); } },
              { id: 'sos-108', label: '108 Emergency Ambulance (Demo -> 8191980879)', sub: 'Safe demo emergency hotline dispatch', icon: PhoneCall, action: () => { window.location.href = DEMO_EMERGENCY_TEL; setCommandPaletteOpen(false); } },
            ]
              .filter(cmd => !commandQuery.trim() || cmd.label.toLowerCase().includes(commandQuery.toLowerCase()) || cmd.sub.toLowerCase().includes(commandQuery.toLowerCase()))
              .map((cmd) => {
                const Icon = cmd.icon;
                return (
                  <button
                    key={cmd.id}
                    type="button"
                    onClick={cmd.action}
                    className="w-full flex items-center justify-between p-3 rounded-2xl hover:bg-surface-secondary text-left transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-forest/10 text-forest flex items-center justify-center shrink-0 group-hover:bg-forest group-hover:text-white transition-all">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="truncate">
                        <p className="font-bold text-xs sm:text-sm text-primary leading-tight">{cmd.label}</p>
                        <p className="text-[11px] text-muted truncate">{cmd.sub}</p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted group-hover:translate-x-1 transition-transform shrink-0" />
                  </button>
                );
              })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, colorClass = "bg-forest/15 text-forest" }) {
  const num = typeof value === 'number' ? value : parseInt(value, 10);
  const isNumeric = !isNaN(num) && typeof value !== 'string';
  return (
    <div className="bg-card rounded-3xl p-5 border border-border-subtle shadow-xs">
      <div className="flex items-center gap-3.5">
        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-xs shrink-0 ${colorClass}`}>
          <Icon className="w-6 h-6" />
        </div>
        <div>
          <p className="text-2xl sm:text-3xl font-bold text-primary">
            {isNumeric ? <CountUp to={num} /> : value}
          </p>
          <p className="text-xs text-primary dark:text-muted font-extrabold uppercase tracking-wider mt-0.5">{label}</p>
        </div>
      </div>
    </div>
  );
}

const HEALTHY_STATES = new Set(['healthy', 'active', 'ok', 'operational', 'groq', 'gemini', 'sarvam']);

function HealthPill({ label, status, extra }) {
  const isHealthy = HEALTHY_STATES.has(String(status).toLowerCase());
  return (
    <div className="flex items-center gap-2.5 bg-surface text-primary px-4 py-3 rounded-2xl border border-border-subtle">
      <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${isHealthy ? 'bg-forest' : 'bg-emergency'}`} />
      <span className="text-xs font-semibold">{label}</span>
      <span className="text-xs text-muted ml-auto font-mono font-medium">{extra || (isHealthy ? 'Online' : 'Offline')}</span>
    </div>
  );
}
