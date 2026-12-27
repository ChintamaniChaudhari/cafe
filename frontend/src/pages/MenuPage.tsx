import { useEffect, useState, useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useAppConfig, useTheme } from '../theme/ThemeProvider'
import { 
  Search, 
  ChevronRight, 
  Flame, 
  Leaf, 
  Utensils, 
  Plus, 
  Minus,
  Receipt
} from 'lucide-react'
import { fetchMenu, type CategoryData, type MenuItemData } from '../api/client'
import { addToCart, getCart, updateQuantity, removeFromCart, type CartItem } from '../store/cart'
import ItemModifierModal from '../components/ItemModifierModal'
import { getMotionProfile, cascadingMenuVariants, cascadingMenuItemVariants } from '../theme/motion'
import type { MotionProfileName } from '../theme/motion'
import { Button } from '../components/Button'
import { ThemeIcon } from '../components/ThemeIcon'

const MenuSkeleton = () => (
  <div className="max-w-lg mx-auto px-4 mt-6 space-y-10">
    {[1, 2].map((catIdx) => (
      <div key={catIdx} className="space-y-4">
        <div className="h-8 w-1/3 bg-theme-surface rounded shimmer" />
        <div className="grid grid-cols-1 gap-4">
          {[1, 2, 3].map((itemIdx) => (
            <div key={itemIdx} className="bg-theme-surface rounded-2xl p-4 flex gap-4 items-start shimmer border border-white/5">
              <div className="w-20 h-20 shrink-0 rounded-xl bg-theme-background" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-3/4 bg-theme-background rounded" />
                <div className="h-3 w-full bg-theme-background rounded" />
                <div className="h-3 w-5/6 bg-theme-background rounded" />
                <div className="h-8 w-20 bg-theme-background rounded mt-4" />
              </div>
            </div>
          ))}
        </div>
      </div>
    ))}
  </div>
);

export default function MenuPage({ readOnly = false }: { readOnly?: boolean }) {
  const theme = useTheme();
  const { isMenuOnly } = useAppConfig();
  const { slug } = useParams<{ slug?: string }>();
  const viewOnly = readOnly || isMenuOnly;
  const navigate = useNavigate()
  const [categories, setCategories] = useState<CategoryData[]>([])
  const [loading, setLoading] = useState(true)
  const [cart, setCart] = useState<CartItem[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [filterVeg, setFilterVeg] = useState(false)
  const [activeCategory, setActiveCategory] = useState<string>('')
  const [addedItemId, setAddedItemId] = useState<string | null>(null)
  
  const [selectedModifierItem, setSelectedModifierItem] = useState<MenuItemData | null>(null)
  
  const categoryRefs = useRef<Record<string, HTMLElement | null>>({})

  // Load session data
  const sessionRaw = localStorage.getItem('cafeos_session_data')
  const session = sessionRaw ? JSON.parse(sessionRaw) : null
  const currency = session?.tenant?.currency || theme.currency

  const motionProfile = getMotionProfile((theme.motion_profile || 'smooth') as MotionProfileName)

  useEffect(() => {
    fetchMenu(slug)
      .then((data) => {
        setCategories(data.categories)
        if (data.categories.length > 0) {
          setActiveCategory(data.categories[0].id)
        }
        setLoading(false)
      })
      .catch(() => setLoading(false))

    if (!viewOnly) {
      setCart(getCart())
    }
  }, [slug, viewOnly])

  // Sync cart item counts and additions
  const getCartItemQty = (itemId: string) => {
    const found = cart.find((i) => i.item_id === itemId)
    return found ? found.quantity : 0
  }

  const handleAddOne = (item: MenuItemData) => {
    if (item.modifiers && item.modifiers.length > 0) {
      setSelectedModifierItem(item)
      return
    }

    const cartItem: CartItem = {
      cart_id: crypto.randomUUID(),
      item_id: item.id,
      name: item.name,
      price: item.price,
      image_url: item.image_url,
      item,
      quantity: 1
    }
    const updated = addToCart(cartItem)
    setCart([...updated])
    setAddedItemId(item.id)
    setTimeout(() => setAddedItemId(null), 800) // Keep checkmark a bit longer
  }

  const handleModalAddToCart = (cartItem: CartItem) => {
    const updated = addToCart(cartItem)
    setCart([...updated])
    setAddedItemId(cartItem.item?.id || cartItem.item_id || null)
    setTimeout(() => setAddedItemId(null), 800)
  }

  const handleRemoveOne = (itemId: string) => {
    const currentQty = getCartItemQty(itemId)
    let updated: CartItem[]
    if (currentQty <= 1) {
      updated = removeFromCart(itemId)
    } else {
      updated = updateQuantity(itemId, currentQty - 1)
    }
    setCart([...updated])
  }

  const handleUpdateQty = (itemId: string, newQty: number) => {
    const updated = updateQuantity(itemId, newQty)
    setCart([...updated])
  }

  const scrollToCategory = (catId: string) => {
    setActiveCategory(catId)
    const element = categoryRefs.current[catId]
    if (element) {
      const headerOffset = 130 // height of sticky header + category bar
      const elementPosition = element.getBoundingClientRect().top
      const offsetPosition = elementPosition + window.pageYOffset - headerOffset

      window.scrollTo({
        top: offsetPosition,
        behavior: 'smooth'
      })
    }
  }

  // Shared helper: detect if an item is vegetarian based on `is_veg` flag or name/description keywords
  const isVegItem = (item: MenuItemData): boolean => {
    if (item.is_veg !== undefined) return item.is_veg;
    const combined = (item.name + ' ' + (item.description || '')).toLowerCase()
    return combined.includes('veg') || combined.includes('paneer') ||
           combined.includes('salad') || combined.includes('vegan') ||
           combined.includes('vegetarian')
  }

  // Detect food characteristics dynamically for badges
  const getItemBadges = (item: MenuItemData) => {
    const name = item.name.toLowerCase()
    const desc = (item.description || '').toLowerCase()
    const badges = []

    if (name.includes('spicy') || name.includes('chilli') || desc.includes('spicy') || desc.includes('hot')) {
      badges.push({ type: 'spicy', label: 'Spicy', icon: Flame, color: 'text-red-500 bg-red-500/10 border-red-500/20' })
    }
    if (isVegItem(item)) {
      badges.push({ type: 'veg', label: 'Veg', icon: Leaf, color: 'text-green-500 bg-green-500/10 border-green-500/20' })
    }

    return badges
  }

  // Filter Categories and Items
  const filteredCategories = categories.map(cat => {
    const filteredItems = cat.items.filter(item => {
      const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            (item.description || '').toLowerCase().includes(searchQuery.toLowerCase())
      const matchesVeg = !filterVeg || isVegItem(item)
      return matchesSearch && matchesVeg
    })
    return { ...cat, items: filteredItems }
  }).filter(cat => cat.items.length > 0)

  const cartTotalCount = cart.reduce((s, i) => s + i.quantity, 0)
  const cartTotalPrice = cart.reduce((s, i) => s + (i.price || 0) * i.quantity, 0)

  return (
    <div className="min-h-screen pb-32 bg-theme-background relative overflow-hidden transition-colors duration-300">
      
      {/* Sticky Header & Navigation */}
      <header className={`sticky top-0 z-30 border-b border-white/5 ${
        theme.theme_id === 'winter_frost_base' ? 'theme-frost-nav' : 'bg-theme-background/80 backdrop-blur-md'
      }`}>
        <div className="max-w-lg mx-auto px-4 py-4 space-y-4">
          
          {/* Top Brand Panel */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-theme-primary flex items-center justify-center text-white shadow-md border border-white/10">
                <Utensils size={20} />
              </div>
              <div>
                <h1 className="text-xl font-black text-theme-main tracking-tight flex items-center gap-1" style={{ fontFamily: 'var(--font-heading)' }}>
                  {session?.tenant?.name || theme.name || 'CafeOS'}
                </h1>
                {!viewOnly && session?.table?.label && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-theme-primary bg-theme-primary/10 px-2 py-0.5 rounded-md border border-theme-primary/20 font-medium mt-0.5">
                    Table {session.table.label}
                  </span>
                )}
              </div>
            </div>
            
            {!viewOnly && (
              <div className="flex gap-2">
                <button
                  onClick={() => navigate('/bill')}
                  className="w-12 h-12 flex items-center justify-center rounded-xl bg-theme-surface border border-white/10 text-theme-main transition-all active:scale-95"
                >
                  <Receipt size={20} />
                </button>
                <motion.button
                  id="cart-button"
                  onClick={() => navigate('/cart')}
                  animate={{ scale: addedItemId ? 1.15 : 1 }}
                  transition={motionProfile}
                  className="relative w-12 h-12 flex items-center justify-center rounded-xl bg-theme-surface border border-white/10 text-theme-main transition-all active:scale-95"
                >
                  <ThemeIcon name="cart" size={20} />
                  <AnimatePresence>
                    {cartTotalCount > 0 && (
                      <motion.span 
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        exit={{ scale: 0 }}
                        className="absolute -top-1.5 -right-1.5 bg-theme-primary text-white text-[10px] w-5 h-5 rounded-full flex items-center justify-center font-black border-2 border-theme-surface"
                      >
                        {cartTotalCount}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.button>
              </div>
            )}
          </div>

          {/* Search and Filters */}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-theme-muted" />
              <input
                type="text"
                placeholder="Search food items..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-theme-surface border border-white/10 focus:border-theme-primary rounded-xl pl-10 pr-4 py-2.5 text-sm text-theme-main placeholder-theme-muted outline-none transition-colors"
              />
            </div>
            
            <button
              onClick={() => setFilterVeg(!filterVeg)}
              className={`px-3 py-2.5 rounded-xl border text-sm font-semibold flex items-center gap-1.5 transition-all ${
                filterVeg 
                  ? 'bg-green-500/10 border-green-500/30 text-green-500' 
                  : 'bg-theme-surface border-white/10 text-theme-muted'
              }`}
            >
              <Leaf size={14} />
              <span className="hidden xs:inline">Veg</span>
            </button>
          </div>

          {/* Sticky Horizontal Categories Nav */}
          <div className="flex gap-2 overflow-x-auto no-scrollbar py-1">
            {categories.map((cat) => {
              const isActive = activeCategory === cat.id
              return (
                <button
                  key={cat.id}
                  onClick={() => scrollToCategory(cat.id)}
                  className={`shrink-0 px-4 py-2 rounded-lg text-xs font-bold transition-all relative ${
                    isActive 
                      ? 'text-white' 
                      : 'text-theme-muted bg-theme-surface border border-white/5'
                  }`}
                >
                  {cat.name}
                  {isActive && (
                    <motion.div 
                      layoutId="activeCategoryIndicator"
                      className="absolute inset-0 bg-theme-primary rounded-lg -z-10 shadow-sm"
                      transition={motionProfile}
                    />
                  )}
                </button>
              )
            })}
          </div>

        </div>
      </header>

      {/* Menu Categories list */}
      {loading ? (
        <MenuSkeleton />
      ) : (
        <main className="max-w-lg mx-auto px-4 mt-6 space-y-10 relative z-10">
          {filteredCategories.length === 0 ? (
            <div className="text-center py-20 bg-theme-surface border border-white/10 rounded-3xl p-8">
              <div className="text-4xl mb-3">🍽️</div>
              <p className="text-theme-muted text-sm">No delicious items match your search.</p>
              <button 
                onClick={() => { setSearchQuery(''); setFilterVeg(false); }}
                className="text-theme-primary font-semibold text-xs mt-3 bg-theme-primary/10 px-4 py-2 rounded-full border border-theme-primary/20"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            filteredCategories.map((cat) => (
              <section 
                key={cat.id} 
                ref={(el) => { categoryRefs.current[cat.id] = el; }}
                className="space-y-4"
              >
                <h2 className="text-base font-extrabold text-theme-main flex items-center gap-2 sticky top-[136px] bg-theme-background/90 py-2 backdrop-blur-sm z-20">
                  <span className="w-1.5 h-5 bg-theme-primary rounded-full" />
                  {cat.name}
                  <span className="text-xs text-theme-muted font-normal">({cat.items.length})</span>
                </h2>
                
                <motion.div 
                  variants={cascadingMenuVariants}
                  initial="hidden"
                  animate="visible"
                  className="grid grid-cols-1 gap-4"
                >
                  {cat.items.map((item) => {
                    const badges = getItemBadges(item)
                    const cartQty = getCartItemQty(item.id)
                    const isAdded = addedItemId === item.id;
                    
                    return (
                      <motion.div
                        variants={cascadingMenuItemVariants}
                        transition={motionProfile}
                        key={item.id}
                        layout
                        className={`bg-theme-surface rounded-2xl p-4 flex gap-4 items-start border border-white/5 shadow-sm transition-all ${
                          isAdded ? 'ring-2 ring-theme-primary scale-[1.01]' : ''
                        } ${theme.theme_id === 'festive_glow_base' ? 'theme-glow-card' : ''}`}
                      >
                        {/* Item Image with Premium Fallback */}
                        <div className="w-20 h-20 shrink-0 relative z-10">
                          {selectedModifierItem?.id !== item.id && (
                            <motion.div layoutId={`item-image-${item.id}`} className="w-full h-full rounded-xl overflow-hidden relative bg-theme-background border border-white/5">
                              {item.image_url ? (
                                <img 
                                  src={item.image_url} 
                                  alt={item.name} 
                                  loading="lazy"
                                  className="w-full h-full object-cover"
                                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                />
                              ) : (
                                <div className="w-full h-full bg-theme-background flex items-center justify-center text-theme-muted/30">
                                  <Utensils size={24} />
                                </div>
                              )}
                              
                              {/* Veg Badge on Image */}
                              {badges.find(b => b.type === 'veg') && (
                                <div className="absolute top-1 right-1 w-4 h-4 bg-white rounded flex items-center justify-center border border-green-600">
                                  <span className="w-2 h-2 rounded-full bg-green-600" />
                                </div>
                              )}
                            </motion.div>
                          )}
                        </div>

                        {/* Content details */}
                        <div className="flex-1 min-w-0 flex flex-col justify-between min-h-[80px]">
                          <div>
                            <div className="flex items-start justify-between gap-1 min-h-[20px]">
                              {selectedModifierItem?.id !== item.id ? (
                                <motion.h3 layoutId={`item-title-${item.id}`} layout="position" className="font-extrabold text-theme-main text-sm truncate relative z-10">{item.name}</motion.h3>
                              ) : (
                                <h3 className="font-extrabold text-transparent text-sm truncate relative z-10">{item.name}</h3>
                              )}
                              <span className="text-theme-primary font-black text-sm shrink-0">
                                {currency}{item.price.toFixed(2)}
                              </span>
                            </div>
                            
                            {item.description && (
                              <p className="text-xs text-theme-muted mt-1 line-clamp-2 leading-relaxed">
                                {item.description}
                              </p>
                            )}

                            {viewOnly && item.modifiers && item.modifiers.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-2">
                                {item.modifiers.map((mod, idx) => (
                                  <span
                                    key={idx}
                                    className="text-[10px] text-theme-muted bg-theme-background border border-white/10 px-2 py-0.5 rounded-md"
                                  >
                                    {mod.name} +{currency}{Number(mod.price).toFixed(0)}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Footer details: Badges & Buy CTA */}
                          <div className="flex items-center justify-between gap-2 mt-3">
                            {/* Badges */}
                            <div className="flex gap-1 overflow-x-auto no-scrollbar">
                              {badges.map((badge, idx) => {
                                const Icon = badge.icon
                                return (
                                  <span 
                                    key={idx} 
                                    className={`inline-flex items-center gap-0.5 text-[9px] font-bold px-2 py-0.5 rounded-full border ${badge.color}`}
                                  >
                                    <Icon size={8} />
                                    {badge.label}
                                  </span>
                                )
                              })}
                            </div>

                            {/* Buy Button & Quantity Controls */}
                            {!viewOnly && (
                              <div className="shrink-0">
                                {cartQty > 0 ? (
                                    <div className="flex items-center bg-theme-primary rounded-xl p-0.5 text-white shadow-md">
                                      <button
                                        onClick={() => handleRemoveOne(item.id)}
                                        className="w-8 h-8 flex items-center justify-center text-white rounded-lg active:scale-90 transition-transform"
                                      >
                                        <Minus size={14} strokeWidth={3} />
                                      </button>
                                      <span className="w-6 text-center text-xs font-black select-none">
                                        {cartQty}
                                      </span>
                                      <button
                                        onClick={() => {
                                          if (item.modifiers && item.modifiers.length > 0) {
                                            handleAddOne(item)
                                          } else {
                                            handleUpdateQty(item.id, cartQty + 1)
                                          }
                                        }}
                                        className="w-8 h-8 flex items-center justify-center text-white rounded-lg active:scale-90 transition-transform"
                                      >
                                        <Plus size={14} strokeWidth={3} />
                                      </button>
                                    </div>
                                ) : (
                                  <motion.button
                                    whileTap={{ scale: 0.95 }}
                                    id={`add-item-${item.id}`}
                                    onClick={() => handleAddOne(item)}
                                    className={`text-xs font-extrabold px-4 py-2 rounded-xl transition-colors border shadow-sm ${
                                      isAdded 
                                      ? 'bg-theme-primary text-white border-theme-primary'
                                      : 'bg-theme-background text-theme-primary border-theme-primary/20 hover:bg-theme-primary hover:text-white'
                                    }`}
                                  >
                                    {isAdded ? '✓' : 'Add +'}
                                  </motion.button>
                                )}
                              </div>
                            )}
                          </div>

                        </div>
                      </motion.div>
                    )
                  })}
                </motion.div>
              </section>
            ))
          )}
        </main>
      )}

      {/* Floating Bottom Cart Bar */}
      <AnimatePresence>
        {!viewOnly && cartTotalCount > 0 && (
          <motion.div 
            initial={{ y: '100%' }}
            animate={{ y: '0%' }}
            exit={{ y: '100%' }}
            transition={motionProfile}
            className={`fixed bottom-0 inset-x-0 z-40 p-4 ${theme.theme_id === 'winter_frost_base' ? 'theme-frost-nav border-t-0' : ''}`}
          >
            <Button
              variant="primary"
              onClick={() => navigate('/cart')}
              className="w-full max-w-lg mx-auto flex items-center justify-between rounded-2xl px-6 py-4 font-bold shadow-xl group"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
                  <ThemeIcon name="cart" size={16} />
                </div>
                <div className="text-left">
                  <p className="text-[10px] text-white/70 uppercase font-black tracking-wider leading-none">View Cart</p>
                  <p className="text-xs text-white mt-0.5">{cartTotalCount} items • {currency}{cartTotalPrice.toFixed(2)}</p>
                </div>
              </div>
              <span className="flex items-center gap-1 text-xs">
                Review & Order <ChevronRight size={14} className="group-hover:translate-x-1 transition-transform" />
              </span>
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      {!viewOnly && (
        <ItemModifierModal
          item={selectedModifierItem}
          isOpen={!!selectedModifierItem}
          onClose={() => setSelectedModifierItem(null)}
          onAddToCart={handleModalAddToCart}
          currency={currency}
        />
      )}
    </div>
  )
}
