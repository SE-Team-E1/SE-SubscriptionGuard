import type { Subscription } from '@/domain/subscriptionModel'
import {
  ListSubscriptionService,
  type SubscriptionListIssue,
} from '@/feature/list/services/listSubscriptionService'

export type GetSubscriptionResult =
  | { status: 'found'; subscription: Subscription }
  /** The subscription exists, but its provider or categories could not be resolved. */
  | { status: 'incomplete'; issue: SubscriptionListIssue }
  | { status: 'not-found' }

/**
 * Loads a single subscription by id.
 * The repository has no find-by-id yet, so this reuses the list service (which already resolves
 * provider and categories) and picks the requested entry.
 */
export class GetSubscriptionService {
  constructor(private listService: ListSubscriptionService) {}

  async execute(id: string): Promise<GetSubscriptionResult> {
    const { subscriptions, subscriptionLoadIssues } = await this.listService.execute()

    const subscription = subscriptions.find((sub) => sub.id.value === id)
    if (subscription) {
      return { status: 'found', subscription }
    }

    const issue = subscriptionLoadIssues.find((issue) => issue.subscriptionId === id)
    if (issue) {
      return { status: 'incomplete', issue }
    }

    return { status: 'not-found' }
  }
}
