import { tags } from "typia";
  
export interface RestProviderDTO {
  id: string & tags.Format<'uuid'>,
  name: string
}