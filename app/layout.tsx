export const metadata = {
  title: 'Decision System Dashboard',
  description: 'Configurable Workflow Decision Platform',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <div style={{ 
          minHeight: '100vh', 
          background: '#f5f5f5',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
        }}>
          <header style={{ 
            background: '#1a1a2e', 
            color: 'white', 
            padding: '1rem 2rem',
            boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
          }}>
            <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Decision System Dashboard</h1>
          </header>
          <main style={{ padding: '2rem' }}>
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
