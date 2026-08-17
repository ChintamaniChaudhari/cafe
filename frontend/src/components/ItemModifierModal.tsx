import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Plus, Minus } from 'lucide-react';
import { MenuItemData } from '../api/client';
import { CartItem } from '../store/cart';
import { useTheme } from '../theme/ThemeProvider';
import { getMotionProfile } from '../theme/motion';
import type { MotionProfileName } from '../theme/motion';

interface ItemModifierModalProps {
  item: MenuItemData | null;
  isOpen: boolean;
  onClose: () => void;
  onAddToCart: (cartItem: CartItem) => void;
  currency: string;
}

export default function ItemModifierModal({ item, isOpen, onClose, onAddToCart, currency }: ItemModifierModalProps) {
  const [quantity, setQuantity] = useState(1);
  const [selectedModifiers, setSelectedModifiers] = useState<Set<string>>(new Set());
  const theme = useTheme();
  const motionProfile = getMotionProfile((theme.motion_profile || 'smooth') as MotionProfileName);

  useEffect(() => {
    if (isOpen) {
      setQuantity(1);
      setSelectedModifiers(new Set());
    }
  }, [isOpen]);


  const handleToggleModifier = (modName: string) => {
    const newSet = new Set(selectedModifiers);
    if (newSet.has(modName)) {
      newSet.delete(modName);
    } else {
      newSet.add(modName);
    }
    setSelectedModifiers(newSet);
  };

  const handleAdd = () => {
    if (!item) return;
    const mods = (item.modifiers || []).filter(m => selectedModifiers.has(m.name));
    onAddToCart({
      cart_id: crypto.randomUUID(),
      item_id: item.id,
      name: item.name,
      price: item.price,
      image_url: item.image_url,
      item,
      quantity,
      selected_modifiers: mods
    });
    onClose();
  };

  let totalItemPrice = item?.price || 0;
  selectedModifiers.forEach(mName => {
    const mod = item?.modifiers?.find(m => m.name === mName);
    if (mod) totalItemPrice += mod.price;
  });

  const finalTotal = totalItemPrice * quantity;

  return (
    <AnimatePresence>
      {isOpen && item && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={onClose}
          />
          
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={motionProfile}
            className="relative w-full max-w-md bg-theme-background sm:rounded-3xl rounded-t-3xl overflow-hidden shadow-2xl border border-white/10 flex flex-col max-h-[90vh]"
          >
            {item.image_url ? (
              <motion.div layoutId={`item-image-${item.id}`} className="w-full h-48 relative bg-theme-background">
                <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-theme-background to-transparent" />
              </motion.div>
            ) : (
              <motion.div layoutId={`item-image-${item.id}`} className="w-full h-24 bg-theme-surface border-b border-white/5" />
            )}

            <button
              onClick={onClose}
              className="absolute top-4 right-4 bg-black/50 backdrop-blur text-white p-2 rounded-full hover:bg-black/70 transition-colors"
            >
              <X size={20} />
            </button>

            <div className="p-6 overflow-y-auto flex-1 pb-24">
              <motion.h2 layoutId={`item-title-${item.id}`} layout="position" className="text-2xl font-black text-theme-main" style={{ fontFamily: 'var(--font-heading)' }}>{item.name}</motion.h2>
              <p className="text-theme-muted text-sm mt-2 leading-relaxed">{item.description}</p>
              <div className="mt-2 text-theme-primary font-bold">{currency}{item.price.toFixed(2)}</div>

              {item.modifiers && item.modifiers.length > 0 && (
                <div className="mt-8 space-y-4">
                  <h3 className="text-sm font-bold text-theme-main uppercase tracking-wider">Add-ons</h3>
                  <div className="space-y-2">
                    {item.modifiers.map((mod, idx) => (
                      <label key={idx} className="flex items-center justify-between p-3 bg-theme-surface rounded-xl border border-white/5 cursor-pointer hover:border-theme-primary/30 transition-colors">
                        <div className="flex items-center gap-3">
                          <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors ${selectedModifiers.has(mod.name) ? 'bg-theme-primary border-theme-primary' : 'border-theme-muted bg-theme-background'}`}>
                            {selectedModifiers.has(mod.name) && <div className="w-2 h-2 bg-white rounded-sm" />}
                          </div>
                          <span className="text-theme-main text-sm font-medium">{mod.name}</span>
                        </div>
                        <span className="text-theme-primary text-sm font-bold">+{currency}{mod.price.toFixed(2)}</span>
                        <input
                          type="checkbox"
                          className="hidden"
                          checked={selectedModifiers.has(mod.name)}
                          onChange={() => handleToggleModifier(mod.name)}
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="absolute bottom-0 left-0 right-0 p-4 bg-theme-surface/90 backdrop-blur-md border-t border-white/5 flex gap-4">
              <div className="flex items-center bg-theme-background rounded-xl p-1 text-theme-main flex-shrink-0 border border-white/5">
                <button
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  className="w-10 h-10 flex items-center justify-center hover:bg-theme-surface rounded-lg"
                >
                  <Minus size={16} />
                </button>
                <span className="w-8 text-center font-bold">{quantity}</span>
                <button
                  onClick={() => setQuantity(quantity + 1)}
                  className="w-10 h-10 flex items-center justify-center hover:bg-theme-surface rounded-lg"
                >
                  <Plus size={16} />
                </button>
              </div>
              <button
                onClick={handleAdd}
                className="flex-1 bg-theme-primary hover:opacity-90 text-white font-bold rounded-xl flex items-center justify-between px-4 transition-colors"
              >
                <span>Add to Cart</span>
                <span>{currency}{finalTotal.toFixed(2)}</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
