"use client";

import { useState, useEffect, useMemo } from "react";
import { SlidersHorizontal, ChevronDown, Search } from "lucide-react";
import ProductCard from "./ProductCard";
import TshirtLookbook from "./TshirtLookbook";
import useProductStore from "@/store/productStore";
import useCategoryStore from "@/store/categoryStore";
import { categories as staticCategories } from "@/lib/categories";
import { isCatalogueCategory } from "@/lib/catalogueCategories";
import { isIPhoneProduct } from "@/lib/iphoneProducts";

function normalizeSearchText(value) {
  let decoded = String(value || "");
  try { decoded = decodeURIComponent(decoded); } catch {}
  return decoded
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .trim();
}

const sortOptions = [
  { value: "default", label: "Par défaut" },
  { value: "price-asc", label: "Prix croissant" },
  { value: "price-desc", label: "Prix décroissant" },
  { value: "discount", label: "Meilleures promos" },
];

export default function CataloguePage({ initialCategory = "tous" }) {
  const [mounted, setMounted] = useState(false);
  const [ageVerified, setAgeVerified] = useState(false);

  const { products, fetchProducts, loading, error } = useProductStore();
  const { getActiveCategories, getCategoryLabel, fetchCategories } =
    useCategoryStore();

  useEffect(() => {
    setMounted(true);
    fetchProducts(); // ← charge produits depuis l'API
    fetchCategories(); // ← charge catégories depuis l'API
  }, []);

  const activeCategories = mounted
    ? getActiveCategories()
    : staticCategories.filter((c) => c.active);

  // Produits actifs depuis le store (déjà chargés depuis l'API)
  const allProducts = products.filter(
    (p) =>
      p.active &&
      !isIPhoneProduct(p) &&
      isCatalogueCategory({ slug: p.categorySlug || p.category }),
  );

  const categoryOptions = [
    { slug: "tous", label: "Tous les produits" },
    ...activeCategories.filter(isCatalogueCategory),
  ];

  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedSubcategory, setSelectedSubcategory] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("default");
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [maxPrice, setMaxPrice] = useState(500000);
  const isAgeRestrictedCategory = ["vape", "vapes", "sextoy", "sextoys"].includes(
    String(selectedCategory).toLowerCase(),
  );
  const showAgeGate = isAgeRestrictedCategory && !ageVerified;

  useEffect(() => {
    if (!isAgeRestrictedCategory) setAgeVerified(false);
  }, [isAgeRestrictedCategory]);

  useEffect(() => {
    if (!showAgeGate) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [showAgeGate]);

  const acceptAgeGate = () => {
    setAgeVerified(true);
  };

  const filtered = useMemo(() => {
    let list = [...allProducts];
    const query = normalizeSearchText(searchQuery);

    if (query) {
      list = list.filter((product) =>
        normalizeSearchText([
          product.name,
          product.description,
          product.slug,
          product.categorySlug,
          product.category,
        ].join(" ")).includes(query),
      );
    }

    if (selectedCategory !== "tous") {
      const selectedCategoryInfo = categoryOptions.find((category) => category.slug === selectedCategory);
      const selectedCategoryText = normalizeSearchText([selectedCategory, selectedCategoryInfo?.label, selectedCategoryInfo?.name].filter(Boolean).join(" "));
      const selectedIsClothing = /t[\\s-]*shirts?|tee[\\s-]*shirts?|vetements?/.test(selectedCategoryText);
      list = list.filter((p) => {
        const productCategory = normalizeSearchText([p.categorySlug, p.category, p.categoryName, p.categoryLabel].filter(Boolean).join(" "));
        const matchesCategory = (p.categorySlug || p.category) === selectedCategory ||
          (selectedIsClothing && /t[\\s-]*shirts?|tee[\\s-]*shirts?|vetements?/.test(productCategory));
        return matchesCategory && (!selectedSubcategory || p.subcategory === selectedSubcategory);
      });
    } else {
      list = list.filter((p) => {
        const category = normalizeSearchText([p.categorySlug, p.category, p.categoryName, p.categoryLabel].filter(Boolean).join(" "));
        const isClothing = category.includes("tshirt") || category.includes("t-shirt") || category.includes("tee-shirt") || category.includes("tee shirt") || category.includes("vetement");
        return !isClothing && !["vape", "vapes", "sextoy", "sextoys"].includes(category);
      });
    }

    if (onlyInStock) {
      list = list.filter((p) => p.status !== "Rupture" && p.stock !== 0);
    }

    list = list.filter((p) => p.price <= maxPrice);

    switch (sortBy) {
      case "price-asc":
        list.sort((a, b) => a.price - b.price);
        break;
      case "price-desc":
        list.sort((a, b) => b.price - a.price);
        break;
      case "discount":
        list.sort((a, b) => {
          const da = a.comparePrice
            ? (a.comparePrice - a.price) / a.comparePrice
            : 0;
          const db = b.comparePrice
            ? (b.comparePrice - b.price) / b.comparePrice
            : 0;
          return db - da;
        });
        break;
    }
    return list;
  }, [allProducts, selectedCategory, selectedSubcategory, searchQuery, sortBy, onlyInStock, maxPrice]);

  const selectedCategoryLabel = categoryOptions.find((category) => category.slug === selectedCategory)?.label || "";
  const isTshirtCategory = /t[\s-]*shirts?|tee[\s-]*shirts?|vetements?/i.test(normalizeSearchText(`${selectedCategory} ${selectedCategoryLabel}`));

  const pageTitle =
    selectedCategory === "tous"
      ? "Tous les produits"
      : isTshirtCategory
        ? "Vêtements"
        : (() => {
            const label = getCategoryLabel(selectedCategory);
            try { return decodeURIComponent(label); } catch { return label; }
          })();

  const FilterPanel = () => (
    <div className="space-y-8">
      <div>
        <h3 className="font-semibold text-apple-black text-sm mb-4">
          Catégorie
        </h3>
        <div className="space-y-2">
          {categoryOptions.map((cat) => (
            <button
              key={cat.slug}
              onClick={() => {
                setSelectedCategory(cat.slug);
                setSelectedSubcategory("");
              }}
              className={`w-full text-left px-4 py-2.5 rounded-2xl text-sm transition-all ${
                selectedCategory === cat.slug
                  ? "bg-primary text-white font-semibold"
                  : "text-apple-mid hover:bg-apple-gray"
              }`}
            >
              {cat.label || cat.name}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h3 className="font-semibold text-apple-black text-sm mb-4">
          Prix maximum
          <span className="text-primary font-bold ml-2">
            {maxPrice.toLocaleString("fr-FR")} FCFA
          </span>
        </h3>
        <input
          type="range"
          min={1000}
          max={500000}
          step={1000}
          value={maxPrice}
          onChange={(e) => setMaxPrice(Number(e.target.value))}
          className="w-full accent-primary"
        />
        <div className="flex justify-between text-xs text-apple-mid mt-1">
          <span>1 000 FCFA</span>
          <span>500 000 FCFA</span>
        </div>
      </div>

      <div>
        <label className="flex items-center gap-3 cursor-pointer">
          <div
            onClick={() => setOnlyInStock(!onlyInStock)}
            className={`w-11 h-6 rounded-full transition-colors duration-200 relative ${onlyInStock ? "bg-primary" : "bg-apple-gray"}`}
          >
            <div
              className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform duration-200 ${onlyInStock ? "translate-x-6" : "translate-x-1"}`}
            />
          </div>
          <span className="text-sm text-apple-black">En stock uniquement</span>
        </label>
      </div>

      <button
        onClick={() => {
          setSelectedCategory("tous");
          setSelectedSubcategory("");
          setSearchQuery("");
          setSortBy("default");
          setOnlyInStock(false);
          setMaxPrice(500000);
        }}
        className="w-full text-sm text-apple-mid hover:text-primary transition-colors text-center"
      >
        Réinitialiser les filtres
      </button>
    </div>
  );

  return (
    <>
    <div
      className={`max-w-7xl mx-auto px-5 ${isTshirtCategory ? "pt-0 pb-10" : "py-10"} transition-[filter] duration-300 ${showAgeGate ? "blur-sm" : ""}`}
      aria-hidden={showAgeGate || undefined}
    >
      {!isTshirtCategory && (
        <div className="mb-8">
          <h1 className="font-display font-black text-3xl md:text-4xl text-apple-black">
            {pageTitle}
          </h1>
        </div>
      )}

      {!isTshirtCategory && (
        <label className="relative mb-5 block">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-apple-mid" />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Rechercher un produit..."
            aria-label="Rechercher un produit"
            className="h-12 w-full rounded-2xl border border-black/10 bg-white pl-12 pr-4 text-sm text-apple-black outline-none transition focus:border-primary/40 focus:ring-4 focus:ring-primary/10"
          />
        </label>
      )}

      {selectedCategory !== "tous" && (activeCategories.find((category) => category.slug === selectedCategory)?.subcategories || []).length > 0 && <section className="mb-6" aria-label="Sous-catégories du catalogue">
        <h2 className="mb-3 text-sm font-semibold text-apple-black">Sous-catégories</h2>
        <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-2 scrollbar-hide">
          <button type="button" onClick={() => setSelectedSubcategory("")} className={`shrink-0 rounded-2xl border px-4 py-3 text-left transition ${!selectedSubcategory ? "border-primary bg-primary text-white" : "border-black/10 bg-white text-apple-black"}`}><span className="block text-sm font-semibold">Tout voir</span><span className={`mt-1 block text-xs ${!selectedSubcategory ? "text-white/75" : "text-apple-mid"}`}>{pageTitle}</span></button>
          {activeCategories.find((category) => category.slug === selectedCategory).subcategories.map((subcategory) => <button type="button" key={subcategory} onClick={() => setSelectedSubcategory(subcategory)} className={`shrink-0 rounded-2xl border px-4 py-3 text-left transition ${selectedSubcategory === subcategory ? "border-primary bg-primary text-white" : "border-black/10 bg-white text-apple-black"}`}><span className="block text-sm font-semibold">{subcategory}</span><span className={`mt-1 block text-xs ${selectedSubcategory === subcategory ? "text-white/75" : "text-apple-mid"}`}>{allProducts.filter((product) => (product.categorySlug || product.category) === selectedCategory && product.subcategory === subcategory).length} produits</span></button>)}
        </div>
      </section>}

      <div className="flex gap-8">
        {filtersOpen && (
          <aside className="hidden lg:block w-64 flex-shrink-0">
            <div className="glass-card rounded-3xl p-6 sticky top-24">
              <FilterPanel />
            </div>
          </aside>
        )}

        <div className="flex-1">
          <div className="mb-6 hidden items-center justify-between gap-4 lg:flex">
            <button
              type="button"
              onClick={() => setFiltersOpen((open) => !open)}
              aria-expanded={filtersOpen}
              className="flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-medium text-apple-black glass-card"
            >
              <SlidersHorizontal className="h-4 w-4" /> Filtres
            </button>
            <div className="relative">
              <select
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
                aria-label="Trier les produits"
                className="cursor-pointer appearance-none rounded-2xl border border-black/10 bg-white px-4 py-2.5 pr-10 text-sm text-apple-black focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                {sortOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-apple-mid" />
            </div>
          </div>

          {!mounted || (loading && products.length === 0) ? (
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
              {[...Array(8)].map((_, i) => (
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
          ) : error && products.length === 0 ? (
            <div className="text-center py-20">
              <p className="text-apple-mid text-lg">
                Impossible de charger les produits pour le moment.
              </p>
              <button
                onClick={() => fetchProducts(true)}
                className="mt-4 text-primary font-semibold text-sm hover:underline"
              >
                Réessayer
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-20">
              <p className="text-apple-mid text-lg">Aucun produit trouvé</p>
              <button
                onClick={() => {
                  setSelectedCategory("tous");
                  setSearchQuery("");
                  setMaxPrice(500000);
                  setOnlyInStock(false);
                }}
                className="mt-4 text-primary font-semibold text-sm hover:underline"
              >
                Réinitialiser les filtres
              </button>
            </div>
          ) : (
            isTshirtCategory ? (
              <TshirtLookbook products={filtered} />
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
                {filtered.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )
          )}
        </div>
      </div>

    </div>
    {showAgeGate && (
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-5 backdrop-blur-md">
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="age-gate-title"
          aria-describedby="age-gate-description"
          className="w-full max-w-md rounded-3xl border border-white/70 bg-white p-7 text-center shadow-2xl sm:p-9"
        >
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-2xl font-black text-primary">
            18+
          </div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-primary">
            Vérification de l’âge
          </p>
          <h2 id="age-gate-title" className="font-display text-2xl font-black text-apple-black">
            Cette catégorie est réservée aux adultes
          </h2>
          <p id="age-gate-description" className="mt-3 text-sm leading-6 text-apple-mid">
            Confirme que tu as 18 ans ou plus pour consulter les produits de cette catégorie.
          </p>
          <button
            type="button"
            onClick={acceptAgeGate}
            className="mt-7 w-full rounded-2xl bg-primary px-5 py-3.5 text-sm font-bold text-white transition hover:brightness-95 focus:outline-none focus:ring-4 focus:ring-primary/25"
          >
            Oui, j’ai 18 ans ou plus
          </button>
          <a
            href="/"
            className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-2xl border border-black/10 px-5 py-3 text-sm font-semibold text-apple-mid transition hover:bg-black/[0.03] hover:text-apple-black"
          >
            Non, quitter cette catégorie
          </a>
        </section>
      </div>
    )}
    </>
  );
}
