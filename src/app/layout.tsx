import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '通用管理系统',
  description: '企业内部办公系统（演示）',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
