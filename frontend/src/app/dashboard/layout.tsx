import { ReactNode } from "react";
import { Gate } from "@/components/gate";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <Gate>{children}</Gate>;
}
