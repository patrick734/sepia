"use client";

import { useEffect, useRef, useState } from "react";
import { useAccount, useBalance, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { chain } from "@/lib/config";
import { eth, short } from "@/lib/format";

export function ConnectButton() {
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

  if (!mounted) return <div className="h-8 w-32" />;

  if (isConnected && address) {
    if (chainId !== chain.id)
      return (
        <button className="btn btn-warn" onClick={() => switchChain({ chainId: chain.id })}>
          Switch to {chain.name}
        </button>
      );
    return (
      <div className="relative" ref={ref}>
        <button className="btn btn-ghost font-mono" onClick={() => setOpen((o) => !o)}>
          <span className="text-muted">{bal ? `${eth(Number(bal.value) / 1e18, 3)} ETH` : "…"}</span>
          <span>{short(address)}</span>
        </button>
        {open && (
          <div className="menu right-0">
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
        {isPending ? "Connecting…" : "Connect"}
      </button>
      {open && (
        <div className="menu right-0 w-56">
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
