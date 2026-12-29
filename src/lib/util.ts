// Translation key for a failed admin-code attempt (the server never says whether a code exists).
export function claimErrorKey(error?: string): string {
  if (error === 'locked') return 'admin.access.locked'
  if (error === 'invalid') return 'admin.access.invalid'
  return 'admin.access.unavailable'
}

// Maps raw database / auth error text to translation keys.
export function errorKey(message: string | undefined | null): string {
  const m = (message ?? '').toLowerCase()
  if (m.includes('rate_limit_exceeded')) return 'errors.rateLimit'
  if (m.includes('only_admin_can')) return 'errors.staffOnly'
  if (m.includes('required_note')) return 'errors.noteRequired'
  if (m.includes('cannot_verify_own_evidence')) return 'errors.selfVerify'
  if (m.includes('only_staff_can')) return 'errors.staffOnly'
  if (m.includes('outcome_required_to_launch')) return 'errors.outcomeRequired'
  if (m.includes('launched_project_must_be_public')) return 'errors.launchPublic'
  if (m.includes('evidence_locked')) return 'errors.evidenceLocked'
  if (m.includes('owner_cannot_be_removed') || m.includes('owner_role_is_fixed')) return 'errors.ownerFixed'
  if (m.includes('request_already_decided')) return 'errors.alreadyDecided'
  if (m.includes('invalid login credentials')) return 'errors.badLogin'
  if (m.includes('already registered') || m.includes('already been registered')) return 'errors.emailTaken'
  if (m.includes('email not confirmed')) return 'errors.emailNotConfirmed'
  if (m.includes('duplicate key') || m.includes('unique')) return 'errors.duplicate'
  if (m.includes('row-level security') || m.includes('permission denied')) return 'errors.forbidden'
  if (m.includes('password') && m.includes('characters')) return 'errors.weakPassword'
  if (m.includes('failed to fetch') || m.includes('network')) return 'errors.network'
  return 'errors.generic'
}

export function parseList(input: string, max = 15): string[] {
  const seen = new Set<string>()
  for (const part of input.split(/[,\n]/)) {
    const v = part.trim().slice(0, 40)
    if (v) seen.add(v)
    if (seen.size >= max) break
  }
  return Array.from(seen)
}

export function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

export function initials(name: string | null | undefined, fallback: string): string {
  const src = (name || fallback || '?').trim()
  const parts = src.split(/\s+/).filter(Boolean)
  const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : src.slice(0, 2)
  return letters.toUpperCase()
}

export function safeFileName(name: string): string {
  const dot = name.lastIndexOf('.')
  const ext = dot >= 0 ? name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) : ''
  const base = (dot >= 0 ? name.slice(0, dot) : name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
  return `${base || 'file'}-${Date.now()}${ext ? '.' + ext : ''}`
}
