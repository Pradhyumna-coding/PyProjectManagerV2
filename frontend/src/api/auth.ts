import { apiClient } from './client'
import type { TokenResponse, UserSignUp } from '../types/user'

export async function loginRequest(username: string, password: string): Promise<TokenResponse> {
  const body = new URLSearchParams()
  body.set('username', username)
  body.set('password', password)

  const { data } = await apiClient.post<TokenResponse>('/token', body, {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  })
  return data
}

export async function signUpRequest(payload: UserSignUp): Promise<TokenResponse> {
  const { data } = await apiClient.post<TokenResponse>('/users/signup', payload)
  return data
}
