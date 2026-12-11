import {computed, inject, ref} from "vue";
import type {
  CategoryRepository, ProviderRepository,
  SubscriptionRepository
} from "../../../repository/subscriptions/repositories.ts";
import type {Subscription} from "@/domain/subscriptionModel.ts";
import {ListSubscriptionService, type SubscriptionListIssue} from "@/feature/list/services/listSubscriptionService";
import {CountSubscriptionsService} from "@/feature/list/services/countSubscriptionsService";

function useListSubscriptionService() {
  const subRepo: SubscriptionRepository = inject("subscriptionRepository") as SubscriptionRepository;
  const catRepo: CategoryRepository = inject("categoryRepository") as CategoryRepository;
  const providerRepo: ProviderRepository = inject("providerRepository") as ProviderRepository;

  return {
    service: new ListSubscriptionService(subRepo, catRepo, providerRepo),
    countService: new CountSubscriptionsService(subRepo),
  };
}

export default function useSubscriptionList() {
  const list = ref<Subscription[]>([]);
  const subscriptionLoadIssues = ref<SubscriptionListIssue[]>([]);
  const providerLoadFailed = computed(() => subscriptionLoadIssues.value.some(issue => issue.reason === 'provider-load-failed'));
  const categoryLoadFailed = computed(() => subscriptionLoadIssues.value.some(issue => issue.reason === 'category-load-failed'));
  const isLoading = ref(false);
  const hasListLoadError = ref(false);
  const subscriptionCount = ref<number | null>(null);
  const {service, countService} = useListSubscriptionService();

  const loadList = async() => {
    isLoading.value = true;
    hasListLoadError.value = false;
    subscriptionLoadIssues.value = [];
    subscriptionCount.value = null;
    // The count is optional: if only the count fails, the list is still shown without it.
    const [listResult, countResult] = await Promise.allSettled([
      service.execute(),
      countService.execute(),
    ]);
    if (listResult.status === 'fulfilled') {
      list.value = listResult.value.subscriptions;
      subscriptionLoadIssues.value = listResult.value.subscriptionLoadIssues;
      subscriptionCount.value = countResult.status === 'fulfilled' ? countResult.value : null;
    } else {
      list.value = [];
      hasListLoadError.value = true;
    }
    isLoading.value = false;
  }

  return {list, subscriptionCount, subscriptionLoadIssues, providerLoadFailed, categoryLoadFailed, isLoading, hasListLoadError, loadList};
}
