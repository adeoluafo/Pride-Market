/** One editable row in the storefront's "More links" list. */
export interface LinkRow {
  key: string
  label: string
  url: string
}

export const newLinkRow = (label = '', url = ''): LinkRow => ({ key: crypto.randomUUID(), label, url })
