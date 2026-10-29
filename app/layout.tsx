import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SecureExam — Examination Workspace",
  description: "Protected browser assessments with server-side grading and event review.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
