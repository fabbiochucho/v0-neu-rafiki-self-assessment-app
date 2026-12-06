import { NextResponse, type NextRequest } from "next/server"
import { createClient } from "@/lib/supabase/server"

/** Sign out (posted by the dashboard's "Sign out" button), then go to the home page. */
export async function POST(request: NextRequest) {
  const supabase = await createClient()
  await supabase.auth.signOut()
  // 303 so the browser follows with a GET.
  return NextResponse.redirect(new URL("/", request.url), 303)
}
