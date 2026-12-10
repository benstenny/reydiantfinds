import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { CutoutTest } from "@/components/photo-test/cutout-test";

export const metadata: Metadata = { title: "Background cut-out test" };

/**
 * A test of the guided background cut-out (docs/plans/photo-background.md, step 1): checks on her
 * iPhone that Copy Subject and Paste work inside the app. Nothing here is saved.
 */
export default function PhotoTestPage() {
  return (
    <div className="mx-auto w-full max-w-page">
      <PageHeader title="cut-out test" back={{ href: "/settings", label: "Settings" }} />
      <p className="mb-5 px-1 text-[15px] text-muted">
        A quick test of removing a photo&apos;s background. Nothing here is saved.
      </p>
      <CutoutTest />
    </div>
  );
}
