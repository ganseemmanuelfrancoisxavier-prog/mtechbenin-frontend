"use client";

import { useCallback, useMemo, useRef, useState, useEffect } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import useCartStore from "@/store/cartStore";
import { buildCartKey } from "@/lib/variants";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, ShoppingBag, Star } from "lucide-react";
import { formatPrice } from "@/lib/format";
import useReviewStore from "@/store/reviewStore";
import ReviewPhotoPicker from "./ReviewPhotoPicker";

function getImages(product) {
  let images = product?.images ?? product?.image ?? [];
  if (typeof images === "string") {
    try { images = JSON.parse(images); } catch { images = [images]; }
  }
  if (!Array.isArray(images)) images = [images];
  return images.filter((image) => typeof image === "string" && image.length);
}

export default function TshirtLookbook({ products = [] }) {
  const router = useRouter();
  const buyNow = useCartStore((state) => state.buyNow);
  const fetchReviewsBySlug = useReviewStore((state) => state.fetchReviewsBySlug);
  const reviews = useReviewStore((state) => state.reviews);
  const addReview = useReviewStore((state) => state.addReview);
  const [reviewForm, setReviewForm] = useState({ name: "", city: "", rating: 5, text: "" });
  const [reviewStatus, setReviewStatus] = useState("");
  const [reviewPhotos, setReviewPhotos] = useState([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);
  const looks = useMemo(() => products.filter((product) => getImages(product).length), [products]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [selectedSize, setSelectedSize] = useState("");
  const pointerStart = useRef(null);
  const active = looks.length ? looks[activeIndex % looks.length] : null;
  const previous = looks.length > 1 ? looks[(activeIndex - 1 + looks.length) % looks.length] : null;
  const next = looks.length > 1 ? looks[(activeIndex + 1) % looks.length] : null;
  useEffect(() => { if (active?.slug) fetchReviewsBySlug(active.slug); }, [active?.slug, fetchReviewsBySlug]);
  useEffect(() => { setSelectedSize(""); }, [active?.id, active?.slug]);

  const go = useCallback((step) => {
    if (looks.length < 2) return;
    setDirection(step);
    setActiveIndex((index) => (index + step + looks.length) % looks.length);
  }, [looks.length]);

  const goTo = useCallback((index) => {
    setDirection(index > activeIndex ? 1 : -1);
    setActiveIndex(index);
  }, [activeIndex]);

  const onPointerDown = (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    pointerStart.current = { x: event.clientX, y: event.clientY, id: event.pointerId, type: event.pointerType };
    if (event.pointerType === "mouse") event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const onPointerUp = (event) => {
    const start = pointerStart.current;
    pointerStart.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.2) go(dx < 0 ? 1 : -1);
  };

  if (!active) return null;
  const image = getImages(active)[0];

  return (
    <section aria-label="Tenues T-shirt, faites glisser pour découvrir" className="relative -mt-3 -mx-5 overflow-hidden bg-white px-4 pb-5 pt-2 md:mx-0 md:mt-0 md:rounded-[2rem] md:px-7 md:pt-9">
      <header className="mb-5 md:mb-7">
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-neutral-500">Collection Vêtements</p>
        <h2 className="mt-2 text-3xl font-medium tracking-tight text-neutral-950 md:text-4xl">Découvrez le look.</h2>
        <p className="mt-2 text-sm text-neutral-600">Parcourez les tenues et sélectionnez un look pour voir les pièces.</p>
      </header>
      <div className="grid md:grid-cols-[minmax(0,1fr)_300px] md:overflow-hidden md:rounded-2xl md:bg-white">
        <div
          className="relative min-h-[62svh] touch-pan-y select-none overflow-hidden bg-white md:min-h-[min(780px,calc(100svh-7rem))]"
          style={{ perspective: "1400px" }}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={() => { pointerStart.current = null; }}
          aria-roledescription="carrousel"
          aria-live="polite"
        >
          {previous && next && (
            <>
              <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-[-3%] z-0 w-[38%] opacity-70 md:left-[-1%] md:w-[34%]"
                style={{ transform: "rotateY(30deg) scale(.86)", transformOrigin: "right center", transformStyle: "preserve-3d" }}>
                <Image src={getImages(previous)[0]} alt="" fill sizes="35vw" className="object-contain object-center scale-[0.86]" draggable={false} />
              </div>
              <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-[-3%] z-0 w-[38%] opacity-50 blur-[1px] md:right-[-1%] md:w-[34%]"
                style={{ transform: "rotateY(-30deg) scale(.86)", transformOrigin: "left center", transformStyle: "preserve-3d" }}>
                <Image src={getImages(next)[0]} alt="" fill sizes="35vw" className="object-contain object-center scale-[0.86]" draggable={false} />
              </div>
            </>
          )}
          <AnimatePresence initial={false} custom={direction} mode="sync">
            <motion.div
              key={active.id || active.slug || activeIndex}
              custom={direction}
              variants={{ enter: (d) => ({ opacity: 0.28, x: d > 0 ? "54%" : "-54%", y: 22, z: -420, scale: 0.58, rotateY: d > 0 ? -34 : 34 }), center: { opacity: 1, x: 0, y: 0, z: 0, scale: 1.05, rotateY: 0 }, exit: (d) => ({ opacity: 0, x: d > 0 ? "-44%" : "44%", y: -12, z: -300, scale: 0.78, rotateY: d > 0 ? 26 : -26 }) }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ type: "spring", stiffness: 115, damping: 24, mass: 1 }}
              className="absolute inset-y-0 left-[14%] right-[14%] z-10"
              style={{ transformStyle: "preserve-3d" }}
            >
              <Image src={image} alt={active.name || "T-shirt porté par un mannequin"} fill priority className="pointer-events-none object-contain p-3 md:p-6" sizes="(max-width: 768px) 72vw, 60vw" draggable={false} />
            </motion.div>
          </AnimatePresence>
          <div className="absolute left-4 top-4 rounded-full bg-white/85 px-3 py-1.5 text-xs font-semibold text-neutral-800 backdrop-blur">
            {String(activeIndex + 1).padStart(2, "0")} / {String(looks.length).padStart(2, "0")}
          </div>
          {looks.length > 1 && (
            <>
              <button type="button" onClick={() => go(-1)} aria-label="Tenue précédente" className="absolute left-3 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-neutral-900 shadow-lg backdrop-blur transition hover:scale-105"><ArrowLeft size={20} /></button>
              <button type="button" onClick={() => go(1)} aria-label="Tenue suivante" className="absolute right-3 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-neutral-900 shadow-lg backdrop-blur transition hover:scale-105"><ArrowRight size={20} /></button>
            </>
          )}
          
        </div>
        <p className="mt-2 pb-2 text-center text-xs font-medium text-neutral-500 md:hidden">Glissez pour découvrir les tenues</p>

        <aside className="flex flex-col justify-between gap-6 bg-white p-6 md:p-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-neutral-500">Collection Vêtements</p>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={active.id || active.slug || activeIndex} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.22 }}>
                <div className="mt-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">TAILLE <span className="text-red-600">*</span></p>
                  <div className="mt-3 flex flex-wrap gap-2">{["L", "S", "M", "XL", "2XL"].map((size) => <button type="button" key={size} onClick={() => setSelectedSize(size)} aria-pressed={selectedSize === size} className={`min-w-[3.5rem] rounded-2xl border-2 px-4 py-3 font-bold transition ${selectedSize === size ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-200 bg-white text-neutral-900 hover:border-neutral-500"}`}>{size}</button>)}</div>
                  {!selectedSize && <p className="mt-3 text-sm text-neutral-500">* Sélectionnez une taille pour commander.</p>}
                </div>
                <p className="mt-4 text-xl font-semibold text-neutral-900">{formatPrice(active.price)}</p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight text-neutral-950">{active.name}</h2>
                {active.description && <p className="mt-4 line-clamp-4 text-sm leading-6 text-neutral-600">{String(active.description).replace(/<[^>]*>/g, " ").trim()}</p>}
                <div className="mt-6 grid grid-cols-2 gap-3">
                  <button type="button" onClick={() => { if (!selectedSize) return; const selectedVariants = [{ typeName: "Taille", value: selectedSize }]; buyNow({ ...active, id: buildCartKey(active.id, selectedVariants), selectedVariants }, 1); router.push("/checkout"); }} disabled={!selectedSize} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-neutral-950 px-3 py-3 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40">
                    <ShoppingBag size={17} /> Commander
                  </button>
                  <button type="button" onClick={() => { if (!selectedSize) return; const variants = [{ typeName: "Taille", value: selectedSize }]; const intent = { productSlug: active.slug, quantity: 1, unitPrice: active.price, variants }; router.push(`/compte?reservation=${encodeURIComponent(JSON.stringify(intent))}`); }} disabled={!selectedSize} className="inline-flex min-h-12 items-center justify-center rounded-full border border-neutral-300 bg-white px-3 py-3 text-sm font-semibold text-neutral-900 transition hover:border-neutral-900 hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40">
                    Réserver
                  </button>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="hidden text-sm text-neutral-500 md:block">Utilisez les flèches ou faites glisser pour parcourir la collection.</div>
        </aside>
      </div>
      {looks.length > 1 && (
        <nav aria-label="Choisir une tenue" className="mt-4 flex items-center gap-3 border-t border-black/10 pt-4 md:mt-0 md:border-0 md:px-5 md:pt-3">
          <button type="button" onClick={() => go(-1)} aria-label="Tenue précédente" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-neutral-700 transition hover:bg-white"><ArrowLeft size={18} /></button>
          <div className="flex min-w-0 flex-1 items-end gap-1 overflow-x-auto pb-1" role="list">
            {looks.map((look, index) => (
              <button key={look.id || look.slug || index} type="button" role="listitem" onClick={() => goTo(index)} aria-current={index === activeIndex ? "step" : undefined} aria-label={`Tenue ${String(index + 1).padStart(2, "0")} : ${look.name}`} className="min-w-0 flex-1 text-left">
                <span className={`mb-2 block h-[3px] min-w-8 rounded-full transition-colors ${index === activeIndex ? "bg-neutral-900" : "bg-neutral-300"}`} />
                <span className={`block truncate text-[9px] font-semibold tracking-[0.16em] ${index === activeIndex ? "text-neutral-900" : "text-neutral-400"}`}>
                  {String(index + 1).padStart(2, "0")} {index === activeIndex ? look.name : ""}
                </span>
              </button>
            ))}
          </div>
          <button type="button" onClick={() => go(1)} aria-label="Tenue suivante" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-neutral-700 transition hover:bg-white"><ArrowRight size={18} /></button>
        </nav>
      )}
      <section aria-label="Avis clients" className="mt-8 border-t border-black/10 pt-6">
        <h3 className="text-xl font-semibold text-neutral-900">Avis clients</h3>
        {reviews.filter((review) => review.productSlug === active.slug && review.approved).length ? (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {reviews.filter((review) => review.productSlug === active.slug && review.approved).map((review) => (
              <article key={review.id} className="rounded-2xl bg-neutral-50 p-4">
                <div className="flex gap-1 text-amber-500" aria-label={review.rating + " sur 5"}>
                  {Array.from({ length: 5 }, (_, i) => <Star key={i} size={14} fill={i < review.rating ? "currentColor" : "none"} />)}
                </div>
                <p className="mt-2 text-sm leading-6 text-neutral-700">{review.text}</p>
                <p className="mt-3 text-xs font-semibold text-neutral-500">{review.name}{review.city ? " · " + review.city : ""}</p>
              </article>
            ))}
          </div>
        ) : <p className="mt-3 text-sm text-neutral-500">Aucun avis client pour le moment.</p>}
        <form className="mt-6 rounded-3xl border border-black/5 p-5" onSubmit={async (event) => {
          event.preventDefault(); if (!reviewForm.name.trim() || !reviewForm.text.trim() || photoBusy) return;
          setReviewBusy(true);
          try { await addReview({ ...reviewForm, productSlug: active.slug, photos: reviewPhotos }); setReviewForm({ name: "", city: "", rating: 5, text: "" }); setReviewPhotos([]); setReviewStatus("Merci ! Avis soumis pour moderation."); }
          catch { setReviewStatus("Envoi impossible. Reessayez."); }
          finally { setReviewBusy(false); }
        }}>
          <h4 className="text-xl font-bold">Laisser un avis</h4>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <input required placeholder="Votre nom" value={reviewForm.name} onChange={(e) => setReviewForm({ ...reviewForm, name: e.target.value })} className="rounded-xl border p-3" />
            <input placeholder="Ville" value={reviewForm.city} onChange={(e) => setReviewForm({ ...reviewForm, city: e.target.value })} className="rounded-xl border p-3" />
          </div>
          <div className="mt-4 flex items-center gap-2">{[1,2,3,4,5].map((n) => <button type="button" key={n} onClick={() => setReviewForm({ ...reviewForm, rating: n })} aria-label={n + " etoiles"}><Star fill={n <= reviewForm.rating ? "currentColor" : "none"} className={n <= reviewForm.rating ? "text-red-600" : "text-neutral-300"} /></button>)}</div>
          <textarea required rows={4} placeholder="Partagez votre experience..." value={reviewForm.text} onChange={(e) => setReviewForm({ ...reviewForm, text: e.target.value })} className="mt-4 w-full rounded-xl border p-3" />
          <div className="mt-4"><ReviewPhotoPicker photos={reviewPhotos} onChange={setReviewPhotos} onBusyChange={setPhotoBusy} /></div>
          <button disabled={reviewBusy || photoBusy} className="mt-4 w-full rounded-full bg-neutral-900 p-3 font-semibold text-white disabled:opacity-50">{reviewBusy ? "Envoi..." : "Envoyer mon avis"}</button>
          <p className="mt-3 text-center text-sm text-neutral-500">{reviewStatus || "Votre avis sera visible apres moderation."}</p>
        </form>
      </section>
    </section>
  );
}
