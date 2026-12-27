import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Flame, Leaf, Search, Utensils } from 'lucide-react'
import { fetchMenu, type CategoryData, type MenuItemData } from '../api/client'
import { useTheme } from '../theme/ThemeProvider'
import {
  cascadingMenuItemVariants,
  cascadingMenuVariants,
  getMotionProfile,
  type MotionProfileName,
} from '../theme/motion'

const MenuSkeleton = () => (
  <div className="max-w-lg mx-auto px-4 mt-6 space-y-10">
    {[1, 2].map((catIdx) => (
      <div key={catIdx} className="space-y-4">
        <div className="h-8 w-1/3 bg-theme-surface rounded shimmer" />
        <div className="grid grid-cols-1 gap-4">
          {[1, 2, 3].map((itemIdx) => (
            <div
              key={itemIdx}
              className="bg-theme-surface rounded-2xl p-4 flex gap-4 items-start shimmer border border-white/5"
            >
              <div className="w-20 h-20 shrink-0 rounded-xl bg-theme-background" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-3/4 bg-theme-background rounded" />
                <div className="h-3 w-full bg-theme-background rounded" />
                <div className="h-3 w-5/6 bg-theme-background rounded" />
              </div>
            </div>
          ))}
        </div>
      </div>
    ))}
  </div>
)

export default function MenuPage() {
  const theme = useTheme()
  const { slug } = useParams<{ slug?: string }>()
  const [categories, setCategories] = useState<CategoryData[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [filterVeg, setFilterVeg] = useState(false)
  const [activeCategory, setActiveCategory] = useState<string>('')
  const categoryRefs = useRef<Record<string, HTMLElement | null>>({})

  const currency = theme.currency || '₹'
  const motionProfile = getMotionProfile(
    (theme.motion_profile || 'smooth') as MotionProfileName,
  )

  useEffect(() => {
    setLoading(true)
    fetchMenu(slug)
      .then((data) => {
        setCategories(data.categories)
        if (data.categories.length > 0) {
          setActiveCategory(data.categories[0].id)
        }
      })
      .finally(() => setLoading(false))
  }, [slug])

  const scrollToCategory = (categoryId: string) => {
    setActiveCategory(categoryId)
    const el = categoryRefs.current[categoryId]
    if (el) {
      const yOffset = -150
      const y = el.getBoundingClientRect().top + window.pageYOffset + yOffset
      window.scrollTo({ top: y, behavior: 'smooth' })
    }
  }

  const getItemBadges = (item: MenuItemData) => {
    const badges: { label: string; color: string; icon: typeof Leaf; type: string }[] = []
    if (item.is_veg) {
      badges.push({
        label: 'Veg',
        color: 'text-green-500 border-green-500/20 bg-green-500/5',
        icon: Leaf,
        type: 'veg',
      })
    }
    const lower = `${item.name} ${item.description || ''}`.toLowerCase()
    if (lower.includes('spicy') || lower.includes('chilli') || lower.includes('peri')) {
      badges.push({
        label: 'Spicy',
        color: 'text-orange-500 border-orange-500/20 bg-orange-500/5',
        icon: Flame,
        type: 'spicy',
      })
    }
    return badges
  }

  const filteredCategories = categories
    .map((cat) => ({
      ...cat,
      items: cat.items.filter((item) => {
        const matchesSearch =
          !searchQuery.trim() ||
          item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (item.description || '').toLowerCase().includes(searchQuery.toLowerCase())
        const matchesVeg = !filterVeg || item.is_veg
        return matchesSearch && matchesVeg
      }),
    }))
    .filter((cat) => cat.items.length > 0)

  return (
    <div className="min-h-screen bg-theme-background text-theme-main pb-16 relative overflow-x-clip">
      <div className="ambient-glow bg-theme-primary top-0 left-1/4 w-96 h-96 opacity-10" />

      <header className="sticky top-0 z-30 bg-theme-background/85 backdrop-blur-md border-b border-white/5 px-4 py-4">
        <div className="max-w-lg mx-auto space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-theme-primary/15 border border-theme-primary/20 flex items-center justify-center text-theme-primary">
              <Utensils size={20} />
            </div>
            <div>
              <h1
                className="text-xl font-black text-theme-main tracking-tight"
                style={{ fontFamily: 'var(--font-heading)' }}
              >
                {theme.brandName || theme.name || 'CafeOS'}
              </h1>
              <p className="text-[11px] text-theme-muted font-medium">Digital Menu</p>
            </div>
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-theme-muted"
              />
              <input
                type="text"
                placeholder="Search menu items..."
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

      {loading ? (
        <MenuSkeleton />
      ) : (
        <main className="max-w-lg mx-auto px-4 mt-6 space-y-10 relative z-10">
          {filteredCategories.length === 0 ? (
            <div className="text-center py-20 bg-theme-surface border border-white/10 rounded-3xl p-8">
              <div className="text-4xl mb-3">🍽️</div>
              <p className="text-theme-muted text-sm">
                No delicious items match your search.
              </p>
              <button
                onClick={() => {
                  setSearchQuery('')
                  setFilterVeg(false)
                }}
                className="text-theme-primary font-semibold text-xs mt-3 bg-theme-primary/10 px-4 py-2 rounded-full border border-theme-primary/20"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            filteredCategories.map((cat) => (
              <section
                key={cat.id}
                ref={(el) => {
                  categoryRefs.current[cat.id] = el
                }}
                className="space-y-4"
              >
                <h2 className="text-base font-extrabold text-theme-main flex items-center gap-2 sticky top-[136px] bg-theme-background/90 py-2 backdrop-blur-sm z-20">
                  <span className="w-1.5 h-5 bg-theme-primary rounded-full" />
                  {cat.name}
                  <span className="text-xs text-theme-muted font-normal">
                    ({cat.items.length})
                  </span>
                </h2>

                <motion.div
                  variants={cascadingMenuVariants}
                  initial="hidden"
                  animate="visible"
                  className="grid grid-cols-1 gap-4"
                >
                  {cat.items.map((item) => {
                    const badges = getItemBadges(item)
                    return (
                      <motion.div
                        variants={cascadingMenuItemVariants}
                        transition={motionProfile}
                        key={item.id}
                        className="bg-theme-surface rounded-2xl p-4 flex gap-4 items-start border border-white/5 shadow-sm"
                      >
                        <div className="w-20 h-20 shrink-0 rounded-xl overflow-hidden relative bg-theme-background border border-white/5">
                          {item.image_url ? (
                            <img
                              src={item.image_url}
                              alt={item.name}
                              loading="lazy"
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none'
                              }}
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-theme-muted/30">
                              <Utensils size={24} />
                            </div>
                          )}

                          {badges.find((b) => b.type === 'veg') && (
                            <div className="absolute top-1 right-1 w-4 h-4 bg-white rounded flex items-center justify-center border border-green-600">
                              <span className="w-2 h-2 rounded-full bg-green-600" />
                            </div>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-extrabold text-theme-main text-sm truncate">
                              {item.name}
                            </h3>
                            <span className="text-theme-primary font-black text-sm shrink-0">
                              {currency}
                              {item.price.toFixed(2)}
                            </span>
                          </div>

                          {item.description && (
                            <p className="text-xs text-theme-muted mt-1 line-clamp-2 leading-relaxed">
                              {item.description}
                            </p>
                          )}

                          {item.modifiers && item.modifiers.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-2">
                              {item.modifiers.map((mod, idx) => (
                                <span
                                  key={idx}
                                  className="text-[10px] text-theme-muted bg-theme-background border border-white/10 px-2 py-0.5 rounded-md"
                                >
                                  {mod.name} +{currency}
                                  {Number(mod.price).toFixed(0)}
                                </span>
                              ))}
                            </div>
                          )}

                          {badges.length > 0 && (
                            <div className="flex gap-1 mt-2.5 flex-wrap">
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
                          )}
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
    </div>
  )
}
