import ShopLayout from "@/components/layout/ShopLayout";
import PaymentPage from "@/components/shop/PaymentPage";

export const metadata = {
  title: "Paiement sécurisé",
};

export default function Paiement() {
  return (
    <ShopLayout>
      <PaymentPage />
    </ShopLayout>
  );
}
