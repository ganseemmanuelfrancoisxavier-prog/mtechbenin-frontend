"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  Plus,
  Edit,
  Trash2,
  X,
  Check,
  ToggleLeft,
  ToggleRight,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  Package,
} from "lucide-react";
import { categoriesApi, productsApi } from "@/lib/api";
import useCategoryStore from "@/store/categoryStore";
import MediaUploader from "@/components/admin/MediaUploader";
import {
  readCatalogueCategoryMeta,
  writeCatalogueCategoryMeta,
} from "@/lib/catalogueCategoryMeta";

const emptyForm = { label: "", slug: "", active: true, imageUrl: "", description: "", subcategoriesEnabled: false, subcategoriesText: "" };

function generateSlug(label) {
  return label
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export default function AdminCategories() {
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [orderingCategory, setOrderingCategory] = useState(null);

  // ── Charge TOUTES les catégories (actives + inactives) via l'endpoint admin ──
  const loadAll = async () => {
    setLoading(true);
    try {
      const [data, productData] = await Promise.all([
        categoriesApi.getAllAdmin(),
        productsApi.getAll({ limit: 500, includeInactive: true }).catch((err) => {
          console.error("Erreur chargement produits pour les sous-catégories", err.message);
          return { products: [] };
        }),
      ]);
      const allCategories = data.categories || [];
      setProducts(productData.products || []);
      setCategories(allCategories);
      const publicCategories = allCategories
        .filter((category) => category.active)
        .map((category) => ({
          id: category.id,
          slug: category.slug,
          name: category.name,
          label: category.label || category.name,
          icon: category.icon || "",
          sortOrder: category.sortOrder || 0,
          active: category.active,
          subcategories: category.subcategories || [],
        }));
      useCategoryStore.setState({
        categories: publicCategories,
        _lastFetch: Date.now(),
      });
    } catch (err) {
      console.error("Erreur chargement catégories", err.message);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (!showModal) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [showModal]);

  const updateForm = (key, value) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const openAdd = () => {
    setEditingCat(null);
    setSaveError("");
    setForm(emptyForm);
    setShowModal(true);
  };

  const openEdit = (cat) => {
    setEditingCat(cat);
    setSaveError("");
    const meta = readCatalogueCategoryMeta(cat.icon);
    const subcategories = Array.isArray(cat.subcategories) ? cat.subcategories : [];
    const categoryProducts = products.filter((product) => (product.categorySlug || product.category) === cat.slug);
    const subcategoryAssignments = Object.fromEntries(subcategories.map((subcategory) => [
      subcategory,
      categoryProducts.filter((product) => product.subcategory === subcategory).map((product) => product.id),
    ]));
    setForm({
      label: cat.label || cat.name,
      slug: cat.slug,
      active: cat.active,
      imageUrl: meta.imageUrl,
      description: meta.description,
      subcategoriesEnabled: Array.isArray(cat.subcategories) && cat.subcategories.length > 0,
      subcategoriesText: subcategories.join("\n"),
      subcategoryAssignments,
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.label) return;
    setSaving(true);
    setSaveError("");
    const { imageUrl, description, subcategoriesEnabled, subcategoriesText, subcategoryAssignments, ...categoryForm } = form;
    const subcategories = subcategoriesEnabled
      ? [...new Set(subcategoriesText.split("\n").map((item) => item.trim()).filter(Boolean))]
      : [];
    const data = {
      ...categoryForm,
      subcategories,
      icon: writeCatalogueCategoryMeta({ imageUrl, description }),
      name: form.label,
      slug: form.slug || generateSlug(form.label),
    };
    try {
      const result = editingCat
        ? await categoriesApi.update(editingCat.id, data)
        : await categoriesApi.create(data);
      const category = result.category;
      const savedCategory = category || editingCat;
      if (editingCat && savedCategory) {
        const assignedProducts = new Map();
        for (const subcategory of subcategories) {
          for (const productId of form.subcategoryAssignments?.[subcategory] || []) assignedProducts.set(productId, subcategory);
        }
        const previousSubcategories = Array.isArray(editingCat.subcategories) ? editingCat.subcategories : [];
        const categoryProducts = products.filter((product) => (product.categorySlug || product.category) === editingCat.slug);
        await Promise.all(categoryProducts.map((product) => {
          const oldSubcategory = product.subcategory || null;
          const nextSubcategory = assignedProducts.has(product.id)
            ? assignedProducts.get(product.id)
            : previousSubcategories.includes(oldSubcategory) || subcategories.includes(oldSubcategory)
              ? null
              : oldSubcategory;
          return nextSubcategory === oldSubcategory
            ? Promise.resolve()
            : productsApi.update(product.id, { subcategory: nextSubcategory });
        }));
      }
      if (category) {
        useCategoryStore.setState((state) => {
          const savedCategory = {
            id: category.id,
            slug: category.slug,
            name: category.name,
            label: category.label || category.name,
            icon: category.icon || "",
            sortOrder: category.sortOrder || 0,
            active: category.active,
            subcategories: category.subcategories || [],
          };
          const exists = state.categories.some((item) => item.id === category.id);
          return {
            categories: exists
              ? state.categories.map((item) => item.id === category.id ? savedCategory : item)
              : [...state.categories, savedCategory],
            _lastFetch: Date.now(),
          };
        });
      }
      await loadAll();
      setSaved(true);
      setTimeout(() => {
        setSaved(false);
        setShowModal(false);
      }, 900);
    } catch (err) {
      console.error("Erreur save catégorie", err.message);
      setSaveError(err.message || "La catégorie ou les produits n’ont pas pu être enregistrés.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    const deletedCategory = categories.find((category) => category.id === id);
    setDeleteError("");
    setCategories((previous) => previous.filter((category) => category.id !== id));
    useCategoryStore.setState((state) => ({
      categories: state.categories.filter((category) => category.id !== id),
      _lastFetch: Date.now(),
    }));
    setDeleteConfirm(null);

    try {
      await categoriesApi.delete(id);
      await loadAll();
    } catch (err) {
      console.error("Erreur delete catégorie", err.message);
      setDeleteError("La catégorie n’a pas pu être supprimée. " + (err.message || ""));
      if (deletedCategory) {
        setCategories((previous) =>
          previous.some((category) => category.id === id)
            ? previous
            : [...previous, deletedCategory],
        );
      }
      await loadAll();
    }
  };

  // ── Toggle optimiste — met à jour localement SANS recharger ──────────────
  const handleToggle = async (cat) => {
    // 1. Mise à jour optimiste immédiate
    setCategories((prev) =>
      prev.map((c) => (c.id === cat.id ? { ...c, active: !c.active } : c)),
    );
    try {
      // 2. Envoi API
      await categoriesApi.update(cat.id, { active: !cat.active });
    } catch (err) {
      console.error("Erreur toggle catégorie", err.message);
      // 3. Rollback si erreur
      setCategories((prev) =>
        prev.map((c) => (c.id === cat.id ? { ...c, active: cat.active } : c)),
      );
    }
  };

  const sortedCategories = [...categories].sort(
    (a, b) => (a.sortOrder || 0) - (b.sortOrder || 0),
  );
  const draftSubcategories = form.subcategoriesEnabled
    ? [...new Set((form.subcategoriesText || "").split("\n").map((item) => item.trim()).filter(Boolean))]
    : [];
  const productsForEditingCategory = editingCat
    ? products.filter((product) => (product.categorySlug || product.category) === editingCat.slug)
    : [];

  const moveCategory = async (category, direction) => {
    const currentIndex = sortedCategories.findIndex((item) => item.id === category.id);
    const nextIndex = currentIndex + direction;
    if (currentIndex < 0 || nextIndex < 0 || nextIndex >= sortedCategories.length) return;

    const reordered = [...sortedCategories];
    const [selected] = reordered.splice(currentIndex, 1);
    reordered.splice(nextIndex, 0, selected);

    setOrderingCategory(category.id);
    try {
      await Promise.all(
        reordered.map((item, index) =>
          categoriesApi.update(item.id, { sortOrder: index }),
        ),
      );
      const updated = reordered.map((item, index) => ({ ...item, sortOrder: index }));
      setCategories(updated);
      useCategoryStore.setState((state) => ({
        categories: state.categories.map((item) => {
          const movedItem = updated.find((categoryItem) => categoryItem.id === item.id);
          return movedItem ? { ...item, sortOrder: movedItem.sortOrder } : item;
        }),
        _lastFetch: Date.now(),
      }));
    } catch (err) {
      console.error("Erreur déplacement catégorie", err.message);
      await loadAll();
    } finally {
      setOrderingCategory(null);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display font-black text-2xl text-apple-black">
            Catégories
          </h1>
          <p className="text-apple-mid text-sm mt-1">
            {loading
              ? "Chargement..."
              : `${categories.length} catégories au total`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={loadAll}
            disabled={loading}
            className="flex items-center gap-2 text-[13px] text-apple-mid hover:text-apple-black transition px-3 py-2.5 rounded-xl bg-black/[0.03] border border-black/[0.06] disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Actualiser
          </button>
          <button
            onClick={openAdd}
            className="flex items-center gap-2 bg-cta hover:bg-cta/90 text-white font-semibold px-5 py-2.5 rounded-2xl transition-all hover:scale-105 active:scale-95 shadow-lg shadow-cta/25 text-sm"
          >
            <Plus className="w-4 h-4" /> Ajouter
          </button>
        </div>
      </div>

      {deleteError && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {deleteError}
        </p>
      )}

      <div className="glass-card rounded-3xl overflow-hidden">
        <div className="divide-y divide-black/5">
          {loading && categories.length === 0 ? (
            <div className="divide-y divide-black/5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 px-5 py-4 animate-pulse">
                  <div className="w-9 h-9 bg-black/[0.06] rounded-2xl flex-shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 bg-black/[0.07] rounded-full w-1/3" />
                    <div className="h-2.5 bg-black/[0.04] rounded-full w-1/5" />
                  </div>
                  <div className="flex gap-2">
                    <div className="w-8 h-8 bg-black/[0.04] rounded-xl" />
                    <div className="w-8 h-8 bg-black/[0.04] rounded-xl" />
                  </div>
                </div>
              ))}
            </div>
          ) : sortedCategories.length === 0 ? (
            <div className="text-center py-16">
              <p className="text-apple-mid text-sm">Aucune catégorie</p>
            </div>
          ) : (
            sortedCategories.map((cat) => (
              <div
                key={cat.id}
                className={`flex items-center gap-4 px-5 py-4 hover:bg-apple-gray/30 transition ${!cat.active ? "opacity-40" : ""}`}
              >
                <div className="w-10 h-10 flex-shrink-0 rounded-xl bg-black/[0.04] overflow-hidden">
                  {readCatalogueCategoryMeta(cat.icon).imageUrl ? (
                    <img
                      src={readCatalogueCategoryMeta(cat.icon).imageUrl}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-apple-black text-sm">
                      {cat.label || cat.name}
                    </p>
                    {/* Badge inactif visible directement dans la ligne */}
                    {!cat.active && (
                      <span className="text-[10px] bg-red-50 text-red-400 px-1.5 py-0.5 rounded-full font-medium">
                        Inactive
                      </span>
                    )}
                  </div>
                  <p className="text-apple-mid text-xs font-mono mt-0.5">
                    /{cat.slug}
                  </p>
                </div>
                <Link
                  href={`/admin/produits?categorie=${encodeURIComponent(cat.slug)}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.06] bg-white px-3 py-2 text-xs font-semibold text-apple-black hover:bg-apple-gray transition"
                  aria-label={`Voir les produits de ${cat.label || cat.name}`}
                >
                  <Package className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Voir produits</span>
                </Link>
                <span
                  className={`text-xs font-medium px-2.5 py-1 rounded-full hidden sm:block ${
                    cat.active
                      ? "bg-green-50 text-green-600"
                      : "bg-apple-gray text-apple-mid"
                  }`}
                >
                  {cat.active ? "Active" : "Inactive"}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => moveCategory(cat, -1)}
                    disabled={orderingCategory !== null || sortedCategories[0]?.id === cat.id}
                    className="p-2 rounded-xl hover:bg-apple-gray transition text-apple-mid hover:text-apple-black disabled:opacity-40"
                    title="Monter d’une position"
                    aria-label={`Monter ${cat.label || cat.name} d’une position`}
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => moveCategory(cat, 1)}
                    disabled={orderingCategory !== null || sortedCategories[sortedCategories.length - 1]?.id === cat.id}
                    className="p-2 rounded-xl hover:bg-apple-gray transition text-apple-mid hover:text-apple-black disabled:opacity-40"
                    title="Descendre d’une position"
                    aria-label={`Descendre ${cat.label || cat.name} d’une position`}
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleToggle(cat)}
                    className="p-2 rounded-xl hover:bg-apple-gray transition text-apple-mid hover:text-apple-black"
                    title={cat.active ? "Désactiver" : "Activer"}
                  >
                    {cat.active ? (
                      <ToggleRight className="w-4 h-4 text-green-500" />
                    ) : (
                      <ToggleLeft className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    onClick={() => openEdit(cat)}
                    className="p-2 rounded-xl hover:bg-blue-50 transition text-apple-mid hover:text-blue-600"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setDeleteConfirm(cat.id)}
                    className="p-2 rounded-xl hover:bg-red-50 transition text-apple-mid hover:text-red-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Modal Ajout / Édition */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain p-4 touch-pan-y sm:items-center">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setShowModal(false)}
          />
          <div className="relative my-auto max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-3xl bg-white shadow-2xl touch-pan-y [-webkit-overflow-scrolling:touch]">
            <div className="px-6 py-5 border-b border-black/5 flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-apple-black">
                {editingCat ? "Modifier la catégorie" : "Nouvelle catégorie"}
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className="p-2 hover:bg-apple-gray rounded-xl transition"
              >
                <X className="w-5 h-5 text-apple-mid" />
              </button>
            </div>
            {saveError && <p role="alert" className="mx-6 mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{saveError}</p>}
            <div className="p-6 space-y-4">
              <div>
                <label className="text-xs font-medium text-apple-mid mb-1.5 block">
                  Nom de la catégorie *
                </label>
                <input
                  value={form.label}
                  onChange={(e) => {
                    updateForm("label", e.target.value);
                    if (!editingCat)
                      updateForm("slug", generateSlug(e.target.value));
                  }}
                  placeholder="Ex: Écouteurs"
                  className="w-full bg-apple-gray rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-apple-mid mb-1.5 block">
                  Slug URL
                </label>
                <input
                  value={form.slug}
                  onChange={(e) => updateForm("slug", e.target.value)}
                  placeholder="ecouteurs"
                  className="w-full bg-apple-gray rounded-xl px-4 py-3 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
                <p className="text-xs text-apple-mid mt-1">
                  Généré automatiquement depuis le nom
                </p>
              </div>
              <div>
                <label className="text-xs font-medium text-apple-mid mb-1.5 block">
                  Description affichée sous le nom
                </label>
                <textarea
                  value={form.description}
                  onChange={(e) => updateForm("description", e.target.value)}
                  placeholder="Ex. Chargeurs, câbles, coques et protections..."
                  rows={3}
                  className="w-full resize-y bg-apple-gray rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
              <div className="rounded-2xl border border-black/[0.07] p-4 space-y-3">
                <label className="flex items-center gap-3 cursor-pointer text-sm font-medium text-apple-black">
                  <input type="checkbox" checked={form.subcategoriesEnabled} onChange={(e) => updateForm("subcategoriesEnabled", e.target.checked)} className="h-4 w-4 accent-primary" />
                  Activer les sous-catégories pour ce catalogue
                </label>
                {form.subcategoriesEnabled && <div>
                  <label className="text-xs font-medium text-apple-mid mb-1.5 block">Sous-catégories (une par ligne)</label>
                  <textarea value={form.subcategoriesText} onChange={(e) => updateForm("subcategoriesText", e.target.value)} placeholder={"Câbles Apple\\nChargeurs USB-C\\nÉcouteurs"} rows={4} className="w-full resize-y bg-apple-gray rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
                  <p className="text-xs text-apple-mid mt-1">Les produits de ce catalogue pourront être associés à l’une de ces sous-catégories.</p>
                  {editingCat && draftSubcategories.length > 0 && <div className="mt-4 space-y-3">
                    <p className="text-xs font-semibold text-apple-black">Choisis les produits de chaque sous-catégorie</p>
                    {draftSubcategories.map((subcategory) => {
                      const assignedIds = form.subcategoryAssignments?.[subcategory] || [];
                      return <details key={subcategory} className="rounded-xl border border-black/[0.07] bg-white">
                        <summary className="cursor-pointer list-none px-3 py-3 text-sm font-medium text-apple-black flex items-center justify-between gap-3">
                          <span>{subcategory}</span><span className="text-xs text-apple-mid">{assignedIds.length} sélectionné{assignedIds.length === 1 ? "" : "s"}</span>
                        </summary>
                        <div className="max-h-52 overflow-y-auto border-t border-black/[0.06] p-3 space-y-2">
                          {productsForEditingCategory.length === 0 ? <p className="text-xs text-apple-mid">Aucun produit dans ce catalogue pour le moment.</p> : productsForEditingCategory.map((product) => {
                            const checked = assignedIds.includes(product.id);
                            return <label key={product.id} className="flex items-start gap-2 text-xs text-apple-black">
                              <input type="checkbox" checked={checked} onChange={(event) => {
                                setForm((previous) => {
                                  const assignments = Object.fromEntries(Object.entries(previous.subcategoryAssignments || {}).map(([name, ids]) => [name, ids.filter((id) => id !== product.id)]));
                                  if (event.target.checked) assignments[subcategory] = [...(assignments[subcategory] || []), product.id];
                                  return { ...previous, subcategoryAssignments: assignments };
                                });
                              }} className="mt-0.5 h-4 w-4 accent-primary" />
                              <span className="min-w-0 flex-1">{product.name}<span className="ml-2 text-apple-mid">{Number(product.price || 0).toLocaleString("fr-FR")} FCFA</span></span>
                            </label>;
                          })}
                        </div>
                      </details>;
                    })}
                  </div>}
                </div>}
              </div>
              <MediaUploader
                value={form.imageUrl}
                onChange={(url) => updateForm("imageUrl", url)}
                folder="mtechbenin/categories"
                accept="image/*"
                label="Photo du catalogue"
                hideUrlTab
              />
              <div className="flex items-center justify-between p-4 bg-apple-gray rounded-2xl">
                <div>
                  <p className="font-medium text-apple-black text-sm">
                    Catégorie active
                  </p>
                  <p className="text-apple-mid text-xs">
                    Visible sur le site et dans les filtres
                  </p>
                </div>
                <div
                  onClick={() => updateForm("active", !form.active)}
                  className={`w-11 h-6 rounded-full transition-colors duration-200 relative cursor-pointer ${
                    form.active ? "bg-apple-black" : "bg-apple-mid"
                  }`}
                >
                  <div
                    className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform duration-200 ${
                      form.active ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </div>
              </div>
              <button
                onClick={handleSave}
                disabled={!form.label || saving}
                className={`w-full flex items-center justify-center gap-2 py-4 rounded-2xl font-semibold text-sm transition-all ${
                  saved
                    ? "bg-green-500 text-white"
                    : "bg-cta hover:bg-cta/90 text-white shadow-lg shadow-cta/25 disabled:opacity-50 disabled:cursor-not-allowed"
                }`}
              >
                {saving ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : saved ? (
                  <>
                    <Check className="w-4 h-4" /> Sauvegardé !
                  </>
                ) : editingCat ? (
                  "Modifier la catégorie"
                ) : (
                  "Créer la catégorie"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal suppression */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setDeleteConfirm(null)}
          />
          <div className="relative bg-white rounded-3xl shadow-2xl p-6 w-full max-w-sm text-center">
            <div className="w-14 h-14 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-4">
              <Trash2 className="w-7 h-7 text-red-500" />
            </div>
            <h3 className="font-display font-bold text-lg text-apple-black mb-2">
              Supprimer cette catégorie ?
            </h3>
            <p className="text-apple-mid text-sm mb-6">
              Les produits associés ne seront pas supprimés.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="flex-1 py-3 rounded-2xl glass-card text-apple-black font-semibold text-sm hover:bg-apple-gray transition"
              >
                Annuler
              </button>
              <button
                onClick={() => handleDelete(deleteConfirm)}
                className="flex-1 py-3 rounded-2xl bg-red-500 hover:bg-red-600 text-white font-semibold text-sm transition"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
