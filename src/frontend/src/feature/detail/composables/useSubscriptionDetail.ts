import { inject, ref } from 'vue'
import type { Subscription } from '@/domain/subscriptionModel'
import type {
  CategoryRepository,
  ProviderRepository,
  SubscriptionRepository,
} from '@/repository/subscriptions/repositories'
import { ListSubscriptionService } from '@/feature/list/services/listSubscriptionService'
import { GetSubscriptionService } from '@/feature/detail/services/getSubscriptionService'

export type DetailState = 'loading' | 'loaded' | 'not-found' | 'incomplete' | 'error'

export default function useSubscriptionDetail() {
  const subRepo = inject('subscriptionRepository') as SubscriptionRepository
  const catRepo = inject('categoryRepository') as CategoryRepository
  const providerRepo = inject('providerRepository') as ProviderRepository
  const service = new GetSubscriptionService(
    new ListSubscriptionService(subRepo, catRepo, providerRepo),
  )

  const subscription = ref<Subscription>()
  const state = ref<DetailState>('loading')

  const load = async (id: string) => {
    state.value = 'loading'
    subscription.value = undefined
    try {
      const result = await service.execute(id)
      if (result.status === 'found') {
        subscription.value = result.subscription
        state.value = 'loaded'
      } else {
        state.value = result.status
      }
    } catch {
      state.value = 'error'
    }
  }

  return { subscription, state, load }
}
