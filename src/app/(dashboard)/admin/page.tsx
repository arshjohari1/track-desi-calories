import type { User } from "@supabase/supabase-js";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DISPLAY_LOCALE } from "~/lib/date";
import { createAdminClient } from "~/lib/supabase/admin";
import { createClient } from "~/lib/supabase/server";
import { getUserTimeZone } from "~/lib/timezone";

export const metadata: Metadata = { title: "Admin" };

/** Supabase's largest page size for listUsers. */
const USERS_PER_PAGE = 1000;

/**
 * Every user, across as many pages as it takes. `listUsers()` on its own
 * returns only the first 50, which silently truncated this table.
 */
async function listAllUsers(): Promise<{ users: User[]; error: Error | null }> {
  const admin = createAdminClient();
  const users: User[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({
      page,
      perPage: USERS_PER_PAGE,
    });
    if (error) return { users, error };
    users.push(...data.users);
    if (data.users.length < USERS_PER_PAGE) return { users, error: null };
  }
}

export default async function AdminPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // The surrounding dashboard layout already requires a signed-in, onboarded
  // user, so anyone rejected here is a real user without the role — send them
  // back into the app rather than out to the marketing landing page.
  //
  // This is the actual access control. The sidebar link is only a convenience;
  // it hides the entry point, it doesn't guard the route.
  if (!user || user.app_metadata?.role !== "admin") {
    redirect("/dashboard");
  }

  const [{ users, error }, timeZone] = await Promise.all([
    listAllUsers(),
    getUserTimeZone(),
  ]);
  const formatDate = (value: string) =>
    new Date(value).toLocaleDateString(DISPLAY_LOCALE, { timeZone });

  return (
    // Width and spacing match the other dashboard pages; the surrounding
    // layout already supplies the page padding.
    <div className="mx-auto max-w-4xl">
      <h1 className="mb-6 text-3xl font-medium tracking-[-0.035em] sm:text-4xl">
        Admin — Users
      </h1>

      {error && (
        <p className="mb-4 text-sm text-red-500">
          Failed to load users: {error.message}
        </p>
      )}

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="px-4 py-3 text-left font-medium text-foreground">
                Email
              </th>
              <th className="px-4 py-3 text-left font-medium text-foreground">
                Provider
              </th>
              <th className="px-4 py-3 text-left font-medium text-foreground">
                Created
              </th>
              <th className="px-4 py-3 text-left font-medium text-foreground">
                Last Sign In
              </th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr
                key={u.id}
                className="border-b border-border transition-colors last:border-0 hover:bg-muted/30"
              >
                <td className="px-4 py-3 text-foreground">{u.email ?? "—"}</td>
                <td className="px-4 py-3 capitalize text-muted-foreground">
                  {u.app_metadata.provider ?? "email"}
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {formatDate(u.created_at)}
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {u.last_sign_in_at ? formatDate(u.last_sign_in_at) : "Never"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {users.length === 0 && (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            No users found.
          </p>
        )}
      </div>

      <p className="mt-3 text-xs text-muted-foreground">
        {users.length} user{users.length !== 1 ? "s" : ""}
      </p>
    </div>
  );
}
