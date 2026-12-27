/**
 * CafeOS (Digital Menu Template) API client layer.
 */

const API_ORIGIN = import.meta.env.VITE_API_URL
  ? import.meta.env.VITE_API_URL.trim().replace(/\/+$/, '')
  : ''

export const BASE = API_ORIGIN
  ? `${API_ORIGIN}/api/v1`
  : '/api/v1'

export interface MenuItemData {
  id: string
  name: string
  description: string
  price: number
  is_available: boolean
  is_veg: boolean
  image_url: string | null
  modifiers?: { name: string; price: number }[]
}

export interface CategoryData {
  id: string
  name: string
  sort_order?: number
  items: MenuItemData[]
}

export interface MenuData {
  categories: CategoryData[]
}

export interface TenantSettings {
  name: string
  currency_symbol: string
  theme_id?: string
  mode?: 'menu_only'
  gstin: string | null
  address: string | null
  phone: string | null
  slug: string
}

export async function apiFetch(endpoint: string, options: RequestInit = {}) {
  const token = localStorage.getItem('admin_token')
  const headers = new Headers(options.headers || {})

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  if (!headers.has('Content-Type') && options.body && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json')
  }

  let url = endpoint
  if (endpoint.startsWith('/api/v1')) {
    url = endpoint.replace('/api/v1', BASE)
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  })

  if (!res.ok) {
    if (res.status === 401) {
      localStorage.removeItem('admin_token')
      localStorage.removeItem('user_role')
      window.location.href = '/admin/login'
    }
    let errorMsg = `API error: ${res.status}`
    try {
      const errData = await res.json()
      if (errData?.detail) errorMsg = errData.detail
    } catch {}
    throw new Error(errorMsg)
  }
  return res.json()
}

export async function fetchMenu(slug?: string): Promise<MenuData> {
  const url = slug
    ? `${BASE}/menu?slug=${encodeURIComponent(slug)}`
    : `${BASE}/menu`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Menu fetch failed: ${res.status}`)
  return res.json()
}

export async function uploadImage(file: File) {
  const token = localStorage.getItem('admin_token')
  const formData = new FormData()
  formData.append('file', file)

  const res = await fetch(`${BASE}/admin/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  })
  if (!res.ok) throw new Error(`Failed to upload image: ${res.status}`)
  return res.json()
}

export async function addMenuItem(data: {
  name: string
  description?: string
  base_price: number
  category_id: string
  image_url: string | null
  is_veg?: boolean
  modifiers?: { name: string; price: number }[]
}) {
  return apiFetch('/api/v1/admin/items', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export async function editMenuItem(
  itemId: string,
  data: {
    name?: string
    description?: string
    base_price?: number
    is_available?: boolean
    image_url?: string | null
    is_veg?: boolean
    modifiers?: { name: string; price: number }[]
  },
) {
  return apiFetch(`/api/v1/admin/items/${itemId}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  })
}

export async function deleteMenuItem(itemId: string) {
  return apiFetch(`/api/v1/admin/items/${itemId}`, { method: 'DELETE' })
}

export async function fetchCategories(): Promise<{
  data: { id: string; name: string; sort_order: number }[]
}> {
  return apiFetch('/api/v1/admin/categories')
}

export async function createCategory(name: string, sort_order = 0) {
  return apiFetch('/api/v1/admin/categories', {
    method: 'POST',
    body: JSON.stringify({ name, sort_order }),
  })
}

export async function updateCategory(
  categoryId: string,
  data: { name?: string; sort_order?: number },
) {
  return apiFetch(`/api/v1/admin/categories/${categoryId}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  })
}

export async function deleteCategory(categoryId: string) {
  return apiFetch(`/api/v1/admin/categories/${categoryId}`, { method: 'DELETE' })
}

export async function fetchSettings(): Promise<{ data: TenantSettings }> {
  return apiFetch('/api/v1/admin/settings')
}

export async function updateSettings(data: Partial<TenantSettings>) {
  return apiFetch('/api/v1/admin/settings', {
    method: 'PATCH',
    body: JSON.stringify(data),
  })
}
