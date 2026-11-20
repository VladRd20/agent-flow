/** Plain-text status sentence for the top-bar live region ("3 active, 1 waiting for permission"). */
export function statusSentence(active: number, waiting: number, error: number): string {
  return [
    active > 0 ? `${active} active` : null,
    waiting > 0 ? `${waiting} waiting for permission` : null,
    error > 0 ? `${error} error${error === 1 ? '' : 's'}` : null,
  ].filter(Boolean).join(', ')
}
