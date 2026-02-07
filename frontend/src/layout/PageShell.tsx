import { ReactNode } from "react";
import { Header } from "./Header";
import { Footer } from "./Footer";
import "./PageShell.css";

type Props = {
  children: ReactNode;
};

export const PageShell = ({ children }: Props) => (
  <div className="page-shell">
    <Header />
    <main className="page-shell__content">{children}</main>
    <Footer />
  </div>
);