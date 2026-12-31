import axios, { AxiosError } from 'axios'

export const TOKEN_STORAGE_KEY = 'ppm_access_token'

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.toString().trim() || '/api'

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY)
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      const url = error.config?.url ?? ''
      const isAuthAttempt =
        url.includes('/token') ||
        url.includes('/users/signup') ||
        url.includes('/users/me/password') ||
        url.includes('/github/')
      if (!isAuthAttempt && localStorage.getItem(TOKEN_STORAGE_KEY)) {
        localStorage.removeItem(TOKEN_STORAGE_KEY)
        window.dispatchEvent(new CustomEvent('ppm:unauthorized'))
      }
    }
    return Promise.reject(error)
  },
)

export function getApiErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError(err)) {
    let rawData: unknown = err.response?.data
    if (typeof rawData === 'string') {
      try {
        rawData = JSON.parse(rawData)
      } catch {
        // leave as plain text
      }
    }
    const data = rawData as { detail?: string | Array<{ msg?: string }> } | undefined
    if (typeof data?.detail === 'string') return data.detail
    if (Array.isArray(data?.detail) && data.detail[0]?.msg) return data.detail[0].msg
    if (err.message) return err.message
  }
  if (err instanceof Error) return err.message
  return fallback
}
