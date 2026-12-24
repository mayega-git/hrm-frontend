import { redirect } from "next/navigation";

/** Payroll lives in its own application; the system administrator consults it there. */
export default function Page() {
  redirect(process.env.NEXT_PUBLIC_PAYROLL_APP_URL ?? "https://payroll.yowyob.com");
}
