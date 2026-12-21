import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/config";
import { Buyback } from "./buyback";

export const metadata: Metadata = {
  title: "Buyback",
  description: `How ${SITE_NAME}'s fees buy back and burn its platform token, live from the contract.`,
};

export default function BuybackPage() {
  return <Buyback />;
}
