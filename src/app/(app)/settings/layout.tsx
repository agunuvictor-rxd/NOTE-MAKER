import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Editor Settings",
};

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
