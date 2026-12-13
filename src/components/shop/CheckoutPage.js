"use client";

import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  MapPin,
  Check,
  Clipboard,
  ShoppingBag,
  Tag,
  ChevronDown,
  Gift,
  Truck,
  Info,
  Lock,
  Smartphone,
  CreditCard,
} from "lucide-react";
import useCartStore from "@/store/cartStore";
import useSettingsStore from "@/store/settingsStore";
import useOrderStore from "@/store/orderStore";
import { ordersApi, paymentsApi } from "@/lib/api";
import { formatPrice } from "@/lib/format";
import dynamic from "next/dynamic";

const MapPicker = dynamic(() => import("./MapPicker"), { ssr: false });

const countryCodes = [
  { code: "+229", flag: "🇧🇯", name: "Bénin", country: "BJ" },
  { code: "+225", flag: "🇨🇮", name: "Côte d'Ivoire", country: "CI" },
  { code: "+228", flag: "🇹🇬", name: "Togo", country: "TG" },
  { code: "+221", flag: "🇸🇳", name: "Sénégal", country: "SN" },
  { code: "+227", flag: "🇳🇪", name: "Niger", country: "NE" },
  { code: "+226", flag: "🇧🇫", name: "Burkina Faso", country: "BF" },
  { code: "+223", flag: "🇲🇱", name: "Mali", country: "ML" },
  { code: "+224", flag: "🇬🇳", name: "Guinée", country: "GN" },
  { code: "+212", flag: "🇲🇦", name: "Maroc", country: "MA" },
  { code: "+213", flag: "🇩🇿", name: "Algérie", country: "DZ" },
  { code: "+216", flag: "🇹🇳", name: "Tunisie", country: "TN" },
  { code: "+33", flag: "🇫🇷", name: "France", country: "FR" },
  { code: "+1", flag: "🇺🇸", name: "USA / Canada", country: "US" },
];

const steps = [
  { id: 1, label: "Paiement" },
  { id: 2, label: "Confirmation" },
];

const slots = [
  "Matin (8h - 12h)",
  "Après-midi (12h - 17h)",
  "Soir (17h - 20h)",
];

function Field({ label, required, children, hint }) {
  return (
    <div className="space-y-1.5">
      <label className="flex items-center gap-1 text-[12px] font-medium text-apple-mid">
        {label}
        {required && <span className="text-cta">*</span>}
        {hint && <span className="text-apple-mid/50 font-normal">{hint}</span>}
      </label>
      {children}
    </div>
  );
}

const inputClass =
  "w-full bg-black/[0.03] text-apple-black text-[14px] placeholder-apple-mid/50 rounded-2xl px-4 py-3 border border-black/[0.07] focus:outline-none focus:border-black/20 focus:bg-white focus:shadow-[0_0_0_3px_rgba(0,0,0,0.05)] transition-all duration-200";

export default function CheckoutPage() {
  const {
    items: cartItems,
    getFinalPrice,
    getDiscountAmount,
    appliedCoupon: cartAppliedCoupon,
    clearCart,
    directCheckoutItem,
    clearDirectCheckout,
  } = useCartStore();
  const [checkoutMode, setCheckoutMode] = useState(null);
  const isRenewalCheckout = checkoutMode === "renewal";
  const items = isRenewalCheckout
    ? directCheckoutItem
      ? [directCheckoutItem]
      : []
    : cartItems;
  const appliedCoupon = isRenewalCheckout ? null : cartAppliedCoupon;

  const {
    getZoneByCity,
    getActiveCities,
    paymentFeePercent,
  } = useSettingsStore();

  const { addOrder } = useOrderStore();
  const router = useRouter();
  const [step, setStep] = useState(1);
  const confirmationVideoRef = useRef(null);

  useEffect(() => {
    const flow = new URLSearchParams(window.location.search).get("flow");
    setCheckoutMode(flow === "renewal" ? "renewal" : "cart");
  }, []);

  useEffect(() => {
    if (step !== 2) return;

    const video = confirmationVideoRef.current;
    if (!video) return;

    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;

    const playVideo = () => {
      const playRequest = video.play();
      if (playRequest && typeof playRequest.catch === "function") {
        playRequest.catch(() => {});
      }
    };

    playVideo();
    video.addEventListener("loadeddata", playVideo);
    video.addEventListener("canplay", playVideo);

    return () => {
      video.removeEventListener("loadeddata", playVideo);
      video.removeEventListener("canplay", playVideo);
    };
  }, [step]);
  const [coords, setCoords] = useState({ lat: 6.3654, lng: 2.4183 });
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [selectedMethod, setSelectedMethod] = useState("");
  const [paymentState, setPaymentState] = useState({ status: "IDLE" });
  const [paymentError, setPaymentError] = useState("");
  const orderSentRef = useRef(false);
  const successHandledRef = useRef(false);
  // Verrou synchrone (ref, pas un state — un double-clic déclenche deux appels
  // avant qu'un setState n'ait eu le temps de re-render) contre la double
  // soumission de commande.
  const submittingRef = useRef(false);
  const activeCities = getActiveCities();

  const [form, setForm] = useState({
    firstName: "",
    renewalReference: "",
    whatsapp: "",
    dialCode: "+229",
    city: activeCities[0] || "",
    email: "",
    slot: slots[0],
    showAddress: false,
    neighborhood: "",
    instructions: "",
    showMap: false,
    isGift: false,
    giftName: "",
    giftWhatsapp: "",
    giftDialCode: "+229",
  });

  // La référence n'est plus tirée ici : elle vient du serveur, qui la génère
  // d'une source cryptographique à la création de la commande. Le tirage local
  // (`Math.random()` sur 5 chiffres) était devinable et entrait en collision.
  // `refCommandeRef` porte la valeur qui fait foi — l'état ne sert qu'à
  // l'affichage, et un setState n'est pas lisible dans le même tour de boucle.
  const [orderRef, setOrderRef] = useState("");
  const [renewalCheck, setRenewalCheck] = useState(null);
  const [checkingRenewal, setCheckingRenewal] = useState(false);
  const refCommandeRef = useRef("");

  useEffect(() => {
    let active = true;
    paymentsApi.getMethods()
      .then(({ methods = [] }) => {
        if (!active) return;
        setPaymentMethods(methods);
        setSelectedMethod(methods[0]?.id || "");
      })
      .catch(() => { if (active) setPaymentMethods([]); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const returnedOrderRef = new URLSearchParams(window.location.search).get("orderRef");
    if (!returnedOrderRef) return;
    refCommandeRef.current = returnedOrderRef;
    setOrderRef(returnedOrderRef);
    orderSentRef.current = true;
    setPaymentState({ status: "PENDING" });
  }, []);

  useEffect(() => {
    if (!orderRef || !["PENDING", "VERIFYING"].includes(paymentState.status)) return;
    let active = true;
    let timer;
    const pollStatus = async () => {
      try {
        const result = await paymentsApi.getCheckoutStatus(orderRef);
        if (!active) return;
        setPaymentState(result);
        if (result.status === "CONFIRMED" && !successHandledRef.current) {
          successHandledRef.current = true;
          const detail = await ordersApi.getByRef(orderRef).catch(() => null);
          if (!active) return;
          const order = detail?.order;
          addOrder({
            id: orderRef,
            client: { name: order?.guestName || renewalCheck?.customerName || form.firstName, phone: order?.guestWhatsapp || fullWhatsapp },
            items: (order?.items || items).map((item) => ({ name: item.productName || item.name, qty: item.quantity || item.qty, price: item.unitPrice || item.price })),
            total: order?.total || grandTotal,
            status: "confirmed",
            paymentMethod: result.method || selectedMethod,
            paymentStatus: "paid",
            address: [form.neighborhood, form.city].filter(Boolean).join(", "),
            note: form.instructions || "",
            date: new Date().toISOString(),
            email: form.email || "",
            slot: form.slot,
            isGift: form.isGift,
            giftName: form.giftName || "",
            giftWhatsapp: form.isGift ? fullGiftWhatsapp : "",
            coords: form.showMap ? coords : null,
            couponCode: appliedCoupon?.code || null,
            renewalReference: renewalCheck?.eligible ? form.renewalReference.trim().toUpperCase() : null,
            discount,
            deliveryFee,
            feeAmount,
          });
          if (isRenewalCheckout) clearDirectCheckout(); else clearCart();
          setStep(2);
        }
        if (["FAILED", "REFUNDED"].includes(result.status)) setPaymentError("Le paiement n’a pas été confirmé. Vous pouvez réessayer.");
      } catch {
        if (active) setPaymentState({ status: "VERIFYING" });
      }
      if (active) timer = setTimeout(pollStatus, 5000);
    };
    pollStatus();
    return () => { active = false; clearTimeout(timer); };
  }, [orderRef, paymentState.status]);

  const updateForm = (key, value) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const fullWhatsapp = `${form.dialCode}${form.whatsapp}`;
  const fullGiftWhatsapp = `${form.giftDialCode}${form.giftWhatsapp}`;

  // ── Calculs prix ──────────────────────────────────────────────────────────
  const subtotal = items.reduce(
    (total, item) =>
      total + (item.renewalOriginalPrice || item.price) * item.quantity,
    0,
  );
  const renewalDiscount = subtotal - items.reduce(
    (total, item) => total + item.price * item.quantity,
    0,
  );
  const discount = isRenewalCheckout
    ? renewalCheck?.eligible ? renewalDiscount : 0
    : getDiscountAmount();
  const afterCoupon = isRenewalCheckout ? subtotal - discount : getFinalPrice();

  const hasPhysicalProduct = items.some((item) => item.category !== "abonnements");
  const deliveryZone = hasPhysicalProduct ? getZoneByCity(form.city) : null;
  const deliveryFee = deliveryZone ? deliveryZone.fee : 0;
  const deliveryDelay = deliveryZone ? deliveryZone.delay : null;

  const baseTotal = afterCoupon + deliveryFee;
  const feeRate = (paymentFeePercent || 0) / 100;
  const feeAmount = Math.ceil(baseTotal * feeRate);
  const grandTotal = baseTotal + feeAmount; // affiché au client

  const step1Valid = isRenewalCheckout
    ? !!renewalCheck?.eligible && form.email.trim().includes("@")
    : form.firstName.trim() &&
      form.whatsapp.replace(/\D/g, "").length >= 8 &&
      form.email.trim().includes("@") &&
      (hasPhysicalProduct ? !!form.city : true);

  const DialCodeSelect = ({ value, onChange }) => (
    <div className="relative flex-shrink-0">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="appearance-none bg-black/[0.03] text-apple-black text-[13px] rounded-2xl pl-3 pr-7 py-3 border border-black/[0.07] focus:outline-none focus:border-black/20 transition-all duration-200 cursor-pointer h-full"
      >
        {countryCodes.map((c) => (
          <option key={c.code} value={c.code}>
            {c.flag} {c.code}
          </option>
        ))}
      </select>
      <ChevronDown className="absolute right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 text-apple-mid pointer-events-none" />
    </div>
  );

  // ── Crée la commande puis démarre le moyen choisi côté serveur ────────────
  const verifyRenewal = async () => {
    const reference = form.renewalReference.trim().toUpperCase();
    if (!reference) return;
    setCheckingRenewal(true);
    setRenewalCheck(null);
    try {
      const result = await ordersApi.checkRenewalEligibility(reference);
      setRenewalCheck(result);
    } catch {
      setRenewalCheck({ eligible: false, message: "Vérification impossible. Vérifiez la référence et réessayez." });
    } finally {
      setCheckingRenewal(false);
    }
  };

  const handlePayment = async () => {
    if (!selectedMethod) {
      setPaymentError("Aucun moyen de paiement n’est disponible pour le moment.");
      return;
    }

    if (submittingRef.current) return; // double-clic ignoré
    submittingRef.current = true;
    setIsSubmittingOrder(true);
    setPaymentError("");

    // Crée l'ordre en statut PENDING avant le paiement pour que le webhook
    // FedaPay puisse le retrouver et le confirmer après vérification serveur.
    if (!orderSentRef.current) {
      const orderData = {
        guestName: renewalCheck?.customerName || form.firstName,
        guestWhatsapp: isRenewalCheckout ? renewalCheck?.customerWhatsapp || fullWhatsapp : fullWhatsapp,
        guestEmail: form.email || null,
        city: hasPhysicalProduct ? form.city : null,
        neighborhood: hasPhysicalProduct ? form.neighborhood || null : null,
        instructions: hasPhysicalProduct ? form.instructions || null : null,
        deliverySlot: hasPhysicalProduct ? form.slot : null,
        deliveryLat: hasPhysicalProduct && form.showMap ? coords.lat : null,
        deliveryLng: hasPhysicalProduct && form.showMap ? coords.lng : null,
        isGift: form.isGift,
        giftName: form.giftName || null,
        giftWhatsapp: form.isGift ? fullGiftWhatsapp : null,
        subtotal,
        discount,
        deliveryFee,
        feeAmount,
        total: grandTotal,
        couponCode: appliedCoupon?.code || null,
        renewalReference: isRenewalCheckout && renewalCheck?.eligible
          ? form.renewalReference.trim().toUpperCase()
          : null,
        items: items.map((item) => ({
          productSlug: item.slug || String(item.id),
          productName: item.name,
          quantity: item.quantity,
          unitPrice: item.renewalOriginalPrice || item.price,
          totalPrice: (item.renewalOriginalPrice || item.price) * item.quantity,
          variants: item.selectedVariants || [],
        })),
      };
      try {
        const cree = await ordersApi.create(orderData);
        const reference = cree?.order?.reference;
        // Sans référence, le webhook ne saurait pas quelle commande confirmer :
        // mieux vaut ne pas ouvrir le widget de paiement du tout.
        if (!reference) {
          alert("La commande n'a pas pu être enregistrée. Veuillez réessayer.");
          submittingRef.current = false;
          setIsSubmittingOrder(false);
          return;
        }
        refCommandeRef.current = reference;
        setOrderRef(reference);
        orderSentRef.current = true;
      } catch (err) {
        console.error("❌ Erreur création commande", err.message);
        // Le serveur renvoie des messages actionnables (« Choix requis :
        // Couleur », « Le prix de X a changé, veuillez rafraîchir la page »,
        // « Stock insuffisant pour X ») — les afficher tels quels plutôt que
        // de suggérer de réessayer, un conseil qui ne résoudra jamais ces cas.
        const serverMessage = err?.data?.error;
        alert(
          serverMessage ||
            "Erreur lors de la création de la commande. Veuillez réessayer.",
        );
        submittingRef.current = false;
        setIsSubmittingOrder(false);
        return;
      }
    }

    try {
      const result = await paymentsApi.startCheckout(refCommandeRef.current, selectedMethod);
      setPaymentState(result);
      if (result.checkoutUrl) {
        window.location.assign(result.checkoutUrl);
        return;
      }
      if (["FAILED", "REFUNDED"].includes(result.status)) {
        setPaymentError("Le paiement n’a pas été confirmé. Vous pouvez réessayer.");
      }
    } catch (err) {
      setPaymentError(err?.data?.error || "Impossible de démarrer le paiement. Réessayez.");
    } finally {
      submittingRef.current = false;
      setIsSubmittingOrder(false);
    }
  };

  if (items.length === 0 && step !== 2) {
    return (
      <div className="max-w-7xl mx-auto px-5 py-24 text-center">
        <div className="w-16 h-16 rounded-3xl bg-black/[0.04] flex items-center justify-center mx-auto mb-5">
          <ShoppingBag className="w-7 h-7 text-apple-mid" strokeWidth={1.5} />
        </div>
        <h1 className="font-display font-black text-2xl text-apple-black mb-2 tracking-tight">
          {isRenewalCheckout ? "Offre de réabonnement introuvable" : "Votre panier est vide"}
        </h1>
        <p className="text-apple-mid text-[14px] mb-8">
          {isRenewalCheckout
            ? "Retournez à l’abonnement choisi pour démarrer votre réabonnement."
            : "Ajoutez des produits avant de passer commande"}
        </p>
        <Link
          href="/catalogue"
          className="inline-flex items-center gap-2 btn-dark text-sm px-7 py-3.5"
        >
          Découvrir les produits <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="max-w-5xl mx-auto px-5 py-10">
        {/* Indicateur étapes */}
        <div className="flex items-center justify-center gap-0 mb-12">
          {steps.map((s, i) => (
            <div key={s.id} className="flex items-center">
              <div className="flex flex-col items-center">
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center text-[13px] font-bold transition-all duration-300 ${
                    step > s.id
                      ? "bg-green-500 text-white"
                      : step === s.id
                        ? "bg-apple-black text-white shadow-premium"
                        : "bg-black/[0.06] text-apple-mid"
                  }`}
                >
                  {step > s.id ? <Check className="w-4 h-4" /> : s.id}
                </div>
                <span
                  className={`text-[11px] mt-1.5 font-medium tracking-tight ${step === s.id ? "text-apple-black" : "text-apple-mid"}`}
                >
                  {s.label}
                </span>
              </div>
              {i < steps.length - 1 && (
                <div
                  className={`w-16 md:w-24 h-px mx-3 mb-5 transition-all duration-500 ${step > s.id ? "bg-green-500" : "bg-black/[0.08]"}`}
                />
              )}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
          <div className="lg:col-span-3 space-y-5">
            {/* ═══════ ÉTAPE 1 ═══════ */}
            {step === 1 && (
              <>
                <div>
                  <p className="text-[11px] font-semibold text-apple-mid uppercase tracking-widest mb-1">
                    Étape 1
                  </p>
                  <h2 className="font-display font-black text-2xl text-apple-black tracking-tight">
                    Vos informations
                  </h2>
                </div>

                <div className="glass-card rounded-3xl p-5 space-y-4">
                  <p className="text-[12px] font-semibold text-apple-mid uppercase tracking-widest">
                    Contact
                  </p>
                  {!isRenewalCheckout && (
                    <Field label="Nom complet" required>
                      <input
                        value={form.firstName}
                        onChange={(e) => updateForm("firstName", e.target.value)}
                        placeholder="Jean Kouassi"
                        className={inputClass}
                      />
                    </Field>
                  )}
                  {isRenewalCheckout && (
                    <Field label="Numéro de votre commande précédente" hint="Ex. MTECH-2026-…">
                      <div className="flex gap-2">
                        <input
                          value={form.renewalReference}
                          onChange={(e) => {
                            updateForm("renewalReference", e.target.value.toUpperCase());
                            setRenewalCheck(null);
                          }}
                          placeholder="MTECH-2026-XXXXX"
                          className={inputClass}
                          autoCapitalize="characters"
                        />
                        <button
                          type="button"
                          onClick={verifyRenewal}
                          disabled={!form.renewalReference.trim() || checkingRenewal}
                          className="px-4 rounded-2xl bg-black text-white text-sm disabled:opacity-40"
                        >
                          {checkingRenewal ? "Vérification…" : "Vérifier"}
                        </button>
                      </div>
                      {renewalCheck && (
                        <p className={`mt-2 text-sm ${renewalCheck.eligible ? "text-green-600" : "text-apple-mid"}`}>
                          {renewalCheck.eligible
                            ? `Bienvenue à nouveau parmi nous, ${renewalCheck.customerName} !`
                            : renewalCheck.message}
                        </p>
                      )}
                    </Field>
                  )}
                  {!isRenewalCheckout && (
                    <Field label="Numéro WhatsApp" required hint="— sans le 01 si votre numéro n’en dispose pas">
                      <div className="flex gap-2">
                        <DialCodeSelect
                          value={form.dialCode}
                          onChange={(v) => updateForm("dialCode", v)}
                        />
                        <input
                          value={form.whatsapp}
                          onChange={(e) =>
                            updateForm(
                              "whatsapp",
                              e.target.value.replace(/\D/g, ""),
                            )
                          }
                          placeholder="97 00 00 00"
                          type="tel"
                          className={`${inputClass} flex-1`}
                        />
                      </div>
                      {form.whatsapp && (
                        <p className="text-[11px] text-apple-mid mt-1.5 px-1">
                          📱 Numéro complet :{" "}
                          <span className="font-mono font-medium text-apple-black">
                            {fullWhatsapp}
                          </span>
                        </p>
                      )}
                    </Field>
                  )}
                  <Field
                    label="Email"
                    required
                    hint="— pour recevoir votre reçu"
                  >
                    <input
                      value={form.email}
                      onChange={(e) => updateForm("email", e.target.value)}
                      placeholder="jean@email.com"
                      type="email"
                      required
                      className={inputClass}
                    />
                  </Field>
                </div>

                {hasPhysicalProduct && (
                <div className="glass-card rounded-3xl p-5 space-y-4">
                  <p className="text-[12px] font-semibold text-apple-mid uppercase tracking-widest">
                    Livraison
                  </p>
                  <Field label="Ville" required>
                    <div className="relative">
                      <select
                        value={form.city}
                        onChange={(e) => updateForm("city", e.target.value)}
                        className={`${inputClass} appearance-none pr-10`}
                      >
                        <option value="">Choisir une ville</option>
                        {activeCities.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-apple-mid pointer-events-none" />
                    </div>
                    {form.city && deliveryZone && (
                      <div className="flex items-center gap-2 mt-2 px-1">
                        <Check
                          className="w-3.5 h-3.5 text-green-500 flex-shrink-0"
                          strokeWidth={2.5}
                        />
                        <span className="text-green-600 text-[12px] font-medium">
                          Livraison disponible — {formatPrice(deliveryFee)}
                          {deliveryDelay ? ` · ${deliveryDelay}` : ""}
                        </span>
                      </div>
                    )}
                    {form.city && !deliveryZone && (
                      <p className="text-cta text-[12px] mt-2 px-1">
                        ⚠ Livraison non disponible dans cette ville
                      </p>
                    )}
                  </Field>

                  <Field label="Créneau de livraison">
                    <div className="grid grid-cols-3 gap-2">
                      {slots.map((slot) => (
                        <button
                          key={slot}
                          onClick={() => updateForm("slot", slot)}
                          className={`py-2.5 px-3 rounded-2xl text-[12px] font-medium text-center transition-all duration-200 ${
                            form.slot === slot
                              ? "bg-apple-black text-white"
                              : "bg-black/[0.04] text-apple-mid hover:bg-black/[0.07]"
                          }`}
                        >
                          {slot.split(" ")[0]}
                          <br />
                          <span className="text-[10px] opacity-70">
                            {slot.match(/\(([^)]+)\)/)?.[1]}
                          </span>
                        </button>
                      ))}
                    </div>
                  </Field>

                  <button
                    onClick={() => updateForm("showAddress", !form.showAddress)}
                    className="w-full flex items-center justify-between py-3 px-4 rounded-2xl bg-black/[0.03] hover:bg-black/[0.05] transition-all duration-200"
                  >
                    <div className="flex items-center gap-2.5">
                      <Truck
                        className="w-4 h-4 text-apple-mid"
                        strokeWidth={1.6}
                      />
                      <span className="text-[13px] font-medium text-apple-black">
                        Préciser une adresse de livraison
                      </span>
                    </div>
                    <div
                      className={`w-9 h-5 rounded-full transition-colors duration-200 relative flex-shrink-0 ${form.showAddress ? "bg-apple-black" : "bg-black/[0.15]"}`}
                    >
                      <div
                        className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-200 ${form.showAddress ? "translate-x-4" : "translate-x-0.5"}`}
                      />
                    </div>
                  </button>

                  {form.showAddress && (
                    <div className="space-y-3 animate-slide-down">
                      <Field label="Quartier">
                        <input
                          value={form.neighborhood}
                          onChange={(e) =>
                            updateForm("neighborhood", e.target.value)
                          }
                          placeholder="Akpakpa, Cadjehoun..."
                          className={inputClass}
                        />
                      </Field>
                      <Field label="Instructions" hint="— optionnel">
                        <input
                          value={form.instructions}
                          onChange={(e) =>
                            updateForm("instructions", e.target.value)
                          }
                          placeholder="Maison bleue, portail rouge..."
                          className={inputClass}
                        />
                      </Field>
                      <button
                        onClick={() => updateForm("showMap", !form.showMap)}
                        className="w-full flex items-center justify-between py-3 px-4 rounded-2xl bg-black/[0.03] hover:bg-black/[0.05] transition-all duration-200"
                      >
                        <div className="flex items-center gap-2.5">
                          <MapPin
                            className="w-4 h-4 text-apple-mid"
                            strokeWidth={1.6}
                          />
                          <span className="text-[13px] font-medium text-apple-black">
                            Épingler ma position GPS
                          </span>
                        </div>
                        <div
                          className={`w-9 h-5 rounded-full transition-colors duration-200 relative flex-shrink-0 ${form.showMap ? "bg-apple-black" : "bg-black/[0.15]"}`}
                        >
                          <div
                            className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-200 ${form.showMap ? "translate-x-4" : "translate-x-0.5"}`}
                          />
                        </div>
                      </button>
                      {form.showMap && (
                        <div className="animate-slide-down">
                          <div className="rounded-2xl overflow-hidden h-56 border border-black/[0.07]">
                            <MapPicker
                              coords={coords}
                              onCoordsChange={setCoords}
                            />
                          </div>
                          <p className="text-[11px] text-apple-mid mt-1.5">
                            📍 {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
                )}

                {!isRenewalCheckout && <button
                  onClick={() => updateForm("isGift", !form.isGift)}
                  className="w-full glass-card rounded-3xl p-4 flex items-center justify-between hover:shadow-premium-sm transition-all duration-200"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-2xl bg-black/[0.04] flex items-center justify-center">
                      <Gift
                        className="w-4 h-4 text-apple-mid"
                        strokeWidth={1.6}
                      />
                    </div>
                    <div className="text-left">
                      <p className="text-[13px] font-semibold text-apple-black">
                        C&apos;est un cadeau
                      </p>
                      <p className="text-[11px] text-apple-mid">
                        Livrer à une autre personne
                      </p>
                    </div>
                  </div>
                  <div
                    className={`w-9 h-5 rounded-full transition-colors duration-200 relative flex-shrink-0 ${form.isGift ? "bg-apple-black" : "bg-black/[0.15]"}`}
                  >
                    <div
                      className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform duration-200 ${form.isGift ? "translate-x-4" : "translate-x-0.5"}`}
                    />
                  </div>
                </button>}

                {!isRenewalCheckout && form.isGift && (
                  <div className="glass-card rounded-3xl p-5 space-y-4 animate-slide-down border border-black/[0.06]">
                    <p className="text-[12px] font-semibold text-apple-mid uppercase tracking-widest">
                      Destinataire
                    </p>
                    <Field label="Nom du destinataire">
                      <input
                        value={form.giftName}
                        onChange={(e) => updateForm("giftName", e.target.value)}
                        placeholder="Marie Adjovi"
                        className={inputClass}
                      />
                    </Field>
                    <Field label="WhatsApp du destinataire">
                      <div className="flex gap-2">
                        <DialCodeSelect
                          value={form.giftDialCode}
                          onChange={(v) => updateForm("giftDialCode", v)}
                        />
                        <input
                          value={form.giftWhatsapp}
                          onChange={(e) =>
                            updateForm(
                              "giftWhatsapp",
                              e.target.value.replace(/\D/g, ""),
                            )
                          }
                          placeholder="95 00 00 00"
                          type="tel"
                          className={`${inputClass} flex-1`}
                        />
                      </div>
                      {form.giftWhatsapp && (
                        <p className="text-[11px] text-apple-mid mt-1.5 px-1">
                          Numéro complet :{" "}
                          <span className="font-mono font-medium text-apple-black">
                            {fullGiftWhatsapp}
                          </span>
                        </p>
                      )}
                    </Field>
                  </div>
                )}

                <section className="rounded-3xl bg-[#101310] p-5 text-white shadow-[0_16px_40px_rgba(0,0,0,0.16)]">
                  <div className="mb-4 flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-[15px] font-semibold">Choisissez votre moyen de paiement</h2>
                      <p className="mt-1 text-[11px] leading-relaxed text-white/60">Vous ne serez débité qu’après confirmation du paiement.</p>
                    </div>
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                  </div>
                  {paymentMethods.length ? (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {paymentMethods.map((method) => {
                        const Icon = method.kind === "hosted_card" ? CreditCard : Smartphone;
                        const selected = selectedMethod === method.id;
                        return (
                          <button
                            key={method.id}
                            type="button"
                            onClick={() => setSelectedMethod(method.id)}
                            aria-pressed={selected}
                            className={`flex min-h-[60px] items-center gap-2 rounded-2xl border px-3 py-2.5 text-left transition-colors ${selected ? "border-emerald-300 bg-emerald-400/15" : "border-white/15 bg-white/[0.04] hover:bg-white/[0.09]"}`}
                          >
                            <Icon className={`h-4 w-4 shrink-0 ${selected ? "text-emerald-300" : "text-white/70"}`} aria-hidden="true" />
                            <span className="text-[11px] font-medium leading-tight">{method.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="rounded-2xl border border-amber-200/20 bg-amber-100/5 px-3 py-2.5 text-[12px] text-amber-100/80">Aucun moyen de paiement n’est encore activé. Réessayez plus tard.</p>
                  )}
                  {paymentError && <p role="alert" className="mt-3 text-[12px] text-rose-200">{paymentError}</p>}
                  {["PENDING", "VERIFYING"].includes(paymentState.status) && (
                    <p className="mt-3 rounded-2xl bg-white/[0.06] px-3 py-2.5 text-[12px] text-white/80" aria-live="polite">
                      {paymentState.status === "VERIFYING" ? "Nous vérifions votre paiement…" : "Demande envoyée. Confirmez le paiement sur votre téléphone ou dans la page sécurisée ouverte."}
                    </p>
                  )}
                  <p className="mt-4 flex items-center justify-center gap-1.5 text-[10px] text-white/50"><Lock className="h-3 w-3" aria-hidden="true" /> Paiement sécurisé et chiffré</p>
                </section>

                <button
                  onClick={handlePayment}
                  disabled={!step1Valid || !selectedMethod || isSubmittingOrder || ["PENDING", "VERIFYING"].includes(paymentState.status) || (isRenewalCheckout && !renewalCheck?.eligible)}
                  className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl text-[14px] font-semibold transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{
                    background: step1Valid
                      ? "rgba(29,29,31,0.92)"
                      : "rgba(0,0,0,0.06)",
                    color: step1Valid ? "#FFFFFF" : "#6E6E73",
                    backdropFilter: "blur(16px)",
                    border: "1px solid rgba(255,255,255,0.07)",
                    boxShadow: step1Valid
                      ? "0 2px 14px rgba(0,0,0,0.22)"
                      : "none",
                  }}
                >
                  {isSubmittingOrder ? "Préparation du paiement…" : ["PENDING", "VERIFYING"].includes(paymentState.status) ? "Vérification en cours…" : <>Payer {formatPrice(grandTotal)} <ArrowRight className="w-4 h-4" /></>}
                </button>
              </>
            )}

            {/* ═══════ CONFIRMATION ═══════ */}
            {step === 2 && (
              <main className="fixed inset-0 z-40 overflow-hidden bg-white text-black">
                <div className="absolute inset-x-0 top-[12%] flex justify-center" aria-hidden="true">
                  <span className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-black/[0.025] shadow-[0_0_0_14px_rgba(0,0,0,0.02)]">
                    <span className="flex h-12 w-12 items-center justify-center rounded-[15px] bg-black shadow-[0_8px_22px_rgba(0,0,0,0.2)]">
                      <Check className="h-7 w-7 text-white" strokeWidth={3} />
                    </span>
                  </span>
                </div>
                <section className="absolute inset-x-0 top-[21%] px-5 text-center">
                  <h1 className="font-display text-[28px] font-bold leading-tight tracking-tight text-black">
                    Commande confirmée !
                  </h1>
                  <p className="mx-auto mt-2 max-w-[350px] text-[15px] leading-[1.4] text-black/60">
                    Merci {renewalCheck?.customerName || form.firstName.trim()} — vous recevrez une confirmation par e-mail et WhatsApp.
                  </p>
                </section>
                <div className="absolute left-1/2 top-[35%] aspect-[9/4] w-full max-w-[720px] -translate-x-1/2 overflow-hidden">
                  <video
                    ref={confirmationVideoRef}
                    src="/confirmation-screen-reference.MP4"
                    autoPlay
                    muted
                    loop
                    playsInline
                    preload="auto"
                    className="h-full w-full object-cover object-[center_54%]"
                    aria-label="Animation de confirmation"
                  />
                </div>
                <section className="absolute left-1/2 top-[70%] flex min-h-[60px] w-[80vw] max-w-[420px] -translate-x-1/2 items-center gap-4 rounded-[22px] border border-[#eeeeee] bg-white px-4 py-3 text-left shadow-[0_8px_22px_rgba(0,0,0,0.05)]">
                  <Clipboard className="h-10 w-10 shrink-0 text-[#4a4a4a]" strokeWidth={1.8} aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-[8px] font-semibold uppercase tracking-[0.13em] text-black/60">
                      Référence de commande
                    </p>
                    <p className="mt-0.5 break-all text-[16px] font-bold tracking-tight text-black">
                      {orderRef}
                    </p>
                  </div>
                </section>
              </main>
            )}
          </div>

          {/* ── Récapitulatif sticky ─────────────────────────────────────── */}
          {step !== 2 && (
            <div className="lg:col-span-2">
              <div className="glass-card rounded-3xl p-5 sticky top-24 space-y-4">
                <p className="text-[12px] font-semibold text-apple-mid uppercase tracking-widest">
                  Commande
                </p>
                <div className="space-y-3 max-h-52 overflow-y-auto">
                  {items.map((item) => (
                    <div key={item.id} className="flex justify-between gap-3 items-start">
                      <div className="flex-1 min-w-0">
                        <span className="text-apple-mid text-[13px] block truncate">
                          {item.name}
                        </span>
                        {item.selectedVariants?.filter((v) => v.value !== "Non choisi").length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-0.5">
                            {item.selectedVariants.filter((v) => v.value !== "Non choisi").map((v) => (
                              <span
                                key={v.typeName}
                                className="text-[10px] bg-black/[0.05] text-apple-mid px-1.5 py-0.5 rounded-full"
                              >
                                {v.typeName}: {v.value}
                              </span>
                            ))}
                          </div>
                        )}
                        <span className="text-apple-mid/60 text-[13px]">
                          {" "}
                          × {item.quantity}
                        </span>
                      </div>
                      <span className="text-right flex-shrink-0">
                        {item.renewalOriginalPrice > item.price && (
                          <span className="block text-[11px] text-apple-mid line-through">
                            {formatPrice(item.renewalOriginalPrice * item.quantity)}
                          </span>
                        )}
                        <span className="font-semibold text-apple-black text-[13px]">
                          {formatPrice(item.price * item.quantity)}
                        </span>
                        {item.renewalOriginalPrice > item.price && (
                          <span className="block text-[10px] font-semibold text-green-600">
                            Remise réabonnement -10%
                          </span>
                        )}
                      </span>
                    </div>
                  ))}
                </div>

                {!isRenewalCheckout && (!appliedCoupon ? (
                  <Link
                    href="/panier"
                    className="flex items-center gap-2 py-2.5 px-3.5 rounded-2xl text-[12px] text-apple-mid hover:text-apple-black transition-colors duration-200"
                    style={{
                      background: "rgba(0,0,0,0.03)",
                      border: "1px solid rgba(0,0,0,0.05)",
                    }}
                  >
                    <Tag
                      className="w-3.5 h-3.5 flex-shrink-0"
                      strokeWidth={1.6}
                    />
                    Code promo ? Appliquer dans le panier
                  </Link>
                ) : (
                  <div
                    className="flex items-center gap-2 py-2.5 px-3.5 rounded-2xl"
                    style={{
                      background: "rgba(52,199,89,0.08)",
                      border: "1px solid rgba(52,199,89,0.18)",
                    }}
                  >
                    <Tag className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
                    <p className="text-green-700 text-[12px] font-semibold">
                      {appliedCoupon.code} appliqué
                    </p>
                  </div>
                ))}

                <div className="border-t border-black/[0.06] pt-4 space-y-2">
                  <div className="flex justify-between text-[13px] text-apple-mid">
                    <span>{isRenewalCheckout ? "Prix initial" : "Articles"}</span>
                    <span>{formatPrice(subtotal)}</span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-[13px] text-green-600 font-medium">
                      <span>Réduction</span>
                      <span>-{formatPrice(discount)}</span>
                    </div>
                  )}
                  {hasPhysicalProduct && (
                    <div className="flex justify-between text-[13px] text-apple-mid">
                      <span>Livraison</span>
                      <span
                        className={`font-medium ${!form.city ? "text-apple-mid" : deliveryFee > 0 ? "text-apple-black" : "text-green-600"}`}
                      >
                        {!form.city
                          ? "—"
                          : deliveryFee > 0
                            ? formatPrice(deliveryFee)
                            : "Gratuite"}
                      </span>
                    </div>
                  )}
                  {feeAmount > 0 && (
                    <>
                      <div className="flex justify-between text-[13px] text-apple-mid">
                        <span className="flex items-center gap-1">
                          Frais de paiement
                          <span className="text-[10px] bg-black/[0.05] px-1.5 py-0.5 rounded-full">
                            {paymentFeePercent}%
                          </span>
                        </span>
                        <span>{formatPrice(feeAmount)}</span>
                      </div>
                      <p className="text-[11px] text-blue-600 leading-relaxed px-1">
                        Les frais de paiement sont ajoutés par notre intégrateur. Vous ne paierez pas plus que le montant total affiché.
                      </p>
                    </>
                  )}
                  <div className="flex justify-between font-display font-black text-[17px] text-apple-black pt-1 border-t border-black/[0.06]">
                    <span>Total</span>
                    <span>{formatPrice(grandTotal)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
