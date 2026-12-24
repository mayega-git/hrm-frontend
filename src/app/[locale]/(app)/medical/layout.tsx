import { redirect } from "next/navigation";

import { isSystemAdmin, roleHomePath, writableRoleCodes } from "@ksm/shared/lib/roles";
import { readSession } from "@ksm/shared/server/session";

// The system administrator has no access to the medical module, unless they gave themselves the doctor role.
export default async function Layout({ children }: LayoutProps<"/[locale]/medical">) {
  const session = await readSession();
  const roles = session?.user.roles;
  if (session && isSystemAdmin(roles) && !writableRoleCodes(roles).includes("OCCUPATIONAL_DOCTOR")) redirect(roleHomePath(session.user.roles, session.user.permissions));
  return <>{children}</>;
}
