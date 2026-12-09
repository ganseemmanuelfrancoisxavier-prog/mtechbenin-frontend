"use client";

import Link from "next/link";
import Image from "next/image";
import { formatPrice, getDiscount } from "@/lib/format";
import { productsApi } from "@/lib/api";
import { useEffect, useRef } from "react";

// ── Normalise l'image depuis l'API (images JSON array) ou local (image string)
function getProductImage(product) {
  if (product.image) return product.image;
  if (product.images) {
    try {
      const parsed =
        typeof product.images === "string"
          ? JSON.parse(product.images)
          : product.images;
      if (Array.isArray(parsed) && parsed.length > 0) return parsed[0];
    } catch {}
  }
  return "/placeholder.jpg";
}

// ── Normalise le statut depuis l'API (status string) ou local
function getProductStatus(product) {
  if (product.status) return product.status;
  if (product.stock === 0) return "Rupture";
  if (product.stock <= 3) return "Stock limité";
  return "En stock";
}

export default function ProductCard({ product, animate = true }) {
  const cardRef = useRef(null);

  useEffect(() => {
    if (!animate) return undefined;
    const card = cardRef.current;
    if (!card) return undefined;
    if (!("IntersectionObserver" in window)) {
      card.classList.add("is-visible");
      return undefined;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          card.classList.add("is-visible");
          observer.unobserve(card);
        }
      },
      { rootMargin: "0px 0px -40px 0px", threshold: 0.08 },
    );
    observer.observe(card);
    return () => observer.disconnect();
  }, [animate]);

  const image = getProductImage(product);
  const status = getProductStatus(product);
  const discount = getDiscount(product.price, product.comparePrice);
  const description = typeof product.description === "string"
    ? product.description.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()
    : "";
  const isRupture = status === "Rupture";
  // Certaines fiches nécessitent un choix de variante.
  const hasOptions = product.hasRequiredVariants === true;

  return (
    <Link
      ref={cardRef}
      href={`/produit/${product.slug}`}
      onMouseEnter={() => { void productsApi.prefetchBySlug(product.slug).catch(() => {}); }}
      onFocus={() => { void productsApi.prefetchBySlug(product.slug).catch(() => {}); }}
      className={`${animate ? "product-card-reveal catalogue-card-float" : ""} group relative glass-card rounded-3xl transition-all duration-300 flex flex-col`}
    >
      {/* Image */}
      <div className="relative bg-neutral-100 aspect-square overflow-hidden rounded-t-3xl">
        <Image
          src={image}
          alt={product.name}
          fill
          className="catalogue-card-depth catalogue-card-image object-cover transition-transform duration-500"
          sizes="(max-width: 768px) 50vw, 25vw"
        />

        {/* Badge réduction */}
        {discount && (
          <span className="absolute top-3 left-3 badge-promo">{discount}</span>
        )}


      </div>

      {/* Infos */}
      <div className="catalogue-card-info catalogue-card-depth p-4 flex flex-col flex-1">


        <h3 className="text-left font-bold text-apple-black text-[13px] leading-snug mb-0 line-clamp-2">
          {product.name}
        </h3>

        {description && (
          <p className="mb-3 mt-0 text-left text-[11px] leading-4 text-apple-mid line-clamp-2">
            {description}
          </p>
        )}

        <div className="flex items-baseline gap-2 mb-3.5">
          <span className="font-display font-black text-apple-black text-[17px] tracking-tight">
            {formatPrice(product.price)}
          </span>
        </div>

        <span
          className={`mt-auto flex w-full items-center justify-center rounded-2xl py-2.5 text-[12px] font-semibold ${
            !isRupture
              ? "bg-black text-white"
              : "border-t border-black/[0.06] pt-3 text-neutral-500"
          }`}
        >
          {isRupture ? "En rupture" : hasOptions ? "Voir les options" : "Commander"}
        </span>
      </div>
    </Link>
  );
}
