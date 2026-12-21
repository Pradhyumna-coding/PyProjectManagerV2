import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { EMPTY_FOLDER_TREE, fetchUserFolders, saveUserFolders } from '../api/folders'
import { useAuth } from '../context/AuthContext'
import type { FolderTree } from '../types/folders'

export function useFolders() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const userId = user?.user_id

  const query = useQuery({
    queryKey: ['folders', userId],
    queryFn: () => fetchUserFolders(userId!),
    enabled: Boolean(userId),
    retry: false,
  })

  const saveMutation = useMutation({
    mutationFn: (nextTree: FolderTree) => saveUserFolders(userId!, nextTree),
    onMutate: async (nextTree) => {
      await queryClient.cancelQueries({ queryKey: ['folders', userId] })
      const previous = queryClient.getQueryData<FolderTree>(['folders', userId])
      queryClient.setQueryData(['folders', userId], nextTree)
      return { previous }
    },
    onError: (_err, _nextTree, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['folders', userId], context.previous)
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['folders', userId] })
    },
  })

  return {
    tree: query.data ?? EMPTY_FOLDER_TREE,
    isLoading: query.isLoading,
    isError: query.isError,
    saveTree: saveMutation.mutateAsync,
    isSaving: saveMutation.isPending,
  }
}
