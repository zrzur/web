/** A handoff code as the server makes them; anything else is never sent */
export function handoffCode(search: string): string | undefined {
  const code = new URLSearchParams(search).get("code") ?? "";
  return /^[A-Za-z0-9_-]{24}$/.test(code) ? code : undefined;
}
