export const metadata = {
  title: "MilestoneLock Backend",
  description: "MilestoneLock API & Worker Service",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
