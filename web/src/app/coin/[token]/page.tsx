import { notFound } from "next/navigation";
import { CoinView } from "./coin-view";

export default async function CoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^0x[0-9a-fA-F]{40}$/.test(token)) notFound();
  return <CoinView token={token.toLowerCase() as `0x${string}`} />;
}
