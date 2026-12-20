import Link from "next/link";

export default function NotFound() {
  return (
    <div className="p-6">
      <p className="text-muted">Nothing here.</p>
      <Link href="/" className="text-brand hover:underline">
        Back to the terminal
      </Link>
    </div>
  );
}
