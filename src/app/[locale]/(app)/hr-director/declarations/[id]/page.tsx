import { setRequestLocale } from "next-intl/server";

import { DeclarationDetail } from "@/components/declarations/declaration-detail";

export default async function Page({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <DeclarationDetail declarationId={id} />;
}
