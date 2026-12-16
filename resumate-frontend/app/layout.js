import './globals.css';

export const metadata = {
  title: 'MJ Ai — Resume Builder',
  description: 'Build and tailor your resume with MJ Ai.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
