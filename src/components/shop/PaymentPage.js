"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, CreditCard, Lock, LoaderCircle, Smartphone } from "lucide-react";
import useCartStore from "@/store/cartStore";
import useOrderStore from "@/store/orderStore";
import { ordersApi, paymentsApi } from "@/lib/api";
import { formatPrice } from "@/lib/format";

const WAITING_STATES = ["PENDING", "VERIFYING"];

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
        setCountries(methodResult.countries || []);
        setMethods(methodResult.methods || []);
        setPaymentState(statusResult);
        const firstCountry = methodResult.countries?.[0];
        if (firstCountry) setCountryCode(firstCountry.code);
        const firstMethod = methodResult.methods?.find((method) => method.kind === "mobile_money") || methodResult.methods?.[0];
        if (firstMethod) setSelectedMethod(firstMethod.id);
      })
      .catch((err) => {
        if (active) setError(err?.data?.error || "Impossible de charger cette commande.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [orderRef]);

  const selectedCountry = countries.find((country) => country.code === countryCode) || countries[0];
  const availableMethods = useMemo(
    () => methods.filter((method) => method.kind === "hosted_card" || method.country === countryCode),
    [methods, countryCode],
  );
  const selectedMethodDetails = availableMethods.find((method) => method.id === selectedMethod);
  const normalizedPhone = phone.replace(/\D/g, "");
  const phoneValid = Boolean(selectedCountry && normalizedPhone.length === selectedCountry.phoneLength);
  const busy = WAITING_STATES.includes(paymentState.status);

  const handleConfirmedOrder = useCallback(async () => {
    if (confirmedOnce.current) return;
    confirmedOnce.current = true;
    const detail = await ordersApi.getByRef(orderRef).catch(() => null);
    const confirmedOrder = detail?.order || order;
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
    if (paymentState.status !== "CONFIRMED") return;
    handleConfirmedOrder();

    const video = confirmationVideoRef.current;
    if (!video) return;
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    const playVideo = () => {
      const playback = video.play();
      if (playback && typeof playback.catch === "function") playback.catch(() => {});
    };
    playVideo();
    video.addEventListener("loadeddata", playVideo);
    video.addEventListener("canplay", playVideo);
    return () => {
      video.removeEventListener("loadeddata", playVideo);
      video.removeEventListener("canplay", playVideo);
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
        if (status.status === "CONFIRMED") await handleConfirmedOrder();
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
    return <main className="mx-auto flex min-h-[70vh] max-w-xl items-center justify-center px-5"><LoaderCircle className="h-7 w-7 animate-spin text-emerald-700" aria-label="Chargement" /></main>;
  }

  if (paymentState.status === "CONFIRMED") {
    return (
      <main className="mx-auto flex min-h-[75vh] max-w-xl items-center px-5 py-12">
        <section className="w-full rounded-[32px] bg-white p-8 text-center shadow-[0_20px_70px_rgba(0,0,0,0.09)] sm:p-12">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 border-emerald-700 text-emerald-700"><Check className="h-8 w-8" /></span>
          <h1 className="mt-6 text-2xl font-bold text-neutral-950">Paiement confirmé</h1>
          <p className="mt-2 text-sm leading-6 text-neutral-600">Ta commande {orderRef} est confirmée. Tu recevras les détails par e-mail et WhatsApp.</p>
          <div className="mt-6 aspect-[9/4] w-full overflow-hidden rounded-2xl bg-neutral-100">
            <video
              ref={confirmationVideoRef}
              src="/confirmation-screen-reference.MP4"
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
              className="h-full w-full object-cover object-[center_54%]"
              aria-label="Animation de confirmation du paiement"
            />
          </div>
          <button onClick={() => router.push("/catalogue")} className="mt-8 w-full rounded-2xl bg-emerald-800 px-5 py-4 font-semibold text-white hover:bg-emerald-900">Retour à la boutique</button>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-[80vh] max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      <button onClick={() => router.back()} className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-neutral-600 hover:text-neutral-950"><ArrowLeft className="h-4 w-4" /> Retour à la commande</button>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
        <section className="rounded-[30px] bg-[#101310] p-5 text-white shadow-[0_18px_50px_rgba(0,0,0,0.16)] sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300">MTECH PAY</p>
              <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Paiement sécurisé</h1>
              <p className="mt-2 max-w-lg text-sm leading-6 text-white/60">Choisis ton pays, ton moyen de paiement et le numéro associé à ton compte mobile money.</p>
            </div>
            <Lock className="mt-1 h-5 w-5 shrink-0 text-emerald-300" aria-hidden="true" />
          </div>

          {countries.length > 0 ? (
            <div className="mt-7">
              <label htmlFor="payment-country" className="mb-2 block text-sm font-medium text-white/80">Pays du compte de paiement</label>
              <select
                id="payment-country"
                value={selectedCountry?.code || ""}
                onChange={(event) => { setCountryCode(event.target.value); setPhone(""); setError(""); }}
                className="h-14 w-full appearance-none rounded-2xl border border-white/15 bg-[#1b1d1b] px-4 text-base text-white outline-none focus:border-emerald-300"
              >
                {countries.map((country) => <option key={country.code} value={country.code}>{country.flag}  {country.name} ({country.dialCode})</option>)}
              </select>
            </div>
          ) : (
            <p className="mt-6 rounded-2xl border border-amber-200/20 bg-amber-100/5 p-4 text-sm text-amber-100/80">Aucun pays ni moyen de paiement n’est activé actuellement.</p>
          )}

          {selectedCountry && (
            <div className="mt-5">
              <label htmlFor="payment-phone" className="mb-2 block text-sm font-medium text-white/80">Numéro qui recevra la demande de paiement</label>
              <div className="flex h-14 overflow-hidden rounded-2xl border border-white/15 bg-[#1b1d1b] focus-within:border-emerald-300">
                <span className="flex shrink-0 items-center gap-2 border-r border-white/10 px-4 text-sm font-semibold text-white/80" aria-label={`Indicatif ${selectedCountry.dialCode}`}>
                  <span aria-hidden="true">{selectedCountry.flag}</span><span>{selectedCountry.dialCode}</span>
                </span>
                <input
                  id="payment-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value.replace(/\D/g, "").slice(0, selectedCountry.phoneLength))}
                  placeholder={`Votre numéro (${selectedCountry.phoneLength} chiffres)`}
                  className="min-w-0 flex-1 bg-transparent px-4 text-base text-white outline-none placeholder:text-white/35"
                  aria-describedby="payment-phone-help"
                />
              </div>
              <p id="payment-phone-help" className="mt-2 text-xs leading-5 text-white/50">Entrez le numéro relié au compte de paiement. FedaPay enverra une demande à valider sur ce téléphone. Les retraits du vendeur sont gérés séparément dans son compte FedaPay.</p>
            </div>
          )}

          {availableMethods.length > 0 && (
            <fieldset className="mt-7">
              <legend className="mb-3 text-sm font-medium text-white/80">Moyen de paiement</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {availableMethods.map((method) => {
                  const selected = selectedMethod === method.id;
                  const Icon = method.kind === "hosted_card" ? CreditCard : Smartphone;
                  return (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => { setSelectedMethod(method.id); setError(""); }}
                      aria-pressed={selected}
                      className={`flex min-h-16 items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-colors ${selected ? "border-emerald-300 bg-emerald-400/15" : "border-white/15 bg-white/[0.04] hover:bg-white/[0.08]"}`}
                    >
                      <Icon className={`h-5 w-5 shrink-0 ${selected ? "text-emerald-300" : "text-white/60"}`} aria-hidden="true" />
                      <span className="text-sm font-medium">{method.label}</span>
                      {selected && <Check className="ml-auto h-4 w-4 text-emerald-300" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          {error && <p role="alert" className="mt-5 rounded-xl bg-rose-500/10 px-3 py-2.5 text-sm text-rose-200">{error}</p>}
          {busy && <p aria-live="polite" className="mt-5 rounded-xl bg-white/[0.06] px-3 py-3 text-sm text-white/75">{paymentState.status === "VERIFYING" ? "Nous vérifions ton paiement…" : "Demande envoyée. Valide le paiement sur le téléphone indiqué."}</p>}

          <button
            type="button"
            onClick={startPayment}
            disabled={!order || !selectedCountry || !selectedMethodDetails || !phoneValid || submitting || busy}
            className="mt-7 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-800 px-5 py-4 font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {submitting ? <><LoaderCircle className="h-4 w-4 animate-spin" /> Préparation…</> : busy ? "Vérification en cours…" : <>{selectedMethodDetails?.kind === "hosted_card" ? "Continuer vers le paiement" : "Envoyer la demande de paiement"}<ArrowRight className="h-4 w-4" /></>}
          </button>
          <p className="mt-4 flex items-center justify-center gap-2 text-xs text-white/45"><Lock className="h-3.5 w-3.5" /> Paiement chiffré. Aucune donnée de carte n’est saisie ici.</p>
        </section>

        <aside className="h-fit rounded-[30px] bg-white p-5 shadow-[0_14px_45px_rgba(0,0,0,0.07)] sm:p-7">
          <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">Récapitulatif</h2>
          {error && !order && <p role="alert" className="mt-4 text-sm text-rose-700">{error}</p>}
          {order && <>
            <p className="mt-5 break-all text-xs text-neutral-500">Commande {order.reference}</p>
            <div className="mt-4 space-y-3">
              {(order.items || []).map((item, index) => <div key={`${item.productName}-${index}`} className="flex justify-between gap-3 text-sm"><span className="text-neutral-600">{item.productName} × {item.quantity}</span><span className="shrink-0 font-medium">{formatPrice(item.unitPrice * item.quantity)}</span></div>)}
            </div>
            <div className="mt-5 flex justify-between border-t border-neutral-100 pt-4 text-base font-bold"><span>Total</span><span>{formatPrice(order.total)}</span></div>
          </>}
        </aside>
      </div>
    </main>
  );
}
