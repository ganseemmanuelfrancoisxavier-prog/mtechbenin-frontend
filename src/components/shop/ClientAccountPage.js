"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight, Check, CheckCircle2, ChevronDown, Clock3, Copy, LoaderCircle,
  LogOut, PackageCheck, ShieldCheck, Smartphone, Tag, UserRound, WalletCards, X,
} from "lucide-react";
import { clientAccountApi } from "@/lib/clientAccountApi";
import { paymentsApi } from "@/lib/api";
import accountStyles from "./ClientAccountPage.module.css";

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
  if (status === "Acompte à payer") return "border-amber-200 bg-amber-50 text-amber-700";
  return "border-neutral-200 bg-neutral-100 text-neutral-700";
}

export default function ClientAccountPage() {
  const router = useRouter();
  const [initialClient] = useState(() => clientAccountApi.getCachedClient());
  const [account, setAccount] = useState(initialClient);
  const [orders, setOrders] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [rewards, setRewards] = useState(null);
  const [loading, setLoading] = useState(!initialClient);
  const [sessionTimedOut, setSessionTimedOut] = useState(false);
  const [activeSection, setActiveSection] = useState("rewards");
  const [scrollToWithdrawal, setScrollToWithdrawal] = useState(false);
  const [withdrawalOpen, setWithdrawalOpen] = useState(false);
  const [reservationFilter, setReservationFilter] = useState("Toutes");
  const [orderTypeFilter, setOrderTypeFilter] = useState("products");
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

  useEffect(() => {
    if (!account) return undefined;
    const frame = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [account]);

  useEffect(() => {
    if (!scrollToWithdrawal || activeSection !== "rewards") return undefined;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById("withdrawal-request")?.scrollIntoView({ behavior: "smooth", block: "start" });
      setScrollToWithdrawal(false);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [scrollToWithdrawal, activeSection]);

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
        kind: "products",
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
      kind: "subscriptions",
      reference: order.id,
      title: (order.service?.name || "Abonnement") + " — " + (order.plan?.label || "Formule"),
      serviceName: order.service?.name || "Abonnement",
      planLabel: order.plan?.label || "Formule",
      startDate: order.payment?.paidAt || order.createdAt,
      endDate: order.expiresAt,
      lifetime: Boolean(order.plan?.aVie),
      amount: cashbackByOrder.get(order.id)?.saleAmount || order.amount,
      gain: cashbackByOrder.get(order.id)?.amount || 0,
      date: order.createdAt,
      status: order.status,
    })),
  ].sort((a, b) => new Date(b.date) - new Date(a.date)), [orders, subscriptions, cashbackByOrder]);
  const visibleOrders = purchaseRows.filter((order) => order.kind === orderTypeFilter);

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
    return <main aria-busy="true" className="flex min-h-[70vh] items-center justify-center bg-white px-4 pt-16 text-neutral-900"><div className="flex items-center gap-3 rounded-2xl bg-white px-5 py-4"><span className="h-5 w-5 animate-spin rounded-full border-2 border-neutral-300 border-t-emerald-600" aria-hidden="true" /><p className="text-sm font-semibold">Chargement de votre compte…</p></div></main>;
  }

  if (!account) {
    return (
      <main className="min-h-[70vh] bg-white px-4 py-10 pt-8 text-neutral-900 sm:py-14">
        <div className="mx-auto max-w-xl">
          <section className="mb-5 rounded-[28px] border border-neutral-200 bg-white p-5 sm:p-7">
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
              {codeSent && <><h2 className="text-lg font-bold">Vérifiez votre numéro</h2><p className="mt-1 text-sm text-neutral-700">Saisissez le code à 6 chiffres envoyé sur WhatsApp.</p></>}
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
                {error && <p role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-sm text-rose-700">{error}</p>}
                {notice && <p role="status" className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-800">{notice}</p>}
                <button type="submit" disabled={sending || verifying} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-bold text-black transition hover:bg-emerald-400 disabled:opacity-50">{sending || verifying ? "Veuillez patienter…" : codeSent ? "Vérifier et ouvrir mon compte" : "Recevoir mon code"}{!(sending || verifying) && <ArrowRight className="h-4 w-4" />}</button>
              </form>
              <div className="mt-5 flex items-start gap-2 rounded-2xl bg-neutral-50 p-3 text-xs leading-relaxed text-neutral-700"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />Le code confirme que vous possédez ce numéro. Ne le partagez avec personne.</div>
            </section>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className={`${accountStyles.accountPage} min-h-screen bg-white px-4 pb-28 pt-5 text-neutral-900 sm:px-6 sm:pb-28`}>
      <div className="mx-auto max-w-3xl space-y-5">
        <div>
          <div className={accountStyles.rewardCard} aria-label="Carte de récompenses">
            <div className={accountStyles.cardTop}>
              <span aria-hidden="true" className={accountStyles.rings}><i /><i /></span>
            </div>
            <div className={accountStyles.chipRow} aria-hidden="true">
              <svg className={accountStyles.chip} viewBox="0 0 70 54"><defs><linearGradient id="rewardChipGold" x2="1" y2="1"><stop stopColor="#f6dfac"/><stop offset="1" stopColor="#bd9857"/></linearGradient></defs><rect x="1" y="1" width="68" height="52" rx="10" fill="url(#rewardChipGold)"/><path d="M0 17h19l6 7h20l6-7h19M0 37h19l6-7h20l6 7h19M24 0v15l-5 8v8l5 8v15M46 0v15l5 8v8l-5 8v15M24 15h22M24 39h22" fill="none" stroke="#8d6d36" strokeWidth="1.3"/></svg>
              <svg className={accountStyles.contactless} viewBox="0 0 28 32"><path d="M4 12q4 4 0 8M10 8q8 8 0 16M17 4q12 12 0 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/></svg>
            </div>
            <div className={accountStyles.cardDots} aria-hidden="true">•••• &nbsp;•••• &nbsp;•468</div>
            <div className={accountStyles.cardBottom}>
              <span className={accountStyles.owner}>{account.name}</span>
              <div className={accountStyles.balance}><span>Solde récompense</span><strong>{formatPrice(rewards?.balance || 0)}</strong></div>
            </div>
          </div>
          <div className={accountStyles.cardActions}>
            <button type="button" onClick={() => { setActiveSection("rewards"); if (withdrawalOpen) { setWithdrawalOpen(false); setScrollToWithdrawal(false); } else { setWithdrawalOpen(true); setScrollToWithdrawal(true); } }} aria-expanded={withdrawalOpen} aria-controls="withdrawal-request">Demande de retrait</button>
            <div>
              <button type="button" onClick={handleLogout}><LogOut size={15}/> Déconnexion</button>
            </div>
          </div>
        </div>

        <div className={accountStyles.referral}>
          <span><Tag size={17}/> Code de parrainage <strong>{rewards?.referralCode || "…"}</strong></span>
          <button type="button" onClick={copierCode} disabled={!rewards?.referralCode}><Copy size={15}/> {copyNotice || "Copier"}</button>
        </div>
        <div role="tablist" aria-label="Sections du compte" className={accountStyles.sectionTabs}>
          <button type="button" role="tab" aria-selected={activeSection === "rewards"} onClick={() => { setActiveSection("rewards"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Mes récompenses</button>
          <button type="button" role="tab" aria-selected={activeSection === "reservations"} onClick={() => { setActiveSection("reservations"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Mes réservations</button>
          <button type="button" role="tab" aria-selected={activeSection === "orders"} onClick={() => { setActiveSection("orders"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Mes commandes</button>
        </div>

        {reservationIntent && (
          <section className="rounded-3xl border border-neutral-200 bg-white p-4 sm:p-5">
            <div className="flex items-start gap-3"><span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-neutral-50 text-neutral-900"><PackageCheck className="h-5 w-5" /></span><div><h2 className="font-bold">Votre réservation</h2><p className="mt-1 text-sm leading-6 text-neutral-700">Votre acompte de 50 % confirme la réservation. Suivez la disponibilité depuis votre compte, puis réglez le solde à tout moment dès que le produit est prêt.</p></div></div>
            <button type="button" onClick={handleStartReservation} disabled={reservationBusy} className="mt-4 flex w-full items-center justify-center gap-2 monochrome-cta rounded-2xl bg-white px-4 py-3.5 text-sm font-extrabold text-black transition hover:bg-neutral-200 disabled:opacity-50">{reservationBusy ? <><LoaderCircle className="h-4 w-4 animate-spin" /> Préparation…</> : <>Continuer vers le paiement de l’acompte <ArrowRight className="h-4 w-4" /></>}</button>
            {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
          </section>
        )}



        {activeSection === "reservations" ? (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-black tracking-tight">Mes réservations</h2><p className="mt-1 text-sm text-neutral-700">Suivez la disponibilité et réglez le solde depuis votre compte.</p></div><div className="flex gap-2" aria-label="Filtrer les réservations">{["Toutes", "En attente", "Prêtes"].map((filter) => <button key={filter} type="button" aria-pressed={reservationFilter === filter} onClick={() => setReservationFilter(filter)} className={reservationFilter === filter ? "rounded-full border border-neutral-900 bg-neutral-900 px-3 py-2 text-xs font-bold text-white" : "rounded-full border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-100"}>{filter}</button>)}</div></div>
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
        ) : activeSection === "orders" ? (
          <section className="space-y-4">
            <div>
              <h2 className="text-xl font-black tracking-tight">Mes commandes</h2>
              <div className={accountStyles.orderTypeTabs} role="tablist" aria-label="Type de commande">
                <button type="button" role="tab" aria-selected={orderTypeFilter === "products"} onClick={() => setOrderTypeFilter("products")}>Mes produits <span>{orders.length}</span></button>
                <button type="button" role="tab" aria-selected={orderTypeFilter === "subscriptions"} onClick={() => setOrderTypeFilter("subscriptions")}>Mes abonnements <span>{subscriptions.length}</span></button>
              </div>
              <p className="mt-3 text-sm text-neutral-700">Retrouvez vos achats et leur état.</p>
            </div>
            {visibleOrders.length ? visibleOrders.map((order) => {
              const statusLabels = {
                CONFIRMED: "Paiement confirmé", confirmed: "Paiement confirmé",
                PREPARING: "En préparation", preparing: "En préparation",
                SHIPPED: "En livraison", shipped: "En livraison",
                DELIVERED: "Livrée", delivered: "Livrée",
                CANCELLED: "Annulée", cancelled: "Annulée",
              };
              const status = statusLabels[order.status] || "En traitement";
              const statusTone = ["DELIVERED", "delivered"].includes(order.status)
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : ["CANCELLED", "cancelled"].includes(order.status)
                  ? "border-rose-200 bg-rose-50 text-rose-700"
                  : "border-blue-200 bg-blue-50 text-blue-800";
              if (order.kind === "subscriptions") {
                const startTime = order.startDate ? new Date(order.startDate).getTime() : NaN;
                const endTime = order.endDate ? new Date(order.endDate).getTime() : NaN;
                const hasPeriod = Number.isFinite(startTime) && Number.isFinite(endTime) && endTime > startTime;
                const progress = hasPeriod ? Math.max(0, Math.min(100, ((Date.now() - startTime) / (endTime - startTime)) * 100)) : 0;
                const isExpired = Number.isFinite(endTime) && endTime < Date.now();
                const subscriptionStatus = isExpired ? "Expiré" : order.status === "CONFIRMED" ? "Actif" : status;
                const subscriptionTone = isExpired
                  ? "border-neutral-300 bg-neutral-100 text-neutral-700"
                  : order.status === "CONFIRMED"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : statusTone;
                return (
                  <article key={order.id} className="rounded-[26px] border border-neutral-300 bg-white p-4 shadow-sm sm:p-5">
                    <div className="flex items-center gap-3">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-neutral-100 text-lg font-black text-neutral-800">
                        {order.serviceName.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-base font-extrabold text-neutral-900">{order.serviceName}</h3>
                        <p className="mt-0.5 text-sm text-neutral-700">{order.planLabel}</p>
                      </div>
                      <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${subscriptionTone}`}>{subscriptionStatus}</span>
                    </div>
                    {hasPeriod && <div className="mt-5 h-2 overflow-hidden rounded-full bg-neutral-200" role="progressbar" aria-label="Progression de l’abonnement" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}><div className="h-full rounded-full bg-emerald-600 transition-[width]" style={{ width: `${progress}%` }} /></div>}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
                      <span className="text-neutral-700">Début · {formatDate(order.startDate)}</span>
                      <span className="text-neutral-700">Fin · {order.lifetime ? "À vie" : formatDate(order.endDate)}</span>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-neutral-200 pt-3 text-xs text-neutral-700">
                      <span>Réf. {order.reference}</span><strong className="text-sm text-neutral-900">{formatPrice(order.amount)}</strong>
                    </div>
                  </article>
                );
              }
              return (
                <article key={order.id} className="rounded-[24px] border border-neutral-300 bg-white p-4 shadow-sm sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-bold text-neutral-900">{order.title}</h3>
                      <p className="mt-1 text-xs text-neutral-700">Réf. {order.reference}</p>
                    </div>
                    <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${statusTone}`}>{status}</span>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 pt-3 text-sm">
                    <span className="text-neutral-700">{formatDate(order.date)}</span>
                    <strong className="text-neutral-900">{formatPrice(order.amount)}</strong>
                  </div>
                </article>
              );
            }) : (
              <div className="rounded-3xl border border-neutral-300 bg-neutral-50 px-5 py-12 text-center">
                <PackageCheck className="mx-auto h-8 w-8 text-neutral-600" />
                <p className="mt-3 font-semibold text-neutral-900">{orderTypeFilter === "products" ? "Aucun produit commandé pour le moment." : "Aucun abonnement pour le moment."}</p>
                <p className="mt-1 text-sm text-neutral-700">{orderTypeFilter === "products" ? "Vos achats apparaîtront ici." : "Vos abonnements apparaîtront ici."}</p>
              </div>
            )}
          </section>
        ) : (
          <section className="space-y-4">
            <section className="rounded-[24px] border border-neutral-200 bg-white p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-lg font-extrabold">Détail des récompenses</h3><label className="relative"><span className="sr-only">Filtrer les commandes</span><select value={historyFilter} onChange={(event) => { setHistoryFilter(event.target.value); setShowAllHistory(false); }} className="appearance-none rounded-xl border border-neutral-200 bg-neutral-50 py-2 pl-3 pr-8 text-xs font-semibold text-neutral-700 outline-none focus:border-neutral-500"><option value="all">Toutes les commandes</option><option value="earned">Avec récompense</option><option value="pending">Sans récompense</option></select><ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-700" /></label></div>
              <div role="tablist" aria-label="Type de récompenses" className="mt-4 grid grid-cols-2 rounded-xl bg-neutral-50 p-1"><button type="button" role="tab" aria-selected={historyTab === "purchases"} onClick={() => { setHistoryTab("purchases"); setExpandedHistory(""); setShowAllHistory(false); }} className={historyTab === "purchases" ? "rounded-lg bg-neutral-900 px-2 py-2.5 text-xs font-bold text-white" : "rounded-lg px-2 py-2.5 text-xs font-semibold text-neutral-700"}>Mes commandes ({purchaseRows.length})</button><button type="button" role="tab" aria-selected={historyTab === "referrals"} onClick={() => { setHistoryTab("referrals"); setExpandedHistory(""); setShowAllHistory(false); }} className={historyTab === "referrals" ? "rounded-lg bg-neutral-900 px-2 py-2.5 text-xs font-bold text-white" : "rounded-lg px-2 py-2.5 text-xs font-semibold text-neutral-700"}>Avec mon code ({referralRows.length})</button></div>
              <div className="mt-4 grid grid-cols-[45px_minmax(0,1fr)_auto] gap-2 border-b border-neutral-200 px-2 py-2 text-[10px] font-bold uppercase tracking-wide text-neutral-700 sm:grid-cols-[55px_minmax(0,2fr)_1fr_1fr_1fr]"><span>#</span><span>Commande</span><span className="hidden sm:block">Date</span><span className="hidden sm:block">Achat</span><span className="text-right sm:text-left">Gain</span></div>
              {!displayedRows.length ? <p className="py-10 text-center text-sm text-neutral-700">Aucune commande dans cette sélection.</p> : <div className="divide-y divide-neutral-200">{displayedRows.map((row) => <article key={row.id} className="grid grid-cols-[45px_minmax(0,1fr)_auto] items-center gap-2 px-2 py-3 sm:grid-cols-[55px_minmax(0,2fr)_1fr_1fr_1fr]"><span className="text-[10px] font-bold text-neutral-700">#{String(row.reference || "").slice(-6)}</span><span className="min-w-0"><strong className="block truncate text-xs font-semibold text-neutral-900 sm:text-sm">{row.title}</strong><span className="mt-1 block text-[10px] text-neutral-700 sm:hidden">{new Date(row.date).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "2-digit" })} · <span className="font-semibold text-neutral-900">Achat {formatPrice(row.amount)}</span></span></span><span className="hidden text-xs text-neutral-700 sm:block">{new Date(row.date).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "2-digit" })}</span><span className="hidden text-xs font-semibold text-neutral-900 sm:block">{formatPrice(row.amount)}</span><span className="text-right text-xs font-bold text-emerald-700">{Number(row.gain || 0) ? "+" + formatPrice(row.gain) : "—"}</span></article>)}</div>}
              {visibleRows.length > 4 && <button type="button" onClick={() => setShowAllHistory((value) => !value)} className="mt-4 w-full rounded-xl border border-neutral-200 px-4 py-3 text-sm font-semibold text-neutral-700 transition hover:border-neutral-600">{showAllHistory ? "Voir moins" : "Voir plus"}</button>}
            </section>
            {withdrawalOpen && <section id="withdrawal-request" className="scroll-mt-24 rounded-[24px] border border-neutral-200 bg-white p-4 sm:p-5"><h3 className="text-lg font-extrabold">Demande de retrait</h3><form onSubmit={handleWithdrawal} className="mt-4 space-y-3"><label className="block text-xs font-semibold text-neutral-700">Montant<input required min={2000} max={rewards?.balance || 0} type="number" step="1" value={withdrawalForm.amount} onChange={(event) => setWithdrawalForm((current) => ({ ...current, amount: event.target.value }))} placeholder="Montant (minimum 2 000 F)" className="mt-1.5 h-12 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-4 text-sm text-neutral-900 outline-none placeholder:text-neutral-700 focus:border-neutral-500" /></label><label className="block text-xs font-semibold text-neutral-700">Numéro Mobile Money<input required inputMode="tel" value={withdrawalForm.payoutNumber} onChange={(event) => setWithdrawalForm((current) => ({ ...current, payoutNumber: event.target.value }))} placeholder="+229 60 50 63 20" className="mt-1.5 h-12 w-full rounded-xl border border-neutral-200 bg-neutral-50 px-4 text-sm text-neutral-900 outline-none placeholder:text-neutral-700 focus:border-neutral-500" /></label><p className="text-xs text-neutral-700">Disponible : {formatPrice(rewards?.balance || 0)} · Minimum de retrait : 2 000 FCFA.</p>{error && <p role="alert" className="text-sm text-rose-700">{error}</p>}<button disabled={withdrawalBusy || Number(rewards?.balance || 0) < 2000} className="monochrome-cta w-full rounded-xl bg-white px-4 py-3 text-sm font-bold text-black transition hover:bg-neutral-200 disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:text-neutral-700">{withdrawalBusy ? "Envoi de la demande…" : "Demander le retrait"}</button></form><div className="mt-4 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3"><p className="text-xs text-neutral-700">Montants transférés</p><p className="mt-1 text-sm font-bold text-neutral-900">{completedWithdrawals.length} retrait{completedWithdrawals.length > 1 ? "s" : ""} · {formatPrice(completedWithdrawalTotal)}</p></div></section>}
          </section>
        )}

        {notice && <p role="status" className="rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-700">{notice}</p>}
        {error && !reservationIntent && activeSection === "reservations" && <p role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-700">{error}</p>}
      </div>

      {paymentOpen && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setPaymentOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="mtechpay-title" className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] border border-neutral-200 bg-white p-5 text-neutral-900 shadow-2xl sm:rounded-[28px] sm:p-6">
            <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-black tracking-[0.18em] text-neutral-900">MTECHPAY</p><h2 id="mtechpay-title" className="mt-1 text-xl font-extrabold">{paymentStatus === "CONFIRMED" ? "Acompte confirmé" : "Payer la réservation"}</h2><p className="mt-1 text-sm text-neutral-700">{paymentTitle}</p></div><button type="button" onClick={() => setPaymentOpen(false)} aria-label="Fermer le paiement" className="rounded-full border border-neutral-200 p-2 text-neutral-700 hover:text-neutral-900"><X className="h-4 w-4" /></button></div>
            {paymentStatus === "CONFIRMED" ? <div className="py-8 text-center"><span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-neutral-50 text-neutral-900"><CheckCircle2 className="h-8 w-8" /></span><p className="mt-4 text-lg font-bold">Paiement confirmé</p><p className="mt-2 text-sm text-neutral-700">Votre réservation est à jour dans votre compte.</p><button type="button" onClick={async () => { setPaymentOpen(false); await refreshAccountData().catch(() => {}); }} className="mt-5 w-full monochrome-cta rounded-xl bg-white px-4 py-3 text-sm font-bold text-black">Terminé</button></div> : paymentStatus === "PENDING" || paymentStatus === "VERIFYING" ? <div className="py-8 text-center"><LoaderCircle className="mx-auto h-8 w-8 animate-spin text-neutral-900" /><p className="mt-4 font-bold">Vérification du paiement</p><p className="mt-2 text-sm text-neutral-700">Validez la demande sur votre téléphone. Cette fenêtre se mettra à jour automatiquement.</p></div> : paymentLoading ? <div className="py-10 text-center"><LoaderCircle className="mx-auto h-7 w-7 animate-spin text-neutral-900" /><p className="mt-3 text-sm text-neutral-700">Chargement des moyens de paiement…</p></div> : <form onSubmit={handlePayment} className="mt-5 space-y-4"><div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4"><p className="text-xs text-neutral-700">Montant exact à payer</p><p className="mt-1 text-2xl font-black text-neutral-900">{formatPrice(paymentAmount)}</p></div><label className="block text-xs font-semibold text-neutral-700">Numéro Mobile Money<div className="mt-1.5 flex h-12 items-center overflow-hidden rounded-xl border border-neutral-200 bg-neutral-50 focus-within:border-neutral-500"><span className="border-r border-neutral-200 px-3 text-sm font-bold text-neutral-900">+229</span><input required type="tel" inputMode="numeric" minLength={8} value={paymentPhone} onChange={(event) => setPaymentPhone(event.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="60 50 63 20" className="h-full min-w-0 flex-1 bg-transparent px-3 text-base text-neutral-900 outline-none placeholder:text-neutral-700" /></div></label><fieldset><legend className="mb-2 text-xs font-semibold text-neutral-700">Opérateur</legend><div className="grid grid-cols-2 gap-2">{paymentMethods.map((method) => <button key={method.id} type="button" aria-pressed={selectedMethod === method.id} onClick={() => setSelectedMethod(method.id)} className={selectedMethod === method.id ? "rounded-xl border border-neutral-900 bg-neutral-900 p-3 text-left text-sm font-bold text-white" : "rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-left text-sm font-semibold text-neutral-700"}>{method.id === "mtn_open" ? "MTN MoMo" : method.id === "moov" ? "Moov Money" : method.label}</button>)}</div></fieldset>{paymentError && <p role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-sm text-rose-700">{paymentError}</p>}<button type="submit" disabled={paymentBusy || !selectedMethod || paymentPhone.replace(/\D/g, "").length < 8} className="flex w-full items-center justify-center gap-2 monochrome-cta rounded-xl bg-white px-4 py-3.5 text-sm font-extrabold text-black transition hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-50">{paymentBusy ? <><LoaderCircle className="h-4 w-4 animate-spin" /> Préparation…</> : <>Confirmer le paiement de {formatPrice(paymentAmount)} <ArrowRight className="h-4 w-4" /></>}</button><p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-neutral-700"><ShieldCheck className="h-3.5 w-3.5 text-neutral-900" /> Paiement traité de manière sécurisée par Mtechpay.</p></form>}
          </section>
        </div>
      )}

    </main>
  );
}
