import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card mx-auto max-w-md p-8 text-center">
      <p className="text-[15px] font-semibold">Nothing here.</p>
      <Link href="/" className="btn btn-brand mt-4">
        Back to launches
      </Link>
    </div>
  );
}
