"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight, Check, CheckCircle2, ChevronDown, Clock3, Copy, LoaderCircle,
  LogOut, Moon, PackageCheck, ShieldCheck, Smartphone, Sun, Tag, UserRound, WalletCards, X,
} from "lucide-react";
import { clientAccountApi } from "@/lib/clientAccountApi";
import { paymentsApi } from "@/lib/api";

const formatPrice = (value) => Number(value || 0).toLocaleString("fr-FR") + " FCFA";
const formatDate = (value) => value
  ? new Date(value).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" })
  : "—";

function reservationState(reservation) {
  if (reservation.balancePaid) return "Soldée";
  if (reservation.depositPaid && reservation.stockAvailable) return "Prête";
  if (reservation.depositPaid) return "En attente";
  return "Acompte à payer";
}

function statusStyle(status) {
  if (status === "Prête" || status === "Soldée") return "border-neutral-200 bg-neutral-100 text-neutral-700";
  if (status === "Acompte à payer") return "border-amber-500/20 bg-amber-500/10 text-amber-300";
  return "border-neutral-200 bg-neutral-100 text-neutral-700";
}

export default function ClientAccountPage() {
  const router = useRouter();
  const [initialClient] = useState(() => clientAccountApi.getCachedClient());
  const [accountTheme, setAccountTheme] = useState("dark");
  useEffect(() => {
    document.body.dataset.accountTheme = accountTheme;
    return () => { delete document.body.dataset.accountTheme; };
  }, [accountTheme]);
  const [account, setAccount] = useState(initialClient);
  const [orders, setOrders] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [rewards, setRewards] = useState(null);
  const [loading, setLoading] = useState(!initialClient);
  const [sessionTimedOut, setSessionTimedOut] = useState(false);
  const [activeSection, setActiveSection] = useState("reservations");
  const [reservationFilter, setReservationFilter] = useState("Toutes");
  const [historyTab, setHistoryTab] = useState("purchases");
  const [historyFilter, setHistoryFilter] = useState("all");
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [expandedHistory, setExpandedHistory] = useState("");
  const [reservationIntent, setReservationIntent] = useState("");
  const [reservationBusy, setReservationBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [copyNotice, setCopyNotice] = useState("");
  const [form, setForm] = useState({ name: "", whatsapp: "+229 ", email: "", code: "" });
  const [withdrawalForm, setWithdrawalForm] = useState({ amount: "", payoutNumber: initialClient?.whatsapp || "+229 " });
  const [withdrawalBusy, setWithdrawalBusy] = useState(false);

  const [paymentOrderRef, setPaymentOrderRef] = useState("");
  const [paymentTitle, setPaymentTitle] = useState("");
  const [paymentAmount, setPaymentAmount] = useState(0);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [selectedMethod, setSelectedMethod] = useState("");
  const [paymentPhone, setPaymentPhone] = useState("");
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState("IDLE");
  const [paymentError, setPaymentError] = useState("");

  useEffect(() => {
    setReservationIntent(new URLSearchParams(window.location.search).get("reservation") || "");
  }, []);

  const refreshAccountData = useCallback(async () => {
    const [ordersData, reservationData, rewardsData] = await Promise.all([
      clientAccountApi.orders(),
      clientAccountApi.reservations(),
      clientAccountApi.rewards(),
    ]);
    setOrders(ordersData.orders || []);
    setSubscriptions(ordersData.subscriptions || []);
    setReservations(reservationData.reservations || []);
    setRewards(rewardsData);
  }, []);

  const verifierSession = useCallback(async () => {
    setLoading(true);
    setSessionTimedOut(false);
    try {
      const result = await Promise.race([
        clientAccountApi.me(),
        new Promise((resolve) => window.setTimeout(() => resolve({ timedOut: true }), 12000)),
      ]);
      if (result?.timedOut) {
        setSessionTimedOut(!initialClient);
        return;
      }
      setAccount(result.client);
      clientAccountApi.cacheClient(result.client);
      setWithdrawalForm((current) => ({ ...current, payoutNumber: result.client?.whatsapp || current.payoutNumber }));
      await refreshAccountData().catch(() => {});
    } catch (err) {
      if (err?.status === 401 || err?.status === 404) {
        clientAccountApi.clearCachedClient();
        setAccount(null);
      } else if (!initialClient) {
        setSessionTimedOut(true);
      }
    } finally {
      setLoading(false);
    }
  }, [initialClient, refreshAccountData]);

  useEffect(() => {
    verifierSession();
  }, [verifierSession]);

  useEffect(() => {
    if (!copyNotice) return undefined;
    const timer = window.setTimeout(() => setCopyNotice(""), 2200);
    return () => window.clearTimeout(timer);
  }, [copyNotice]);

  const handleRequestCode = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setSending(true);
    try {
      const result = await clientAccountApi.requestCode({
        name: form.name,
        whatsapp: form.whatsapp,
        email: form.email,
      });
      setCodeSent(true);
      setNotice((result.message || "Code envoyé.") + " Saisissez le code à 6 chiffres reçu.");
    } catch (err) {
      setError(err.message || "Impossible d’envoyer le code.");
    } finally {
      setSending(false);
    }
  };

  const handleVerifyCode = async (event) => {
    event.preventDefault();
    setError("");
    setVerifying(true);
    try {
      const result = await clientAccountApi.verifyCode({ whatsapp: form.whatsapp, code: form.code });
      setAccount(result.client);
      clientAccountApi.cacheClient(result.client);
      setWithdrawalForm((current) => ({ ...current, payoutNumber: result.client?.whatsapp || current.payoutNumber }));
      await refreshAccountData().catch(() => {});
      setNotice("Votre compte est prêt. Votre numéro WhatsApp est vérifié.");
    } catch (err) {
      setError(err.message || "Code incorrect. Réessayez.");
    } finally {
      setVerifying(false);
    }
  };

  const handleLogout = async () => {
    await clientAccountApi.logout().catch(() => {});
    setAccount(null);
    setOrders([]);
    setSubscriptions([]);
    setReservations([]);
    setRewards(null);
    setCodeSent(false);
    setForm({ name: "", whatsapp: "+229 ", email: "", code: "" });
    setNotice("Vous êtes déconnecté.");
    setError("");
  };

  const openPayment = async ({ orderRef, amount, title }) => {
    if (!orderRef) {
      setError("La référence de paiement est manquante. Actualisez vos réservations et réessayez.");
      return;
    }
    setPaymentOrderRef(orderRef);
    setPaymentTitle(title || "Acompte de réservation");
    setPaymentAmount(Number(amount || 0));
    setPaymentPhone(String(account?.whatsapp || "").replace(/^\+229/, "").replace(/\D/g, "").slice(-10));
    setPaymentError("");
    setPaymentStatus("IDLE");
    setPaymentOpen(true);
    setPaymentLoading(true);
    try {
      const [methodData, statusData] = await Promise.all([
        paymentsApi.getMethods(),
        paymentsApi.getCheckoutStatus(orderRef).catch(() => ({ status: "IDLE" })),
      ]);
      const mobileMethods = (methodData.methods || []).filter((method) => method.kind === "mobile_money" && method.country === "BJ");
      setPaymentMethods(mobileMethods);
      setSelectedMethod(mobileMethods[0]?.id || "");
      setPaymentStatus(statusData.status || "IDLE");
      if (!mobileMethods.length) setPaymentError("Aucun opérateur Mobile Money n’est disponible.");
    } catch (err) {
      setPaymentError(err?.data?.error || "Impossible de charger les moyens de paiement.");
    } finally {
      setPaymentLoading(false);
    }
  };

  const handleStartReservation = async () => {
    if (!account || !reservationIntent || reservationBusy) return;
    setError("");
    let intent;
    try {
      intent = JSON.parse(reservationIntent);
    } catch {
      setError("Cette demande de réservation est invalide. Retournez sur la fiche produit et réessayez.");
      return;
    }
    setReservationBusy(true);
    try {
      const result = await clientAccountApi.createReservation(intent);
      const total = Number(intent.unitPrice || 0) * Number(intent.quantity || 1);
      await refreshAccountData().catch(() => {});
      setReservationIntent("");
      await openPayment({
        orderRef: result.orderRef,
        amount: result.depositAmount || result.reservation?.depositAmount || Math.ceil(total / 2),
        title: "Acompte de réservation",
      });
    } catch (err) {
      setError(err.message || "Impossible de préparer votre réservation.");
    } finally {
      setReservationBusy(false);
    }
  };

  const handlePayBalance = async (reservation) => {
    setError("");
    try {
      const result = await clientAccountApi.createReservationBalance(reservation.id);
      await openPayment({
        orderRef: result.orderRef,
        amount: result.amount || reservation.remainingAmount,
        title: "Solde de réservation",
      });
    } catch (err) {
      setError(err.message || "Le solde ne peut pas encore être payé.");
      await refreshAccountData().catch(() => {});
    }
  };

  const handlePayment = async (event) => {
    event.preventDefault();
    const normalizedPhone = paymentPhone.replace(/\D/g, "");
    if (!paymentOrderRef || !selectedMethod || normalizedPhone.length < 8 || paymentBusy) return;
    setPaymentBusy(true);
    setPaymentError("");
    try {
      const result = await paymentsApi.startCheckout(paymentOrderRef, selectedMethod, "BJ", normalizedPhone);
      setPaymentStatus(result.status || "PENDING");
      if (result.checkoutUrl) window.location.assign(result.checkoutUrl);
    } catch (err) {
      setPaymentError(err?.data?.error || "Le paiement n’a pas pu démarrer. Vérifiez le numéro et réessayez.");
    } finally {
      setPaymentBusy(false);
    }
  };

  useEffect(() => {
    if (!paymentOpen || !paymentOrderRef || !["PENDING", "VERIFYING"].includes(paymentStatus)) return undefined;
    let active = true;
    const timer = window.setInterval(async () => {
      try {
        const result = await paymentsApi.getCheckoutStatus(paymentOrderRef);
        if (active && result.status) setPaymentStatus(result.status);
      } catch {}
    }, 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [paymentOpen, paymentOrderRef, paymentStatus]);

  const handleWithdrawal = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setWithdrawalBusy(true);
    try {
      await clientAccountApi.requestWithdrawal({
        amount: Number(withdrawalForm.amount),
        payoutNumber: withdrawalForm.payoutNumber,
      });
      setRewards(await clientAccountApi.rewards());
      setWithdrawalForm((current) => ({ ...current, amount: "" }));
      setNotice("Votre demande de retrait a été envoyée.");
    } catch (err) {
      setError(err.message || "Impossible d’envoyer la demande.");
    } finally {
      setWithdrawalBusy(false);
    }
  };

  const copierCode = async () => {
    if (!rewards?.referralCode) return;
    try {
      await navigator.clipboard.writeText(rewards.referralCode);
      setCopyNotice("Code copié !");
    } catch {
      setCopyNotice("Copie impossible");
    }
  };

  const cashbackByOrder = useMemo(
    () => new Map((rewards?.entries || []).filter((entry) => entry.type === "CASHBACK").map((entry) => [entry.orderRef, entry])),
    [rewards],
  );
  const purchaseRows = useMemo(() => [
    ...orders.map((order) => {
      const reward = cashbackByOrder.get(order.reference);
      return {
        id: order.reference,
        reference: order.reference,
        title: order.items?.map((item) => (item.productName || item.name) + " ×" + (item.quantity || 1)).join(", ") || "Commande",
        amount: reward?.saleAmount || order.total,
        gain: reward?.amount || 0,
        date: order.createdAt,
        status: order.status,
      };
    }),
    ...subscriptions.map((order) => ({
      id: order.id,
      reference: order.id,
      title: (order.service?.name || "Abonnement") + " — " + (order.plan?.label || "Formule"),
      amount: cashbackByOrder.get(order.id)?.saleAmount || order.amount,
      gain: cashbackByOrder.get(order.id)?.amount || 0,
      date: order.createdAt,
      status: order.status,
    })),
  ].sort((a, b) => new Date(b.date) - new Date(a.date)), [orders, subscriptions, cashbackByOrder]);

  const referralRows = (rewards?.entries || []).filter((entry) => entry.type === "REFERRAL").map((entry) => ({
    id: entry.id,
    reference: entry.orderRef || entry.id,
    title: "Achat effectué avec votre code",
    amount: entry.saleAmount || 0,
    gain: entry.amount || 0,
    date: entry.createdAt,
    status: "CONFIRMED",
  }));
  const activeRows = historyTab === "purchases" ? purchaseRows : referralRows;
  const visibleRows = activeRows.filter((row) => historyFilter === "all" || (historyFilter === "earned" ? row.gain > 0 : row.gain === 0));
  const displayedRows = showAllHistory ? visibleRows : visibleRows.slice(0, 4);
  const completedWithdrawals = (rewards?.withdrawals || []).filter((item) => ["PAID", "TRANSFERRED"].includes(item.status));
  const completedWithdrawalTotal = completedWithdrawals.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const filteredReservations = reservations.filter((reservation) => {
    if (reservationFilter === "En attente") return reservationState(reservation) === "En attente" || reservationState(reservation) === "Acompte à payer";
    if (reservationFilter === "Prêtes") return reservationState(reservation) === "Prête";
    return true;
  });

  if (loading) {
    return <main aria-busy="true" className="min-h-[70vh] bg-white px-4 pt-24 text-neutral-900"><div className="mx-auto max-w-2xl animate-pulse space-y-4"><div className="h-24 rounded-3xl bg-neutral-50" /><div className="h-56 rounded-3xl bg-neutral-50" /></div></main>;
  }

  if (!account) {
    return (
      <main className="min-h-[70vh] bg-white px-4 py-10 pt-8 text-neutral-900 sm:py-14">
        <div className="mx-auto max-w-xl">
          <section className="mb-5 rounded-[28px] border border-neutral-200 bg-white p-5 sm:p-7">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">MTECHBENIN</p>
            <h1 className="mt-2 text-2xl font-black tracking-tight">Créer mon compte ou me connecter</h1>
            {reservationIntent ? (
              <div className="mt-4 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.06] p-4">
                <p className="text-sm leading-6 text-neutral-700">Pour réserver, créez un compte MTECHBENIN ou connectez-vous. Votre espace vous permettra de suivre la disponibilité et de retrouver votre réservation. Vous pourrez régler le solde à tout moment.</p>
                <p className="mt-3 text-sm font-semibold text-emerald-300">Un acompte de 50 % confirme la réservation. Le solde sera accessible dès que le produit sera disponible.</p>
              </div>
            ) : <p className="mt-2 text-sm leading-6 text-neutral-700">Retrouvez vos commandes, vos réservations et vos récompenses dans votre espace client.</p>}
          </section>
          {sessionTimedOut ? (
            <section className="rounded-3xl border border-neutral-200 bg-white p-6 text-center">
              <h2 className="font-semibold">Le serveur met plus de temps que prévu à répondre.</h2>
              <p className="mt-2 text-sm text-neutral-700">Votre session n’est pas supprimée. Réessayez dans quelques secondes.</p>
              <button type="button" onClick={verifierSession} className="mt-5 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-black">Réessayer</button>
            </section>
          ) : (
            <section className="rounded-3xl border border-neutral-200 bg-white p-5 sm:p-7">
              <h2 className="text-lg font-bold">{codeSent ? "Vérifiez votre numéro" : "Votre compte client"}</h2>
              <p className="mt-1 text-sm text-neutral-700">{codeSent ? "Saisissez le code à 6 chiffres envoyé sur WhatsApp." : "Un code WhatsApp vérifie votre numéro et ouvre votre espace client."}</p>
              <form onSubmit={codeSent ? handleVerifyCode : handleRequestCode} className="mt-5 space-y-4">
                {!codeSent ? <>
                  <label className="block text-sm text-neutral-700">Nom complet<input required minLength={2} maxLength={80} autoComplete="name" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} className="mt-1.5 h-12 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-4 text-base text-neutral-900 outline-none focus:border-emerald-500" placeholder="Votre nom" /></label>
                  <label className="block text-sm text-neutral-700">Numéro WhatsApp<input required type="tel" autoComplete="tel" value={form.whatsapp} onChange={(event) => setForm((current) => ({ ...current, whatsapp: event.target.value }))} className="mt-1.5 h-12 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-4 text-base text-neutral-900 outline-none focus:border-emerald-500" placeholder="+229 60 50 63 20" /></label>
                  <label className="block text-sm text-neutral-700">E-mail de secours <span className="text-neutral-700">(facultatif)</span><input type="email" autoComplete="email" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} className="mt-1.5 h-12 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-4 text-base text-neutral-900 outline-none focus:border-emerald-500" placeholder="vous@exemple.com" /></label>
                </> : <>
                  <p className="rounded-xl bg-neutral-50 p-3 text-sm text-neutral-700">{form.whatsapp}</p>
                  <label className="block text-sm text-neutral-700">Code de vérification<input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" value={form.code} onChange={(event) => setForm((current) => ({ ...current, code: event.target.value.replace(/\D/g, "").slice(0, 6) }))} className="mt-1.5 h-14 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-4 text-center font-mono text-2xl tracking-[0.35em] text-neutral-900 outline-none focus:border-emerald-500" placeholder="••••••" /></label>
                  <button type="button" onClick={() => { setCodeSent(false); setForm((current) => ({ ...current, code: "" })); setError(""); setNotice(""); }} className="text-sm text-neutral-700 underline underline-offset-4">Modifier mes informations</button>
                </>}
                {error && <p role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-sm text-rose-300">{error}</p>}
                {notice && <p role="status" className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-300">{notice}</p>}
                <button type="submit" disabled={sending || verifying} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-bold text-black transition hover:bg-emerald-400 disabled:opacity-50">{sending || verifying ? "Veuillez patienter…" : codeSent ? "Vérifier et ouvrir mon compte" : "Recevoir mon code"}{!(sending || verifying) && <ArrowRight className="h-4 w-4" />}</button>
              </form>
              <div className="mt-5 flex items-start gap-2 rounded-2xl bg-neutral-50 p-3 text-xs leading-relaxed text-neutral-700"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />Le code confirme que vous possédez ce numéro. Ne le partagez avec personne.</div>
            </section>
          )}
        </div>
      </main>
    );
  }

  const totalOrders = orders.length + subscriptions.length;

  return (
    <main data-account-theme={accountTheme} className="min-h-screen bg-white px-4 pb-16 pt-5 text-neutral-900 sm:px-6 sm:pb-20">
      <style>{`main[data-account-theme="dark"]{background:#000!important;color:#f5f5f5!important}main[data-account-theme="dark"] section{background-color:#0A0A0A!important;border-color:#222!important;color:#f5f5f5!important}main[data-account-theme="dark"] [class~="bg-white"]{background-color:#0A0A0A!important}main[data-account-theme="dark"] [class~="bg-neutral-50"]{background-color:#0A0A0A!important}main[data-account-theme="dark"] [class~="bg-neutral-100"]{background-color:#111!important}main[data-account-theme="dark"] [class~="border-neutral-200"]{border-color:#222!important}main[data-account-theme="dark"] [class~="text-neutral-900"]{color:#f5f5f5!important}main[data-account-theme="dark"] [class~="text-neutral-700"]{color:#d4d4d4!important}main[data-account-theme="dark"] [class~="text-neutral-600"]{color:#a3a3a3!important}main[data-account-theme="dark"] [class~="hover\\:text-neutral-900"]:hover{color:#fff!important}main[data-account-theme="dark"] [aria-selected="true"]{background-color:#222!important;color:#fff!important}main[data-account-theme="dark"] [aria-pressed="true"]{background:#fff!important;color:#000!important;border-color:#fff!important}main[data-account-theme="dark"] input::placeholder{color:#737373!important}body[data-account-theme="light"] .account-navbar{background:#fff!important;border-color:#e5e5e5!important}body[data-account-theme="light"] .account-navbar [class~="text-white"]{color:#171717!important}body[data-account-theme="light"] .account-navbar span[class*="bg-red-600"]{color:#fff!important}body[data-account-theme="light"] .account-navbar button:hover{background:#f5f5f5!important}main[data-account-theme="dark"] .account-theme-toggle{background:#111!important;border-color:#333!important;color:#fff!important}main[data-account-theme="light"] .account-theme-toggle{background:#fff!important;border-color:#e5e5e5!important;color:#171717!important}main[data-account-theme="dark"] .monochrome-cta{background:#fff!important;color:#000!important;border-color:#fff!important}main[data-account-theme="dark"] .monochrome-cta:hover{background:#e5e5e5!important}main[data-account-theme="light"] .monochrome-cta{background:#000!important;color:#fff!important;border-color:#000!important}main[data-account-theme="light"] .monochrome-cta:hover{background:#222!important}main .payment-operator-active{background:#fff!important;color:#000!important;border-color:#fff!important}main .payment-sheet{background:#0A0A0A!important;color:#fff!important;border-color:#222!important}main .payment-sheet [class~="bg-neutral-50"]{background:#111!important}main .payment-sheet [class~="text-neutral-900"]{color:#fff!important}main .payment-sheet [class~="text-neutral-700"]{color:#a3a3a3!important}main .payment-sheet [class~="border-neutral-200"]{border-color:#222!important}`}</style>
      <div className="mx-auto max-w-3xl space-y-5">
        <section className="rounded-[26px] border border-neutral-200 bg-white p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-neutral-700">Bonjour,</p>
              <h1 className="mt-0.5 truncate text-2xl font-black tracking-tight text-neutral-900">{account.name}</h1>
              <p className="mt-1 text-sm text-neutral-700">{account.whatsapp}</p>
            </div>
            <button type="button" onClick={handleLogout} className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-700 transition hover:border-neutral-600 hover:text-neutral-900"><LogOut className="h-3.5 w-3.5" /> Déconnexion</button>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-3.5"><p className="text-[11px] text-neutral-700">Commandes enregistrées</p><p className="mt-1 text-2xl font-black text-neutral-900">{totalOrders}</p></div>
            <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-3.5"><p className="text-[11px] text-neutral-700">Récompense</p><p className="mt-1 text-2xl font-black text-neutral-900">{formatPrice(rewards?.balance || 0)}</p></div>
          </div>
        </section>

        {reservationIntent && (
          <section className="rounded-3xl border border-neutral-200 bg-white p-4 sm:p-5">
            <div className="flex items-start gap-3"><span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-neutral-50 text-neutral-900"><PackageCheck className="h-5 w-5" /></span><div><h2 className="font-bold">Votre réservation</h2><p className="mt-1 text-sm leading-6 text-neutral-700">Votre acompte de 50 % confirme la réservation. Suivez la disponibilité depuis votre compte, puis réglez le solde à tout moment dès que le produit est prêt.</p></div></div>
            <button type="button" onClick={handleStartReservation} disabled={reservationBusy} className="mt-4 flex w-full items-center justify-center gap-2 monochrome-cta rounded-2xl bg-white px-4 py-3.5 text-sm font-extrabold text-black transition hover:bg-neutral-200 disabled:opacity-50">{reservationBusy ? <><LoaderCircle className="h-4 w-4 animate-spin" /> Préparation…</> : <>Continuer vers le paiement de l’acompte <ArrowRight className="h-4 w-4" /></>}</button>
            {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
          </section>
        )}

        <div role="tablist" aria-label="Sections du compte" className="grid grid-cols-2 rounded-2xl border border-neutral-200 bg-white p-1">
          <button type="button" role="tab" aria-selected={activeSection === "reservations"} onClick={() => setActiveSection("reservations")} className={activeSection === "reservations" ? "rounded-xl bg-neutral-100 px-3 py-3 text-sm font-bold text-neutral-900 shadow" : "rounded-xl px-3 py-3 text-sm font-semibold text-neutral-700"}>Mes réservations</button>
          <button type="button" role="tab" aria-selected={activeSection === "rewards"} onClick={() => setActiveSection("rewards")} className={activeSection === "rewards" ? "rounded-xl bg-neutral-100 px-3 py-3 text-sm font-bold text-neutral-900 shadow" : "rounded-xl px-3 py-3 text-sm font-semibold text-neutral-700"}>Mes récompenses</button>
        </div>

        {activeSection === "reservations" ? (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-black tracking-tight">Mes réservations</h2><p className="mt-1 text-sm text-neutral-700">Suivez la disponibilité et réglez le solde depuis votre compte.</p></div><div className="flex gap-2" aria-label="Filtrer les réservations">{["Toutes", "En attente", "Prêtes"].map((filter) => <button key={filter} type="button" aria-pressed={reservationFilter === filter} onClick={() => setReservationFilter(filter)} className={reservationFilter === filter ? "rounded-full bg-white px-3 py-2 text-xs font-bold text-black" : "rounded-full border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-neutral-700"}>{filter}</button>)}</div></div>
            {filteredReservations.length ? filteredReservations.map((reservation) => {
              const status = reservationState(reservation);
              return (
                <article key={reservation.id} className="rounded-[24px] border border-neutral-200 bg-white p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0"><h3 className="font-bold text-neutral-900">{reservation.productName} × {reservation.quantity}</h3><p className="mt-1 text-xs text-neutral-700">Réf. {reservation.reference}</p><span className={"mt-3 inline-flex rounded-full border px-2.5 py-1 text-[11px] font-semibold " + statusStyle(status)}>{status}</span></div>
                    <div className="flex gap-5 text-right"><div><p className="text-[10px] uppercase tracking-wide text-neutral-700">Total</p><p className="mt-1 text-sm font-bold text-neutral-900">{formatPrice(reservation.totalPrice)}</p></div><div><p className="text-[10px] uppercase tracking-wide text-neutral-700">Acompte 50 %</p><p className="mt-1 text-sm font-bold text-neutral-900">{formatPrice(reservation.depositAmount)}</p></div></div>
                  </div>
                  <p className="mt-3 text-xs leading-5 text-neutral-700">{reservation.balancePaid ? "Réservation réglée en totalité." : reservation.depositPaid ? (reservation.stockAvailable ? "Produit disponible. Vous pouvez régler le solde." : "En attente de réapprovisionnement. Votre acompte reste lié à la réservation.") : "Payez l’acompte pour confirmer la réservation."}</p>
                  {!reservation.depositPaid && reservation.depositOrderRef && <button type="button" onClick={() => openPayment({ orderRef: reservation.depositOrderRef, amount: reservation.depositAmount, title: "Acompte de réservation" })} className="mt-4 flex w-full items-center justify-center gap-2 monochrome-cta rounded-xl bg-white px-4 py-3 text-sm font-bold text-black transition hover:bg-neutral-200"><WalletCards className="h-4 w-4" /> Payer l’acompte de 50 %</button>}
                  {reservation.depositPaid && !reservation.balancePaid && <button type="button" disabled={!reservation.stockAvailable} onClick={() => handlePayBalance(reservation)} className="monochrome-cta mt-4 w-full rounded-xl bg-white px-4 py-3 text-sm font-bold text-black transition hover:bg-neutral-200 disabled:cursor-not-allowed disabled:bg-white disabled:text-neutral-700">{reservation.stockAvailable ? "Payer le solde · " + formatPrice(reservation.remainingAmount) : "En attente du réapprovisionnement"}</button>}
                </article>
              );
            }) : <div className="rounded-3xl border border-neutral-200 bg-white px-5 py-12 text-center"><PackageCheck className="mx-auto h-8 w-8 text-neutral-700" /><p className="mt-3 font-semibold text-neutral-700">{reservations.length ? "Aucune réservation dans ce filtre." : "Aucune réservation pour le moment."}</p><p className="mt-1 text-sm text-neutral-700">Vos réservations apparaîtront ici dès qu’elles seront créées.</p></div>}
          </section>
        ) : (
          <section className="space-y-4">
            <section aria-label="Carte de récompenses et code de parrainage" className="relative isolate aspect-[758/378] overflow-hidden rounded-[28px] border border-neutral-200 bg-white shadow-sm">
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-b from-black/5 via-transparent to-black/10" />
              <img src="/images/client-rewards-card.svg" alt="Mes récompenses : 10 % de cashback sur vos achats confirmés et 20 % sur les achats effectués avec votre code." className="absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-x-0 top-[68.5%] z-10 flex h-[28.5%] items-center gap-2 border-t border-neutral-200 bg-white px-[5.5%] sm:gap-3 sm:px-[6.5%]">
                <Tag aria-hidden="true" className="h-[42%] w-[8%] shrink-0 text-neutral-900 sm:w-[6%]" />
                <span className="shrink-0 whitespace-nowrap text-[clamp(.65rem,3.1vw,1rem)] text-neutral-700">Votre code :</span>
                <strong className="min-w-0 flex-1 truncate font-sans text-[clamp(.7rem,3.2vw,1.05rem)] font-extrabold leading-none tracking-tight text-neutral-900">{rewards?.referralCode || "…"}</strong>
                <button type="button" onClick={copierCode} disabled={!rewards?.referralCode} aria-label={copyNotice || "Copier votre code de parrainage"} className="flex h-[76%] shrink-0 items-center justify-center gap-1.5 rounded-full border border-violet-300/90 px-3 text-violet-300 transition hover:bg-violet-400/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 disabled:cursor-default disabled:opacity-50 sm:gap-2 sm:px-5">
                  <Copy aria-hidden="true" className="h-[42%] w-4 shrink-0 sm:w-5" />
                  <span className="text-[clamp(.7rem,3.2vw,1rem)] font-semibold">{copyNotice || "Copier"}</span>
                </button>
              </div>
            </section>

            <section className="rounded-[24px] border border-neutral-200 bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-lg font-extrabold">Détail des récompenses</h3><label className="relative"><span className="sr-only">Filtrer les commandes</span><select value={historyFilter} onChange={(event) => { setHistoryFilter(event.target.value); setShowAllHistory(false); }} className="appearance-none rounded-xl border border-neutral-200 bg-neutral-50 py-2 pl-3 pr-8 text-xs font-semibold text-neutral-700 outline-none focus:border-neutral-500"><option value="all">Toutes les commandes</option><option value="earned">Avec récompense</option><option value="pending">Sans récompense</option></select><ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-700" /></label></div>
              <div role="tablist" aria-label="Type de récompenses" className="mt-4 grid grid-cols-2 rounded-xl bg-neutral-50 p-1"><button type="button" role="tab" aria-selected={historyTab === "purchases"} onClick={() => { setHistoryTab("purchases"); setExpandedHistory(""); setShowAllHistory(false); }} className={historyTab === "purchases" ? "rounded-lg bg-white px-2 py-2.5 text-xs font-bold text-neutral-900" : "rounded-lg px-2 py-2.5 text-xs font-semibold text-neutral-700"}>Mes commandes ({purchaseRows.length})</button><button type="button" role="tab" aria-selected={historyTab === "referrals"} onClick={() => { setHistoryTab("referrals"); setExpandedHistory(""); setShowAllHistory(false); }} className={historyTab === "referrals" ? "rounded-lg bg-white px-2 py-2.5 text-xs font-bold text-neutral-900" : "rounded-lg px-2 py-2.5 text-xs font-semibold text-neutral-700"}>Avec mon code ({referralRows.length})</button></div>
              <div className="mt-4 grid grid-cols-[45px_minmax(0,1fr)_auto] gap-2 border-b border-neutral-200 px-2 py-2 text-[10px] font-bold uppercase tracking-wide text-neutral-700 sm:grid-cols-[55px_minmax(0,2fr)_1fr_1fr_1fr]"><span>#</span><span>Commande</span><span className="hidden sm:block">Date</span><span className="hidden sm:block">Achat</span><span className="text-right sm:text-left">Gain</span></div>
              {!displayedRows.length ? <p className="py-10 text-center text-sm text-neutral-700">Aucune commande dans cette sélection.</p> : <div className="divide-y divide-[#1A1A1A]">{displayedRows.map((row) => <article key={row.id} className="grid grid-cols-[45px_minmax(0,1fr)_auto] items-center gap-2 px-2 py-3 sm:grid-cols-[55px_minmax(0,2fr)_1fr_1fr_1fr]"><span className="text-[10px] font-bold text-neutral-700">#{String(row.reference || "").slice(-6)}</span><span className="min-w-0"><strong className="block truncate text-xs font-semibold text-neutral-900 sm:text-sm">{row.title}</strong><span className="mt-1 block text-[10px] text-neutral-700 sm:hidden">{formatDate(row.date)} · Achat {formatPrice(row.amount)}</span></span><span className="hidden text-xs text-neutral-700 sm:block">{formatDate(row.date)}</span><span className="hidden text-xs font-semibold text-neutral-700 sm:block">{formatPrice(row.amount)}</span><span className="text-right text-xs font-bold text-emerald-400">{Number(row.gain || 0) ? "+" + formatPrice(row.gain) : "—"}</span></article>)}</div>}
              {visibleRows.length > 4 && <button type="button" onClick={() => setShowAllHistory((value) => !value)} className="mt-4 w-full rounded-xl border border-neutral-200 px-4 py-3 text-sm font-semibold text-neutral-700 transition hover:border-neutral-600">{showAllHistory ? "Voir moins" : "Voir plus"}</button>}
            </section>
            <section className="rounded-[24px] border border-neutral-200 bg-white p-4 sm:p-5"><h3 className="text-lg font-extrabold">Demande de retrait</h3><form onSubmit={handleWithdrawal} className="mt-4 space-y-3"><label className="block text-xs font-semibold text-neutral-700">Montant<input required min={2000} max={rewards?.balance || 0} type="number" step="1" value={withdrawalForm.amount} onChange={(event) => setWithdrawalForm((current) => ({ ...current, amount: event.target.value }))} placeholder="Montant (minimum 2 000 F)" className="mt-1.5 h-12 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-4 text-sm text-neutral-900 outline-none placeholder:text-neutral-700 focus:border-neutral-500" /></label><label className="block text-xs font-semibold text-neutral-700">Numéro Mobile Money<input required inputMode="tel" value={withdrawalForm.payoutNumber} onChange={(event) => setWithdrawalForm((current) => ({ ...current, payoutNumber: event.target.value }))} placeholder="+229 60 50 63 20" className="mt-1.5 h-12 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-4 text-sm text-neutral-900 outline-none placeholder:text-neutral-700 focus:border-neutral-500" /></label><p className="text-xs text-neutral-700">Disponible : {formatPrice(rewards?.balance || 0)} · Minimum de retrait : 2 000 FCFA.</p>{error && <p role="alert" className="text-sm text-rose-300">{error}</p>}<button disabled={withdrawalBusy || Number(rewards?.balance || 0) < 2000} className="monochrome-cta w-full rounded-xl bg-white px-4 py-3 text-sm font-bold text-black transition hover:bg-neutral-200 disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-700">{withdrawalBusy ? "Envoi de la demande…" : "Demander le retrait"}</button></form><div className="mt-4 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3"><p className="text-xs text-neutral-700">Montants transférés</p><p className="mt-1 text-sm font-bold text-neutral-900">{completedWithdrawals.length} retrait{completedWithdrawals.length > 1 ? "s" : ""} · {formatPrice(completedWithdrawalTotal)}</p></div></section>
          </section>
        )}

        {notice && <p role="status" className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-700">{notice}</p>}
        {error && !reservationIntent && activeSection === "reservations" && <p role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">{error}</p>}
      </div>

      {paymentOpen && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setPaymentOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="mtechpay-title" className="payment-sheet max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] border border-neutral-200 bg-white p-5 text-neutral-900 shadow-2xl sm:rounded-[28px] sm:p-6">
            <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-black tracking-[0.18em] text-neutral-900">MTECHPAY</p><h2 id="mtechpay-title" className="mt-1 text-xl font-extrabold">{paymentStatus === "CONFIRMED" ? "Acompte confirmé" : "Payer la réservation"}</h2><p className="mt-1 text-sm text-neutral-700">{paymentTitle}</p></div><button type="button" onClick={() => setPaymentOpen(false)} aria-label="Fermer le paiement" className="rounded-full border border-neutral-200 p-2 text-neutral-700 hover:text-neutral-900"><X className="h-4 w-4" /></button></div>
            {paymentStatus === "CONFIRMED" ? <div className="py-8 text-center"><span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-neutral-50 text-neutral-900"><CheckCircle2 className="h-8 w-8" /></span><p className="mt-4 text-lg font-bold">Paiement confirmé</p><p className="mt-2 text-sm text-neutral-700">Votre réservation est à jour dans votre compte.</p><button type="button" onClick={async () => { setPaymentOpen(false); await refreshAccountData().catch(() => {}); }} className="mt-5 w-full monochrome-cta rounded-xl bg-white px-4 py-3 text-sm font-bold text-black">Terminé</button></div> : paymentStatus === "PENDING" || paymentStatus === "VERIFYING" ? <div className="py-8 text-center"><LoaderCircle className="mx-auto h-8 w-8 animate-spin text-neutral-900" /><p className="mt-4 font-bold">Vérification du paiement</p><p className="mt-2 text-sm text-neutral-700">Validez la demande sur votre téléphone. Cette fenêtre se mettra à jour automatiquement.</p></div> : paymentLoading ? <div className="py-10 text-center"><LoaderCircle className="mx-auto h-7 w-7 animate-spin text-neutral-900" /><p className="mt-3 text-sm text-neutral-700">Chargement des moyens de paiement…</p></div> : <form onSubmit={handlePayment} className="mt-5 space-y-4"><div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4"><p className="text-xs text-neutral-700">Montant exact à payer</p><p className="mt-1 text-2xl font-black text-neutral-900">{formatPrice(paymentAmount)}</p></div><label className="block text-xs font-semibold text-neutral-700">Numéro Mobile Money<div className="mt-1.5 flex h-12 items-center overflow-hidden rounded-xl border border-neutral-200 bg-neutral-50 focus-within:border-neutral-500"><span className="border-r border-neutral-200 px-3 text-sm font-bold text-neutral-900">+229</span><input required type="tel" inputMode="numeric" minLength={8} value={paymentPhone} onChange={(event) => setPaymentPhone(event.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="60 50 63 20" className="h-full min-w-0 flex-1 bg-transparent px-3 text-base text-neutral-900 outline-none placeholder:text-neutral-700" /></div></label><fieldset><legend className="mb-2 text-xs font-semibold text-neutral-700">Opérateur</legend><div className="grid grid-cols-2 gap-2">{paymentMethods.map((method) => <button key={method.id} type="button" aria-pressed={selectedMethod === method.id} onClick={() => setSelectedMethod(method.id)} className={selectedMethod === method.id ? "payment-operator-active rounded-xl border border-neutral-900 bg-neutral-900 p-3 text-left text-sm font-bold text-white" : "rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-left text-sm font-semibold text-neutral-700"}>{method.id === "mtn_open" ? "MTN MoMo" : method.id === "moov" ? "Moov Money" : method.label}</button>)}</div></fieldset>{paymentError && <p role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-sm text-rose-300">{paymentError}</p>}<button type="submit" disabled={paymentBusy || !selectedMethod || paymentPhone.replace(/\D/g, "").length < 8} className="flex w-full items-center justify-center gap-2 monochrome-cta rounded-xl bg-white px-4 py-3.5 text-sm font-extrabold text-black transition hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-50">{paymentBusy ? <><LoaderCircle className="h-4 w-4 animate-spin" /> Préparation…</> : <>Confirmer le paiement de {formatPrice(paymentAmount)} <ArrowRight className="h-4 w-4" /></>}</button><p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-neutral-700"><ShieldCheck className="h-3.5 w-3.5 text-neutral-900" /> Paiement traité de manière sécurisée par Mtechpay.</p></form>}
          </section>
        </div>
      )}
      <button type="button" data-theme={accountTheme} aria-label={accountTheme === "dark" ? "Passer en mode clair" : "Passer en mode sombre"} aria-pressed={accountTheme === "dark"} onClick={() => setAccountTheme(accountTheme === "dark" ? "light" : "dark")} className="account-theme-toggle fixed bottom-5 right-5 z-[70] flex h-12 w-12 items-center justify-center rounded-full border shadow-lg transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-neutral-500"><span className="sr-only">{accountTheme === "dark" ? "Mode clair" : "Mode sombre"}</span>{accountTheme === "dark" ? <Sun aria-hidden="true" className="h-5 w-5" /> : <Moon aria-hidden="true" className="h-5 w-5" />}</button>
    </main>
  );
}
