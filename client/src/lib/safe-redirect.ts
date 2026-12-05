/** Allow only local paths, including their search and hash, after authentication. */
export function safeRedirect(value?: string): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    [...value].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)
  ) {
    return "/dashboard";
  }
  try {
    const url = new URL(value, "https://local.invalid");
    // Dot-segment normalization can turn `/a/..//host` into `//host`,
    // which a subsequent navigation would interpret as another origin.
    if (url.origin !== "https://local.invalid" || url.pathname.startsWith("//")) {
      return "/dashboard";
    }
    return url.pathname + url.search + url.hash;
  } catch {
    return "/dashboard";
  }
}
