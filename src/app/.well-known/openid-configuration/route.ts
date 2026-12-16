import { authServerMetadata, json, origin } from "@/lib/connector/oauth";

export function GET(req: Request) {
  return json(authServerMetadata(origin(req)));
}
