import typia from "typia";
import type { RestLimitDTO } from "./dto/limitDto";

export const parseRestLimitDTO = (input: unknown): RestLimitDTO =>
  typia.assert<RestLimitDTO>(input);

export const parseRestLimitDTOs = (input: unknown): RestLimitDTO[] =>
  typia.assert<RestLimitDTO[]>(input);
