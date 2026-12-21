import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "YT Stream Studio — Paste YouTube URL to Go Live",
  description: "Broadcast any YouTube video URL to YouTube Live or RTMP endpoints via FFmpeg worker",
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('yt_stream_theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var isDark = saved ? saved === 'dark' : prefersDark;
    if (isDark) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="studio-page min-h-screen antialiased">
        {children}
      </body>
    </html>
  );
}
