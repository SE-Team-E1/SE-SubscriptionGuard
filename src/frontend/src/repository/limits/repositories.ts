import type { CreateLimitDTO, RestLimitDTO, UpdateLimitDTO } from "./dto/limitDto";

export interface LimitRepository {
  findAll(): Promise<RestLimitDTO[]>;
  insert(limit: CreateLimitDTO): Promise<RestLimitDTO>;
  update(id: string, changes: UpdateLimitDTO): Promise<RestLimitDTO>;
  remove(id: string): Promise<void>;
}
