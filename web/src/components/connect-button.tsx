"use client";

import { useEffect, useRef, useState } from "react";
import { useAccount, useBalance, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { chain } from "@/lib/config";
import { eth, short } from "@/lib/format";

export function ConnectButton({ compact = false }: { compact?: boolean }) {
  const { address, chainId, isConnected } = useAccount();
  const { connectors, connect, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();
  const { data: bal } = useBalance({ address, query: { enabled: !!address, refetchInterval: 10_000 } });
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  if (!mounted) return <div className="h-9 w-24" />;

  if (isConnected && address) {
    if (chainId !== chain.id)
      return (
        <button className="btn btn-warn" onClick={() => switchChain({ chainId: chain.id })}>
          {compact ? chain.name : `Switch to ${chain.name}`}
        </button>
      );
    return (
      <div className="relative" ref={ref}>
        <button className="btn btn-ghost num justify-between gap-2 px-3 text-[12px] whitespace-nowrap" onClick={() => setOpen((o) => !o)}>
          {!compact && <span className="text-muted">{bal ? `${eth(Number(bal.value) / 1e18, 3)} ETH` : "…"}</span>}
          <span>{short(address)}</span>
        </button>
        {open && (
          <div className={`menu right-0 ${compact ? "top-full mt-2" : "bottom-full mb-2"}`}>
            <button className="menu-item" onClick={() => navigator.clipboard.writeText(address)}>
              Copy address
            </button>
            <button className="menu-item text-down" onClick={() => (disconnect(), setOpen(false))}>
              Disconnect
            </button>
          </div>
        )}
      </div>
    );
  }

  const wallets = connectors.filter((c) => c.type === "injected");
  return (
    <div className="relative" ref={ref}>
      <button className="btn btn-brand" disabled={isPending} onClick={() => setOpen((o) => !o)}>
        {isPending ? "Connecting…" : compact ? "Connect" : "Connect wallet"}
      </button>
      {open && (
        <div className={`menu right-0 w-60 ${compact ? "top-full mt-2" : "bottom-full mb-2"}`}>
          {wallets.length === 0 && <p className="px-3 py-2 text-muted">No browser wallet found. Install one such as MetaMask or Rabby.</p>}
          {wallets.map((c) => (
            <button key={c.uid} className="menu-item flex items-center gap-2" onClick={() => (connect({ connector: c, chainId: chain.id }), setOpen(false))}>
              {c.icon && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.icon} alt="" className="size-4" />
              )}
              {c.name === "Injected" ? "Browser wallet" : c.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
