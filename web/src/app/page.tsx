import { Suspense } from "react";
import { Terminal } from "./terminal";

export default function Home() {
  return (
    <Suspense>
      <Terminal />
    </Suspense>
  );
}
