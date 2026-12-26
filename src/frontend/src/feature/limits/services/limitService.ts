import { validateLimitSettings, type Limit, type LimitChanges, type LimitSettings } from "@/domain/limitModel";
import { EntityId } from "@/domain/subscriptionModel";
import {
  mapLimitChangesToDTO,
  mapLimitDTOtoDomain,
  mapNewLimitToDTO,
} from "@/repository/limits/mapper/limitMapper";
import type { LimitRepository } from "@/repository/limits/repositories";

export class LimitService {
  constructor(private readonly repository: LimitRepository) {}

  async listLimits(): Promise<Limit[]> {
    return (await this.repository.findAll()).map(mapLimitDTOtoDomain);
  }

  async createLimit(settings: LimitSettings): Promise<Limit> {
    validateLimitSettings(settings);
    const dto = mapNewLimitToDTO(settings, EntityId.new().value, new Date());
    return mapLimitDTOtoDomain(await this.repository.insert(dto));
  }

  async updateLimit(id: string, changes: LimitChanges): Promise<Limit> {
    // The backend validates the combined settings if the patch omits unit or quantity.
    validateLimitSettings(changes);
    return mapLimitDTOtoDomain(await this.repository.update(id, mapLimitChangesToDTO(changes)));
  }

  deleteLimit(id: string): Promise<void> {
    return this.repository.remove(id);
  }
}
