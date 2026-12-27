import React, { useState, useEffect, useRef } from 'react';
import { useAppConfig, useTheme } from '../theme/ThemeProvider';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { LogOut, Plus, Edit2, Package, Search, BarChart3, ClipboardList, TrendingUp, Users, LayoutGrid, Star, Settings as SettingsIcon, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';
import { 
  fetchMenu, CategoryData, MenuItemData, 
  fetchAdminOrders, AdminOrderHistory,
  fetchAdminSessions, AdminSession, closeSession,
  fetchTables, createTable, deleteTable, DiningTable,
  addMenuItem, editMenuItem, deleteMenuItem, apiFetch,
  fetchAdminSessionOrders, deleteStaff,
  createCategory, updateCategory, deleteCategory,
  fetchSettings, updateSettings, TenantSettings,
  fetchAnalytics
} from '../api/client';
import toast from 'react-hot-toast';
import { QRCodeCanvas } from 'qrcode.react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import MenuItemModal from '../components/MenuItemModal';
import ThemePicker from '../components/ThemePicker';

type TabType = 'MENU' | 'ORDERS' | 'SESSIONS' | 'TABLES' | 'ANALYTICS' | 'STAFF' | 'FEEDBACK' | 'SETTINGS';

export default function AdminDashboard() {
  const theme = useTheme();
  const { mode: appMode, tenantSlug } = useAppConfig();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  
  // Read initial tab from URL, fallback to MENU
  const initialTab = (searchParams.get('tab') as TabType) || 'MENU';
  // Validate tab to ensure it's a valid TabType
  const validTabs: TabType[] = ['MENU', 'ORDERS', 'SESSIONS', 'TABLES', 'ANALYTICS', 'STAFF', 'FEEDBACK', 'SETTINGS'];
  const [activeTab, setActiveTab] = useState<TabType>(validTabs.includes(initialTab.toUpperCase() as TabType) ? initialTab.toUpperCase() as TabType : 'MENU');

  // Sync state changes back to URL
  useEffect(() => {
    setSearchParams({ tab: activeTab.toLowerCase() }, { replace: true });
  }, [activeTab, setSearchParams]);
  
  // Data States
  const [categories, setCategories] = useState<CategoryData[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [analyticsTimeRange, setAnalyticsTimeRange] = useState('this_week');
  const [feedbackList, setFeedbackList] = useState<any[]>([]);
  const [feedbackPage, setFeedbackPage] = useState(0);
  const [feedbackTotal, setFeedbackTotal] = useState(0);
  const [feedbackAvg, setFeedbackAvg] = useState(0);
  const FEEDBACK_LIMIT = 20;
  const [staff, setStaff] = useState<any[]>([]);
  const [newStaffUsername, setNewStaffUsername] = useState('');
  const [newStaffPassword, setNewStaffPassword] = useState('');
  const [newStaffRole, setNewStaffRole] = useState<'ADMIN'|'KITCHEN'>('KITCHEN');
  const [menuSearch, setMenuSearch] = useState('');
  const [orders, setOrders] = useState<AdminOrderHistory[]>([]);
  const [sessions, setSessions] = useState<AdminSession[]>([]);
  const [printSession, setPrintSession] = useState<(AdminSession & { fetchedOrders: AdminOrderHistory[] }) | null>(null);
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [tenantSettings, setTenantSettings] = useState<TenantSettings | null>(null);

  // Category management state
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingCategoryName, setEditingCategoryName] = useState('');

  // Business settings form state
  const [settingsForm, setSettingsForm] = useState({ name: '', currency_symbol: '', gstin: '', address: '', phone: '' });
  const [settingsSaving, setSettingsSaving] = useState(false);

  // Sessions auto-refresh ref
  const sessionsRefreshRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // The cafe name to display — prefer tenant settings, fall back to theme
  const cafeName = tenantSettings?.name || theme.brandName;
  const currency = tenantSettings?.currency_symbol || theme.currency;
  const isMenuOnly = (tenantSettings?.mode || appMode) === 'menu_only';
  const menuOnlyTabs: TabType[] = ['MENU', 'TABLES', 'SETTINGS'];
  const visibleNavTabs: TabType[] = isMenuOnly
    ? ['MENU', 'TABLES']
    : ['MENU', 'ORDERS', 'SESSIONS', 'TABLES', 'STAFF', 'FEEDBACK', 'ANALYTICS'];

  useEffect(() => {
    if (isMenuOnly && !menuOnlyTabs.includes(activeTab)) {
      setActiveTab('MENU');
    }
  }, [isMenuOnly, activeTab]);

  useEffect(() => {
    const handleAfterPrint = () => setPrintSession(null);
    window.addEventListener('afterprint', handleAfterPrint);
    
    if (printSession) {
      setTimeout(() => {
        window.print();
      }, 100);
    }
    
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, [printSession]);
  const [newTableLabel, setNewTableLabel] = useState('');
  const [ordersPage, setOrdersPage] = useState(0);
  const ORDERS_PER_PAGE = 20;

  const [loading, setLoading] = useState(true);

  
  // Modal States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItemData | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('admin_token');
    const role = localStorage.getItem('user_role');
    
    if (!token) {
      navigate('/admin/login');
      return;
    }
    
    if (role === 'KITCHEN') {
      navigate('/kitchen');
      return;
    }

    loadData();
    // Load tenant settings for cafeName/currency
    fetchSettings().then(res => {
      setTenantSettings(res.data);
      setSettingsForm({
        name: res.data.name || '',
        currency_symbol: res.data.currency_symbol || '₹',
        gstin: res.data.gstin || '',
        address: res.data.address || '',
        phone: res.data.phone || '',
      });
    }).catch(() => {});
  }, [navigate]);

  useEffect(() => {
    if (activeTab === 'ORDERS') {
      loadOrders();
    } else if (activeTab === 'SESSIONS') {
      loadSessions();
      // Auto-refresh sessions every 30s
      sessionsRefreshRef.current = setInterval(loadSessions, 30000);
    } else if (activeTab === 'TABLES') {
      loadTables();
    } else if (activeTab === 'ANALYTICS') {
      loadAnalytics();
    } else if (activeTab === 'STAFF') {
      loadStaff();
    } else if (activeTab === 'FEEDBACK') {
      loadFeedback();
    }
    // Clear session auto-refresh when leaving sessions tab
    return () => {
      if (sessionsRefreshRef.current) {
        clearInterval(sessionsRefreshRef.current);
        sessionsRefreshRef.current = null;
      }
    };
  }, [activeTab, ordersPage, analyticsTimeRange]);

  const loadTables = async () => {
    try {
      const res = await fetchTables();
      setTables(res.data);
    } catch (e) {
      console.error(e);
    }
  };

  const loadSessions = async () => {
    try {
      const res = await fetchAdminSessions();
      setSessions(res.data);
    } catch (e) {
      console.error('Error loading sessions:', e);
    }
  };

  const loadOrders = async () => {
    try {
      const ordersRes = await fetchAdminOrders(ordersPage * ORDERS_PER_PAGE, ORDERS_PER_PAGE);
      setOrders(ordersRes.data);
    } catch (error) {
      console.error('Error loading orders:', error);
    }
  };

  const loadAnalytics = async () => {
    try {
      const data = await fetchAnalytics(analyticsTimeRange);
      setAnalytics(data.data);
    } catch (e) {
      console.error(e);
    }
  };

  const loadFeedback = async (page = feedbackPage) => {
    try {
      const skip = page * FEEDBACK_LIMIT;
      const data = await apiFetch(`/api/v1/admin/feedback?skip=${skip}&limit=${FEEDBACK_LIMIT}`);
      setFeedbackList(data.data);
      setFeedbackTotal(data.total);
      setFeedbackAvg(data.average_rating);
    } catch (e) {
      console.error(e);
    }
  };

  // Reload feedback when page changes
  useEffect(() => {
    if (activeTab === 'FEEDBACK') {
      loadFeedback(feedbackPage);
    }
  }, [feedbackPage, activeTab]);

  const loadStaff = async () => {
    try {
      const data = await apiFetch('/api/v1/admin/staff');
      setStaff(data.data);
    } catch (e) {
      console.error(e);
    }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const menuRes = await fetchMenu();
      setCategories(menuRes.categories || []);
    } catch (error) {
      console.error('Error loading admin data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStaffUsername || !newStaffPassword) return;
    try {
      await apiFetch('/api/v1/admin/staff', {
        method: 'POST',
        body: JSON.stringify({
          username: newStaffUsername,
          password: newStaffPassword,
          role: newStaffRole
        })
      });
      setNewStaffUsername('');
      setNewStaffPassword('');
      toast.success('Staff account created successfully!');
      loadStaff();
    } catch (e) {
      console.error(e);
      toast.error('Failed to create staff account.');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('admin_token');
    navigate('/admin/login');
  };

  const handleSaveItem = async (data: any) => {
    if (editingItem) {
      await editMenuItem(editingItem.id, data);
    } else {
      await addMenuItem(data);
    }
    await loadData();
  };

  const handleDeleteItem = async (itemId: string) => {
    await deleteMenuItem(itemId);
    await loadData();
  };

  const toggleAvailability = async (itemId: string, currentStatus: boolean) => {
    try {
      await editMenuItem(itemId, { is_available: !currentStatus });
      setCategories(cats => cats.map(c => ({
        ...c,
        items: c.items.map(i => i.id === itemId ? { ...i, is_available: !currentStatus } : i)
      })));
    } catch (e) {
      console.error(e);
    }
  };

  const handleCloseSession = async (sessionId: string) => {
    if (!window.confirm("Mark this session as PAID and close it?")) return;
    try {
      await closeSession(sessionId);
      toast.success('Session marked as paid and closed.');
      loadSessions();
    } catch (e: any) {
      toast.error(e.message || 'Failed to close session.');
    }
  };

  const handlePrintBill = async (session: AdminSession) => {
    try {
      const res = await fetchAdminSessionOrders(session.id);
      setPrintSession({ ...session, fetchedOrders: res.data });
    } catch (e: any) {
      console.error(e);
      toast.error('Failed to load bill details.');
    }
  };

  const handleCreateTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTableLabel.trim()) return;
    try {
      await createTable(newTableLabel.trim());
      setNewTableLabel('');
      toast.success('Table created.');
      await loadTables();
    } catch (e) {
      console.error(e);
      toast.error('Failed to create table. Label might not be unique.');
    }
  };

  const downloadQR = (shortcode: string, label: string) => {
    const canvas = document.getElementById(`qr-${shortcode}`) as HTMLCanvasElement;
    if (canvas) {
      const pngUrl = canvas.toDataURL('image/png').replace('image/png', 'image/octet-stream');
      const downloadLink = document.createElement('a');
      downloadLink.href = pngUrl;
      downloadLink.download = `table-${label}-qr.png`;
      document.body.appendChild(downloadLink);
      downloadLink.click();
      document.body.removeChild(downloadLink);
    }
  };

  if (loading && !categories.length) {
    return <div className="min-h-screen bg-theme-background flex items-center justify-center text-theme-main font-bold animate-pulse">Loading Dashboard...</div>;
  }

  return (
    <div className="min-h-screen bg-theme-background text-theme-main font-sans selection:bg-theme-primary/30">
      {/* Printable Receipt */}
      {printSession && (
        <div id="printable-receipt" className="hidden print:block fixed inset-0 bg-white text-black p-8 z-[9999] font-mono">
          <div className="max-w-xs mx-auto border-2 border-black p-6">
            <h1 className="text-2xl font-black mb-1 text-center">{cafeName}</h1>
            {tenantSettings?.address && <p className="text-center text-[10px] mb-1">{tenantSettings.address}</p>}
            {tenantSettings?.phone && <p className="text-center text-[10px] mb-1">Ph: {tenantSettings.phone}</p>}
            {tenantSettings?.gstin && <p className="text-center text-[10px] mb-3">GSTIN: {tenantSettings.gstin}</p>}
            <div className="border-b border-black border-dashed my-2" />

            <div className="text-xs mb-4">
              <div className="flex justify-between mb-1">
                <span>Date:</span>
                <span>{new Date().toLocaleDateString()}</span>
              </div>
              <div className="flex justify-between mb-1">
                <span>Time:</span>
                <span>{new Date().toLocaleTimeString()}</span>
              </div>
              <div className="flex justify-between mb-1">
                <span>Table:</span>
                <span className="font-black">{printSession.table_label || '—'}</span>
              </div>
              <div className="flex justify-between mb-1">
                <span>Bill No:</span>
                <span className="truncate ml-4">{printSession.id.split('-')[0].toUpperCase()}</span>
              </div>
            </div>

            <div className="border-b border-black border-dashed my-3" />

            {/* Line items from orders matching this session */}
            <div className="text-xs space-y-1 mb-3">
              <div className="flex justify-between font-bold border-b pb-1 mb-2">
                <span>Item</span><span>Amount</span>
              </div>
              {printSession.fetchedOrders
                .filter(o => o.status !== 'CANCELED')
                .flatMap(o => o.items)
                .map((item, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span>{item.quantity}x {item.name}</span>
                    <span>{currency}{((item.unit_price || 0) * item.quantity).toFixed(2)}</span>
                  </div>
                ))
              }
            </div>

            <div className="border-b border-black border-dashed my-3" />

            {/* GST Breakdown (5% split as CGST 2.5% + SGST 2.5%) */}
            {(() => {
              const subtotal = printSession.fetchedOrders
                .filter(o => o.status !== 'CANCELED')
                .reduce((sum, o) => sum + (o.total_amount || 0), 0) / 1.05;
              const cgst = subtotal * 0.025;
              const sgst = subtotal * 0.025;
              const total = subtotal + cgst + sgst;
              return (
                <div className="text-xs space-y-1">
                  <div className="flex justify-between"><span>Subtotal</span><span>{currency}{subtotal.toFixed(2)}</span></div>
                  <div className="flex justify-between"><span>CGST (2.5%)</span><span>{currency}{cgst.toFixed(2)}</span></div>
                  <div className="flex justify-between"><span>SGST (2.5%)</span><span>{currency}{sgst.toFixed(2)}</span></div>
                  <div className="border-t border-black mt-2 pt-2 flex justify-between font-black text-sm">
                    <span>TOTAL</span><span>{currency}{total.toFixed(2)}</span>
                  </div>
                </div>
              );
            })()}

            <div className="border-b border-black border-dashed my-4" />
            <p className="text-center text-xs font-bold mt-4">THANK YOU FOR VISITING!</p>
            <p className="text-center text-[10px] mt-1">Please come again</p>
            <p className="text-center text-[10px] mt-2 text-gray-400">Powered by CafeOS</p>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="ambient-glow bg-theme-primary top-0 right-0 w-96 h-96 opacity-10" />
      
      <nav className="sticky top-0 z-30 bg-theme-background/80 backdrop-blur-md border-b border-white/5 shadow-lg border-b border-white/5">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-theme-primary/20 text-theme-primary rounded-xl">
              <Package size={24} />
            </div>
            <div>
              <h1 className="text-xl font-black text-theme-main tracking-tight">{cafeName} Admin</h1>
              <p className="text-xs text-theme-muted">{localStorage.getItem('user_name') || 'Admin'}</p>
            </div>
          </div>
          
          <div className="flex gap-2 bg-theme-surface/50 p-1 rounded-xl border border-white/5 overflow-x-auto no-scrollbar">
            {visibleNavTabs.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${
                  activeTab === tab
                    ? 'bg-theme-primary text-theme-main shadow-lg shadow-theme-primary/20' 
                    : 'text-theme-muted hover:text-theme-main hover:bg-white/5'
                }`}
              >
                {tab === 'MENU' && <Package size={16} />}
                {tab === 'ORDERS' && <ClipboardList size={16} />}
                {tab === 'SESSIONS' && <TrendingUp size={16} />}
                {tab === 'TABLES' && <LayoutGrid size={16} />}
                {tab === 'STAFF' && <Users size={16} />}
                {tab === 'FEEDBACK' && <Star size={16} />}
                {tab === 'ANALYTICS' && <BarChart3 size={16} />}
                {isMenuOnly && tab === 'TABLES' ? 'QR CODE' : tab}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <button 
              onClick={handleLogout}
              className="flex items-center gap-2 px-4 py-2 bg-theme-surface hover:bg-theme-surface text-theme-main rounded-xl transition-colors border border-white/5 text-sm font-bold"
            >
              <LogOut size={16} />
              Sign Out
            </button>
          </div>
        </div>
      </nav>

      {/* Floating Settings Button */}
      <button
        onClick={() => setActiveTab('SETTINGS')}
        className={`fixed bottom-8 right-8 p-4 rounded-full shadow-2xl transition-all z-50 flex items-center justify-center hover:scale-110 active:scale-95 ${
          activeTab === 'SETTINGS'
            ? 'bg-theme-primary text-theme-main shadow-theme-primary/50'
            : 'bg-theme-surface text-theme-main border border-white/10 hover:bg-theme-surface hover:text-theme-main'
        }`}
        title="System Settings"
      >
        <SettingsIcon size={24} className={activeTab === 'SETTINGS' ? 'animate-spin-slow' : ''} />
      </button>

      <main className="max-w-7xl mx-auto px-6 py-8 relative z-10 min-h-[80vh]">
        <AnimatePresence mode="wait">
          
          {activeTab === 'MENU' && (
            <motion.div
              key="menu"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <div className="flex flex-col md:flex-row gap-4 mb-6">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-theme-muted" size={18} />
                  <input
                    type="text"
                    placeholder="Search menu items..."
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    className="w-full bg-theme-surface border border-white/10 rounded-xl py-3 pl-10 pr-4 text-theme-main focus:outline-none focus:border-theme-primary/50"
                  />
                </div>
                <div className="flex gap-2">
                  <button 
                    onClick={() => { setEditingItem(null); setIsModalOpen(true); }}
                    className="flex items-center gap-2 px-5 py-3 bg-theme-primary hover:opacity-90 text-theme-main font-bold rounded-xl transition-all shadow-lg shadow-theme-primary/20"
                  >
                    <Plus size={18} />
                    New Item
                  </button>
                </div>
              </div>

              {/* Category Management */}
              <div className="bg-theme-surface border border-white/5 shadow-sm rounded-2xl p-6 mb-8 border border-white/5">
                <h3 className="text-lg font-bold text-theme-main mb-4 flex items-center gap-2">
                  <LayoutGrid className="text-theme-primary" size={20} />
                  Manage Categories
                </h3>
                <div className="flex flex-wrap gap-3 mb-6">
                  {categories.map((category) => (
                    <div key={category.id} className="flex items-center gap-2 bg-theme-background border border-white/5 rounded-lg pl-3 pr-1 py-1">
                      {editingCategoryId === category.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={editingCategoryName}
                            onChange={(e) => setEditingCategoryName(e.target.value)}
                            className="bg-theme-surface border border-theme-primary/50 rounded px-2 py-1 text-sm text-theme-main w-32 focus:outline-none"
                            autoFocus
                            onKeyDown={async (e) => {
                              if (e.key === 'Enter') {
                                try {
                                  await updateCategory(category.id, { name: editingCategoryName });
                                  setEditingCategoryId(null);
                                  loadData();
                                } catch (err: any) { toast.error(err.message || 'Failed to rename'); }
                              } else if (e.key === 'Escape') setEditingCategoryId(null);
                            }}
                          />
                          <button onClick={() => setEditingCategoryId(null)} className="text-xs text-theme-muted hover:text-theme-main">Cancel</button>
                        </div>
                      ) : (
                        <>
                          <span className="text-sm font-bold text-theme-main">{category.name}</span>
                          
                          <div className="flex gap-0.5 ml-2 border-l border-white/10 pl-2">
                            <button
                              disabled={categories.indexOf(category) === 0}
                              onClick={async () => {
                                const idx = categories.indexOf(category);
                                if (idx > 0) {
                                  try {
                                    // Swap sort_order with previous category
                                    const prev = categories[idx - 1];
                                    await Promise.all([
                                      updateCategory(category.id, { sort_order: prev.sort_order }),
                                      updateCategory(prev.id, { sort_order: category.sort_order })
                                    ]);
                                    loadData();
                                  } catch (e: any) { toast.error("Failed to reorder"); }
                                }
                              }}
                              className="text-theme-muted hover:text-theme-primary p-1 rounded disabled:opacity-30 transition-colors"
                            >
                              <ChevronLeft size={14} />
                            </button>
                            <button
                              disabled={categories.indexOf(category) === categories.length - 1}
                              onClick={async () => {
                                const idx = categories.indexOf(category);
                                if (idx < categories.length - 1) {
                                  try {
                                    // Swap sort_order with next category
                                    const next = categories[idx + 1];
                                    await Promise.all([
                                      updateCategory(category.id, { sort_order: next.sort_order }),
                                      updateCategory(next.id, { sort_order: category.sort_order })
                                    ]);
                                    loadData();
                                  } catch (e: any) { toast.error("Failed to reorder"); }
                                }
                              }}
                              className="text-theme-muted hover:text-theme-primary p-1 rounded disabled:opacity-30 transition-colors"
                            >
                              <ChevronRight size={14} />
                            </button>
                          </div>

                          <div className="flex gap-0.5 border-l border-white/10 pl-2">
                            <button
                              onClick={() => { setEditingCategoryId(category.id); setEditingCategoryName(category.name); }}
                              className="text-theme-muted hover:text-theme-primary p-1 rounded transition-colors"
                            >
                              <Edit2 size={12} />
                            </button>
                            <button
                              onClick={async () => {
                                if (!window.confirm(`Delete category "${category.name}"?`)) return;
                                try {
                                  await deleteCategory(category.id);
                                  loadData();
                                } catch (err: any) { toast.error(err.message || 'Cannot delete category.'); }
                              }}
                              className="text-theme-muted hover:text-red-500 p-1 rounded transition-colors"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!newCategoryName.trim()) return;
                      try {
                        await createCategory(newCategoryName, categories.length);
                        setNewCategoryName('');
                        loadData();
                      } catch (err: any) { toast.error(err.message || 'Failed to create category'); }
                    }}
                    className="flex items-center gap-2 bg-theme-background border border-white/5 rounded-lg pl-3 pr-1 py-1 focus-within:border-theme-primary/50"
                  >
                    <input
                      type="text"
                      placeholder="New Category"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      className="bg-transparent text-sm text-theme-main w-32 focus:outline-none"
                    />
                    <button type="submit" disabled={!newCategoryName.trim()} className="text-theme-primary disabled:opacity-50 hover:bg-theme-primary/10 p-1 rounded">
                      <Plus size={16} />
                    </button>
                  </form>
                </div>
                {categories.length === 0 && (
                  <div className="text-center p-8 border-2 border-dashed border-white/10 rounded-xl">
                    <p className="text-theme-muted">No categories exist yet. Create one above to get started!</p>
                  </div>
                )}
              </div>


              <div className="space-y-8">
                {categories.map((category) => {
                  const filteredItems = menuSearch
                    ? category.items.filter(item =>
                        item.name.toLowerCase().includes(menuSearch.toLowerCase()) ||
                        (item.description || '').toLowerCase().includes(menuSearch.toLowerCase())
                      )
                    : category.items;
                  if (filteredItems.length === 0) return null;
                  return (
                  <div key={category.id}>
                    <h2 className="text-xl font-bold text-theme-main mb-4 flex items-center gap-2">
                      {category.name}
                      <span className="text-xs bg-theme-surface text-theme-muted px-2 py-1 rounded-full">
                        {filteredItems.length} items
                      </span>
                    </h2>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                      {filteredItems.map((item) => (
                        <div key={item.id} className="bg-theme-surface border border-white/5 shadow-sm p-4 rounded-2xl border border-white/5 flex flex-col group transition-all hover:border-theme-primary/30">
                          <div className="flex justify-between items-start mb-2 gap-3">
                            {item.image_url && (
                              <img src={item.image_url} alt={item.name} loading="lazy" className="w-12 h-12 rounded-lg object-cover bg-theme-background border border-white/10 shrink-0" />
                            )}
                            <div className="flex-1 min-w-0">
                              <h3 className="font-bold text-theme-main text-lg leading-tight truncate">{item.name}</h3>
                            </div>
                            <button 
                              onClick={() => { setEditingItem(item); setIsModalOpen(true); }}
                              className="text-theme-muted hover:text-theme-primary p-1.5 bg-theme-surface rounded-lg transition-colors shrink-0 -mt-1"
                            >
                              <Edit2 size={14} />
                            </button>
                          </div>
                          <p className="text-sm text-theme-muted line-clamp-2 mb-4 flex-1">
                            {item.description || 'No description provided.'}
                          </p>
                          <div className="flex items-center justify-between mt-auto pt-4 border-t border-white/5">
                            <span className="font-black text-theme-primary">{currency}{item.price.toFixed(2)}</span>
                            
                            <button 
                              onClick={() => toggleAvailability(item.id, item.is_available)}
                              className={`text-xs px-3 py-1.5 rounded-lg font-bold transition-colors ${
                                item.is_available 
                                  ? 'bg-green-500/10 text-green-500 border border-green-500/20 hover:bg-green-500/20' 
                                  : 'bg-red-500/10 text-red-500 border border-red-500/20 hover:bg-red-500/20'
                              }`}
                            >
                              {item.is_available ? 'Available' : 'Out of Stock'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {activeTab === 'ORDERS' && (
            <motion.div
              key="orders"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-4"
            >
              <div className="bg-theme-surface border border-white/5 shadow-sm rounded-2xl overflow-hidden border border-white/5">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-theme-surface/50 text-xs uppercase font-bold text-theme-muted border-b border-white/5">
                      <tr>
                        <th className="px-6 py-4">Order #</th>
                        <th className="px-6 py-4">Date</th>
                        <th className="px-6 py-4">Status</th>
                        <th className="px-6 py-4">Items</th>
                        <th className="px-6 py-4">Total</th>
                        <th className="px-6 py-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {orders.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-6 py-16 text-center text-theme-muted border-b border-white/5">
                            <div className="flex flex-col items-center justify-center space-y-3">
                              <div className="w-16 h-16 rounded-2xl bg-theme-surface flex items-center justify-center border border-white/5 shadow-sm">
                                <Package size={24} className="opacity-40" />
                              </div>
                              <div>
                                <p className="font-bold text-theme-main">No orders yet</p>
                                <p className="text-xs opacity-70">New orders will appear here automatically.</p>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        orders.map((order) => (
                          <tr key={order.id} className="hover:bg-white/[0.02] transition-colors">
                            <td className="px-6 py-4 font-bold text-theme-main">#{order.order_number}</td>
                            <td className="px-6 py-4 text-theme-muted">{new Date(order.created_at).toLocaleString()}</td>
                            <td className="px-6 py-4">
                              <span className={`px-2.5 py-1 text-[10px] font-black tracking-wider uppercase rounded-full border ${
                                order.status === 'CANCELED' ? 'bg-red-500/10 text-red-500 border-red-500/20' :
                                order.status === 'SERVED' ? 'bg-accent-violet/10 text-accent-violet border-accent-violet/20' :
                                'bg-accent-blue/10 text-accent-blue border-accent-blue/20'
                              }`}>
                                {order.status}
                              </span>
                            </td>
                            <td className="px-6 py-4 text-theme-muted">
                              {order.items.map(i => `${i.quantity}x ${i.name}`).join(', ')}
                            </td>
                            <td className="px-6 py-4 font-black text-theme-primary">{currency}{order.total_amount.toFixed(2)}</td>
                            <td className="px-6 py-4 text-right">
                              {order.status !== 'CANCELED' && order.status !== 'SERVED' && (
                                <button
                                  onClick={async () => {
                                    if (window.confirm(`Cancel Order #${order.order_number}?`)) {
                                      try {
                                        const { updateOrderStatus } = await import('../api/client');
                                        await updateOrderStatus(order.id, 'CANCELED');
                                        loadOrders();
                                      } catch (e) {
                                        console.error(e);
                                        toast.error('Failed to cancel order.');
                                      }
                                    }
                                  }}
                                  className="text-xs font-bold text-red-500 bg-red-500/10 hover:bg-red-500/20 px-3 py-1.5 rounded-lg border border-red-500/20 transition-colors"
                                >
                                  Cancel
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              {/* Pagination Controls */}
              <div className="flex items-center justify-between px-2">
                <button
                  onClick={() => setOrdersPage(p => Math.max(0, p - 1))}
                  disabled={ordersPage === 0}
                  className="px-4 py-2 bg-theme-surface hover:bg-theme-surface text-sm font-bold text-theme-main rounded-xl border border-white/5 disabled:opacity-40 transition-colors"
                >
                  ← Previous
                </button>
                <span className="text-xs text-theme-muted font-bold">Page {ordersPage + 1}</span>
                <button
                  onClick={() => setOrdersPage(p => p + 1)}
                  disabled={orders.length < ORDERS_PER_PAGE}
                  className="px-4 py-2 bg-theme-surface hover:bg-theme-surface text-sm font-bold text-theme-main rounded-xl border border-white/5 disabled:opacity-40 transition-colors"
                >
                  Next →
                </button>
              </div>
            </motion.div>
          )}

          {activeTab === 'SESSIONS' && (
            <motion.div
              key="sessions"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-theme-surface border border-white/5 shadow-sm rounded-2xl overflow-hidden border border-white/5"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-theme-surface/50 text-xs uppercase font-bold text-theme-muted border-b border-white/5">
                    <tr>
                      <th className="px-6 py-4">Table</th>
                      <th className="px-6 py-4">Status</th>
                      <th className="px-6 py-4">Opened</th>
                      <th className="px-6 py-4 text-right">Bill</th>
                      <th className="px-6 py-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {sessions.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-6 py-16 text-center text-theme-muted border-b border-white/5">
                          <div className="flex flex-col items-center justify-center space-y-3">
                            <div className="w-16 h-16 rounded-2xl bg-theme-surface flex items-center justify-center border border-white/5 shadow-sm">
                              <ClipboardList size={24} className="opacity-40" />
                            </div>
                            <div>
                              <p className="font-bold text-theme-main">No active sessions</p>
                              <p className="text-xs opacity-70">When customers scan a QR code, their table session will appear here.</p>
                            </div>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      sessions.map((session) => (
                        <tr key={session.id} className="hover:bg-white/[0.02] transition-colors">
                          <td className="px-6 py-4">
                            <span className="font-black text-theme-main text-base">{session.table_label || '—'}</span>
                          </td>
                          <td className="px-6 py-4">
                            <span className={`px-2.5 py-1 text-[10px] font-black tracking-wider uppercase rounded-full border ${
                              session.status === 'PAYMENT_PENDING'
                                ? 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20'
                                : 'bg-green-500/10 text-green-500 border-green-500/20'
                            }`}>
                              {session.status === 'PAYMENT_PENDING' ? 'Bill Requested' : 'Active'}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-theme-muted text-xs">{new Date(session.opened_at).toLocaleTimeString()}</td>
                          <td className="px-6 py-4 font-black text-theme-primary text-right">{theme.currency}{session.total_bill.toFixed(2)}</td>
                          <td className="px-6 py-4 text-right flex justify-end gap-3">
                            {session.status !== 'CLOSED' && (
                              <button onClick={() => handleCloseSession(session.id)} className="text-theme-primary font-bold hover:text-brand-300 text-xs">Mark Paid</button>
                            )}
                            <button onClick={() => handlePrintBill(session)} className="text-theme-muted font-bold hover:text-theme-main text-xs">Print</button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </motion.div>
          )}

          {/* TABLES TAB */}
          {activeTab === 'TABLES' && (
            <motion.div
              key="tables"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-theme-surface border border-white/5 shadow-sm rounded-2xl overflow-hidden border border-white/5 p-6 space-y-6"
            >
              <div className="flex justify-between items-center">
                <div>
                  <h2 className="text-xl font-bold text-theme-main flex items-center gap-2">
                    <Package className="text-theme-primary" /> {isMenuOnly ? 'Digital Menu QR Code' : 'Table Management'}
                  </h2>
                  <p className="text-sm text-theme-muted mt-1">
                    {isMenuOnly
                      ? 'Print this single QR code for your counter or tables to open your read-only digital menu.'
                      : 'Manage dining tables and generate QR codes.'}
                  </p>
                </div>
                {!isMenuOnly && (
                  <form onSubmit={handleCreateTable} className="flex gap-2">
                    <input
                      type="text"
                      value={newTableLabel}
                      onChange={e => setNewTableLabel(e.target.value)}
                      placeholder="e.g. Table 1"
                      className="bg-theme-surface border border-white/5 rounded-xl px-4 py-2 text-sm text-theme-main focus:outline-none focus:border-theme-primary/50"
                    />
                    <button
                      type="submit"
                      disabled={!newTableLabel.trim()}
                      className="flex items-center gap-2 px-4 py-2 bg-theme-primary hover:bg-theme-primary text-theme-main rounded-xl text-sm font-bold disabled:opacity-50 transition-colors"
                    >
                      <Plus size={16} />
                      Add Table
                    </button>
                  </form>
                )}
              </div>

              {isMenuOnly && (
                (() => {
                  const menuSlug = tenantSettings?.slug || tenantSlug || '';
                  const publicUrl = menuSlug
                    ? `${window.location.protocol}//${window.location.host}/m/${menuSlug}`
                    : `${window.location.protocol}//${window.location.host}/menu`;
                  return (
                    <div className="max-w-sm bg-theme-surface border border-white/10 rounded-2xl p-6 flex flex-col items-center text-center space-y-4">
                      <h3 className="font-bold text-lg text-theme-main">{cafeName} — Public Menu</h3>
                      <div className="bg-white p-3 rounded-xl">
                        <QRCodeCanvas
                          id="qr-public-menu"
                          value={publicUrl}
                          size={180}
                          bgColor="#ffffff"
                          fgColor="#000000"
                          level="H"
                          includeMargin={false}
                        />
                      </div>
                      <div className="text-xs text-theme-muted break-all w-full">{publicUrl}</div>
                      <div className="flex w-full gap-2">
                        <button
                          onClick={() => downloadQR('public-menu', `${cafeName}-Menu`)}
                          className="flex-1 bg-theme-primary text-white py-2.5 rounded-xl text-xs font-bold hover:opacity-90 transition-opacity"
                        >
                          Download QR
                        </button>
                        <button
                          onClick={() => {
                            navigator.clipboard?.writeText(publicUrl);
                            toast.success('Menu link copied!');
                          }}
                          className="flex-1 bg-theme-background border border-white/10 text-theme-main py-2.5 rounded-xl text-xs font-bold hover:border-theme-primary/40 transition-colors"
                        >
                          Copy Link
                        </button>
                      </div>
                    </div>
                  );
                })()
              )}

              {!isMenuOnly && <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {tables.length === 0 ? (
                  <div className="col-span-full py-16 text-center text-theme-muted">
                    <div className="flex flex-col items-center justify-center space-y-3">
                      <div className="w-16 h-16 rounded-2xl bg-theme-surface flex items-center justify-center border border-white/5 shadow-sm">
                        <LayoutGrid size={24} className="opacity-40" />
                      </div>
                      <div>
                        <p className="font-bold text-theme-main">No tables created</p>
                        <p className="text-xs opacity-70">Add your first table above to generate its QR code.</p>
                      </div>
                    </div>
                  </div>
                ) : (
                  tables.map(table => {
                    const qrUrl = `${window.location.protocol}//${window.location.host}/s/${table.qr_shortcode}`;
                    return (
                      <div key={table.id} className="bg-theme-surface border border-white/5 rounded-xl p-4 flex flex-col items-center text-center space-y-4">
                        <div className="flex flex-col items-center gap-1">
                          <h3 className="font-bold text-lg text-theme-main">{table.label}</h3>
                          <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                            table.is_occupied 
                              ? 'bg-red-500/10 text-red-500 border-red-500/20' 
                              : 'bg-green-500/10 text-green-500 border-green-500/20'
                          }`}>
                            {table.is_occupied ? 'Occupied' : 'Free'}
                          </span>
                        </div>
                        <div className="bg-white p-2 rounded-lg">
                          <QRCodeCanvas
                            id={`qr-${table.qr_shortcode}`}
                            value={qrUrl}
                            size={120}
                            bgColor="#ffffff"
                            fgColor="#000000"
                            level="H"
                            includeMargin={false}
                          />
                        </div>
                        
                        <div className="text-xs text-theme-muted break-all w-full">{qrUrl}</div>

                        <div className="flex w-full gap-2 pt-2">
                          <button
                            onClick={() => downloadQR(table.qr_shortcode, table.label)}
                            className="flex-1 bg-theme-surface hover:bg-theme-surface text-theme-main py-2 rounded-lg text-xs font-bold transition-colors"
                          >
                            Download QR
                          </button>
                          <button
                            onClick={async () => {
                              if (window.confirm('Delete this table?')) {
                                try {
                                  await deleteTable(table.id);
                                  toast.success('Table deleted.');
                                  loadTables();
                                } catch (e) {
                                  console.error(e);
                                  toast.error('Failed to delete table.');
                                }
                              }
                            }}
                            className="bg-red-500/10 hover:bg-red-500/20 text-red-500 px-3 py-2 rounded-lg transition-colors"
                          >
                            <LogOut size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>}
            </motion.div>
          )}

          {/* ANALYTICS TAB */}
          {activeTab === 'ANALYTICS' && (
            <motion.div
              key="analytics"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              <div className="flex justify-between items-center mb-6">
                <div>
                  <h2 className="text-xl font-bold text-theme-main flex items-center gap-2">
                    <BarChart3 className="text-theme-primary" /> Performance Analytics
                  </h2>
                  <p className="text-sm text-theme-muted mt-1">Track your cafe's revenue and popular items.</p>
                </div>
                <div>
                  <select 
                    value={analyticsTimeRange}
                    onChange={(e) => setAnalyticsTimeRange(e.target.value)}
                    className="bg-theme-surface border border-white/10 rounded-xl px-4 py-2 text-sm font-bold text-theme-main focus:outline-none focus:border-theme-primary/50 cursor-pointer shadow-sm hover:bg-theme-surface/80 transition-colors"
                  >
                    <option value="today">Today</option>
                    <option value="this_week">This Week</option>
                    <option value="this_month">This Month</option>
                    <option value="all_time">All Time</option>
                  </select>
                </div>
              </div>

              {!analytics ? (
                <div className="space-y-6 animate-pulse">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    {[1, 2, 3, 4].map(i => <div key={i} className="bg-theme-surface h-32 rounded-2xl border border-white/5 shadow-sm" />)}
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-theme-surface h-80 rounded-2xl border border-white/5 shadow-sm" />
                    <div className="bg-theme-surface h-80 rounded-2xl border border-white/5 shadow-sm" />
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    <div className="bg-theme-surface border border-white/5 shadow-sm p-6 rounded-2xl border border-white/5 relative overflow-hidden">
                      <div className="absolute top-0 right-0 p-6 opacity-10">
                        <TrendingUp size={64} className="text-theme-primary" />
                      </div>
                      <h3 className="text-theme-muted text-sm font-bold uppercase tracking-wider mb-2">Total Revenue</h3>
                      <div className="text-4xl font-black text-theme-main">{theme.currency}{analytics.total_revenue.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div>
                    </div>

                    <div className="bg-theme-surface border border-white/5 shadow-sm p-6 rounded-2xl border border-white/5 relative overflow-hidden">
                      <div className="absolute top-0 right-0 p-6 opacity-10">
                        <ClipboardList size={64} className="text-accent-blue" />
                      </div>
                      <h3 className="text-theme-muted text-sm font-bold uppercase tracking-wider mb-2">Total Orders</h3>
                      <div className="text-4xl font-black text-theme-main">{analytics.total_orders}</div>
                    </div>

                    <div className="bg-theme-surface border border-white/5 shadow-sm p-6 rounded-2xl border border-white/5 relative overflow-hidden">
                      <div className="absolute top-0 right-0 p-6 opacity-10">
                        <Package size={64} className="text-yellow-500" />
                      </div>
                      <h3 className="text-theme-muted text-sm font-bold uppercase tracking-wider mb-2">Active Kitchen Orders</h3>
                      <div className="text-4xl font-black text-theme-main">{analytics.active_orders}</div>
                    </div>

                    <div className="bg-theme-surface border border-white/5 shadow-sm p-6 rounded-2xl border border-white/5 relative overflow-hidden">
                      <div className="absolute top-0 right-0 p-6 opacity-10">
                        <BarChart3 size={64} className="text-green-500" />
                      </div>
                      <h3 className="text-theme-muted text-sm font-bold uppercase tracking-wider mb-2">Avg Order Value</h3>
                      <div className="text-4xl font-black text-theme-main">{theme.currency}{(analytics.average_order_value || 0).toFixed(2)}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-theme-surface border border-white/5 shadow-sm p-6 rounded-2xl border border-white/5">
                      <h3 className="text-lg font-bold text-theme-main mb-4">Revenue (Last 7 Days)</h3>
                      <div className="h-64">
                        {analytics?.daily_revenue?.length > 0 ? (
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={analytics.daily_revenue}>
                              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                              <XAxis 
                                dataKey="date" 
                                stroke="#6b7280" 
                                fontSize={12} 
                                tickFormatter={(val) => new Date(val).toLocaleDateString(undefined, { weekday: 'short' })}
                              />
                              <YAxis 
                                stroke="#6b7280" 
                                fontSize={12} 
                                tickFormatter={(val) => `${theme.currency}${val}`}
                              />
                              <Tooltip 
                                cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                                contentStyle={{ backgroundColor: '#111827', borderColor: '#374151', color: '#fff', borderRadius: '0.75rem' }}
                                itemStyle={{ color: '#0ea5e9' }}
                                formatter={(value: any) => [`${theme.currency}${Number(value).toFixed(2)}`, 'Revenue']}
                                labelFormatter={(label: any) => new Date(label).toLocaleDateString()}
                              />
                              <Bar dataKey="revenue" fill="#0ea5e9" radius={[4, 4, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-theme-muted">
                            No revenue data available
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="bg-theme-surface border border-white/5 shadow-sm p-6 rounded-2xl border border-white/5">
                      <h3 className="text-lg font-bold text-theme-main mb-4">Popular Items</h3>
                      <div className="space-y-4">
                        {analytics.popular_items.map((item: any, idx: number) => (
                          <div key={idx} className="flex items-center justify-between p-4 bg-theme-surface/50 rounded-xl border border-white/5">
                            <div className="flex items-center gap-4">
                              <div className="w-8 h-8 rounded-full bg-theme-primary/20 text-theme-primary flex items-center justify-center font-bold">
                                {idx + 1}
                              </div>
                              <span className="font-bold text-theme-main">{item.name}</span>
                            </div>
                            <div className="text-theme-muted font-medium">
                              <span className="text-theme-main">{item.sold}</span> units sold
                            </div>
                          </div>
                        ))}
                        {analytics.popular_items.length === 0 && (
                          <div className="text-center text-theme-muted py-4 flex flex-col items-center">
                            <Star size={24} className="opacity-20 mb-2" />
                            Not enough data to determine popular items.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </motion.div>
          )}

          {/* STAFF TAB */}
          {activeTab === 'STAFF' && (
            <motion.div
              key="staff"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              <div className="bg-theme-surface border border-white/5 shadow-sm rounded-2xl overflow-hidden border border-white/5 p-6">
                <h2 className="text-xl font-bold text-theme-main mb-4">Add Staff Member</h2>
                <form onSubmit={handleCreateStaff} className="flex flex-col md:flex-row gap-4">
                  <input
                    type="email"
                    placeholder="Staff Email (Username)"
                    value={newStaffUsername}
                    onChange={(e) => setNewStaffUsername(e.target.value)}
                    className="flex-1 bg-theme-surface border border-white/10 rounded-xl px-4 py-2 text-theme-main focus:outline-none focus:border-theme-primary/50"
                    required
                  />
                  <input
                    type="password"
                    placeholder="Password"
                    value={newStaffPassword}
                    onChange={(e) => setNewStaffPassword(e.target.value)}
                    className="flex-1 bg-theme-surface border border-white/10 rounded-xl px-4 py-2 text-theme-main focus:outline-none focus:border-theme-primary/50"
                    required
                  />
                  <select
                    value={newStaffRole}
                    onChange={(e) => setNewStaffRole(e.target.value as 'ADMIN' | 'KITCHEN')}
                    className="bg-theme-surface border border-white/10 rounded-xl px-4 py-2 text-theme-main focus:outline-none focus:border-theme-primary/50"
                  >
                    <option value="KITCHEN">KITCHEN</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                  <button
                    type="submit"
                    className="bg-theme-primary hover:bg-theme-primary text-theme-main font-bold rounded-xl px-6 py-2 transition-all shadow-lg shadow-theme-primary/20"
                  >
                    Add
                  </button>
                </form>
              </div>

              <div className="bg-theme-surface border border-white/5 shadow-sm rounded-2xl overflow-hidden border border-white/5">
                <table className="w-full text-left text-sm">
                  <thead className="bg-theme-surface/50 text-xs uppercase font-bold text-theme-muted border-b border-white/5">
                    <tr>
                      <th className="px-6 py-4">Username</th>
                      <th className="px-6 py-4">Role</th>
                      <th className="px-6 py-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {staff.map((s) => (
                      <tr key={s.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="px-6 py-4 text-theme-main font-medium">{s.username}</td>
                        <td className="px-6 py-4">
                          <span className={`px-2 py-1 rounded text-xs font-bold ${s.role === 'ADMIN' ? 'bg-accent-blue/20 text-accent-blue' : 'bg-theme-primary/20 text-theme-primary'}`}>
                            {s.role}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button
                            onClick={async () => {
                              if (!window.confirm(`Delete staff account "${s.username}"? This cannot be undone.`)) return;
                              try {
                                await deleteStaff(s.id);
                                toast.success(`Staff "${s.username}" deleted.`);
                                loadStaff();
                              } catch (e: any) {
                                toast.error(e.message || 'Failed to delete staff.');
                              }
                            }}
                            className="text-red-500 hover:text-red-400 p-1.5 rounded-lg hover:bg-red-500/10 transition-colors"
                            title="Delete staff"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {staff.length === 0 && (
                      <tr>
                        <td colSpan={3} className="px-6 py-16 text-center text-theme-muted border-b border-white/5">
                          <div className="flex flex-col items-center justify-center space-y-3">
                            <div className="w-16 h-16 rounded-2xl bg-theme-surface flex items-center justify-center border border-white/5 shadow-sm">
                              <Users size={24} className="opacity-40" />
                            </div>
                            <div>
                              <p className="font-bold text-theme-main">No staff accounts found</p>
                              <p className="text-xs opacity-70">Add a kitchen or admin staff member above.</p>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </motion.div>
          )}
          
          {/* FEEDBACK TAB */}
          {activeTab === 'FEEDBACK' && (
            <motion.div
              key="feedback"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-theme-surface border border-white/5 shadow-sm rounded-2xl overflow-hidden border border-white/5"
            >
              <div className="p-6 border-b border-white/5 flex justify-between items-center">
                <div>
                  <h2 className="text-xl font-bold text-theme-main flex items-center gap-2">
                    <TrendingUp className="text-theme-primary" /> Customer Feedback
                  </h2>
                  <p className="text-sm text-theme-muted mt-1">Review ratings and comments left by customers.</p>
                </div>
                {feedbackTotal > 0 && (
                  <div className="bg-theme-surface/50 border border-white/10 px-4 py-2 rounded-xl flex items-center gap-3">
                    <div className="flex gap-1 text-yellow-500">
                      <Star size={16} className="fill-current" />
                    </div>
                    <span className="font-bold text-theme-main text-lg">{feedbackAvg.toFixed(1)}</span>
                    <span className="text-theme-muted text-sm">avg rating</span>
                  </div>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-theme-surface/50 text-xs uppercase font-bold text-theme-muted border-b border-white/5">
                    <tr>
                      <th className="px-6 py-4">Date</th>
                      <th className="px-6 py-4">Table</th>
                      <th className="px-6 py-4">Rating</th>
                      <th className="px-6 py-4">Comment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {feedbackList.map((f) => (
                      <tr key={f.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="px-6 py-4 text-theme-muted">{new Date(f.created_at).toLocaleString()}</td>
                        <td className="px-6 py-4 font-medium text-theme-main">{f.table_label}</td>
                        <td className="px-6 py-4">
                          <div className="flex gap-1 text-yellow-500">
                            {[1, 2, 3, 4, 5].map(star => (
                              <svg key={star} className={`w-4 h-4 ${star <= f.rating ? 'fill-current' : 'text-theme-muted'}`} viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                              </svg>
                            ))}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-theme-main max-w-sm truncate">{f.comment || '-'}</td>
                      </tr>
                    ))}
                    {feedbackList.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-6 py-16 text-center text-theme-muted border-b border-white/5">
                          <div className="flex flex-col items-center justify-center space-y-3">
                            <div className="w-16 h-16 rounded-2xl bg-theme-surface flex items-center justify-center border border-white/5 shadow-sm">
                              <Star size={24} className="opacity-40" />
                            </div>
                            <div>
                              <p className="font-bold text-theme-main">No feedback yet</p>
                              <p className="text-xs opacity-70">Customer ratings and comments will appear here.</p>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              
              {feedbackTotal > FEEDBACK_LIMIT && (
                <div className="p-4 border-t border-white/5 flex items-center justify-between">
                  <div className="text-sm text-theme-muted">
                    Showing {feedbackPage * FEEDBACK_LIMIT + 1} to {Math.min((feedbackPage + 1) * FEEDBACK_LIMIT, feedbackTotal)} of {feedbackTotal} entries
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setFeedbackPage(p => Math.max(0, p - 1))}
                      disabled={feedbackPage === 0}
                      className="px-4 py-2 bg-theme-surface border border-white/10 rounded-lg text-sm text-theme-main disabled:opacity-50 hover:bg-theme-surface/80"
                    >
                      Previous
                    </button>
                    <button
                      onClick={() => setFeedbackPage(p => p + 1)}
                      disabled={(feedbackPage + 1) * FEEDBACK_LIMIT >= feedbackTotal}
                      className="px-4 py-2 bg-theme-surface border border-white/10 rounded-lg text-sm text-theme-main disabled:opacity-50 hover:bg-theme-surface/80"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          )}
          
          {/* SETTINGS TAB */}
          {activeTab === 'SETTINGS' && (
            <motion.div
              key="settings"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              {/* Business Info */}
              <div className="bg-theme-surface border border-white/5 shadow-sm rounded-2xl overflow-hidden">
                <div className="p-6 border-b border-white/5">
                  <h2 className="text-xl font-bold text-theme-main flex items-center gap-2">
                    <Package className="text-theme-primary" /> Business Information
                  </h2>
                  <p className="text-sm text-theme-muted mt-1">This information appears on printed receipts. Required for GST compliance in India.</p>
                </div>
                <form
                  className="p-6 space-y-4"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setSettingsSaving(true);
                    try {
                      const res = await updateSettings({
                        name: settingsForm.name,
                        currency_symbol: settingsForm.currency_symbol,
                        gstin: settingsForm.gstin || undefined,
                        address: settingsForm.address || undefined,
                        phone: settingsForm.phone || undefined,
                      });
                      setTenantSettings(res.data);
                      toast.success('Business settings saved!');
                    } catch (e: any) {
                      toast.error(e.message || 'Failed to save settings.');
                    } finally {
                      setSettingsSaving(false);
                    }
                  }}
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-theme-muted mb-1 uppercase tracking-wider">Cafe Name *</label>
                      <input
                        type="text"
                        value={settingsForm.name}
                        onChange={e => setSettingsForm(f => ({ ...f, name: e.target.value }))}
                        placeholder="e.g. Cafe Mocha"
                        required
                        className="w-full bg-theme-surface border border-white/10 rounded-xl px-4 py-2.5 text-theme-main focus:outline-none focus:border-theme-primary/50"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-theme-muted mb-1 uppercase tracking-wider">Currency Symbol</label>
                      <input
                        type="text"
                        value={settingsForm.currency_symbol}
                        onChange={e => setSettingsForm(f => ({ ...f, currency_symbol: e.target.value }))}
                        placeholder="₹"
                        className="w-full bg-theme-surface border border-white/10 rounded-xl px-4 py-2.5 text-theme-main focus:outline-none focus:border-theme-primary/50"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-theme-muted mb-1 uppercase tracking-wider">Phone Number</label>
                      <input
                        type="text"
                        value={settingsForm.phone}
                        onChange={e => setSettingsForm(f => ({ ...f, phone: e.target.value }))}
                        placeholder="+91 98765 43210"
                        className="w-full bg-theme-surface border border-white/10 rounded-xl px-4 py-2.5 text-theme-main focus:outline-none focus:border-theme-primary/50"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-theme-muted mb-1 uppercase tracking-wider">GSTIN</label>
                      <input
                        type="text"
                        value={settingsForm.gstin}
                        onChange={e => setSettingsForm(f => ({ ...f, gstin: e.target.value }))}
                        placeholder="27AAAAA0000A1Z5"
                        className="w-full bg-theme-surface border border-white/10 rounded-xl px-4 py-2.5 text-theme-main focus:outline-none focus:border-theme-primary/50"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-bold text-theme-muted mb-1 uppercase tracking-wider">Address</label>
                      <input
                        type="text"
                        value={settingsForm.address}
                        onChange={e => setSettingsForm(f => ({ ...f, address: e.target.value }))}
                        placeholder="Shop No. 5, MG Road, Nagpur - 440001"
                        className="w-full bg-theme-surface border border-white/10 rounded-xl px-4 py-2.5 text-theme-main focus:outline-none focus:border-theme-primary/50"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={settingsSaving}
                    className="bg-theme-primary hover:opacity-90 text-theme-main font-bold rounded-xl px-6 py-2.5 transition-all shadow-lg shadow-theme-primary/20 disabled:opacity-50"
                  >
                    {settingsSaving ? 'Saving...' : 'Save Business Info'}
                  </button>
                </form>
              </div>

              {/* Theme Selection */}
              <div className="bg-theme-surface border border-white/5 shadow-sm rounded-2xl overflow-hidden">
                <div className="p-6 border-b border-white/5">
                  <h2 className="text-xl font-bold text-theme-main flex items-center gap-2">
                    <SettingsIcon className="text-theme-primary" /> Theme Selection
                  </h2>
                  <p className="text-sm text-theme-muted mt-1">Choose a visual theme for your customer menu and staff interfaces.</p>
                </div>
                <div className="p-6">
                  <ThemePicker />
                </div>
              </div>
            </motion.div>
          )}

        </AnimatePresence>
      </main>

      <MenuItemModal 
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveItem}
        onDelete={editingItem ? () => handleDeleteItem(editingItem.id) : undefined}
        categories={categories}
        initialData={editingItem}
      />
    </div>
  );
}
