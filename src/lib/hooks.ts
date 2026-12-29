import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useAuth } from './auth'
import type { Category } from './types'

export function useCategories(includeInactive = false) {
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    let q = supabase.from('categories').select('*').order('sort_order')
    if (!includeInactive) q = q.eq('is_active', true)
    const { data } = await q
    setCategories((data as Category[] | null) ?? [])
    setLoading(false)
  }, [includeInactive])

  useEffect(() => {
    void reload()
  }, [reload])

  return { categories, loading, reload }
}

// Tracks which of the given problems the signed-in user voted for / saved.
export function useProblemMarks(ids: string[]) {
  const { user } = useAuth()
  const [voted, setVoted] = useState<Set<string>>(new Set())
  const [saved, setSaved] = useState<Set<string>>(new Set())
  const key = ids.join(',')

  useEffect(() => {
    if (!user || ids.length === 0) {
      setVoted(new Set())
      setSaved(new Set())
      return
    }
    let active = true
    void (async () => {
      const [v, s] = await Promise.all([
        supabase.from('votes').select('problem_id').in('problem_id', ids),
        supabase.from('saved_problems').select('problem_id').in('problem_id', ids),
      ])
      if (!active) return
      setVoted(new Set((v.data ?? []).map((r: { problem_id: string }) => r.problem_id)))
      setSaved(new Set((s.data ?? []).map((r: { problem_id: string }) => r.problem_id)))
    })()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, key])

  const toggleVote = useCallback(
    async (problemId: string): Promise<{ delta: number; error?: string }> => {
      if (!user) return { delta: 0, error: 'auth' }
      const has = voted.has(problemId)
      const { error } = has
        ? await supabase.from('votes').delete().eq('problem_id', problemId).eq('user_id', user.id)
        : await supabase.from('votes').insert({ problem_id: problemId, user_id: user.id })
      if (error) return { delta: 0, error: error.message }
      setVoted((prev) => {
        const next = new Set(prev)
        if (has) next.delete(problemId)
        else next.add(problemId)
        return next
      })
      return { delta: has ? -1 : 1 }
    },
    [user, voted],
  )

  const toggleSave = useCallback(
    async (problemId: string): Promise<{ error?: string }> => {
      if (!user) return { error: 'auth' }
      const has = saved.has(problemId)
      const { error } = has
        ? await supabase.from('saved_problems').delete().eq('problem_id', problemId).eq('user_id', user.id)
        : await supabase.from('saved_problems').insert({ problem_id: problemId, user_id: user.id })
      if (error) return { error: error.message }
      setSaved((prev) => {
        const next = new Set(prev)
        if (has) next.delete(problemId)
        else next.add(problemId)
        return next
      })
      return {}
    },
    [user, saved],
  )

  return { voted, saved, toggleVote, toggleSave }
}
