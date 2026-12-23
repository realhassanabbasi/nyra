import "./styles.css";
export const metadata = {
  title: "NYRA · Prompt privacy",
  description: "Review private details before sharing a prompt.",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
