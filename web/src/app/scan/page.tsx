import type { Metadata } from "next";

import { ScanScreen } from "@/features/scan/scan-screen";

export const metadata: Metadata = { title: "Scan daun | DaunSehat AI" };

export default function ScanPage() {
  return <ScanScreen />;
}
