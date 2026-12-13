import typia from "typia";
import type { RestTotalCostsDTO } from "./dto/totalCostDto";

export const parseRestTotalCostsDTO = (input: unknown): RestTotalCostsDTO =>
  typia.assert<RestTotalCostsDTO>(input);
