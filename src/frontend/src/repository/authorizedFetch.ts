export type AccessTokenProvider = () => string | undefined;

// The token is read per request, so a new login takes effect without recreating the repository.
export async function authorizedFetch(
  getAccessToken: AccessTokenProvider,
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const token = getAccessToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(input, { ...init, headers });
}
