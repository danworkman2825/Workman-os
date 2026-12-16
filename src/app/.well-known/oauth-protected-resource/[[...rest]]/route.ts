import { json, origin, protectedResourceMetadata } from "@/lib/connector/oauth";

export function GET(req: Request) {
  return json(protectedResourceMetadata(origin(req)));
}
