export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-surface-primary text-text-primary antialiased" data-theme="dark">
      {children}
    </div>
  );
}

