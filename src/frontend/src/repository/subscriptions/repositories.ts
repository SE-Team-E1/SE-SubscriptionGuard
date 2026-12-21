import type { RestCategoryDTO } from "./dto/categoryDto";
import type { RestProviderDTO } from "./dto/providerDto";
import type { RestSubscriptionDTO } from "./dto/subscriptionDto";

export interface SubscriptionRepository {
  findAll(): Promise<RestSubscriptionDTO[]>;
  /** Resolves with `undefined` if the subscription does not exist or belongs to another user. */
  findById(id: string): Promise<RestSubscriptionDTO | undefined>;
  insert(newSubscription: RestSubscriptionDTO): Promise<RestSubscriptionDTO>;
  update(subscription: RestSubscriptionDTO): Promise<RestSubscriptionDTO>;
}

export interface CategoryRepository {
  findAll(): Promise<RestCategoryDTO[]>;
  findByIds(id: string[]): Promise<RestCategoryDTO[]>;
  insert(newCategory: RestCategoryDTO): Promise<RestCategoryDTO>;
  update(category: RestCategoryDTO): Promise<RestCategoryDTO>;
}

export interface ProviderRepository {
  findAll(): Promise<RestProviderDTO[]>;
  findByIds(id: string[]): Promise<RestProviderDTO[]>;
  insert(newProvider: RestProviderDTO): Promise<RestProviderDTO>;
  update(provider: RestProviderDTO): Promise<RestProviderDTO>;
}
