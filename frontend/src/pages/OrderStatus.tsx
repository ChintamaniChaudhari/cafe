import { useCallback, useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Clock, ChefHat, CheckCircle2, Utensils, Wifi, WifiOff, Sparkles, ShoppingBag, Receipt, AlertCircle, Star } from 'lucide-react'
import { useWebSocket } from '../hooks/useWebSocket'
import { apiFetch } from '../api/client'
import toast from 'react-hot-toast'

interface OrderInfo {
  order_id: string
  order_number: number
  table_label: string
  status: string
  items?: { name: string; quantity: number; notes: string | null; selected_modifiers?: { name: string; price: number }[] }[]
}

const STATUS_DISPLAY = {
  RECEIVED: { 
    label: 'Order Placed', 
    desc: 'The kitchen has received your order.',
    icon: Clock, 
    color: 'text-accent-blue bg-accent-blue/10 border-accent-blue/20' 
  },
  PREPARING: { 
    label: 'Cooking In Progress', 
    desc: 'Our chefs are crafting your meal.',
    icon: ChefHat, 
    color: 'text-yellow-500 bg-yellow-500/10 border-yellow-500/20' 
  },
  READY: { 
    label: 'Ready for Pickup', 
    desc: 'Pick up your food at the counter!',
    icon: CheckCircle2, 
    color: 'text-green-500 bg-green-500/10 border-green-500/20' 
  },
  SERVED: { 
    label: 'Enjoy Your Meal', 
    desc: 'Order served successfully. Enjoy!',
    icon: Utensils, 
    color: 'text-accent-violet bg-accent-violet/10 border-accent-violet/20' 
  },
  CANCELED: {
    label: 'Order Canceled',
    desc: 'This order was canceled.',
    icon: AlertCircle,
    color: 'text-red-500 bg-red-500/10 border-red-500/20'
  }
}

const STATUS_ORDER = ['RECEIVED', 'PREPARING', 'READY', 'SERVED']

export default function OrderStatus() {
  const { orderId } = useParams<{ orderId: string }>()
  const navigate = useNavigate()
  const [order, setOrder] = useState<OrderInfo | null>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false)
  const [rating, setRating] = useState(5)
  const [feedbackComment, setFeedbackComment] = useState('')
  const [feedbackLoading, setFeedbackLoading] = useState(false)
  // Show skeleton for the first 2.5s while WS connects if no cache exists
  const [wsReady, setWsReady] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setWsReady(true), 2500)
    return () => clearTimeout(t)
  }, [])

  // Load initial order cache and fetch live status from API
  useEffect(() => {
    const cached = localStorage.getItem(`cafeos_order_${orderId}`)
    if (cached) {
      setOrder(JSON.parse(cached))
    }
    
    // Fetch live status from API
    apiFetch('/orders/session')
      .then((res: any) => {
        if (res.data) {
          const ours = res.data.find((o: any) => o.id === orderId)
          if (ours) {
            // Map the API response format to our local OrderInfo interface
            const mappedOrder: OrderInfo = {
              order_id: ours.id,
              order_number: ours.order_number,
              table_label: ours.table_label || 'Unknown',
              status: ours.status,
              items: ours.items,
            }
            setOrder(mappedOrder)
            localStorage.setItem(`cafeos_order_${orderId}`, JSON.stringify(mappedOrder))
          }
        }
      })
      .catch((err) => {
        console.error('Failed to fetch initial order state:', err)
      })
  }, [orderId])

  const handleMessage = useCallback(
    (data: unknown) => {
      const msg = data as { event?: string; data?: OrderInfo; orders?: { data: OrderInfo }[] }

      // Handle status change for this order
      if (
        msg.event === 'ORDER_STATUS_CHANGED' &&
        msg.data?.order_id === orderId
      ) {
        setOrder((prev) => {
          const oldStatus = prev?.status || 'RECEIVED'
          const newStatus = msg.data!.status
          
          // Trigger celebration if it just became READY or SERVED
          if (oldStatus !== newStatus && (newStatus === 'READY' || newStatus === 'SERVED')) {
            setCelebrate(true)
            setTimeout(() => setCelebrate(false), 5000)
          }
          
          return prev ? { ...prev, status: newStatus } : prev
        })
      }

      // Handle initial orders hydration
      if (msg.event === 'INITIAL_ORDERS' && msg.orders) {
        const ours = msg.orders.find((o) => o.data.order_id === orderId)
        if (ours) {
          setOrder(ours.data)
        }
      }

      // Handle our newly created order event
      if (msg.event === 'ORDER_CREATED' && msg.data && msg.data.order_id === orderId) {
        setOrder(msg.data)
        localStorage.setItem(`cafeos_order_${orderId}`, JSON.stringify(msg.data))
      }
    },
    [orderId]
  )



  const submitFeedback = async () => {
    setFeedbackLoading(true)
    try {
      await apiFetch('/s/feedback', {
        method: 'POST',
        body: JSON.stringify({ rating, comment: feedbackComment })
      })
      setFeedbackSubmitted(true)
      toast.success("Thank you for your feedback!")
    } catch (e) {
      console.error(e)
      toast.error("Failed to submit feedback.")
    } finally {
      setFeedbackLoading(false)
    }
  }

  const wsUrl = `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/api/v1/ws/kitchen`
  const { connected, hasLongDisconnect } = useWebSocket(wsUrl, { onMessage: handleMessage })

  const currentStatus = order?.status || 'RECEIVED'
  const statusInfo = STATUS_DISPLAY[currentStatus as keyof typeof STATUS_DISPLAY] || STATUS_DISPLAY.RECEIVED
  const currentIdx = STATUS_ORDER.indexOf(currentStatus)
  const StatusIcon = statusInfo.icon

  if (!order && !wsReady) {
    return (
      <div className="min-h-screen bg-theme-background flex flex-col items-center justify-center p-6 space-y-8">
        <div className="w-24 h-24 rounded-2xl bg-theme-surface animate-pulse border border-white/5" />
        <div className="space-y-3 w-full max-w-xs">
          <div className="h-8 bg-theme-surface rounded-lg animate-pulse w-3/4 mx-auto" />
          <div className="h-4 bg-theme-surface rounded-lg animate-pulse w-1/2 mx-auto" />
        </div>
        <div className="bg-theme-surface border border-white/5 shadow-sm w-full max-w-sm rounded-2xl p-5 space-y-6">
          {[1, 2, 3].map(i => (
            <div key={i} className="flex gap-4">
              <div className="w-10 h-10 rounded-xl bg-theme-surface animate-pulse shrink-0" />
              <div className="flex-1 space-y-2 py-1">
                <div className="h-4 bg-theme-surface rounded animate-pulse w-1/3" />
                <div className="h-3 bg-theme-surface rounded animate-pulse w-1/2" />
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }


  return (
    <div className="min-h-screen pb-24 bg-theme-background text-theme-main relative overflow-hidden flex flex-col justify-between">
      {/* Background ambient bubble */}
      <div className="ambient-glow bg-theme-primary/10 top-0 left-1/2 -translate-x-1/2 w-[350px] h-[350px]" />
      
      {/* Celebration Sparkles overlay */}
      <AnimatePresence>
        {celebrate && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 pointer-events-none z-50 flex items-center justify-center bg-theme-primary/5 backdrop-blur-[1px]"
          >
            {[...Array(20)].map((_, i) => (
              <motion.div
                key={i}
                initial={{ 
                  x: 0, 
                  y: 0, 
                  scale: 0, 
                  opacity: 1 
                }}
                animate={{ 
                  x: (Math.random() - 0.5) * 400, 
                  y: (Math.random() - 0.5) * 500 - 100, 
                  scale: Math.random() * 1.5 + 0.5,
                  opacity: 0,
                  rotate: Math.random() * 360
                }}
                transition={{ duration: 2.5, ease: "easeOut" }}
                className="absolute text-theme-primary"
              >
                <Sparkles size={24} />
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <header className="sticky top-0 z-30 bg-theme-background/80 backdrop-blur-md border-b border-white/5 shadow-lg py-4">
        <div className="max-w-lg mx-auto px-4 flex items-center justify-between">
          <h1 className="text-lg font-black tracking-tight flex items-center gap-2">
            Live Order Status
            {celebrate && <Sparkles size={16} className="text-theme-primary animate-bounce" />}
          </h1>
          
          <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${
            connected 
              ? 'bg-green-500/10 text-green-500 border-green-500/20' 
              : 'bg-red-500/10 text-red-500 border-red-500/20'
          }`}>
            {connected ? (
              <>
                <Wifi size={10} className="animate-pulse" />
                Live
              </>
            ) : (
              <>
                <WifiOff size={10} />
                Connecting
              </>
            )}
          </div>
        </div>
      </header>

      {/* Disconnect Banner */}
      {hasLongDisconnect && (
        <div className="max-w-lg mx-auto w-full px-4 mt-4 relative z-30">
          <div className="bg-red-500/20 border border-red-500/30 text-red-500 p-3 rounded-xl flex items-center justify-center gap-2 shadow-lg text-sm">
            <Wifi size={16} className="animate-pulse" />
            <span className="font-bold">Offline. Retrying connection...</span>
          </div>
        </div>
      )}

      {/* Main Track Details */}
      <main className="max-w-lg mx-auto px-4 flex-1 w-full mt-6 flex flex-col justify-center gap-8 z-10">
        
        {/* Major Status Display Ring/Card */}
        <motion.div 
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="text-center space-y-4"
        >
          {/* Animated pulsing icon container */}
          <div className="relative w-24 h-24 mx-auto flex items-center justify-center">
            <motion.div 
              animate={{ 
                scale: [1, 1.2, 1],
                opacity: [0.1, 0.25, 0.1]
              }}
              transition={{ duration: 2, repeat: Infinity }}
              className={`absolute inset-0 rounded-full blur-xl ${
                currentStatus === 'READY' ? 'bg-green-500' : 'bg-theme-primary'
              }`}
            />
            <div className={`w-20 h-20 rounded-2xl flex items-center justify-center border shadow-lg ${statusInfo.color}`}>
              <StatusIcon size={36} className="animate-pulse" />
            </div>
          </div>

          <div>
            <h2 className="text-2xl font-black tracking-tight text-theme-main">{statusInfo.label}</h2>
            <p className="text-theme-muted text-xs mt-1 max-w-xs mx-auto leading-relaxed">{statusInfo.desc}</p>
          </div>
        </motion.div>

        {/* Vertical Timeline Steps */}
        {currentStatus !== 'CANCELED' && (
          <div className="bg-theme-surface border border-white/5 shadow-sm rounded-2xl p-5 space-y-6">
            {STATUS_ORDER.map((s, idx) => {
              const stepInfo = STATUS_DISPLAY[s as keyof typeof STATUS_DISPLAY]
              const StepIcon = stepInfo.icon
              const isCompleted = idx < currentIdx
              const isActive = idx === currentIdx
              
              return (
              <div key={s} className="flex gap-4 relative last:pb-0">
                {/* Visual connecting line */}
                {idx < STATUS_ORDER.length - 1 && (
                  <div className={`absolute left-5 top-10 bottom-[-24px] w-0.5 -translate-x-1/2 ${
                    idx < currentIdx ? 'bg-theme-primary' : 'bg-theme-surface'
                  }`} />
                )}

                {/* Step Circle Pin */}
                <div className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center z-10 border transition-all duration-300 ${
                  isCompleted 
                    ? 'bg-theme-primary border-theme-primary text-theme-main' 
                    : isActive 
                    ? 'bg-theme-surface border-theme-primary/40 text-theme-primary shadow-md shadow-brand-500/10' 
                    : 'bg-theme-surface border-white/5 text-theme-muted'
                }`}>
                  <StepIcon size={18} />
                </div>

                {/* Step Label Info */}
                <div className="flex-1 pt-1.5 min-w-0">
                  <h4 className={`text-sm font-extrabold transition-colors ${
                    isCompleted ? 'text-theme-main line-through opacity-60' : isActive ? 'text-theme-main' : 'text-theme-muted'
                  }`}>
                    {stepInfo.label}
                  </h4>
                  {isActive && (
                    <motion.p 
                      initial={{ opacity: 0, y: 3 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="text-xs text-theme-muted mt-0.5 leading-relaxed"
                    >
                      {stepInfo.desc}
                    </motion.p>
                  )}
                </div>
              </div>
            )
          })}
        </div>
        )}

        {/* Feedback Section (Only if Served) */}
        {currentStatus === 'SERVED' && !feedbackSubmitted && (
          <div className="bg-theme-surface border border-white/5 shadow-sm rounded-2xl p-6 border border-white/10 space-y-4">
            <h3 className="text-lg font-black text-theme-main text-center">How was your experience?</h3>
            <div className="flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map(star => (
                <button 
                  key={star} 
                  onClick={() => setRating(star)}
                  className={`transition-colors ${star <= rating ? 'text-yellow-500' : 'text-theme-muted hover:text-yellow-500/50'}`}
                >
                  <Star size={32} fill={star <= rating ? 'currentColor' : 'none'} />
                </button>
              ))}
            </div>
            <textarea
              value={feedbackComment}
              onChange={e => setFeedbackComment(e.target.value)}
              placeholder="Any comments? (Optional)"
              className="w-full bg-theme-surface border border-white/10 rounded-xl p-3 text-sm text-theme-main focus:outline-none focus:border-theme-primary/50 resize-none h-20"
            />
            <button
              onClick={submitFeedback}
              disabled={feedbackLoading}
              className="w-full bg-yellow-500 hover:bg-yellow-500/90 text-dark-950 font-black py-3 rounded-xl transition-all active:scale-[0.99] disabled:opacity-50"
            >
              {feedbackLoading ? 'Submitting...' : 'Submit Feedback'}
            </button>
          </div>
        )}

        {feedbackSubmitted && (
          <div className="bg-theme-surface border border-white/5 shadow-sm rounded-2xl p-6 border border-green-500/20 text-center space-y-2">
            <div className="text-green-500 flex justify-center mb-2"><CheckCircle2 size={32} /></div>
            <h3 className="font-bold text-theme-main text-lg">Thank you!</h3>
            <p className="text-theme-muted text-sm">Your feedback helps us improve.</p>
          </div>
        )}

        {/* Order Items Info Card */}
        {order && (
          <div className="bg-theme-surface border border-white/5 shadow-sm rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between text-xs text-theme-muted pb-3 border-b border-white/5 font-bold uppercase tracking-wider">
              <span>Order Summary</span>
              <span>#{order.order_number}</span>
            </div>
            
            <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
              {order.items?.map((item, i) => (
                <div key={i} className="flex flex-col py-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-theme-main font-medium">
                      {item.quantity}× <span className="text-theme-main font-extrabold">{item.name}</span>
                    </span>
                    {item.notes && (
                      <span className="text-theme-primary italic text-[10px] bg-theme-primary/5 px-2 py-0.5 rounded border border-theme-primary/10 max-w-[150px] truncate ml-2">
                        {item.notes}
                      </span>
                    )}
                  </div>
                  {item.selected_modifiers && item.selected_modifiers.length > 0 && (
                    <div className="text-[10px] text-theme-muted mt-0.5 pl-4">
                      + {item.selected_modifiers.map(m => m.name).join(', ')}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-between text-[11px] text-theme-muted pt-1 border-t border-white/5 font-medium">
              <span>Table</span>
              <span className="text-theme-main font-bold">{order.table_label}</span>
            </div>
          </div>
        )}

      </main>

      {/* Footer Navigation Action */}
      <footer className="max-w-lg mx-auto w-full px-4 mt-8">
        <div className="flex gap-3">
          <button
            onClick={() => navigate('/menu')}
            className="flex-1 flex items-center justify-center gap-2 bg-theme-surface hover:bg-theme-surface border border-white/10 text-theme-main font-extrabold py-3.5 px-4 rounded-2xl transition-all active:scale-[0.99] text-sm"
          >
            <ShoppingBag size={16} />
            Order more
          </button>
          
          <button
            onClick={() => navigate('/bill')}
            className="flex-1 flex items-center justify-center gap-2 bg-theme-primary hover:bg-theme-primary border border-theme-primary/20 text-theme-main font-extrabold py-3.5 px-4 rounded-2xl transition-all active:scale-[0.99] text-sm"
          >
            <Receipt size={16} />
            View Bill
          </button>
        </div>
      </footer>
    </div>
  )
}
