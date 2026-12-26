import { authorizedFetch, type AccessTokenProvider } from "@/repository/authorizedFetch";
import type { CreateLimitDTO, RestLimitDTO, UpdateLimitDTO } from "./dto/limitDto";
import type { LimitRepository } from "./repositories";
import { parseRestLimitDTO, parseRestLimitDTOs } from "./restDtoValidation";

const LIMITS_URL = "/api/limits/";

function limitUrlForId(id: string): string {
  return `${LIMITS_URL}${encodeURIComponent(id)}/`;
}

export class RestLimitRepository implements LimitRepository {
  constructor(private readonly getAccessToken: AccessTokenProvider) {}

  findAll(): Promise<RestLimitDTO[]> {
    return this.request("fetch limits", LIMITS_URL, { method: "GET" },
      async (response) => parseRestLimitDTOs(await response.json()));
  }

  insert({ id, createdAt, unit, quantity, period, categoriesId }: CreateLimitDTO): Promise<RestLimitDTO> {
    return this.request("create limit", LIMITS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, createdAt, unit, quantity, period, categoriesId }),
    }, async (response) => parseRestLimitDTO(await response.json()));
  }

  update(id: string, { unit, quantity, period, categoriesId }: UpdateLimitDTO): Promise<RestLimitDTO> {
    return this.request("update limit", limitUrlForId(id), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ unit, quantity, period, categoriesId }),
    }, async (response) => parseRestLimitDTO(await response.json()));
  }

  remove(id: string): Promise<void> {
    return this.request("delete limit", limitUrlForId(id), { method: "DELETE" }, () => undefined);
  }

  private async request<T>(
    action: string,
    url: string,
    init: RequestInit,
    read: (response: Response) => T | Promise<T>,
  ): Promise<T> {
    try {
      const response = await authorizedFetch(this.getAccessToken, url, init);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await read(response);
    } catch (error) {
      throw new Error(`Could not ${action}`, { cause: error });
    }
  }
}
