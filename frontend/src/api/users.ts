import { apiClient } from './client'
import type { PasswordChange, User, UserModify } from '../types/user'

export async function fetchCurrentUser(): Promise<User> {
  const { data } = await apiClient.get<User>('/users/me')
  return data
}

export async function fetchUserById(userId: string): Promise<User> {
  const { data } = await apiClient.get<User>(`/users/id/${encodeURIComponent(userId)}`)
  return data
}

export async function fetchUserByUsername(username: string): Promise<Omit<User, 'user_id'>> {
  const { data } = await apiClient.get<Omit<User, 'user_id'>>(`/users/${encodeURIComponent(username)}`)
  return data
}

export async function searchUsers(params: {
  username?: string
  email?: string
  fullname?: string
  n?: number
}): Promise<User[]> {
  const { data } = await apiClient.get<User[]>('/users', { params })
  return data
}

export async function updateUser(userId: string, payload: UserModify): Promise<User> {
  const { data } = await apiClient.patch<User>(`/users/${encodeURIComponent(userId)}`, payload)
  return data
}

export async function changePassword(payload: PasswordChange): Promise<void> {
  await apiClient.patch('/users/me/password', payload)
}

export async function disableUser(userId: string): Promise<void> {
  await apiClient.delete(`/users/${encodeURIComponent(userId)}`)
}
