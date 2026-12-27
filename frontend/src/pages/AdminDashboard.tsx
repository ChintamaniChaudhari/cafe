import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ChevronLeft,
  ChevronRight,
  Edit2,
  LayoutGrid,
  LogOut,
  Package,
  Plus,
  QrCode,
  Search,
  Settings as SettingsIcon,
  Trash2,
} from 'lucide-react'
import { QRCodeCanvas } from 'qrcode.react'
import toast from 'react-hot-toast'
import {
  addMenuItem,
  createCategory,
  deleteCategory,
  deleteMenuItem,
  editMenuItem,
  fetchCategories,
  fetchMenu,
  fetchSettings,
  updateCategory,
  updateSettings,
  type CategoryData,
  type MenuItemData,
  type TenantSettings,
} from '../api/client'
import MenuItemModal from '../components/MenuItemModal'
import ThemePicker from '../components/ThemePicker'
import { useAppConfig, useTheme } from '../theme/ThemeProvider'

type TabType = 'MENU' | 'QR' | 'SETTINGS'

export default function AdminDashboard() {
  const theme = useTheme()
  const { tenantSlug } = useAppConfig()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const validTabs: TabType[] = ['MENU', 'QR', 'SETTINGS']
  const rawTab = (searchParams.get('tab') || 'MENU').toUpperCase() as TabType
  const [activeTab, setActiveTab] = useState<TabType>(
    validTabs.includes(rawTab) ? rawTab : 'MENU',
  )

  const [categories, setCategories] = useState<CategoryData[]>([])
  const [menuSearch, setMenuSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<MenuItemData | null>(null)

  const [newCategoryName, setNewCategoryName] = useState('')
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null)
  const [editingCategoryName, setEditingCategoryName] = useState('')

  const [tenantSettings, setTenantSettings] = useState<TenantSettings | null>(null)
  const [settingsForm, setSettingsForm] = useState({
    name: '',
    currency_symbol: '₹',
    gstin: '',
    address: '',
    phone: '',
  })
  const [settingsSaving, setSettingsSaving] = useState(false)

  useEffect(() => {
    setSearchParams({ tab: activeTab.toLowerCase() }, { replace: true })
  }, [activeTab, setSearchParams])

  const loadData = async () => {
    try {
      setLoading(true)
      const [menuData, catRes] = await Promise.all([fetchMenu(), fetchCategories()])
      const itemsByCat = new Map(menuData.categories.map((c) => [c.id, c.items]))
      setCategories(
        catRes.data.map((c) => ({
          id: c.id,
          name: c.name,
          sort_order: c.sort_order,
          items: itemsByCat.get(c.id) || [],
        })),
      )
    } catch (e: any) {
      toast.error(e.message || 'Failed to load menu')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const token = localStorage.getItem('admin_token')
    if (!token) {
      navigate('/admin/login')
      return
    }
    loadData()
    fetchSettings()
      .then((res) => {
        setTenantSettings(res.data)
        setSettingsForm({
          name: res.data.name || '',
          currency_symbol: res.data.currency_symbol || '₹',
          gstin: res.data.gstin || '',
          address: res.data.address || '',
          phone: res.data.phone || '',
        })
      })
      .catch(() => {})
  }, [navigate])

  const handleLogout = () => {
    localStorage.removeItem('admin_token')
    localStorage.removeItem('user_role')
    navigate('/admin/login')
  }

  const cafeName = tenantSettings?.name || theme.brandName || 'CafeOS'
  const currency = tenantSettings?.currency_symbol || theme.currency || '₹'
  const slug = tenantSettings?.slug || tenantSlug || ''
  const publicUrl = slug
    ? `${window.location.origin}/m/${slug}`
    : `${window.location.origin}/`

  const downloadQR = () => {
    const canvas = document.getElementById('qr-public-menu') as HTMLCanvasElement | null
    if (!canvas) return
    const url = canvas.toDataURL('image/png')
    const link = document.createElement('a')
    link.href = url
    link.download = `${cafeName.replace(/\s+/g, '-')}-Menu-QR.png`
    link.click()
  }

  const handleSaveItem = async (data: any) => {
    if (editingItem) {
      await editMenuItem(editingItem.id, data)
      toast.success('Item updated!')
    } else {
      await addMenuItem(data)
      toast.success('Item added!')
    }
    await loadData()
  }

  const handleDeleteItem = async () => {
    if (!editingItem) return
    await deleteMenuItem(editingItem.id)
    toast.success('Item deleted!')
    await loadData()
  }

  const filteredCategories = categories.map((cat) => ({
    ...cat,
    items: cat.items.filter(
      (i) =>
        !menuSearch.trim() ||
        i.name.toLowerCase().includes(menuSearch.toLowerCase()) ||
        (i.description || '').toLowerCase().includes(menuSearch.toLowerCase()),
    ),
  }))

  return (
    <div className="min-h-screen bg-theme-background text-theme-main relative overflow-x-hidden">
      <div className="ambient-glow bg-theme-primary top-0 right-0 w-96 h-96 opacity-10" />

      <nav className="sticky top-0 z-30 bg-theme-background/80 backdrop-blur-md border-b border-white/5 shadow-lg">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-theme-primary/20 text-theme-primary rounded-xl">
              <Package size={24} />
            </div>
            <div>
              <h1 className="text-xl font-black text-theme-main tracking-tight">
                {cafeName} Menu
              </h1>
              <p className="text-xs text-theme-muted">Digital Menu Admin</p>
            </div>
          </div>

          <div className="flex gap-2 bg-theme-surface/50 p-1 rounded-xl border border-white/5">
            {validTabs.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${
                  activeTab === tab
                    ? 'bg-theme-primary text-white shadow-lg shadow-theme-primary/20'
                    : 'text-theme-muted hover:text-theme-main hover:bg-white/5'
                }`}
              >
                {tab === 'MENU' && <Package size={16} />}
                {tab === 'QR' && <QrCode size={16} />}
                {tab === 'SETTINGS' && <SettingsIcon size={16} />}
                {tab === 'QR' ? 'QR CODE' : tab}
              </button>
            ))}
          </div>

          <button
            onClick={handleLogout}
            className="flex items-center gap-2 px-4 py-2 bg-theme-surface text-theme-main rounded-xl border border-white/5 text-sm font-bold hover:border-white/20 transition-colors"
          >
            <LogOut size={16} />
            Sign Out
          </button>
        </div>
      </nav>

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
                  <Search
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-theme-muted"
                    size={18}
                  />
                  <input
                    type="text"
                    placeholder="Search menu items..."
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    className="w-full bg-theme-surface border border-white/10 rounded-xl py-3 pl-10 pr-4 text-theme-main focus:outline-none focus:border-theme-primary/50"
                  />
                </div>
                <button
                  onClick={() => {
                    setEditingItem(null)
                    setIsModalOpen(true)
                  }}
                  className="flex items-center justify-center gap-2 px-5 py-3 bg-theme-primary hover:opacity-90 text-white font-bold rounded-xl transition-all shadow-lg shadow-theme-primary/20"
                >
                  <Plus size={18} />
                  New Item
                </button>
              </div>

              <div className="bg-theme-surface border border-white/5 shadow-sm rounded-2xl p-6 mb-8">
                <h3 className="text-lg font-bold text-theme-main mb-4 flex items-center gap-2">
                  <LayoutGrid className="text-theme-primary" size={20} />
                  Manage Categories
                </h3>
                <div className="flex flex-wrap gap-3">
                  {categories.map((category, idx) => (
                    <div
                      key={category.id}
                      className="flex items-center gap-2 bg-theme-background border border-white/5 rounded-lg pl-3 pr-1 py-1"
                    >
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
                                  await updateCategory(category.id, {
                                    name: editingCategoryName,
                                  })
                                  setEditingCategoryId(null)
                                  loadData()
                                } catch (err: any) {
                                  toast.error(err.message || 'Failed to rename')
                                }
                              } else if (e.key === 'Escape') {
                                setEditingCategoryId(null)
                              }
                            }}
                          />
                          <button
                            onClick={() => setEditingCategoryId(null)}
                            className="text-xs text-theme-muted hover:text-theme-main"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="text-sm font-bold text-theme-main">
                            {category.name}
                          </span>
                          <div className="flex gap-0.5 ml-2 border-l border-white/10 pl-2">
                            <button
                              disabled={idx === 0}
                              onClick={async () => {
                                const prev = categories[idx - 1]
                                await Promise.all([
                                  updateCategory(category.id, {
                                    sort_order: prev.sort_order,
                                  }),
                                  updateCategory(prev.id, {
                                    sort_order: category.sort_order,
                                  }),
                                ])
                                loadData()
                              }}
                              className="text-theme-muted hover:text-theme-primary p-1 rounded disabled:opacity-30"
                            >
                              <ChevronLeft size={14} />
                            </button>
                            <button
                              disabled={idx === categories.length - 1}
                              onClick={async () => {
                                const next = categories[idx + 1]
                                await Promise.all([
                                  updateCategory(category.id, {
                                    sort_order: next.sort_order,
                                  }),
                                  updateCategory(next.id, {
                                    sort_order: category.sort_order,
                                  }),
                                ])
                                loadData()
                              }}
                              className="text-theme-muted hover:text-theme-primary p-1 rounded disabled:opacity-30"
                            >
                              <ChevronRight size={14} />
                            </button>
                          </div>
                          <div className="flex gap-0.5 border-l border-white/10 pl-2">
                            <button
                              onClick={() => {
                                setEditingCategoryId(category.id)
                                setEditingCategoryName(category.name)
                              }}
                              className="text-theme-muted hover:text-theme-primary p-1 rounded"
                            >
                              <Edit2 size={12} />
                            </button>
                            <button
                              onClick={async () => {
                                if (!window.confirm(`Delete category "${category.name}"?`))
                                  return
                                try {
                                  await deleteCategory(category.id)
                                  loadData()
                                } catch (err: any) {
                                  toast.error(err.message || 'Cannot delete category.')
                                }
                              }}
                              className="text-theme-muted hover:text-red-500 p-1 rounded"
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
                      e.preventDefault()
                      if (!newCategoryName.trim()) return
                      try {
                        await createCategory(newCategoryName.trim(), categories.length)
                        setNewCategoryName('')
                        loadData()
                      } catch (err: any) {
                        toast.error(err.message || 'Failed to create category')
                      }
                    }}
                    className="flex items-center gap-2 bg-theme-background border border-white/5 rounded-lg pl-3 pr-1 py-1 focus-within:border-theme-primary/50"
                  >
                    <input
                      type="text"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="New category..."
                      className="bg-transparent text-sm text-theme-main focus:outline-none w-32"
                    />
                    <button
                      type="submit"
                      className="bg-theme-primary text-white text-xs font-bold px-3 py-1.5 rounded-md"
                    >
                      Add
                    </button>
                  </form>
                </div>
              </div>

              {loading ? (
                <div className="text-theme-muted">Loading menu...</div>
              ) : (
                <div className="space-y-8">
                  {filteredCategories.map((cat) => (
                    <section key={cat.id} className="space-y-4">
                      <h2 className="text-lg font-extrabold text-theme-main">
                        {cat.name}{' '}
                        <span className="text-sm text-theme-muted font-normal">
                          ({cat.items.length})
                        </span>
                      </h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {cat.items.map((item) => (
                          <div
                            key={item.id}
                            className="bg-theme-surface border border-white/5 rounded-2xl p-4 flex gap-4 items-center"
                          >
                            {item.image_url && (
                              <img
                                src={item.image_url}
                                alt={item.name}
                                loading="lazy"
                                className="w-14 h-14 rounded-xl object-cover bg-theme-background border border-white/10 shrink-0"
                              />
                            )}
                            <div className="flex-1 min-w-0">
                              <h3 className="font-bold text-theme-main truncate">
                                {item.name}
                              </h3>
                              <p className="text-sm font-bold text-theme-primary">
                                {currency}
                                {item.price.toFixed(2)}
                              </p>
                            </div>
                            <button
                              onClick={() => {
                                setEditingItem(item)
                                setIsModalOpen(true)
                              }}
                              className="p-2 rounded-xl bg-theme-background border border-white/10 text-theme-muted hover:text-theme-main"
                            >
                              <Edit2 size={16} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {activeTab === 'QR' && (
            <motion.div
              key="qr"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="flex flex-col items-center py-6"
            >
              <div className="max-w-sm w-full bg-theme-surface border border-white/10 rounded-3xl p-8 flex flex-col items-center text-center space-y-5">
                <h2 className="text-2xl font-black text-theme-main">
                  {cafeName} QR Menu
                </h2>
                <p className="text-sm text-theme-muted">
                  Print this single QR code for your tables, counter, or packaging.
                </p>
                <div className="bg-white p-4 rounded-2xl">
                  <QRCodeCanvas
                    id="qr-public-menu"
                    value={publicUrl}
                    size={200}
                    bgColor="#ffffff"
                    fgColor="#000000"
                    level="H"
                    includeMargin={false}
                  />
                </div>
                <div className="text-xs text-theme-muted break-all">{publicUrl}</div>
                <div className="flex w-full gap-2">
                  <button
                    onClick={downloadQR}
                    className="flex-1 bg-theme-primary text-white py-3 rounded-xl text-sm font-bold hover:opacity-90 transition-opacity"
                  >
                    Download QR
                  </button>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(publicUrl)
                      toast.success('Menu link copied!')
                    }}
                    className="flex-1 bg-theme-background border border-white/10 text-theme-main py-3 rounded-xl text-sm font-bold hover:border-theme-primary/40 transition-colors"
                  >
                    Copy Link
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'SETTINGS' && (
            <motion.div
              key="settings"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              <div className="bg-theme-surface border border-white/5 shadow-sm rounded-2xl overflow-hidden">
                <div className="p-6 border-b border-white/5">
                  <h2 className="text-xl font-bold text-theme-main flex items-center gap-2">
                    <Package className="text-theme-primary" /> Business Information
                  </h2>
                  <p className="text-sm text-theme-muted mt-1">
                    Displayed across your digital menu.
                  </p>
                </div>
                <form
                  className="p-6 space-y-4"
                  onSubmit={async (e) => {
                    e.preventDefault()
                    setSettingsSaving(true)
                    try {
                      const res = await updateSettings({
                        name: settingsForm.name,
                        currency_symbol: settingsForm.currency_symbol,
                        gstin: settingsForm.gstin || undefined,
                        address: settingsForm.address || undefined,
                        phone: settingsForm.phone || undefined,
                      })
                      setTenantSettings(res.data)
                      toast.success('Business settings saved!')
                    } catch (err: any) {
                      toast.error(err.message || 'Failed to save settings.')
                    } finally {
                      setSettingsSaving(false)
                    }
                  }}
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-theme-muted mb-1 uppercase tracking-wider">
                        Cafe Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={settingsForm.name}
                        onChange={(e) =>
                          setSettingsForm((f) => ({ ...f, name: e.target.value }))
                        }
                        className="w-full bg-theme-background border border-white/10 rounded-xl px-4 py-2.5 text-theme-main focus:outline-none focus:border-theme-primary/50"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-theme-muted mb-1 uppercase tracking-wider">
                        Currency Symbol
                      </label>
                      <input
                        type="text"
                        value={settingsForm.currency_symbol}
                        onChange={(e) =>
                          setSettingsForm((f) => ({
                            ...f,
                            currency_symbol: e.target.value,
                          }))
                        }
                        className="w-full bg-theme-background border border-white/10 rounded-xl px-4 py-2.5 text-theme-main focus:outline-none focus:border-theme-primary/50"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-theme-muted mb-1 uppercase tracking-wider">
                        Phone Number
                      </label>
                      <input
                        type="text"
                        value={settingsForm.phone}
                        onChange={(e) =>
                          setSettingsForm((f) => ({ ...f, phone: e.target.value }))
                        }
                        className="w-full bg-theme-background border border-white/10 rounded-xl px-4 py-2.5 text-theme-main focus:outline-none focus:border-theme-primary/50"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-theme-muted mb-1 uppercase tracking-wider">
                        GSTIN
                      </label>
                      <input
                        type="text"
                        value={settingsForm.gstin}
                        onChange={(e) =>
                          setSettingsForm((f) => ({ ...f, gstin: e.target.value }))
                        }
                        className="w-full bg-theme-background border border-white/10 rounded-xl px-4 py-2.5 text-theme-main focus:outline-none focus:border-theme-primary/50"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-bold text-theme-muted mb-1 uppercase tracking-wider">
                        Address
                      </label>
                      <input
                        type="text"
                        value={settingsForm.address}
                        onChange={(e) =>
                          setSettingsForm((f) => ({ ...f, address: e.target.value }))
                        }
                        className="w-full bg-theme-background border border-white/10 rounded-xl px-4 py-2.5 text-theme-main focus:outline-none focus:border-theme-primary/50"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={settingsSaving}
                    className="px-6 py-2.5 bg-theme-primary text-white text-sm font-bold rounded-xl hover:opacity-90 disabled:opacity-50"
                  >
                    {settingsSaving ? 'Saving...' : 'Save Settings'}
                  </button>
                </form>
              </div>

              <div className="bg-theme-surface border border-white/5 shadow-sm rounded-2xl p-6 space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-theme-main">Themes</h2>
                  <p className="text-sm text-theme-muted mt-1">
                    Choose a look for your digital menu. Changes apply immediately.
                  </p>
                </div>
                <ThemePicker />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <MenuItemModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveItem}
        onDelete={editingItem ? handleDeleteItem : undefined}
        categories={categories}
        initialData={editingItem}
      />
    </div>
  )
}
