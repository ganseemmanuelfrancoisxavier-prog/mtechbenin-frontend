import PaymentPage from "@/components/shop/PaymentPage";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";

export const metadata = {
  title: "Paiement sécurisé",
};

export default function Paiement() {
  return <>
    <Navbar />
    <PaymentPage />
    <Footer />
  </>;
}
