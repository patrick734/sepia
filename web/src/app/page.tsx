import { Suspense } from "react";
import { Launches } from "./launches";

export default function Home() {
  return (
    <Suspense>
      <Launches />
    </Suspense>
  );
}
