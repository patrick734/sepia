import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PoolView } from "./pool-view";

export const metadata: Metadata = { title: "Terminal" };

export default async function PoolPage({ params }: { params: Promise<{ pool: string }> }) {
  const { pool } = await params;
  if (!/^0x(?:[0-9a-fA-F]{40}|[0-9a-fA-F]{64})$/.test(pool)) notFound();
  return <PoolView id={pool.toLowerCase()} />;
}
