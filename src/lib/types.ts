export type Lang = 'en' | 'uz' | 'ru'
export type AccountType = 'buyer' | 'developer' | 'organization'

export interface Conversation {
  id: string
  order_id: string
  buyer_id: string
  developer_id: string
  created_at: string
  updated_at: string
  order?: { id: string; title: string; status: string } | null
  buyer?: PublicProfile | null
  developer?: PublicProfile | null
}

export interface ChatMessage {
  id: string
  conversation_id: string
  sender_id: string
  body: string
  created_at: string
}

export type PaymentRequestStatus = 'pending' | 'verified' | 'rejected'

export interface PaymentRequest {
  id: string
  order_id: string
  payer_id: string
  payee_id: string
  payer_account_type: AccountType
  amount: number
  note: string
  external_reference: string | null
  status: PaymentRequestStatus
  suspicious: boolean
  suspicious_reason: string | null
  disputed_at: string | null
  dispute_reason: string | null
  reuploaded_at: string | null
  created_at: string
  updated_at: string
  order?: { id: string; title: string } | null
  payer?: PublicProfile | null
  payee?: PublicProfile | null
  receipt?: PaymentReceipt | null
  commission?: PaymentCommission | null
  verification?: PaymentVerification | null
}

export interface PaymentReceipt {
  id: string
  payment_request_id: string
  storage_path: string
  mime_type: string
  size_bytes: number
  sha256: string
  uploaded_by: string
  receipt_version: number
  is_active: boolean
  replaced_at: string | null
  replaced_by: string | null
  created_at: string
  updated_at: string
}

export interface PaymentVerification {
  id: string
  payment_request_id: string
  admin_id: string
  result: 'verified' | 'rejected'
  reason: string | null
  verified_at: string
  created_at: string
}

export interface PaymentNotification {
  id: string
  user_id: string
  payment_request_id: string
  type: 'payment_pending' | 'payment_verified' | 'payment_rejected'
  title: string
  body: string
  read_at: string | null
  created_at: string
}

export interface PaymentAuditLog {
  id: string
  payment_request_id: string
  actor_id: string
  action: string
  old_status: PaymentRequestStatus | null
  new_status: PaymentRequestStatus | null
  metadata: Record<string, string | number | boolean | null>
  created_at: string
}

export interface PaymentCommission {
  id: string
  payment_request_id: string
  gross_amount: number
  commission_amount: number
  developer_amount: number
  currency: 'UZS'
  created_at: string
}
export type Role = 'user' | 'moderator' | 'admin'
export type ProblemStatus = 'open' | 'in_progress' | 'solved' | 'archived' | 'hidden'
export type ProjectStatus = 'planning' | 'active' | 'testing' | 'completed' | 'launched' | 'archived'
export type TaskStatus = 'todo' | 'doing' | 'done'
export type EvidenceStatus = 'pending' | 'needs_info' | 'verified' | 'rejected'
export type JoinStatus = 'pending' | 'accepted' | 'declined' | 'cancelled'
export type ReportStatus = 'open' | 'reviewing' | 'resolved' | 'dismissed'
export type ReportTarget = 'problem' | 'comment' | 'project' | 'user' | 'evidence'
export type MemberRole = 'owner' | 'lead' | 'member' | 'mentor'

export interface Profile {
  id: string
  username: string
  full_name: string | null
  bio: string | null
  avatar_url: string | null
  skills: string[]
  interests: string[]
  country: string | null
  language: Lang
  role: Role
  is_banned: boolean
  created_at: string
}

export interface PublicProfile {
  id: string
  username: string
  full_name: string | null
  bio?: string | null
  skills?: string[]
  country?: string | null
}

export interface Category {
  id: string
  slug: string
  name_en: string
  name_uz: string
  name_ru: string
  is_active: boolean
  sort_order: number
}

export interface Problem {
  id: string
  author_id: string
  category_id: string | null
  title: string
  description: string
  country: string | null
  city: string | null
  who_affected: string | null
  status: ProblemStatus
  votes_count: number
  comments_count: number
  created_at: string
  author?: PublicProfile | null
}

export interface Solution {
  id: string
  problem_id: string
  author_id: string
  title: string
  description: string
  created_at: string
  author?: PublicProfile | null
}

export interface Comment {
  id: string
  problem_id: string
  author_id: string
  body: string
  created_at: string
  author?: PublicProfile | null
}

export interface Project {
  id: string
  owner_id: string
  problem_id: string | null
  title: string
  summary: string
  status: ProjectStatus
  visibility: 'public' | 'private'
  looking_for: string[]
  outcome: string | null
  launched_at: string | null
  created_at: string
}

export interface ProjectMember {
  project_id: string
  user_id: string
  role: MemberRole
  title: string | null
  profile?: PublicProfile | null
}

export interface JoinRequest {
  id: string
  project_id: string
  user_id: string
  created_by: string
  kind: 'request' | 'invite'
  message: string | null
  status: JoinStatus
  created_at: string
  profile?: PublicProfile | null
  project?: { id: string; title: string } | null
}

export interface Task {
  id: string
  project_id: string
  created_by: string
  assignee_id: string | null
  title: string
  description: string | null
  status: TaskStatus
  due_date: string | null
}

export interface Feedback {
  id: string
  project_id: string
  author_id: string
  kind: 'feedback' | 'test_result' | 'observation'
  outcome: 'worked' | 'partly' | 'failed' | null
  rating: number | null
  body: string
  created_at: string
  author?: PublicProfile | null
}

export interface Evidence {
  id: string
  project_id: string
  submitted_by: string
  title: string
  description: string | null
  file_path: string | null
  link_url: string | null
  status: EvidenceStatus
  review_note: string | null
  reviewed_at: string | null
  created_at: string
}

export interface AppNotification {
  id: string
  user_id: string
  type: string
  data: Record<string, string>
  read_at: string | null
  created_at: string
}

export interface Report {
  id: string
  reporter_id: string
  target_type: ReportTarget
  target_id: string
  reason: string
  details: string | null
  status: ReportStatus
  resolution_note: string | null
  created_at: string
}

export interface AuditLog {
  id: string
  actor_id: string | null
  action: string
  target_table: string
  target_id: string | null
  metadata: Record<string, unknown>
  created_at: string
}

export interface AiSolution {
  title: string
  description: string
  feasibility: number
  pros: string[]
  cons: string[]
}

export interface AiRoadmapPhase {
  phase: string
  duration: string
  steps: string[]
}

export interface AiResult {
  summary: string
  root_causes: string[]
  solutions: AiSolution[]
  risks: string[]
  resources_required: string[]
  roadmap: AiRoadmapPhase[]
}

export interface AiAnalysis {
  id: string
  problem_id: string
  provider: string
  model: string
  language: Lang
  result: AiResult
  created_at: string
}

export interface Organization {
  id: string
  owner_id: string
  name: string
  slug: string
  description: string | null
  website: string | null
  logo_url: string | null
  country: string | null
  created_at: string
}

export interface OrganizationMember {
  id: string
  organization_id: string
  user_id: string
  role: 'owner' | 'admin' | 'member'
  created_at: string
  profile?: PublicProfile | null
}
