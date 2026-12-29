import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { useI18n } from '../../lib/i18n'
import { errorKey } from '../../lib/util'
import type { PublicProfile, Task, TaskStatus } from '../../lib/types'
import { Alert, Spinner } from '../ui'

const COLUMNS: TaskStatus[] = ['todo', 'doing', 'done']

export function TasksTab({ projectId, userId }: { projectId: string; userId: string }) {
  const { t, formatDate } = useI18n()
  const [tasks, setTasks] = useState<Task[]>([])
  const [members, setMembers] = useState<PublicProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [assignee, setAssignee] = useState('')
  const [due, setDue] = useState('')

  const load = useCallback(async () => {
    const [tk, mem] = await Promise.all([
      supabase.from('tasks').select('*').eq('project_id', projectId).order('created_at'),
      supabase.from('project_members').select('profile:profiles!user_id(id,username,full_name)').eq('project_id', projectId),
    ])
    setTasks((tk.data as Task[] | null) ?? [])
    setMembers(
      ((mem.data as unknown as { profile: PublicProfile | null }[] | null) ?? []).map((r) => r.profile).filter((p): p is PublicProfile => !!p),
    )
    setLoading(false)
  }, [projectId])

  useEffect(() => {
    void load()
  }, [load])

  async function addTask(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const { error: err } = await supabase.from('tasks').insert({
      project_id: projectId,
      created_by: userId,
      title: title.trim(),
      assignee_id: assignee || null,
      due_date: due || null,
    })
    if (err) return setError(t(errorKey(err.message)))
    setTitle('')
    setAssignee('')
    setDue('')
    await load()
  }

  async function move(task: Task, status: TaskStatus) {
    setError(null)
    const { error: err } = await supabase.from('tasks').update({ status }).eq('id', task.id)
    if (err) return setError(t(errorKey(err.message)))
    setTasks((prev) => prev.map((x) => (x.id === task.id ? { ...x, status } : x)))
  }

  async function remove(id: string) {
    const { error: err } = await supabase.from('tasks').delete().eq('id', id)
    if (err) return setError(t(errorKey(err.message)))
    setTasks((prev) => prev.filter((x) => x.id !== id))
  }

  if (loading) return <Spinner />
  const nameOf = (id: string | null) => members.find((m) => m.id === id)?.username
  const done = tasks.filter((x) => x.status === 'done').length
  const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0

  return (
    <div className="stack-lg">
      {error && <Alert>{error}</Alert>}
      <section className="card stack">
        <div className="row between wrap">
          <h2>{t('tasks.progress')}</h2>
          <strong>
            {done}/{tasks.length} · {pct}%
          </strong>
        </div>
        <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: `${pct}%` }} />
        </div>
        <form className="row wrap" onSubmit={addTask}>
          <input className="grow" value={title} required minLength={2} maxLength={160} placeholder={t('tasks.newPlaceholder')} onChange={(e) => setTitle(e.target.value)} />
          <select value={assignee} onChange={(e) => setAssignee(e.target.value)} aria-label={t('tasks.assignee')}>
            <option value="">{t('tasks.unassigned')}</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                @{m.username}
              </option>
            ))}
          </select>
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label={t('tasks.due')} />
          <button className="btn btn-primary">{t('tasks.add')}</button>
        </form>
      </section>

      <div className="grid grid-3">
        {COLUMNS.map((col, ci) => (
          <section key={col} className="card stack tight kanban">
            <h3>
              {t(`tasks.col.${col}`)} ({tasks.filter((x) => x.status === col).length})
            </h3>
            {tasks
              .filter((x) => x.status === col)
              .map((task) => (
                <div key={task.id} className="card inner stack tight">
                  <strong>{task.title}</strong>
                  <small className="muted">
                    {nameOf(task.assignee_id) ? `@${nameOf(task.assignee_id)}` : t('tasks.unassigned')}
                    {task.due_date ? ` · ${formatDate(task.due_date)}` : ''}
                  </small>
                  <div className="row tight">
                    {ci > 0 && (
                      <button type="button" className="btn btn-ghost btn-sm" aria-label={t('tasks.moveBack')} onClick={() => void move(task, COLUMNS[ci - 1])}>
                        ←
                      </button>
                    )}
                    {ci < COLUMNS.length - 1 && (
                      <button type="button" className="btn btn-ghost btn-sm" aria-label={t('tasks.moveForward')} onClick={() => void move(task, COLUMNS[ci + 1])}>
                        →
                      </button>
                    )}
                    <button type="button" className="link-btn" onClick={() => void remove(task.id)}>
                      {t('common.delete')}
                    </button>
                  </div>
                </div>
              ))}
          </section>
        ))}
      </div>
    </div>
  )
}
