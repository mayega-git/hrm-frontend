import { InvitationAcceptView } from "@/components/invitations/invitation-accept-view";
import { clientEnv } from "@ksm/shared/env";

type PageProps = {
  searchParams: Promise<{ token?: string }>;
};

export default async function OrganizationInvitationAcceptPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";
  const createAccountUrl =
    process.env.NEXT_PUBLIC_CREATE_ACCOUNT_URL ||
    clientEnv.NEXT_PUBLIC_CREATE_ACCOUNT_URL ||
    "https://auth-dev.yowyob.com/";

  return <InvitationAcceptView token={token} createAccountUrl={createAccountUrl} />;
}
