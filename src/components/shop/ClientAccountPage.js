"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Clock3, LogOut, ShieldCheck, UserRound, ChevronDown, ChevronRight, House, Coins, Smartphone, Tag, Copy } from "lucide-react";
import { clientAccountApi } from "@/lib/clientAccountApi";

const formatPrice = (value) => `${Number(value || 0).toLocaleString("fr-FR")} FCFA`;
const formatDate = (value) => value
  ? new Date(value).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" })
  : "";

export default function ClientAccountPage() {
  const router = useRouter();
  const [initialClient] = useState(() => clientAccountApi.getCachedClient());
  const [account, setAccount] = useState(initialClient);
  const [orders, setOrders] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [reservationIntent, setReservationIntent] = useState("");
  const [reservationBusy, setReservationBusy] = useState(false);
  const [balanceBusy, setBalanceBusy] = useState("");
  const [rewards, setRewards] = useState(null);
  const [withdrawalForm, setWithdrawalForm] = useState({ amount: "", payoutNumber: "" });
  const [withdrawalBusy, setWithdrawalBusy] = useState(false);
  const [loading, setLoading] = useState(!initialClient);
  const [sessionTimedOut, setSessionTimedOut] = useState(false);
  const sessionAttempt = useRef(0);
  const mountedRef = useRef(false);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [notice, setNotice] = useState("");
  const [copyNotice, setCopyNotice] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState({ name: "", whatsapp: "+229 ", email: "", code: "" });

  const chargerHistorique = async () => {
    const [data, reservationData] = await Promise.all([clientAccountApi.orders(), clientAccountApi.reservations()]);
    setOrders(data.orders || []);
    setSubscriptions(data.subscriptions || []);
    setReservations(reservationData.reservations || []);
  };

  const verifierSession = async ({
    showLoading = true,
    hasCachedAccount = false,
  } = {}) => {
    const attempt = ++sessionAttempt.current;
    if (showLoading) setLoading(true);
    setSessionTimedOut(false);
    let timeoutId;
    const request = clientAccountApi.me();
    try {
      const result = await Promise.race([
        request,
        new Promise((resolve) => {
          timeoutId = window.setTimeout(() => resolve({ timedOut: true }), 12000);
        }),
      ]);
      if (!mountedRef.current || attempt !== sessionAttempt.current) return;
      if (result?.timedOut) {
        // Le compte déjà vérifié reste visible pendant que l'API termine.
        setSessionTimedOut(!hasCachedAccount);
        request.then(({ client }) => {
          if (!mountedRef.current || attempt !== sessionAttempt.current) return;
          setAccount(client);
          clientAccountApi.cacheClient(client);
          setSessionTimedOut(false);
          clientAccountApi.rewards().then(setRewards).catch(() => {});
          chargerHistorique().catch(() => {});
        }).catch(() => {});
        return;
      }
      setAccount(result.client);
      clientAccountApi.cacheClient(result.client);
      clientAccountApi.rewards().then(setRewards).catch(() => {});
      chargerHistorique().catch(() => {});
    } catch (err) {
      if (mountedRef.current && attempt === sessionAttempt.current) {
        if (err?.status === 401 || err?.status === 404) {
          clientAccountApi.clearCachedClient();
          setAccount(null);
          setSessionTimedOut(false);
        } else if (!hasCachedAccount) {
          setSessionTimedOut(true);
        }
      }
    } finally {
      window.clearTimeout(timeoutId);
      if (mountedRef.current && attempt === sessionAttempt.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    setReservationIntent(new URLSearchParams(window.location.search).get("reservation") || "");
    verifierSession({
      showLoading: !initialClient,
      hasCachedAccount: Boolean(initialClient),
    });
    return () => {
      mountedRef.current = false;
      sessionAttempt.current += 1;
    };
  }, []);


  const handleStartReservation = async () => {
    if (!account || !reservationIntent || reservationBusy) return;
    setError("");
    let intent;
    try {
      intent = JSON.parse(reservationIntent);
    } catch {
      setError("Cette demande de réservation est invalide. Retournez sur la fiche du produit et réessayez.");
      return;
    }
    setReservationBusy(true);
    try {
      const result = await clientAccountApi.createReservation(intent);
      router.push(`/paiement?orderRef=${encodeURIComponent(result.orderRef)}`);
    } catch (err) {
      setError(err.message || "Impossible de préparer votre réservation.");
    } finally {
      setReservationBusy(false);
    }
  };

  const handlePayReservationBalance = async (reservation) => {
    setError("");
    setBalanceBusy(reservation.id);
    try {
      const result = await clientAccountApi.createReservationBalance(reservation.id);
      router.push(`/paiement?orderRef=${encodeURIComponent(result.orderRef)}`);
    } catch (err) {
      setError(err.message || "Le solde ne peut pas encore être payé.");
      await chargerHistorique().catch(() => {});
    } finally {
      setBalanceBusy("");
    }
  };

  const mettreAJour = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  const handleDemanderCode = async (event) => {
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
      setNotice(`${result.message} Saisissez le code à 6 chiffres reçu.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const handleVerifierCode = async (event) => {
    event.preventDefault();
    setError("");
    setVerifying(true);
    try {
      const result = await clientAccountApi.verifyCode({ whatsapp: form.whatsapp, code: form.code });
      setAccount(result.client);
      clientAccountApi.cacheClient(result.client);
      await clientAccountApi.rewards().then(setRewards).catch(() => {});
      await chargerHistorique().catch(() => {});
      setNotice("Votre compte est prêt. Votre numéro WhatsApp est vérifié.");
    } catch (err) {
      setError(err.message);
    } finally {
      setVerifying(false);
    }
  };

  const handleDeconnexion = async () => {
    await clientAccountApi.logout().catch(() => {});
    setAccount(null);
    setOrders([]);
    setSubscriptions([]);
    setRewards(null);
    setCodeSent(false);
    setForm({ name: "", whatsapp: "+229 ", email: "", code: "" });
    setNotice("Vous êtes déconnecté.");
    setError("");
  };

  const handleWithdrawal = async (event) => {
    event.preventDefault(); setError(""); setNotice(""); setWithdrawalBusy(true);
    try {
      await clientAccountApi.requestWithdrawal({ amount: Number(withdrawalForm.amount), payoutNumber: withdrawalForm.payoutNumber });
      setRewards(await clientAccountApi.rewards()); setWithdrawalForm({ amount: "", payoutNumber: "" });
      setNotice("Votre demande de retrait a été envoyée.");
    } catch (err) { setError(err.message); }
    finally { setWithdrawalBusy(false); }
  };

  const [historyTab, setHistoryTab] = useState("purchases");
  const [historyFilter, setHistoryFilter] = useState("all");
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [expandedHistory, setExpandedHistory] = useState("");
  useEffect(() => {
    if (!copyNotice) return undefined;
    const timeout = window.setTimeout(() => setCopyNotice(""), 2200);
    return () => window.clearTimeout(timeout);
  }, [copyNotice]);
  const cashbackByOrder = new Map((rewards?.entries || []).filter((entry) => entry.type === "CASHBACK").map((entry) => [entry.orderRef, entry]));
  const purchaseRows = [
    ...orders.map((order) => {
      const reward = cashbackByOrder.get(order.reference);
      return {
        id: order.reference,
        reference: order.reference,
        title: order.items?.map((item) => `${item.productName} ×${item.quantity}`).join(", ") || "Commande",
        amount: reward?.saleAmount || order.total,
        gain: reward?.amount || 0,
        date: order.createdAt,
        status: order.status,
        details: reward?.details || "Récompense créditée après confirmation du paiement.",
      };
    }),
    ...subscriptions.map((order) => {
      const reward = cashbackByOrder.get(order.id);
      return {
        id: order.id,
        reference: order.id,
        title: `${order.service?.name || "Abonnement"} · ${order.plan?.label || "Formule"}`,
        amount: reward?.saleAmount || order.amount,
        gain: reward?.amount || 0,
        date: order.createdAt,
        status: order.status,
        details: reward?.details || (order.expiresAt ? `Expiration : ${formatDate(order.expiresAt)}` : "Récompense créditée après confirmation du paiement."),
      };
    }),
  ].sort((a, b) => new Date(b.date) - new Date(a.date));
  const referralRows = (rewards?.entries || []).filter((entry) => entry.type === "REFERRAL").map((entry) => ({
    id: entry.id,
    reference: entry.orderRef || entry.id,
    title: "Achat effectué avec votre code",
    amount: entry.saleAmount || 0,
    gain: entry.amount,
    date: entry.createdAt,
    status: "CONFIRMED",
    details: entry.details || "Commission de parrainage de 20 %.",
  }));
  const activeHistory = historyTab === "purchases" ? purchaseRows : referralRows;
  const visibleHistory = activeHistory.filter((row) => historyFilter === "all" || (historyFilter === "earned" ? row.gain > 0 : row.gain === 0));
  const displayedHistory = showAllHistory ? visibleHistory : visibleHistory.slice(0, 4);
  const completedWithdrawals = (rewards?.withdrawals || []).filter((withdrawal) => ["PAID", "TRANSFERRED"].includes(withdrawal.status));
  const completedWithdrawalTotal = completedWithdrawals.reduce((total, withdrawal) => total + Number(withdrawal.amount || 0), 0);
  const copierCode = async () => {
    try {
      await navigator.clipboard.writeText(rewards.referralCode);
      setCopyNotice("Code copié !");
    } catch { setCopyNotice("Copie impossible"); }
  };

  if (loading) {
    return (
      <main
        aria-busy="true"
        className="client-account-dark min-h-[65vh] px-4 py-16"
      >
        <div aria-hidden="true" className="mx-auto mt-6 max-w-2xl animate-pulse space-y-4">
          <div className="h-8 w-40 rounded-xl bg-white/10" />
          <div className="h-48 rounded-[28px] bg-white/[0.06]" />
        </div>
      </main>
    );
  }

  return (
    <main className="client-account-dark min-h-[70vh] bg-neutral-50 px-4 py-10 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-neutral-900 text-white">
            <UserRound className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">MTECHBENIN</p>
            <h1 className="text-2xl font-bold tracking-tight text-neutral-950">Mon compte</h1>
          </div>
        </div>

        {reservationIntent && (
          <section className="mb-5 rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-extrabold text-neutral-950">Réserver avec MTECHBENIN</h2>
            <p className="mt-2 text-sm leading-relaxed text-neutral-600">
              Pour réserver ce produit, connectez-vous à votre compte MTECHBENIN ou créez-en un. Votre espace client vous permettra de suivre la disponibilité de votre réservation et de retrouver votre produit. Vous pourrez régler le solde à tout moment.
            </p>
            <p className="mt-3 text-sm font-semibold text-neutral-800">
              La réservation est confirmée après le paiement d’un acompte de 50 %.
            </p>
            {account && (
              <button
                type="button"
                onClick={handleStartReservation}
                disabled={reservationBusy}
                className="mt-4 w-full rounded-2xl bg-neutral-950 px-5 py-3.5 text-sm font-bold text-white transition hover:bg-neutral-800 disabled:cursor-wait disabled:opacity-60"
              >
                {reservationBusy ? "Préparation de la réservation…" : "Continuer vers le paiement de l’acompte"}
              </button>
            )}
            {account && error && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</p>}
          </section>
        )}

        {account ? (
          <section className="space-y-4">
            <div className="rounded-[28px] border border-neutral-200 bg-white p-5 shadow-sm sm:p-7">
              <div className="flex items-start justify-between gap-3">
                <div><p className="text-sm text-neutral-500">Bonjour,</p><h2 className="text-2xl font-extrabold tracking-tight text-black sm:text-3xl">{account.name}</h2><p className="mt-1 text-sm text-neutral-500">{account.whatsapp}</p></div>
                <button type="button" onClick={handleDeconnexion} className="inline-flex shrink-0 items-center gap-2 rounded-full border border-neutral-300 px-3 py-2 text-xs font-semibold text-black hover:bg-neutral-50 sm:px-4 sm:text-sm"><LogOut className="h-4 w-4" /> Déconnexion</button>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button type="button" onClick={() => { setHistoryTab("purchases"); document.getElementById("reward-history")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} className="flex min-h-[92px] items-center justify-between gap-2 rounded-3xl border border-neutral-200 bg-white p-4 text-left shadow-sm transition hover:border-neutral-400">
                  <span className="min-w-0 flex-1"><strong className="block text-xs leading-snug text-black sm:text-sm">Commandes enregistrées</strong><span className="mt-1 block text-2xl font-extrabold leading-none text-black">{orders.length + subscriptions.length}</span></span><ChevronRight className="h-5 w-5 shrink-0 text-neutral-500" />
                </button>
                <button type="button" onClick={() => document.getElementById("client-rewards-panel")?.scrollIntoView({ behavior: "smooth", block: "center" })} className="flex min-h-[92px] items-center justify-between gap-2 rounded-3xl border border-neutral-200 bg-white p-4 text-left shadow-sm transition hover:border-neutral-400">
                  <span className="min-w-0 flex-1"><strong className="block text-xs leading-snug text-black sm:text-sm">Récompense</strong><span className="mt-1 block whitespace-nowrap text-base font-extrabold leading-tight text-black sm:text-2xl">{formatPrice(rewards?.balance || 0)}</span></span><ChevronRight className="h-5 w-5 shrink-0 text-neutral-500" />
                </button>
              </div>
            </div>

            {reservations.length > 0 && (
              <section className="rounded-[28px] border border-neutral-200 bg-white p-5 shadow-sm sm:p-7">
                <h3 className="text-lg font-extrabold text-black sm:text-xl">Mes réservations</h3>
                <p className="mt-1 text-sm text-neutral-500">Suivez la disponibilité et réglez le solde dès que votre produit est prêt.</p>
                <div className="mt-4 space-y-3">
                  {reservations.map((reservation) => (
                    <article key={reservation.id} className="rounded-2xl border border-neutral-200 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-bold text-neutral-950">{reservation.productName} × {reservation.quantity}</p>
                          <p className="mt-1 text-xs text-neutral-500">Réf. {reservation.reference}</p>
                          <p className="mt-2 text-sm text-neutral-600">
                            {reservation.balancePaid ? "Réservation payée en totalité" : reservation.depositPaid ? (reservation.stockAvailable ? "Produit disponible · solde à régler" : "En attente de réapprovisionnement · acompte conservé") : "Acompte en attente de paiement"}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold text-neutral-950">{formatPrice(reservation.totalPrice)}</p>
                          <p className="text-xs text-neutral-500">Acompte : {formatPrice(reservation.depositAmount)}</p>
                        </div>
                      </div>
                      {!reservation.depositPaid && reservation.depositOrderRef && (
                        <button type="button" onClick={() => router.push(`/paiement?orderRef=${encodeURIComponent(reservation.depositOrderRef)}`)} className="mt-3 rounded-full bg-black px-4 py-2 text-sm font-semibold text-white">Payer l’acompte de 50 %</button>
                      )}
                      {reservation.depositPaid && !reservation.balancePaid && (
                        <button type="button" disabled={!reservation.stockAvailable || balanceBusy === reservation.id} onClick={() => handlePayReservationBalance(reservation)} className="mt-3 rounded-full bg-black px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-neutral-300">
                          {balanceBusy === reservation.id ? "Préparation…" : reservation.stockAvailable ? `Payer le solde · ${formatPrice(reservation.remainingAmount)}` : "En attente du réapprovisionnement"}
                        </button>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            )}

            <div className="relative">
              {copyNotice && <span role="status" aria-live="polite" className="absolute left-1/2 top-full z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-violet-600 px-3 py-0.5 text-[10px] font-semibold leading-3 text-white shadow-lg">{copyNotice}</span>}
              <section id="client-rewards-panel" aria-label="Mes récompenses" className="relative isolate overflow-hidden rounded-[28px] shadow-sm">
                <img src="/images/client-rewards-card.svg" alt="" aria-hidden="true" className="client-rewards-image block h-auto w-full" />
                <div className="absolute left-0 top-[68.5%] z-10 h-[28.5%] w-full bg-white">
                  <Tag aria-hidden="true" className="absolute left-[6.5%] top-[27%] h-[46%] w-[6%] text-black" />
                  <span className="absolute left-[16.5%] top-1/2 -translate-y-1/2 whitespace-nowrap text-[clamp(.65rem,3.2vw,1rem)] text-neutral-600">Votre code :</span>
                  <strong className="absolute left-[38%] top-1/2 flex h-[50%] w-[31%] -translate-y-1/2 items-center overflow-hidden whitespace-nowrap font-sans text-[clamp(.72rem,3.2vw,1rem)] font-extrabold leading-none tracking-tight text-black">{rewards?.referralCode || "…"}</strong>
                  <button type="button" onClick={copierCode} disabled={!rewards?.referralCode} aria-label="Copier votre code de parrainage" className="absolute left-[73%] top-[11%] flex h-[78%] w-[24%] items-center justify-center gap-2 rounded-full border border-violet-300 text-violet-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-black disabled:cursor-default">
                    <Copy aria-hidden="true" className="h-[42%] w-auto" />
                    <span className="text-[clamp(.65rem,3.2vw,1rem)] font-semibold">Copier</span>
                  </button>
                </div>
              </section>
            </div>

            <section id="reward-history" className="rounded-[28px] border border-neutral-200 bg-white p-4 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="flex items-center gap-2 text-lg font-extrabold text-black sm:text-xl"><Clock3 className="h-6 w-6" /> Détail des récompenses</h3>
                <label className="relative"><span className="sr-only">Filtrer l’historique</span><select value={historyFilter} onChange={(e) => { setHistoryFilter(e.target.value); setShowAllHistory(false); }} className="appearance-none rounded-full border border-neutral-300 bg-white py-2 pl-3 pr-9 text-xs font-semibold text-neutral-800"><option value="all">Toutes les commandes</option><option value="earned">Récompenses validées</option><option value="pending">Sans récompense validée</option></select><ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" /></label>
              </div>
              <div className="mt-4 grid grid-cols-2 rounded-full bg-neutral-100 p-1 text-center text-xs font-bold sm:text-sm">
                <button type="button" onClick={() => { setHistoryTab("purchases"); setExpandedHistory(""); setShowAllHistory(false); }} className={`rounded-full px-2 py-3 ${historyTab === "purchases" ? "bg-black text-white shadow" : "text-neutral-700"}`}>Mes commandes ({purchaseRows.length})</button>
                <button type="button" onClick={() => { setHistoryTab("referrals"); setExpandedHistory(""); setShowAllHistory(false); }} className={`rounded-full px-2 py-3 ${historyTab === "referrals" ? "bg-black text-white shadow" : "text-neutral-700"}`}>Avec mon code ({referralRows.length})</button>
              </div>
              <div className="mt-4 grid grid-cols-[48px_minmax(0,1fr)_auto] gap-2 border-b border-neutral-200 bg-neutral-50 px-3 py-2 text-[10px] font-bold text-neutral-500 sm:grid-cols-[70px_minmax(0,2fr)_1fr_1fr_1fr] sm:text-xs">
                <span>#</span><span>Commande</span><span className="hidden sm:block">Montant</span><span className="hidden sm:block">Gain</span><span className="text-right sm:text-left">Date</span>
              </div>
              {!visibleHistory.length ? <div className="rounded-b-2xl border border-t-0 border-neutral-200 px-4 py-10 text-center"><p className="text-sm font-semibold text-neutral-800">Aucune opération dans cette sélection.</p><p className="mt-1 text-xs text-neutral-500">Vos gains apparaîtront ici après confirmation du paiement.</p></div> : <div className="divide-y divide-neutral-100">
                {displayedHistory.map((row) => <div key={row.id}>
                  <button type="button" onClick={() => setExpandedHistory(expandedHistory === row.id ? "" : row.id)} className="grid w-full grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-2 px-3 py-3 text-left transition hover:bg-neutral-50 sm:grid-cols-[70px_minmax(0,2fr)_1fr_1fr_1fr]">
                    <span className="text-[10px] font-bold text-neutral-700 sm:text-xs">#{String(row.reference).slice(-6)}</span>
                    <span className="min-w-0"><strong className="block truncate text-[11px] font-semibold text-neutral-900 sm:text-sm">{row.title}</strong>{historyTab === "referrals" && <span className="mt-0.5 inline-block rounded-full bg-violet-50 px-2 py-0.5 text-[9px] font-semibold text-violet-700">Via votre code</span>}</span>
                    <span className="hidden text-xs font-semibold text-violet-700 sm:block">{row.amount ? formatPrice(row.amount) : "—"}</span><span className="hidden text-xs font-bold text-green-700 sm:block">{row.gain ? "+" + formatPrice(row.gain) : "—"}</span>
                    <span className="flex items-center justify-end gap-1 text-right text-[10px] text-neutral-600 sm:justify-between sm:text-xs">{formatDate(row.date)}<ChevronRight className="h-4 w-4 shrink-0 text-neutral-500" /></span>
                  </button>
                  <div className="flex justify-between gap-2 px-[64px] pb-2 text-[10px] sm:hidden"><span className="text-violet-700">Achat {row.amount ? formatPrice(row.amount) : "—"}</span><span className="font-bold text-green-700">Gain {row.gain ? "+" + formatPrice(row.gain) : "—"}</span></div>
                  {expandedHistory === row.id && <div className="flex flex-wrap justify-between gap-2 bg-neutral-50 px-4 py-3 text-xs"><span className="text-neutral-700">{row.details} · Réf. {row.reference}</span><strong className="text-neutral-800">Statut : {row.gain ? "Récompense créditée" : row.status}</strong></div>}
                </div>)}
              </div>}
              {visibleHistory.length > 4 && (
                <div className="px-4 py-3 text-center">
                  <button type="button" onClick={() => setShowAllHistory((value) => !value)} className="rounded-full border border-neutral-300 px-5 py-2 text-sm font-semibold text-neutral-800 transition hover:bg-neutral-50">
                    {showAllHistory ? "Voir moins" : "Voir plus"}
                  </button>
                </div>
              )}
            </section>

            <section className="rounded-[28px] border border-neutral-200 bg-white p-4 shadow-sm sm:p-6">
              <h3 className="flex items-center gap-2 text-lg font-extrabold text-black sm:text-xl"><House className="h-6 w-6" /> Demande de retrait</h3>
              <form onSubmit={handleWithdrawal} className="mt-4 space-y-3">
                <label className="account-input-shell flex items-center gap-3 rounded-2xl border border-neutral-300 px-4 py-3"><Coins className="h-5 w-5 shrink-0 text-neutral-800" /><input required min={2000} max={rewards?.balance || 0} type="number" step="1" placeholder="Montant (minimum 2 000 F)" value={withdrawalForm.amount} onChange={(e) => setWithdrawalForm((v) => ({ ...v, amount: e.target.value }))} className="min-w-0 flex-1 text-sm outline-none placeholder:text-neutral-500" /></label>
                <label className="account-input-shell flex items-center gap-3 rounded-2xl border border-neutral-300 px-4 py-3"><Smartphone className="h-5 w-5 shrink-0 text-neutral-800" /><input required inputMode="tel" placeholder="Numéro Mobile Money pour recevoir" value={withdrawalForm.payoutNumber} onChange={(e) => setWithdrawalForm((v) => ({ ...v, payoutNumber: e.target.value }))} className="min-w-0 flex-1 text-sm outline-none placeholder:text-neutral-500" /></label>
                <p className="text-xs text-neutral-500">Disponible : {formatPrice(rewards?.balance || 0)} · Minimum de retrait : 2 000 FCFA.</p>
                <button disabled={withdrawalBusy || (rewards?.balance || 0) < 2000} className="w-full rounded-2xl bg-black px-5 py-4 text-sm font-extrabold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40">{withdrawalBusy ? "Envoi de la demande…" : "Demander le retrait"}</button>
              </form>
              {!!rewards?.withdrawals?.length && <div className="mt-4 space-y-2 border-t border-neutral-200 pt-4"><p className="pt-3 text-xs font-semibold uppercase tracking-wide text-neutral-500">Historique des paiements</p>{rewards.withdrawals.map((w) => { const transferred = ["PAID", "TRANSFERRED"].includes(w.status); return <div key={w.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-neutral-50 p-3 text-xs text-neutral-700"><span className="flex min-w-0 flex-col gap-1"><span className="font-semibold text-neutral-900">{formatPrice(w.amount)} · {w.payoutNumber}</span><span className="text-neutral-500">{formatDate(w.processedAt || w.requestedAt)}</span></span><strong className={`rounded-full px-2.5 py-1 ${transferred ? "bg-emerald-100 text-emerald-800" : w.status === "REQUESTED" ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-700"}`}>{w.status === "REQUESTED" ? "En cours" : transferred ? "Transféré" : "Refusé"}</strong></div>; })}</div>}
              <div className="mt-4 rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-3">
                <p className="text-xs font-medium text-neutral-500">Montants transférés</p>
                <p className="mt-1 text-sm font-bold text-neutral-900">{completedWithdrawals.length} retrait{completedWithdrawals.length > 1 ? "s" : ""} · {formatPrice(completedWithdrawalTotal)}</p>
              </div>
            </section>
            {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
          </section>
        ) : sessionTimedOut ? (
          <section role="alert" className="rounded-3xl border border-neutral-200 bg-white p-6 text-center shadow-sm sm:p-8">
            <h2 className="font-semibold text-neutral-950">Le serveur met plus de temps que prévu à répondre.</h2>
            <p className="mt-2 text-sm text-neutral-500">Votre session n’est pas supprimée. Réessayez dans quelques secondes.</p>
            <button type="button" onClick={verifierSession} disabled={loading} className="mt-5 rounded-xl bg-neutral-950 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">
              {loading ? "Vérification…" : "Réessayer"}
            </button>
          </section>
        ) : (
          <section className="rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-8">
            <div className="mb-6">
              <h2 className="text-lg font-semibold text-neutral-950">{codeSent ? "Vérifiez votre numéro" : "Créer mon compte ou me connecter"}</h2>
              <p className="mt-1 text-sm leading-relaxed text-neutral-500">
                {codeSent
                  ? "Nous avons envoyé un code à 6 chiffres. Il est valable 5 minutes."
                  : "Un code envoyé sur WhatsApp vérifie votre numéro et ouvre votre espace client."}
              </p>
            </div>

            <form onSubmit={codeSent ? handleVerifierCode : handleDemanderCode} className="space-y-4">
              {!codeSent ? (
                <>
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-neutral-700">Nom complet</span>
                    <input required minLength={2} maxLength={80} autoComplete="name" value={form.name} onChange={(event) => mettreAJour("name", event.target.value)} className="h-12 w-full rounded-xl border border-neutral-200 px-4 text-base outline-none transition focus:border-neutral-500 focus:ring-4 focus:ring-neutral-900/5" placeholder="Votre nom" />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-neutral-700">Numéro WhatsApp avec indicatif</span>
                    <input required type="tel" autoComplete="tel" value={form.whatsapp} onChange={(event) => mettreAJour("whatsapp", event.target.value)} className="h-12 w-full rounded-xl border border-neutral-200 px-4 text-base outline-none transition focus:border-neutral-500 focus:ring-4 focus:ring-neutral-900/5" placeholder="+229 01 23 45 67 89" />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-neutral-700">E-mail de secours <span className="font-normal text-neutral-400">(facultatif)</span></span>
                    <input type="email" autoComplete="email" value={form.email} onChange={(event) => mettreAJour("email", event.target.value)} className="h-12 w-full rounded-xl border border-neutral-200 px-4 text-base outline-none transition focus:border-neutral-500 focus:ring-4 focus:ring-neutral-900/5" placeholder="vous@exemple.com" />
                  </label>
                </>
              ) : (
                <>
                  <div className="rounded-xl bg-neutral-50 p-3 text-sm text-neutral-600">{form.whatsapp}</div>
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium text-neutral-700">Code de vérification</span>
                    <input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" value={form.code} onChange={(event) => mettreAJour("code", event.target.value.replace(/\D/g, "").slice(0, 6))} className="h-14 w-full rounded-xl border border-neutral-200 px-4 text-center font-mono text-2xl tracking-[0.35em] outline-none transition focus:border-neutral-500 focus:ring-4 focus:ring-neutral-900/5" placeholder="••••••" />
                  </label>
                  <button type="button" onClick={() => { setCodeSent(false); setForm((current) => ({ ...current, code: "" })); setNotice(""); setError(""); }} className="text-sm font-medium text-neutral-600 underline underline-offset-4">Modifier mes informations</button>
                </>
              )}

              {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</p>}
              {notice && <p role="status" className="rounded-xl bg-green-50 px-3 py-2.5 text-sm text-green-700">{notice}</p>}

              <button type="submit" disabled={sending || verifying} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-4 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50">
                {sending || verifying ? "Veuillez patienter…" : codeSent ? "Vérifier et ouvrir mon compte" : "Recevoir mon code"}
                {!(sending || verifying) && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>

            <div className="mt-5 flex items-start gap-2 rounded-2xl bg-neutral-50 p-3 text-xs leading-relaxed text-neutral-500">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-green-700" />
              Le code confirme que vous possédez ce numéro. Ne le partagez avec personne.
            </div>
          </section>
        )}

        {notice && account && (
          <p role="status" className="mt-4 flex items-center gap-2 rounded-xl bg-green-50 px-3 py-2.5 text-sm text-green-700">
            <CheckCircle2 className="h-4 w-4" /> {notice}
          </p>
        )}
        <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-xs text-neutral-400">
          <Clock3 className="h-3.5 w-3.5" /> Les codes expirent après 5 minutes.
        </p>
      </div>
    </main>
  );
}
