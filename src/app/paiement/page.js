import PaymentPage from "@/components/shop/PaymentPage";
import Navbar from "@/components/layout/Navbar";

export const metadata = {
  title: "Paiement sécurisé",
};

export default function Paiement() {
  return <>
    <Navbar />
    <PaymentPage />
  </>;
}
