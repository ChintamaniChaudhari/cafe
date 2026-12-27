import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom'
import { useTheme } from './theme/ThemeProvider'
import ScanLanding from './pages/ScanLanding'
import MenuPage from './pages/MenuPage'
import CartPage from './pages/CartPage'
import OrderStatus from './pages/OrderStatus'
import KitchenDisplay from './pages/KitchenDisplay'
import AdminLogin from './pages/AdminLogin'
import AdminDashboard from './pages/AdminDashboard'
import SetupWizard from './pages/SetupWizard'
import NotFoundPage from './pages/NotFoundPage'
import CustomerBill from './pages/CustomerBill'
import { Toaster } from 'react-hot-toast'
import { AnimatePresence } from 'framer-motion'

function AnimatedApp() {
  const location = useLocation()
  const theme = useTheme()
  
  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/s/:shortcode" element={<ScanLanding />} />
        <Route path="/m/:slug" element={<MenuPage readOnly />} />
        <Route path="/menu" element={<MenuPage />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="/bill" element={<CustomerBill />} />
        <Route path="/order/:orderId" element={<OrderStatus />} />
        <Route path="/kitchen" element={<KitchenDisplay />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin/dashboard" element={<AdminDashboard />} />
        <Route path="/setup" element={<SetupWizard />} />
        <Route path="/" element={
          <div className="flex items-center justify-center min-h-screen relative overflow-hidden bg-theme-background">
            <div className="text-center z-10 p-10 rounded-3xl max-w-sm mx-4 bg-theme-surface border border-white/10 shadow-xl">
              <h1 className="text-5xl font-black text-theme-primary mb-4 tracking-tight" style={{ fontFamily: 'var(--font-heading)' }}>
                {theme.name || 'CafeOS'}
              </h1>
              <p className="text-theme-muted text-sm mb-6 leading-relaxed" style={{ fontFamily: 'var(--font-body)' }}>
                Experience dining, modernized. Scan the QR code at your table to explore the menu.
              </p>
              <div className="inline-flex items-center gap-2 text-xs text-theme-primary bg-theme-primary/10 px-4 py-2 rounded-full font-medium border border-theme-primary/20">
                <span>📱 Scan QR to Start</span>
              </div>
            </div>
          </div>
        } />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </AnimatePresence>
  )
}

function App() {
  return (
    <BrowserRouter>
      <Toaster position="top-center" toastOptions={{ style: { background: '#1f2937', color: '#fff' } }} />
      <AnimatedApp />
    </BrowserRouter>
  )
}

export default App
