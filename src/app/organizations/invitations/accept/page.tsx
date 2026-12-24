import { InvitationAcceptView } from "@/components/invitations/invitation-accept-view";
import { createAccountUrl } from "@ksm/shared/env";

type PageProps = {
  searchParams: Promise<{ token?: string }>;
};

export default async function OrganizationInvitationAcceptPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";
  return <InvitationAcceptView token={token} createAccountUrl={createAccountUrl} />;
}
