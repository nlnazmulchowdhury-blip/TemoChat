// Fetch customer name + profile picture from Meta Graph API (Messenger / Instagram).
const GRAPH = "https://graph.facebook.com/v18.0";

export interface SocialProfile {
  name?: string;
  profilePic?: string;
}

async function fetchJson(url: string): Promise<any | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function fetchSocialProfile(
  userId: string,
  accessToken: string
): Promise<SocialProfile> {
  if (!userId || !accessToken) return {};
  const token = encodeURIComponent(accessToken);
  const data = await fetchJson(
    `${GRAPH}/${encodeURIComponent(userId)}?fields=name,first_name,last_name,profile_pic&access_token=${token}`
  );
  if (!data || data.error) return {};
  const name =
    data.name ||
    [data.first_name, data.last_name].filter(Boolean).join(" ") ||
    data.username ||
    undefined;
  return {
    name: name || undefined,
    profilePic: data.profile_pic || undefined,
  };
}
