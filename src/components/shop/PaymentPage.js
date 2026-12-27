"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowLeft, Check, ChevronDown, CreditCard, Lock, LoaderCircle, Smartphone } from "lucide-react";
import useCartStore from "@/store/cartStore";
import useOrderStore from "@/store/orderStore";
import { ordersApi, paymentsApi } from "@/lib/api";
import { formatPrice } from "@/lib/format";

const WAITING_STATES = ["PENDING", "VERIFYING"];
const BENIN_NETWORK_PREFIXES = {
  mtn_open: ["0142", "0146", "0150", "0151", "0152", "0153", "0154", "0156", "0157", "0159", "0161", "0162", "0166", "0167", "0169", "0190", "0191", "0196", "0197"],
  moov: ["0145", "0155", "0158", "0160", "0163", "0164", "0165", "0168", "0194", "0195", "0198", "0199"],
  sbin: ["0128", "0129", "0140", "0141", "0143", "0144", "0147", "0148", "0149", "0192", "0193"],
};
const TOGO_NETWORK_PREFIXES = {
  togocel: ["70", "71", "72", "73", "90", "91", "92", "93"],
  moov_tg: ["78", "79", "96", "97", "98", "99"],
};

function detectMobileMoneyMethod(countryCode, phone, methods) {
  const prefixes = countryCode === "BJ" ? BENIN_NETWORK_PREFIXES : countryCode === "TG" ? TOGO_NETWORK_PREFIXES : null;
  if (!prefixes) {
    const mobileMethods = methods.filter((method) => method.kind === "mobile_money");
    return mobileMethods.length === 1 ? mobileMethods[0] : null;
  }
  const prefixLength = countryCode === "BJ" ? 4 : 2;
  if (phone.length < prefixLength) return null;
  const prefix = phone.slice(0, prefixLength);
  const methodId = Object.entries(prefixes).find(([, assignedPrefixes]) => assignedPrefixes.includes(prefix))?.[0];
  return methods.find((method) => method.id === methodId) || null;
}
const BRAND_ASSETS = {
  mtn_open: "/images/payments/mtn.png",
  mtn_ci: "/images/payments/mtn.png",
  moov: "/images/payments/moov-africa-network.jpg",
  moov_tg: "/images/payments/moov-africa-network.jpg",
  sbin: "/images/payments/celtiis-network.jpg",
  togocel: "/images/payments/mixx-yas.jpg",
  airtel_ne: "/images/payments/airtel.jpg",
  free_sn: "/images/payments/free-money.jpg",
  wave: "/images/payments/wave.jpg",
};
const BRAND_STYLES = {
  mtn_open: { label: "MTN", style: "bg-[#ffcc00] text-[#173c8a]" },
  moov: { label: "Moov Africa", style: "bg-[#0875c9] text-white" },
  sbin: { label: "Celtiis", style: "bg-[#91e735] text-[#13220a]" },
  moov_tg: { label: "Moov Africa", style: "bg-[#0875c9] text-white" },
  togocel: { label: "Mixx", style: "bg-[#ec168c] text-white" },
  mtn_ci: { label: "MTN", style: "bg-[#ffcc00] text-[#173c8a]" },
  airtel_ne: { label: "Airtel", style: "bg-[#e3212d] text-white" },
  free_sn: { label: "Free", style: "bg-[#6541c1] text-white" },
};

function BrandMark({ method, compact = false }) {
  const asset = BRAND_ASSETS[method.id];
  if (method.kind === "mobile_money" && asset) {
    const width = compact ? 42 : 54;
    const height = compact ? 28 : 36;
    return <Image src={asset} width={width} height={height} alt={BRAND_STYLES[method.id]?.label || method.label} className={`aspect-[3/2] shrink-0 rounded-md bg-white object-contain ${compact ? "h-7 w-[42px]" : "h-9 w-[54px]"}`} />;
  }
  if (method.kind === "hosted_card") {
    return (
      <span className="flex shrink-0 items-center gap-1.5" aria-label="Visa et Mastercard">
        <Image src="/images/payments/visa.jpg" width={compact ? 44 : 56} height={compact ? 20 : 24} alt="Visa" className={`rounded-sm object-cover ${compact ? "h-5 w-11" : "h-6 w-14"}`} />
        <span className="relative flex h-6 w-9 items-center justify-center" role="img" aria-label="Mastercard">
          <span className="absolute left-0 h-5 w-5 rounded-full bg-[#eb001b]" />
          <span className="absolute right-0 h-5 w-5 rounded-full bg-[#f79e1b]/90" />
        </span>
      </span>
    );
  }
  const brand = BRAND_STYLES[method.id] || { label: method.label, style: "bg-white/10 text-white" };
  return (
        <span className={`inline-flex ${compact ? "min-h-[28px] min-w-10 px-1.5 text-[9px]" : "min-h-8 min-w-12 px-2 text-[10px]"} items-center justify-center rounded-md font-extrabold leading-none ${brand.style}`} aria-hidden="true">
      {brand.label}
    </span>
  );
}

export default function PaymentPage() {
  const router = useRouter();
  const clearCart = useCartStore((state) => state.clearCart);
  const clearDirectCheckout = useCartStore((state) => state.clearDirectCheckout);
  const addOrder = useOrderStore((state) => state.addOrder);
  const [orderRef, setOrderRef] = useState("");
  const [order, setOrder] = useState(null);
  const [countries, setCountries] = useState([]);
  const [methods, setMethods] = useState([]);
  const [countryCode, setCountryCode] = useState("BJ");
  const [selectedMethod, setSelectedMethod] = useState("");
  const [phone, setPhone] = useState("");
  const [paymentState, setPaymentState] = useState({ status: "IDLE" });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const confirmedOnce = useRef(false);
  const confirmationVideoRef = useRef(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("orderRef") || "";
    setOrderRef(ref);
  }, []);

  useEffect(() => {
    if (!orderRef) {
      setLoading(false);
      return;
    }
    let active = true;
    Promise.all([ordersApi.getByRef(orderRef), paymentsApi.getMethods(), paymentsApi.getCheckoutStatus(orderRef)])
      .then(([orderResult, methodResult, statusResult]) => {
        if (!active) return;
        setOrder(orderResult.order);
        const availableCountries = methodResult.countries || [];
        const availablePaymentMethods = methodResult.methods || [];
        setCountries(availableCountries);
        setMethods(availablePaymentMethods);
        setPaymentState(statusResult);
        const firstCountry = availableCountries[0];
        const firstMethod = availablePaymentMethods.find((method) => method.kind === "mobile_money") || availablePaymentMethods[0];
        if (firstCountry) setCountryCode(firstCountry.code);
        if (firstMethod) setSelectedMethod(firstMethod.id);

        const whatsapp = String(orderResult.order?.guestWhatsapp || "").replace(/[^\d+]/g, "");
        const matchedCountry = [...availableCountries]
          .sort((a, b) => String(b.dialCode || "").replace(/\D/g, "").length - String(a.dialCode || "").replace(/\D/g, "").length)
          .find((country) => {
            const dialDigits = String(country.dialCode || "").replace(/\D/g, "");
            return dialDigits && whatsapp.replace(/\D/g, "").startsWith(dialDigits);
          });
        if (matchedCountry) {
          const dialDigits = String(matchedCountry.dialCode || "").replace(/\D/g, "");
          let nationalPhone = whatsapp.replace(/\D/g, "").slice(dialDigits.length);
          if (matchedCountry.phoneLength) nationalPhone = nationalPhone.slice(-matchedCountry.phoneLength);
          setCountryCode(matchedCountry.code);
          setPhone(nationalPhone);

          const countryMobileMethods = availablePaymentMethods.filter(
            (method) => method.kind === "mobile_money" && method.country === matchedCountry.code,
          );
          const detectedMethod = detectMobileMoneyMethod(matchedCountry.code, nationalPhone, countryMobileMethods);
          if (detectedMethod) setSelectedMethod(detectedMethod.id);
        }
      })
      .catch((err) => {
        if (active) setError(err?.data?.error || "Impossible de charger cette commande.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [orderRef]);

  const selectedCountry = countries.find((country) => country.code === countryCode) || countries[0];
  const availableMethods = useMemo(
    () => methods.filter((method) => (order?.paymentMode !== "delivery" && method.kind === "hosted_card") || method.country === countryCode),
    [methods, countryCode, order?.paymentMode],
  );
  const mobileMoneyMethods = availableMethods.filter((method) => method.kind === "mobile_money");
  const cardMethod = availableMethods.find((method) => method.kind === "hosted_card");
  const selectedMethodDetails = availableMethods.find((method) => method.id === selectedMethod);
  const normalizedPhone = phone.replace(/\D/g, "");
  const phoneValid = Boolean(selectedCountry && normalizedPhone.length === selectedCountry.phoneLength);
  const busy = WAITING_STATES.includes(paymentState.status);

  const handleConfirmedOrder = useCallback(async () => {
    if (confirmedOnce.current) return;
    confirmedOnce.current = true;
    const detail = await ordersApi.getByRef(orderRef).catch(() => null);
    const confirmedOrder = detail?.order || order;
    if (confirmedOrder?.paymentMode === "delivery") {
      clearCart();
      clearDirectCheckout();
      return;
    }
    addOrder({
      id: orderRef,
      client: { name: confirmedOrder?.guestName || "Client" },
      items: (confirmedOrder?.items || []).map((item) => ({
        name: item.productName || item.name,
        qty: item.quantity || item.qty,
        price: item.unitPrice || item.price,
      })),
      total: confirmedOrder?.total || order?.total || 0,
      status: "confirmed",
      paymentMethod: selectedMethod,
      paymentStatus: "paid",
    });
    clearCart();
    clearDirectCheckout();
  }, [addOrder, clearCart, clearDirectCheckout, order, orderRef, selectedMethod]);

  useEffect(() => {
    if (paymentState.status !== "CONFIRMED" && paymentState.status !== "DELIVERY_CONFIRMED") return;
    handleConfirmedOrder();

    const video = confirmationVideoRef.current;
    if (!video) return;
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "");
    let retryTimer;
    let playAttempts = 0;
    const playVideo = () => {
      if (!video.isConnected || document.visibilityState === "hidden" || !video.paused) return;
      const playback = video.play();
      if (playback && typeof playback.catch === "function") {
        playback.catch(() => {
          if (playAttempts >= 6) return;
          playAttempts += 1;
          retryTimer = window.setTimeout(playVideo, 500);
        });
      }
    };
    const resumeWhenVisible = () => {
      if (document.visibilityState === "visible") playVideo();
    };
    video.load();
    window.requestAnimationFrame(playVideo);
    video.addEventListener("loadedmetadata", playVideo);
    video.addEventListener("loadeddata", playVideo);
    video.addEventListener("canplay", playVideo);
    video.addEventListener("canplaythrough", playVideo);
    video.addEventListener("pause", playVideo);
    document.addEventListener("visibilitychange", resumeWhenVisible);
    window.addEventListener("pageshow", playVideo);
    return () => {
      window.clearTimeout(retryTimer);
      video.removeEventListener("loadedmetadata", playVideo);
      video.removeEventListener("loadeddata", playVideo);
      video.removeEventListener("canplay", playVideo);
      video.removeEventListener("canplaythrough", playVideo);
      video.removeEventListener("pause", playVideo);
      document.removeEventListener("visibilitychange", resumeWhenVisible);
      window.removeEventListener("pageshow", playVideo);
    };
  }, [handleConfirmedOrder, paymentState.status]);

  useEffect(() => {
    if (!orderRef || !busy) return;
    let active = true;
    let timer;
    const check = async () => {
      try {
        const status = await paymentsApi.getCheckoutStatus(orderRef);
        if (!active) return;
        setPaymentState(status);
        if (status.status === "CONFIRMED" || status.status === "DELIVERY_CONFIRMED") await handleConfirmedOrder();
        if (status.status === "FAILED") setError("Le paiement n’a pas abouti. Vérifiez le numéro puis réessayez.");
        if (status.status === "REFUNDED") setError("Ce paiement a été remboursé.");
      } catch {
        if (active) setPaymentState({ status: "VERIFYING" });
      }
      if (active) timer = setTimeout(check, 5000);
    };
    check();
    return () => { active = false; clearTimeout(timer); };
  }, [busy, handleConfirmedOrder, orderRef]);

  useEffect(() => {
    if (!selectedMethodDetails) {
      setSelectedMethod(availableMethods[0]?.id || "");
    }
  }, [availableMethods, selectedMethodDetails]);


  const startPayment = async () => {
    if (selectedMethodDetails?.kind === "hosted_card") {
      setError("Le service de paiement par carte est indisponible en ce moment.");
      return;
    }
    if (!orderRef || !selectedCountry || !selectedMethodDetails || !phoneValid || submitting || busy) return;
    setSubmitting(true);
    setError("");
    try {
      const result = await paymentsApi.startCheckout(orderRef, selectedMethod, countryCode, normalizedPhone);
      setPaymentState(result);
      if (result.checkoutUrl) window.location.assign(result.checkoutUrl);
      else if (result.status === "FAILED") setError("Le paiement n’a pas abouti. Vérifiez le numéro puis réessayez.");
    } catch (err) {
      setError(err?.data?.error || "Impossible de démarrer le paiement. Vérifiez les informations puis réessayez.");
      const status = await paymentsApi.getCheckoutStatus(orderRef).catch(() => null);
      if (status && WAITING_STATES.includes(status.status)) setPaymentState(status);
    } finally {
      setSubmitting(false);
    }
  };


  if (loading) {
    return <main className="flex min-h-screen items-center justify-center bg-white pt-16 text-neutral-950"><LoaderCircle className="h-6 w-6 animate-spin text-emerald-700" aria-label="Chargement" /></main>;
  }

  if (paymentState.status === "DELIVERY_CONFIRMED") {
    const productNames = (order?.items || []).map((item) => `${item.productName || item.name}${(item.quantity || 1) > 1 ? ` × ${item.quantity}` : ""}`).join(", ");
    return (
      <main className="fixed inset-x-0 top-16 z-40 flex h-[calc(100dvh-4rem)] flex-col items-center justify-center gap-3 overflow-hidden bg-white px-4 py-2 text-neutral-950 sm:gap-4 sm:px-6">
        <section className="z-10 w-full shrink-0 px-4 text-center sm:px-6">
          <span className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
            <Check className="h-6 w-6" strokeWidth={2.5} aria-hidden="true" />
          </span>
          <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">Réservation confirmée</h1>
          <p className="mx-auto mt-1 max-w-xl text-xs font-bold leading-5 text-neutral-700 sm:text-sm">
            Acompte de 125 FCFA confirmé pour {productNames || "votre produit"}. Le solde sera réglé à la livraison.
          </p>
        </section>
        <video
          ref={confirmationVideoRef}
          src="/confirmation-screen-reference.mov"
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          className="aspect-video w-screen max-w-none shrink-0 object-cover object-center"
          aria-label="Vidéo de confirmation de la réservation"
        />
        <section className="z-10 flex w-full shrink-0 flex-col items-center gap-2 pb-[max(.5rem,env(safe-area-inset-bottom))]">
          <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-center">
            <p className="text-[10px] font-bold tracking-[0.14em] text-neutral-500 sm:text-xs">RÉFÉRENCE DE RÉSERVATION</p>
            <p className="mt-1 break-all text-sm font-extrabold tracking-tight sm:text-base">{orderRef}</p>
          </div>
          <button
            type="button"
            onClick={() => router.push("/catalogue")}
            className="min-h-11 w-full max-w-md rounded-xl bg-emerald-800 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
          >
            Retour à la boutique
          </button>
        </section>
      </main>
    );
  }

  if (paymentState.status === "CONFIRMED") {
    return (
      <main className="fixed inset-x-0 top-16 z-40 flex h-[calc(100dvh-4rem)] flex-col items-center justify-center gap-3 overflow-hidden bg-white px-4 py-2 text-neutral-950 sm:gap-4 sm:px-6">
        <section className="z-10 w-full shrink-0 px-4 text-center sm:px-6">
          <span className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
            <Check className="h-6 w-6" strokeWidth={2.5} aria-hidden="true" />
          </span>
          <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">Commande confirmée</h1>
          <p className="mx-auto mt-1 max-w-xl text-xs font-bold leading-5 text-neutral-700 sm:text-sm">
            Votre commande a bien été reçue et est en préparation. Vous recevrez une confirmation par e-mail.
          </p>
        </section>
        <video
          ref={confirmationVideoRef}
          src="/confirmation-screen-reference.mov"
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          className="aspect-video w-screen max-w-none shrink-0 object-cover object-center"
          aria-label="Vidéo de confirmation du paiement"
        />
        <section className="z-10 flex w-full shrink-0 flex-col items-center gap-2 pb-[max(.5rem,env(safe-area-inset-bottom))]">
          <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-center">
            <p className="text-[10px] font-bold tracking-[0.14em] text-neutral-500 sm:text-xs">RÉFÉRENCE DE COMMANDE</p>
            <p className="mt-1 break-all text-sm font-extrabold tracking-tight sm:text-base">{orderRef}</p>
          </div>
          <button
            type="button"
            onClick={() => router.push("/")}
            className="min-h-11 w-full max-w-md rounded-xl bg-black px-5 py-3 text-sm font-bold text-white transition hover:bg-neutral-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
          >
            Retour à l’accueil
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-white px-3 pb-7 pt-5 text-neutral-950 sm:px-5 sm:pb-8 sm:pt-20">
      <div className="mx-auto max-w-[410px]">
        <button onClick={() => router.back()} className="mb-3 inline-flex min-h-8 items-center gap-1.5 text-sm font-medium text-neutral-700 transition-opacity hover:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400">
          <ArrowLeft className="h-4 w-4" /> Retour à la commande
        </button>

        <section className="rounded-2xl border border-neutral-300 bg-neutral-100 p-3.5 shadow-[0_10px_32px_rgba(0,0,0,0.09)] sm:p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-bold tracking-wide text-emerald-700">MTECH PAY</p>
              <h1 className="mt-3 text-xl font-bold leading-tight tracking-tight text-neutral-950 sm:text-2xl">Paiement sécurisé</h1>
              <p className="mt-1.5 text-xs leading-[1.15rem] text-neutral-600 sm:text-sm">Choisis ton pays, ton moyen de paiement et le numéro associé à ton compte mobile money.</p>
            </div>
            <Lock className="mt-1 h-5 w-5 shrink-0 text-emerald-700" strokeWidth={2.5} aria-hidden="true" />
          </div>
        </section>

        {countries.length === 0 && <p className="mt-4 rounded-xl border border-amber-200/20 bg-amber-100/5 p-3 text-xs text-amber-800">Aucun moyen de paiement n’est activé actuellement.</p>}

        {selectedCountry && selectedMethodDetails?.kind === "mobile_money" && (
          <section className="mt-4">
            <label htmlFor="payment-phone" className="mb-1.5 block text-xs font-medium text-neutral-800 sm:text-sm">Numéro qui recevra la demande de paiement</label>
            <div className="flex min-h-[50px] overflow-hidden rounded-lg border border-neutral-300 bg-neutral-50 transition-colors focus-within:border-emerald-600">
              <div className="relative flex shrink-0 items-center border-r border-neutral-300">
                <span className="flex items-center gap-1.5 px-2.5 text-sm font-semibold text-neutral-900 sm:px-3">
                  <span aria-hidden="true">{selectedCountry.flag}</span>
                  <span>{selectedCountry.dialCode}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-neutral-500" aria-hidden="true" />
                </span>
                <select
                  id="payment-country"
                  aria-label="Choisir le pays et l’indicatif téléphonique"
                  value={selectedCountry.code}
                  onChange={(event) => { setCountryCode(event.target.value); setPhone(""); setError(""); }}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                >
                  {countries.map((country) => <option key={country.code} value={country.code}>{country.flag}  {country.name} ({country.dialCode})</option>)}
                </select>
              </div>
              <div className="min-w-0 flex-1 px-2.5 py-1.5 sm:px-3">
                <label htmlFor="payment-phone" className="block text-[10px] text-neutral-500 sm:text-[11px]">Votre numéro ({selectedCountry.phoneLength} chiffres)</label>
                <input
                  id="payment-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  value={phone}
                  onChange={(event) => { const nextPhone = event.target.value.replace(/\D/g, "").slice(0, selectedCountry.phoneLength); setPhone(nextPhone); const nextMethod = detectMobileMoneyMethod(countryCode, nextPhone, mobileMoneyMethods); if (nextMethod) setSelectedMethod(nextMethod.id); }}
                  placeholder={selectedCountry.code === "BJ" ? "01 42 12 34 56" : "00 00 00 00"}
                  className="mt-0.5 w-full bg-transparent text-sm font-medium text-neutral-950 outline-none placeholder:text-neutral-400 sm:text-base"
                  aria-describedby="payment-phone-help"
                />
              </div>
            </div>
            <p id="payment-phone-help" className="mt-1 text-[10px] leading-4 text-neutral-600 sm:text-[11px]">Le numéro doit être relié à un compte de paiement Mobile Money.</p>
          </section>
        )}

        {selectedMethodDetails?.kind === "hosted_card" && (
          <section className="mt-4 rounded-xl border border-neutral-200 bg-white p-3">
            
            
            <div className="mt-3 space-y-2.5">
              <label className="block text-[11px] font-medium text-neutral-600">Numéro de carte
                <input type="text" inputMode="numeric" autoComplete="off" placeholder="0000 0000 0000 0000" className="mt-1 w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600" />
              </label>
              <label className="block text-[11px] font-medium text-neutral-600">Nom sur la carte
                <input type="text" autoComplete="off" placeholder="Nom du titulaire" className="mt-1 w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600" />
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="block text-[11px] font-medium text-neutral-600">Expiration
                  <input type="text" autoComplete="off" placeholder="MM/AA" className="mt-1 w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600" />
                </label>
                <label className="block text-[11px] font-medium text-neutral-600">Cryptogramme
                  <input type="text" inputMode="numeric" autoComplete="off" placeholder="CVC" className="mt-1 w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600" />
                </label>
              </div>
            </div>
          </section>
        )}
        <fieldset className="mt-4">
          <legend className="mb-2 text-xs font-medium text-white sm:text-sm">Moyen de paiement</legend>
          <div className="space-y-2">
            {mobileMoneyMethods.length > 0 && (
              <div className={`flex min-h-[58px] items-center gap-1 rounded-lg border px-2 py-1.5 transition-colors sm:gap-2 sm:px-2.5 ${selectedMethodDetails?.kind === "mobile_money" ? "border-emerald-600 bg-emerald-50" : "border-neutral-200 bg-white"}`}>
                <button type="button" aria-pressed={selectedMethodDetails?.kind === "mobile_money"} onClick={() => { const detected = detectMobileMoneyMethod(countryCode, phone, mobileMoneyMethods); setSelectedMethod(detected?.id || mobileMoneyMethods[0].id); setError(""); }} className="flex min-h-10 min-w-0 flex-1 items-center gap-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 sm:gap-2">
                  <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${selectedMethodDetails?.kind === "mobile_money" ? "border-emerald-400" : "border-neutral-400"}`}><span className={`h-2 w-2 rounded-full ${selectedMethodDetails?.kind === "mobile_money" ? "bg-emerald-400" : ""}`} /></span>
                  <Smartphone className="h-5 w-5 shrink-0 text-neutral-800" strokeWidth={1.6} aria-hidden="true" />
                  <span className="min-w-0"><span className="block text-xs font-semibold text-neutral-950 sm:text-sm">Mobile Money</span><span className="mt-0.5 block truncate text-[10px] text-neutral-600 sm:text-xs">{mobileMoneyMethods.map((method) => method.label.replace(/ (Mobile Money|Money|Cash)$/, "")).join(", ")}</span></span>
                </button>
                <div className="flex max-w-[44%] flex-wrap items-center justify-end gap-0.5 sm:gap-1" role="img" aria-label="Réseaux mobiles disponibles">
                  {mobileMoneyMethods.map((method) => <BrandMark key={method.id} method={method} compact />)}
                </div>
                {selectedMethodDetails?.kind === "mobile_money" && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />}
              </div>
            )}


            {cardMethod && (
              <button type="button" aria-pressed={selectedMethod === cardMethod.id} onClick={() => { setSelectedMethod(cardMethod.id); setError(""); }} className={`flex min-h-[58px] w-full items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left transition-colors sm:gap-2 sm:px-2.5 ${selectedMethod === cardMethod.id ? "border-emerald-600 bg-emerald-50" : "border-neutral-300 bg-white hover:bg-neutral-50"}`}>
                <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${selectedMethod === cardMethod.id ? "border-emerald-600" : "border-neutral-400"}`}><span className={`h-2 w-2 rounded-full ${selectedMethod === cardMethod.id ? "bg-emerald-600" : ""}`} /></span>
                <CreditCard className="h-5 w-5 shrink-0 text-neutral-800" strokeWidth={1.6} aria-hidden="true" />
                <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-neutral-950 sm:text-sm">Carte bancaire</span><span className="mt-0.5 block text-[10px] text-neutral-600 sm:text-xs">Visa, Mastercard</span></span>
                <BrandMark method={cardMethod} />
                {selectedMethod === cardMethod.id && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />}
              </button>
            )}
          </div>
        </fieldset>

        {error && <div role="alert" aria-live="assertive" className="mt-4 rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 shadow-sm"><p className="font-bold">{selectedMethodDetails?.kind === "hosted_card" ? "Service indisponible" : "Le paiement n’a pas abouti"}</p><p className="mt-1 leading-5">{error}</p></div>}
        {busy && <p aria-live="polite" className="mt-4 rounded-lg bg-neutral-100 px-3 py-2.5 text-xs text-neutral-700">{paymentState.status === "VERIFYING" ? "Nous vérifions ton paiement…" : "Demande envoyée. Valide le paiement sur le téléphone indiqué."}</p>}

        <div className="mt-4 border-t border-neutral-200 pt-3">
          <div className="flex items-center justify-between gap-3 text-xs text-neutral-800 sm:text-sm"><span>{order?.paymentMode === "delivery" ? "Acompte à payer maintenant :" : "Montant à payer :"}</span><strong className="text-base font-bold text-neutral-950 sm:text-lg">{formatPrice(order?.paymentMode === "delivery" ? 125 : order?.total || 0)}</strong></div>
          {order?.paymentMode === "delivery" && <p className="mt-1 text-right text-[11px] leading-4 text-neutral-600">Solde de {formatPrice(Math.max(0, (order?.total || 0) - 125))} à régler au livreur. Les 125 F sont déduits du total.</p>}
          <button
            type="button"
            onClick={startPayment}
            disabled={!order || !selectedCountry || !selectedMethodDetails || (selectedMethodDetails?.kind === "mobile_money" && !phoneValid) || submitting || busy}
            className="mt-3 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-emerald-700 to-green-600 px-3 py-2.5 text-sm font-bold text-white shadow-[0_8px_28px_rgba(0,180,75,0.18)] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {submitting ? <><LoaderCircle className="h-4 w-4 animate-spin" /> Préparation…</> : busy ? "Vérification en cours…" : order?.paymentMode === "delivery" ? "Payer 125 F CFA pour confirmer" : "Payer"}
          </button>
          <p className="mt-3 text-center text-[10px] text-neutral-600">Paiement traité de manière sécurisée par Mtechpay.</p>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5" aria-label="Moyens de paiement disponibles">
            {mobileMoneyMethods.map((method) => <BrandMark key={method.id} method={method} compact />)}
            {cardMethod && <BrandMark method={cardMethod} compact />}
          </div>
        </div>
      </div>
    </main>
  );
}
