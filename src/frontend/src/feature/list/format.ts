export function formatSubscriptionCount(count: number): string {
  return count === 1 ? `${count} Abo` : `${count} Abos`
}
