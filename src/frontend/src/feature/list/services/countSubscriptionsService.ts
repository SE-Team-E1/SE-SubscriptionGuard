import type { SubscriptionRepository } from '@/repository/subscriptions/repositories.ts'

export class CountSubscriptionsService {
  constructor(private subscriptionRepository: SubscriptionRepository) {}

  async execute(): Promise<number> {
    try {
      return await this.subscriptionRepository.count()
    } catch (error) {
      throw new Error('Could not count subscriptions', { cause: error })
    }
  }
}
