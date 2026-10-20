import type {
  AdminItem,
  AdminItemListResponse,
  AdminItemResponse,
  ErrorResponse,
  FieldErrors,
  ItemInput,
  Platform,
  PlatformListResponse,
} from '@wesang/shared'

export class ApiError extends Error {
  readonly status: number
  readonly fields: FieldErrors

  constructor(status: number, body: ErrorResponse | null) {
    super(body?.error ?? `HTTP ${status}`)
    this.status = status
    this.fields = body?.fields ?? {}
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: init?.body ? { 'content-type': 'application/json' } : undefined,
  })
  if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => null))
  return (res.status === 204 ? undefined : await res.json()) as T
}

const json = (body: unknown) => JSON.stringify(body)

export const api = {
  me: () => request<{ email: string }>('/me'),

  items: async () => (await request<AdminItemListResponse>('/items')).items,
  createItem: async (input: ItemInput) =>
    (await request<AdminItemResponse>('/items', { method: 'POST', body: json(input) })).item,
  updateItem: async (id: string, input: ItemInput) =>
    (await request<AdminItemResponse>(`/items/${id}`, { method: 'PUT', body: json(input) })).item,
  deleteItem: (id: string) => request<void>(`/items/${id}`, { method: 'DELETE' }),
  reorderItems: (ids: string[]) => request<void>('/items/order', { method: 'PUT', body: json({ ids }) }),

  platforms: async () => (await request<PlatformListResponse>('/platforms')).platforms,
  reorderPlatforms: (ids: string[]) => request<void>('/platforms/order', { method: 'PUT', body: json({ ids }) }),
}

export type { AdminItem, Platform }
