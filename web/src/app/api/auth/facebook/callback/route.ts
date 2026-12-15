import { NextRequest, NextResponse } from "next/server";
import { connectChannel } from "@/lib/store";

const FACEBOOK_APP_ID = process.env.FACEBOOK_APP_ID || "";
const FACEBOOK_APP_SECRET = process.env.FACEBOOK_APP_SECRET || "";
const REDIRECT_URI = `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/api/auth/facebook/callback`;

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get("code");
  const error = searchParams.get("error");
  const errorDescription = searchParams.get("error_description");

  const channelsUrl = new URL("/dashboard/channels", request.url);

  if (error) {
    channelsUrl.searchParams.set("error", errorDescription || error);
    return NextResponse.redirect(channelsUrl);
  }

  if (!code) {
    channelsUrl.searchParams.set("error", "no_authorization_code");
    return NextResponse.redirect(channelsUrl);
  }

  if (!FACEBOOK_APP_ID || !FACEBOOK_APP_SECRET) {
    channelsUrl.searchParams.set("error", "missing_app_credentials");
    return NextResponse.redirect(channelsUrl);
  }

  try {
    // Step 1: Exchange authorization code for access token
    const tokenUrl = new URL("https://graph.facebook.com/v18.0/oauth/access_token");
    tokenUrl.searchParams.set("client_id", FACEBOOK_APP_ID);
    tokenUrl.searchParams.set("client_secret", FACEBOOK_APP_SECRET);
    tokenUrl.searchParams.set("redirect_uri", REDIRECT_URI);
    tokenUrl.searchParams.set("code", code);

    const tokenRes = await fetch(tokenUrl.toString());
    const tokenData = await tokenRes.json();

    if (tokenData.error) {
      channelsUrl.searchParams.set("error", tokenData.error.message || "token_exchange_failed");
      return NextResponse.redirect(channelsUrl);
    }

    const accessToken = tokenData.access_token;

    // Step 2: Fetch user's pages
    const pagesUrl = new URL("https://graph.facebook.com/v18.0/me/accounts");
    pagesUrl.searchParams.set("access_token", accessToken);
    pagesUrl.searchParams.set("fields", "id,name,access_token");

    const pagesRes = await fetch(pagesUrl.toString());
    const pagesData = await pagesRes.json();

    if (pagesData.error) {
      channelsUrl.searchParams.set("error", pagesData.error.message || "pages_fetch_failed");
      return NextResponse.redirect(channelsUrl);
    }

    const pages = pagesData.data || [];
    if (pages.length === 0) {
      channelsUrl.searchParams.set("error", "no_pages_found");
      return NextResponse.redirect(channelsUrl);
    }

    // Store the first page (in production, let user choose)
    const page = pages[0];
    connectChannel("facebook", page.name, page.id, page.access_token);

    // Also connect Instagram if the page has an Instagram account
    // (Instagram is linked to Facebook Page)
    connectChannel("instagram", page.name, page.id, page.access_token);

    channelsUrl.searchParams.set("connected", "facebook");
    channelsUrl.searchParams.set("page", page.name);
    return NextResponse.redirect(channelsUrl);
  } catch (err) {
    console.error("Facebook OAuth error:", err);
    channelsUrl.searchParams.set("error", "oauth_failed");
    return NextResponse.redirect(channelsUrl);
  }
}
