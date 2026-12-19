"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import ProductCard from "./ProductCard";
import useProductStore from "@/store/productStore";
import { isIPhoneProduct } from "@/lib/iphoneProducts";

export default function FeaturedProducts() {
  const [mounted, setMounted] = useState(false);

  const { featuredProducts } = useProductStore();

  useEffect(() => {
    setMounted(true);
  }, []);

  const featured = featuredProducts.filter((p) => {
    const category = `${p.categorySlug || ""} ${p.category || ""} ${p.categoryName || ""}`.normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase();
    const isTshirt = /t[\\s-]*shirts?|tee[\\s-]*shirts?/.test(category);
    return p.active && p.featured && !isIPhoneProduct(p) && !isTshirt;
  });

  // Skeleton pendant le chargement
  if (!mounted) {
    return (
      <section className="mx-auto max-w-7xl px-5 py-12 sm:py-14">
        <div className="flex items-end justify-between mb-10">
          <div>
            <div className="h-3 bg-black/[0.05] rounded-full w-20 mb-3 animate-pulse" />
            <div className="h-8 bg-black/[0.05] rounded-full w-48 animate-pulse" />
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div
              key={i}
              className="glass-card rounded-3xl overflow-hidden animate-pulse"
            >
              <div className="bg-black/[0.05] aspect-square" />
              <div className="p-4 space-y-2">
                <div className="h-3 bg-black/[0.05] rounded-full w-3/4" />
                <div className="h-4 bg-black/[0.05] rounded-full w-1/2" />
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (featured.length === 0) return null;

  return (
    <section className="featured-products-section mx-auto max-w-7xl px-5 pt-12 pb-8 sm:pt-14 [&_.glass-card]:!bg-white [&_.glass-card]:!shadow-none [&_.glass-card]:!backdrop-blur-none">
      <div className="flex items-end justify-between mb-10">
        <div>
          <p className="text-[11px] font-semibold text-apple-mid uppercase tracking-widest mb-2">
            Sélection
          </p>
          <h2 className="font-display font-black text-3xl md:text-4xl text-apple-black tracking-tight">
            Nos Coups de Cœur
          </h2>
        </div>
        <Link
          href="/catalogue"
          className="hidden md:flex items-center gap-1 text-[13px] font-medium text-apple-mid hover:text-apple-black transition-colors duration-200"
        >
          Voir tout <ChevronRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
        {featured.map((product) => (
          <div
            key={product.id}
          >
            <ProductCard product={product} animate={false} />
          </div>
        ))}
      </div>

      <div className="mt-8 text-center md:hidden">
        <Link
          href="/catalogue"
          className="inline-flex items-center gap-2 btn-glass text-sm px-6 py-3"
        >
          Voir tous les produits <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </section>
  );
}
