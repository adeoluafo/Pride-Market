import type { ListingStatus } from '../../../shared/seller'
import { Tag } from '../../components/ui/tag'
import type { TagTone } from '../../components/ui/variants'

const STATUS: Record<ListingStatus, { label: string; tone: TagTone }> = {
  draft: { label: 'Draft', tone: 'neutral' },
  pending_review: { label: 'In review', tone: 'caution' },
  published: { label: 'Live', tone: 'success' },
  suspended: { label: 'Suspended', tone: 'danger' },
  archived: { label: 'Archived', tone: 'neutral' },
}

export function StatusTag({ status }: { status: ListingStatus }) {
  const s = STATUS[status]
  return <Tag tone={s.tone}>{s.label}</Tag>
}
