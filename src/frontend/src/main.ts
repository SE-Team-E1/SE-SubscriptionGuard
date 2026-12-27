import './assets/main.css'

import {createApp} from 'vue'
import { createPinia } from 'pinia'

// Vuetify
import 'vuetify/styles'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'

import { aliases, mdi } from 'vuetify/iconsets/mdi-svg'

import App from './App.vue'
import router from './router'
import { installSessionGuard } from './router/guards'
import {
  type CategoryRepository, type ProviderRepository,
  type SubscriptionRepository
} from "./repository/subscriptions/repositories.ts";
import type { TotalCostRepository } from "@/repository/totalCosts/repositories.ts";
import type { RestCategoryDTO } from "@/repository/subscriptions/dto/categoryDto";
import type { RestProviderDTO } from "@/repository/subscriptions/dto/providerDto";
import type { RestSubscriptionDTO } from "@/repository/subscriptions/dto/subscriptionDto";
import {
  MockedCategoryRepository, MockedProviderRepository,
  MockedSubscriptionRepository
} from "@/repository/subscriptions/mockedRepositories.ts";
import { MockedTotalCostRepository } from "@/repository/totalCosts/mockedRepositories.ts";
import type { AuthRepository } from "@/repository/auth/repositories.ts";
import { MockedAuthRepository } from "@/repository/auth/mockedRepositories.ts";
import { RestAuthRepository } from "@/repository/auth/restRepositories.ts";
import { useSessionStore } from "@/stores/session.ts";
import { AuthSessionService } from "@/feature/login/services/authSessionService.ts";
import {
  RestCategoryRepository,
  RestProviderRepository,
  RestSubscriptionRepository,
} from "@/repository/subscriptions/restRepositories.ts";
import { RestTotalCostRepository } from "@/repository/totalCosts/restRepositories.ts";
import { RestLimitRepository } from "@/repository/limits/restRepositories.ts";
import { LimitService } from "@/feature/limits/services/limitService.ts";
import type { LimitReader } from "@/feature/limits/composables/useLimits.ts";
import {Category, Provider, Subscription} from "@/domain/subscriptionModel.ts";
import {Currency, RenewalPeriodUnitEnum} from "@/domain/domain.ts";
import {mapSubscriptionEntityToDTO} from "@/repository/subscriptions/mapper/subscriptionMapper";

const vuetify = createVuetify({
  components,
  directives,
  icons: {
    defaultSet: 'mdi',
    aliases,
    sets: {
      mdi,
    },
  },
})

const app = createApp(App)

// Pinia comes first: the REST repositories read the access token from the session store.
const pinia = createPinia()
app.use(pinia)
const session = useSessionStore(pinia)
const getAccessToken = () => session.accessToken

function createTestEntities(amount: number): Subscription[] {
  return [...Array(amount).keys()].map(i => {
    const provider = Provider.create(`Subscription ${i} GmbH`);
    const category = Category.create({name: `Category ${i}`, icon: `icon-category-${i}`});
    const subscription = Subscription.create({
        name: "Subscription " + i,
        price: {
          amount: i * 100,
          currency: Currency.EUR
        },
        categories: [category],
        provider: provider,
        bookingDate: new Date(),
        renewal: {
          amount: i,
          unit: RenewalPeriodUnitEnum.MONTHS
        }
      }
    )
    return subscription;
  })
}

function mapTestEntitiesToDTO(subscriptions: Subscription[]): {subscription: RestSubscriptionDTO, provider: RestProviderDTO, categories: RestCategoryDTO[]}[] {
  return subscriptions.map(s => {
    return {
      subscription: mapSubscriptionEntityToDTO(s),
      provider: {
        id: s.provider.id.value,
        name: s.provider.name
      },
      categories: s.categories.map(c => ({
        id: c.id.value,
        name: c.name,
        icon: c.icon
      }))
    }
  });
}

const useMockRepositories = import.meta.env.DEV && import.meta.env.VITE_USE_MOCK_REPOSITORIES === 'true';

const authRepository: AuthRepository = useMockRepositories ? new MockedAuthRepository() : new RestAuthRepository();
let categoryRepository: CategoryRepository;

if (useMockRepositories) {
  const entities = createTestEntities(3);
  const dtos = mapTestEntitiesToDTO(entities);

  const subRepo = new MockedSubscriptionRepository(dtos.map(dto => dto.subscription));
  categoryRepository = new MockedCategoryRepository(dtos.map(dto => dto.categories).flat());
  const provRepo = new MockedProviderRepository(dtos.map(dto => dto.provider));
  const totalCostRepo = new MockedTotalCostRepository(subRepo);

  app.provide<SubscriptionRepository, string>("subscriptionRepository", subRepo);
  app.provide<ProviderRepository, string>("providerRepository", provRepo);
  app.provide<TotalCostRepository, string>("totalCostRepository", totalCostRepo);
  app.provide<AuthRepository, string>("authRepository", authRepository);
} else {
  app.provide<SubscriptionRepository, string>("subscriptionRepository", new RestSubscriptionRepository(getAccessToken));
  categoryRepository = new RestCategoryRepository(getAccessToken);
  app.provide<ProviderRepository, string>("providerRepository", new RestProviderRepository(getAccessToken));
  app.provide<TotalCostRepository, string>("totalCostRepository", new RestTotalCostRepository(getAccessToken));
  app.provide<AuthRepository, string>("authRepository", authRepository);
}

app.provide<CategoryRepository, string>("categoryRepository", categoryRepository);
app.provide<AuthSessionService, string>("authSessionService", new AuthSessionService(authRepository, session));
app.provide<LimitReader, string>("limitService", useMockRepositories
  ? {
    listLimits: async () => [],
    retryLimitCategories: async (limits) => limits,
    deleteLimit: async () => {},
    createLimit: async () => { throw new Error("Mock create is not available."); },
    updateLimit: async () => { throw new Error("Mock update is not available."); },
    listCategories: async () => [],
  }
  : new LimitService(new RestLimitRepository(getAccessToken), categoryRepository));

installSessionGuard(router, session)

app.use(vuetify)
app.use(router)

app.mount('#app')
