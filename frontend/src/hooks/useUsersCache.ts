import { useQueries } from '@tanstack/react-query'
import { fetchUserById } from '../api/users'
import { useAuth } from '../context/AuthContext'
import type { User } from '../types/user'

/**
 * Resolves user_ids into full User objects with React Query caching
 * so task cards ("By: pradh  To: ananya") and team member tables stay crisp.
 */
export function useUsersCache(userIds: Array<string | null | undefined>): Map<string, User> {
  const { user: currentUser } = useAuth()
  const uniqueIds = Array.from(
    new Set(userIds.filter((id): id is string => Boolean(id) && id !== currentUser?.user_id)),
  )

  const results = useQueries({
    queries: uniqueIds.map((id) => ({
      queryKey: ['user', 'id', id],
      queryFn: () => fetchUserById(id),
      staleTime: 5 * 60 * 1000,
      retry: false,
    })),
  })

  const map = new Map<string, User>()
  if (currentUser) {
    map.set(currentUser.user_id, currentUser)
  }
  uniqueIds.forEach((id, index) => {
    const data = results[index]?.data
    if (data) map.set(id, data)
  })
  return map
}

export function getDisplayUsername(
  userId: string | null | undefined,
  cache: Map<string, User>,
): string {
  if (!userId) return 'unassigned'
  return cache.get(userId)?.username ?? userId.slice(0, 8)
}
