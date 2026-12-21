import { Category, EntityId, Provider, type Subscription } from '@/domain/subscriptionModel'
import type {
  CategoryRepository,
  ProviderRepository,
  SubscriptionRepository,
} from '@/repository/subscriptions/repositories'
import { mapSubscriptionDTOtoEntity } from '@/repository/subscriptions/mapper/subscriptionMapper'
import type { SubscriptionListIssue } from '@/feature/list/services/listSubscriptionService'

export type GetSubscriptionResult =
  | { status: 'found'; subscription: Subscription }
  /** The subscription exists, but its provider or categories could not be resolved. */
  | { status: 'incomplete'; issue: SubscriptionListIssue }
  /** Unknown id, or the subscription belongs to another user (the backend answers 404). */
  | { status: 'not-found' }

/**
 * Loads a single subscription by id via `SubscriptionRepository.findById` and resolves its
 * provider and categories the same way the list view does. Network or server errors are
 * thrown, so callers can show an error state.
 */
export class GetSubscriptionService {
  constructor(
    private subscriptionRepository: SubscriptionRepository,
    private categoryRepository: CategoryRepository,
    private providerRepository: ProviderRepository,
  ) {}

  async execute(id: string): Promise<GetSubscriptionResult> {
    const dto = await this.subscriptionRepository.findById(id)
    if (!dto) {
      return { status: 'not-found' }
    }

    const [providerResult, categoryResult] = await Promise.allSettled([
      this.providerRepository.findAll(),
      this.categoryRepository.findAll(),
    ])

    const providerDto =
      providerResult.status === 'fulfilled'
        ? providerResult.value.find((p) => p.id === dto.providerId)
        : undefined
    if (!providerDto) {
      return {
        status: 'incomplete',
        issue: {
          subscriptionId: dto.id,
          subscriptionName: dto.name,
          providerId: dto.providerId,
          reason:
            providerResult.status === 'rejected' ? 'provider-load-failed' : 'provider-missing',
        },
      }
    }

    const categoryDtos = categoryResult.status === 'fulfilled' ? categoryResult.value : []
    const categories: Category[] = []
    const missingCategoryIds: string[] = []
    for (const categoryId of dto.categoriesId) {
      const categoryDto = categoryDtos.find((c) => c.id === categoryId)
      if (categoryDto) {
        categories.push(
          Category.rehydrate({
            id: EntityId.fromString(categoryDto.id),
            name: categoryDto.name,
            icon: categoryDto.icon,
          }),
        )
      } else {
        missingCategoryIds.push(categoryId)
      }
    }
    if (missingCategoryIds.length) {
      return {
        status: 'incomplete',
        issue: {
          subscriptionId: dto.id,
          subscriptionName: dto.name,
          categoryIds: missingCategoryIds,
          reason:
            categoryResult.status === 'rejected' ? 'category-load-failed' : 'category-missing',
        },
      }
    }

    const provider = Provider.rehydrate({
      id: EntityId.fromString(providerDto.id),
      name: providerDto.name,
    })
    return { status: 'found', subscription: mapSubscriptionDTOtoEntity(dto, provider, categories) }
  }
}
